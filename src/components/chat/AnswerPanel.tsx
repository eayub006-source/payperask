import React, { useState } from 'react';
import { Check, Copy, Plus, RefreshCw } from 'lucide-react';
import { AIAnswerResult, SynthesizedVoiceResult } from '../../types';
import { VoicePlayer } from '../voice/VoicePlayer';

interface AnswerPanelProps {
  answer: AIAnswerResult;
  voiceResult: SynthesizedVoiceResult;
  audioNotice?: string | null;
  autoPlay?: boolean;
  regeneratingVoice?: boolean;
  onRegenerateVoice?: () => void;
  onNewQuestion: () => void;
}

export const AnswerPanel: React.FC<AnswerPanelProps> = ({
  answer,
  voiceResult,
  audioNotice = null,
  autoPlay = false,
  regeneratingVoice = false,
  onRegenerateVoice,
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
    <article className="border border-border bg-canvas-elevated animate-reveal-up">
      {/* Top Briefing Metadata & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-3.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px]">
          {answer.mode === 'LIVE' ? (
            <span className="inline-flex items-center gap-1.5 border border-accent/50 bg-accent-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent">
              <span className="h-1.5 w-1.5 bg-accent" />
              LIVE GEMINI AI
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 border border-border bg-canvas px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-signal-amber">
              <span className="h-1.5 w-1.5 bg-signal-amber" />
              SIMULATED DEMO AI
            </span>
          )}
          {voiceResult.mode === 'LIVE' && voiceResult.audioUrl ? (
            <span className="inline-flex items-center gap-1.5 border border-accent/40 bg-accent-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent">
              <span className="h-1.5 w-1.5 bg-accent" />
              LIVE ELEVENLABS
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 border border-border bg-canvas px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-signal-amber">
              <span className="h-1.5 w-1.5 bg-signal-amber" />
              DEMO AUDIO
            </span>
          )}
          <span className="inline-flex items-center gap-1 border border-border bg-canvas px-2 py-0.5 text-[10px] uppercase tracking-wider text-ink-muted">
            DEMO PAYMENT
          </span>
          <span className="text-ink-muted">/</span>
          <span className="text-ink-secondary">{answer.modelLabel}</span>
          <span className="text-ink-muted">· {answer.latencyMs} ms</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 border border-border bg-canvas px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-secondary transition-colors hover:border-border-strong hover:text-ink-primary"
          >
            {copied ? <Check className="h-3 w-3 text-accent" /> : <Copy className="h-3 w-3" />}
            <span>{copied ? 'Copied' : 'Copy Text'}</span>
          </button>

          {onRegenerateVoice && (
            <button
              type="button"
              disabled={regeneratingVoice}
              onClick={onRegenerateVoice}
              title="Re-synthesize audio using the currently selected voice channel without a new payment"
              className="inline-flex items-center gap-1.5 border border-border bg-canvas px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-secondary transition-colors hover:border-accent hover:text-ink-primary disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${regeneratingVoice ? 'animate-spin text-accent' : ''}`} />
              <span>{regeneratingVoice ? 'Rendering...' : 'Re-Voice'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onNewQuestion}
            className="inline-flex items-center gap-1.5 bg-accent px-3.5 py-1.5 font-display text-xs font-semibold uppercase tracking-wider text-canvas transition-colors hover:bg-accent-hover"
          >
            <Plus className="h-3.5 w-3.5" />
            New Ask
          </button>
        </div>
      </div>

      <div className="p-5 sm:p-6 space-y-6">
        {audioNotice && (
          <div
            role="status"
            className="border-l-2 border-signal-amber bg-canvas px-4 py-3 font-mono text-xs text-signal-amber"
          >
            AUDIO CHANNEL DIAGNOSTIC // {audioNotice}
          </div>
        )}

        {/* Audio Master Transport */}
        <VoicePlayer voiceResult={voiceResult} autoPlay={autoPlay} />

        {/* Editorial Thesis Lead */}
        <div className="border-l-2 border-accent pl-4 sm:pl-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-accent">
            Executive Thesis
          </p>
          <p className="mt-1.5 font-display text-base font-medium leading-snug text-ink-primary sm:text-lg">
            {answer.summary}
          </p>
        </div>

        {/* Analytical Body */}
        <div className="space-y-4 text-sm leading-[1.75] text-ink-secondary sm:text-[15px]">
          {answer.bodyParagraphs.map((paragraph, idx) => (
            <p key={idx}>{paragraph}</p>
          ))}
        </div>

        {/* Structured Key Points */}
        {answer.keyTakeaways.length > 0 && (
          <div className="border-t border-border-subtle pt-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
              Key Takeaways
            </p>
            <ul className="mt-3 grid gap-2.5 sm:grid-cols-3">
              {answer.keyTakeaways.map((point, idx) => (
                <li
                  key={idx}
                  className="border border-border-subtle bg-canvas p-3.5 text-xs leading-relaxed text-ink-secondary"
                >
                  <span className="mb-1.5 block font-mono text-[10px] text-accent">
                    0{idx + 1}
                  </span>
                  {point}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Provenance & payment separation footnote */}
        <div
          className={`border-t border-border-subtle pt-3 font-mono text-[11px] ${
            answer.mode === 'LIVE' ? 'text-ink-secondary' : 'text-ink-muted'
          }`}
        >
          {answer.simulatedNotice}
        </div>
      </div>
    </article>
  );
};
