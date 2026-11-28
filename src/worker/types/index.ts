import type {
  PaymentQuoteSource,
  PaymentSettlementMode,
  VoiceProfile,
} from '../../types';

export type RuntimeEnvironment = 'development' | 'preview' | 'production';
export type RuntimeExecutionMode = 'DEMO' | 'LIVE';
export type ProviderSelectionMode = 'demo' | 'live_unconfigured' | 'live_ready';

export type Caip2SolanaNetwork =
  | 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1' // Solana Devnet
  | 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp'; // Solana Mainnet-Beta

export type SolanaClusterSlug = 'solana-devnet' | 'solana-mainnet-beta';

/**
 * Cloudflare Worker environment bindings & secrets.
 * Sensitive credentials MUST be provisioned via Cloudflare Worker Secrets (`wrangler secret put ...`)
 * and NEVER returned in any HTTP response or exposed via `VITE_*` client variables.
 */
export interface WorkerEnv {
  /** Static SPA assets binding (`./dist`) configured in wrangler.jsonc */
  ASSETS?: Fetcher;

  /** Optional non-secret runtime overrides */
  APP_ENV?: string;
  PAYPERASK_MODE?: string;
  GEMINI_MODEL?: string;
  GEMINI_API_VERSION?: string;
  ELEVENLABS_MODEL?: string;
  ELEVENLABS_OUTPUT_FORMAT?: string;
  SOLANA_NETWORK?: string;
  SOLANA_RPC_URL?: string;
  QUESTION_PRICE_USDC?: string;
  X402_FACILITATOR_URL?: string;
  X402_RECIPIENT_WALLET?: string;
  X402_RECIPIENT_USDC_TOKEN_ACCOUNT?: string;
  X402_LIVE_SETTLEMENT_ENABLED?: string;

  /** Server-side secrets ONLY (never serialized or logged) */
  GEMINI_API_KEY?: string;
  ELEVENLABS_API_KEY?: string;
  X402_FACILITATOR_API_KEY?: string;
}

export interface RequestContext {
  requestId: string;
  clientIp: string;
  startedAtMs: number;
  url: URL;
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    requestId: string;
    details?: Record<string, unknown>;
  };
}

export interface GeminiModelCatalogSnapshot {
  checkedAt: string;
  apiVersion: string;
  reachable: boolean;
  configuredModel: string;
  configuredModelAvailable: boolean;
  legacy25FlashAvailable: boolean;
  totalModelsReturned: number;
  generateContentModels: string[];
  errorCode?: string;
  errorMessage?: string;
}

export interface ElevenLabsVoiceSynthesisProbeItem {
  profileId: string;
  profileName: string;
  primaryVoiceId: string;
  resolvedVoiceId: string | null;
  resolvedVoiceName?: string;
  catalogCategory?: string;
  usedFallbackVoice: boolean;
  modelId: string | null;
  synthesisOk: boolean;
  validMp3Header: boolean;
  audioBytes: number;
  durationSeconds: number;
  cached: boolean;
  errorCode?: string;
  errorMessage?: string;
}

export interface ElevenLabsVoiceCatalogSnapshot {
  checkedAt: string;
  reachable: boolean;
  configuredModel: string;
  totalVoicesReturned: number;
  mappedProfilesAvailable: Record<string, boolean>;
  catalogVoices?: Array<{
    voiceId: string;
    name: string;
    category?: string;
  }>;
  synthesisVerification?: {
    testSentence: string;
    checkedAt: string;
    profiles: Record<string, ElevenLabsVoiceSynthesisProbeItem>;
  };
  errorCode?: string;
  errorMessage?: string;
}

export interface X402FacilitatorCapabilitySnapshot {
  checkedAt: string;
  facilitatorUrl: string;
  reachable: boolean;
  supportsV2: boolean;
  supportsExactDevnet: boolean;
  network: Caip2SolanaNetwork;
  feePayer: string | null;
  transactionVersions: number[];
  acceptedAsset: string;
  acceptedAssetDecimals: number;
  extensions: string[];
  errorCode?: string;
  errorMessage?: string;
}

export interface IntegrationReadiness {
  configured: boolean;
  enabled: boolean;
  provider: string;
  mode: ProviderSelectionMode;
  model?: string;
  modelVerification?: GeminiModelCatalogSnapshot;
  voiceVerification?: ElevenLabsVoiceCatalogSnapshot;
  facilitatorVerification?: X402FacilitatorCapabilitySnapshot;
}

export interface HealthApiResponse {
  application: string;
  version: string;
  status: 'ok' | 'degraded';
  environment: RuntimeEnvironment;
  mode: RuntimeExecutionMode;
  subsystemModes: {
    gemini: RuntimeExecutionMode;
    elevenlabs: RuntimeExecutionMode;
    payments: RuntimeExecutionMode;
  };
  timestamp: string;
  requestId: string;
  integrations: {
    gemini: IntegrationReadiness;
    elevenlabs: IntegrationReadiness;
    x402Solana: IntegrationReadiness;
  };
}

