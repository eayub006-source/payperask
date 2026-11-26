import React, { useEffect, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { CURATED_PROMPTS } from '../../data/mockData';
import { formatDuration } from '../../utils/format';

interface MicRecorderSimulatorProps {
  disabled?: boolean;
  onTranscriptCaptured: (transcript: string) => void;
}

const LIVE_LEVELS = [0.35, 0.8, 0.95, 0.55, 0.88, 0.45, 0.72, 0.6];

export const MicRecorderSimulator: React.FC<MicRecorderSimulatorProps> = ({
  disabled = false,
  onTranscriptCaptured,
}) => {
  const [recording, setRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [sampleIndex, setSampleIndex] = useState(0);

  useEffect(() => {
    if (!recording) {
      setElapsedSeconds(0);
      return;
    }

    const tick = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    const autoStop = window.setTimeout(() => {
      const prompt = CURATED_PROMPTS[sampleIndex % CURATED_PROMPTS.length];
      setRecording(false);
      setSampleIndex((prev) => prev + 1);
      onTranscriptCaptured(prompt.voiceTranscriptSample);
    }, 2600);

    return () => {
      window.clearInterval(tick);
      window.clearTimeout(autoStop);
    };
  }, [recording, sampleIndex, onTranscriptCaptured]);

  const handleToggle = () => {
    if (disabled) return;
    if (recording) {
      const prompt = CURATED_PROMPTS[sampleIndex % CURATED_PROMPTS.length];
      setRecording(false);
      setSampleIndex((prev) => prev + 1);
      onTranscriptCaptured(prompt.voiceTranscriptSample);
    } else {
      setRecording(true);
    }
  };

  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        aria-pressed={recording}
        title={
          recording
            ? 'Stop simulated microphone capture'
            : 'Simulate voice question dictation'
        }
        className={`inline-flex items-center gap-2 border px-3 py-2 font-mono text-[11px] uppercase tracking-wider transition-colors ${
          recording
            ? 'border-signal-crimson bg-signal-crimson/10 text-signal-crimson'
            : 'border-border bg-canvas text-ink-secondary hover:border-accent hover:text-ink-primary'
        } disabled:opacity-50`}
      >
        {recording ? (
          <>
            <Square className="h-3 w-3 fill-current" />
            <span>REC {formatDuration(elapsedSeconds)}</span>
          </>
        ) : (
          <>
            <Mic className="h-3.5 w-3.5 text-accent" />
            <span>Voice Input (Demo)</span>
          </>
        )}
      </button>

      {recording && (
        <div
          aria-live="polite"
          className="hidden sm:inline-flex items-center gap-2 border border-border-subtle bg-canvas px-2.5 py-2 font-mono text-[10px] uppercase tracking-wider text-ink-secondary"
        >
          <span className="flex h-3 items-center gap-[2px]">
            {LIVE_LEVELS.map((h, i) => (
              <span
                key={i}
                style={{ height: `${Math.round(h * 100)}%` }}
                className="w-[2px] animate-pulse bg-signal-crimson"
              />
            ))}
          </span>
          <span>Capturing Demo Signal</span>
        </div>
      )}
    </div>
  );
};
