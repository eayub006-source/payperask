import { SynthesizedVoiceResult, VoiceProfile } from '../../types';

export interface SynthesizeVoiceInput {
  text: string;
  voiceId: string;
  signal?: AbortSignal;
}

/**
 * Service contract for ElevenLabs Text-to-Speech synthesis.
 * In DEMO mode, MockElevenLabsVoiceProvider produces deterministic waveform envelopes
 * and simulated timing metadata without exposing API keys or claiming real neural audio.
 * In LIVE mode, the Node.js backend will call ElevenLabs TTS API and return an audio stream/URL.
 */
export interface VoiceSynthesisService {
  readonly providerName: string;
  listVoices(): VoiceProfile[];
  getVoiceById(voiceId: string): VoiceProfile;
  synthesizeSpeech(input: SynthesizeVoiceInput): Promise<SynthesizedVoiceResult>;
}
