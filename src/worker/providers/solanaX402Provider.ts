import {
  decodePaymentSignatureHeader,
  encodePaymentRequiredHeader,
  encodePaymentResponseHeader,
  FacilitatorResponseError,
  FacilitatorTimeoutError,
  HTTPFacilitatorClient,
  type FacilitatorClient,
} from '@x402/core/http';
import { x402ResourceServer } from '@x402/core/server';
import type {
  PaymentPayload,
  PaymentRequired,
  PaymentRequirements,
  SettleResponse,
} from '@x402/core/types';
import { getDefaultAsset, SettlementCache } from '@x402/svm';
import { ExactSvmScheme } from '@x402/svm/exact/server';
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
  X402FacilitatorCapabilitySnapshot,
  X402PaymentRequirements,
} from '../types';
import {
  DEFAULT_X402_FACILITATOR_URL,
  DEMO_PLACEHOLDER_TREASURY,
  SECURITY_LIMITS,
  SOLANA_CAIP2_BY_CLUSTER,
  SOLANA_DEVNET_USDC_MINT,
  USDC_DECIMALS,
} from '../utils/constants';
import { hasNonEmptySecret } from '../utils/envConfig';
import { HttpError, UnconfiguredProviderError } from '../utils/errors';
import { createRequestId, sha256Hex, usdcToAtomicUnits } from '../utils/http';

export interface X402ProviderConfig {
  cluster: SolanaClusterSlug;
  amountUsdc: number;
  recipientTokenAccount?: string;
  facilitatorUrl?: string;
  facilitatorApiKey?: string;
  rpcUrl?: string;
  liveSettlementEnabled?: boolean;
  facilitatorClientOverride?: FacilitatorClient;
}

/**
 * In-isolate replay & idempotency stores.
 * - `inFlightSettlementCache` uses `@x402/svm` `SettlementCache` to block concurrent duplicate settles.
 * - `completedPaymentDigests` records settled payload SHA-256 digests (`TTL = 30 min`, bounded to 1024 entries)
 *   so replaying an already-settled `PAYMENT-SIGNATURE` header is deterministically rejected.
 *
 * Security note: Only irreversible SHA-256 digests of payment payloads are stored — never raw
 * `PAYMENT-SIGNATURE` headers, signed transactions, or authorization secrets.
 */
let inFlightSettlementCache = new SettlementCache();
const completedPaymentDigests = new Map<string, { settledAtMs: number; txSignature: string }>();
const MAX_COMPLETED_DIGESTS = 1024;
const COMPLETED_DIGEST_TTL_MS = 30 * 60_000;

interface CachedFacilitatorProbe {
  expiresAtMs: number;
  snapshot: X402FacilitatorCapabilitySnapshot;
}

let cachedFacilitatorProbe: CachedFacilitatorProbe | null = null;

export function resetX402StateForTests(): void {
  inFlightSettlementCache = new SettlementCache();
  completedPaymentDigests.clear();
  cachedFacilitatorProbe = null;
}

function pruneCompletedDigests(nowMs: number): void {
  if (completedPaymentDigests.size < MAX_COMPLETED_DIGESTS) return;
  for (const [digest, meta] of completedPaymentDigests.entries()) {
    if (nowMs - meta.settledAtMs >= COMPLETED_DIGEST_TTL_MS) {
      completedPaymentDigests.delete(digest);
    }
  }
  if (completedPaymentDigests.size >= MAX_COMPLETED_DIGESTS) {
    const oldest = completedPaymentDigests.keys().next().value;
    if (oldest !== undefined) {
      completedPaymentDigests.delete(oldest);
    }
  }
}

function isDigestAlreadySettled(digest: string, nowMs = Date.now()): boolean {
  const existing = completedPaymentDigests.get(digest);
  if (!existing) return false;
  if (nowMs - existing.settledAtMs >= COMPLETED_DIGEST_TTL_MS) {
    completedPaymentDigests.delete(digest);
    return false;
  }
  return true;
}

function recordCompletedDigest(digest: string, txSignature: string, nowMs = Date.now()): void {
  pruneCompletedDigests(nowMs);
  completedPaymentDigests.set(digest, { settledAtMs: nowMs, txSignature });
}

