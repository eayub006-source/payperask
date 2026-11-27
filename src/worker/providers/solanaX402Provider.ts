import type {
  CreatePaymentRequirementsInput,
  PaymentProcessingService,
} from '../services/interfaces';
import type {
  Caip2SolanaNetwork,
  PaymentSettlementInput,
  PaymentSettlementOutcome,
  PaymentVerificationInput,
  PaymentVerificationOutcome,
  ProviderSelectionMode,
  SolanaClusterSlug,
  X402PaymentRequirements,
} from '../types';
import {
  DEMO_PLACEHOLDER_TREASURY,
  SECURITY_LIMITS,
  SOLANA_CAIP2_BY_CLUSTER,
  SOLANA_DEVNET_USDC_MINT,
} from '../utils/constants';
import { UnconfiguredProviderError } from '../utils/errors';
import { createRequestId, sha256Hex, usdcToAtomicUnits } from '../utils/http';

export interface X402ProviderConfig {
  cluster: SolanaClusterSlug;
  amountUsdc: number;
  recipientTokenAccount?: string;
  facilitatorUrl?: string;
}

/**
 * Explicit DEMO x402 V2 Payment Provider (server-side counterpart).
 * Produces deterministic `DEMO`-tagged x402 V2 requirement envelopes for inspection/testing,
 * while strictly refusing any unverified or spoofed frontend status flags.
 */
export class DemoServerX402PaymentProvider implements PaymentProcessingService {
  public readonly providerId = 'demo-x402-v2-solana-devnet';
  public readonly selectionMode: ProviderSelectionMode = 'demo';
  private readonly cluster: SolanaClusterSlug;
  private readonly network: Caip2SolanaNetwork;
  private readonly amountUsdc: number;

  constructor(config: Pick<X402ProviderConfig, 'cluster' | 'amountUsdc'>) {
    this.cluster = config.cluster;
    this.network = SOLANA_CAIP2_BY_CLUSTER[config.cluster];
    this.amountUsdc = config.amountUsdc;
  }

  async createPaymentRequirements(
    input: CreatePaymentRequirementsInput
  ): Promise<X402PaymentRequirements> {
    const questionSha256 = await sha256Hex(input.question.trim());
    const expiresAt = new Date(
      Date.now() + SECURITY_LIMITS.QUOTE_TTL_SECONDS * 1000
    ).toISOString();

    return {
      x402Version: 2,
      scheme: 'exact',
      network: this.network,
      cluster: this.cluster,
      maxAmountRequired: usdcToAtomicUnits(this.amountUsdc),
      amountUsdc: this.amountUsdc,
      asset: SOLANA_DEVNET_USDC_MINT,
      payTo: DEMO_PLACEHOLDER_TREASURY,
      resource: input.resourcePath,
      description: 'PayPerAsk AI Briefing + Voice Synthesis (DEMO Quote)',
      mimeType: 'application/json',
      maxTimeoutSeconds: SECURITY_LIMITS.QUOTE_TTL_SECONDS,
      quoteId: `demo_q402_${createRequestId().slice(0, 12)}`,
      questionSha256,
      expiresAt,
      mode: 'DEMO',
    };
  }

  async verifyPayment(input: PaymentVerificationInput): Promise<PaymentVerificationOutcome> {
    // Security invariant: never trust frontend payment flags or accept missing headers
    if (!input.paymentHeader || !input.paymentHeader.trim()) {
      return {
        verified: false,
        quoteId: input.requirements.quoteId,
        network: this.network,
        mode: 'DEMO',
        failureReason: 'Missing X-PAYMENT proof header.',
      };
    }

    // Even in DEMO mode on the server, reject anything that is not an explicit demo header
    if (!input.paymentHeader.startsWith('x402-v2 demo_sig=')) {
      return {
        verified: false,
        quoteId: input.requirements.quoteId,
        network: this.network,
        mode: 'DEMO',
        failureReason: 'Invalid DEMO X-PAYMENT header format.',
      };
    }

    return {
      verified: true,
      quoteId: input.requirements.quoteId,
      network: this.network,
      mode: 'DEMO',
    };
  }

