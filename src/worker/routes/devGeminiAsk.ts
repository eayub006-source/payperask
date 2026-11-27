import { enforceRateLimit } from '../middleware/rateLimit';
import {
  parseBoundedJsonBody,
  validateQuestionInput,
} from '../middleware/validation';
import type { GenAIContentGenerator } from '../providers/geminiProvider';
import {
  createBackendProviderRegistry,
  executeVerifiedPaidBriefing,
} from '../services/providerRegistry';
import type { RequestContext, WorkerEnv } from '../types';
import { HttpError } from '../utils/errors';
import { jsonResponse } from '../utils/http';

export const DEV_AI_BRIDGE_HEADER = 'x-payperask-dev-ai-bridge';
export const DEV_AI_BRIDGE_EXPECTED_VALUE = 'phase2b-simulated-x402';

/**
 * Controlled Phase 2B Gemini Integration Path (`POST /api/dev/gemini-ask`).
 *
 * Security & Architectural Design:
 * - Keeps the primary `POST /api/ask` endpoint strictly locked behind `live_strict` x402 V2
 *   payment protection (no unprotected public generation bypass).
 * - Requires BOTH:
 *   1. Explicit header `X-PayPerAsk-Dev-AI-Bridge: phase2b-simulated-x402` (blocks accidental or
 *      unlabeled calls and makes DEMO-payment + LIVE-AI intent explicit).
 *   2. A valid simulated x402 authorization header (`X-PAYMENT: x402-v2 demo_sig=...`) verified by
 *      `DemoServerX402PaymentProvider` — missing/spoofed body flags (`paid: true`) still return `402`.
 * - Enforces a tighter per-client rate limit (`gemini_live`: 10 req/min) to protect `GEMINI_API_KEY` quota.
 * - Explicitly marks `settlement.mode = 'DEMO'` and `paymentSimulated: true` so the response never
 *   claims a real cryptocurrency payment occurred, while marking `answer.mode = 'LIVE'` for genuine Gemini output.
 */
export async function handleDevGeminiAskPost(
  request: Request,
  env: WorkerEnv,
  ctx: RequestContext,
  baseRateHeaders: Record<string, string>,
  signal: AbortSignal,
  options?: {
    geminiClientOverride?: GenAIContentGenerator;
    elevenLabsFetchOverride?: typeof fetch;
  }
): Promise<Response> {
  // Enforce tighter live Gemini rate-limit bucket (10 requests/min per IP)
  const liveRate = enforceRateLimit(ctx.clientIp, 'gemini_live', ctx.startedAtMs);
  const mergedHeaders = {
    ...baseRateHeaders,
    ...liveRate.headers,
  };

  const bridgeHeader = request.headers.get(DEV_AI_BRIDGE_HEADER)?.trim();
  if (bridgeHeader !== DEV_AI_BRIDGE_EXPECTED_VALUE) {
    throw new HttpError(
      403,
      'DEV_BRIDGE_HEADER_REQUIRED',
      `Controlled Gemini integration path requires explicit "${DEV_AI_BRIDGE_HEADER}: ${DEV_AI_BRIDGE_EXPECTED_VALUE}" header.`
    );
  }

  const body = await parseBoundedJsonBody(request);
  const { question, voiceId } = validateQuestionInput(body);

  // Extract header-only authorization proof (client JSON `paid: true` flags are ignored)
  const paymentHeader =
    request.headers.get('x-payment') ?? request.headers.get('payment-signature');

  const registry = createBackendProviderRegistry(env, ctx.url, {
    profile: 'gemini_dev_bridge',
    geminiClientOverride: options?.geminiClientOverride,
    elevenLabsFetchOverride: options?.elevenLabsFetchOverride,
  });

  // Fail fast with 503 BEFORE accepting simulated settlement if GEMINI_API_KEY is missing,
  // unless the request is unpaid (in which case 402 payment gate still runs first).
  if (paymentHeader && registry.ai.selectionMode !== 'live_ready') {
    throw new HttpError(
      503,
      'GEMINI_NOT_CONFIGURED',
      'GEMINI_API_KEY is not configured in Cloudflare Worker secrets. Switch back to DEMO AI or configure GEMINI_API_KEY.'
    );
  }

  const result = await executeVerifiedPaidBriefing({
    registry,
    question,
    voiceId,
    resourcePath: ctx.url.pathname,
    paymentHeader,
    signal,
  });

  return jsonResponse(
    {
      requestId: ctx.requestId,
      aiMode: 'LIVE',
      voiceMode: result.voice.mode,
      paymentMode: 'DEMO',
      paymentSimulated: true,
      settlement: result.settlement,
      answer: result.answer,
      voice: result.voice,
      stageTimingsMs: result.stageTimingsMs,
      ...(result.voiceWarning ? { voiceWarning: result.voiceWarning } : {}),
    },
    {
      status: 200,
      requestId: ctx.requestId,
      headers: mergedHeaders,
    }
  );
}
