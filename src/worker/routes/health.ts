import { enforceRateLimit } from '../middleware/rateLimit';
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
  options?: { modelsListerOverride?: GenAIModelsLister }
): Promise<Response> {
  const runtime = resolveWorkerRuntimeConfig(env, ctx.url);
  const verifyParam = ctx.url.searchParams.get('verifyModels')?.trim().toLowerCase();
  const shouldVerifyModels = verifyParam === '1' || verifyParam === 'true';

  let mergedHeaders = { ...rateHeaders };
  let geminiIntegration = runtime.integrations.gemini;

  if (shouldVerifyModels) {
    // Tighter rate limit on upstream models.list verification probe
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

  const payload: HealthApiResponse = {
    application: APPLICATION_NAME,
    version: APPLICATION_VERSION,
    status: 'ok',
    environment: runtime.environment,
    mode: runtime.mode,
    timestamp: new Date().toISOString(),
    requestId: ctx.requestId,
    integrations: {
      ...runtime.integrations,
      gemini: geminiIntegration,
    },
  };

  return jsonResponse(payload, {
    status: 200,
    requestId: ctx.requestId,
    headers: mergedHeaders,
  });
}
