# PayPerAsk

**Intelligence without subscriptions.**

PayPerAsk is an AI voice assistant that allows users to pay per question instead of subscribing to monthly AI plans. It combines **Google Gemini** for intelligent responses, **ElevenLabs** for natural voice generation, and **Solana x402** for micropayments.

> **Current Version — Phase 2C Real Google Gemini + ElevenLabs Neural TTS Integration (`DEMO` Payment + Explicit `DEMO` / `LIVE` AI & Voice)**
> PayPerAsk runs as an integrated **Cloudflare Worker + React/Vite SPA** deployment. Users can explicitly switch between **DEMO Mode** (local deterministic simulation) and **LIVE AI + Voice** (genuine server-side Google Gemini API via `@google/genai` + genuine server-side **ElevenLabs Text-to-Speech API** reading `GEMINI_API_KEY` and `ELEVENLABS_API_KEY` exclusively from Cloudflare Worker secrets). **Solana x402 payment settlement remains strictly in DEMO mode** with all receipts clearly marked as simulated (`0.00 USDC` real charge).

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Problem Statement](#2-problem-statement)
3. [Solution](#3-solution)
4. [Core Features](#4-core-features)
5. [Technology Stack](#5-technology-stack)
6. [Project Structure](#6-project-structure)
7. [Installation Instructions](#7-installation-instructions)
8. [Local Development Instructions](#8-local-development-instructions)
9. [Environment Variables](#9-environment-variables)
10. [DEMO Mode Explanation](#10-demo-mode-explanation)
11. [Current Limitations](#11-current-limitations)
12. [Future Integration Roadmap](#12-future-integration-roadmap)
13. [Deployment Instructions](#13-deployment-instructions)

---

## 1. Project Overview

PayPerAsk reimagines how researchers, founders, developers, and mobile professionals access frontier AI and voice synthesis. Instead of requiring recurring subscriptions or custodial credit accounts, users ask a question, authorize a single **0.20 USDC** micropayment via a Solana wallet, and receive both a structured written briefing and a replayable spoken response.

---

## 2. Problem Statement

- **Subscription fatigue & low utilization:** Standard $20/month AI plans penalize episodic power users who only need 15–40 high-signal spoken briefings per month.
- **Traditional payment rail minimums:** Credit card processors charge ~$0.30 + 2.9% per transaction, making sub-dollar per-query pricing economically impossible without forcing users to buy expiring credit packs.
- **Account & billing friction:** Creating accounts, storing payment cards, and managing recurring renewals creates unnecessary friction for single-task intelligence queries.

---

## 3. Solution

PayPerAsk pairs **HTTP 402 Payment Required (`x402 V2`)** on **Solana (`SPL USDC`)** with server-side **Google Gemini** reasoning and **ElevenLabs Text-to-Speech**:

1. **Stateless per-query metering:** Each prompt generates a bounded `0.20 USDC` payment quote.
2. **Sub-cent settlement overhead:** Solana's low transaction fees make $0.20 unit economics viable without custodial balances.
3. **Dual-modality delivery:** Responses are formatted for fast visual scanning alongside natural spoken playback.

---

## 4. Core Features

- **Landing Page (`/`)**
  - Editorial fintech/audio launch page (*"Intelligence without subscriptions." / "Ask anything. Pay only for what you use."*), primary/secondary CTAs, and an interactive multi-channel briefing deck with live waveform scrubbing, variable speed, and tone toggle.
  - Three-step HTTP 402 / Solana x402 walkthrough, interactive `0.20 USDC` monthly break-even calculator, architecture matrix, and launch CTA.
- **Audio Briefing Studio (`/app`)**
  - Studio console composer with categorized **Prompt Library** (`Protocol & Payments`, `Economics`, `Audio Architecture`, `Security`), 4-channel voice profile selector with one-click harmonic audition, global **Quick Ask (`Cmd/Ctrl + K`)** command modal, and **Usage Insights** telemetry (settled count, simulated spend, average audio length).
  - Simulated microphone voice dictation (`Voice Input (Demo)`) with live level meters.
  - Structured `0.20 USDC` x402 V2 payment authorization ticket, step-by-step settlement/synthesis telemetry, and atomic failure-simulation toggle.
  - Editorial response briefing with `Copy Text`, `Re-Voice` (re-synthesize with another voice channel at `0.00 USDC`), `New Ask`, and an interactive waveform master player (`Play/Pause`, keyboard/click scrubbing, `Replay`, speed `0.9x–1.25x`, and `Mute`).
- **Transaction History (`/history`)**
  - Searchable and status-filterable (`All`, `Settled (Demo)`, `Not Settled`) local ledger of simulated interactions.
  - Expandable response summaries, copyable placeholder transaction IDs, empty states, and one-click sample log restoration.
- **Settings (`/settings`)**
  - Explicit **DEMO Mode (Active)** vs. **LIVE Mode (Locked)** status overview.
  - Simulated Solana wallet adapter management (`Phantom`, `Solflare`, `Backpack`) with Devnet demo balance reset.
  - Solana network target selector (`Solana Devnet` active; `Mainnet-Beta` disabled in demo).
  - Default ElevenLabs voice profile selector with subtle Web Audio tone preview and playback preferences (auto-play, Web Audio demo cadence, speed, volume).

---

## 5. Technology Stack

### Active Frontend Stack
- **React 18** + **TypeScript 5** (strict mode)
- **Vite 6** (build tooling & `/api` dev server proxy)
- **Tailwind CSS 3** (warm obsidian `#0A0908` & electric lime `#D4FF33` fintech/audio studio design system)
- **Self-Hosted Variable Typography** (`Space Grotesk Variable` display, `Plus Jakarta Sans Variable` UI prose, `JetBrains Mono Variable` financial/audio telemetry)
- **React Router v7** (SPA client-side routing)
- **Lucide React** (iconography)

### Active Cloudflare Worker Backend Stack (Phase 2C)
- **Cloudflare Workers Runtime** (`wrangler.jsonc` with `ASSETS` static binding + `run_worker_first: ["/api/*"]` + `previews: {}`)
- **Official Google Gen AI SDK (`@google/genai`)** (`GeminiAnswerProvider` targeting `gemini-3.5-flash-lite` on `v1beta` with `thinkingLevel: 'MINIMAL'`, reading `GEMINI_API_KEY` exclusively from Cloudflare Worker Secrets, structured JSON schema output, server-side `models.list` verification, bounded input/output token limits, and upstream error mapping)
- **Official ElevenLabs Text-to-Speech API (`ElevenLabsVoiceProvider`)** — Reads `ELEVENLABS_API_KEY` exclusively from Cloudflare Worker Secrets (`POST /v1/text-to-speech/{voice_id}?output_format=mp3_44100_128` using `eleven_flash_v2_5` with `eleven_multilingual_v2` fallback, maps Aria/Marcus/Claire/Devon profiles with voice fallbacks, enforces `5 MiB` audio response ceiling, and caches synthesized MP3 audio per isolate + client Blob URL cache so replays never incur extra TTS charges)
- **Controlled Phase 2B/2C Integration Bridges (`POST /api/dev/gemini-ask`, `POST /api/dev/elevenlabs-tts`)** — Preserves strict `POST /api/ask` x402 payment protection while allowing explicit `DEMO`-authorized requests (`X-PayPerAsk-Dev-AI-Bridge` + simulated `X-PAYMENT` proof) to generate genuine Gemini answers and ElevenLabs MP3 audio without claiming real USDC settlement
- **Security Guardrails:** Request body size & question/speech length validation, `1536` max output tokens, `5 MiB` max audio binary limit, `10 req/min` Gemini + `12 req/min` TTS per-IP rate limits, execution timeouts (`AbortSignal`), and full secret redaction (`AIza...`, `AQ.`, and `sk_...` formats)

### Prepared Target Integrations (Next Phase)
- **Solana x402 V2 Payment Protocol** (`SolanaX402PaymentProvider` — `exact` scheme, Devnet USDC `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`, CAIP-2 `solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1`, Phantom/Solflare/Backpack frontend wallet adapter)

---

## 6. Project Structure

```text
payperask/
├── public/
│   └── favicon.svg
├── src/
│   ├── components/
│   │   ├── chat/
│   │   │   ├── AnswerPanel.tsx           # Written synthesis + embedded VoicePlayer
│   │   │   └── QuestionComposer.tsx      # Prompt textarea, voice selector, sample chips
│   │   ├── common/
│   │   │   ├── BrandLogo.tsx             # Brand mark
│   │   │   ├── ModeBadge.tsx             # DEMO / LIVE status telemetry
│   │   │   └── QuickAskModal.tsx         # Global Cmd/Ctrl+K Quick Ask launcher
│   │   ├── layout/
│   │   │   ├── AppShell.tsx              # Persistent header, main outlet, footer
│   │   │   ├── Footer.tsx                # Footer links & demo disclosure
│   │   │   └── Navbar.tsx                # Desktop & mobile responsive navigation
│   │   ├── payment/
│   │   │   ├── PaymentStatusCard.tsx     # x402 quote review, stepper, receipt & retry UI
│   │   │   └── WalletConnectButton.tsx   # Simulated Solana wallet dropdown & top-up
│   │   └── voice/
│   │       ├── MicRecorderSimulator.tsx  # Simulated voice dictation state
│   │       ├── VoicePlayer.tsx           # Play/pause, scrub, speed, replay, mute controls
│   │       └── WaveformBars.tsx          # Accessible interactive waveform visualizer
│   ├── data/
│   │   └── mockData.ts                   # Voice profiles, starter prompts, seed DEMO history
│   ├── hooks/
│   │   └── useAppContext.tsx             # Global wallet, settings, and local ledger state
│   ├── pages/
│   │   ├── History.tsx                   # Searchable & filterable DEMO transaction ledger
│   │   ├── Landing.tsx                   # Hero, interactive preview, pricing & stack
│   │   ├── Settings.tsx                  # Mode, wallet, network, voice & audio settings
│   │   └── Workspace.tsx                 # Main pay-per-question AI workspace
│   ├── services/
│   │   ├── ai/
│   │   │   ├── mockAiProvider.ts         # MockGeminiAnswerProvider
│   │   │   └── types.ts                  # AIAnswerService contract
│   │   ├── payments/
│   │   │   ├── mockPaymentProvider.ts    # MockSolanaWalletProvider & MockX402PaymentProvider
│   │   │   └── types.ts                  # WalletConnectionService & PaymentProcessingService
│   │   ├── voice/
│   │   │   ├── mockVoiceProvider.ts      # MockElevenLabsVoiceProvider
│   │   │   └── types.ts                  # VoiceSynthesisService contract
│   │   └── index.ts                      # Central service dependency container
│   ├── types/
│   │   └── index.ts                      # Domain models & strict TypeScript interfaces
│   ├── utils/
│   │   ├── audioCue.ts                   # Optional Web Audio harmonic demo cadence
│   │   ├── env.ts                        # Public VITE_* environment reader
│   │   └── format.ts                     # Currency, duration, date & address formatters
│   ├── App.tsx                           # Router definition & scroll restoration
│   ├── index.css                         # Tailwind layers & base dark styles
│   └── main.tsx                          # React root entry point
├── .env.example                          # Documented public vs server-only env variables
├── .gitignore                            # Excludes node_modules, dist, .env*, build caches
├── package.json                          # Scripts and dependencies
├── tailwind.config.js                    # Custom theme palette and typography tokens
├── tsconfig.json                         # TypeScript project references
├── vercel.json                           # SPA rewrites and /api route pass-through
└── vite.config.ts                        # Vite host/proxy configuration
```

---

## 7. Installation Instructions

### Prerequisites
- **Node.js** `>= 18.0.0` (Node 20 or 22 LTS recommended)
- **npm** `>= 9.0.0`

### Steps

```bash
# 1. Clone the repository
git clone https://github.com/eayub006-source/payperask.git
cd payperask

# 2. Install dependencies
npm install

# 3. (Optional) Create local environment config from template
cp .env.example .env
```

No external API keys or wallet extensions are required to run the application in `DEMO` mode.

---

## 8. Local Development Instructions

```bash
# Start the Vite development server with hot module replacement
npm run dev

# Run TypeScript strict type-checking
npm run lint

# Create an optimized production bundle in dist/
npm run build

# Preview the production build locally
npm run preview
```

By default, the development server binds to `http://localhost:5173`.

---

## 9. Environment Variables

Copy `.env.example` to `.env` when customizing public defaults.

| Variable | Scope | Default | Description |
| :--- | :--- | :--- | :--- |
| `VITE_RUNTIME_MODE` | Frontend (Public) | `DEMO` | Execution mode (`DEMO` enforced until backend providers are wired) |
| `VITE_API_BASE_PATH` | Frontend (Public) | `/api` | Relative path used for future Node.js backend requests |
| `VITE_SOLANA_NETWORK` | Frontend (Public) | `solana-devnet` | Default Solana target cluster |
| `VITE_SOLANA_RPC_URL` | Frontend (Public) | `https://api.devnet.solana.com` | Public Solana RPC URL |
| `VITE_QUESTION_PRICE_USDC` | Frontend (Public) | `0.20` | Display quote amount in USDC |
| `VITE_BACKEND_PROXY_TARGET` | Vite Dev Server | `http://127.0.0.1:8787` | Local proxy target for `/api` during backend development |

### Security Rule — Server-Side Secrets Only
Never prefix `GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, wallet private keys, or facilitator secrets with `VITE_`. Variables prefixed with `VITE_` are embedded into the public browser bundle. Keep all credentials strictly inside your future Node.js backend environment.

---

## 10. DEMO Mode Explanation

When running in `DEMO` mode:
- **Wallet Connection:** Selecting `Phantom`, `Solflare`, or `Backpack` connects a deterministic mock Devnet wallet preloaded with `24.80 USDC` simulated balance (top-up/reset available anytime).
- **x402 Payment Flow:** Submitting a question generates a simulated HTTP 402 quote (`0.20 USDC`) and simulated authorization proof. Checking *"Simulate rejected signature"* tests failed-payment recovery and verifies that unpaid prompts never deduct balance or record settled transactions.
- **AI Responses:** `MockGeminiAnswerProvider` returns structured executive summaries, paragraphs, and takeaways locally.
- **Voice Playback:** `MockElevenLabsVoiceProvider` computes deterministic waveform envelopes and timing metadata. When enabled in Settings, `DemoToneEngine` plays a soft Web Audio harmonic pulse synced to the waveform—explicitly labeled as a simulated preview rather than neural speech.
- **Transaction History:** Persisted locally in `localStorage` under `payperask.demo_history.v1`, with every entry and placeholder hash clearly marked `DEMO`.

---

## 11. Current Limitations

- **Simulated Providers Only:** Live Google Gemini inference, ElevenLabs neural audio streaming, Solana browser wallet signing, and x402 facilitator verification are not yet connected.
- **Simulated Microphone Input:** Clicking `Voice Input (Demo)` simulates speech capture with curated technical questions rather than invoking browser speech-to-text transcription.
- **Local Browser Storage:** Demo transaction history and user preferences are stored in `window.localStorage` and are specific to the active browser profile.
- **Mainnet Locked:** `Solana Mainnet-Beta` is intentionally disabled in Settings to prevent any ambiguity around real-value funds.

---

## 12. Future Integration Roadmap

Because UI components depend strictly on `src/services/*/types.ts` interfaces wired through `src/services/index.ts`, transitioning to `LIVE` mode requires zero UI rewrites:

1. **Node.js Backend & x402 V2 Facilitator (`/api/ask`)**
   - Build a Node.js endpoint that responds to unpaid requests with `HTTP 402 Payment Required` and signed x402 V2 payment terms (`0.20 USDC`, Solana Devnet SPL USDC mint, recipient vault, expiry, nonce).
   - Verify incoming `X-PAYMENT` proof headers on-chain / via facilitator before invoking paid AI APIs.
2. **Solana Wallet Adapter Integration**
   - Implement `WalletConnectionService` and `PaymentProcessingService` using `@solana/wallet-adapter-react` and `@solana/spl-token` on Solana Devnet.
3. **Server-Side Google Gemini Integration**
   - Implement an HTTP `AIAnswerService` client calling `/api/ask`, backed by `@google/genai` on the server with `GEMINI_API_KEY`.
4. **Server-Side ElevenLabs TTS Integration**
   - Synthesize spoken audio on the Node.js server with `ELEVENLABS_API_KEY` (`eleven_turbo_v2_5` / `eleven_multilingual_v2`) and populate `SynthesizedVoiceResult.audioUrl` for HTML5 `<audio>` streaming inside `VoicePlayer`.

---

## 13. Deployment Instructions

PayPerAsk deploys natively to **Cloudflare Workers** (serving both `/api/*` Worker routes and `./dist` SPA static assets from a single Worker):

1. Push the repository to GitHub (`eayub006-source/payperask`).
2. Connect the repository to **Cloudflare Workers Builds** targeting the `payperask` Worker:
   - **Build Command:** `npm run build`
   - **Deploy Command:** `npx wrangler deploy`
   - **Non-production Preview Command:** `npx wrangler preview` (supported via `"previews": {}` in `wrangler.jsonc`)
3. (Phase 2B) Configure server-only secrets via Cloudflare Worker Secrets (`npx wrangler secret put GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, `X402_FACILITATOR_API_KEY`) — never as `VITE_*` variables.
4. Client-side routes (`/`, `/app`, `/history`, `/settings`) resolve via `not_found_handling: "single-page-application"`, while `/api/*` executes the Worker first via `run_worker_first: ["/api/*"]`.
