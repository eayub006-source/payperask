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
  const [muted, setMuted] = useState(false);

  const progressRef = useRef(0);
  const voiceProfile = services.voice.getVoiceById(voiceResult.voiceId);
  const duration = voiceResult.durationSeconds;
  const speed = settings.playback.playbackSpeed;

  const handleCycleSpeed = () => {
    const currentIndex = SPEED_STEPS.indexOf(speed);
    const nextSpeed = SPEED_STEPS[(currentIndex + 1) % SPEED_STEPS.length];
    updatePlaybackSettings({ playbackSpeed: nextSpeed });
  };

  useEffect(() => {
    setCurrentTime(0);
    progressRef.current = 0;
    setPlaying(autoPlay);
    return () => {
      demoToneEngine.stop();
    };
  }, [voiceResult.audioId, autoPlay]);

  useEffect(() => {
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
    if (currentTime >= duration) {
      setCurrentTime(0);
      progressRef.current = 0;
      setPlaying(true);
      return;
    }
    setPlaying((prev) => !prev);
  };

  const handleRestart = () => {
    setCurrentTime(0);
    progressRef.current = 0;
    setPlaying(true);
  };

  const handleSeek = (ratio: number) => {
    const nextTime = ratio * duration;
    setCurrentTime(nextTime);
    progressRef.current = nextTime;
  };

  const progressRatio = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <div className="border border-border bg-canvas">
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
          <span className="hidden sm:inline text-ink-muted">({voiceProfile.cadenceHz} Hz)</span>
        </div>

        <span className="text-[10px] uppercase tracking-[0.12em] text-signal-amber">
          Simulated ElevenLabs Preview
        </span>
      </div>

      {/* Main studio transport & waveform */}
      <div className="p-4 sm:p-5">
        <div className="space-y-3 sm:space-y-0 sm:flex sm:items-center sm:gap-4">
          <div className="flex items-center gap-3.5 sm:flex-1 sm:min-w-0">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Pause simulated audio' : 'Play simulated audio'}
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
                title="Replay from beginning"
                aria-label="Replay audio from beginning"
                className="inline-flex h-8 w-8 items-center justify-center border border-border bg-canvas-elevated text-ink-secondary transition-colors hover:border-border-strong hover:text-ink-primary"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setMuted((prev) => !prev)}
                title={muted ? 'Unmute tone cadence' : 'Mute tone cadence'}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="inline-flex h-8 w-8 items-center justify-center border border-border bg-canvas-elevated text-ink-secondary transition-colors hover:border-border-strong hover:text-ink-primary"
              >
                {muted ? <VolumeX className="h-3.5 w-3.5 text-signal-crimson" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Progress hairline + disclosure */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2.5 text-[11px] text-ink-muted">
          <span>{voiceResult.simulatedNotice}</span>
          <span className="font-mono text-[10px] uppercase tracking-wider">
            Unlimited free replays
          </span>
        </div>
      </div>
    </div>
  );
};
