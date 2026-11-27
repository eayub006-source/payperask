import {
  parseBoundedJsonBody,
  validateQuestionInput,
} from '../middleware/validation';
import {
  createBackendProviderRegistry,
  executeVerifiedPaidBriefing,
} from '../services/providerRegistry';
import type { RequestContext, WorkerEnv } from '../types';
import { HttpError } from '../utils/errors';
import { jsonResponse } from '../utils/http';

/**
 * Phase 2A Payment-Gated Ask Route (`POST /api/ask`).
 * Demonstrates and enforces the server-side security boundary:
 * - Validates JSON body & question length limits.
 * - Explicitly ignores any client-sent payment status fields (`paid`, `settled`, etc.).
 * - Never allows AI answer or voice synthesis without server-verified `X-PAYMENT` proof.
 * - Uses live-target providers by default so unverified or live calls never fake live output.
 */
export async function handleAskPost(
  request: Request,
  env: WorkerEnv,
  ctx: RequestContext,
  rateHeaders: Record<string, string>,
  signal: AbortSignal
): Promise<Response> {
  const body = await parseBoundedJsonBody(request);
  const { question, voiceId } = validateQuestionInput(body);

  // Extract header-only cryptographic proof (`X-PAYMENT` / `PAYMENT-SIGNATURE`)
  const paymentHeader =
    request.headers.get('x-payment') ?? request.headers.get('payment-signature');

  // Explicit mode selection: unless client explicitly requests `/api/ask?mode=demo` in DEMO runtime,
  // target the real provider pipeline (which enforces 402 or 503 Unconfigured in Phase 2A).
  const explicitDemoQuery = ctx.url.searchParams.get('mode')?.toLowerCase() === 'demo';
  const registry = createBackendProviderRegistry(env, ctx.url, {
    preferLiveTargets: !explicitDemoQuery,
  });

  if (!explicitDemoQuery && registry.runtimeConfig.mode !== 'LIVE' && !paymentHeader) {
    // Issue standard x402 V2 challenge structure (or 503 if treasury vault isn't configured yet)
    const demoFallbackRegistry = createBackendProviderRegistry(env, ctx.url, {
      preferLiveTargets: false,
    });
    const requirements = await demoFallbackRegistry.payments.createPaymentRequirements({
      question,
      resourcePath: ctx.url.pathname,
    });
    return jsonResponse(
      {
        error: {
          code: 'PAYMENT_REQUIRED',
          message:
            'HTTP 402 Payment Required. Real x402 V2 settlement is not yet enabled in Phase 2A; attach a verified X-PAYMENT header in Phase 2B or pass ?mode=demo with a DEMO header.',
          requestId: ctx.requestId,
          details: { paymentRequirements: requirements },
        },
      },
      {
        status: 402,
        requestId: ctx.requestId,
        headers: rateHeaders,
      }
    );
  }

  if (explicitDemoQuery && registry.runtimeConfig.mode !== 'DEMO') {
    throw new HttpError(403, 'DEMO_MODE_DISABLED', 'DEMO execution is disabled in LIVE mode.');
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
      mode: registry.runtimeConfig.mode,
      settlement: result.settlement,
      answer: result.answer,
      voice: result.voice,
    },
    {
      status: 200,
      requestId: ctx.requestId,
      headers: rateHeaders,
    }
  );
}
