import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Lock, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { ModeBadge } from '../components/common/ModeBadge';
import { WaveformBars } from '../components/voice/WaveformBars';
import { demoToneEngine } from '../utils/audioCue';
import { formatDuration, formatUsdc, QUESTION_PRICE_USDC } from '../utils/format';

const PREVIEW_TRACKS = [
  {
    id: 'x402-settlement',
    code: 'CH-01',
    label: 'x402 Stateless Settlement',
    question:
      'How does HTTP 402 work with Solana x402 V2 to meter individual AI API requests without user accounts?',
    voiceName: 'Aria',
    voiceMeta: 'Neutral North American · 195 Hz',
    cadenceHz: 195,
    durationSeconds: 24,
    thesis:
      'An unpaid request returns HTTP 402 Payment Required with a signed quote nonce and 0.20 USDC obligation. Your Solana wallet signs a bounded transfer authorization, and the client retries with an X-PAYMENT header—unlocking Gemini synthesis and ElevenLabs audio in one stateless round-trip.',
    peaks: [
      0.28, 0.48, 0.66, 0.82, 0.54, 0.91, 0.73, 0.46, 0.64, 0.94, 0.85, 0.58, 0.39, 0.69, 0.9,
      0.76, 0.52, 0.63, 0.84, 0.96, 0.78, 0.49, 0.71, 0.83, 0.57, 0.42, 0.74, 0.88, 0.64, 0.45,
      0.56, 0.32, 0.61, 0.79, 0.53, 0.38,
    ],
  },
  {
    id: 'sub-dollar-rails',
    code: 'CH-02',
    label: 'Sub-Dollar Unit Economics',
    question:
      'Why do fixed interchange fees make $0.20 per-query metering impossible on card networks without credit packs?',
    voiceName: 'Marcus',
    voiceMeta: 'Transatlantic · 142 Hz',
    cadenceHz: 142,
    durationSeconds: 20,
    thesis:
      'Card rails charge roughly $0.30 plus 2.9% per transaction, exceeding the entire value of a $0.20 prompt. Settling SPL USDC on Solana costs fractions of a cent, allowing direct per-question pricing without forced monthly retainers or prepaid lock-in.',
    peaks: [
      0.34, 0.6, 0.76, 0.68, 0.84, 0.92, 0.69, 0.45, 0.61, 0.79, 0.87, 0.63, 0.48, 0.75, 0.95,
      0.81, 0.57, 0.41, 0.7, 0.88, 0.72, 0.54, 0.66, 0.9, 0.76, 0.5, 0.63, 0.8, 0.55, 0.38, 0.49,
      0.31, 0.58, 0.72, 0.47, 0.29,
    ],
  },
  {
    id: 'streaming-voice',
    code: 'CH-03',
    label: 'Low-Latency Voice Pipeline',
    question:
      'What is the ideal end-to-end latency budget for combining Gemini inference with streaming ElevenLabs TTS?',
    voiceName: 'Claire',
    voiceMeta: 'British RP · 215 Hz',
    cadenceHz: 215,
    durationSeconds: 22,
    thesis:
      'Streaming sentence clauses from Gemini into ElevenLabs TTS as soon as the first punctuation boundary arrives overlaps reasoning with synthesis—bringing time-to-first-audio near one second while preserving composed spoken prosody.',
    peaks: [
      0.26, 0.52, 0.71, 0.86, 0.62, 0.78, 0.93, 0.67, 0.44, 0.59, 0.82, 0.9, 0.71, 0.49, 0.65,
      0.88, 0.74, 0.53, 0.68, 0.91, 0.79, 0.56, 0.43, 0.72, 0.85, 0.64, 0.48, 0.77, 0.83, 0.59,
      0.41, 0.52, 0.69, 0.54, 0.37, 0.27,
    ],
  },
];

const COMPARISON_VOLUMES = [10, 25, 45, 80];

