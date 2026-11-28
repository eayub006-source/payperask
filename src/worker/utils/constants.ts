import { SOLANA_DEVNET_CAIP2, SOLANA_MAINNET_CAIP2 } from '@x402/svm';
import type { Caip2SolanaNetwork, SolanaClusterSlug } from '../types';

export const APPLICATION_NAME = 'PayPerAsk';
export const APPLICATION_VERSION = '0.5.0-phase3a-solana-x402-v2';

export const DEFAULT_QUESTION_PRICE_USDC = 0.2;
export const USDC_DECIMALS = 6;

/**
 * Verified Google Gemini Developer API model configuration (Nov 2026):
 * - Per official Google AI Studio documentation (`ai.google.dev/gemini-api/docs/deprecations`),
 *   `gemini-2.5-flash` is deprecated and API access to 2.5 models is restricted to legacy projects
 *   that previously called them (new AI Studio projects/keys receive HTTP 404 NOT_FOUND on `v1beta`),
 *   with automatic routing to `gemini-3.5-flash-lite` effective December 1, 2026.
 * - `gemini-3.5-flash-lite` is Google's official GA migration replacement (`v1beta` `generateContent`
 *   + `responseMimeType: 'application/json'` + `responseSchema`, default `minimal` thinking level).
 * - Ordered fallback candidates are retained only if a specific key/project lacks the primary SKU
 *   and `GEMINI_MODEL` is not explicitly pinned via environment variable.
 */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const DEFAULT_GEMINI_FALLBACK_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.6-flash',
] as const;
export const DEFAULT_GEMINI_API_VERSION = 'v1beta';

/**
 * Official ElevenLabs Text-to-Speech API configuration (`https://api.elevenlabs.io/v1/text-to-speech/{voice_id}`).
 * - `eleven_flash_v2_5` provides ultra-low ~100ms latency across 32 languages at 50% lower character cost,
 *   keeping combined Gemini + ElevenLabs synthesis comfortably inside the Worker execution budget.
 * - Falls back to `eleven_multilingual_v2` if an account/voice rejects the primary model.
 */
export const DEFAULT_ELEVENLABS_BASE_URL = 'https://api.elevenlabs.io';
export const DEFAULT_ELEVENLABS_MODEL = 'eleven_flash_v2_5';
export const DEFAULT_ELEVENLABS_FALLBACK_MODEL = 'eleven_multilingual_v2';
export const DEFAULT_ELEVENLABS_OUTPUT_FORMAT = 'mp3_44100_128';

/**
 * Short fixed studio audition sentence (shared across all four voices to verify intelligibility
 * and keep character cost minimal — 49 chars, cached per isolate + browser Blob URL).
 */
export const VOICE_AUDITION_SAMPLE_TEXT =
  'PayPerAsk audio briefing ready on Solana x402.';

/**
 * Canonical mapping from PayPerAsk Studio Voice Profile IDs (`Aria`, `Marcus`, `Claire`, `Devon`)
 * to official ElevenLabs premade voice IDs, with ordered fallback voice IDs (including both current
 * premade voices and official ElevenLabs Infinity replacements) if a specific voice ID is retired,
 * plan-restricted (`402 paid_plan_required` / `free_users_not_allowed`), or `404` on the workspace.
 */
export const ELEVENLABS_VOICE_MAPPING: Record<
  string,
  {
    primaryVoiceId: string;
    elevenLabsName: string;
    fallbackVoiceIds: readonly string[];
  }
> = {
  el_aria_studio: {
    primaryVoiceId: '9BWtsMINqrJLrRacOk9x', // Aria (Neutral North American · Informative/Executive)
    elevenLabsName: 'Aria',
    fallbackVoiceIds: [
      'EXAVITQu4vr4xnSDxMaL', // Sarah (Premade North American female)
      'FGY2WhTYpPnrIDTdsKH5', // Laura (Premade North American female)
      'WQP7cQUF5aAS6Axh5yaa', // Elara - Crisp Pro Narrator (Infinity replacement)
    ],
  },
  el_marcus_brief: {
    primaryVoiceId: 'N2lVS1w4EtoT3dr4eOWO', // Callum (Transatlantic · Low-register analytical)
    elevenLabsName: 'Callum',
    fallbackVoiceIds: [
      'JBFqnCBsd6RMkjVDRZzb', // George (Premade British/Transatlantic baritone)
      'onwK4e9ZLuTAKqWW03F9', // Daniel (Premade authoritative anchor)
      'nPczCjzI2devNBz1zQrb', // Brian (Premade deep baritone)
    ],
  },
  el_claire_research: {
    primaryVoiceId: 'Xb7hH8MSUJpSbSDYk0k2', // Alice (British RP · Editorial & policy narration)
    elevenLabsName: 'Alice',
    fallbackVoiceIds: [
      'pFZP5JQG7iQjIQuC4Bku', // Lily (Premade British female)
      'EXAVITQu4vr4xnSDxMaL', // Sarah (Premade calm female)
      'BFd5oBc2DDna33pSi4Gf', // Alicia - Polished Global Anchor (Infinity replacement)
    ],
  },
  el_devon_concise: {
    primaryVoiceId: 'cjVigY5qzO86Huf0OWal', // Eric (North American · Focused conversational/systems)
    elevenLabsName: 'Eric',
    fallbackVoiceIds: [
      'CwhRBWXzGAHq8TQ4Fs17', // Roger (Premade American male)
      'iP95p4xoKVk53GoZ742B', // Chris (Premade American male)
      'nPczCjzI2devNBz1zQrb', // Brian (Premade American male)
    ],
  },
};

