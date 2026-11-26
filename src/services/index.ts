import { MockGeminiAnswerProvider } from './ai/mockAiProvider';
import { AIAnswerService } from './ai/types';
import { MockSolanaWalletProvider, MockX402PaymentProvider } from './payments/mockPaymentProvider';
import { PaymentProcessingService, WalletConnectionService } from './payments/types';
import { MockElevenLabsVoiceProvider } from './voice/mockVoiceProvider';
import { VoiceSynthesisService } from './voice/types';

export interface ServiceContainer {
  ai: AIAnswerService;
  voice: VoiceSynthesisService;
  payments: PaymentProcessingService;
  wallet: WalletConnectionService;
}

/**
 * Central dependency container.
 * Currently wired to deterministic DEMO providers so the UI operates standalone without
 * API secrets or on-chain signing. Swap individual providers here when connecting the
 * Node.js x402 + Gemini + ElevenLabs backend.
 */
export const services: ServiceContainer = {
  ai: new MockGeminiAnswerProvider(),
  voice: new MockElevenLabsVoiceProvider(),
  payments: new MockX402PaymentProvider(),
  wallet: new MockSolanaWalletProvider(),
};
