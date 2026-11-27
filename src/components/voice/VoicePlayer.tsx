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
    <div className="border border-border bg-canvas">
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

      {/* Top channel telemetry strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-4 py-2.5 font-mono text-[11px]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2 text-ink-primary">
            <span
              className={`h-2 w-2 ${
                playing ? 'bg-accent animate-pulse-subtle' : 'bg-ink-muted'
              }`}
            />
            <span className="uppercase tracking-wider">{voiceResult.voiceName}</span>
          </span>
          <span className="text-ink-muted">·</span>
          <span className="text-ink-secondary">{voiceProfile.accent}</span>
          <span className="hidden sm:inline text-ink-muted">
            {isLiveNeuralAudio && voiceResult.modelId
              ? `(${voiceResult.modelId})`
              : `(${voiceProfile.cadenceHz} Hz)`}
          </span>
        </div>

        {isLiveNeuralAudio ? (
          <span className="inline-flex items-center gap-1.5 border border-accent/40 bg-accent-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-accent">
            <span className="h-1.5 w-1.5 bg-accent" />
            LIVE ElevenLabs Neural Audio{voiceResult.cached ? ' · Cached' : ''}
          </span>
        ) : (
          <span className="text-[10px] uppercase tracking-[0.12em] text-signal-amber">
            Simulated ElevenLabs Preview
          </span>
        )}
      </div>

      {/* Main studio transport & waveform */}
      <div className="p-4 sm:p-5">
        <div className="space-y-3 sm:space-y-0 sm:flex sm:items-center sm:gap-4">
          <div className="flex items-center gap-3.5 sm:flex-1 sm:min-w-0">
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
              className="flex h-11 w-11 shrink-0 items-center justify-center bg-accent text-canvas transition-transform duration-150 hover:bg-accent-hover active:scale-95"
            >
              {playing ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 fill-current ml-0.5" />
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

          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border-subtle pt-3 sm:border-t-0 sm:pt-0 sm:justify-end">
            <span className="font-mono text-xs text-ink-primary tabular-nums">
              {formatDuration(currentTime)}
              <span className="text-ink-muted"> / {formatDuration(duration)}</span>
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCycleSpeed}
                title="Cycle playback speed"
                aria-label={`Playback speed ${speed}x. Click to change speed.`}
                className="inline-flex h-8 items-center justify-center border border-border bg-canvas-elevated px-2.5 font-mono text-[11px] text-ink-primary transition-colors hover:border-accent"
              >
                {speed}x
              </button>

              <button
                type="button"
                onClick={handleRestart}
                title="Replay from beginning (cached locally — zero extra TTS cost)"
                aria-label="Replay audio from beginning"
                className="inline-flex h-8 w-8 items-center justify-center border border-border bg-canvas-elevated text-ink-secondary transition-colors hover:border-border-strong hover:text-ink-primary"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setMuted((prev) => !prev)}
                title={muted ? 'Unmute audio' : 'Mute audio'}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="inline-flex h-8 w-8 items-center justify-center border border-border bg-canvas-elevated text-ink-secondary transition-colors hover:border-border-strong hover:text-ink-primary"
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
          <p className="mt-3 font-mono text-xs text-signal-crimson">{audioPlaybackError}</p>
        )}

        {/* Progress hairline + disclosure */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2.5 text-[11px] text-ink-muted">
          <span>{voiceResult.simulatedNotice}</span>
          <span className="font-mono text-[10px] uppercase tracking-wider">
            Cached locally · Unlimited free replays
          </span>
        </div>
      </div>
    </div>
  );
};
