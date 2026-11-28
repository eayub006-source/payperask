import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlignLeft,
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  BrainCircuit,
  Check,
  Coins,
  FileText,
  Globe,
  KeyRound,
  ListChecks,
  Lock,
  MessageSquareText,
  Pause,
  Play,
  ShieldCheck,
  Volume2,
  VolumeX,
  Wallet,
  Zap,
} from 'lucide-react';
import { BrandMark } from '../components/common/BrandLogo';
import { WaveformBars } from '../components/voice/WaveformBars';
import { demoToneEngine } from '../utils/audioCue';
import { formatDuration, formatUsdc, QUESTION_PRICE_USDC } from '../utils/format';

const PREVIEW_TRACKS = [
  {
    id: 'x402-settlement',
    label: 'x402 settlement',
    question:
      'How does HTTP 402 work with Solana x402 V2 to meter individual AI API requests without user accounts?',
    voiceName: 'Aria',
    voiceMeta: 'Neutral North American · 195 Hz',
    cadenceHz: 195,
    durationSeconds: 24,
    thesis:
      'An unpaid request returns HTTP 402 Payment Required with a Base64 PAYMENT-REQUIRED header specifying 0.20 USDC on Solana Devnet. Your wallet signs a bounded SPL TransferChecked transaction sent via PAYMENT-SIGNATURE, unlocking the Gemini answer and ElevenLabs audio in one stateless round-trip.',
    peaks: [
      0.28, 0.48, 0.66, 0.82, 0.54, 0.91, 0.73, 0.46, 0.64, 0.94, 0.85, 0.58, 0.39, 0.69, 0.9,
      0.76, 0.52, 0.63, 0.84, 0.96, 0.78, 0.49, 0.71, 0.83, 0.57, 0.42, 0.74, 0.88, 0.64, 0.45,
      0.56, 0.32, 0.61, 0.79, 0.53, 0.38,
    ],
  },
  {
    id: 'sub-dollar-rails',
    label: 'Unit economics',
    question:
      'Why do fixed interchange fees make $0.20 per-query metering impossible on card networks without credit packs?',
    voiceName: 'Marcus',
    voiceMeta: 'Transatlantic · 142 Hz',
    cadenceHz: 142,
    durationSeconds: 20,
    thesis:
      'Card rails charge roughly $0.30 plus 2.9% per transaction, more than the entire value of a $0.20 question. Settling SPL USDC on Solana costs a fraction of a cent, which makes direct per-question pricing possible without monthly retainers or prepaid credit packs.',
    peaks: [
      0.34, 0.6, 0.76, 0.68, 0.84, 0.92, 0.69, 0.45, 0.61, 0.79, 0.87, 0.63, 0.48, 0.75, 0.95,
      0.81, 0.57, 0.41, 0.7, 0.88, 0.72, 0.54, 0.66, 0.9, 0.76, 0.5, 0.63, 0.8, 0.55, 0.38, 0.49,
      0.31, 0.58, 0.72, 0.47, 0.29,
    ],
  },
  {
    id: 'streaming-voice',
    label: 'Voice latency',
    question:
      'What is the ideal end-to-end latency budget for combining Gemini inference with streaming ElevenLabs TTS?',
    voiceName: 'Claire',
    voiceMeta: 'British RP · 215 Hz',
    cadenceHz: 215,
    durationSeconds: 22,
    thesis:
      'Streaming sentence clauses from Gemini into ElevenLabs as soon as the first punctuation boundary arrives overlaps reasoning with synthesis. Time-to-first-audio drops to around one second while the spoken delivery stays natural.',
    peaks: [
      0.26, 0.52, 0.71, 0.86, 0.62, 0.78, 0.93, 0.67, 0.44, 0.59, 0.82, 0.9, 0.71, 0.49, 0.65,
      0.88, 0.74, 0.53, 0.68, 0.91, 0.79, 0.56, 0.43, 0.72, 0.85, 0.64, 0.48, 0.77, 0.83, 0.59,
      0.41, 0.52, 0.69, 0.54, 0.37, 0.27,
    ],
  },
];