  async settlePayment(input: PaymentSettlementInput): Promise<PaymentSettlementOutcome> {
    if (!input.verification.verified) {
      return {
        settled: false,
        transactionSignature: null,
        settledAt: new Date().toISOString(),
        network: this.network,
        amountAtomicUnits: input.requirements.maxAmountRequired,
        mode: 'DEMO',
        failureReason: 'Cannot settle an unverified payment.',
      };
    }

    return {
      settled: true,
      transactionSignature: `DEMO_SETTLED_${createRequestId().slice(0, 12)}`,
      settledAt: new Date().toISOString(),
      network: this.network,
      amountAtomicUnits: input.requirements.maxAmountRequired,
      mode: 'DEMO',
    };
  }
}

/**
 * Prepared Solana x402 V2 (`exact` scheme, Devnet USDC) Payment Provider (Phase 2A foundation).
 * Never trusts client-reported payment state and refuses settlement until Phase 2B facilitator wiring is enabled.
 */
export class SolanaX402PaymentProvider implements PaymentProcessingService {
  public readonly providerId = 'solana-x402-v2-exact';
  public readonly selectionMode: ProviderSelectionMode = 'live_unconfigured';
  private readonly cluster: SolanaClusterSlug;
  private readonly network: Caip2SolanaNetwork;
  private readonly amountUsdc: number;
  private readonly recipientTokenAccount?: string;
  private readonly facilitatorUrl?: string;

  constructor(config: X402ProviderConfig) {
    this.cluster = config.cluster;
    this.network = SOLANA_CAIP2_BY_CLUSTER[config.cluster];
    this.amountUsdc = config.amountUsdc;
    this.recipientTokenAccount = config.recipientTokenAccount;
    this.facilitatorUrl = config.facilitatorUrl;
  }

  async createPaymentRequirements(
    input: CreatePaymentRequirementsInput
  ): Promise<X402PaymentRequirements> {
    if (!this.recipientTokenAccount || !this.facilitatorUrl) {
      throw new UnconfiguredProviderError(
        'SolanaX402PaymentProvider',
        'missing X402_RECIPIENT_USDC_TOKEN_ACCOUNT or X402_FACILITATOR_URL'
      );
    }

    const questionSha256 = await sha256Hex(input.question.trim());
    const expiresAt = new Date(
      Date.now() + SECURITY_LIMITS.QUOTE_TTL_SECONDS * 1000
    ).toISOString();

    return {
      x402Version: 2,
      scheme: 'exact',
      network: this.network,
      cluster: this.cluster,
      maxAmountRequired: usdcToAtomicUnits(this.amountUsdc),
      amountUsdc: this.amountUsdc,
      asset: SOLANA_DEVNET_USDC_MINT,
      payTo: this.recipientTokenAccount,
      resource: input.resourcePath,
      description: 'PayPerAsk AI Briefing + Voice Synthesis',
      mimeType: 'application/json',
      maxTimeoutSeconds: SECURITY_LIMITS.QUOTE_TTL_SECONDS,
      quoteId: `q402_${createRequestId()}`,
      questionSha256,
      expiresAt,
      mode: 'LIVE',
    };
  }

  async verifyPayment(_input: PaymentVerificationInput): Promise<PaymentVerificationOutcome> {
    throw new UnconfiguredProviderError(
      'SolanaX402PaymentProvider.verifyPayment',
      'real x402 V2 facilitator verification is intentionally disabled in Phase 2A'
    );
  }

  async settlePayment(_input: PaymentSettlementInput): Promise<PaymentSettlementOutcome> {
    throw new UnconfiguredProviderError(
      'SolanaX402PaymentProvider.settlePayment',
      'real x402 V2 Devnet USDC settlement is intentionally disabled in Phase 2A'
    );
  }
}
