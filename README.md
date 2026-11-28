# PayPerAsk

**Intelligence without subscriptions — pay-per-question AI & neural audio briefings powered by HTTP 402 (`x402 V2`) on Solana.**

PayPerAsk is an on-demand AI briefing and neural voice platform that lets users pay **0.20 USDC per question** instead of committing to recurring $20/month AI subscriptions. Built as a single unified **Cloudflare Worker + React/Vite SPA**, it combines **Google Gemini** (`gemini-3.5-flash-lite`), **ElevenLabs Text-to-Speech** (`eleven_flash_v2_5`), and **Solana Devnet x402 V2** (`@x402/core` + `@x402/svm`, `exact` scheme) behind a fail-closed server-side payment gate.

> **Live Deployment Status (`DEMO` Settlement Lock Active)**  
> The live Cloudflare Worker (`https://payperask.eayub006.workers.dev`) runs with **`PAYPERASK_MODE="DEMO"`**, **`SOLANA_NETWORK="solana-devnet"`**, and **`X402_LIVE_SETTLEMENT_ENABLED="false"`** (`wrangler.jsonc`).  
> - **Google Gemini & ElevenLabs TTS:** Provisioned via server-side Cloudflare Worker Secrets (`LIVE` capable via controlled demo-authorized bridge routes or local simulation).  
> - **x402 V2 Quote Inspection:** `POST /api/x402/quote` issues genuine **HTTP `402 Payment Required`** challenges (`PAYMENT-REQUIRED` header) backed by the live x402 facilitator (`https://x402.org/facilitator`) for **200,000 atomic units (`0.20 USDC`)** on Solana Devnet (`solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1`).  
> - **On-Chain Settlement Disabled by Default:** While `X402_LIVE_SETTLEMENT_ENABLED="false"`, no wallet transaction can be signed from the UI or settled/broadcast by the Worker (`0.00` real USDC is charged). Solana Mainnet is strictly disabled in code.

---

## Table of Contents