export const Landing: React.FC = () => {
  const [trackIndex, setTrackIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0.28);
  const [speed, setSpeed] = useState<1 | 1.25>(1);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [monthlyQueries, setMonthlyQueries] = useState(25);

  const activeTrack = PREVIEW_TRACKS[trackIndex];

  useEffect(() => {
    return () => {
      demoToneEngine.stop();
    };
  }, []);

  useEffect(() => {
    if (!playing) {
      demoToneEngine.stop();
      return;
    }

    if (soundEnabled) {
      demoToneEngine.startCadence(activeTrack.cadenceHz, 0.65, activeTrack.peaks, () =>
        Math.floor(progress * activeTrack.peaks.length)
      );
    } else {
      demoToneEngine.stop();
    }

    const tickMs = 120;
    const interval = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + ((tickMs / 1000) * speed) / activeTrack.durationSeconds;
        if (next >= 1) {
          setPlaying(false);
          demoToneEngine.stop();
          return 0;
        }
        return next;
      });
    }, tickMs);

    return () => {
      window.clearInterval(interval);
      demoToneEngine.stop();
    };
  }, [playing, speed, soundEnabled, activeTrack]);

  const handleSelectTrack = (idx: number) => {
    demoToneEngine.stop();
    setTrackIndex(idx);
    setPlaying(false);
    setProgress(0.24);
  };

  const meteredTotal = monthlyQueries * QUESTION_PRICE_USDC;
  const subscriptionSavings = Math.max(0, 20 - meteredTotal);

  return (
    <div className="relative">
      {/* Subtle acoustic grid & warm lime radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[680px] studio-grid-bg studio-glow"
      />

      {/* 1. HERO + INTERACTIVE STUDIO DECK */}
      <section className="relative border-b border-border-subtle">
        <div className="mx-auto max-w-6xl px-4 pb-20 pt-12 sm:px-6 sm:pb-28 sm:pt-20">
          {/* Top Editorial Telemetry Line */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border-subtle pb-5">
            <div className="flex flex-wrap items-center gap-3">
              <ModeBadge showDetail />
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted">
                SOLANA x402 V2 · ELEVENLABS · GEMINI
              </span>
            </div>
            <span className="font-mono text-xs text-accent">
              UNIT RATE // {formatUsdc(QUESTION_PRICE_USDC)}
            </span>
          </div>

          {/* Typographic Asymmetric Hero */}
          <div className="mt-10 grid gap-10 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-8">
              <h1 className="font-display text-4xl font-semibold leading-[1.02] tracking-[-0.035em] text-ink-primary sm:text-6xl lg:text-[68px]">
                Intelligence without subscriptions.
              </h1>
            </div>

            <div className="space-y-6 lg:col-span-4">
              <p className="font-display text-lg font-medium text-ink-primary sm:text-xl">
                Ask anything. Pay only for what you use.
              </p>
              <p className="text-sm leading-relaxed text-ink-secondary">
                A metered AI voice assistant engineered for high-signal questions. Authorize{' '}
                <span className="font-mono text-ink-primary">0.20 USDC</span> over Solana x402 and
                receive an executive written and spoken briefing—zero monthly retainers, zero
                accounts.
              </p>
            </div>
          </div>

          {/* Primary & Secondary Actions */}
          <div className="mt-9 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
            <Link
              to="/app"
              className="group inline-flex items-center justify-center gap-3 bg-accent px-6 py-3.5 font-display text-xs font-semibold uppercase tracking-[0.1em] text-canvas transition-all hover:bg-accent-hover active:translate-y-px"
            >
              <span>Ask your first question</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>

            <a
              href="#how-it-works"
              className="inline-flex items-center justify-center gap-2 border border-border bg-canvas-elevated px-6 py-3.5 font-mono text-xs uppercase tracking-[0.1em] text-ink-primary transition-colors hover:border-border-strong hover:bg-canvas-panel"
            >
              How it works
            </a>

            <div className="hidden md:flex items-center gap-3 pl-4 font-mono text-[11px] text-ink-muted">
              <span className="h-1.5 w-1.5 bg-accent" />
              <span>0.20 USDC per resolved question · Free unlimited audio replays</span>
            </div>
          </div>

          {/* Centerpiece Interactive Audio & x402 Console */}
          <div className="mt-14 border border-border-strong bg-canvas-elevated shadow-2xl">
            {/* Console Top Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-canvas px-4 py-3 sm:px-6">
              <div className="flex items-center gap-3 font-mono text-[11px]">
                <span className="inline-block h-2 w-2 bg-accent" />
                <span className="uppercase tracking-[0.14em] text-ink-primary">
                  INTERACTIVE BRIEFING DECK
                </span>
                <span className="hidden sm:inline text-ink-muted">// SIMULATED DEMO</span>
              </div>

              {/* Channel Selector Tabs */}
              <div className="flex flex-wrap items-center gap-1">
                {PREVIEW_TRACKS.map((track, idx) => (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => handleSelectTrack(idx)}
                    className={`px-3 py-1 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                      trackIndex === idx
                        ? 'border border-accent bg-accent-muted text-accent'
                        : 'border border-transparent text-ink-muted hover:text-ink-primary'
                    }`}
                  >
                    <span className="mr-1.5 opacity-60">{track.code}</span>
                    <span className="hidden sm:inline">{track.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Split Console Body */}
            <div className="grid divide-y divide-border lg:grid-cols-12 lg:divide-x lg:divide-y-0">
              {/* Left Column: Question & x402 Settlement Ticket */}
              <div className="p-5 sm:p-7 lg:col-span-5 flex flex-col justify-between space-y-6">
                <div>
                  <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                    <span>DISPATCHED QUESTION</span>
                    <span className="text-accent">{formatUsdc(QUESTION_PRICE_USDC)}</span>
                  </div>
                  <p className="mt-3 font-display text-base font-medium leading-snug text-ink-primary sm:text-lg">
                    “{activeTrack.question}”
                  </p>
                </div>

                {/* x402 Protocol Ledger Spec */}
                <div className="border-t border-border-subtle pt-4 font-mono text-xs space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-ink-muted">CHALLENGE</span>
                    <span className="text-ink-secondary">HTTP 402 · x402-v2</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-ink-muted">NETWORK RAIL</span>
                    <span className="text-ink-primary">Solana Devnet (USDC)</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-ink-muted">SETTLEMENT</span>
                    <span className="text-accent">DEMO_AUTHORIZED</span>
                  </div>
                </div>
              </div>

              {/* Right Column: Live Waveform & Synthesized Briefing */}
              <div className="p-5 sm:p-7 lg:col-span-7 flex flex-col justify-between space-y-6 bg-canvas/40">
                <div className="space-y-5">
                  {/* Voice Channel Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                        VOICE SYNTHESIS CHANNEL
                      </p>
                      <p className="mt-0.5 font-display text-sm font-semibold text-ink-primary">
                        {activeTrack.voiceName}{' '}
                        <span className="font-mono text-xs font-normal text-ink-secondary">
                          — {activeTrack.voiceMeta}
                        </span>
                      </p>
                    </div>

                    <span className="border border-border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-signal-amber">
                      Simulated Audio
                    </span>
                  </div>

                  {/* Interactive Waveform Transport */}
                  <div className="border border-border bg-canvas p-4">
                    <div className="space-y-3 sm:space-y-0 sm:flex sm:items-center sm:gap-4">
                      <div className="flex items-center gap-3.5 sm:flex-1 sm:min-w-0">
                        <button
                          type="button"
                          onClick={() => setPlaying((p) => !p)}
                          aria-label={playing ? 'Pause demo briefing' : 'Play demo briefing'}
                          className="flex h-10 w-10 shrink-0 items-center justify-center bg-accent text-canvas transition-colors hover:bg-accent-hover"
                        >
                          {playing ? (
                            <Pause className="h-4 w-4 fill-current" />
                          ) : (
                            <Play className="h-4 w-4 fill-current ml-0.5" />
                          )}
                        </button>

                        <div className="min-w-0 flex-1">
                          <WaveformBars
                            peaks={activeTrack.peaks}
                            progressRatio={progress}
                            active={playing}
                            interactive
                            onSeekRatio={(ratio) => setProgress(ratio)}
                            heightClass="h-11"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-border-subtle pt-2.5 sm:border-t-0 sm:pt-0 sm:justify-end">
                        <span className="font-mono text-xs text-ink-primary tabular-nums">
                          {formatDuration(progress * activeTrack.durationSeconds)}
                          <span className="text-ink-muted">
                            {' '}
                            / {formatDuration(activeTrack.durationSeconds)}
                          </span>
                        </span>

                        <button
                          type="button"
                          onClick={() => setSpeed((s) => (s === 1 ? 1.25 : 1))}
                          className="border border-border bg-canvas-elevated px-2 py-1 font-mono text-[11px] text-ink-primary hover:border-accent"
                        >
                          {speed}x
                        </button>

                        <button
                          type="button"
                          onClick={() => setSoundEnabled((s) => !s)}
                          aria-label={soundEnabled ? 'Mute demo tone' : 'Unmute demo tone'}
                          className="flex h-7 w-7 items-center justify-center border border-border bg-canvas-elevated text-ink-secondary hover:text-ink-primary"
                        >
                          {soundEnabled ? (
                            <Volume2 className="h-3.5 w-3.5" />
                          ) : (
                            <VolumeX className="h-3.5 w-3.5 text-signal-crimson" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Synthesized Thesis Copy */}
                  <p className="text-sm leading-relaxed text-ink-secondary">
                    {activeTrack.thesis}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4 font-mono text-xs">
                  <span className="text-ink-muted">READY FOR INTERACTIVE TESTING</span>
                  <Link
                    to="/app"
                    className="inline-flex items-center gap-1.5 text-accent hover:text-accent-hover"
                  >
                    <span>OPEN AUDIO STUDIO</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. EDITORIAL THREE-STEP PROTOCOL WALKTHROUGH */}
      <section id="how-it-works" className="border-b border-border-subtle">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
          <div className="grid gap-12 lg:grid-cols-12">
            <div className="lg:col-span-4 space-y-4">
              <p className="font-mono text-xs uppercase tracking-[0.16em] text-accent">
                01 // SETTLEMENT PROTOCOL
              </p>
              <h2 className="font-display text-3xl font-semibold tracking-[-0.025em] text-ink-primary sm:text-4xl">
                Stateless per-ask execution.
              </h2>
              <p className="text-sm leading-relaxed text-ink-secondary">
                Built around the HTTP 402 Payment Required standard. No accounts, no stored cards,
                and no idle monthly retainers.
              </p>
            </div>

            <div className="lg:col-span-8 divide-y divide-border border-y border-border">
              {[
                {
                  num: '01',
                  title: 'Compose or dictate your question',
                  spec: 'INPUT · HTTP 402 QUOTE',
                  detail:
                    'Submit a technical, strategic, or research question in text or voice. PayPerAsk returns a deterministic 0.20 USDC quote bound to a single-use nonce.',
                },
                {
                  num: '02',
                  title: 'Approve 0.20 USDC with your Solana wallet',
                  spec: 'AUTHORIZATION · x402 V2 HEADER',
                  detail:
                    'Sign a scoped SPL USDC authorization on Solana Devnet. If a request is cancelled or rejected, settlement aborts atomically with 0.00 USDC deducted.',
                },
                {
                  num: '03',
                  title: 'Read and listen with unlimited replays',
                  spec: 'DELIVERY · GEMINI + ELEVENLABS',
                  detail:
                    'Receive a concise executive thesis, structured analytical paragraphs, and a spoken voice briefing mastered for clarity and replayable anytime.',
                },
              ].map((step) => (
                <div
                  key={step.num}
                  className="grid gap-4 py-7 sm:grid-cols-12 sm:items-start sm:gap-6"
                >
                  <div className="sm:col-span-2">
                    <span className="font-mono text-2xl font-medium text-accent">{step.num}</span>
                  </div>
                  <div className="sm:col-span-10 space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="font-display text-lg font-semibold text-ink-primary">
                        {step.title}
                      </h3>
                      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                        {step.spec}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-ink-secondary">{step.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3. INTERACTIVE 0.20 USDC PRICING & BREAK-EVEN CALCULATOR */}
      <section id="pricing" className="border-b border-border-subtle bg-canvas-elevated/50">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-6 space-y-5">
              <p className="font-mono text-xs uppercase tracking-[0.16em] text-accent">
                02 // METERED ECONOMICS
              </p>
              <h2 className="font-display text-3xl font-semibold tracking-[-0.025em] text-ink-primary sm:text-4xl">
                Stop financing unused $20/month seats.
              </h2>
              <p className="text-sm leading-relaxed text-ink-secondary">
                Flat AI subscriptions rely on breakage—charging full monthly retainers during quiet
                weeks. With Solana&apos;s sub-cent network fees, PayPerAsk meters intelligence at the
                exact unit of value: a single resolved question.
              </p>

              <div className="border-t border-border pt-5 grid grid-cols-2 gap-6">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                    Break-Even Point
                  </p>
                  <p className="mt-1 font-mono text-2xl font-semibold text-ink-primary">
                    100 asks<span className="text-xs text-ink-muted"> / mo</span>
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                    Audio Replays
                  </p>
                  <p className="mt-1 font-mono text-2xl font-semibold text-accent">0.00 USDC</p>
                </div>
              </div>
            </div>

            {/* Interactive Ledger Rate Card */}
            <div className="lg:col-span-6 border border-border-strong bg-canvas p-6 sm:p-8">
              <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-border pb-6">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                    FLAT PER-QUESTION TARIFF
                  </p>
                  <div className="mt-2 flex items-baseline gap-2.5">
                    <span className="font-mono text-5xl font-semibold tracking-tight text-ink-primary">
                      0.20
                    </span>
                    <span className="font-mono text-xl font-medium text-accent">USDC</span>
                  </div>
                </div>
                <span className="border border-border px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-ink-secondary">
                  NO RETAINER
                </span>
              </div>

              {/* Interactive monthly volume selector */}
              <div className="mt-6 space-y-4">
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="text-ink-secondary">ESTIMATE MONTHLY VOLUME</span>
                  <span className="text-ink-primary">{monthlyQueries} questions / mo</span>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {COMPARISON_VOLUMES.map((vol) => (
                    <button
                      key={vol}
                      type="button"
                      onClick={() => setMonthlyQueries(vol)}
                      className={`py-2 font-mono text-xs transition-colors ${
                        monthlyQueries === vol
                          ? 'border border-accent bg-accent-muted text-accent font-semibold'
                          : 'border border-border-subtle bg-canvas-elevated text-ink-secondary hover:border-border'
                      }`}
                    >
                      {vol} asks
                    </button>
                  ))}
                </div>

                <div className="mt-4 divide-y divide-border-subtle border border-border-subtle bg-canvas-elevated p-4 font-mono text-xs">
                  <div className="flex items-center justify-between pb-2.5">
                    <span className="text-ink-secondary">PayPerAsk ({monthlyQueries} × 0.20)</span>
                    <span className="text-sm font-semibold text-accent">
                      {formatUsdc(meteredTotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <span className="text-ink-muted">Standard Voice Subscription</span>
                    <span className="text-ink-muted line-through">$20.00 / month</span>
                  </div>
                  <div className="flex items-center justify-between pt-2.5">
                    <span className="text-ink-secondary">Monthly Savings</span>
                    <span className="text-ink-primary">
                      ${subscriptionSavings.toFixed(2)} retained ({Math.round((subscriptionSavings / 20) * 100)}%)
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. ARCHITECTURE MATRIX */}
      <section id="architecture" className="border-b border-border-subtle">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
          <div className="max-w-2xl space-y-3">
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-accent">
              03 // SYSTEM ARCHITECTURE
            </p>
            <h2 className="font-display text-3xl font-semibold tracking-[-0.025em] text-ink-primary sm:text-4xl">
              Three specialized layers. Zero client secrets.
            </h2>
            <p className="text-sm leading-relaxed text-ink-secondary">
              Strict TypeScript service interfaces isolate UI components from provider
              implementations—allowing today&apos;s local simulation providers to be swapped for a
              live Node.js verifier without rewriting the interface.
            </p>
          </div>

          <div className="mt-12 grid divide-y divide-border border border-border bg-canvas-elevated md:grid-cols-3 md:divide-x md:divide-y-0">
            <div className="p-6 sm:p-8 space-y-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-accent">
                LAYER 01 · SETTLEMENT
              </p>
              <h3 className="font-display text-lg font-semibold text-ink-primary">
                Solana x402 V2
              </h3>
              <p className="text-sm leading-relaxed text-ink-secondary">
                Stateless HTTP 402 quote challenges paired with bounded SPL USDC wallet signatures
                on Solana Devnet.
              </p>
            </div>

            <div className="p-6 sm:p-8 space-y-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-accent">
                LAYER 02 · SYNTHESIS
              </p>
              <h3 className="font-display text-lg font-semibold text-ink-primary">
                Google Gemini Reasoning
              </h3>
              <p className="text-sm leading-relaxed text-ink-secondary">
                Structured analytical synthesis formatted simultaneously for rapid visual reading
                and natural spoken cadence behind a server-side proxy.
              </p>
            </div>

            <div className="p-6 sm:p-8 space-y-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-accent">
                LAYER 03 · VOICE MASTERING
              </p>
              <h3 className="font-display text-lg font-semibold text-ink-primary">
                ElevenLabs Audio
              </h3>
              <p className="text-sm leading-relaxed text-ink-secondary">
                Four distinct studio voice profiles with interactive waveform scrubbing, variable
                playback speed, and unlimited local replays.
              </p>
            </div>
          </div>

          <div className="mt-6 flex items-center gap-3 border border-border-subtle bg-canvas-elevated px-4 py-3 font-mono text-xs text-ink-muted">
            <Lock className="h-3.5 w-3.5 shrink-0 text-accent" />
            <span>
              SECURITY BOUNDARY // Private keys are never requested or stored; external API keys
              remain strictly server-side.
            </span>
          </div>
        </div>
      </section>

      {/* 5. CLOSING LAUNCH CTA */}
      <section className="bg-canvas">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-24">
          <div className="flex flex-col justify-between gap-8 border border-border-strong bg-canvas-elevated p-8 sm:p-12 md:flex-row md:items-center">
            <div className="space-y-2 max-w-xl">
              <p className="font-mono text-xs uppercase tracking-[0.16em] text-accent">
                READY IN DEMO MODE
              </p>
              <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-ink-primary sm:text-3xl">
                Step inside the PayPerAsk studio.
              </h2>
              <p className="text-sm text-ink-secondary">
                Test the complete 0.20 USDC quote, simulated Solana signature, written synthesis,
                and interactive waveform deck right in your browser.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <Link
                to="/app"
                className="group inline-flex items-center justify-center gap-2.5 bg-accent px-6 py-3.5 font-display text-xs font-semibold uppercase tracking-[0.1em] text-canvas transition-colors hover:bg-accent-hover"
              >
                <span>Open Studio</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link
                to="/history"
                className="inline-flex items-center justify-center gap-2 border border-border bg-canvas px-5 py-3.5 font-mono text-xs uppercase tracking-[0.1em] text-ink-primary transition-colors hover:border-border-strong"
              >
                Inspect Demo Ledger
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
