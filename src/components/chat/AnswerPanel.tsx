import React, { useState } from 'react';
import { Check, Copy, RotateCcw } from 'lucide-react';
import { AIAnswerResult, SynthesizedVoiceResult } from '../../types';
import { VoicePlayer } from '../voice/VoicePlayer';

interface AnswerPanelProps {
  answer: AIAnswerResult;
  voiceResult: SynthesizedVoiceResult;
  autoPlay?: boolean;
  onNewQuestion: () => void;
}

export const AnswerPanel: React.FC<AnswerPanelProps> = ({
  answer,
  voiceResult,
  autoPlay = false,
  onNewQuestion,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      const fullText = [answer.summary, ...answer.bodyParagraphs].join('\n\n');
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <article className="space-y-5 rounded-2xl border border-border bg-canvas-elevated p-5 sm:p-6">
      {/* Header metadata */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md border border-border bg-canvas px-2 py-0.5 font-mono text-[11px] text-ink-secondary">
            {answer.modelLabel}
          </span>
          <span className="font-mono text-[11px] text-ink-muted">{answer.latencyMs} ms</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-canvas px-2.5 py-1.5 text-xs text-ink-secondary transition-colors hover:border-border-strong hover:text-ink-primary"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-accent" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>

          <button
            type="button"
            onClick={onNewQuestion}
            className="inline-flex items-center gap-1.5 rounded-lg border border-accent/40 bg-accent-muted px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:border-accent"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            New Question
          </button>
        </div>
      </div>

      {/* Voice player */}
      <VoicePlayer voiceResult={voiceResult} autoPlay={autoPlay} />

      {/* Executive summary */}
      <div className="rounded-xl border border-border-subtle bg-canvas p-4">
        <p className="text-[11px] font-medium uppercase tracking-wider text-accent">
          Direct Synthesis
        </p>
        <p className="mt-1.5 text-sm font-medium leading-relaxed text-ink-primary sm:text-[15px]">
          {answer.summary}
        </p>
      </div>

      {/* Body paragraphs */}
      <div className="space-y-3.5 text-sm leading-relaxed text-ink-secondary">
        {answer.bodyParagraphs.map((paragraph, idx) => (
          <p key={idx}>{paragraph}</p>
        ))}
      </div>

      {/* Key takeaways */}
      {answer.keyTakeaways.length > 0 && (
        <div className="border-t border-border-subtle pt-4">
          <p className="text-xs font-medium text-ink-primary">Key Takeaways</p>
          <ul className="mt-2.5 space-y-1.5">
            {answer.keyTakeaways.map((point, idx) => (
              <li key={idx} className="flex items-start gap-2.5 text-xs text-ink-secondary">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Honest simulation notice */}
      <div className="border-t border-border-subtle pt-3 text-[11px] text-ink-muted">
        {answer.simulatedNotice}
      </div>
    </article>
  );
};