/**
 * CAIP-2 chain identifiers for Solana x402 V2 `exact` payment scheme,
 * imported directly from official `@x402/svm` constants (`solana:<first_32_chars_of_genesis_hash>`).
 */
export const SOLANA_CAIP2_BY_CLUSTER: Record<SolanaClusterSlug, Caip2SolanaNetwork> = {
  'solana-devnet': SOLANA_DEVNET_CAIP2,
  'solana-mainnet-beta': SOLANA_MAINNET_CAIP2,
};

/**
 * Full 32-byte base58 genesis hashes returned by Solana RPC `getGenesisHash`.
 * Per Solana x402 V2 specification, CAIP-2 truncates the genesis hash to 32 chars
 * (`EtWTRABZaYq6iMfeYKouRu166VU2xqa1`), whereas `getGenesisHash` returns the full 44-char digest.
 */
export const SOLANA_DEVNET_GENESIS_HASH = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
export const SOLANA_MAINNET_GENESIS_HASH = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
export const DEFAULT_SOLANA_DEVNET_RPC_URL = 'https://api.devnet.solana.com';
export const DEFAULT_X402_FACILITATOR_URL = 'https://x402.org/facilitator';

/**
 * Standard HTTP transport header names for x402 V2 (`@x402/core/http`).
 */
export const X402_V2_HEADERS = {
  PAYMENT_REQUIRED: 'PAYMENT-REQUIRED',
  PAYMENT_SIGNATURE: 'PAYMENT-SIGNATURE',
  PAYMENT_RESPONSE: 'PAYMENT-RESPONSE',
} as const;

/**
 * Official Circle SPL USDC Mint on Solana Devnet (verified via `@x402/svm` `getDefaultAsset`
 * and on-chain SPL Mint metadata: 6 decimals, SPL Token program `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`).
 */
export const SOLANA_DEVNET_USDC_MINT = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU';
export const DEMO_PLACEHOLDER_TREASURY = 'Pay402VaultDemo11111111111111111111111111111';
/** Valid Devnet recipient owner address used for safe Phase 3A quote/signing previews when no vault env is set */
export const DEVNET_SANDBOX_RECIPIENT_OWNER = 'CKPKJWNdJEqa81x7CkZ14BVPiY6y16Sxs7owznqtWYp5';

export const SUPPORTED_WALLETS = ['Phantom', 'Solflare', 'Backpack'] as const;

/**
 * Request, token, & security guardrails.
 */
export const SECURITY_LIMITS = {
  MIN_QUESTION_LENGTH: 8,
  MAX_QUESTION_LENGTH: 1000,
  MAX_INPUT_TOKEN_BUDGET_CHARS: 1000, // ~250 input tokens max per question
  MAX_OUTPUT_TOKENS: 1536, // Sufficient budget for minimal thinking + structured JSON summary + 3 paragraphs + 3 takeaways
  GEMINI_THINKING_LEVEL: 'MINIMAL', // Minimal thinking on Gemini 3.x Flash-Lite so output budget goes to structured JSON
  GEMINI_TIMEOUT_MS: 20_000,
  GEMINI_MODELS_PROBE_TIMEOUT_MS: 10_000,
  GEMINI_MODELS_CACHE_TTL_MS: 60_000,
  MAX_VOICE_TEXT_LENGTH: 4000,
  MIN_VOICE_TEXT_LENGTH: 4,
  ELEVENLABS_TIMEOUT_MS: 18_000,
  ELEVENLABS_VOICES_PROBE_TIMEOUT_MS: 8_000,
  ELEVENLABS_VOICES_CACHE_TTL_MS: 60_000,
  ELEVENLABS_AUDIO_CACHE_MAX_ENTRIES: 32,
  ELEVENLABS_AUDIO_CACHE_TTL_MS: 30 * 60_000, // 30 min isolate cache
  MAX_AUDIO_RESPONSE_BYTES: 5 * 1024 * 1024, // 5 MiB hard ceiling on upstream TTS audio binary
  MAX_REQUEST_BODY_BYTES: 16 * 1024, // 16 KiB max JSON payload
  REQUEST_TIMEOUT_MS: 45_000, // Combined Gemini (up to 20s) + ElevenLabs TTS (up to 18s) execution budget
  QUOTE_TTL_SECONDS: 120,
  RATE_LIMIT_WINDOW_MS: 60_000,
  RATE_LIMIT_MAX_READ_REQUESTS: 90,
  RATE_LIMIT_MAX_WRITE_REQUESTS: 30,
  RATE_LIMIT_MAX_LIVE_GEMINI_REQUESTS: 10, // Tighter per-IP cap for live Gemini calls
  RATE_LIMIT_MAX_LIVE_TTS_REQUESTS: 20, // Per-IP cap for live ElevenLabs TTS + voice auditions
} as const;
