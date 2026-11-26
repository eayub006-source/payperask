import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  AudioLines,
  Check,
  Coins,
  Cpu,
  Lock,
  Pause,
  Play,
  Shield,
  Terminal,
  Wallet,
} from 'lucide-react';
import { ModeBadge } from '../components/common/ModeBadge';
import { WaveformBars } from '../components/voice/WaveformBars';
import { formatDuration, formatUsdc, QUESTION_PRICE_USDC } from '../utils/format';

const PREVIEW_SCENARIOS = [
  {
    id: 'x402',
    label: 'x402 Protocol Flow',
    question:
      'How does HTTP 402 work with Solana x402 V2 to meter individual AI API requests without user accounts?',
    voice: 'Aria · Studio Briefing',
    durationSeconds: 24,
    answer:
      'An unpaid request returns HTTP 402 Payment Required with a signed quote nonce and 0.20 USDC obligation. Your Solana wallet signs a bounded transfer authorization, and the client retries with an X-PAYMENT header—unlocking Gemini inference and ElevenLabs synthesis without accounts or stored cards.',
    peaks: [
      0.28, 0.45, 0.62, 0.78, 0.54, 0.88, 0.71, 0.49, 0.64, 0.92, 0.84, 0.58, 0.41, 0.67, 0.89,
      0.74, 0.52, 0.61, 0.83, 0.95, 0.76, 0.48, 0.69, 0.81, 0.57, 0.43, 0.72, 0.86, 0.63, 0.44,
      0.55, 0.34,
    ],
  },
  {
    id: 'unit-economics',
    label: 'Micropayment Economics',
    question:
      'Why are traditional payment processors unsuitable for $0.20 per-query AI voice assistants?',
    voice: 'Marcus · Technical Direct',
    durationSeconds: 19,
    answer:
      'Card networks impose roughly $0.30 plus 2.9% per swipe, making sub-dollar metering impossible without forced credit bundles. Solana settles SPL USDC in hundreds of milliseconds for fractions of a cent, preserving healthy unit margins on a single 0.20 USDC prompt.',
    peaks: [
      0.32, 0.58, 0.74, 0.66, 0.82, 0.91, 0.68, 0.47, 0.59, 0.77, 0.85, 0.62, 0.49, 0.73, 0.94,
      0.79, 0.56, 0.42, 0.68, 0.87, 0.71, 0.53, 0.64, 0.89, 0.75, 0.51, 0.62, 0.78, 0.54, 0.39,
      0.46, 0.29,
    ],
  },
];

