import { SynthesizedVoiceResult } from '../../types';

export interface ServerVoiceWirePayload {
  audioId: string;
  voiceId: string;
  voiceName: string;
  modelId?: string;
  durationSeconds: number;
  waveformPeaks: number[];
  transcript: string;
  audioContentType?: string;
  audioBase64?: string;
  cached?: boolean;
  mode: 'DEMO' | 'LIVE';
  simulatedNotice?: string;
}

const MAX_SESSION_CACHED_BLOBS = 20;
const sessionVoiceCache = new Map<string, SynthesizedVoiceResult>();

function buildSessionCacheKey(voiceId: string, transcript: string): string {
  const normalized = transcript.replace(/\s+/g, ' ').trim();
  return `${voiceId}::${normalized}`;
}

function base64ToBlobUrl(base64Audio: string, contentType = 'audio/mpeg'): string {
  const binary = globalThis.atob(base64Audio);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: contentType });
  return URL.createObjectURL(blob);
}

export function getCachedClientVoiceResult(
  voiceId: string,
  transcript: string
): SynthesizedVoiceResult | null {
  const key = buildSessionCacheKey(voiceId, transcript);
  const hit = sessionVoiceCache.get(key);
  if (!hit) return null;

  // Refresh LRU ordering
  sessionVoiceCache.delete(key);
  sessionVoiceCache.set(key, hit);
  return {
    ...hit,
    cached: true,
  };
}

export function storeClientVoiceResult(result: SynthesizedVoiceResult): SynthesizedVoiceResult {
  const key = buildSessionCacheKey(result.voiceId, result.transcript);
  const existing = sessionVoiceCache.get(key);
  if (existing && existing.audioUrl && existing.audioUrl !== result.audioUrl) {
    try {
      URL.revokeObjectURL(existing.audioUrl);
    } catch {
      // Ignore revoke errors
    }
  }

  if (!sessionVoiceCache.has(key) && sessionVoiceCache.size >= MAX_SESSION_CACHED_BLOBS) {
    const oldestKey = sessionVoiceCache.keys().next().value;
    if (oldestKey !== undefined) {
      const evicted = sessionVoiceCache.get(oldestKey);
      if (evicted?.audioUrl) {
        try {
          URL.revokeObjectURL(evicted.audioUrl);
        } catch {
          // Ignore revoke errors
        }
      }
      sessionVoiceCache.delete(oldestKey);
    }
  }

  sessionVoiceCache.set(key, result);
  return result;
}

/**
 * Hydrates a server-side `ServerVoiceSynthesisOutput` wire payload into a playable
 * frontend `SynthesizedVoiceResult` (converting `audioBase64` into a browser `Blob` URL
 * and retaining it in the bounded session cache for zero-cost replay and voice switching).
 *
 * Honesty invariant: only marks `mode: 'LIVE'` when genuine `audioBase64` bytes are present.
 */
export function hydrateServerVoicePayload(
  wire: ServerVoiceWirePayload
): SynthesizedVoiceResult {
  const existingCached =
    wire.mode === 'LIVE'
      ? getCachedClientVoiceResult(wire.voiceId, wire.transcript)
      : null;

  if (existingCached && existingCached.audioUrl) {
    return existingCached;
  }

  const hasGenuineAudio =
    wire.mode === 'LIVE' &&
    typeof wire.audioBase64 === 'string' &&
    wire.audioBase64.length > 32;

  const audioUrl = hasGenuineAudio
    ? base64ToBlobUrl(wire.audioBase64!, wire.audioContentType || 'audio/mpeg')
    : undefined;

  const result: SynthesizedVoiceResult = {
    audioId: wire.audioId,
    voiceId: wire.voiceId,
    voiceName: wire.voiceName,
    modelId: wire.modelId,
    durationSeconds: wire.durationSeconds,
    waveformPeaks: Array.isArray(wire.waveformPeaks) ? wire.waveformPeaks : [],
    transcript: wire.transcript,
    audioUrl,
    audioContentType: wire.audioContentType,
    cached: Boolean(wire.cached),
    mode: hasGenuineAudio ? 'LIVE' : 'DEMO',
    simulatedNotice:
      wire.simulatedNotice ??
      (hasGenuineAudio
        ? 'GENUINE ELEVENLABS NEURAL AUDIO // Synthesized server-side via ElevenLabs API. Payment remains simulated in DEMO mode (0.00 real USDC charged).'
        : 'SIMULATED DEMO AUDIO // Deterministic waveform envelope only.'),
  };

  if (hasGenuineAudio) {
    return storeClientVoiceResult(result);
  }
  return result;
}
