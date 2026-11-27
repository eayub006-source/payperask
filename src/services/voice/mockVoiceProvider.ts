import { VOICE_PROFILES } from '../../data/mockData';
import { SynthesizedVoiceResult, VoiceProfile } from '../../types';
import { generateDemoId } from '../../utils/format';
import { SynthesizeVoiceInput, VoiceSynthesisService } from './types';

function computeDeterministicPeaks(text: string, count = 48): number[] {
  const peaks: number[] = [];
  let seed = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    seed ^= text.charCodeAt(i);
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

export class MockElevenLabsVoiceProvider implements VoiceSynthesisService {
  public readonly providerName = 'ElevenLabs TTS (Simulated Demo Provider)';

  listVoices(): VoiceProfile[] {
    return VOICE_PROFILES;
  }

  getVoiceById(voiceId: string): VoiceProfile {
    return VOICE_PROFILES.find((voice) => voice.id === voiceId) ?? VOICE_PROFILES[0];
  }

  async synthesize(
    text: string,
    voiceId: string,
    signal?: AbortSignal
  ): Promise<SynthesizedVoiceResult> {
    return this.synthesizeSpeech({ text, voiceId, signal });
  }

  async synthesizeSpeech(input: SynthesizeVoiceInput): Promise<SynthesizedVoiceResult> {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(resolve, 680);
      if (input.signal) {
        input.signal.addEventListener(
          'abort',
          () => {
            window.clearTimeout(timer);
            reject(new DOMException('Voice synthesis aborted', 'AbortError'));
          },
          { once: true }
        );
      }
    });

    const voice = this.getVoiceById(input.voiceId);
    const wordCount = input.text.trim().split(/\s+/).filter(Boolean).length;
    const durationSeconds = Math.max(14, Math.min(48, Math.round(wordCount / 2.6)));

    return {
      audioId: generateDemoId('tts'),
      voiceId: voice.id,
      voiceName: voice.name,
      durationSeconds,
      waveformPeaks: computeDeterministicPeaks(`${voice.id}:${input.text}`),
      transcript: input.text,
      mode: 'DEMO',
      simulatedNotice:
        'Simulated playback preview — real neural audio requires backend ElevenLabs TTS integration.',
    };
  }
}
