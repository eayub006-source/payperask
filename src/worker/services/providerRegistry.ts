import {
  DemoServerVoiceProvider,
  ElevenLabsVoiceProvider,
} from '../providers/elevenLabsProvider';
import {
  DemoServerAIAnswerProvider,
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

export interface BackendProviderRegistry {
  readonly runtimeConfig: ResolvedWorkerRuntimeConfig;
  readonly ai: AIAnswerService;
  readonly voice: VoiceSynthesisService;
  readonly payments: PaymentProcessingService;
}

/**
 * Explicit backend provider selector.
 * Never mixes simulated providers with live providers silently:
 * - When `mode === 'DEMO'`, selects explicit `DemoServer*Provider` implementations.
 * - When `PAYPERASK_MODE=LIVE` is requested (or `forceLiveTarget` is passed), selects the
 *   prepared real provider classes (`GeminiAnswerProvider`, `ElevenLabsVoiceProvider`,
 *   `SolanaX402PaymentProvider`), which fail closed in Phase 2A rather than faking live output.
 */
export function createBackendProviderRegistry(
  env: WorkerEnv,
  requestUrl: URL,
  options?: { preferLiveTargets?: boolean }
): BackendProviderRegistry {
  const runtimeConfig = resolveWorkerRuntimeConfig(env, requestUrl);
  const useLiveTargets =
    options?.preferLiveTargets === true ||
    env.PAYPERASK_MODE?.trim().toUpperCase() === 'LIVE' ||
    runtimeConfig.mode === 'LIVE';

  const ai: AIAnswerService = useLiveTargets
    ? new GeminiAnswerProvider({ apiKey: env.GEMINI_API_KEY })
    : new DemoServerAIAnswerProvider();

  const voice: VoiceSynthesisService = useLiveTargets
    ? new ElevenLabsVoiceProvider({ apiKey: env.ELEVENLABS_API_KEY })
    : new DemoServerVoiceProvider();

  const payments: PaymentProcessingService = useLiveTargets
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
