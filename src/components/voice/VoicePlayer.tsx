import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { useApp } from '../../hooks/useAppContext';
import { services } from '../../services';
import { PlaybackSettings, SynthesizedVoiceResult } from '../../types';
import { demoToneEngine } from '../../utils/audioCue';
import { formatDuration } from '../../utils/format';
import { WaveformBars } from './WaveformBars';

const SPEED_STEPS: PlaybackSettings['playbackSpeed'][] = [0.9, 1.0, 1.15, 1.25];

interface VoicePlayerProps {
  voiceResult: SynthesizedVoiceResult;
  autoPlay?: boolean;
}

export const VoicePlayer: React.FC<VoicePlayerProps> = ({ voiceResult, autoPlay = false }) => {
  const { settings, updatePlaybackSettings } = useApp();
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [resolvedDuration, setResolvedDuration] = useState(voiceResult.durationSeconds);
  const [muted, setMuted] = useState(false);
  const [audioPlaybackError, setAudioPlaybackError] = useState<string | null>(null);

  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const progressRef = useRef(0);
  const voiceProfile = services.voice.getVoiceById(voiceResult.voiceId);
  const isLiveNeuralAudio = voiceResult.mode === 'LIVE' && Boolean(voiceResult.audioUrl);
  const duration = Math.max(1, resolvedDuration || voiceResult.durationSeconds);
  const speed = settings.playback.playbackSpeed;

  const handleCycleSpeed = () => {
    const currentIndex = SPEED_STEPS.indexOf(speed);
    const nextSpeed = SPEED_STEPS[(currentIndex + 1) % SPEED_STEPS.length];
    updatePlaybackSettings({ playbackSpeed: nextSpeed });
  };

  // Reset transport whenever a new voice synthesis result arrives
  useEffect(() => {
    demoToneEngine.stop();
    setCurrentTime(0);
    setResolvedDuration(voiceResult.durationSeconds);
    setAudioPlaybackError(null);
    progressRef.current = 0;

    if (isLiveNeuralAudio && audioElementRef.current) {
      const el = audioElementRef.current;
      el.pause();
      el.currentTime = 0;
      el.playbackRate = speed;
      el.volume = Math.max(0, Math.min(1, settings.playback.volume));
      el.muted = muted;

      if (autoPlay) {
        el.play()
          .then(() => setPlaying(true))
          .catch(() => {
            // Browser autoplay policy blocked unmuted playback until user gesture
            setPlaying(false);
          });
      } else {
        setPlaying(false);
      }
      return;
    }

    setPlaying(autoPlay);
    return () => {
      demoToneEngine.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceResult.audioId, voiceResult.audioUrl, isLiveNeuralAudio, autoPlay]);

  // Sync live HTMLAudioElement speed, volume, and mute controls in real time
  useEffect(() => {
    if (!isLiveNeuralAudio || !audioElementRef.current) return;
    const el = audioElementRef.current;
    el.playbackRate = speed;
    el.volume = Math.max(0, Math.min(1, settings.playback.volume));
    el.muted = muted;
  }, [isLiveNeuralAudio, speed, settings.playback.volume, muted]);

  // Simulated DEMO timer & Web Audio cadence engine (runs ONLY when mode !== 'LIVE')
  useEffect(() => {
    if (isLiveNeuralAudio) {
      demoToneEngine.stop();
      return;
    }

    if (!playing) {
      demoToneEngine.stop();
      return;
    }

    if (settings.playback.subtleSoundEffects && !muted) {
      demoToneEngine.startCadence(
        voiceProfile.cadenceHz,
        settings.playback.volume,
        voiceResult.waveformPeaks,
        () =>
          Math.floor(
            (progressRef.current / Math.max(1, duration)) * voiceResult.waveformPeaks.length
          )
      );
    } else {
      demoToneEngine.stop();
    }

    const tickMs = 100;
    const timer = window.setInterval(() => {
      setCurrentTime((prev) => {
        const next = prev + (tickMs / 1000) * speed;
        progressRef.current = next;
        if (next >= duration) {
          setPlaying(false);
          demoToneEngine.stop();
          return duration;
        }
        return next;
      });
    }, tickMs);

    return () => {
      window.clearInterval(timer);
      demoToneEngine.stop();
    };
  }, [
    isLiveNeuralAudio,
    playing,
    duration,
    speed,
    muted,
    settings.playback.subtleSoundEffects,
    settings.playback.volume,
    voiceProfile.cadenceHz,
    voiceResult.waveformPeaks,
  ]);

  const togglePlay = () => {
    setAudioPlaybackError(null);

    if (isLiveNeuralAudio && audioElementRef.current) {
      const el = audioElementRef.current;
      if (playing) {
        el.pause();
        setPlaying(false);
        return;
      }

      if (el.ended || currentTime >= duration - 0.05) {
        el.currentTime = 0;
        setCurrentTime(0);
        progressRef.current = 0;
      }

      el.playbackRate = speed;
      el.play()
        .then(() => setPlaying(true))
        .catch(() => {
          setPlaying(false);
          setAudioPlaybackError('Browser blocked audio playback. Click Play again to start.');
        });
      return;
    }

    if (currentTime >= duration) {
      setCurrentTime(0);
      progressRef.current = 0;
      setPlaying(true);
      return;
    }
    setPlaying((prev) => !prev);
  };

  const handleRestart = () => {
    setAudioPlaybackError(null);

    if (isLiveNeuralAudio && audioElementRef.current) {
      const el = audioElementRef.current;
      el.currentTime = 0;
      el.playbackRate = speed;
      setCurrentTime(0);
      progressRef.current = 0;
      el.play()
        .then(() => setPlaying(true))
        .catch(() => setPlaying(false));
      return;
    }

    setCurrentTime(0);
    progressRef.current = 0;
    setPlaying(true);
  };

  const handleSeek = (ratio: number) => {
    const boundedRatio = Math.max(0, Math.min(1, ratio));
    const nextTime = boundedRatio * duration;
    setCurrentTime(nextTime);
    progressRef.current = nextTime;

    if (isLiveNeuralAudio && audioElementRef.current) {
      audioElementRef.current.currentTime = nextTime;
    }
  };

  const progressRatio = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <div className="surface-inset overflow-hidden rounded-2xl">
      {/* Real HTML5 Audio Element for LIVE ElevenLabs Neural MP3 Stream */}
      {isLiveNeuralAudio && voiceResult.audioUrl && (
        <audio
          ref={audioElementRef}
          src={voiceResult.audioUrl}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const actualDur = e.currentTarget.duration;
            if (Number.isFinite(actualDur) && actualDur > 0) {
              setResolvedDuration(actualDur);
            }
          }}
          onDurationChange={(e) => {
            const actualDur = e.currentTarget.duration;
            if (Number.isFinite(actualDur) && actualDur > 0) {
              setResolvedDuration(actualDur);
            }
          }}
          onTimeUpdate={(e) => {
            const t = e.currentTarget.currentTime;
            setCurrentTime(t);
            progressRef.current = t;
          }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false);
            setCurrentTime(duration);
            progressRef.current = duration;
          }}
          onError={() => {
            setPlaying(false);
            setAudioPlaybackError('Unable to decode ElevenLabs MP3 audio stream.');
          }}
        />
      )}

      {/* Voice identity row */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-300 via-brand-500 to-brand-800 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]">
            {voiceResult.voiceName.charAt(0)}
            {playing && (
              <span className="absolute -inset-1 animate-pulse-subtle rounded-full ring-1 ring-accent/60" />
            )}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink-primary">{voiceResult.voiceName}</p>
            <p className="truncate text-xs text-ink-muted">
              {voiceProfile.accent}
              <span className="hidden sm:inline">
                {' · '}
                {isLiveNeuralAudio && voiceResult.modelId
                  ? voiceResult.modelId
                  : `${voiceProfile.cadenceHz} Hz`}
              </span>
            </p>
          </div>
        </div>

        {isLiveNeuralAudio ? (
          <span className="chip chip-live">
            <span className="dot bg-accent" />
            ElevenLabs neural audio{voiceResult.cached ? ' · cached' : ''}
          </span>
        ) : (
          <span className="chip chip-demo">Simulated preview</span>
        )}
      </div>

      {/* Transport & waveform */}
      <div className="p-4 sm:p-5">
        <div className="space-y-3 sm:flex sm:items-center sm:gap-4 sm:space-y-0">
          <div className="flex items-center gap-3.5 sm:min-w-0 sm:flex-1">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={
                playing
                  ? isLiveNeuralAudio
                    ? 'Pause ElevenLabs audio'
                    : 'Pause simulated audio'
                  : isLiveNeuralAudio
                  ? 'Play ElevenLabs audio'
                  : 'Play simulated audio'
              }
              className="btn-primary h-12 w-12 shrink-0 !p-0 active:scale-95"
            >
              {playing ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="ml-0.5 h-4 w-4 fill-current" />
              )}
            </button>

            <div className="min-w-0 flex-1">
              <WaveformBars
                peaks={voiceResult.waveformPeaks}
                progressRatio={progressRatio}
                active={playing}
                interactive
                onSeekRatio={handleSeek}
                heightClass="h-12"
              />
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-white/[0.06] pt-3 sm:justify-end sm:border-t-0 sm:pt-0">
            <span className="font-mono text-xs tabular-nums text-ink-primary">
              {formatDuration(currentTime)}
              <span className="text-ink-muted"> / {formatDuration(duration)}</span>
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCycleSpeed}
                title="Cycle playback speed"
                aria-label={`Playback speed ${speed}x. Click to change speed.`}
                className="inline-flex h-8 min-w-[3rem] items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 font-mono text-[11px] text-ink-primary transition-colors hover:border-accent/50"
              >
                {speed}x
              </button>

              <button
                type="button"
                onClick={handleRestart}
                title="Replay from beginning (cached locally — zero extra TTS cost)"
                aria-label="Replay audio from beginning"
                className="icon-btn"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setMuted((prev) => !prev)}
                title={muted ? 'Unmute audio' : 'Mute audio'}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="icon-btn"
              >
                {muted ? (
                  <VolumeX className="h-3.5 w-3.5 text-signal-crimson" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>

        {audioPlaybackError && (
          <p className="mt-3 text-xs text-signal-crimson">{audioPlaybackError}</p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3 text-[11px] text-ink-muted">
          <span>{voiceResult.simulatedNotice}</span>
          <span>Cached locally · free replays</span>
        </div>
      </div>
    </div>
  );
};
