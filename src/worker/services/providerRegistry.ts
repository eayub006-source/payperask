import {
  DemoServerVoiceProvider,
  ElevenLabsVoiceProvider,
} from '../providers/elevenLabsProvider';
import {
  DemoServerAIAnswerProvider,
  type GenAIContentGenerator,
  GeminiAnswerProvider,
} from '../providers/geminiProvider';
import {
  DemoServerX402PaymentProvider,
  SolanaX402PaymentProvider,
} from '../providers/solanaX402Provider';
import type { WorkerEnv } from '../types';
import {
  type ResolvedWorkerRuntimeConfig,
  resolveWorkerRuntimeConfig,
} from '../utils/envConfig';
import { HttpError, PaymentRequiredError } from '../utils/errors';
import type {
  AIAnswerService,
  PaymentProcessingService,
  VoiceSynthesisService,
} from './interfaces';

export type ProviderTargetProfile = 'demo' | 'gemini_dev_bridge' | 'live_strict';

export interface BackendProviderRegistry {
  readonly profile: ProviderTargetProfile;
  readonly runtimeConfig: ResolvedWorkerRuntimeConfig;
  readonly ai: AIAnswerService;
  readonly voice: VoiceSynthesisService;
  readonly payments: PaymentProcessingService;
}

/**
 * Explicit backend provider selector.
 * Supports three strictly separated execution profiles:
 * 1. `demo`: Simulated server-side DEMO providers (`DemoServer*Provider`).
 * 2. `gemini_dev_bridge`: Controlled Phase 2B/2C integration bridge — pairs `DemoServerX402PaymentProvider`
 *    (explicit `DEMO` payment verification, 0.00 real USDC claimed) with the real `GeminiAnswerProvider`
 *    (`GEMINI_API_KEY`) and, when `ELEVENLABS_API_KEY` is configured (or `elevenLabsFetchOverride` is supplied),
 *    the real `ElevenLabsVoiceProvider` (gracefully using `DemoServerVoiceProvider` labeled `DEMO` if
 *    `ELEVENLABS_API_KEY` is absent). Requires an explicit opt-in header AND valid DEMO `X-PAYMENT`
 *    authorization so unauthenticated/unverified calls still receive `402`.
 * 3. `live_strict`: Full production x402 V2 payment + Gemini + ElevenLabs target. Since real x402
 *    facilitator settlement is not yet enabled in Phase 2C, `SolanaX402PaymentProvider` fails closed (`503`).
 */
export function createBackendProviderRegistry(
  env: WorkerEnv,
  requestUrl: URL,
  options?: {
    profile?: ProviderTargetProfile;
    preferLiveTargets?: boolean;
    geminiClientOverride?: GenAIContentGenerator;
    elevenLabsFetchOverride?: typeof fetch;
  }
): BackendProviderRegistry {
  const runtimeConfig = resolveWorkerRuntimeConfig(env, requestUrl);

  let profile: ProviderTargetProfile;
  if (options?.profile) {
    profile = options.profile;
  } else if (options?.preferLiveTargets === false) {
    profile = 'demo';
  } else {
    profile = 'live_strict';
  }

  const ai: AIAnswerService =
    profile === 'live_strict' || profile === 'gemini_dev_bridge'
      ? new GeminiAnswerProvider({
          apiKey: env.GEMINI_API_KEY,
          model: runtimeConfig.geminiModel,
          explicitModelPinned: runtimeConfig.geminiModelExplicitlyPinned,
          apiVersion: runtimeConfig.geminiApiVersion,
          clientOverride: options?.geminiClientOverride,
        })
      : new DemoServerAIAnswerProvider();

  const shouldUseLiveElevenLabs =
    profile === 'live_strict' ||
    (profile === 'gemini_dev_bridge' &&
      (runtimeConfig.elevenLabsSecretPresent || Boolean(options?.elevenLabsFetchOverride)));

  const voice: VoiceSynthesisService = shouldUseLiveElevenLabs
    ? new ElevenLabsVoiceProvider({
        apiKey: env.ELEVENLABS_API_KEY,
        modelId: runtimeConfig.elevenLabsModel,
        explicitModelPinned: runtimeConfig.elevenLabsModelExplicitlyPinned,
        outputFormat: runtimeConfig.elevenLabsOutputFormat,
        fetchOverride: options?.elevenLabsFetchOverride,
      })
    : new DemoServerVoiceProvider();

  const payments: PaymentProcessingService =
    profile === 'live_strict'
      ? new SolanaX402PaymentProvider({
          cluster: runtimeConfig.cluster,
          amountUsdc: runtimeConfig.questionPriceUsdc,
          recipientTokenAccount:
            env.X402_RECIPIENT_USDC_TOKEN_ACCOUNT ?? env.X402_RECIPIENT_WALLET,
          facilitatorUrl: env.X402_FACILITATOR_URL,
        })
      : new DemoServerX402PaymentProvider({
          cluster: runtimeConfig.cluster,
          amountUsdc: runtimeConfig.questionPriceUsdc,
        });

  return {
    profile,
    runtimeConfig,
    ai,
    voice,
    payments,
  };
}

