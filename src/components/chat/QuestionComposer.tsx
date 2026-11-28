import React, { useState } from 'react';
import { ArrowRight, ArrowUpRight, Loader2, Play, Square } from 'lucide-react';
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
    <div className="space-y-10">
      {/* Composer */}
      <div className="surface overflow-hidden rounded-3xl transition-shadow duration-300 focus-within:shadow-glow-lg">
        {/* Question input */}
        <div className="px-5 pb-4 pt-5 sm:px-7 sm:pt-6">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="question-input" className="text-sm font-medium text-ink-primary">
              Your question
            </label>
            <span className="chip chip-live font-mono">
              {formatUsdc(QUESTION_PRICE_USDC)}
            </span>
          </div>

          <textarea
            id="question-input"
            rows={4}
            disabled={disabled}
            value={question}
            onChange={(e) => onChangeQuestion(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask a technical, economic or research question…"
            className="mt-3 w-full resize-none bg-transparent text-lg font-light leading-relaxed text-ink-primary placeholder:text-ink-muted focus:outline-none disabled:opacity-60 sm:text-xl"
          />

          {validationError && (
            <p
              role="alert"
              className="mt-2 rounded-lg border border-signal-crimson/25 bg-signal-crimson/[0.06] px-3 py-2 text-xs text-signal-crimson"
            >
              {validationError}
            </p>
          )}
        </div>

        {/* Voice selector */}
        <div className="border-t border-white/[0.06] bg-black/20 px-5 py-4 sm:px-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-secondary">Voice</span>
            <span className="hidden text-[11px] text-ink-muted sm:inline">
              Press play to hear a real ElevenLabs sample (cached)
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
                  className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 transition-all duration-200 ${
                    isSelected
                      ? 'border-accent/40 bg-accent/[0.08] shadow-[0_0_0_1px_rgba(167,139,250,0.15),0_8px_24px_-12px_rgba(124,58,237,0.6)]'
                      : 'border-white/[0.06] bg-white/[0.02] hover:border-white/15'
                  }`}
                >
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onChangeVoice(voice.id)}
                    aria-pressed={isSelected}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left focus:outline-none disabled:opacity-60"
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                        isSelected
                          ? 'bg-gradient-to-br from-brand-300 to-brand-600 text-white'
                          : 'bg-white/[0.06] text-ink-secondary'
                      }`}
                    >
                      {voice.name.charAt(0)}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-ink-primary">{voice.name}</span>
                      <span className="block truncate text-[11px] text-ink-muted">{voice.tone}</span>
                    </span>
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
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-colors disabled:opacity-50 ${
                      isPlayingSample || isLoadingSample
                        ? 'border-accent/60 bg-accent text-canvas'
                        : 'border-white/[0.08] bg-white/[0.03] text-ink-secondary hover:border-accent/50 hover:text-accent'
                    }`}
                  >
                    {isLoadingSample ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : isPlayingSample ? (
                      <Square className="h-2.5 w-2.5 fill-current" />
                    ) : (
                      <Play className="ml-px h-3 w-3 fill-current" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          {auditionError && (
            <p
              role="alert"
              className="mt-3 rounded-lg border border-signal-amber/25 bg-signal-amber/[0.06] px-3 py-2 text-[11px] text-signal-amber"
            >
              Voice sample unavailable: {auditionError}
            </p>
          )}
        </div>

        {/* Action bar */}
        <div className="flex flex-col justify-between gap-3 border-t border-white/[0.06] px-5 py-4 sm:flex-row sm:items-center sm:px-7">
          <MicRecorderSimulator
            disabled={disabled}
            onTranscriptCaptured={(transcript) => onChangeQuestion(transcript)}
          />

          <div className="flex items-center justify-between gap-4 sm:justify-end">
            <span className="hidden items-center gap-1 text-[11px] text-ink-muted lg:inline-flex">
              <kbd className="kbd">⌘</kbd>
              <kbd className="kbd">Enter</kbd>
            </span>

            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                stopAudition();
                onSubmitQuestion();
              }}
              className="btn-primary group w-full sm:w-auto"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                {submitting
                  ? 'Preparing quote…'
                  : `Review & ask · ${formatUsdc(QUESTION_PRICE_USDC)}`}
              </span>
              {!submitting && (
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Prompt library */}
      <section aria-label="Prompt library" className="space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-medium text-ink-primary">Prompt library</h2>
            <p className="mt-0.5 text-xs text-ink-muted">Start from a curated question.</p>
          </div>

          <div className="segmented max-w-full overflow-x-auto">
            {PROMPT_CATEGORIES.map((category) => {
              const active = category === activeCategory;
              return (
                <button
                  key={category}
                  type="button"
                  disabled={disabled}
                  onClick={() => setActiveCategory(category)}
                  className={`segmented-item ${active ? 'segmented-item-active' : ''}`}
                >
                  {category}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {categoryPrompts.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={disabled}
              onClick={() => onChangeQuestion(item.question)}
              className="group surface flex flex-col justify-between rounded-2xl p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-white/15 disabled:opacity-50 disabled:hover:translate-y-0"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-ink-primary transition-colors group-hover:text-accent">
                  {item.label}
                </span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-muted transition-all group-hover:-translate-y-px group-hover:translate-x-px group-hover:text-accent" />
              </div>
              <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                {item.question}
              </p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
