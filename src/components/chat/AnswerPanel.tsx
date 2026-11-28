import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Plus, RefreshCw } from 'lucide-react';
import {
  AIAnswerResult,
  PaymentAuthorizationResult,
  SynthesizedVoiceResult,
} from '../../types';
import { truncateAddress } from '../../utils/format';
import { VoicePlayer } from '../voice/VoicePlayer';

interface AnswerPanelProps {
  answer: AIAnswerResult;
  voiceResult: SynthesizedVoiceResult;
  authorization?: PaymentAuthorizationResult | null;
  audioNotice?: string | null;
  autoPlay?: boolean;
  regeneratingVoice?: boolean;
  onRegenerateVoice?: () => void;
  onNewQuestion: () => void;
}

export const AnswerPanel: React.FC<AnswerPanelProps> = ({
  answer,
  voiceResult,
  authorization = null,
  audioNotice = null,
  autoPlay = false,
  regeneratingVoice = false,
  onRegenerateVoice,
  onNewQuestion,
}) => {
  const [copied, setCopied] = useState(false);
  const isLiveSettled = authorization?.status === 'LIVE_SETTLED';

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
    <article className="surface animate-reveal-up overflow-hidden rounded-3xl">
      {/* Header: provenance + actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          {answer.mode === 'LIVE' ? (
            <span className="chip chip-live">
              <span className="dot bg-accent" />
              Live Gemini
            </span>
          ) : (
            <span className="chip chip-demo">
              <span className="dot bg-signal-amber" />
              Demo answer
            </span>
          )}
          {voiceResult.mode === 'LIVE' && voiceResult.audioUrl ? (
            <span className="chip chip-live">
              <span className="dot bg-accent" />
              Live ElevenLabs
            </span>
          ) : (
            <span className="chip chip-demo">
              <span className="dot bg-signal-amber" />
              Demo audio
            </span>
          )}
          {isLiveSettled && authorization ? (
            <a
              href={`https://explorer.solana.com/tx/${authorization.transactionId}?cluster=devnet`}
              target="_blank"
              rel="noreferrer"
              title="Verified Solana Devnet settlement signature"
              className="chip chip-success inline-flex items-center gap-1 hover:underline"
            >
              <span className="dot bg-signal-mint" />
              <span>Settled · {truncateAddress(authorization.transactionId, 5, 4)}</span>
              <ExternalLink className="h-2.5 w-2.5" />
            </a>
          ) : (
            <span className="chip chip-demo">Demo payment (0.00 USDC)</span>
          )}
          <span className="hidden text-xs text-ink-muted sm:inline">
            {answer.modelLabel} · {answer.latencyMs} ms
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={handleCopy} className="btn-ghost">
            {copied ? <Check className="h-3.5 w-3.5 text-accent" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>

          {onRegenerateVoice && (
            <button
              type="button"
              disabled={regeneratingVoice}
              onClick={onRegenerateVoice}
              title="Re-synthesize audio using the currently selected voice channel without a new payment"
              className="btn-ghost"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${regeneratingVoice ? 'animate-spin text-accent' : ''}`} />
              <span>{regeneratingVoice ? 'Rendering…' : 'Re-voice'}</span>
            </button>
          )}

          <button type="button" onClick={onNewQuestion} className="btn-primary btn-sm">
            <Plus className="h-3.5 w-3.5" />
            New question
          </button>
        </div>
      </div>

      <div className="space-y-7 p-5 sm:p-7">
        {audioNotice && (
          <div
            role="status"
            className="rounded-xl border border-signal-amber/25 bg-signal-amber/[0.06] px-4 py-3 text-xs leading-relaxed text-signal-amber"
          >
            <span className="font-medium">Audio notice: </span>
            {audioNotice}
          </div>
        )}

        <VoicePlayer voiceResult={voiceResult} autoPlay={autoPlay} />

        {/* Summary lead */}
        <div>
          <p className="text-xs font-medium text-accent">Summary</p>
          <p className="mt-2 font-display text-lg font-normal leading-snug tracking-[-0.01em] text-ink-primary sm:text-xl">
            {answer.summary}
          </p>
        </div>

        {/* Body */}
        <div className="max-w-3xl space-y-4 text-[15px] leading-[1.75] text-ink-secondary">
          {answer.bodyParagraphs.map((paragraph, idx) => (
            <p key={idx}>{paragraph}</p>
          ))}
        </div>

        {/* Key takeaways */}
        {answer.keyTakeaways.length > 0 && (
          <div className="border-t border-white/[0.06] pt-6">
            <p className="label">Key takeaways</p>
            <ul className="mt-3 grid gap-3 sm:grid-cols-3">
              {answer.keyTakeaways.map((point, idx) => (
                <li
                  key={idx}
                  className="surface-inset rounded-2xl p-4 text-sm leading-relaxed text-ink-secondary"
                >
                  <span className="mb-2 flex h-6 w-6 items-center justify-center rounded-full bg-accent/10 font-mono text-[11px] text-accent">
                    {idx + 1}
                  </span>
                  {point}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Provenance footnote */}
        <p
          className={`border-t border-white/[0.06] pt-4 text-xs leading-relaxed ${
            answer.mode === 'LIVE' ? 'text-ink-secondary' : 'text-ink-muted'
          }`}
        >
          {answer.simulatedNotice}
        </p>
      </div>
    </article>
  );
};
