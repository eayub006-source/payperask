import { AIAnswerResult, PaymentAuthorizationResult } from '../../types';

export interface GenerateAnswerInput {
  question: string;
  paymentProof: PaymentAuthorizationResult;
  voiceId?: string;
  signal?: AbortSignal;
}

/**
 * Service contract for AI answer generation.
 * In DEMO mode, MockGeminiAnswerProvider synthesizes deterministic structured answers locally.
 * In LIVE mode, a future HttpBackendAnswerProvider will forward the prompt + x402 payment header
 * to the Node.js backend (`POST /api/ask`), keeping Google Gemini API credentials strictly server-side.
 */
export interface AIAnswerService {
  readonly providerName: string;
  generateAnswer(input: GenerateAnswerInput): Promise<AIAnswerResult>;
}
