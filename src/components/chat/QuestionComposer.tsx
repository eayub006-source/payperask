import React from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { SAMPLE_PROMPTS } from '../../data/mockData';
import { VoiceProfile } from '../../types';
import { formatUsdc, QUESTION_PRICE_USDC } from '../../utils/format';
import { MicRecorderSimulator } from '../voice/MicRecorderSimulator';

interface QuestionComposerProps {
  question: string;
  onChangeQuestion: (value: string) => void;
  selectedVoiceId: string;
  voices: VoiceProfile[];
  onChangeVoice: (voiceId: string) => void;
  onSubmitQuestion: () => void;
  disabled?: boolean;
  submitting?: boolean;
  validationError?: string | null;
}

export const QuestionComposer: React.FC<QuestionComposerProps> = ({
  question,
  onChangeQuestion,
  selectedVoiceId,
  voices,
  onChangeVoice,
  onSubmitQuestion,
  disabled = false,
  submitting = false,
  validationError = null,
}) => {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!disabled) {
        onSubmitQuestion();
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-canvas-elevated p-4 shadow-sm transition-colors focus-within:border-border-strong sm:p-5">
        <div className="flex items-center justify-between gap-2 pb-2">
          <label htmlFor="question-input" className="text-xs font-medium text-ink-secondary">
            Ask a high-signal question
          </label>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-accent/30 bg-accent-muted px-2.5 py-0.5 font-mono text-[11px] font-medium text-accent">
            Price: {formatUsdc(QUESTION_PRICE_USDC)}
          </span>
        </div>

        <textarea
          id="question-input"
          rows={4}
          disabled={disabled}
          value={question}
          onChange={(e) => onChangeQuestion(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask a technical, strategic, or research question..."
          className="mt-1 w-full resize-none bg-transparent text-sm leading-relaxed text-ink-primary placeholder:text-ink-muted focus:outline-none disabled:opacity-60 sm:text-[15px]"
        />

        {validationError && (
          <p role="alert" className="mt-2 text-xs text-red-400">
            {validationError}
          </p>
        )}

        <div className="mt-4 flex flex-col justify-between gap-3 border-t border-border-subtle pt-3.5 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <MicRecorderSimulator
              disabled={disabled}
              onTranscriptCaptured={(transcript) => onChangeQuestion(transcript)}
            />

            <div className="flex items-center gap-1.5 rounded-lg border border-border bg-canvas px-2.5 py-1.5 text-xs">
              <span className="text-ink-muted">Voice:</span>
              <select
                aria-label="Select voice profile"
                disabled={disabled}
                value={selectedVoiceId}
                onChange={(e) => onChangeVoice(e.target.value)}
                className="bg-transparent font-medium text-ink-primary focus:outline-none disabled:opacity-60"
              >
                {voices.map((v) => (
                  <option key={v.id} value={v.id} className="bg-canvas-elevated text-ink-primary">
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <span className="hidden lg:inline text-[11px] text-ink-muted">Cmd + Enter</span>
            <button
              type="button"
              disabled={disabled}
              onClick={onSubmitQuestion}
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-ink-primary px-4 py-2.5 text-xs font-semibold text-canvas transition-colors hover:bg-white disabled:opacity-50"
            >
              <span>
                {submitting ? 'Preparing Quote...' : `Review & Ask (${formatUsdc(QUESTION_PRICE_USDC)})`}
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Starter prompt chips */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
          <Sparkles className="h-3 w-3 text-accent" />
          Try a sample:
        </span>
        {SAMPLE_PROMPTS.map((item) => (
          <button
            key={item.label}
            type="button"
            disabled={disabled}
            onClick={() => onChangeQuestion(item.question)}
            className="rounded-lg border border-border-subtle bg-canvas-elevated px-2.5 py-1 text-xs text-ink-secondary transition-colors hover:border-border hover:text-ink-primary disabled:opacity-50"
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
};
