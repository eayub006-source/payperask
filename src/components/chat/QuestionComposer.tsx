import React, { useState } from 'react';
import { ArrowRight, Loader2, Play, Square } from 'lucide-react';
import { CURATED_PROMPTS, PROMPT_CATEGORIES, PromptCategory } from '../../data/mockData';
import { useApp } from '../../hooks/useAppContext';
import { useVoiceAudition } from '../../hooks/useVoiceAudition';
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
  const { settings } = useApp();
  const [activeCategory, setActiveCategory] = useState<PromptCategory>('Protocol & Payments');
  const {
    loadingVoiceId,
    playingVoiceId,
    auditionError,
    toggleAudition,
    stopAudition,
  } = useVoiceAudition({
    volume: settings.playback.volume,
    playbackSpeed: settings.playback.playbackSpeed,
  });

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!disabled) {
        stopAudition();
        onSubmitQuestion();
      }
    }
  };

  const categoryPrompts = CURATED_PROMPTS.filter((p) => p.category === activeCategory);

  return (
    <div className="space-y-8">
      {/* Main Studio Console Input */}
      <div className="border border-border bg-canvas-elevated transition-colors focus-within:border-border-strong">
        {/* Top Metering Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-4 py-3 sm:px-6">
          <label
            htmlFor="question-input"
            className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-secondary"
          >
            01 // QUESTION DISPATCH
          </label>
          <div className="flex items-center gap-3 font-mono text-[11px]">
            <span className="text-ink-muted">METERED RATE</span>
            <span className="border border-accent/40 bg-accent-muted px-2 py-0.5 font-semibold text-accent">
              {formatUsdc(QUESTION_PRICE_USDC)}
            </span>
          </div>
        </div>

        {/* Prompt Textarea */}
        <div className="p-4 sm:p-6">
          <textarea
            id="question-input"
            rows={4}
            disabled={disabled}
            value={question}
            onChange={(e) => onChangeQuestion(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Enter a technical, economic, or research question..."
            className="w-full resize-none bg-transparent font-sans text-base leading-relaxed text-ink-primary placeholder:text-ink-muted focus:outline-none disabled:opacity-60 sm:text-lg"
          />

          {validationError && (
            <p
              role="alert"
              className="mt-3 border-l-2 border-signal-crimson pl-3 font-mono text-xs text-signal-crimson"
            >
              {validationError}
            </p>
          )}
        </div>

        {/* Voice Profile Channel Selector */}
        <div className="border-t border-border-subtle bg-canvas/55 px-4 py-4 sm:px-6">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
              02 // VOICE CHANNEL (ELEVENLABS NEURAL PROFILES)
            </span>
            <span className="hidden sm:inline font-mono text-[10px] text-ink-muted">
              Click play to audition real ElevenLabs speech (cached)
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {voices.map((voice) => {
              const isSelected = voice.id === selectedVoiceId;
              const isLoadingSample = loadingVoiceId === voice.id;
              const isPlayingSample = playingVoiceId === voice.id;
              return (
                <div
                  key={voice.id}
                  className={`flex items-center justify-between border px-3 py-2 transition-colors ${
                    isSelected
                      ? 'border-accent bg-accent-muted'
                      : 'border-border-subtle bg-canvas hover:border-border'
                  }`}
                >
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onChangeVoice(voice.id)}
                    className="min-w-0 flex-1 text-left focus:outline-none disabled:opacity-60"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-1.5 w-1.5 shrink-0 ${
                          isSelected ? 'bg-accent' : 'bg-border-strong'
                        }`}
                      />
                      <span className="font-display text-xs font-semibold text-ink-primary">
                        {voice.name}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[10px] text-ink-muted">
                      {voice.tone}
                    </p>
                  </button>

                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      void toggleAudition(voice.id);
                    }}
                    title={
                      isPlayingSample
                        ? `Stop ${voice.name} ElevenLabs audition`
                        : `Audition ${voice.name} (real ElevenLabs speech sample)`
                    }
                    aria-label={
                      isPlayingSample
                        ? `Stop ${voice.name} voice audition`
                        : `Audition ${voice.name} real ElevenLabs voice`
                    }
                    className={`ml-2 flex h-7 w-7 shrink-0 items-center justify-center border transition-colors disabled:opacity-50 ${
                      isPlayingSample || isLoadingSample
                        ? 'border-accent bg-accent text-canvas'
                        : 'border-border-subtle bg-canvas-elevated text-ink-secondary hover:border-accent hover:text-accent'
                    }`}
                  >
                    {isLoadingSample ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : isPlayingSample ? (
                      <Square className="h-2.5 w-2.5 fill-current" />
                    ) : (
                      <Play className="h-3 w-3 fill-current" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          {auditionError && (
            <p
              role="alert"
              className="mt-2.5 border-l-2 border-signal-amber pl-3 font-mono text-[11px] text-signal-amber"
            >
              VOICE AUDITION NOTICE // {auditionError}
            </p>
          )}
        </div>

        {/* Action Transport Bar */}
        <div className="flex flex-col justify-between gap-3 border-t border-border bg-canvas px-4 py-3.5 sm:flex-row sm:items-center sm:px-6">
          <MicRecorderSimulator
            disabled={disabled}
            onTranscriptCaptured={(transcript) => onChangeQuestion(transcript)}
          />

          <div className="flex items-center justify-between gap-4 sm:justify-end">
            <span className="hidden lg:inline font-mono text-[11px] text-ink-muted">
              <kbd className="border border-border px-1.5 py-0.5 text-ink-secondary">⌘</kbd> +{' '}
              <kbd className="border border-border px-1.5 py-0.5 text-ink-secondary">Enter</kbd>
            </span>

            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                stopAudition();
                onSubmitQuestion();
              }}
              className="group inline-flex w-full sm:w-auto items-center justify-center gap-2.5 bg-accent px-5 py-2.5 font-display text-xs font-semibold uppercase tracking-wider text-canvas transition-all hover:bg-accent-hover active:translate-y-px disabled:opacity-50"
            >
              <span>
                {submitting
                  ? 'Preparing 402 Quote...'
                  : `Review & Ask · ${formatUsdc(QUESTION_PRICE_USDC)}`}
              </span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Categorized Prompt Library */}
      <section aria-label="Curated Prompt Library" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-2.5">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
            PROMPT LIBRARY // SELECT TEMPLATE
          </span>

          <div className="flex flex-wrap items-center gap-1">
            {PROMPT_CATEGORIES.map((category) => {
              const active = category === activeCategory;
              return (
                <button
                  key={category}
                  type="button"
                  disabled={disabled}
                  onClick={() => setActiveCategory(category)}
                  className={`px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors ${
                    active
                      ? 'border border-accent/50 bg-accent-muted text-accent'
                      : 'border border-transparent text-ink-muted hover:text-ink-primary'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          {categoryPrompts.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={disabled}
              onClick={() => onChangeQuestion(item.question)}
              className="group flex flex-col justify-between border border-border-subtle bg-canvas-elevated p-3.5 text-left transition-colors hover:border-border-strong disabled:opacity-50"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-xs font-semibold text-ink-primary group-hover:text-accent transition-colors">
                  {item.label}
                </span>
                <span className="font-mono text-[10px] text-ink-muted">LOAD →</span>
              </div>
              <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                {item.question}
              </p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
