import React, { useEffect, useRef, useState } from 'react';
import { Info, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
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
        () => Math.floor((progressRef.current / Math.max(1, duration)) * voiceResult.waveformPeaks.length)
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
    <div className="rounded-xl border border-border bg-canvas-elevated p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-2 w-2 rounded-full bg-accent" />
          <span className="text-xs font-medium text-ink-primary">
            Voice Briefing · {voiceResult.voiceName}
          </span>
          <button
            type="button"
            onClick={handleCycleSpeed}
            title="Cycle playback speed"
            aria-label={`Playback speed ${speed}x. Click to change speed.`}
            className="rounded border border-border bg-canvas-subtle px-2 py-0.5 font-mono text-[11px] text-ink-secondary transition-colors hover:border-border-strong hover:text-ink-primary"
          >
            {speed}x
          </button>
        </div>

        <span className="inline-flex items-center gap-1.5 text-[11px] text-amber-300/90">
          <Info className="h-3.5 w-3.5 shrink-0" />
          <span>Simulated ElevenLabs preview</span>
        </span>
      </div>

      <div className="mt-4 space-y-3 sm:space-y-0 sm:flex sm:items-center sm:gap-4">
        <div className="flex items-center gap-3 sm:flex-1 sm:min-w-0">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? 'Pause simulated audio' : 'Play simulated audio'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-canvas transition-colors hover:bg-accent-hover"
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
              heightClass="h-11"
            />
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border-subtle pt-2.5 sm:border-t-0 sm:pt-0 sm:justify-end">
          <span className="font-mono text-xs text-ink-secondary tabular-nums">
            {formatDuration(currentTime)} / {formatDuration(duration)}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleRestart}
              title="Replay from start"
              aria-label="Replay audio from beginning"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-canvas text-ink-secondary transition-colors hover:border-border-strong hover:text-ink-primary"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setMuted((prev) => !prev)}
              title={muted ? 'Unmute tone cadence' : 'Mute tone cadence'}
              aria-label={muted ? 'Unmute' : 'Mute'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-canvas text-ink-secondary transition-colors hover:border-border-strong hover:text-ink-primary"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>

      <p className="mt-3 text-[11px] text-ink-muted">{voiceResult.simulatedNotice}</p>
    </div>
  );
};
