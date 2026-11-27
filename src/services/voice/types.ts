import {
  PaymentAuthorizationResult,
  SynthesizedVoiceResult,
  VoiceProfile,
} from '../../types';

export interface SynthesizeVoiceInput {
  text: string;
  voiceId: string;
  audition?: boolean;
  paymentProof?: PaymentAuthorizationResult;
  signal?: AbortSignal;
}

/**
 * Service contract for ElevenLabs Text-to-Speech synthesis.
 * Supports both `synthesize(text, voiceId)` (canonical Phase 2A signature) and
 * `synthesizeSpeech(input)` (structured input with optional `AbortSignal` for UI cancellation).
 */
export interface VoiceSynthesisService {
  readonly providerName: string;
  listVoices(): VoiceProfile[];
  getVoiceById(voiceId: string): VoiceProfile;
  synthesize(
    text: string,
    voiceId: string,
    signal?: AbortSignal
  ): Promise<SynthesizedVoiceResult>;
  synthesizeSpeech(input: SynthesizeVoiceInput): Promise<SynthesizedVoiceResult>;
}
