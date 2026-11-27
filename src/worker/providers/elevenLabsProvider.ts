import { VOICE_PROFILES } from '../../data/mockData';
import type {
  SynthesizeVoiceOptions,
  VoiceSynthesisService,
} from '../services/interfaces';
import type { ProviderSelectionMode, ServerVoiceSynthesisOutput } from '../types';
import { SECURITY_LIMITS } from '../utils/constants';
import { HttpError, UnconfiguredProviderError } from '../utils/errors';
import { createRequestId } from '../utils/http';

function computeDeterministicPeaks(seedInput: string, count = 48): number[] {
  const peaks: number[] = [];
  let seed = 2166136261;
  for (let i = 0; i < seedInput.length; i += 1) {
    seed ^= seedInput.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  for (let i = 0; i < count; i += 1) {
    const x = Math.sin((seed % 997) + i * 0.63) * 0.5 + 0.5;
    const envelope = Math.sin((i / (count - 1)) * Math.PI);
    const value = Math.min(0.96, Math.max(0.18, x * 0.68 + envelope * 0.32));
    peaks.push(Number(value.toFixed(2)));
  }
  return peaks;
}

/**
 * Explicit DEMO Voice Synthesis Provider (server-side counterpart).
 * Clearly marked `mode: 'DEMO'` — never pretends to return real ElevenLabs neural audio.
 */
export class DemoServerVoiceProvider implements VoiceSynthesisService {
  public readonly providerId = 'demo-elevenlabs-simulator';
  public readonly selectionMode: ProviderSelectionMode = 'demo';

  async synthesize(
    text: string,
    voiceId: string,
    _options?: SynthesizeVoiceOptions
  ): Promise<ServerVoiceSynthesisOutput> {
    const trimmed = text.trim();
    if (!trimmed) {
      throw new HttpError(400, 'EMPTY_SPEECH_TEXT', 'Speech synthesis text cannot be empty.');
    }
    if (trimmed.length > SECURITY_LIMITS.MAX_VOICE_TEXT_LENGTH) {
      throw new HttpError(
        400,
        'SPEECH_TEXT_TOO_LONG',
        `Speech synthesis text cannot exceed ${SECURITY_LIMITS.MAX_VOICE_TEXT_LENGTH} characters.`
      );
    }

    const voice = VOICE_PROFILES.find((v) => v.id === voiceId) ?? VOICE_PROFILES[0];
    const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
    const durationSeconds = Math.max(14, Math.min(48, Math.round(wordCount / 2.6)));

    return {
      audioId: `demo_tts_${createRequestId().slice(0, 12)}`,
      voiceId: voice.id,
      voiceName: voice.name,
      durationSeconds,
      waveformPeaks: computeDeterministicPeaks(`${voice.id}:${trimmed}`),
      transcript: trimmed,
      mode: 'DEMO',
      simulatedNotice:
        'DEMO waveform envelope only — live ElevenLabs neural audio is not enabled in Phase 2A.',
    };
  }
}

export interface ElevenLabsProviderConfig {
  apiKey?: string;
}

/**
 * Prepared ElevenLabs Text-to-Speech API Provider (Phase 2A foundation).
 * Keeps `ELEVENLABS_API_KEY` strictly server-side and never fakes live audio synthesis.
 */
export class ElevenLabsVoiceProvider implements VoiceSynthesisService {
  public readonly providerId = 'elevenlabs-tts';
  public readonly selectionMode: ProviderSelectionMode = 'live_unconfigured';
  private readonly hasApiKey: boolean;

  constructor(config: ElevenLabsProviderConfig) {
    this.hasApiKey = Boolean(config.apiKey && config.apiKey.trim().length >= 8);
  }

  async synthesize(
    _text: string,
    _voiceId: string,
    _options?: SynthesizeVoiceOptions
  ): Promise<ServerVoiceSynthesisOutput> {
    const reason = this.hasApiKey
      ? 'awaiting Phase 2B live x402 payment gate & ElevenLabs TTS stream activation'
      : 'missing ELEVENLABS_API_KEY Worker secret';
    throw new UnconfiguredProviderError('ElevenLabsVoiceProvider', reason);
  }
}