function createConfiguredFacilitatorClient(params: {
  facilitatorUrl: string;
  facilitatorApiKey?: string;
  timeoutMs?: number;
  override?: FacilitatorClient;
}): FacilitatorClient {
  if (params.override) {
    return params.override;
  }

  const trimmedToken = params.facilitatorApiKey?.trim();
  const validToken = hasNonEmptySecret(trimmedToken) ? trimmedToken : undefined;

  return new HTTPFacilitatorClient({
    url: params.facilitatorUrl,
    timeoutMs: params.timeoutMs ?? 12_000,
    ...(validToken
      ? {
          createAuthHeaders: async () => {
            const auth = { Authorization: `Bearer ${validToken}` };
            return {
              verify: auth,
              settle: auth,
              supported: auth,
            };
          },
        }
      : {}),
  });
}

/**
 * Queries the x402 V2 facilitator `/supported` endpoint via `HTTPFacilitatorClient`
 * and verifies operational support for:
 * - `x402Version === 2`
 * - `scheme === 'exact'`
 * - `network === 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1'`
 * - Official Devnet USDC asset (`getDefaultAsset` -> `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`, 6 decimals)
 * - Facilitator `feePayer` sponsor address (`extra.feePayer`)
 */
export async function probeX402FacilitatorCapabilities(params?: {
  facilitatorUrl?: string;
  facilitatorApiKey?: string;
  network?: Caip2SolanaNetwork;
  facilitatorClientOverride?: FacilitatorClient;
  bypassCache?: boolean;
}): Promise<X402FacilitatorCapabilitySnapshot> {
  const facilitatorUrl = (
    params?.facilitatorUrl?.trim() || DEFAULT_X402_FACILITATOR_URL
  ).replace(/\/+$/, '');
  const network: Caip2SolanaNetwork =
    params?.network ?? SOLANA_CAIP2_BY_CLUSTER['solana-devnet'];

  const defaultAsset = getDefaultAsset(network);
  const nowMs = Date.now();

  if (
    !params?.bypassCache &&
    !params?.facilitatorClientOverride &&
    cachedFacilitatorProbe &&
    cachedFacilitatorProbe.expiresAtMs > nowMs &&
    cachedFacilitatorProbe.snapshot.facilitatorUrl === facilitatorUrl
  ) {
    return cachedFacilitatorProbe.snapshot;
  }

  const client = createConfiguredFacilitatorClient({
    facilitatorUrl,
    facilitatorApiKey: params?.facilitatorApiKey,
    timeoutMs: 10_000,
    override: params?.facilitatorClientOverride,
  });

  try {
    const supported = await client.getSupported();
    const kinds = Array.isArray(supported?.kinds) ? supported.kinds : [];
    const supportsV2 = kinds.some((k) => k?.x402Version === 2);
    const exactDevnetKind = kinds.find(
      (k) => k?.x402Version === 2 && k?.scheme === 'exact' && k?.network === network
    );

    const rawFeePayer = exactDevnetKind?.extra?.feePayer;
    const feePayer = typeof rawFeePayer === 'string' && rawFeePayer.trim() ? rawFeePayer.trim() : null;
    const rawTxVersions = exactDevnetKind?.extra?.transactionVersions;
    const transactionVersions = Array.isArray(rawTxVersions)
      ? rawTxVersions.filter((v): v is number => typeof v === 'number')
      : [0];

    const snapshot: X402FacilitatorCapabilitySnapshot = {
      checkedAt: new Date().toISOString(),
      facilitatorUrl,
      reachable: true,
      supportsV2,
      supportsExactDevnet: Boolean(exactDevnetKind && feePayer),
      network,
      feePayer,
      transactionVersions,
      acceptedAsset: defaultAsset.asset,
      acceptedAssetDecimals: defaultAsset.decimals ?? USDC_DECIMALS,
      extensions: Array.isArray(supported?.extensions) ? supported.extensions : [],
    };

    if (!params?.facilitatorClientOverride) {
      cachedFacilitatorProbe = {
        expiresAtMs: Date.now() + 60_000,
        snapshot,
      };
    }

    return snapshot;
  } catch (err) {
    const isTimeout =
      err instanceof FacilitatorTimeoutError ||
      (err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError'));

    return {
      checkedAt: new Date().toISOString(),
      facilitatorUrl,
      reachable: false,
      supportsV2: false,
      supportsExactDevnet: false,
      network,
      feePayer: null,
      transactionVersions: [],
      acceptedAsset: defaultAsset.asset,
      acceptedAssetDecimals: defaultAsset.decimals ?? USDC_DECIMALS,
      extensions: [],
      errorCode: isTimeout ? 'X402_FACILITATOR_TIMEOUT' : 'X402_FACILITATOR_UNREACHABLE',
      errorMessage: isTimeout
        ? 'Facilitator /supported capability check timed out.'
        : 'Could not reach x402 facilitator /supported endpoint.',
    };
  }
}

/**
 * Builds a canonical `@x402/core` V2 `PaymentRequired` object and encodes it with
 * `encodePaymentRequiredHeader` (never manual Base64 string concatenation).
 */
export function buildEncodedPaymentRequiredHeader(
  requirements: X402PaymentRequirements
): string {
  const atomicAmount = requirements.amount ?? requirements.maxAmountRequired;
  const v2Requirements: PaymentRequirements = {
    scheme: 'exact',
    network: requirements.network,
    asset: requirements.asset,
    amount: atomicAmount,
    payTo: requirements.payTo,
    maxTimeoutSeconds: requirements.maxTimeoutSeconds,
    extra: {
      ...(requirements.extra ?? {}),
      quoteId: requirements.quoteId,
      expiresAt: requirements.expiresAt,
      mode: requirements.mode,
    },
  };

  const paymentRequired: PaymentRequired = {
    x402Version: 2,
    error: 'HTTP 402 Payment Required',
    resource: {
      url: requirements.resource,
      description: requirements.description,
      mimeType: requirements.mimeType,
    },
    accepts: [v2Requirements],
  };

  return encodePaymentRequiredHeader(paymentRequired);
}

/**
 * Explicit DEMO x402 V2 Payment Provider (server-side counterpart).
 * Produces deterministic `DEMO`-tagged x402 V2 requirement envelopes and `PAYMENT-REQUIRED` headers,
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
    const atomicAmount = usdcToAtomicUnits(this.amountUsdc);

    const baseRequirements: X402PaymentRequirements = {
      x402Version: 2,
      scheme: 'exact',
      network: this.network,
      cluster: this.cluster,
      amount: atomicAmount,
      maxAmountRequired: atomicAmount,
      amountUsdc: this.amountUsdc,
      asset: SOLANA_DEVNET_USDC_MINT,
      payTo: DEMO_PLACEHOLDER_TREASURY,
      resource: input.resourcePath,
      description: 'PayPerAsk AI Briefing + Voice Synthesis (DEMO Quote)',
      mimeType: 'application/json',
      maxTimeoutSeconds: SECURITY_LIMITS.QUOTE_TTL_SECONDS,
      extra: {
        feePayer: DEMO_PLACEHOLDER_TREASURY,
        transactionVersions: [0],
      },
      quoteId: `demo_q402_${createRequestId().slice(0, 12)}`,
      questionSha256,
      expiresAt,
      mode: 'DEMO',
    };

    return {
      ...baseRequirements,
      paymentRequiredHeader: buildEncodedPaymentRequiredHeader(baseRequirements),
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
        failureReason: 'Missing PAYMENT-SIGNATURE authorization header.',
      };
    }

    const trimmed = input.paymentHeader.trim();

    // Accept either legacy internal demo bridge token OR SDK-encoded V2 `PAYMENT-SIGNATURE` demo payload
    if (trimmed.startsWith('x402-v2 demo_sig=')) {
      return {
        verified: true,
        quoteId: input.requirements.quoteId,
        network: this.network,
        mode: 'DEMO',
      };
    }

    try {
      const decoded = decodePaymentSignatureHeader(trimmed);
      if (
        decoded.x402Version === 2 &&
        decoded.accepted?.network === this.network &&
        typeof decoded.payload?.demoSignature === 'string' &&
        decoded.payload.demoSignature.startsWith('DEMO_')
      ) {
        return {
          verified: true,
          payerAddress:
            typeof decoded.payload.payer === 'string' ? decoded.payload.payer : undefined,
          quoteId: input.requirements.quoteId,
          network: this.network,
          mode: 'DEMO',
        };
      }
    } catch {
      // Fall through to rejection
    }

    return {
      verified: false,
      quoteId: input.requirements.quoteId,
      network: this.network,
      mode: 'DEMO',
      failureReason: 'Invalid DEMO PAYMENT-SIGNATURE header format.',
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

    const txSig = `DEMO_SETTLED_${createRequestId().slice(0, 12)}`;
    const settlePayload: SettleResponse = {
      success: true,
      transaction: txSig,
      network: this.network,
      payer: input.verification.payerAddress,
      amount: input.requirements.maxAmountRequired,
    };

    return {
      settled: true,
      transactionSignature: txSig,
      settledAt: new Date().toISOString(),
      network: this.network,
      amountAtomicUnits: input.requirements.maxAmountRequired,
      mode: 'DEMO',
      paymentResponseHeader: encodePaymentResponseHeader(settlePayload),
    };
  }
}

/**
 * Real Solana Devnet x402 V2 (`exact` scheme, SPL USDC) Payment Provider built on
 * official `@x402/core/server`, `@x402/core/http`, and `@x402/svm/exact/server`.
 *
 * Phase 3A Isolation & Security Guarantees:
 * - Supports Solana Devnet ONLY (`solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1`).
 * - Queries facilitator `/supported` via `x402ResourceServer` + `ExactSvmScheme` before issuing quotes.
 * - Strictly validates protocol version (`2`), scheme (`exact`), network, USDC mint (`asset`),
 *   exact atomic amount (`200000`), recipient (`payTo`), quote expiry (`expiresAt`), and replay digest.
 * - Never logs raw `PAYMENT-SIGNATURE` headers, signed transactions, or facilitator credentials.
 * - Fails closed (`503`) in production unless `liveSettlementEnabled` is explicitly activated,
 *   preventing accidental live charging while allowing full end-to-end verification in tests and
 *   isolated Devnet sandboxes.
 */
export class SolanaX402PaymentProvider implements PaymentProcessingService {
  public readonly providerId = 'solana-x402-v2-exact';
  public readonly selectionMode: ProviderSelectionMode;
  private readonly cluster: SolanaClusterSlug;
  private readonly network: Caip2SolanaNetwork;
  private readonly amountUsdc: number;
  private readonly recipientAddress?: string;
  private readonly facilitatorUrl?: string;
  private readonly facilitatorApiKey?: string;
  private readonly rpcUrl?: string;
  private readonly liveSettlementEnabled: boolean;
  private readonly facilitatorOverride?: FacilitatorClient;

  constructor(config: X402ProviderConfig) {
    // Enforce Devnet-only lock in Phase 3A
    this.cluster = 'solana-devnet';
    this.network = SOLANA_CAIP2_BY_CLUSTER['solana-devnet'];
    this.amountUsdc = config.amountUsdc;
    this.recipientAddress = hasNonEmptySecret(config.recipientTokenAccount)
      ? config.recipientTokenAccount?.trim()
      : undefined;
    this.facilitatorUrl = config.facilitatorUrl?.trim() || undefined;
    this.facilitatorApiKey = config.facilitatorApiKey;
    this.rpcUrl = config.rpcUrl;
    this.liveSettlementEnabled = Boolean(config.liveSettlementEnabled);
    this.facilitatorOverride = config.facilitatorClientOverride;

    const configured = Boolean(this.recipientAddress && this.facilitatorUrl);
    this.selectionMode =
      configured && this.liveSettlementEnabled ? 'live_ready' : 'live_unconfigured';
  }

  private buildResourceServer(): x402ResourceServer {
    if (!this.facilitatorUrl) {
      throw new UnconfiguredProviderError(
        'SolanaX402PaymentProvider',
        'missing X402_FACILITATOR_URL'
      );
    }

    const facilitator = createConfiguredFacilitatorClient({
      facilitatorUrl: this.facilitatorUrl,
      facilitatorApiKey: this.facilitatorApiKey,
      timeoutMs: 12_000,
      override: this.facilitatorOverride,
    });

    return new x402ResourceServer(facilitator).register(
      this.network,
      new ExactSvmScheme(this.rpcUrl ? { rpcUrl: this.rpcUrl } : {})
    );
  }

  private toCoreRequirements(req: X402PaymentRequirements): PaymentRequirements {
    return {
      scheme: 'exact',
      network: req.network,
      asset: req.asset,
      amount: req.amount ?? req.maxAmountRequired,
      payTo: req.payTo,
      maxTimeoutSeconds: req.maxTimeoutSeconds,
      extra: req.extra ?? {},
    };
  }

  async createPaymentRequirements(
    input: CreatePaymentRequirementsInput
  ): Promise<X402PaymentRequirements> {
    if (!this.recipientAddress || !this.facilitatorUrl) {
      throw new UnconfiguredProviderError(
        'SolanaX402PaymentProvider',
        'missing X402_RECIPIENT_WALLET / X402_RECIPIENT_USDC_TOKEN_ACCOUNT or X402_FACILITATOR_URL'
      );
    }

    const defaultAsset = getDefaultAsset(this.network);
    const server = this.buildResourceServer();

    let builtRequirements: PaymentRequirements[];
    try {
      await server.initialize();
      builtRequirements = await server.buildPaymentRequirements({
        scheme: 'exact',
        payTo: this.recipientAddress,
        price: {
          amount: usdcToAtomicUnits(this.amountUsdc),
          asset: defaultAsset.asset,
        },
        network: this.network,
        maxTimeoutSeconds: SECURITY_LIMITS.QUOTE_TTL_SECONDS,
      });
    } catch (err) {
      if (err instanceof FacilitatorTimeoutError) {
        throw new HttpError(
          504,
          'X402_FACILITATOR_TIMEOUT',
          'Timed out querying x402 facilitator capabilities.'
        );
      }
      throw new HttpError(
        503,
        'X402_FACILITATOR_UNAVAILABLE',
        'x402 facilitator is unreachable or does not support exact scheme on Solana Devnet.'
      );
    }

    const primary = builtRequirements[0];
    if (!primary || !primary.extra?.feePayer) {
      throw new HttpError(
        503,
        'X402_UNSUPPORTED_SCHEME',
        'Selected x402 facilitator did not advertise a Solana Devnet feePayer for the exact scheme.'
      );
    }

    const questionSha256 = await sha256Hex(input.question.trim());
    const expiresAt = new Date(
      Date.now() + SECURITY_LIMITS.QUOTE_TTL_SECONDS * 1000
    ).toISOString();
    const quoteId = `q402_${createRequestId().slice(0, 16)}`;

    const requirements: X402PaymentRequirements = {
      x402Version: 2,
      scheme: 'exact',
      network: this.network,
      cluster: this.cluster,
      amount: primary.amount,
      maxAmountRequired: primary.amount,
      amountUsdc: this.amountUsdc,
      asset: primary.asset,
      payTo: primary.payTo,
      resource: input.resourcePath,
      description: 'PayPerAsk AI Briefing + Neural Voice Synthesis (0.20 USDC)',
      mimeType: 'application/json',
      maxTimeoutSeconds: primary.maxTimeoutSeconds,
      extra: {
        ...primary.extra,
      },
      quoteId,
      questionSha256,
      expiresAt,
      mode: 'LIVE',
    };

    const paymentRequiredObj = await server.createPaymentRequiredResponse(
      [primary],
      {
        url: input.resourcePath,
        description: requirements.description,
        mimeType: requirements.mimeType,
      },
      'HTTP 402 Payment Required'
    );

    return {
      ...requirements,
      paymentRequiredHeader: encodePaymentRequiredHeader(paymentRequiredObj),
    };
  }

  private parseAndValidateClientPayload(
    paymentHeader: string | null,
    requirements: X402PaymentRequirements
  ): { ok: true; payload: PaymentPayload } | { ok: false; reason: string } {
    if (!paymentHeader || !paymentHeader.trim()) {
      return { ok: false, reason: 'Missing PAYMENT-SIGNATURE header.' };
    }

    const expiresMs = Date.parse(requirements.expiresAt);
    if (Number.isFinite(expiresMs) && Date.now() > expiresMs) {
      return { ok: false, reason: 'Payment quote has expired. Request a fresh 402 quote.' };
    }

    let decoded: PaymentPayload;
    try {
      decoded = decodePaymentSignatureHeader(paymentHeader.trim());
    } catch {
      return { ok: false, reason: 'Malformed Base64 PAYMENT-SIGNATURE protocol header.' };
    }

    if (decoded.x402Version !== 2) {
      return {
        ok: false,
        reason: `Unsupported x402 protocol version "${String(decoded.x402Version)}"; expected version 2.`,
      };
    }

    const accepted = decoded.accepted;
    if (!accepted || typeof accepted !== 'object') {
      return { ok: false, reason: 'Missing accepted requirements block in PAYMENT-SIGNATURE.' };
    }

    if (accepted.scheme !== 'exact') {
      return { ok: false, reason: `Unsupported payment scheme "${accepted.scheme}"; expected "exact".` };
    }

    if (accepted.network !== this.network) {
      return {
        ok: false,
        reason: `Wrong network "${accepted.network}"; only Solana Devnet (${this.network}) is accepted.`,
      };
    }

    const expectedAsset = requirements.asset;
    if (accepted.asset !== expectedAsset) {
      return {
        ok: false,
        reason: `Wrong SPL token mint "${accepted.asset}"; expected official Devnet USDC (${expectedAsset}).`,
      };
    }

    const expectedAmount = requirements.amount ?? requirements.maxAmountRequired;
    if (accepted.amount !== expectedAmount) {
      return {
        ok: false,
        reason: `Incorrect payment amount "${accepted.amount}"; expected exact ${expectedAmount} atomic units.`,
      };
    }

    if (accepted.payTo !== requirements.payTo) {
      return {
        ok: false,
        reason: 'Payment recipient address does not match server configuration.',
      };
    }

    const wireTx = decoded.payload?.transaction;
    if (typeof wireTx !== 'string' || wireTx.trim().length < 32) {
      return {
        ok: false,
        reason: 'Missing or invalid serialized Solana transaction in payment payload.',
      };
    }

    return { ok: true, payload: decoded };
  }

  async verifyPayment(input: PaymentVerificationInput): Promise<PaymentVerificationOutcome> {
    if (!this.liveSettlementEnabled) {
      throw new UnconfiguredProviderError(
        'SolanaX402PaymentProvider.verifyPayment',
        'Phase 3A keeps production charging isolated (X402_LIVE_SETTLEMENT_ENABLED is false)'
      );
    }

    const parsed = this.parseAndValidateClientPayload(input.paymentHeader, input.requirements);
    if (!parsed.ok) {
      return {
        verified: false,
        quoteId: input.requirements.quoteId,
        network: this.network,
        mode: 'LIVE',
        failureReason: parsed.reason,
      };
    }

    const wireTx = String(parsed.payload.payload.transaction);
    const idempotencyKey = await sha256Hex(`${this.network}:${wireTx}`);

    if (isDigestAlreadySettled(idempotencyKey)) {
      return {
        verified: false,
        quoteId: input.requirements.quoteId,
        network: this.network,
        mode: 'LIVE',
        idempotencyKey,
        failureReason: 'Replay rejected: this payment authorization has already been settled.',
      };
    }

    const server = this.buildResourceServer();
    try {
      await server.initialize();
      const verifyResult = await server.verifyPayment(
        parsed.payload,
        this.toCoreRequirements(input.requirements)
      );

      if (!verifyResult.isValid) {
        return {
          verified: false,
          payerAddress: verifyResult.payer,
          quoteId: input.requirements.quoteId,
          network: this.network,
          mode: 'LIVE',
          idempotencyKey,
          failureReason:
            verifyResult.invalidMessage ||
            verifyResult.invalidReason ||
            'Facilitator rejected Solana transaction verification.',
        };
      }

      return {
        verified: true,
        payerAddress: verifyResult.payer,
        quoteId: input.requirements.quoteId,
        network: this.network,
        mode: 'LIVE',
        idempotencyKey,
      };
    } catch (err) {
      if (err instanceof FacilitatorTimeoutError) {
        throw new HttpError(
          504,
          'X402_FACILITATOR_TIMEOUT',
          'x402 facilitator timed out while verifying payment payload.'
        );
      }
      if (err instanceof FacilitatorResponseError) {
        throw new HttpError(
          502,
          'X402_FACILITATOR_INVALID_RESPONSE',
          'x402 facilitator returned an invalid verification response.'
        );
      }
      throw new HttpError(
        503,
        'X402_FACILITATOR_UNAVAILABLE',
        'x402 facilitator verification service is unavailable.'
      );
    }
  }

  async settlePayment(input: PaymentSettlementInput): Promise<PaymentSettlementOutcome> {
    if (!this.liveSettlementEnabled) {
      throw new UnconfiguredProviderError(
        'SolanaX402PaymentProvider.settlePayment',
        'Phase 3A keeps production charging isolated (X402_LIVE_SETTLEMENT_ENABLED is false)'
      );
    }

    if (!input.verification.verified) {
      return {
        settled: false,
        transactionSignature: null,
        settledAt: new Date().toISOString(),
        network: this.network,
        amountAtomicUnits: input.requirements.maxAmountRequired,
        mode: 'LIVE',
        failureReason: 'Cannot settle an unverified payment.',
      };
    }

    const parsed = this.parseAndValidateClientPayload(input.paymentHeader, input.requirements);
    if (!parsed.ok) {
      return {
        settled: false,
        transactionSignature: null,
        settledAt: new Date().toISOString(),
        network: this.network,
        amountAtomicUnits: input.requirements.maxAmountRequired,
        mode: 'LIVE',
        failureReason: parsed.reason,
      };
    }

    const wireTx = String(parsed.payload.payload.transaction);
    const idempotencyKey =
      input.verification.idempotencyKey ?? (await sha256Hex(`${this.network}:${wireTx}`));

    // Synchronous duplicate/replay guard before the first await (`@x402/svm` SettlementCache)
    if (isDigestAlreadySettled(idempotencyKey) || inFlightSettlementCache.isDuplicate(idempotencyKey)) {
      return {
        settled: false,
        transactionSignature: null,
        settledAt: new Date().toISOString(),
        network: this.network,
        amountAtomicUnits: input.requirements.maxAmountRequired,
        mode: 'LIVE',
        failureReason: 'Duplicate or concurrent settlement rejected by replay protection.',
      };
    }

    const server = this.buildResourceServer();
    try {
      await server.initialize();
      const settleResult = await server.settlePayment(
        parsed.payload,
        this.toCoreRequirements(input.requirements)
      );

      if (!settleResult.success || !settleResult.transaction) {
        inFlightSettlementCache.delete(idempotencyKey);
        return {
          settled: false,
          transactionSignature: null,
          settledAt: new Date().toISOString(),
          network: this.network,
          amountAtomicUnits: input.requirements.maxAmountRequired,
          mode: 'LIVE',
          failureReason:
            settleResult.errorMessage ||
            settleResult.errorReason ||
            'Facilitator failed to settle Solana Devnet transaction.',
        };
      }

      recordCompletedDigest(idempotencyKey, settleResult.transaction);

      return {
        settled: true,
        transactionSignature: settleResult.transaction,
        settledAt: new Date().toISOString(),
        network: this.network,
        amountAtomicUnits: settleResult.amount ?? input.requirements.maxAmountRequired,
        mode: 'LIVE',
        paymentResponseHeader: encodePaymentResponseHeader(settleResult),
      };
    } catch (err) {
      inFlightSettlementCache.delete(idempotencyKey);
      if (err instanceof FacilitatorTimeoutError) {
        throw new HttpError(
          504,
          'X402_FACILITATOR_TIMEOUT',
          'x402 facilitator timed out during transaction settlement.'
        );
      }
      if (err instanceof FacilitatorResponseError) {
        throw new HttpError(
          502,
          'X402_FACILITATOR_INVALID_RESPONSE',
          'x402 facilitator returned an invalid settlement response.'
        );
      }
      throw new HttpError(
        503,
        'X402_FACILITATOR_UNAVAILABLE',
        'x402 facilitator settlement service is unavailable.'
      );
    }
  }
}