/**
 * Authoritative server-side payment gate enforcing the core security invariant:
 * - Never trust payment status flags sent in a client JSON body.
 * - Never allow an unverified payment to trigger `AIAnswerService.generateAnswer`.
 */
export async function executeVerifiedPaidBriefing(params: {
  registry: BackendProviderRegistry;
  question: string;
  voiceId: string;
  resourcePath: string;
  paymentHeader: string | null;
  signal?: AbortSignal;
}) {
  const { registry, question, voiceId, resourcePath, paymentHeader, signal } = params;

  const requirements = await registry.payments.createPaymentRequirements({
    question,
    resourcePath,
  });

  if (!paymentHeader || !paymentHeader.trim()) {
    throw new PaymentRequiredError(
      'HTTP 402 Payment Required: attach a valid X-PAYMENT authorization proof header.',
      requirements as unknown as Record<string, unknown>
    );
  }

  const verification = await registry.payments.verifyPayment({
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

  const settlement = await registry.payments.settlePayment({
    paymentHeader,
    requirements,
    verification,
    signal,
  });

  if (!settlement.settled) {
    throw new HttpError(
      402,
      'PAYMENT_SETTLEMENT_FAILED',
      settlement.failureReason ?? 'Payment settlement could not be completed.'
    );
  }

  // Only after both server-side verification AND settlement succeed may AI + Voice run:
  const geminiStartedAt = Date.now();
  const answer = await registry.ai.generateAnswer(question, { signal });
  const geminiElapsedMs = Math.max(1, Date.now() - geminiStartedAt);

  const rawSpeechText = `${answer.summary} ${answer.bodyParagraphs.join(' ')}`
    .replace(/\s+/g, ' ')
    .trim();
  const speechText =
    rawSpeechText.length > 3800
      ? `${rawSpeechText.slice(0, 3797).trimEnd()}...`
      : rawSpeechText;

  const ttsStartedAt = Date.now();
  let voice;
  let voiceWarning: { code: string; message: string } | undefined;
  try {
    voice = await registry.voice.synthesize(speechText, voiceId, { signal });
    if (
      registry.profile === 'gemini_dev_bridge' &&
      registry.voice.selectionMode !== 'live_ready'
    ) {
      voiceWarning = {
        code: 'ELEVENLABS_NOT_CONFIGURED',
        message:
          'ELEVENLABS_API_KEY is not configured in Cloudflare Worker secrets; audio is running in DEMO preview mode.',
      };
    }
  } catch (err) {
    // In `gemini_dev_bridge`, never discard a real Gemini answer if ElevenLabs TTS fails (e.g.
    // quota exhausted or invalid voice key). Fall back cleanly to honest `DEMO` voice metadata
    // and attach `voiceWarning` so the UI never falsely claims real ElevenLabs audio.
    if (registry.profile === 'gemini_dev_bridge') {
      const demoFallback = new DemoServerVoiceProvider();
      voice = await demoFallback.synthesize(speechText, voiceId, { signal });
      voiceWarning = {
        code: err instanceof HttpError ? err.code : 'ELEVENLABS_UNAVAILABLE',
        message:
          err instanceof HttpError
            ? err.message
            : 'ElevenLabs voice synthesis unavailable; using simulated preview envelope.',
      };
    } else {
      throw err;
    }
  }
  const ttsElapsedMs = Math.max(1, Date.now() - ttsStartedAt);

  return {
    settlement,
    answer,
    voice,
    stageTimingsMs: {
      gemini: geminiElapsedMs,
      elevenlabs: ttsElapsedMs,
    },
    ...(voiceWarning ? { voiceWarning } : {}),
  };
}
