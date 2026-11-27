import type { FacilitatorClient } from '@x402/core/http';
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
import { X402_V2_HEADERS } from '../utils/constants';
import { isMainnetMisconfigured } from '../utils/envConfig';
import { HttpError } from '../utils/errors';
import { jsonResponse } from '../utils/http';

/**
 * Payment-Gated Ask Route (`POST /api/ask`).
 * Enforces the server-side x402 V2 security boundary:
 * - Validates JSON body & question length limits.
 * - Explicitly ignores any client-sent payment status fields (`paid`, `settled`, etc.).
 * - Rejects legacy V1 `X-PAYMENT` headers when used without V2 `PAYMENT-SIGNATURE` in live x402 mode.
 * - Emits standard x402 V2 `PAYMENT-REQUIRED` on HTTP 402 challenges and `PAYMENT-RESPONSE` on 200 settlements.
 * - Never allows AI answer or voice synthesis without server-verified + settled payment proof.
 * - Keeps Phase 3A production isolated unless `X402_LIVE_SETTLEMENT_ENABLED=true` is explicitly configured.
 */
export async function handleAskPost(
  request: Request,
  env: WorkerEnv,
  ctx: RequestContext,
  rateHeaders: Record<string, string>,
  signal: AbortSignal,
  options?: {
    facilitatorClientOverride?: FacilitatorClient;
    geminiClientOverride?: GenAIContentGenerator;
    elevenLabsFetchOverride?: typeof fetch;
    liveSettlementEnabledOverride?: boolean;
  }
): Promise<Response> {
  if (isMainnetMisconfigured(env)) {
    throw new HttpError(
      400,
      'SOLANA_MAINNET_DISALLOWED',
      'Solana Mainnet is disallowed in Phase 3A. Only Solana Devnet is supported.'
    );
  }

  const body = await parseBoundedJsonBody(request);
  const { question, voiceId } = validateQuestionInput(body);
  const skipTtsSynthesis =
    typeof body === 'object' &&
    body !== null &&
    (body as Record<string, unknown>).skipTtsSynthesis === true;

  // Official x402 V2 header: `PAYMENT-SIGNATURE`
  const paymentSignatureHeader = request.headers.get('payment-signature');
  const legacyV1Header = request.headers.get('x-payment');

  const explicitDemoQuery = ctx.url.searchParams.get('mode')?.toLowerCase() === 'demo';

  // Reject legacy V1 header on live route; allow internal demo bridge header ONLY when `?mode=demo`
  if (!explicitDemoQuery && legacyV1Header && !paymentSignatureHeader) {
    throw new HttpError(
      400,
      'LEGACY_X402_V1_HEADER_REJECTED',
      'Legacy x402 V1 header is not supported. Submit official x402 V2 PAYMENT-SIGNATURE header.'
    );
  }

  const paymentHeader = explicitDemoQuery
    ? (paymentSignatureHeader ?? legacyV1Header)
    : paymentSignatureHeader;

  const registry = createBackendProviderRegistry(env, ctx.url, {
    preferLiveTargets: !explicitDemoQuery,
    facilitatorClientOverride: options?.facilitatorClientOverride,
    geminiClientOverride: options?.geminiClientOverride,
    elevenLabsFetchOverride: options?.elevenLabsFetchOverride,
    liveSettlementEnabledOverride: options?.liveSettlementEnabledOverride,
  });

  if (
    !explicitDemoQuery &&
    !registry.runtimeConfig.liveSettlementEnabled &&
    !options?.liveSettlementEnabledOverride &&
    !paymentHeader
  ) {
    // Issue standard x402 V2 HTTP 402 challenge with official `PAYMENT-REQUIRED` header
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
            'HTTP 402 Payment Required. Attach a valid x402 V2 PAYMENT-SIGNATURE header or pass ?mode=demo for DEMO execution.',
          requestId: ctx.requestId,
          details: { paymentRequirements: requirements },
        },
      },
      {
        status: 402,
        requestId: ctx.requestId,
        headers: {
          ...rateHeaders,
          ...(requirements.paymentRequiredHeader
            ? {
                [X402_V2_HEADERS.PAYMENT_REQUIRED]: requirements.paymentRequiredHeader,
                'Access-Control-Expose-Headers': `${X402_V2_HEADERS.PAYMENT_REQUIRED}, ${X402_V2_HEADERS.PAYMENT_RESPONSE}, X-Request-Id`,
              }
            : {}),
        },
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
    skipTtsSynthesis,
    signal,
  });

  const responseMode = explicitDemoQuery ? 'DEMO' : result.settlement.mode;

  return jsonResponse(
    {
      requestId: ctx.requestId,
      mode: responseMode,
      settlement: result.settlement,
      answer: result.answer,
      voice: result.voice,
      ...(result.voiceWarning ? { voiceWarning: result.voiceWarning } : {}),
    },
    {
      status: 200,
      requestId: ctx.requestId,
      headers: {
        ...rateHeaders,
        ...(result.settlement.paymentResponseHeader
          ? {
              [X402_V2_HEADERS.PAYMENT_RESPONSE]: result.settlement.paymentResponseHeader,
              'Access-Control-Expose-Headers': `${X402_V2_HEADERS.PAYMENT_REQUIRED}, ${X402_V2_HEADERS.PAYMENT_RESPONSE}, X-Request-Id`,
            }
          : {}),
      },
    }
  );
}
