import type { FacilitatorClient } from '@x402/core/http';
import {
  parseBoundedJsonBody,
  validateQuestionInput,
} from '../middleware/validation';
import {
  probeX402FacilitatorCapabilities,
  SolanaX402PaymentProvider,
} from '../providers/solanaX402Provider';
import type { RequestContext, WorkerEnv } from '../types';
import {
  DEVNET_SANDBOX_RECIPIENT_OWNER,
  X402_V2_HEADERS,
} from '../utils/constants';
import {
  isMainnetMisconfigured,
  resolveMerchantRecipientWallet,
  resolveWorkerRuntimeConfig,
} from '../utils/envConfig';
import { HttpError } from '../utils/errors';
import { jsonResponse } from '../utils/http';

/**
 * `GET /api/x402/supported`
 * Queries the configured x402 V2 facilitator `/supported` endpoint server-side
 * and returns a sanitized capability verification report for Solana Devnet (`exact`).
 * Never exposes facilitator credentials.
 */
export async function handleX402SupportedGet(
  env: WorkerEnv,
  ctx: RequestContext,
  rateHeaders: Record<string, string>,
  options?: {
    facilitatorClientOverride?: FacilitatorClient;
    bypassCache?: boolean;
  }
): Promise<Response> {
  if (isMainnetMisconfigured(env)) {
    throw new HttpError(
      400,
      'SOLANA_MAINNET_DISALLOWED',
      'Solana Mainnet is strictly disallowed in Phase 3A. Configure Solana Devnet only.'
    );
  }

  const runtime = resolveWorkerRuntimeConfig(env, ctx.url);
  const snapshot = await probeX402FacilitatorCapabilities({
    facilitatorUrl: runtime.facilitatorUrl,
    facilitatorApiKey: env.X402_FACILITATOR_API_KEY,
    network: runtime.caip2NetworkId,
    facilitatorClientOverride: options?.facilitatorClientOverride,
    bypassCache: options?.bypassCache,
  });

  if (!snapshot.reachable) {
    throw new HttpError(
      snapshot.errorCode === 'X402_FACILITATOR_TIMEOUT' ? 504 : 503,
      snapshot.errorCode ?? 'X402_FACILITATOR_UNAVAILABLE',
      snapshot.errorMessage ?? 'x402 facilitator /supported check failed.'
    );
  }

  return jsonResponse(
    {
      requestId: ctx.requestId,
      protocol: 'x402-v2',
      x402Version: 2,
      scheme: 'exact',
      cluster: runtime.cluster,
      network: runtime.caip2NetworkId,
      expectedGenesisHash: runtime.expectedGenesisHash,
      facilitator: snapshot,
    },
    {
      status: 200,
      requestId: ctx.requestId,
      headers: rateHeaders,
    }
  );
}

/**
 * `POST /api/x402/quote`
 * Issues a genuine HTTP 402 Payment Required challenge using official `@x402/core` +
 * `@x402/svm` (`ExactSvmScheme`) against Solana Devnet (`solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1`)
 * and attaches the standard V2 `PAYMENT-REQUIRED` response header.
 *
 * Used by the Phase 3A Studio Payment Quote & Review UI to inspect real facilitator-verified
 * Devnet USDC payment requirements without silently charging production traffic.
 */
export async function handleX402QuotePost(
  request: Request,
  env: WorkerEnv,
  ctx: RequestContext,
  rateHeaders: Record<string, string>,
  options?: {
    facilitatorClientOverride?: FacilitatorClient;
  }
): Promise<Response> {
  if (isMainnetMisconfigured(env)) {
    throw new HttpError(
      400,
      'SOLANA_MAINNET_DISALLOWED',
      'Solana Mainnet is strictly disallowed in Phase 3A. Configure Solana Devnet only.'
    );
  }

  const body = await parseBoundedJsonBody(request);
  const { question } = validateQuestionInput(body);
  const runtime = resolveWorkerRuntimeConfig(env, ctx.url);

  const recipientAddress =
    resolveMerchantRecipientWallet(env) ?? DEVNET_SANDBOX_RECIPIENT_OWNER;

  const provider = new SolanaX402PaymentProvider({
    cluster: 'solana-devnet',
    amountUsdc: runtime.questionPriceUsdc,
    recipientTokenAccount: recipientAddress,
    facilitatorUrl: runtime.facilitatorUrl,
    facilitatorApiKey: env.X402_FACILITATOR_API_KEY,
    rpcUrl: runtime.solanaRpcUrl,
    liveSettlementEnabled: runtime.liveSettlementEnabled,
    facilitatorClientOverride: options?.facilitatorClientOverride,
  });

  const requirements = await provider.createPaymentRequirements({
    question,
    resourcePath: '/api/ask',
  });

  return jsonResponse(
    {
      error: {
        code: 'PAYMENT_REQUIRED',
        message:
          'HTTP 402 Payment Required: review the 0.20 USDC Solana Devnet x402 V2 quote before signing.',
        requestId: ctx.requestId,
        details: {
          quoteSource: requirements.quoteSource ?? 'LIVE_FACILITATOR',
          runtimeMode: runtime.mode,
          settlementMode: requirements.settlementMode ?? (runtime.liveSettlementEnabled ? 'LIVE' : 'DISABLED'),
          paymentRequirements: requirements,
          recipientConfigured: runtime.recipientConfigured,
          liveSettlementEnabled: runtime.liveSettlementEnabled,
        },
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
