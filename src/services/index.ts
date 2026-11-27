import { LiveGeminiAnswerProvider } from './ai/liveGeminiProvider';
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
  readonly aiMode: RuntimeMode;
  readonly ai: AIAnswerService;
  readonly voice: VoiceSynthesisService;
  readonly payments: PaymentProcessingService;
  readonly wallet: WalletConnectionService;
}

const demoAiProvider = new MockGeminiAnswerProvider();
const liveAiProvider = new LiveGeminiAnswerProvider();
const demoVoiceProvider = new MockElevenLabsVoiceProvider();
const demoPaymentProvider = new MockX402PaymentProvider();
const demoWalletProvider = new MockSolanaWalletProvider();

/**
 * Explicit frontend AI provider selector (`DEMO` vs `LIVE` Gemini).
 * Never switches users silently — defaults strictly to `DEMO` until explicitly chosen.
 */
export function selectAIAnswerService(aiMode: RuntimeMode): AIAnswerService {
  return aiMode === 'LIVE' ? liveAiProvider : demoAiProvider;
}

/**
 * Explicit frontend provider factory.
 * - `payments`, `wallet`, and `voice` remain deterministic `DEMO` providers in Phase 2B
 *   (no real payment processing or production wallet signing is enabled yet).
 * - `ai` switches explicitly between `MockGeminiAnswerProvider` (`DEMO`) and
 *   `LiveGeminiAnswerProvider` (`LIVE` server-side Google Gemini API).
 */
export function createFrontendServices(
  mode: RuntimeMode,
  aiMode: RuntimeMode = 'DEMO'
): ServiceContainer {
  return {
    mode: mode === 'LIVE' ? 'DEMO' : 'DEMO',
    aiMode,
    ai: selectAIAnswerService(aiMode),
    voice: demoVoiceProvider,
    payments: demoPaymentProvider,
    wallet: demoWalletProvider,
  };
}

export const services: ServiceContainer = createFrontendServices(appConfig.runtimeMode, 'DEMO');