const PRICING_TIERS = [
  { volume: 10, name: 'Occasional', blurb: 'A few sharp questions a week.', tilt: 'left' },
  { volume: 25, name: 'Regular', blurb: 'Daily research and briefings.', tilt: 'center' },
  { volume: 80, name: 'Power user', blurb: 'Heavy weeks, no penalty.', tilt: 'right' },
] as const;

const SUBSCRIPTION_PRICE = 20;

const STEPS = [
  {
    icon: MessageSquareText,
    title: 'Ask your question',
    spec: 'HTTP 402 · PAYMENT-REQUIRED',
    detail:
      'Type or dictate a technical, strategic or research question. The server returns a fixed 0.20 USDC Devnet quote header before any wallet prompt.',
  },
  {
    icon: Wallet,
    title: 'Authorize 0.20 USDC',
    spec: 'x402 v2 · PAYMENT-SIGNATURE',
    detail:
      'Run free in Demo mode (0.00 USDC) or inspect live Solana Devnet x402 quotes with Phantom. Unverified or cancelled requests are never charged.',
  },
  {
    icon: AudioLines,
    title: 'Read it, then listen',
    spec: 'Gemini + ElevenLabs',
    detail:
      'Receive a structured Gemini briefing with key takeaways and an ElevenLabs voice version you can replay or re-voice for free.',
  },
];

