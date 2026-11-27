import type { TransactionPartialSigner } from '@solana/kit';
import { x402Client, x402HTTPClient } from '@x402/core/client';
import type { PaymentRequired } from '@x402/core/types';
import { ExactSvmScheme } from '@x402/svm/exact/client';
import type {
  AIAnswerResult,
  PaymentAuthorizationResult,
  PaymentQuote,
  SynthesizedVoiceResult,
} from '../../types';
import { appConfig } from '../../utils/env';
import {
  DEFAULT_SOLANA_DEVNET_RPC,
  SOLANA_DEVNET_CAIP2,
  SOLANA_DEVNET_USDC_MINT,
} from './solanaDevnetRpc';

export interface X402QuoteEnvelope {
  quote: PaymentQuote;
  paymentRequired: PaymentRequired;
  paymentRequiredHeader: string;
  feePayer: string;
  asset: string;
  atomicAmount: string;
  recipientConfigured: boolean;
  liveSettlementEnabled: boolean;
}

export interface X402FacilitatorSupportedSummary {
  reachable: boolean;
  facilitatorUrl: string;
  supportsV2: boolean;
  supportsExactDevnet: boolean;
  network: string;
  feePayer: string | null;
  acceptedAsset: string;
  acceptedAssetDecimals: number;
}

/**
 * Queries `/api/x402/supported` on the PayPerAsk Worker to verify live x402 V2
 * facilitator capabilities on Solana Devnet (`solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1`).
 */
export async function fetchX402SupportedCapabilities(
  signal?: AbortSignal
): Promise<X402FacilitatorSupportedSummary> {
  const response = await fetch(`${appConfig.apiBasePath}/x402/supported`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  const json = (await response.json()) as {
    facilitator?: X402FacilitatorSupportedSummary;
    error?: { message?: string };
  };

  if (!response.ok || !json.facilitator) {
    throw new Error(
      json.error?.message || `Facilitator capability check failed (HTTP ${response.status}).`
    );
  }

  return json.facilitator;
}

/**
 * Requests an authentic HTTP 402 x402 V2 quote from `POST /api/x402/quote` and decodes
 * the official `PAYMENT-REQUIRED` header via `x402HTTPClient.getPaymentRequiredResponse`
 * (`@x402/core/client`) — zero manual Base64 protocol header parsing.
 */
export async function requestX402DevnetQuote(params: {
  question: string;
  signal?: AbortSignal;
}): Promise<X402QuoteEnvelope> {
  const response = await fetch(`${appConfig.apiBasePath}/x402/quote`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ question: params.question }),
    signal: params.signal,
  });

  const body = (await response.json().catch(() => ({}))) as {
    error?: {
      code?: string;
      message?: string;
      details?: {
        paymentRequirements?: {
          quoteId?: string;
          amountUsdc?: number;
          payTo?: string;
          expiresAt?: string;
        };
        recipientConfigured?: boolean;
        liveSettlementEnabled?: boolean;
      };
    };
  };

  if (response.status !== 402) {
    throw new Error(
      body.error?.message || `Expected HTTP 402 quote response; received HTTP ${response.status}.`
    );
  }

  const probeClient = new x402HTTPClient(new x402Client());
  const paymentRequired = probeClient.getPaymentRequiredResponse(
    (headerName) => response.headers.get(headerName),
    body
  );

  if (paymentRequired.x402Version !== 2) {
    throw new Error(
      `Unsupported x402 protocol version (${String(paymentRequired.x402Version)}); expected V2.`
    );
  }

  const primaryAccept = paymentRequired.accepts.find(
    (req) => req.scheme === 'exact' && req.network === SOLANA_DEVNET_CAIP2
  );

  if (!primaryAccept) {
    throw new Error(
      'Server 402 response did not include an x402 V2 exact requirement for Solana Devnet.'
    );
  }

  if (primaryAccept.asset !== SOLANA_DEVNET_USDC_MINT) {
    throw new Error(
      `Unexpected SPL mint in 402 quote (${primaryAccept.asset}); expected verified Devnet USDC.`
    );
  }

  const feePayer =
    typeof primaryAccept.extra?.feePayer === 'string' ? primaryAccept.extra.feePayer : '';
  if (!feePayer) {
    throw new Error('402 quote missing facilitator feePayer in extra metadata.');
  }

  const atomicAmount = primaryAccept.amount;
  const amountUsdc = Number((Number(atomicAmount) / 1_000_000).toFixed(2));
  const details = body.error?.details;
  const quoteId =
    details?.paymentRequirements?.quoteId ??
    (typeof primaryAccept.extra?.quoteId === 'string'
      ? primaryAccept.extra.quoteId
      : `q402_${Date.now()}`);
  const expiresAt =
    details?.paymentRequirements?.expiresAt ??
    new Date(Date.now() + primaryAccept.maxTimeoutSeconds * 1000).toISOString();

  const paymentRequiredHeader = response.headers.get('PAYMENT-REQUIRED') ?? '';

  return {
    quote: {
      questionId: quoteId,
      amountUsdc,
      currency: 'USDC',
      protocol: 'x402-v2',
      network: 'solana-devnet',
      recipientAddress: primaryAccept.payTo,
      expiresAt,
      mode: 'LIVE',
    },
    paymentRequired,
    paymentRequiredHeader,
    feePayer,
    asset: primaryAccept.asset,
    atomicAmount,
    recipientConfigured: Boolean(details?.recipientConfigured),
    liveSettlementEnabled: Boolean(details?.liveSettlementEnabled),
  };
}