export const Landing: React.FC = () => {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewProgress, setPreviewProgress] = useState(0.32);

  const activeScenario = PREVIEW_SCENARIOS[selectedIdx];

  useEffect(() => {
    if (!previewPlaying) return;
    const interval = window.setInterval(() => {
      setPreviewProgress((prev) => {
        if (prev >= 1) {
          setPreviewPlaying(false);
          return 0;
        }
        return Math.min(1, prev + 0.02);
      });
    }, 180);

    return () => window.clearInterval(interval);
  }, [previewPlaying]);

  const handleSelectScenario = (idx: number) => {
    setSelectedIdx(idx);
    setPreviewPlaying(false);
    setPreviewProgress(0.28);
  };

  return (
    <div className="divide-y divide-border-subtle">
      {/* Hero + Interactive Product Preview */}
      <section className="mx-auto max-w-6xl px-4 pb-20 pt-14 sm:px-6 sm:pb-28 sm:pt-20">
        <div className="max-w-3xl space-y-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <ModeBadge showDetail />
            <span className="rounded-full border border-border bg-canvas-elevated px-3 py-0.5 font-mono text-[11px] text-ink-secondary">
              0.20 USDC · ElevenLabs · Solana x402
            </span>
          </div>

          <h1 className="text-4xl font-semibold tracking-tight text-ink-primary sm:text-5xl lg:text-[56px] lg:leading-[1.08]">
            Intelligence without subscriptions.
          </h1>

          <p className="max-w-2xl text-base leading-relaxed text-ink-secondary sm:text-lg">
            Ask a high-intent question, authorize <span className="font-mono text-ink-primary">0.20 USDC</span> via
            Solana x402, and receive a concise written and spoken briefing. No $20/month retainers,
            no prepaid credit lock-in, and no user accounts.
          </p>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-2">
            <Link
              to="/app"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-5 py-3 text-sm font-semibold text-canvas transition-colors hover:bg-accent-hover"
            >
              Ask your first question
              <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="#how-it-works"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-canvas-elevated px-5 py-3 text-sm font-medium text-ink-primary transition-colors hover:border-border-strong hover:bg-canvas-panel"
            >
              How it works
            </a>
          </div>
        </div>

        {/* Interactive Product Preview */}
        <div className="mt-14 rounded-2xl border border-border bg-canvas-elevated p-4 shadow-2xl sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-ink-secondary">Interactive Preview</span>
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                SIMULATED DEMO
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {PREVIEW_SCENARIOS.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectScenario(idx)}
                  className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                    selectedIdx === idx
                      ? 'bg-canvas-panel text-ink-primary border border-border'
                      : 'text-ink-muted hover:text-ink-secondary border border-transparent'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-12">
            {/* Left column: Question & x402 Quote */}
            <div className="space-y-4 lg:col-span-5">
              <div className="rounded-xl border border-border-subtle bg-canvas p-4">
                <div className="flex items-center justify-between text-[11px] text-ink-muted">
                  <span>USER PROMPT</span>
                  <span className="font-mono text-accent">{formatUsdc(QUESTION_PRICE_USDC)}</span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-ink-primary">
                  {activeScenario.question}
                </p>
              </div>

              <div className="rounded-xl border border-border-subtle bg-canvas p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-muted">Protocol Challenge</span>
                  <span className="font-mono text-[11px] text-ink-secondary">HTTP 402 · x402-v2</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-muted">Settlement Rail</span>
                  <span className="text-ink-primary">Solana Devnet (SPL USDC)</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-muted">Status</span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-accent">
                    <Check className="h-3.5 w-3.5" />
                    DEMO_AUTHORIZED
                  </span>
                </div>
              </div>
            </div>

            {/* Right column: Voice & Synthesized Answer */}
            <div className="flex flex-col justify-between rounded-xl border border-border-subtle bg-canvas p-4 sm:p-5 lg:col-span-7">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink-primary">
                    {activeScenario.voice}
                  </span>
                  <span className="font-mono text-[11px] text-ink-muted">
                    gemini-2.5-pro + ElevenLabs (Simulated)
                  </span>
                </div>

                <div className="space-y-2.5 sm:space-y-0 sm:flex sm:items-center sm:gap-3 rounded-xl border border-border-subtle bg-canvas-elevated px-3.5 py-3">
                  <div className="flex items-center gap-3 sm:flex-1 sm:min-w-0">
                    <button
                      type="button"
                      onClick={() => setPreviewPlaying((p) => !p)}
                      aria-label={previewPlaying ? 'Pause preview waveform' : 'Play preview waveform'}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-canvas transition-colors hover:bg-accent-hover"
                    >
                      {previewPlaying ? (
                        <Pause className="h-3.5 w-3.5 fill-current" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <WaveformBars
                        peaks={activeScenario.peaks}
                        progressRatio={previewProgress}
                        active={previewPlaying}
                        interactive
                        onSeekRatio={(ratio) => setPreviewProgress(ratio)}
                        heightClass="h-9"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end border-t border-border-subtle pt-2 sm:border-t-0 sm:pt-0">
                    <span className="font-mono text-xs text-ink-secondary tabular-nums">
                      {formatDuration(previewProgress * activeScenario.durationSeconds)} /{' '}
                      {formatDuration(activeScenario.durationSeconds)}
                    </span>
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-ink-secondary">
                  {activeScenario.answer}
                </p>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3.5 text-xs">
                <span className="text-ink-muted">
                  Test the full interactive workflow in the workspace
                </span>
                <Link
                  to="/app"
                  className="inline-flex items-center gap-1 font-medium text-accent hover:text-accent-hover"
                >
                  Launch Workspace
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Three-step explanation of the payment process */}
      <section id="how-it-works" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-wider text-accent">How It Works</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
            Per-query metering in three deterministic steps.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
            Built around the HTTP 402 Payment Required standard so every prompt is priced,
            authorized, and delivered without accounts or recurring billing state.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {[
            {
              step: '01',
              icon: Terminal,
              title: 'Ask & Receive 402 Quote',
              description:
                'Type or dictate your question. The interface displays a transparent 0.20 USDC quote with a single-use x402 V2 request nonce.',
            },
            {
              step: '02',
              icon: Wallet,
              title: 'Authorize with Solana Wallet',
              description:
                'Connect a Solana wallet on Devnet and approve the exact 0.20 USDC payment payload. No recurring mandate or stored card.',
            },
            {
              step: '03',
              icon: AudioLines,
              title: 'Receive Answer & Voice Audio',
              description:
                'Once authorized, Gemini synthesizes a structured answer and ElevenLabs generates natural spoken audio you can replay anytime.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="flex flex-col justify-between rounded-2xl border border-border bg-canvas-elevated p-6"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-canvas text-accent">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="font-mono text-xs text-ink-muted">{item.step}</span>
                  </div>
                  <h3 className="mt-5 text-base font-semibold text-ink-primary">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Pricing explanation: 0.20 USDC per question */}
      <section id="pricing" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-6">
            <p className="font-mono text-xs uppercase tracking-wider text-accent">Unit Pricing</p>
            <h2 className="text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
              Pay strictly for resolved questions.
            </h2>
            <p className="text-sm leading-relaxed text-ink-secondary">
              Most knowledge workers subscribe to multiple $20/month AI tools yet ask only a handful
              of deep voice-assisted questions each week. PayPerAsk replaces flat monthly fees with
              transparent per-ask metering.
            </p>

            <ul className="space-y-2.5 pt-2 text-sm text-ink-secondary">
              {[
                'Zero monthly minimums, seat licenses, or expiring credit packs',
                'Unlimited local audio replays once a response is generated',
                'Failed or cancelled prompts never settle funds',
              ].map((benefit) => (
                <li key={benefit} className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 shrink-0 text-accent" />
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-border bg-canvas-elevated p-6 sm:p-8">
              <div className="flex items-baseline justify-between border-b border-border-subtle pb-6">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                    Flat Per-Question Rate
                  </p>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="font-mono text-4xl font-semibold text-ink-primary">0.20</span>
                    <span className="font-mono text-lg font-medium text-accent">USDC</span>
                    <span className="text-xs text-ink-muted">/ question</span>
                  </div>
                </div>
                <Coins className="h-6 w-6 text-accent" />
              </div>

              <div className="mt-6 space-y-3 text-xs">
                <div className="flex items-center justify-between py-1">
                  <span className="text-ink-secondary">15 questions / month</span>
                  <span className="font-mono text-ink-primary">3.00 USDC total</span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-ink-secondary">40 questions / month</span>
                  <span className="font-mono text-ink-primary">8.00 USDC total</span>
                </div>
                <div className="flex items-center justify-between border-t border-border-subtle pt-3">
                  <span className="text-ink-muted">Typical AI voice subscription</span>
                  <span className="font-mono text-ink-muted line-through">$20.00 / month</span>
                </div>
              </div>

              <div className="mt-6">
                <Link
                  to="/app"
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-ink-primary px-4 py-2.5 text-xs font-semibold text-canvas transition-colors hover:bg-white"
                >
                  Try Interactive Demo Flow
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Technology section highlighting ElevenLabs, Solana x402, and Gemini */}
      <section id="architecture" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-wider text-accent">
            Architecture Foundation
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
            Engineered for ElevenLabs TTS, Solana x402, and Google Gemini.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
            Every UI component communicates through typed service interfaces—allowing mock providers
            used in today&apos;s DEMO build to be swapped with a live Node.js backend without refactoring
            components.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          <div className="rounded-2xl border border-border bg-canvas-elevated p-6 space-y-3">
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-canvas text-accent">
                <AudioLines className="h-4 w-4" />
              </span>
              <span className="font-mono text-[11px] text-ink-muted">Voice Layer</span>
            </div>
            <h3 className="text-base font-semibold text-ink-primary">ElevenLabs Text-to-Speech</h3>
            <p className="text-sm leading-relaxed text-ink-secondary">
              Designed for low-latency neural voice delivery with selectable studio profiles,
              playback speed controls, and interactive waveform scrubbing.
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-canvas-elevated p-6 space-y-3">
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-canvas text-accent">
                <Shield className="h-4 w-4" />
              </span>
              <span className="font-mono text-[11px] text-ink-muted">Settlement Layer</span>
            </div>
            <h3 className="text-base font-semibold text-ink-primary">Solana x402 V2 Protocol</h3>
            <p className="text-sm leading-relaxed text-ink-secondary">
              Models HTTP 402 Payment Required challenges, wallet-adapter signatures, and SPL USDC
              Devnet settlement headers without custodial balances.
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-canvas-elevated p-6 space-y-3">
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-canvas text-accent">
                <Cpu className="h-4 w-4" />
              </span>
              <span className="font-mono text-[11px] text-ink-muted">Reasoning Layer</span>
            </div>
            <h3 className="text-base font-semibold text-ink-primary">Google Gemini + Node Proxy</h3>
            <p className="text-sm leading-relaxed text-ink-secondary">
              Prepared for server-side Gemini inference behind a Node.js verifier so API keys remain
              strictly out of frontend bundles.
            </p>
          </div>
        </div>

        <div className="mt-8 flex items-center gap-2.5 rounded-xl border border-border-subtle bg-canvas-elevated px-4 py-3 text-xs text-ink-muted">
          <Lock className="h-4 w-4 shrink-0 text-accent" />
          <span>
            Security boundary: This frontend never stores private keys or embeds API secrets. All
            current interactions run in transparent local DEMO mode.
          </span>
        </div>
      </section>
    </div>
  );
};
