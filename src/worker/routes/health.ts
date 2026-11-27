import type { FacilitatorClient } from '@x402/core/http';
import { enforceRateLimit } from '../middleware/rateLimit';
import { verifyAvailableElevenLabsVoices } from '../providers/elevenLabsProvider';
import {
  type GenAIModelsLister,
  verifyAvailableGeminiModels,
} from '../providers/geminiProvider';
import { probeX402FacilitatorCapabilities } from '../providers/solanaX402Provider';
import type { HealthApiResponse, RequestContext, WorkerEnv } from '../types';
import { APPLICATION_NAME, APPLICATION_VERSION } from '../utils/constants';
import { resolveWorkerRuntimeConfig } from '../utils/envConfig';
import { jsonResponse } from '../utils/http';

export async function handleHealthGet(
  env: WorkerEnv,
  ctx: RequestContext,
  rateHeaders: Record<string, string>,
  options?: {
    modelsListerOverride?: GenAIModelsLister;
    elevenLabsFetchOverride?: typeof fetch;
    facilitatorClientOverride?: FacilitatorClient;
  }
): Promise<Response> {
  const runtime = resolveWorkerRuntimeConfig(env, ctx.url);
  const verifyModelsParam = ctx.url.searchParams.get('verifyModels')?.trim().toLowerCase();
  const shouldVerifyModels = verifyModelsParam === '1' || verifyModelsParam === 'true';

  const verifyVoicesParam = ctx.url.searchParams.get('verifyVoices')?.trim().toLowerCase();
  const shouldVerifyVoices = verifyVoicesParam === '1' || verifyVoicesParam === 'true';

  const testVoicesParam = ctx.url.searchParams.get('testVoices')?.trim().toLowerCase();
  const shouldTestVoiceSynthesis = testVoicesParam === '1' || testVoicesParam === 'true';

  const verifyFacilitatorParam = ctx.url.searchParams
    .get('verifyFacilitator')
    ?.trim()
    .toLowerCase();
  const shouldVerifyFacilitator =
    verifyFacilitatorParam === '1' || verifyFacilitatorParam === 'true';

  let mergedHeaders = { ...rateHeaders };
  let geminiIntegration = runtime.integrations.gemini;
  let elevenLabsIntegration = runtime.integrations.elevenlabs;
  let x402Integration = runtime.integrations.x402Solana;

  if (shouldVerifyModels) {
    const liveRate = enforceRateLimit(ctx.clientIp, 'gemini_live', ctx.startedAtMs);
    mergedHeaders = {
      ...mergedHeaders,
      ...liveRate.headers,
    };

    const modelVerification = await verifyAvailableGeminiModels({
      apiKey: env.GEMINI_API_KEY,
      configuredModel: runtime.geminiModel,
      apiVersion: runtime.geminiApiVersion,
      modelsListerOverride: options?.modelsListerOverride,
    });

    geminiIntegration = {
      ...geminiIntegration,
      modelVerification,
    };
  }

  if (shouldVerifyVoices || shouldTestVoiceSynthesis) {
    const liveTtsRate = enforceRateLimit(ctx.clientIp, 'elevenlabs_live', ctx.startedAtMs);
    mergedHeaders = {
      ...mergedHeaders,
      ...liveTtsRate.headers,
    };

    const voiceVerification = await verifyAvailableElevenLabsVoices({
      apiKey: env.ELEVENLABS_API_KEY,
      configuredModel: runtime.elevenLabsModel,
      outputFormat: runtime.elevenLabsOutputFormat,
      synthesizeSample: shouldTestVoiceSynthesis,
      fetchOverride: options?.elevenLabsFetchOverride,
    });

    elevenLabsIntegration = {
      ...elevenLabsIntegration,
      voiceVerification,
    };
  }

  if (shouldVerifyFacilitator) {
    const facilitatorVerification = await probeX402FacilitatorCapabilities({
      facilitatorUrl: runtime.facilitatorUrl,
      facilitatorApiKey: env.X402_FACILITATOR_API_KEY,
      network: runtime.caip2NetworkId,
      facilitatorClientOverride: options?.facilitatorClientOverride,
    });
    x402Integration = {
      ...x402Integration,
      facilitatorVerification,
    };
  }

  const payload: HealthApiResponse = {
    application: APPLICATION_NAME,
    version: APPLICATION_VERSION,
    status: 'ok',
    environment: runtime.environment,
    mode: runtime.mode,
    subsystemModes: {
      gemini: runtime.liveGeminiAvailable ? 'LIVE' : 'DEMO',
      elevenlabs: runtime.liveElevenLabsAvailable ? 'LIVE' : 'DEMO',
      payments: runtime.liveSettlementEnabled ? 'LIVE' : 'DEMO',
    },
    timestamp: new Date().toISOString(),
    requestId: ctx.requestId,
    integrations: {
      ...runtime.integrations,
      gemini: geminiIntegration,
      elevenlabs: elevenLabsIntegration,
      x402Solana: x402Integration,
    },
  };

  return jsonResponse(payload, {
    status: 200,
    requestId: ctx.requestId,
    headers: mergedHeaders,
  });
}