const LAYERS = [
  {
    icon: Coins,
    layer: 'Settlement',
    title: 'Solana x402 V2',
    body: 'Stateless HTTP 402 quotes paired with bounded SPL USDC wallet signatures on Solana Devnet.',
  },
  {
    icon: BrainCircuit,
    layer: 'Reasoning',
    title: 'Google Gemini',
    body: 'Structured answers written for fast reading and natural speech, served from a server-side proxy.',
  },
  {
    icon: AudioLines,
    layer: 'Voice',
    title: 'ElevenLabs',
    body: 'Four studio voices with waveform scrubbing, variable speed and unlimited local replays.',
  },
];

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, speed, soundEnabled, activeTrack]);

  const handleSelectTrack = (idx: number) => {
    demoToneEngine.stop();
    setTrackIndex(idx);
    setPlaying(false);
    setProgress(0.24);
  };

  return (
    <div className="relative -mt-[72px]">
      {/* ============ HERO ============ */}
      <section className="relative overflow-hidden pt-[72px]">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="starfield absolute inset-0 opacity-70 [mask-image:radial-gradient(80%_55%_at_50%_25%,#000_30%,transparent)]" />
          <div className="glow absolute left-1/2 top-[-380px] h-[900px] w-[1400px] -translate-x-1/2 opacity-80" />
          <div className="horizon-planet absolute left-1/2 top-[760px] h-[1500px] w-[1500px] -translate-x-1/2 sm:top-[700px] sm:h-[2000px] sm:w-[2000px] lg:top-[690px] lg:h-[2600px] lg:w-[2600px]" />
        </div>

        <div className="relative mx-auto max-w-6xl px-4 pb-24 pt-16 text-center sm:px-6 sm:pt-24">
          <span className="eyebrow animate-reveal-up">
            <span className="dot bg-accent shadow-[0_0_8px_rgba(185,164,255,0.9)]" />
            Pay-per-question AI on Solana x402
          </span>

          <h1 className="mx-auto mt-8 max-w-4xl animate-reveal-up font-display text-[44px] font-light leading-[1.02] tracking-[-0.045em] [animation-delay:60ms] sm:text-7xl lg:text-[88px]">
            <span className="text-gradient-violet">Intelligence</span>
            <br />
            <span className="text-gradient">without subscriptions.</span>
          </h1>

          <p className="mx-auto mt-6 max-w-xl animate-reveal-up text-pretty text-base leading-relaxed text-ink-secondary [animation-delay:120ms] sm:text-lg">
            Ask anything and get a structured Gemini briefing with spoken ElevenLabs audio. Priced at{' '}
            <span className="font-medium text-ink-primary">0.20&nbsp;USDC</span> per question via
            HTTP 402 (<code className="font-mono text-[0.92em] text-ink-primary">x402&nbsp;V2</code>) on
            Solana Devnet — with instant <span className="text-ink-primary">0.00&nbsp;USDC</span> demo
            access.
          </p>

          <div className="mt-10 flex animate-reveal-up flex-col items-stretch justify-center gap-3 [animation-delay:180ms] sm:flex-row sm:items-center">
            <Link to="/app" className="btn-primary btn-lg group">
              Ask your first question
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <a href="#how-it-works" className="btn-secondary btn-lg">
              See how it works
            </a>
          </div>

          <p className="mt-6 animate-reveal-up text-xs text-ink-muted [animation-delay:240ms]">
            Works in demo mode with no wallet funds · Replays are always free
          </p>

          {/* ---- Interactive briefing preview, resting on the horizon ---- */}
          <div className="relative mx-auto mt-20 max-w-5xl sm:mt-24">
            <div
              aria-hidden="true"
              className="glow absolute -inset-x-24 -top-32 h-80"
            />
            <div className="surface relative overflow-hidden rounded-[28px] text-left shadow-glow-lg !bg-canvas-elevated/80">
              {/* Window bar */}
              <div className="flex flex-col gap-3 border-b border-white/[0.06] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="flex items-center gap-2.5">
                  <BrandMark className="h-6 w-6 !rounded-lg [&_svg]:h-3 [&_svg]:w-3" />
                  <span className="text-sm font-medium text-ink-primary">Briefing preview</span>
                  <span className="chip chip-demo">Demo</span>
                </div>

                <div role="tablist" aria-label="Preview topics" className="segmented max-w-full self-start overflow-x-auto sm:self-auto">
                  {PREVIEW_TRACKS.map((track, idx) => (
                    <button
                      key={track.id}
                      type="button"
                      role="tab"
                      aria-selected={trackIndex === idx}
                      onClick={() => handleSelectTrack(idx)}
                      className={`segmented-item ${trackIndex === idx ? 'segmented-item-active' : ''}`}
                    >
                      {track.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid lg:grid-cols-12">
                {/* Question & receipt */}
                <div className="flex flex-col justify-between gap-6 border-b border-white/[0.06] p-5 sm:p-7 lg:col-span-5 lg:border-b-0 lg:border-r">
                  <div>
                    <p className="label">Question</p>
                    <p className="mt-3 font-display text-lg font-light leading-snug tracking-[-0.01em] text-ink-primary sm:text-xl">
                      “{activeTrack.question}”
                    </p>
                  </div>

                  <dl className="surface-inset divide-y divide-white/[0.05] rounded-2xl text-xs">
                    <div className="flex items-center justify-between px-4 py-2.5">
                      <dt className="text-ink-muted">Challenge</dt>
                      <dd className="font-mono text-ink-secondary">HTTP 402 · x402 v2</dd>
                    </div>
                    <div className="flex items-center justify-between px-4 py-2.5">
                      <dt className="text-ink-muted">Network</dt>
                      <dd className="text-ink-primary">Solana Devnet · USDC</dd>
                    </div>
                    <div className="flex items-center justify-between px-4 py-2.5">
                      <dt className="text-ink-muted">Price</dt>
                      <dd className="font-mono text-ink-primary">{formatUsdc(QUESTION_PRICE_USDC)}</dd>
                    </div>
                    <div className="flex items-center justify-between px-4 py-2.5">
                      <dt className="text-ink-muted">Status</dt>
                      <dd>
                        <span className="chip chip-demo">
                          <Check className="h-3 w-3" />
                          Simulated demo
                        </span>
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Voice answer */}
                <div className="flex flex-col justify-between gap-6 p-5 sm:p-7 lg:col-span-7">
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-brand-300 via-brand-500 to-brand-800 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]">
                          {activeTrack.voiceName.charAt(0)}
                        </span>
                        <div>
                          <p className="text-sm font-medium text-ink-primary">{activeTrack.voiceName}</p>
                          <p className="text-xs text-ink-muted">{activeTrack.voiceMeta}</p>
                        </div>
                      </div>
                      <span className="chip chip-demo">Simulated audio</span>
                    </div>

                    <div className="surface-inset rounded-2xl p-3 sm:p-4">
                      <div className="flex items-center gap-3 sm:gap-4">
                        <button
                          type="button"
                          onClick={() => setPlaying((p) => !p)}
                          aria-label={playing ? 'Pause demo briefing' : 'Play demo briefing'}
                          className="btn-primary h-11 w-11 shrink-0 !p-0"
                        >
                          {playing ? (
                            <Pause className="h-4 w-4 fill-current" />
                          ) : (
                            <Play className="ml-0.5 h-4 w-4 fill-current" />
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

                        <span className="hidden font-mono text-xs tabular-nums text-ink-primary sm:inline">
                          {formatDuration(progress * activeTrack.durationSeconds)}
                          <span className="text-ink-muted"> / {formatDuration(activeTrack.durationSeconds)}</span>
                        </span>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-white/[0.05] pt-3">
                        <span className="font-mono text-xs tabular-nums text-ink-primary sm:hidden">
                          {formatDuration(progress * activeTrack.durationSeconds)}
                          <span className="text-ink-muted"> / {formatDuration(activeTrack.durationSeconds)}</span>
                        </span>
                        <span className="hidden text-[11px] text-ink-muted sm:inline">
                          Click the waveform to scrub
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSpeed((s) => (s === 1 ? 1.25 : 1))}
                            aria-label={`Playback speed ${speed}x`}
                            className="inline-flex h-8 min-w-[3rem] items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 font-mono text-[11px] text-ink-primary transition-colors hover:border-accent/50"
                          >
                            {speed}x
                          </button>
                          <button
                            type="button"
                            onClick={() => setSoundEnabled((s) => !s)}
                            aria-label={soundEnabled ? 'Mute demo tone' : 'Unmute demo tone'}
                            className="icon-btn"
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

                    <p className="text-sm leading-relaxed text-ink-secondary">{activeTrack.thesis}</p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
                    <span className="text-xs text-ink-muted">Sample answer · no wallet needed</span>
                    <Link
                      to="/app"
                      className="inline-flex items-center gap-1 text-sm font-medium text-accent transition-colors hover:text-accent-hover"
                    >
                      Try it in the studio
                      <ArrowUpRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============ FEATURES ============ */}
      <section className="relative py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-balance font-display text-4xl font-light tracking-[-0.04em] text-ink-primary sm:text-5xl">
              A complete answer <span className="text-gradient-violet">for twenty cents.</span>
            </h2>
            <p className="mt-5 text-base leading-relaxed text-ink-secondary">
              Every question returns a written briefing and a spoken version. You pay once, then
              replay it as often as you like.
            </p>
          </div>

          <div className="mt-16 grid gap-4 md:grid-cols-3">
            {/* Card 1: metered spend */}
            <article className="surface group overflow-hidden rounded-3xl">
              <div className="relative h-52 overflow-hidden px-6 pt-6">
                <span className="chip chip-neutral relative z-10 !bg-black/40 backdrop-blur">
                  <Coins className="h-3 w-3 text-accent" />
                  This week · 1.40 USDC
                </span>
                <div className="absolute inset-x-6 bottom-0 flex h-32 items-end gap-2">
                  {[34, 52, 40, 72, 58, 96, 46].map((h, i) => (
                    <div
                      key={i}
                      style={{ height: `${h}%` }}
                      className={`flex-1 rounded-t-lg transition-all duration-500 ${
                        i === 5
                          ? 'bg-gradient-to-t from-brand-600 via-brand-400 to-brand-200 shadow-[0_0_30px_rgba(167,139,250,0.6)]'
                          : 'bg-gradient-to-t from-brand-900/40 to-brand-500/30 group-hover:to-brand-500/45'
                      }`}
                    />
                  ))}
                </div>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-brand-600/30 to-transparent" />
              </div>
              <div className="border-t border-white/[0.06] p-6">
                <h3 className="text-base font-medium text-ink-primary">Pay per question</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                  A fixed 0.20 USDC price, quoted before you sign. A failed request is never charged.
                </p>
              </div>
            </article>

            {/* Card 2: answer formats */}
            <article className="surface overflow-hidden rounded-3xl">
              <div className="relative flex h-52 flex-col justify-center gap-2.5 overflow-hidden px-6">
                {[
                  { icon: FileText, label: 'Summary', offset: 'ml-10' },
                  { icon: AlignLeft, label: 'Analysis', offset: 'ml-2' },
                  { icon: ListChecks, label: 'Key takeaways', offset: 'ml-14' },
                  { icon: AudioLines, label: 'Voice briefing', offset: 'ml-6', highlight: true },
                ].map(({ icon: Icon, label, offset, highlight }) => (
                  <span
                    key={label}
                    className={`${offset} inline-flex w-fit items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs ${
                      highlight
                        ? 'border-accent/40 bg-accent/10 text-ink-primary shadow-[0_0_24px_-4px_rgba(139,92,246,0.7)]'
                        : 'border-white/[0.08] bg-white/[0.03] text-ink-secondary'
                    }`}
                  >
                    <Icon className={`h-3.5 w-3.5 ${highlight ? 'text-accent' : 'text-ink-muted'}`} />
                    {label}
                  </span>
                ))}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-brand-600/25 to-transparent" />
              </div>
              <div className="border-t border-white/[0.06] p-6">
                <h3 className="text-base font-medium text-ink-primary">Read it or hear it</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                  Gemini writes a structured briefing. ElevenLabs reads it aloud in one of four voices.
                </p>
              </div>
            </article>

            {/* Card 3: wallets */}
            <article className="surface overflow-hidden rounded-3xl">
              <div className="relative flex h-52 items-center justify-center overflow-hidden">
                <div className="grid grid-cols-3 gap-3">
                  {[Globe, Wallet, Zap, KeyRound, ShieldCheck, Coins].map((Icon, i) =>
                    i === 1 ? (
                      <span key={i} className="icon-tile h-14 w-14">
                        <Icon className="h-5 w-5" />
                      </span>
                    ) : (
                      <span key={i} className="icon-tile-muted h-14 w-14">
                        <Icon className="h-5 w-5" />
                      </span>
                    )
                  )}
                </div>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-brand-600/25 to-transparent" />
              </div>
              <div className="border-t border-white/[0.06] p-6">
                <h3 className="text-base font-medium text-ink-primary">Use your own wallet</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                  Connect Phantom on Devnet, or try the full flow with a demo wallet. Keys never leave
                  your wallet.
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* ============ HOW IT WORKS ============ */}
      <section id="how-it-works" className="relative scroll-mt-20 py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <span className="eyebrow">How it works</span>
            <h2 className="mt-5 text-balance font-display text-4xl font-light tracking-[-0.04em] text-ink-primary sm:text-5xl">
              From question to answer in three steps.
            </h2>
            <p className="mt-5 text-base leading-relaxed text-ink-secondary">
              Built on the HTTP 402 Payment Required standard. No accounts, no stored cards and no
              idle monthly fees.
            </p>
          </div>

          <ol className="relative mt-16 grid gap-4 md:grid-cols-3">
            <div
              aria-hidden="true"
              className="absolute left-[calc(16.66%+28px)] right-[calc(16.66%+28px)] top-[52px] hidden h-px bg-gradient-to-r from-accent/0 via-accent/40 to-accent/0 md:block"
            />
            {STEPS.map(({ icon: Icon, title, spec, detail }, idx) => (
              <li key={title} className="surface relative rounded-3xl p-6 sm:p-7">
                <div className="flex items-center justify-between">
                  <span className={idx === 0 ? 'icon-tile h-12 w-12' : 'icon-tile-muted h-12 w-12'}>
                    <Icon className={`h-5 w-5 ${idx === 0 ? '' : 'text-accent'}`} />
                  </span>
                  <span className="font-mono text-xs text-ink-muted">0{idx + 1}</span>
                </div>
                <h3 className="mt-6 text-lg font-medium text-ink-primary">{title}</h3>
                <span className="chip chip-neutral mt-3 font-mono !text-[10px]">{spec}</span>
                <p className="mt-4 text-sm leading-relaxed text-ink-muted">{detail}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ============ PRICING ============ */}
      <section id="pricing" className="relative scroll-mt-20 overflow-hidden py-20 sm:py-28">
        <div
          aria-hidden="true"
          className="glow pointer-events-none absolute left-1/2 top-1/2 h-[640px] w-[1100px] -translate-x-1/2 -translate-y-1/2 opacity-60"
        />
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <span className="eyebrow">Pricing</span>
            <h2 className="mt-5 text-balance font-display text-4xl font-light tracking-[-0.04em] text-ink-primary sm:text-5xl">
              Only pay for the weeks <span className="text-gradient-violet">you use it.</span>
            </h2>
            <p className="mt-5 text-base leading-relaxed text-ink-secondary">
              One flat price per question. Pick your usual volume to compare it with a $20 monthly
              plan.
            </p>
          </div>

          <div className="mx-auto mt-16 grid max-w-5xl items-center gap-5 lg:grid-cols-3 lg:gap-0">
            {PRICING_TIERS.map((tier) => {
              const selected = monthlyQueries === tier.volume;
              const total = tier.volume * QUESTION_PRICE_USDC;
              const savings = Math.max(0, SUBSCRIPTION_PRICE - total);
              const savingsPct = Math.round((savings / SUBSCRIPTION_PRICE) * 100);
              const tiltClass = selected
                ? 'lg:z-10 lg:scale-[1.04]'
                : tier.tilt === 'left'
                ? 'lg:translate-x-3 lg:translate-y-6 lg:-rotate-3'
                : tier.tilt === 'right'
                ? 'lg:-translate-x-3 lg:translate-y-6 lg:rotate-3'
                : 'lg:translate-y-6';

              return (
                <button
                  key={tier.volume}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setMonthlyQueries(tier.volume)}
                  className={`${
                    selected ? 'surface-glow' : 'surface opacity-90 hover:opacity-100'
                  } ${tiltClass} rounded-[28px] p-7 text-left transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-lg font-medium text-ink-primary">{tier.name}</span>
                    {tier.tilt === 'center' && <span className="chip chip-live">Most common</span>}
                  </div>
                  <p className="mt-1 text-sm text-ink-muted">{tier.blurb}</p>

                  <div className="mt-6 flex items-baseline gap-2">
                    <span className="font-display text-5xl font-light tracking-[-0.04em] text-ink-primary">
                      {total.toFixed(2)}
                    </span>
                    <span className="text-sm text-ink-muted">USDC / month</span>
                  </div>

                  <div
                    className={`mt-5 rounded-full px-4 py-2 text-center text-xs font-medium ${
                      selected
                        ? 'bg-white/[0.08] text-ink-primary ring-1 ring-inset ring-white/15'
                        : 'bg-white/[0.03] text-ink-secondary'
                    }`}
                  >
                    {tier.volume} questions a month
                  </div>

                  <ul className="mt-6 space-y-3 text-sm text-ink-secondary">
                    {[
                      `${tier.volume} written + spoken briefings`,
                      'Unlimited audio replays',
                      'No account or card on file',
                    ].map((feature) => (
                      <li key={feature} className="flex items-center gap-2.5">
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                            selected ? 'bg-accent text-canvas' : 'bg-white/10 text-ink-secondary'
                          }`}
                        >
                          <Check className="h-2.5 w-2.5" strokeWidth={3} />
                        </span>
                        {feature}
                      </li>
                    ))}
                  </ul>

                  <div className="mt-6 flex items-center justify-between border-t border-white/[0.07] pt-4 text-xs">
                    <span className="text-ink-muted">
                      vs. <span className="line-through">$20 plan</span>
                    </span>
                    <span className={selected ? 'font-medium text-accent' : 'text-ink-secondary'}>
                      Keep ${savings.toFixed(2)} ({savingsPct}%)
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <dl className="mx-auto mt-20 grid max-w-4xl gap-px overflow-hidden rounded-2xl border border-white/[0.06] bg-white/[0.06] sm:grid-cols-3">
            {[
              { k: 'Break-even with a $20 plan', v: '100 questions / mo' },
              { k: 'Audio replays', v: '0.00 USDC' },
              { k: 'Failed or cancelled requests', v: 'Never charged' },
            ].map((item) => (
              <div key={item.k} className="bg-canvas px-6 py-5 text-center">
                <dt className="text-xs text-ink-muted">{item.k}</dt>
                <dd className="mt-1.5 font-display text-xl font-light text-ink-primary">{item.v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ============ SECURITY & ARCHITECTURE ============ */}
      <section id="architecture" className="relative scroll-mt-20 overflow-hidden py-20 sm:py-28">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="orbit-ring absolute left-1/2 top-32 h-[760px] w-[760px] -translate-x-1/2 sm:h-[1100px] sm:w-[1100px]" />
          <div className="glow absolute left-1/2 top-24 h-[560px] w-[900px] -translate-x-1/2 opacity-50" />
        </div>

        <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-balance font-display text-[52px] font-light leading-[0.95] tracking-[-0.055em] sm:text-7xl lg:text-[104px]">
            <span className="text-outline-faint">Built with</span>
            <span className="icon-tile ml-3 inline-flex h-12 w-12 -translate-y-2 rotate-6 animate-float align-middle sm:ml-5 sm:h-20 sm:w-20 sm:-translate-y-3 sm:!rounded-3xl">
              <Lock className="h-5 w-5 sm:h-8 sm:w-8" />
            </span>
            <br />
            <span className="text-gradient">security in mind.</span>
          </h2>

          <p className="mt-8 max-w-xl text-base leading-relaxed text-ink-secondary">
            Every payment is verified before any work starts. Private keys never leave your wallet,
            and the Gemini and ElevenLabs keys live only on the server.
            <span className="mt-2 block text-accent">No custodial balances. No stored cards.</span>
          </p>

          <div className="mt-16 grid gap-4 md:grid-cols-3">
            {LAYERS.map(({ icon: Icon, layer, title, body }) => (
              <article key={layer} className="surface rounded-3xl p-6 sm:p-7">
                <span className="icon-tile-muted h-11 w-11">
                  <Icon className="h-5 w-5 text-accent" />
                </span>
                <p className="mt-6 text-xs font-medium text-accent">{layer}</p>
                <h3 className="mt-1 text-lg font-medium text-ink-primary">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ============ CLOSING CTA ============ */}
      <section className="relative overflow-hidden pb-40 pt-16 sm:pb-48">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="horizon-planet absolute left-1/2 top-[300px] h-[1400px] w-[1400px] -translate-x-1/2 sm:top-[280px] sm:h-[2200px] sm:w-[2200px]" />
        </div>

        <div className="relative mx-auto max-w-lg px-4 pt-8">
          <div className="surface relative rounded-[28px] px-6 pb-8 pt-14 text-center !bg-canvas-elevated/80 shadow-glow-lg sm:px-10 sm:pb-10">
            <BrandMark className="absolute left-1/2 top-0 h-14 w-14 -translate-x-1/2 -translate-y-1/2 !rounded-2xl [&_svg]:h-6 [&_svg]:w-6" />
            <h2 className="text-balance font-display text-3xl font-light tracking-[-0.04em] text-ink-primary sm:text-4xl">
              Step inside the studio
            </h2>
            <p className="mx-auto mt-4 max-w-sm text-sm leading-relaxed text-ink-secondary">
              Run the full flow in demo mode: quote, wallet signature, written answer and voice. No
              funds needed.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <Link to="/app" className="btn-primary group">
                Open the studio
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link to="/history" className="btn-secondary">
                View the ledger
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
