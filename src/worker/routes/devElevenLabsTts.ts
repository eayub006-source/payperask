import { enforceRateLimit } from '../middleware/rateLimit';
import {
  parseBoundedJsonBody,
  validateSpeechInput,
} from '../middleware/validation';
import { ElevenLabsVoiceProvider } from '../providers/elevenLabsProvider';
import {
  DemoServerX402PaymentProvider,
  verifyLiveVoiceReceiptToken,
} from '../providers/solanaX402Provider';
import type { RequestContext, WorkerEnv } from '../types';
import { resolveWorkerRuntimeConfig } from '../utils/envConfig';
import { HttpError, PaymentRequiredError } from '../utils/errors';
import { jsonResponse } from '../utils/http';
import {
  DEV_AI_BRIDGE_EXPECTED_VALUE,
  DEV_AI_BRIDGE_HEADER,
} from './devGeminiAsk';

/**
 * Controlled Phase 2C ElevenLabs Voice Re-Synthesis Route (`POST /api/dev/elevenlabs-tts`).
 *
 * Security & Cost Protection:
 * - Preserves `POST /api/ask` payment protection completely unchanged.
 * - Requires BOTH:
 *   1. Explicit header `X-PayPerAsk-Dev-AI-Bridge: phase2b-simulated-x402`
 *   2. A valid simulated x402 authorization header (`X-PAYMENT: x402-v2 demo_sig=...`) verified
 *      server-side by `DemoServerX402PaymentProvider` so unauthenticated callers receive `402`.
 * - Enforces a dedicated `elevenlabs_live` per-IP rate limit (`12 req/min`) and `4000` char bound.
 * - Uses isolate-level SHA-256 caching inside `ElevenLabsVoiceProvider` so repeated requests for
 *   an already-synthesized `(voiceId, text)` pair return immediately without another paid TTS call.
 * - Explicitly marks `paymentMode: 'DEMO'` and `paymentSimulated: true` (0.00 real USDC charged).
 */
export async function handleDevElevenLabsTtsPost(
  request: Request,
  env: WorkerEnv,
  ctx: RequestContext,
  baseRateHeaders: Record<string, string>,
  signal: AbortSignal,
  options?: { elevenLabsFetchOverride?: typeof fetch }
): Promise<Response> {
  const liveTtsRate = enforceRateLimit(ctx.clientIp, 'elevenlabs_live', ctx.startedAtMs);
  const mergedHeaders = {
    ...baseRateHeaders,
    ...liveTtsRate.headers,
  };

  const bridgeHeader = request.headers.get(DEV_AI_BRIDGE_HEADER)?.trim();
  if (bridgeHeader !== DEV_AI_BRIDGE_EXPECTED_VALUE) {
    throw new HttpError(
      403,
      'DEV_BRIDGE_HEADER_REQUIRED',
      `Controlled ElevenLabs TTS path requires explicit "${DEV_AI_BRIDGE_HEADER}: ${DEV_AI_BRIDGE_EXPECTED_VALUE}" header.`
    );
  }

  const body = await parseBoundedJsonBody(request);
  const { text, voiceId, audition } = validateSpeechInput(body);

  const paymentHeader =
    request.headers.get('x-payment') ?? request.headers.get('payment-signature');

  const runtime = resolveWorkerRuntimeConfig(env, ctx.url);

  // Arbitrary speech synthesis requires either:
  // 1. A server-issued `live_receipt=...` token from a confirmed Solana Devnet x402 settlement, OR
  // 2. A verified simulated `X-PAYMENT` proof header in DEMO mode.
  let settledViaLiveReceipt = false;
  if (!audition) {
    const liveReceiptCheck = verifyLiveVoiceReceiptToken(paymentHeader);
    if (liveReceiptCheck.valid) {
      settledViaLiveReceipt = true;
    } else {
      const demoPaymentVerifier = new DemoServerX402PaymentProvider({
        cluster: runtime.cluster,
        amountUsdc: runtime.questionPriceUsdc,
      });

      const requirements = await demoPaymentVerifier.createPaymentRequirements({
        question: text.slice(0, 200),
        resourcePath: ctx.url.pathname,
      });

      if (!paymentHeader || !paymentHeader.trim()) {
        throw new PaymentRequiredError(
          'HTTP 402 Payment Required: attach a valid X-PAYMENT authorization proof header.',
          requirements as unknown as Record<string, unknown>
        );
      }

      const verification = await demoPaymentVerifier.verifyPayment({
        paymentHeader,
        requirements,
        signal,
      });

      if (!verification.verified) {
        throw new PaymentRequiredError(
          verification.failureReason ?? 'Payment verification failed.',
          requirements as unknown as Record<string, unknown>
        );
      }
    }
  }

  const ttsProvider = new ElevenLabsVoiceProvider({
    apiKey: env.ELEVENLABS_API_KEY,
    modelId: runtime.elevenLabsModel,
    explicitModelPinned: runtime.elevenLabsModelExplicitlyPinned,
    outputFormat: runtime.elevenLabsOutputFormat,
    fetchOverride: options?.elevenLabsFetchOverride,
  });

  if (ttsProvider.selectionMode !== 'live_ready') {
    throw new HttpError(
      503,
      'ELEVENLABS_NOT_CONFIGURED',
      'ELEVENLABS_API_KEY is not configured in Cloudflare Worker secrets.'
    );
  }

  const voice = await ttsProvider.synthesize(text, voiceId, { signal });

  const acceptHeader = (request.headers.get('accept') ?? '').toLowerCase();
  const wantsBinaryMp3 =
    ctx.url.searchParams.get('format') === 'mp3' ||
    (acceptHeader.includes('audio/mpeg') && !acceptHeader.includes('application/json'));

  if (wantsBinaryMp3 && voice.audioBase64) {
    const binaryStr = atob(voice.audioBase64);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i += 1) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return new Response(bytes, {
      status: 200,
      headers: {
        ...mergedHeaders,
        'Content-Type': 'audio/mpeg',
        'Content-Length': String(bytes.byteLength),
        'Cache-Control': 'private, max-age=900',
        'X-Request-Id': ctx.requestId,
        'X-PayPerAsk-Voice-Mode': 'LIVE',
        'X-PayPerAsk-Payment-Mode': settledViaLiveReceipt ? 'LIVE' : 'DEMO',
      },
    });
  }

  return jsonResponse(
    {
      requestId: ctx.requestId,
      voiceMode: 'LIVE',
      paymentMode: settledViaLiveReceipt ? 'LIVE' : 'DEMO',
      paymentSimulated: !settledViaLiveReceipt,
      voice,
    },
    {
      status: 200,
      requestId: ctx.requestId,
      headers: mergedHeaders,
    }
  );
}
