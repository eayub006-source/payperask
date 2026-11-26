import React, { useState } from 'react';
import {
  AudioLines,
  Check,
  FlaskConical,
  Lock,
  Play,
  RefreshCw,
  Server,
  Volume2,
  Wallet,
} from 'lucide-react';
import { useApp } from '../hooks/useAppContext';
import { services } from '../services';
import { PlaybackSettings, WalletProviderName } from '../types';
import { demoToneEngine } from '../utils/audioCue';
import { formatNetworkLabel, formatUsdc, truncateAddress } from '../utils/format';

const WALLET_PROVIDERS: WalletProviderName[] = ['Phantom', 'Solflare', 'Backpack'];
const PLAYBACK_SPEEDS: PlaybackSettings['playbackSpeed'][] = [0.9, 1.0, 1.15, 1.25];

export const Settings: React.FC = () => {
  const {
    settings,
    wallet,
    connectWallet,
    disconnectWallet,
    resetDemoBalance,
    updateNetwork,
    updateDefaultVoice,
    updatePreferredWallet,
    updatePlaybackSettings,
  } = useApp();

  const voices = services.voice.listVoices();
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const notifySaved = (label: string) => {
    setSavedBanner(label);
    window.setTimeout(() => {
      setSavedBanner((prev) => (prev === label ? null : prev));
    }, 1800);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-accent">Configuration</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
            Settings & Integration Readiness
          </h1>
          <p className="mt-1.5 text-xs text-ink-secondary">
            Manage wallet connection placeholders, Solana network targets, ElevenLabs voice defaults,
            and playback preferences.
          </p>
        </div>

        {savedBanner && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-accent/40 bg-accent-muted px-3 py-1.5 text-xs font-medium text-accent">
            <Check className="h-3.5 w-3.5" />
            {savedBanner}
          </span>
        )}
      </div>

      <div className="mt-8 space-y-6">
        {/* 1. Runtime Mode Distinction (DEMO vs Future LIVE) */}
        <section className="rounded-2xl border border-border bg-canvas-elevated p-5 sm:p-6">
          <div className="flex items-center gap-2.5">
            <Server className="h-4 w-4 text-accent" />
            <h2 className="text-sm font-semibold text-ink-primary">Execution Environment</h2>
          </div>
          <p className="mt-1 text-xs text-ink-secondary">
            Clear separation between today&apos;s simulated DEMO build and future backend-connected LIVE
            settlement.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                  <FlaskConical className="h-3.5 w-3.5" />
                  DEMO Mode (Active)
                </span>
                <span className="rounded bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] text-amber-200">
                  SELECTED
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-amber-100/80">
                Uses local mock providers for x402 quotes, Gemini answers, and ElevenLabs voice
                waveforms. Zero API keys exposed and zero real cryptocurrency transferred.
              </p>
            </div>

            <div className="rounded-xl border border-border-subtle bg-canvas p-4 opacity-75">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
                  <Lock className="h-3.5 w-3.5" />
                  LIVE Mode (Backend Integration Pending)
                </span>
                <span className="rounded border border-border px-2 py-0.5 font-mono text-[10px] text-ink-muted">
                  LOCKED
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                Unlocks automatically once the Node.js x402 verifier, server-side Gemini SDK, and
                ElevenLabs TTS endpoints are connected via <code className="font-mono">/api</code>.
              </p>
            </div>
          </div>
        </section>

        {/* 2. Wallet Connection Status */}
        <section className="rounded-2xl border border-border bg-canvas-elevated p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Wallet className="h-4 w-4 text-accent" />
              <h2 className="text-sm font-semibold text-ink-primary">Wallet Connection Status</h2>
            </div>
            <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-300">
              SIMULATED ADAPTER
            </span>
          </div>

          <div className="mt-4 flex flex-col justify-between gap-4 rounded-xl border border-border-subtle bg-canvas p-4 sm:flex-row sm:items-center">
            {wallet.connected && wallet.address ? (
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-medium text-ink-primary">
                  <span className="h-2 w-2 rounded-full bg-accent" />
                  <span>Connected via {wallet.providerName} (Demo)</span>
                </div>
                <p className="font-mono text-xs text-ink-secondary">
                  Address: {truncateAddress(wallet.address, 8, 8)} · Balance:{' '}
                  {formatUsdc(wallet.usdcBalance)}
                </p>
                <p className="text-[11px] text-ink-muted">
                  Active target: {formatNetworkLabel(wallet.network)}
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                <p className="text-xs font-medium text-ink-primary">No Solana wallet connected</p>
                <p className="text-xs text-ink-muted">
                  Select a preferred adapter below and connect to simulate 0.20 USDC x402 prompts.
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {wallet.connected ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      resetDemoBalance();
                      notifySaved('Demo balance reset to 25.00 USDC');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-canvas-elevated px-3 py-2 text-xs text-ink-secondary hover:border-border-strong hover:text-ink-primary"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Reset Balance
                  </button>
                  <button
                    type="button"
                    onClick={disconnectWallet}
                    className="rounded-lg border border-border bg-canvas-elevated px-3 py-2 text-xs text-red-300 hover:border-red-500/40"
                  >
                    Disconnect
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => connectWallet(settings.preferredWallet)}
                  className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-canvas hover:bg-accent-hover"
                >
                  Connect {settings.preferredWallet} (Demo)
                </button>
              )}
            </div>
          </div>

          <div className="mt-4">
            <label className="block text-xs font-medium text-ink-secondary">
              Preferred Wallet Adapter
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              {WALLET_PROVIDERS.map((provider) => (
                <button
                  key={provider}
                  type="button"
                  onClick={() => {
                    updatePreferredWallet(provider);
                    notifySaved(`Preferred wallet set to ${provider}`);
                  }}
                  className={`rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
                    settings.preferredWallet === provider
                      ? 'border-accent bg-accent-muted text-accent'
                      : 'border-border bg-canvas text-ink-secondary hover:border-border-strong hover:text-ink-primary'
                  }`}
                >
                  {provider}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Network Selection Placeholder */}
        <section className="rounded-2xl border border-border bg-canvas-elevated p-5 sm:p-6">
          <h2 className="text-sm font-semibold text-ink-primary">Solana Network Target</h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Network selection placeholder prepared for Solana Devnet SPL USDC testing and future
            Mainnet deployment.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                updateNetwork('solana-devnet');
                notifySaved('Target network set to Solana Devnet');
              }}
              className={`rounded-xl border p-4 text-left transition-colors ${
                settings.network === 'solana-devnet'
                  ? 'border-accent bg-accent-muted'
                  : 'border-border bg-canvas hover:border-border-strong'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink-primary">Solana Devnet</span>
                <span className="font-mono text-[10px] text-accent">ACTIVE</span>
              </div>
              <p className="mt-1.5 text-xs text-ink-secondary">
                Configured for x402 V2 hackathon development and test SPL USDC mints.
              </p>
            </button>

            <div className="rounded-xl border border-border-subtle bg-canvas p-4 opacity-65">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink-secondary">
                  Solana Mainnet-Beta
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[10px] text-ink-muted">
                  <Lock className="h-3 w-3" />
                  DISABLED IN DEMO
                </span>
              </div>
              <p className="mt-1.5 text-xs text-ink-muted">
                Real-value USDC settlement is intentionally disabled in this frontend foundation.
              </p>
            </div>
          </div>
        </section>

        {/* 4. Default Voice Selection */}
        <section className="rounded-2xl border border-border bg-canvas-elevated p-5 sm:p-6">
          <div className="flex items-center gap-2.5">
            <AudioLines className="h-4 w-4 text-accent" />
            <h2 className="text-sm font-semibold text-ink-primary">Default ElevenLabs Voice</h2>
          </div>
          <p className="mt-1 text-xs text-ink-secondary">
            Choose the default voice profile pre-selected in the Workspace. Preview plays a subtle
            local tone cadence in DEMO mode.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {voices.map((voice) => {
              const selected = settings.defaultVoiceId === voice.id;
              return (
                <div
                  key={voice.id}
                  className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                    selected
                      ? 'border-accent bg-accent-muted/60'
                      : 'border-border bg-canvas hover:border-border-strong'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-ink-primary">{voice.name}</span>
                      <span className="font-mono text-[11px] text-ink-muted">{voice.accent}</span>
                    </div>
                    <p className="mt-1 text-xs text-ink-secondary">{voice.descriptor}</p>
                    <p className="mt-1 text-[11px] text-ink-muted">Tone: {voice.tone}</p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3">
                    <button
                      type="button"
                      onClick={() =>
                        demoToneEngine.playShortPreview(voice.cadenceHz, settings.playback.volume)
                      }
                      className="inline-flex items-center gap-1.5 text-xs text-ink-secondary hover:text-ink-primary"
                    >
                      <Play className="h-3 w-3 fill-current text-accent" />
                      Tone Preview
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        updateDefaultVoice(voice.id);
                        notifySaved(`Default voice set to ${voice.name}`);
                      }}
                      className={`rounded-lg px-3 py-1 text-xs font-medium ${
                        selected
                          ? 'bg-accent text-canvas'
                          : 'border border-border bg-canvas-elevated text-ink-primary hover:border-border-strong'
                      }`}
                    >
                      {selected ? 'Default' : 'Select'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 5. Audio Playback Settings */}
        <section className="rounded-2xl border border-border bg-canvas-elevated p-5 sm:p-6">
          <div className="flex items-center gap-2.5">
            <Volume2 className="h-4 w-4 text-accent" />
            <h2 className="text-sm font-semibold text-ink-primary">Audio Playback Preferences</h2>
          </div>

          <div className="mt-4 space-y-5">
            {/* Auto-play toggle */}
            <div className="flex items-center justify-between gap-4 border-b border-border-subtle pb-4">
              <div>
                <p className="text-xs font-medium text-ink-primary">Auto-play synthesized responses</p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Automatically start waveform playback as soon as an answer finishes generating.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.playback.autoPlayResponses}
                onClick={() => {
                  updatePlaybackSettings({
                    autoPlayResponses: !settings.playback.autoPlayResponses,
                  });
                  notifySaved('Playback settings updated');
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                  settings.playback.autoPlayResponses
                    ? 'border-accent bg-accent'
                    : 'border-border bg-canvas'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                    settings.playback.autoPlayResponses
                      ? 'translate-x-5 bg-canvas'
                      : 'translate-x-1 bg-ink-secondary'
                  }`}
                />
              </button>
            </div>

            {/* Subtle tone cadence toggle */}
            <div className="flex items-center justify-between gap-4 border-b border-border-subtle pb-4">
              <div>
                <p className="text-xs font-medium text-ink-primary">
                  Subtle Web Audio demo cadence
                </p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Play soft harmonic tone pulses synced to the simulated waveform while in DEMO mode.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.playback.subtleSoundEffects}
                onClick={() => {
                  updatePlaybackSettings({
                    subtleSoundEffects: !settings.playback.subtleSoundEffects,
                  });
                  notifySaved('Playback settings updated');
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                  settings.playback.subtleSoundEffects
                    ? 'border-accent bg-accent'
                    : 'border-border bg-canvas'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                    settings.playback.subtleSoundEffects
                      ? 'translate-x-5 bg-canvas'
                      : 'translate-x-1 bg-ink-secondary'
                  }`}
                />
              </button>
            </div>

            {/* Playback speed & volume */}
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-ink-primary">
                  Playback Speed
                </label>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {PLAYBACK_SPEEDS.map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => {
                        updatePlaybackSettings({ playbackSpeed: spd });
                        notifySaved(`Playback speed set to ${spd}x`);
                      }}
                      className={`rounded-lg border px-3 py-1.5 font-mono text-xs transition-colors ${
                        settings.playback.playbackSpeed === spd
                          ? 'border-accent bg-accent-muted text-accent'
                          : 'border-border bg-canvas text-ink-secondary hover:text-ink-primary'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="volume-slider" className="text-xs font-medium text-ink-primary">
                    Output Volume
                  </label>
                  <span className="font-mono text-xs text-ink-secondary">
                    {Math.round(settings.playback.volume * 100)}%
                  </span>
                </div>
                <input
                  id="volume-slider"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.playback.volume}
                  onChange={(e) =>
                    updatePlaybackSettings({ volume: Number(e.target.value) })
                  }
                  className="mt-3 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-border accent-accent"
                />
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
