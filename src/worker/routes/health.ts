import { enforceRateLimit } from '../middleware/rateLimit';
import { verifyAvailableElevenLabsVoices } from '../providers/elevenLabsProvider';
import {
  type GenAIModelsLister,
  verifyAvailableGeminiModels,
} from '../providers/geminiProvider';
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
  }
): Promise<Response> {
  const runtime = resolveWorkerRuntimeConfig(env, ctx.url);
  const verifyModelsParam = ctx.url.searchParams.get('verifyModels')?.trim().toLowerCase();
  const shouldVerifyModels = verifyModelsParam === '1' || verifyModelsParam === 'true';

  const verifyVoicesParam = ctx.url.searchParams.get('verifyVoices')?.trim().toLowerCase();
  const shouldVerifyVoices = verifyVoicesParam === '1' || verifyVoicesParam === 'true';

  const testVoicesParam = ctx.url.searchParams.get('testVoices')?.trim().toLowerCase();
  const shouldTestVoiceSynthesis = testVoicesParam === '1' || testVoicesParam === 'true';

  let mergedHeaders = { ...rateHeaders };
  let geminiIntegration = runtime.integrations.gemini;
  let elevenLabsIntegration = runtime.integrations.elevenlabs;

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

  const payload: HealthApiResponse = {
    application: APPLICATION_NAME,
    version: APPLICATION_VERSION,
    status: 'ok',
    environment: runtime.environment,
    mode: runtime.mode,
    subsystemModes: {
      gemini: runtime.liveGeminiAvailable ? 'LIVE' : 'DEMO',
      elevenlabs: runtime.liveElevenLabsAvailable ? 'LIVE' : 'DEMO',
      payments: 'DEMO',
    },
    timestamp: new Date().toISOString(),
    requestId: ctx.requestId,
    integrations: {
      ...runtime.integrations,
      gemini: geminiIntegration,
      elevenlabs: elevenLabsIntegration,
    },
  };

  return jsonResponse(payload, {
    status: 200,
    requestId: ctx.requestId,
    headers: mergedHeaders,
  });
}
