import { MockGeminiAnswerProvider } from './ai/mockAiProvider';
import { AIAnswerService } from './ai/types';
import { MockSolanaWalletProvider, MockX402PaymentProvider } from './payments/mockPaymentProvider';
import { PaymentProcessingService, WalletConnectionService } from './payments/types';
import { MockElevenLabsVoiceProvider } from './voice/mockVoiceProvider';
import { VoiceSynthesisService } from './voice/types';
import { RuntimeMode } from '../types';
import { appConfig } from '../utils/env';

export interface ServiceContainer {
  readonly mode: RuntimeMode;
  readonly ai: AIAnswerService;
  readonly voice: VoiceSynthesisService;
  readonly payments: PaymentProcessingService;
  readonly wallet: WalletConnectionService;
}

/**
 * Explicit frontend provider factory.
 * Preserves deterministic DEMO providers in Phase 2A while making mode selection explicit.
 * Wallet interaction (`WalletConnectionService`) stays strictly on the frontend.
 */
export function createFrontendServices(mode: RuntimeMode): ServiceContainer {
  if (mode === 'DEMO') {
    return {
      mode: 'DEMO',
      ai: new MockGeminiAnswerProvider(),
      voice: new MockElevenLabsVoiceProvider(),
      payments: new MockX402PaymentProvider(),
      wallet: new MockSolanaWalletProvider(),
    };
  }

  // Phase 2A safety fallback: real payment & wallet signing are not yet enabled on the client
  return {
    mode: 'DEMO',
    ai: new MockGeminiAnswerProvider(),
    voice: new MockElevenLabsVoiceProvider(),
    payments: new MockX402PaymentProvider(),
    wallet: new MockSolanaWalletProvider(),
  };
}

export const services: ServiceContainer = createFrontendServices(appConfig.runtimeMode);
