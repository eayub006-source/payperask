import type { HealthApiResponse, RequestContext, WorkerEnv } from '../types';
import { APPLICATION_NAME, APPLICATION_VERSION } from '../utils/constants';
import { resolveWorkerRuntimeConfig } from '../utils/envConfig';
import { jsonResponse } from '../utils/http';

export function handleHealthGet(
  env: WorkerEnv,
  ctx: RequestContext,
  rateHeaders: Record<string, string>
): Response {
  const runtime = resolveWorkerRuntimeConfig(env, ctx.url);

  const payload: HealthApiResponse = {
    application: APPLICATION_NAME,
    version: APPLICATION_VERSION,
    status: 'ok',
    environment: runtime.environment,
    mode: runtime.mode,
    timestamp: new Date().toISOString(),
    requestId: ctx.requestId,
    integrations: runtime.integrations,
  };

  return jsonResponse(payload, {
    status: 200,
    requestId: ctx.requestId,
    headers: rateHeaders,
  });
}