/**
 * Builds and partially signs a Solana Devnet SPL `TransferChecked` transaction using
 * official `@x402/core/client` + `@x402/svm/exact/client` (`ExactSvmScheme`) and encodes
 * the official V2 `PAYMENT-SIGNATURE` HTTP header via `x402HTTPClient.encodePaymentSignatureHeader`.
 *
 * Security invariant: Never initiates signing unless explicitly invoked by user action after
 * reviewing the 0.20 USDC quote. Never logs or persists the resulting `PAYMENT-SIGNATURE` header.
 */
export async function signX402DevnetPaymentHeader(params: {
  signer: TransactionPartialSigner;
  paymentRequired: PaymentRequired;
  rpcUrl?: string;
}): Promise<{ headers: Record<string, string> }> {
  const svmScheme = new ExactSvmScheme(params.signer, {
    rpcUrl: params.rpcUrl ?? DEFAULT_SOLANA_DEVNET_RPC,
    transactionVersions: [0],
  });

  const coreClient = new x402Client().register(SOLANA_DEVNET_CAIP2, svmScheme);
  const httpClient = new x402HTTPClient(coreClient);

  const payload = await httpClient.createPaymentPayload(params.paymentRequired);
  const headers = httpClient.encodePaymentSignatureHeader(payload);

  return { headers };
}

/**
 * Submits a signed x402 V2 `PAYMENT-SIGNATURE` request to `POST /api/ask` and validates
 * the official `PAYMENT-RESPONSE` settlement receipt via `x402HTTPClient.getPaymentSettleResponse`.
 * Never claims payment succeeded unless `settleResponse.success === true` and a real transaction
 * signature is confirmed.
 */
export async function submitSignedX402Ask(params: {
  question: string;
  voiceId: string;
  quote: PaymentQuote;
  paymentHeaders: Record<string, string>;
  skipTtsSynthesis?: boolean;
  signal?: AbortSignal;
}): Promise<{
  authorization: PaymentAuthorizationResult;
  answer: AIAnswerResult;
  voice: SynthesizedVoiceResult;
  voiceWarning?: { code: string; message: string };
}> {
  const response = await fetch(`${appConfig.apiBasePath}/ask`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...params.paymentHeaders,
    },
    body: JSON.stringify({
      question: params.question,
      voiceId: params.voiceId,
      ...(params.skipTtsSynthesis ? { skipTtsSynthesis: true } : {}),
    }),
    signal: params.signal,
  });

  const json = (await response.json().catch(() => ({}))) as {
    settlement?: {
      settled: boolean;
      transactionSignature: string | null;
      settledAt: string;
    };
    answer?: AIAnswerResult;
    voice?: SynthesizedVoiceResult;
    voiceWarning?: { code: string; message: string };
    error?: { code?: string; message?: string };
  };

  if (!response.ok) {
    throw new Error(
      json.error?.message || `x402 settlement rejected by server (HTTP ${response.status}).`
    );
  }

  const httpClient = new x402HTTPClient(new x402Client());
  const settleReceipt = httpClient.getPaymentSettleResponse((name) =>
    response.headers.get(name)
  );

  if (
    !settleReceipt.success ||
    !settleReceipt.transaction ||
    !json.settlement?.settled ||
    !json.answer ||
    !json.voice
  ) {
    throw new Error('Server did not return a confirmed x402 V2 settlement transaction receipt.');
  }

  return {
    authorization: {
      transactionId: settleReceipt.transaction,
      quoteId: params.quote.questionId,
      amountUsdc: params.quote.amountUsdc,
      currency: 'USDC',
      network: 'solana-devnet',
      status: 'LIVE_SETTLED',
      authorizedAt: json.settlement.settledAt,
      mode: 'LIVE',
      paymentProofHeader: '[REDACTED_X402_V2_SIGNATURE]',
    },
    answer: json.answer,
    voice: json.voice,
    voiceWarning: json.voiceWarning,
  };
}
