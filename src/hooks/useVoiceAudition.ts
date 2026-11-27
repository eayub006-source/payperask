import { useCallback, useEffect, useRef, useState } from 'react';
import { selectVoiceSynthesisService } from '../services';

export const AUDITION_SAMPLE_TEXT = 'PayPerAsk audio briefing ready on Solana x402.';

interface UseVoiceAuditionOptions {
  volume: number;
  playbackSpeed: number;
}

export interface VoiceAuditionState {
  activeVoiceId: string | null;
  loadingVoiceId: string | null;
  playingVoiceId: string | null;
  auditionError: string | null;
  clearAuditionError: () => void;
  toggleAudition: (voiceId: string) => Promise<void>;
  stopAudition: () => void;
}

/**
 * Plays a genuine server-side ElevenLabs spoken audition sample (`AUDITION_SAMPLE_TEXT`)
 * for any selectable voice profile — never a Web Audio oscillator or generated waveform.
 * Uses the shared client `Blob` URL cache + Worker SHA-256 cache so repeated clicks on a
 * voice channel replay instantaneously at zero character cost.
 */
export function useVoiceAudition({
  volume,
  playbackSpeed,
}: UseVoiceAuditionOptions): VoiceAuditionState {
  const [loadingVoiceId, setLoadingVoiceId] = useState<string | null>(null);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [auditionError, setAuditionError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const stopAudition = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setLoadingVoiceId(null);
    setPlayingVoiceId(null);
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = Math.max(0, Math.min(1, volume));
      audioRef.current.playbackRate = playbackSpeed;
    }
  }, [volume, playbackSpeed]);

  useEffect(() => {
    return () => {
      stopAudition();
    };
  }, [stopAudition]);

  const toggleAudition = useCallback(
    async (voiceId: string) => {
      setAuditionError(null);

      // Clicking the currently playing or loading voice stops playback cleanly
      if (playingVoiceId === voiceId || loadingVoiceId === voiceId) {
        stopAudition();
        return;
      }

      stopAudition();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoadingVoiceId(voiceId);

      try {
        const result = await selectVoiceSynthesisService('LIVE').synthesizeSpeech({
          text: AUDITION_SAMPLE_TEXT,
          voiceId,
          audition: true,
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        if (result.mode !== 'LIVE' || !result.audioUrl) {
          throw new Error('ElevenLabs did not return a playable MP3 audition stream.');
        }

        if (!audioRef.current) {
          audioRef.current = new Audio();
        }
        const el = audioRef.current;
        el.src = result.audioUrl;
        el.volume = Math.max(0, Math.min(1, volume));
        el.playbackRate = playbackSpeed;
        el.onended = () => {
          setPlayingVoiceId((curr) => (curr === voiceId ? null : curr));
        };
        el.onerror = () => {
          setPlayingVoiceId(null);
          setAuditionError('Browser could not decode the ElevenLabs MP3 audition clip.');
        };

        setLoadingVoiceId(null);
        setPlayingVoiceId(voiceId);
        await el.play();
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setLoadingVoiceId(null);
        setPlayingVoiceId(null);
        setAuditionError(
          err instanceof Error
            ? err.message
            : 'ElevenLabs voice audition failed. Verify ELEVENLABS_API_KEY on the Worker.'
        );
      }
    },
    [loadingVoiceId, playbackSpeed, playingVoiceId, stopAudition, volume]
  );

  return {
    activeVoiceId: playingVoiceId ?? loadingVoiceId,
    loadingVoiceId,
    playingVoiceId,
    auditionError,
    clearAuditionError: () => setAuditionError(null),
    toggleAudition,
    stopAudition,
  };
}
