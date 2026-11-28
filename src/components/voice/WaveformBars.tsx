import React from 'react';

interface WaveformBarsProps {
  peaks: number[];
  progressRatio?: number;
  active?: boolean;
  interactive?: boolean;
  onSeekRatio?: (ratio: number) => void;
  heightClass?: string;
}

export const WaveformBars: React.FC<WaveformBarsProps> = ({
  peaks,
  progressRatio = 0,
  active = false,
  interactive = false,
  onSeekRatio,
  heightClass = 'h-14',
}) => {
  const handleBarClick = (index: number) => {
    if (!interactive || !onSeekRatio || peaks.length === 0) return;
    const ratio = index / Math.max(1, peaks.length - 1);
    onSeekRatio(Math.min(1, Math.max(0, ratio)));
  };

  const handleSliderKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!interactive || !onSeekRatio) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onSeekRatio(Math.min(1, progressRatio + 0.05));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onSeekRatio(Math.max(0, progressRatio - 0.05));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onSeekRatio(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      onSeekRatio(1);
    }
  };

  return (
    <div
      role={interactive ? 'slider' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={interactive ? handleSliderKeyDown : undefined}
      aria-label={interactive ? 'Audio waveform progress' : undefined}
      aria-valuemin={interactive ? 0 : undefined}
      aria-valuemax={interactive ? 100 : undefined}
      aria-valuenow={interactive ? Math.round(progressRatio * 100) : undefined}
      className={`relative flex w-full items-center gap-[1.5px] sm:gap-[3px] focus:outline-none rounded-md focus-visible:ring-1 focus-visible:ring-accent ${heightClass}`}
    >
      {/* Subtle studio center axis line */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-white/[0.05]"
      />

      {peaks.map((peak, idx) => {
        const barRatio = idx / Math.max(1, peaks.length - 1);
        const isPlayed = barRatio <= progressRatio;
        const isPlayhead =
          peaks.length > 1 && Math.abs(barRatio - progressRatio) < 1 / peaks.length;

        const dynamicScale = active
          ? Math.min(
              1,
              Math.max(0.16, peak * (0.84 + Math.sin(idx * 1.35 + progressRatio * 42) * 0.2))
            )
          : peak;

        return (
          <button
            key={idx}
            type="button"
            disabled={!interactive}
            onClick={() => handleBarClick(idx)}
            tabIndex={-1}
            aria-hidden="true"
            className={`group relative z-10 flex-1 min-w-0 h-full flex items-center justify-center focus:outline-none ${
              interactive ? 'cursor-pointer' : 'cursor-default'
            }`}
          >
            <span
              style={{ height: `${Math.round(dynamicScale * 100)}%` }}
              className={`w-full max-w-[3px] rounded-full transition-all duration-150 ${
                isPlayhead && (active || progressRatio > 0)
                  ? 'bg-white shadow-[0_0_10px_rgba(255,255,255,0.8)]'
                  : isPlayed
                  ? 'bg-gradient-to-t from-brand-500 to-accent shadow-[0_0_8px_rgba(139,92,246,0.45)]'
                  : active
                  ? 'bg-white/25 group-hover:bg-white/45'
                  : 'bg-white/[0.14] group-hover:bg-white/30'
              }`}
            />
          </button>
        );
      })}
    </div>
  );
};
