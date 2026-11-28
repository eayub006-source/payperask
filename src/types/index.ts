export type RuntimeMode = 'DEMO' | 'LIVE';

export type SolanaNetwork = 'solana-devnet' | 'solana-mainnet-beta';

export type WalletProviderName = 'Phantom' | 'Solflare' | 'Backpack';

export type WalletAdapterMode = 'DEMO' | 'PHANTOM_DEVNET';

export interface WalletState {
  connected: boolean;
  connecting: boolean;
  address: string | null;
  providerName: WalletProviderName | null;
  network: SolanaNetwork;
  usdcBalance: number;
  solBalance?: number;
  usdcMint?: string;
  genesisVerified?: boolean;
  phantomAvailable?: boolean;
  balanceLoading?: boolean;
  lastError?: string | null;
  mode: RuntimeMode;
}

export type PaymentPhase =
  | 'idle'
  | 'review_required'
  | 'wallet_required'
  | 'awaiting_signature'
  | 'settling_x402'
  | 'generating_answer'
  | 'synthesizing_voice'
  | 'completed'
  | 'failed';

export type PaymentQuoteSource = 'LIVE_FACILITATOR' | 'DEMO_SIMULATION';

export type PaymentSettlementMode = 'LIVE' | 'DISABLED' | 'DEMO';

export interface PaymentQuote {
  questionId: string;
  amountUsdc: number;
  atomicAmount?: string;
  currency: 'USDC';
  protocol: 'x402-v2';
  network: SolanaNetwork;
  caip2NetworkId?: string;
  assetMint?: string;
  feePayer?: string;
  recipientAddress: string;
  merchantAssociatedTokenAccount?: string;
  recipientConfigured?: boolean;
  liveSettlementEnabled?: boolean;
  /** Distinguishes an authentic facilitator-backed x402 V2 quote from a simulated local demo quote */
  quoteSource?: PaymentQuoteSource;
  /** Authoritative Worker runtime execution mode (`DEMO` | `LIVE`) */
  runtimeMode?: RuntimeMode;
  /** Explicit settlement state (`LIVE` when enabled, `DISABLED` when Devnet quote is inspect-only, `DEMO` for simulated demo rail) */
  settlementMode?: PaymentSettlementMode;
  expiresAt: string;
  mode: RuntimeMode;
}

export interface PaymentAuthorizationResult {
  transactionId: string;
  quoteId: string;
  requestId?: string;
  amountUsdc: number;
  currency: 'USDC';
  tokenMint?: string;
  payerWallet?: string;
  merchantWallet?: string;
  merchantAssociatedTokenAccount?: string;
  network: SolanaNetwork;
  status: 'DEMO_SETTLED' | 'LIVE_SETTLED' | 'FAILED';
  authorizedAt: string;
  mode: RuntimeMode;
  paymentProofHeader: string;
}

export interface VoiceProfile {
  id: string;
  name: string;
  descriptor: string;
  accent: string;
  tone: string;
  cadenceHz: number;
  providerLabel: string;
}

export interface SynthesizedVoiceResult {
  audioId: string;
  voiceId: string;
  voiceName: string;
  modelId?: string;
  durationSeconds: number;
  waveformPeaks: number[];
  transcript: string;
  /** Playable Blob/stream URL populated by the backend ElevenLabs provider in LIVE mode */
  audioUrl?: string;
  audioContentType?: string;
  cached?: boolean;
  mode: RuntimeMode;
  simulatedNotice: string;
}

export interface AIAnswerResult {
  answerId: string;
  question: string;
  summary: string;
  bodyParagraphs: string[];
  keyTakeaways: string[];
  modelLabel: string;
  latencyMs: number;
  createdAt: string;
  mode: RuntimeMode;
  simulatedNotice: string;
  /** Pre-synthesized server-side voice briefing returned alongside LIVE Gemini execution */
  bundledVoice?: SynthesizedVoiceResult;
  /** Audio-specific warning if Gemini succeeded on the server while ElevenLabs TTS fell back */
  voiceWarning?: {
    code: string;
    message: string;
  };
}

export type TransactionStatus =
  | 'DEMO_COMPLETED'
  | 'DEMO_PENDING'
  | 'DEMO_FAILED'
  | 'LIVE_COMPLETED'
  | 'LIVE_FAILED';

export interface TransactionRecord {
  id: string;
  txHashPlaceholder: string;
  /** Verifiable Solana transaction signature (present ONLY for genuine on-chain LIVE transactions) */
  txSignature?: string;
  /** Server X-Request-Id associated with the verified paid execution */
  requestId?: string;
  /** SPL Token Mint address (e.g. Devnet USDC 4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU) */
  tokenMint?: string;
  /** CAIP-2 chain identifier (solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1) */
  caip2Network?: string;
  /** Customer Solana wallet address that authorized the transfer */
  payerWallet?: string;
  /** Merchant recipient Solana wallet address */
  merchantWallet?: string;
  /** Merchant SPL Associated Token Account PDA */
  merchantAssociatedTokenAccount?: string;
  question: string;
  answerSummary: string;
  answerBody?: string[];
  amountUsdc: number;
  currency: 'USDC';
  status: TransactionStatus;
  createdAt: string;
  network: SolanaNetwork;
  voiceId: string;
  voiceName: string;
  durationSeconds: number;
  mode: RuntimeMode;
}

export interface PlaybackSettings {
  autoPlayResponses: boolean;
  playbackSpeed: 0.9 | 1.0 | 1.15 | 1.25;
  volume: number;
  subtleSoundEffects: boolean;
}

export interface AppSettings {
  runtimeMode: RuntimeMode;
  aiProviderMode: RuntimeMode;
  walletAdapterMode?: WalletAdapterMode;
  paymentRailMode?: RuntimeMode;
  network: SolanaNetwork;
  defaultVoiceId: string;
  preferredWallet: WalletProviderName;
  playback: PlaybackSettings;
}
