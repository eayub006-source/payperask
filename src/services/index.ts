import { LiveGeminiAnswerProvider } from './ai/liveGeminiProvider';
import { MockGeminiAnswerProvider } from './ai/mockAiProvider';
import { AIAnswerService } from './ai/types';
import { MockSolanaWalletProvider, MockX402PaymentProvider } from './payments/mockPaymentProvider';
import { PaymentProcessingService, WalletConnectionService } from './payments/types';
import { LiveElevenLabsVoiceProvider } from './voice/liveElevenLabsProvider';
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
const liveVoiceProvider = new LiveElevenLabsVoiceProvider();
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
 * Explicit frontend Voice Synthesis provider selector (`DEMO` vs `LIVE` ElevenLabs TTS).
 */
export function selectVoiceSynthesisService(voiceMode: RuntimeMode): VoiceSynthesisService {
  return voiceMode === 'LIVE' ? liveVoiceProvider : demoVoiceProvider;
}

/**
 * Explicit frontend provider factory.
 * - `payments` and `wallet` remain deterministic `DEMO` providers in Phase 2C
 *   (no real payment processing or production wallet signing is enabled yet).
 * - `ai` and `voice` switch explicitly between local `DEMO` simulation and
 *   server-side `LIVE` Google Gemini + ElevenLabs TTS APIs.
 */
export function createFrontendServices(
  mode: RuntimeMode,
  aiMode: RuntimeMode = 'DEMO'
): ServiceContainer {
  return {
    mode: mode === 'LIVE' ? 'DEMO' : 'DEMO',
    aiMode,
    ai: selectAIAnswerService(aiMode),
    voice: selectVoiceSynthesisService(aiMode),
    payments: demoPaymentProvider,
    wallet: demoWalletProvider,
  };
}

export const services: ServiceContainer = createFrontendServices(appConfig.runtimeMode, 'DEMO');