1. [Introduction](#1-introduction)
2. [Key Features](#2-key-features)
3. [Demo & Live Application Links](#3-demo--live-application-links)
4. [Screenshots](#4-screenshots)
5. [How PayPerAsk Works](#5-how-payperask-works)
6. [System Architecture](#6-system-architecture)
7. [x402 V2 Payment Flow](#7-x402-v2-payment-flow)
8. [Solana Devnet & Demo Settlement Configuration](#8-solana-devnet--demo-settlement-configuration)
9. [Technology Stack](#9-technology-stack)
10. [Project Structure](#10-project-structure)
11. [Getting Started](#11-getting-started)
12. [Environment Configuration](#12-environment-configuration)
13. [Running Tests](#13-running-tests)
14. [Deployment](#14-deployment)
15. [Security Considerations](#15-security-considerations)
16. [Current Limitations & Future Roadmap](#16-current-limitations--future-roadmap)
17. [Acknowledgements](#17-acknowledgements)

---

## 1. Introduction

### The Problem with Subscription-Based AI
- **Subscription fatigue & low utilization:** Standard $20/month AI and voice tiers penalize researchers, developers, founders, and mobile professionals who only need 15–40 high-signal spoken briefings a month.
- **Legacy card-rail minimums:** Traditional payment processors charge ~$0.30 + 2.9% per swipe, making sub-dollar per-question pricing economically unviable without custodial top-up balances or expiring credit packs.
- **Account & billing friction:** Creating accounts, storing payment cards, and managing recurring renewals introduces unnecessary overhead for single-query intelligence workflows.

### The Pay-Per-Question Model with HTTP 402 (`x402 V2`)
HTTP reserved status code **`402 Payment Required`** for native web micropayments, and the **x402 V2 protocol** turns it into an interoperable HTTP header contract (`PAYMENT-REQUIRED`, `PAYMENT-SIGNATURE`, `PAYMENT-RESPONSE`):
1. **Stateless per-question metering:** Every question is priced at **0.20 USDC** (`200000` atomic units at 6 decimals) with zero accounts or recurring locks.
2. **Internet-native SPL settlement on Solana:** Low Solana fees and x402 facilitator fee-payer sponsorship (`extra.feePayer`) allow users to authorize exact SPL `TransferChecked` USDC payments without needing native SOL gas for facilitator-sponsored transactions.
3. **Dual-modality intelligence:** A single verified request produces both a structured **Google Gemini** executive briefing (summary, multi-paragraph analysis, key takeaways) and a replayable **ElevenLabs** spoken audio briefing with free post-answer voice channel switching.

---

## 2. Key Features

- **Unified Cloudflare Worker + React SPA:** Single-origin deployment serving static assets via `env.ASSETS` (`not_found_handling: "single-page-application"`) with Worker-first API routing (`run_worker_first: ["/api/*"]`).
- **Authentic x402 V2 Protocol Implementation:** Uses official `@x402/core` and `@x402/svm` (`v2.32.0`) `ExactSvmScheme`, `x402ResourceServer`, `HTTPFacilitatorClient`, and `x402HTTPClient` — zero manual Base64 string concatenation.
- **Two-Layer Server-Side Solana Transaction Verification:** Before delegating to the x402 facilitator, `src/worker/providers/solanaTxVerifier.ts` independently decodes the wire transaction with `@solana/kit`, verifies Ed25519 cryptographic signatures via Web Crypto (`crypto.subtle`), and validates the decompiled SPL `TransferChecked` instruction (`mint`, `decimals === 6`, `amount === 200000`, derived merchant ATA PDA, and non-`feePayer` signer authority).
- **Server-Side Google Gemini Structured Briefings:** `GeminiAnswerProvider` calls `@google/genai` (`gemini-3.5-flash-lite` on `v1beta` with `thinkingLevel: 'MINIMAL'`, strict JSON schema validation, `1536` max output tokens, and ordered model fallbacks when unpinned).
- **Server-Side ElevenLabs Neural Audio & Caching:** `ElevenLabsVoiceProvider` synthesizes MP3 (`mp3_44100_128`) across four studio voice personas (`Aria`, `Marcus`, `Claire`, `Devon`) using `eleven_flash_v2_5` (with `eleven_multilingual_v2` and premade/Infinity voice fallbacks), backed by a 30-minute SHA-256 Worker isolate cache and client Blob URL cache.
- **Phantom Wallet Standard + On-Chain Devnet RPC Checks:** Discovers Phantom via `@wallet-standard/app` (`solana:signTransaction`), verifies the Solana Devnet genesis hash (`EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG`) and SPL USDC mint decimals (`6`) via `@solana/kit` RPC calls, and blocks Mainnet endpoints.
- **Transparent Telemetry & Provenance Ledger (`/history`):** Separates `LIVE_FACILITATOR` quotes from `DEMO_SIMULATION` quotes, distinguishes `LIVE_COMPLETED` / `LIVE_FAILED` on-chain signatures (with Solana Explorer `?cluster=devnet` links) from `DEMO_COMPLETED` simulated receipts, and preserves confirmed transaction signatures even if upstream AI generation fails post-settlement.

---

## 3. Demo & Live Application Links

| Resource | URL |
| :--- | :--- |
| **Live Application (SPA)** | [https://payperask.eayub006.workers.dev](https://payperask.eayub006.workers.dev) |
| **Audio Briefing Studio** | [https://payperask.eayub006.workers.dev/app](https://payperask.eayub006.workers.dev/app) |
| **Public Runtime Config (`GET`)** | [https://payperask.eayub006.workers.dev/api/config](https://payperask.eayub006.workers.dev/api/config) |
| **Worker & Facilitator Health (`GET`)** | [https://payperask.eayub006.workers.dev/api/health?verifyFacilitator=1](https://payperask.eayub006.workers.dev/api/health?verifyFacilitator=1) |
| **x402 Facilitator Capabilities (`GET`)** | [https://payperask.eayub006.workers.dev/api/x402/supported](https://payperask.eayub006.workers.dev/api/x402/supported) |
| **GitHub Repository** | [https://github.com/eayub006-source/payperask](https://github.com/eayub006-source/payperask) |

---

## 4. Screenshots

> _Screenshots are not committed to the repository to keep Git artifacts lightweight. Replace the placeholders below with captured screens before final submission if desired._

| View | Route | Screenshot Placeholder |
| :--- | :--- | :--- |
| **Landing & Unit Economics Calculator** | `/` | `<!-- TODO: Add docs/screenshots/landing.png -->` |
| **Audio Briefing Studio & x402 Quote Card** | `/app` | `<!-- TODO: Add docs/screenshots/studio-x402-quote.png -->` |
| **Answer Panel & Interactive Waveform Player** | `/app` | `<!-- TODO: Add docs/screenshots/answer-voice-player.png -->` |
| **Transaction Provenance Ledger** | `/history` | `<!-- TODO: Add docs/screenshots/history-ledger.png -->` |
| **Runtime, Wallet & Audio Settings** | `/settings` | `<!-- TODO: Add docs/screenshots/settings.png -->` |

---

## 5. How PayPerAsk Works

1. **Compose or Select a Prompt (`/app`):** Enter a question (`8–1,000` characters), pick a curated technical prompt, use simulated voice dictation (`Voice Input (Demo)`), or press `Cmd/Ctrl + K` from anywhere to launch Quick Ask.
2. **Choose a Briefing Voice Persona:** Select between four Studio channels (`Aria`, `Marcus`, `Claire`, `Devon`) and preview voices before running a query.
3. **Review the `0.20 USDC` x402 Quote:**
   - **In `DEMO` Payment Rail Mode (default):** Generates a clearly labeled simulated quote (`DEMO_SIMULATION`, `0.00` real USDC) and lets users pair it with either **Simulated AI/Voice** or **Live Server-Side Gemini + ElevenLabs** (`POST /api/dev/gemini-ask`).
   - **In `LIVE` x402 Quote Inspection Mode:** Calls `POST /api/x402/quote`, decodes the authentic facilitator-backed `PAYMENT-REQUIRED` header via `x402HTTPClient`, and displays the exact `200000` atomic USDC amount, CAIP-2 network (`solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1`), Circle Devnet USDC mint, facilitator `feePayer`, merchant owner wallet, and derived merchant USDC ATA.
4. **Read, Listen & Re-Voice:** Review the structured executive summary, multi-paragraph breakdown, and key takeaways while listening via the interactive waveform player (`0.9x–1.25x` speed, scrubbing, replay, mute). Switching voices re-synthesizes audio without charging another question fee.
5. **Audit History (`/history`):** Search and filter all `LIVE` and `DEMO` records by prompt, voice, payer wallet, request ID, or transaction signature.

---

## 6. System Architecture

```mermaid
flowchart TB
  subgraph Browser["Browser Client (React 18 + Vite + TypeScript)"]
    UI["Pages: / · /app · /history · /settings"]
    Wallet["Phantom Wallet Standard Adapter<br/>(@wallet-standard/app + @solana/kit)"]
    X402Client["x402 V2 HTTP Client<br/>(@x402/core/client + @x402/svm)"]
    Ledger["Local Provenance Ledger & Blob Audio Cache<br/>(localStorage + Memory URL Cache)"]
  end

  subgraph CF["Cloudflare Worker (src/worker/index.ts)"]
    Router["API Router (/api/*) + Static Assets (env.ASSETS)<br/>CORS · Timeouts (45s) · Per-IP Rate Limiter"]
    Gate["Authoritative Payment Gate<br/>(providerRegistry.ts + solanaX402Provider.ts)"]
    TxVerify["Independent Solana Tx Verifier<br/>(Ed25519 WebCrypto + SPL TransferChecked + Replay Cache)"]
    GeminiProv["GeminiAnswerProvider<br/>(@google/genai · gemini-3.5-flash-lite)"]
    VoiceProv["ElevenLabsVoiceProvider<br/>(eleven_flash_v2_5 + 30m SHA-256 Isolate Cache)"]
  end

  subgraph External["External Infrastructure"]
    Facilitator["x402 V2 Facilitator<br/>(https://x402.org/facilitator)"]
    SolanaRPC["Solana Devnet RPC & SPL USDC<br/>(solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1)"]
    GeminiAPI["Google Gemini API (v1beta)"]
    ElevenAPI["ElevenLabs TTS API (v1)"]
  end

  UI --> X402Client
  X402Client <-->|"Wallet Sign (when settlement enabled)"| Wallet
  Wallet <-->|"Genesis Hash & SPL USDC Balance"| SolanaRPC
  X402Client <-->|"HTTP 402 PAYMENT-REQUIRED /<br/>PAYMENT-SIGNATURE / PAYMENT-RESPONSE"| Router
  Router --> Gate
  Gate --> TxVerify
  Gate <-->|"/supported · /verify · /settle"| Facilitator
  Facilitator <-->|"Co-sign feePayer & Broadcast (when enabled)"| SolanaRPC
  Gate -->|"Only after verified payment"| GeminiProv
  Gate -->|"Only after verified payment"| VoiceProv
  GeminiProv <--> GeminiAPI
  VoiceProv <--> ElevenAPI
  UI --> Ledger
```

### Component Responsibilities

| Layer | Module(s) | Responsibility |
| :--- | :--- | :--- |
| **Frontend SPA** | `src/pages/*`, `src/components/*`, `src/hooks/useAppContext.tsx` | Studio prompt composer, x402 payment review ticket, waveform audio player, ledger search/filtering, and runtime capability probing (`GET /api/config`, `GET /api/health`). |
| **Cloudflare Worker Router & Middleware** | `src/worker/index.ts`, `src/worker/middleware/*` | Serves SPA static assets via `env.ASSETS`, enforces `16 KiB` body limits, `8–1,000` char question bounds, `45s` request timeouts, per-IP sliding-window rate limits, and secret redaction. |
| **x402 Payment Infrastructure** | `src/worker/routes/x402.ts`, `src/worker/providers/solanaX402Provider.ts`, `src/services/payments/x402ClientService.ts` | Queries facilitator `/supported`, builds canonical V2 `PaymentRequired` challenges (`PAYMENT-REQUIRED`), encodes/decodes `PAYMENT-SIGNATURE` and `PAYMENT-RESPONSE` headers, and manages replay/in-flight caches. |
| **Independent Solana Verification** | `src/worker/providers/solanaTxVerifier.ts`, `src/services/payments/solanaDevnetRpc.ts` | Derives the merchant SPL Associated Token Account PDA, verifies Devnet genesis hash and USDC 6-decimal supply, checks Ed25519 signatures over `messageBytes`, and validates `TransferChecked` instruction fields. |
| **Google Gemini API Integration** | `src/worker/providers/geminiProvider.ts`, `src/worker/routes/devGeminiAsk.ts` | Calls `@google/genai` server-side using `GEMINI_API_KEY`, enforces JSON schema output (`summary`, `bodyParagraphs`, `keyTakeaways`), and supports model catalog verification (`?verifyModels=1`). |
| **ElevenLabs TTS Integration** | `src/worker/providers/elevenLabsProvider.ts`, `src/worker/routes/devElevenLabsTts.ts` | Calls ElevenLabs `/v1/text-to-speech/{voice_id}` server-side using `ELEVENLABS_API_KEY`, enforces a `5 MiB` binary cap, caches MP3 output by SHA-256 `(model, format, voice, text)`, and issues short-lived `live_receipt` tokens for free voice re-synthesis. |
| **History & Provenance Ledger** | `src/pages/History.tsx`, `src/types/index.ts` | Persists transaction records locally (`payperask.demo_history.v1`) with strict separation between `DEMO_*` placeholders and `LIVE_*` confirmed 64-byte Base58 Solana signatures. |

### Worker HTTP API Surface

| Method & Route | Auth / Gate | Purpose |
| :--- | :--- | :--- |
| `GET /api/config` | Public (`read` rate limit) | Sanitized runtime mode, CAIP-2 network ID, Devnet genesis hash, USDC mint, limits, voices, and feature flags. |
| `GET /api/health` | Public (`?verifyModels=1`, `?verifyVoices=1`, `?testVoices=1`, `?verifyFacilitator=1`) | Subsystem readiness and optional upstream capability probes (never exposes secrets). |
| `GET /api/x402/supported` | Public (`read` rate limit) | Live facilitator `/supported` probe confirming V2 `exact` support, `feePayer`, and Devnet USDC asset. |
| `POST /api/x402/quote` | Public (`write` rate limit) | Issues an authentic HTTP `402` challenge + `PAYMENT-REQUIRED` header with `quoteSource`, `runtimeMode`, and `settlementMode`. |
| `POST /api/ask` | **x402 V2 Gate** (`PAYMENT-SIGNATURE` or `?mode=demo`) | Primary payment-gated endpoint. Fails closed (`503`) for live signatures when `X402_LIVE_SETTLEMENT_ENABLED=false`. |
| `POST /api/dev/gemini-ask` | `X-PayPerAsk-Dev-AI-Bridge` + `X-PAYMENT` (`10 req/min`) | Controlled demo-payment bridge executing live server-side Gemini + ElevenLabs while marking `paymentMode: "DEMO"` (`paymentSimulated: true`). |
| `POST /api/dev/elevenlabs-tts` | `X-PayPerAsk-Dev-AI-Bridge` + (`X-PAYMENT` or `live_receipt` or `audition: true`) (`20 req/min`) | Controlled neural TTS synthesis & post-briefing voice channel switching. |

---

## 7. x402 V2 Payment Flow

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant SPA as React Studio (/app)
  participant Wallet as Phantom Wallet (Devnet)
  participant Worker as Cloudflare Worker (/api/*)
  participant Fac as x402 Facilitator (x402.org)
  participant AI as Gemini + ElevenLabs APIs

  User->>SPA: Submit question (8-1000 chars) + select voice
  SPA->>Worker: POST /api/x402/quote { question }
  Worker->>Fac: GET /supported (cached 60s) & build ExactSvmScheme requirements
  Worker-->>SPA: HTTP 402 Payment Required + PAYMENT-REQUIRED header<br/>(200000 atomic USDC, payTo, merchant ATA, feePayer, settlementMode)
  SPA->>User: Render x402 Quote Card (amount, mint, recipient, settlement status)

  alt X402_LIVE_SETTLEMENT_ENABLED = false (Current Deployed Default)
    Note over SPA,Worker: Signing button disabled + early guard in Workspace.tsx.<br/>Worker verifyPayment/settlePayment fail closed (HTTP 503).<br/>User may run in DEMO mode (0.00 real USDC charged).
  else X402_LIVE_SETTLEMENT_ENABLED = true (Full Devnet Settlement Flow)
    User->>SPA: Click "Sign $0.20 USDC (Devnet)"
    SPA->>Wallet: Partial-sign SPL TransferChecked tx (@x402/svm ExactSvmScheme)
    Wallet-->>SPA: Signed wire transaction -> encode PAYMENT-SIGNATURE header
    SPA->>Worker: POST /api/ask + PAYMENT-SIGNATURE header
    Worker->>Worker: 1. Check quote TTL & SHA-256 replay/in-flight caches<br/>2. Independent Ed25519 + SPL TransferChecked verification
    Worker->>Fac: POST /verify (x402ResourceServer.verifyPayment)
    Fac-->>Worker: Verified { isValid: true, payer }
    Worker->>Fac: POST /settle (x402ResourceServer.settlePayment)
    Fac-->>Worker: Settled { success: true, transaction: [Base58_Tx_Sig] }
    Worker->>Worker: Record settled digest & txSignature + issue liveVoiceReceiptToken
    Worker->>AI: Generate Gemini JSON briefing + ElevenLabs MP3 audio
    AI-->>Worker: Structured answer + MP3 audio
    Worker-->>SPA: HTTP 200 OK + PAYMENT-RESPONSE header + answer + voice
    SPA->>SPA: Verify PAYMENT-RESPONSE receipt & record LIVE_COMPLETED in /history
  end
```

### Stage-by-Stage Distinction

| Stage | What Happens in Code | Moves Real Tokens? | Active in Current Deployment? |
| :--- | :--- | :--- | :--- |
| **1. Quote Generation** | `POST /api/x402/quote` queries the live facilitator, derives the merchant Devnet USDC ATA PDA, and returns `HTTP 402` + Base64 `PAYMENT-REQUIRED` (`quoteSource: "LIVE_FACILITATOR"`). | **No** | **Yes** (`settlementMode: "DISABLED"`, `runtimeMode: "DEMO"`) |
| **2. Wallet Signing** | `signX402DevnetPaymentHeader()` uses `@x402/svm/exact/client` + Phantom (`solana:signTransaction`) to partially sign an SPL `TransferChecked` transaction in the user's browser without broadcasting it. | **No** (off-chain signature only) | **Blocked in UI & `Workspace.tsx`** while `liveSettlementEnabled === false` |
| **3. Payment Verification** | `SolanaX402PaymentProvider.verifyPayment()` runs independent Ed25519 + SPL `TransferChecked` checks (`solanaTxVerifier.ts`) and calls facilitator `/verify`. | **No** | **Fail-closed (`HTTP 503`)** while `X402_LIVE_SETTLEMENT_ENABLED="false"` |
| **4. On-Chain Settlement** | `SolanaX402PaymentProvider.settlePayment()` enforces `@x402/svm` `SettlementCache` + SHA-256 digest replay locks, calls facilitator `/settle` to co-sign (`feePayer`) and broadcast on Solana Devnet, and validates the 64-byte Base58 `transaction` signature before running Gemini or ElevenLabs. | **Yes (Devnet USDC only)** | **Disabled (`X402_LIVE_SETTLEMENT_ENABLED="false"`)** |
| **5. Demo Mode Execution** | `MockX402PaymentProvider` / `DemoServerX402PaymentProvider` issues `DEMO_SIMULATION` quotes (`Pay402VaultDemo...`) and `DEMO_SETTLED` receipts (`0.00` real USDC). Can optionally invoke real server-side Gemini + ElevenLabs via `/api/dev/gemini-ask`. | **No (`0.00 USDC`)** | **Yes (Default active workflow)** |

---

## 8. Solana Devnet & Demo Settlement Configuration

The committed `wrangler.jsonc` and live Worker (`https://payperask.eayub006.workers.dev`) are configured with explicit non-secret runtime variables:

| Setting / Constant | Configured Value | Source of Truth |
| :--- | :--- | :--- |
| `PAYPERASK_MODE` | `"DEMO"` | `wrangler.jsonc` / `src/worker/utils/envConfig.ts` |
| `SOLANA_NETWORK` | `"solana-devnet"` | `wrangler.jsonc` (Mainnet strictly blocked via `isMainnetMisconfigured`) |
| `X402_LIVE_SETTLEMENT_ENABLED` | `"false"` | `wrangler.jsonc` |
| `QUESTION_PRICE_USDC` | `0.20` USDC (`"200000"` atomic units, `6` decimals) | `src/worker/utils/constants.ts` |
| **CAIP-2 Network ID** | `solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1` | Imported from `@x402/svm` (`SOLANA_DEVNET_CAIP2`) |
| **Expected Genesis Hash** | `EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG` | `src/worker/utils/constants.ts` & `solanaDevnetRpc.ts` |
| **Devnet SPL USDC Mint** | `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU` | Official Circle Devnet USDC (`@x402/svm` `getDefaultAsset`) |
| **x402 Facilitator URL** | `https://x402.org/facilitator` | `DEFAULT_X402_FACILITATOR_URL` |
| **Configured Merchant Owner** | `Hr6JugdUpj98oxY92WoQMU5733iCp9qW2KvWCX78RTuH` | Public Devnet recipient in `wrangler.jsonc` (derived ATA: `u2uQuhHe2GZbySSnrFikeMjsjyRB4sMXrsy4AxbCAPu`) |

### What `DEMO` Mode Means in Practice
- **Zero risk of unintended charges:** Users and hackathon judges can test the entire prompt-to-briefing-to-audio experience immediately in any browser — with or without Phantom installed — and inspect genuine facilitator-backed HTTP `402` `PAYMENT-REQUIRED` quotes without signing or broadcasting transactions.
- **Unambiguous UI & API labeling:** `POST /api/x402/quote` returns `quoteSource: "LIVE_FACILITATOR"` alongside `runtimeMode: "DEMO"`, `settlementMode: "DISABLED"`, and `liveSettlementEnabled: false`, while the UI displays `QUOTE ONLY (DEMO LOCKED)` and `0.00 real USDC charged` on all demo receipts.
- **Not Mainnet-enabled:** PayPerAsk is scoped strictly to **Solana Devnet**. Any Mainnet cluster slug, Mainnet RPC URL, or Mainnet genesis hash (`5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp...`) is rejected server-side (`HTTP 400 SOLANA_MAINNET_DISALLOWED`) and client-side (`SolanaClusterValidationError`).

---

## 9. Technology Stack

| Category | Packages & Versions (`package.json`) | Role |
| :--- | :--- | :--- |
| **Frontend Framework** | `react` `^18.3.1`, `react-dom` `^18.3.1`, `react-router-dom` `^7.18.7`, `typescript` `~5.6.2` | Strict TypeScript SPA across `/`, `/app`, `/history`, and `/settings`. |
| **Design System & UI** | `tailwindcss` `^3.4.17`, `@fontsource-variable/geist`, `@fontsource-variable/geist-mono`, `lucide-react` | Deep-space violet studio theme, self-hosted variable fonts, and accessible interactive waveform controls. |
| **Edge Backend Runtime** | Cloudflare Workers, `wrangler` `^4.168.0`, `@cloudflare/workers-types`, `vite` `^6.0.5` | Unified serverless API + static SPA asset hosting. |
| **x402 V2 Protocol** | `@x402/core` `^2.32.0`, `@x402/svm` `^2.32.0`, `@x402/fetch` `^2.32.0` | Canonical V2 `exact` payment requirement building, header encoding/decoding, facilitator client, and settlement cache. |
| **Solana & Wallet Standard** | `@solana/kit` `^8.6.0`, `@solana-program/token` `^0.18.0`, `@solana-program/token-2022` `^0.20.1`, `@wallet-standard/app` `^1.1.1`, `@solana/wallet-standard-features` `^1.5.0` | RPC genesis/mint verification, ATA PDA derivation, wire transaction decoding, Ed25519 verification, and Phantom signing. |
| **AI & Neural Voice** | `@google/genai` `^3.6.1` (`gemini-3.5-flash-lite`), ElevenLabs REST API (`eleven_flash_v2_5`) | Structured executive briefings and low-latency MP3 speech synthesis. |

---

## 10. Project Structure

```text
payperask/
├── public/
│   └── favicon.svg
├── src/
│   ├── components/
│   │   ├── chat/                  # QuestionComposer.tsx, AnswerPanel.tsx
│   │   ├── common/                # BrandLogo.tsx, ModeBadge.tsx, QuickAskModal.tsx (Cmd/Ctrl+K)
│   │   ├── layout/                # AppShell.tsx, Navbar.tsx, Footer.tsx
│   │   ├── payment/               # PaymentStatusCard.tsx, WalletConnectButton.tsx
│   │   └── voice/                 # VoicePlayer.tsx, WaveformBars.tsx, MicRecorderSimulator.tsx
│   ├── data/
│   │   └── mockData.ts            # Voice profiles, starter prompts, seed DEMO transactions
│   ├── hooks/
│   │   ├── useAppContext.tsx      # Global settings, Phantom/Demo wallet state, backend probe, ledger
│   │   └── useVoiceAudition.ts    # Studio voice sample audition hook
│   ├── pages/
│   │   ├── Landing.tsx            # Hero, interactive briefing deck, 0.20 USDC calculator
│   │   ├── Workspace.tsx          # Main Studio (/app): quote -> gate -> answer + voice
│   │   ├── History.tsx            # Searchable/filterable LIVE & DEMO provenance ledger (/history)
│   │   └── Settings.tsx           # Runtime telemetry, wallet adapter, voice & playback settings (/settings)
│   ├── services/
│   │   ├── ai/                    # liveGeminiProvider.ts, mockAiProvider.ts
│   │   ├── api/                   # backendClient.ts (/api/config & /api/health probe)
│   │   ├── payments/              # x402ClientService.ts, phantomWalletClient.ts, solanaDevnetRpc.ts, mockPaymentProvider.ts
│   │   └── voice/                 # liveElevenLabsProvider.ts, mockVoiceProvider.ts, audioBlobCache.ts
│   ├── types/
│   │   └── index.ts               # Shared frontend/backend TypeScript domain contracts
│   ├── utils/                     # env.ts, format.ts, audioCue.ts
│   └── worker/
│       ├── index.ts               # Cloudflare Worker entrypoint, CORS & /api/* router
│       ├── middleware/            # rateLimit.ts, timeout.ts, validation.ts
│       ├── providers/             # solanaX402Provider.ts, solanaTxVerifier.ts, geminiProvider.ts, elevenLabsProvider.ts
│       ├── routes/                # ask.ts, x402.ts, config.ts, health.ts, devGeminiAsk.ts, devElevenLabsTts.ts
│       ├── services/              # providerRegistry.ts, interfaces.ts
│       ├── types/                 # WorkerEnv & API response schemas
│       └── utils/                 # constants.ts, envConfig.ts, errors.ts, http.ts (secret redaction)
├── tests/
│   ├── workerFoundation.test.ts   # Gemini, ElevenLabs, caching, rate limits, redaction & DEMO separation
│   ├── phase3aX402Solana.test.ts  # 18 scenarios: Phantom, RPC genesis/mint, x402 V2 headers, fail-closed
│   └── phase3bEndToEndPayment.test.ts # 13 scenarios: Ed25519/SPL verifier, replay/concurrency, E2E paid flow, quote telemetry
├── .env.example                   # Public VITE_* defaults + documented Worker secret names
├── package.json                   # Build, lint, test, dev & Wrangler scripts
├── tsconfig*.json                 # Strict TypeScript configs for SPA, Node, and Worker/Tests
├── vite.config.ts                 # Vite dev server & /api -> 127.0.0.1:8787 proxy
└── wrangler.jsonc                 # Cloudflare Worker config, SPA assets binding & safe Devnet vars
```

---

## 11. Getting Started

### Prerequisites
- **Node.js** `>= 20.0.0` (LTS recommended; Web Crypto Ed25519 support is used in the test suites)
- **npm** `>= 10.0.0`
- *(Optional)* **Phantom Wallet** browser extension switched to **Solana Devnet** for testing live Devnet wallet connection and balance inspection.

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/eayub006-source/payperask.git
cd payperask

# 2. Install exact locked dependencies
npm ci

# 3. (Optional) Copy frontend public environment defaults
cp .env.example .env
```

### Local Development

**Option A — Frontend SPA Only (`DEMO` Mode, zero API keys required):**
```bash
npm run dev
```
Opens Vite at `http://localhost:5173`. Simulated `DEMO` wallet, x402 quote flow, mock Gemini answers, and Web Audio harmonic previews work out of the box.

**Option B — Full Stack (Cloudflare Worker + SPA on Port `8787`):**
1. *(Optional)* Create a gitignored `.dev.vars` file in the repository root if you want to test live Gemini and ElevenLabs locally:
   ```dotenv
   GEMINI_API_KEY=<YOUR_GEMINI_API_KEY>
   ELEVENLABS_API_KEY=<YOUR_ELEVENLABS_API_KEY>
   ```
2. Build the SPA assets and start `wrangler dev`:
   ```bash
   npm run dev:worker
   ```
   This runs `vite build && wrangler dev --ip 0.0.0.0 --port 8787`, serving both the SPA and `/api/*` Worker endpoints on `http://localhost:8787` (or pair `npm run dev:worker` in one terminal with `npm run dev` on port `5173`, which proxies `/api` to `http://127.0.0.1:8787`).

### Supported `package.json` Scripts

| Command | Action |
| :--- | :--- |
| `npm run dev` | Starts Vite dev server (`--host 0.0.0.0`, port `5173`) with `/api` proxy to `127.0.0.1:8787`. |
| `npm run dev:worker` | Builds `dist/` and starts local Cloudflare Worker (`wrangler dev --ip 0.0.0.0 --port 8787`). |
| `npm run lint` | Runs strict TypeScript project-reference type checking (`tsc -b --force`). |
| `npm test` | Bundles and runs all three Node/Worker test suites via `esbuild` + `node`. |
| `npm run build` | Runs `tsc -b && vite build` to produce the production `dist/` bundle. |
| `npm run preview` | Serves the built `dist/` bundle locally via Vite preview (`port 4173`). |

---

## 12. Environment Configuration

### Public Client Variables (`.env` — Bundled by Vite)

> **Security Rule:** Never prefix `GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, facilitator tokens, or wallet keys with `VITE_`. Any `VITE_*` variable is embedded into client JavaScript.

| Variable | Default | Description |
| :--- | :--- | :--- |
| `VITE_RUNTIME_MODE` | `DEMO` | Initial client display mode (`src/utils/env.ts` locks the static default to `DEMO`; runtime capabilities are fetched from `GET /api/config`). |
| `VITE_API_BASE_PATH` | `/api` | Relative base path for Worker API calls. |
| `VITE_SOLANA_NETWORK` | `solana-devnet` | Target Solana cluster (`solana-devnet` enforced). |
| `VITE_SOLANA_RPC_URL` | `https://api.devnet.solana.com` | Public Solana Devnet RPC endpoint used for client balance/genesis checks. |
| `VITE_QUESTION_PRICE_USDC` | `0.20` | Display quote amount in USDC (`src/utils/format.ts`; authoritatively enforced server-side). |
| `VITE_BACKEND_PROXY_TARGET` | `http://127.0.0.1:8787` | Local Vite dev proxy target for `/api`. |

### Cloudflare Worker Runtime Variables (`wrangler.jsonc` / `.dev.vars`)

| Variable | Type | Default / Committed Value | Description |
| :--- | :--- | :--- | :--- |
| `PAYPERASK_MODE` | Plaintext `var` | `"DEMO"` | Worker runtime mode (`"LIVE"` requires `X402_LIVE_SETTLEMENT_ENABLED="true"`). |
| `SOLANA_NETWORK` | Plaintext `var` | `"solana-devnet"` | Locked to Solana Devnet; Mainnet values trigger fail-closed errors. |
| `X402_RECIPIENT_WALLET` | Plaintext `var` | `<DEVNET_MERCHANT_OWNER_PUBKEY>` | Public Solana Devnet merchant owner address (`ExactSvmScheme` derives its USDC ATA PDA). |
| `X402_LIVE_SETTLEMENT_ENABLED` | Plaintext `var` | `"false"` | Master settlement switch (`"false"` blocks live `/verify` and `/settle`). |
| `APP_ENV` | Optional `var` | Auto-detected from URL | Explicit environment label override (`production` \| `preview` \| `development`). |
| `X402_RECIPIENT_USDC_TOKEN_ACCOUNT` | Optional `var` | `undefined` | Fallback recipient binding checked by `resolveMerchantRecipientWallet()` if `X402_RECIPIENT_WALLET` is unset. |
| `QUESTION_PRICE_USDC` | Optional `var` | `"0.20"` | Server-enforced USDC price per question (`0.01–100.00`). |
| `SOLANA_RPC_URL` | Optional `var` | `"https://api.devnet.solana.com"` | Devnet HTTPS RPC endpoint (Mainnet URLs ignored/rejected). |
| `X402_FACILITATOR_URL` | Optional `var` | `"https://x402.org/facilitator"` | x402 V2 facilitator base URL. |
| `GEMINI_MODEL` | Optional `var` | `"gemini-3.5-flash-lite"` | Primary Gemini model ID (pins model and disables automatic fallback when set). |
| `GEMINI_API_VERSION` | Optional `var` | `"v1beta"` | Gemini API version (`v1` \| `v1beta` \| `v1alpha`). |
| `ELEVENLABS_MODEL` | Optional `var` | `"eleven_flash_v2_5"` | Primary ElevenLabs TTS model ID. |
| `ELEVENLABS_OUTPUT_FORMAT` | Optional `var` | `"mp3_44100_128"` | ElevenLabs MP3 output encoding. |

### Cloudflare Worker Secrets (`wrangler secret put` / `.dev.vars` ONLY)

| Secret Name | Required For | Provisioning Command |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Live Google Gemini briefings | `npx wrangler secret put GEMINI_API_KEY` |
| `ELEVENLABS_API_KEY` | Live ElevenLabs MP3 synthesis | `npx wrangler secret put ELEVENLABS_API_KEY` |
| `X402_FACILITATOR_API_KEY` | Optional authenticated facilitator endpoints | `npx wrangler secret put X402_FACILITATOR_API_KEY` |

---

## 13. Running Tests

Execute type-checking and the full automated test suite with:

```bash
npm run lint
npm test
```

### Executed Test Suites & Actual Coverage

All three test suites were executed and verified passing (`0` TypeScript errors, all assertions green):

1. **`tests/workerFoundation.test.ts` — Worker Foundation, Gemini, ElevenLabs & Security Suite**
   - **Secret Redaction:** Confirms `GEMINI_API_KEY` (`AIza...`, `AQ....`), `ELEVENLABS_API_KEY` (`sk_...`), `Authorization`, and `xi-api-key` values never leak in `/api/health`, `/api/config`, logs, or upstream `401/403/500` error payloads.
   - **Gemini Integration:** Verifies structured JSON output parsing, `gemini-3.5-flash-lite` `v1beta` endpoint wiring, `?verifyModels=1` catalog probe, automatic fallback (`gemini-3.1-flash-lite`) vs. pinned-model fail-fast, and `10 req/min` per-IP rate limiting.
   - **ElevenLabs Integration:** Verifies `eleven_flash_v2_5` synthesis, `404` / `402 paid_plan_required` voice fallbacks, `422` model fallback to `eleven_multilingual_v2`, `5 MiB` audio stream ceiling, SHA-256 isolate caching, `?verifyVoices=1` / `?testVoices=1` probes, and graceful fallback to `DEMO` audio if ElevenLabs fails after Gemini succeeds.

2. **`tests/phase3aX402Solana.test.ts` — 18 Scenarios: Wallet, Devnet RPC & x402 V2 Protocol**
   - **Wallet & RPC Validation (Scenarios 1–6):** Phantom missing detection, connection/rejection/disconnect events, Wallet Standard partial signing bridge, Mainnet RPC/genesis rejection, Devnet genesis hash match, `0 USDC` vs. funded multi-token-account summation, and 6-decimal mint check.
   - **x402 V2 Headers & Guards (Scenarios 7–15):** Facilitator `/supported` check, `PAYMENT-REQUIRED` SDK encoding/decoding (`200000` atomic units), legacy V1 `X-PAYMENT` header rejection (`400`), spoofed `paid: true` JSON body rejection (`402`), malformed/expired/wrong-mint/wrong-amount/wrong-recipient rejection, and facilitator timeout fail-closed (`503/504`) without invoking Gemini.
   - **Settlement & Preservation (Scenarios 16–18):** Verified settlement flow, replay rejection, and coexistence with `DEMO` mode + Gemini/ElevenLabs bridges.

3. **`tests/phase3bEndToEndPayment.test.ts` — 13 Scenarios: Cryptographic Verification, Concurrency & Telemetry**
   - **Independent Solana Transaction Verifier (Scenarios 1–6):** Merchant USDC ATA PDA derivation, invalid merchant Base58 fail-closed (`503`), 64-byte non-zero Base58 signature check, tampered Ed25519 signature bytes rejected *before* calling facilitator, missing customer signature rejected, `feePayer`-as-authority drain attempt rejected, wrong amount/decimals/mint/ATA rejected, and Mainnet CAIP-2 rejected.
   - **Replay & Concurrency Protection (Scenarios 7–9):** Settled payload digest replay blocked, settled `txSignature` reuse blocked, `Promise.all` concurrent duplicate requests settled at most once (`SettlementCache`), and failed/expired payments never invoke Gemini or ElevenLabs.
   - **Paid E2E Recovery, CAIP-2 Parity & Quote Telemetry (Scenarios 10–13):** Full paid `submitSignedX402Ask` + `liveVoiceReceiptToken` voice re-synthesis, `PostSettlementExecutionError` preserving confirmed on-chain `txSignature` if Gemini fails after settlement, `@x402/svm` 32-char CAIP-2 parity + `wrangler.jsonc` regression check, and unambiguous `quoteSource` / `runtimeMode` / `settlementMode` telemetry across disabled and enabled settlement states.

---

## 14. Deployment

PayPerAsk deploys as a single Cloudflare Worker with bundled static SPA assets (`wrangler.jsonc`).

```bash
# 1. Type-check and build the production SPA into ./dist
npm run build

# 2. Verify Worker bundle & bindings without deploying
npx wrangler deploy --dry-run

# 3. Provision server-only secrets (one-time per Cloudflare account/service; never deleted by deploys)
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put ELEVENLABS_API_KEY

# 4. Deploy to Cloudflare Workers
npx wrangler deploy
```

> **Important Wrangler Note on `vars`:** By default, `wrangler deploy` (and Cloudflare Workers Builds CI) runs with `--keep-vars=false`, which replaces plaintext Dashboard variables with the `"vars"` block in `wrangler.jsonc` while preserving all `Secret` bindings. Keep non-secret Devnet runtime defaults (`PAYPERASK_MODE`, `SOLANA_NETWORK`, `X402_RECIPIENT_WALLET`, `X402_LIVE_SETTLEMENT_ENABLED`) committed in `wrangler.jsonc` so CI deployments remain deterministic.

---

## 15. Security Considerations

- **Zero Client-Side Secret Exposure:** `GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, and `X402_FACILITATOR_API_KEY` exist only in Cloudflare Worker Secrets and are scrubbed from error diagnostics by `redactSecrets()` in `src/worker/utils/http.ts`.
- **Zero Private Key Handling:** PayPerAsk never requests, accepts, or stores wallet seed phrases or private keys. Merchant configuration uses only a public Solana recipient address (`X402_RECIPIENT_WALLET`), and customer authorization uses standard Phantom `solana:signTransaction` partial signing.
- **Untrusted Client Body:** Server routes (`POST /api/ask`, `POST /api/dev/gemini-ask`, `POST /api/dev/elevenlabs-tts`) ignore any client-supplied JSON payment flags (`paid: true`, `settled: true`).
- **Defense-in-Depth Settlement Lock:** While `X402_LIVE_SETTLEMENT_ENABLED="false"`, four independent layers block transaction execution: (1) disabled UI action button, (2) early guard in `Workspace.tsx` before `signX402DevnetPaymentHeader()`, (3) `providerRegistry.ts` `selectionMode !== 'live_ready'` gate, and (4) fail-closed `UnconfiguredProviderError` checks at the top of `verifyPayment()` and `settlePayment()`.
- **Bounded Cost & Abuse Controls:** Enforces `16 KiB` request payloads, `1,000`-char question limits, `1,536` max Gemini output tokens, `5 MiB` max TTS response size, `45s` request timeouts, and per-IP rate limits (`90/min` read, `30/min` write, `10/min` live Gemini, `20/min` live TTS).

---

## 16. Current Limitations & Future Roadmap

### Current Limitations
- **Live Settlement Intentionally Disabled in Production (`DEMO` Lock):** `X402_LIVE_SETTLEMENT_ENABLED` is `"false"` on the public deployment; `POST /api/ask` does not execute live USDC transfers unless explicitly enabled in a controlled Devnet test environment.
- **Solana Devnet Only:** Mainnet-Beta is blocked in both client and Worker code; PayPerAsk is not configured or audited for Mainnet value settlement.
- **Per-Isolate Memory Stores:** Rate-limit buckets, 30-minute TTS audio caches, `live_receipt` tokens, and settled SHA-256 payment replay digests live in Cloudflare Worker isolate memory rather than globally replicated Durable Objects or KV.
- **Browser-Local History & Simulated Dictation:** Transaction history (`localStorage`) is scoped to the user's browser profile, and the Studio microphone button (`Voice Input (Demo)`) simulates dictation using curated prompts rather than live speech-to-text.
- **Static Transaction Decompilation Scope:** `solanaTxVerifier.ts` rejects Address Lookup Table (ALT) compressed transactions because synchronous static instruction verification requires inline account keys.

### Future Roadmap
1. **Controlled Live Devnet Settlement Window:** Enable `X402_LIVE_SETTLEMENT_ENABLED="true"` + `PAYPERASK_MODE="LIVE"` in a dedicated staging Worker with a funded Phantom Devnet wallet to demonstrate live facilitator `/verify` + `/settle` receipts end-to-end.
2. **Global Replay & Receipt Persistence:** Migrate in-isolate replay digests, rate limiters, and `live_receipt` tokens to **Cloudflare Durable Objects** + **Cloudflare KV / D1** for cross-region consistency.
3. **Real Speech-to-Text Input:** Replace simulated microphone dictation with ElevenLabs Scribe / Web Speech API transcription.
4. **Streaming Audio Delivery:** Stream chunked ElevenLabs MP3 frames directly to `MediaSource` while Gemini finishes synthesis to reduce time-to-first-audio.

---

## 17. Acknowledgements

- **[x402 Protocol (`@x402/core`, `@x402/svm`)](https://x402.org)** for the open HTTP `402 Payment Required` V2 specification and Solana facilitator infrastructure.
- **[Solana (`@solana/kit`, Wallet Standard)](https://solana.com)** & **[Circle Devnet USDC](https://faucet.circle.com)** for fast, verifiable SPL token settlement primitives.
- **[Google Gemini API (`@google/genai`)](https://ai.google.dev)** for structured low-latency executive synthesis.
- **[ElevenLabs](https://elevenlabs.io)** for neural `eleven_flash_v2_5` voice generation.
- **[Cloudflare Workers](https://workers.cloudflare.com)** for unified global edge routing and static asset hosting.

---

## License

Released under the [MIT License](./LICENSE).
