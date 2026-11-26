import React, { useEffect, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { SAMPLE_PROMPTS } from '../../data/mockData';
import { formatDuration } from '../../utils/format';

interface MicRecorderSimulatorProps {
  disabled?: boolean;
  onTranscriptCaptured: (transcript: string) => void;
}

const LIVE_BARS = [0.4, 0.75, 0.95, 0.6, 0.85, 0.5, 0.7];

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
      const prompt = SAMPLE_PROMPTS[sampleIndex % SAMPLE_PROMPTS.length];
      setRecording(false);
      setSampleIndex((prev) => prev + 1);
      onTranscriptCaptured(prompt.voiceTranscriptSample);
    }, 2800);

    return () => {
      window.clearInterval(tick);
      window.clearTimeout(autoStop);
    };
  }, [recording, sampleIndex, onTranscriptCaptured]);

  const handleToggle = () => {
    if (disabled) return;
    if (recording) {
      const prompt = SAMPLE_PROMPTS[sampleIndex % SAMPLE_PROMPTS.length];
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
        className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-all ${
          recording
            ? 'border-red-500/50 bg-red-500/10 text-red-300'
            : 'border-border bg-canvas text-ink-secondary hover:border-border-strong hover:text-ink-primary'
        } disabled:opacity-50`}
      >
        {recording ? (
          <>
            <Square className="h-3.5 w-3.5 fill-current text-red-400" />
            <span>Stop ({formatDuration(elapsedSeconds)})</span>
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
          className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-canvas px-2.5 py-1.5 text-[11px] text-ink-secondary"
        >
          <span className="flex h-3.5 items-center gap-0.5">
            {LIVE_BARS.map((h, i) => (
              <span
                key={i}
                style={{ height: `${Math.round(h * 100)}%` }}
                className="w-0.5 animate-pulse rounded-full bg-accent"
              />
            ))}
          </span>
          <span>Simulating capture...</span>
        </div>
      )}
    </div>
  );
};
