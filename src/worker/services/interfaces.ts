import type {
  PaymentSettlementInput,
  PaymentSettlementOutcome,
  PaymentVerificationInput,
  PaymentVerificationOutcome,
  ProviderSelectionMode,
  ServerAIAnswerOutput,
  ServerVoiceSynthesisOutput,
  X402PaymentRequirements,
} from '../types';

export interface GenerateAnswerOptions {
  signal?: AbortSignal;
}

/**
 * Server-side AI Answer Service contract (Google Gemini target).
 * Never invoked unless x402 payment verification has explicitly succeeded on the server,
 * or an explicit DEMO-mode provider is selected.
 */
export interface AIAnswerService {
  readonly providerId: string;
  readonly selectionMode: ProviderSelectionMode;
  generateAnswer(
    question: string,
    options?: GenerateAnswerOptions
  ): Promise<ServerAIAnswerOutput>;
}

export interface SynthesizeVoiceOptions {
  signal?: AbortSignal;
}

/**
 * Server-side Voice Synthesis Service contract (ElevenLabs TTS target).
 */
export interface VoiceSynthesisService {
  readonly providerId: string;
  readonly selectionMode: ProviderSelectionMode;
  synthesize(
    text: string,
    voiceId: string,
    options?: SynthesizeVoiceOptions
  ): Promise<ServerVoiceSynthesisOutput>;
}

export interface CreatePaymentRequirementsInput {
  question: string;
  resourcePath: string;
}

/**
 * Server-side x402 V2 Payment Processing Service contract (Solana Devnet USDC `exact` scheme).
 * Wallet signing (`WalletConnectionService`) stays strictly on the frontend.
 */
export interface PaymentProcessingService {
  readonly providerId: string;
  readonly selectionMode: ProviderSelectionMode;
  createPaymentRequirements(
    input: CreatePaymentRequirementsInput
  ): Promise<X402PaymentRequirements>;
  verifyPayment(input: PaymentVerificationInput): Promise<PaymentVerificationOutcome>;
  settlePayment(input: PaymentSettlementInput): Promise<PaymentSettlementOutcome>;
}
