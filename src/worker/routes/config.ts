import type { PublicConfigApiResponse, RequestContext, WorkerEnv } from '../types';
import {
  APPLICATION_NAME,
  SECURITY_LIMITS,
  SUPPORTED_WALLETS,
} from '../utils/constants';
import { resolveWorkerRuntimeConfig } from '../utils/envConfig';
import { jsonResponse, usdcToAtomicUnits } from '../utils/http';

/**
 * Returns strictly safe, non-sensitive public configuration for the PayPerAsk client.
 * Never exposes API keys, facilitator tokens, or private environment variables.
 */
export function handleConfigGet(
  env: WorkerEnv,
  ctx: RequestContext,
  rateHeaders: Record<string, string>
): Response {
  const runtime = resolveWorkerRuntimeConfig(env, ctx.url);

  const payload: PublicConfigApiResponse = {
    application: APPLICATION_NAME,
    mode: runtime.mode,
    liveModeAvailable: runtime.liveModeAvailable,
    liveGeminiAvailable: runtime.liveGeminiAvailable,
    liveElevenLabsAvailable: runtime.liveElevenLabsAvailable,
    geminiModel: runtime.geminiModel,
    geminiApiVersion: runtime.geminiApiVersion,
    elevenLabsModel: runtime.elevenLabsModel,
    payment: {
      amountUsdc: runtime.questionPriceUsdc,
      amountAtomicUnits: usdcToAtomicUnits(runtime.questionPriceUsdc),
      currency: 'USDC',
      decimals: 6,
      scheme: 'exact',
      protocol: 'x402-v2',
      network: runtime.cluster,
      caip2NetworkId: runtime.caip2NetworkId,
      expectedGenesisHash: runtime.expectedGenesisHash,
      solanaRpcUrl: runtime.solanaRpcUrl,
      facilitatorUrl: runtime.facilitatorUrl,
      recipientConfigured: runtime.recipientConfigured,
      usdcMintAddress: runtime.usdcMintAddress,
      supportedWallets: SUPPORTED_WALLETS,
    },
    limits: {
      minQuestionLength: SECURITY_LIMITS.MIN_QUESTION_LENGTH,
      maxQuestionLength: SECURITY_LIMITS.MAX_QUESTION_LENGTH,
      maxOutputTokens: SECURITY_LIMITS.MAX_OUTPUT_TOKENS,
      maxRequestBodyBytes: SECURITY_LIMITS.MAX_REQUEST_BODY_BYTES,
      requestTimeoutMs: SECURITY_LIMITS.REQUEST_TIMEOUT_MS,
      rateLimitPerMinute: SECURITY_LIMITS.RATE_LIMIT_MAX_WRITE_REQUESTS,
      liveGeminiRateLimitPerMinute: SECURITY_LIMITS.RATE_LIMIT_MAX_LIVE_GEMINI_REQUESTS,
      liveTtsRateLimitPerMinute: SECURITY_LIMITS.RATE_LIMIT_MAX_LIVE_TTS_REQUESTS,
      maxVoiceTextLength: SECURITY_LIMITS.MAX_VOICE_TEXT_LENGTH,
    },
    voices: runtime.voices,
    features: {
      demoSimulation: true,
      livePaymentsEnabled: runtime.liveSettlementEnabled,
      x402DevnetQuoteReviewEnabled: runtime.liveX402SandboxAvailable,
      liveGeminiEnabled: runtime.liveGeminiAvailable,
      liveGeminiDevBridgeEnabled: runtime.liveGeminiAvailable,
      liveElevenLabsEnabled: runtime.liveElevenLabsAvailable,
      liveElevenLabsDevBridgeEnabled: runtime.liveElevenLabsAvailable,
      voiceRegenerationFree: true,
      mainnetEnabled: false,
    },
  };

  return jsonResponse(payload, {
    status: 200,
    requestId: ctx.requestId,
    headers: rateHeaders,
  });
}
