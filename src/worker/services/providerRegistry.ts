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
 * 2. `gemini_dev_bridge`: Controlled Phase 2B integration bridge — pairs `DemoServerX402PaymentProvider`
 *    (explicit `DEMO` payment verification, 0.00 real USDC claimed) with the real `GeminiAnswerProvider`
 *    (`GEMINI_API_KEY`) and `DemoServerVoiceProvider`. Requires an explicit opt-in header AND valid
 *    DEMO `X-PAYMENT` authorization so unauthenticated/unverified calls still receive `402`.
 * 3. `live_strict`: Full production x402 V2 payment + Gemini + ElevenLabs target. Since real x402
 *    facilitator settlement is not yet enabled in Phase 2B, `SolanaX402PaymentProvider` fails closed (`503`).
 */
export function createBackendProviderRegistry(
  env: WorkerEnv,
  requestUrl: URL,
  options?: {
    profile?: ProviderTargetProfile;
    preferLiveTargets?: boolean;
    geminiClientOverride?: GenAIContentGenerator;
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

  const voice: VoiceSynthesisService =
    profile === 'live_strict'
      ? new ElevenLabsVoiceProvider({ apiKey: env.ELEVENLABS_API_KEY })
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
  const answer = await registry.ai.generateAnswer(question, { signal });
  const speechText = `${answer.summary} ${answer.bodyParagraphs.join(' ')}`;
  const voice = await registry.voice.synthesize(speechText, voiceId, { signal });

  return {
    settlement,
    answer,
    voice,
  };
}