export interface PublicConfigApiResponse {
  application: string;
  mode: RuntimeExecutionMode;
  liveModeAvailable: boolean;
  liveGeminiAvailable: boolean;
  liveElevenLabsAvailable: boolean;
  geminiModel: string;
  geminiApiVersion: string;
  elevenLabsModel: string;
  payment: {
    amountUsdc: number;
    amountAtomicUnits: string;
    currency: 'USDC';
    decimals: 6;
    scheme: 'exact';
    protocol: 'x402-v2';
    network: SolanaClusterSlug;
    caip2NetworkId: Caip2SolanaNetwork;
    expectedGenesisHash: string;
    solanaRpcUrl: string;
    facilitatorUrl: string;
    recipientConfigured: boolean;
    usdcMintAddress: string;
    supportedWallets: readonly ('Phantom' | 'Solflare' | 'Backpack')[];
  };
  limits: {
    minQuestionLength: number;
    maxQuestionLength: number;
    maxOutputTokens: number;
    maxRequestBodyBytes: number;
    requestTimeoutMs: number;
    rateLimitPerMinute: number;
    liveGeminiRateLimitPerMinute: number;
    liveTtsRateLimitPerMinute: number;
    maxVoiceTextLength: number;
  };
  voices: VoiceProfile[];
  features: {
    demoSimulation: boolean;
    livePaymentsEnabled: boolean;
    x402DevnetQuoteReviewEnabled: boolean;
    liveGeminiEnabled: boolean;
    liveGeminiDevBridgeEnabled: boolean;
    liveElevenLabsEnabled: boolean;
    liveElevenLabsDevBridgeEnabled: boolean;
    voiceRegenerationFree: boolean;
    mainnetEnabled: boolean;
  };
}

/**
 * x402 V2 `exact` scheme payment requirement descriptor (Solana Devnet USDC).
 */
export interface X402PaymentRequirements {
  x402Version: 2;
  scheme: 'exact';
  network: Caip2SolanaNetwork;
  cluster: SolanaClusterSlug;
  /** Official x402 V2 atomic amount field (token base units, e.g. "200000" for 0.20 USDC) */
  amount?: string;
  /** Backwards-compatible atomic amount field */
  maxAmountRequired: string;
  amountUsdc: number;
  asset: string;
  payTo: string;
  /** Derived SPL Associated Token Account PDA for `(payTo, asset)` on Solana Devnet */
  merchantAssociatedTokenAccount?: string;
  resource: string;
  description: string;
  mimeType: 'application/json';
  maxTimeoutSeconds: number;
  extra?: Record<string, unknown>;
  /** Official `@x402/core/http` Base64-encoded `PAYMENT-REQUIRED` header value */
  paymentRequiredHeader?: string;
  quoteId: string;
  questionSha256: string;
  expiresAt: string;
  /** Identifies whether this 402 quote came from the live x402 V2 facilitator or local demo simulation */
  quoteSource?: PaymentQuoteSource;
  /** Explicit settlement gate status (`LIVE` when `X402_LIVE_SETTLEMENT_ENABLED=true`, `DISABLED` when inspect-only, `DEMO` for simulated demo rail) */
  settlementMode?: PaymentSettlementMode;
  /** Effective execution mode (`LIVE` ONLY when live settlement is enabled; otherwise `DEMO`) */
  mode: RuntimeExecutionMode;
}

export interface PaymentVerificationInput {
  paymentHeader: string | null;
  requirements: X402PaymentRequirements;
  signal?: AbortSignal;
}

export interface PaymentVerificationOutcome {
  verified: boolean;
  payerAddress?: string;
  quoteId: string;
  network: Caip2SolanaNetwork;
  mode: RuntimeExecutionMode;
  failureReason?: string;
  /** Replay / idempotency digest derived from the signed payment payload */
  idempotencyKey?: string;
}

export interface PaymentSettlementInput {
  paymentHeader: string;
  requirements: X402PaymentRequirements;
  verification: PaymentVerificationOutcome;
  signal?: AbortSignal;
}

export interface PaymentSettlementOutcome {
  settled: boolean;
  transactionSignature: string | null;
  settledAt: string;
  network: Caip2SolanaNetwork;
  amountAtomicUnits: string;
  assetMint?: string;
  payerAddress?: string;
  merchantAddress?: string;
  merchantAssociatedTokenAccount?: string;
  mode: RuntimeExecutionMode;
  /** Official `@x402/core/http` Base64-encoded `PAYMENT-RESPONSE` header value */
  paymentResponseHeader?: string;
  /** Short-lived server-issued receipt token authorizing zero-cost voice synthesis for settled LIVE briefings */
  liveVoiceReceiptToken?: string;
  failureReason?: string;
}

export interface ServerAIAnswerOutput {
  answerId: string;
  question: string;
  summary: string;
  bodyParagraphs: string[];
  keyTakeaways: string[];
  modelLabel: string;
  latencyMs: number;
  createdAt: string;
  mode: RuntimeExecutionMode;
  simulatedNotice: string;
}

export interface ServerVoiceSynthesisOutput {
  audioId: string;
  voiceId: string;
  voiceName: string;
  elevenLabsVoiceId?: string;
  modelId?: string;
  durationSeconds: number;
  waveformPeaks: number[];
  transcript: string;
  audioContentType?: 'audio/mpeg';
  audioBase64?: string;
  cached?: boolean;
  mode: RuntimeExecutionMode;
  simulatedNotice?: string;
}
