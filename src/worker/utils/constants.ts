import type { Caip2SolanaNetwork, SolanaClusterSlug } from '../types';

export const APPLICATION_NAME = 'PayPerAsk';
export const APPLICATION_VERSION = '0.4.0-phase2c-elevenlabs';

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
 * Canonical mapping from PayPerAsk Studio Voice Profile IDs (`Aria`, `Marcus`, `Claire`, `Devon`)
 * to official ElevenLabs premade voice IDs, with ordered fallback voice IDs if a specific premade
 * voice is unavailable on a given ElevenLabs workspace.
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
    fallbackVoiceIds: ['EXAVITQu4vr4xnSDxMaL', 'FGY2WhTYpPnrIDTdsKH5'], // Sarah, Laura
  },
  el_marcus_brief: {
    primaryVoiceId: 'N2lVS1w4EtoT3dr4eOWO', // Callum (Transatlantic · Low-register analytical)
    elevenLabsName: 'Callum',
    fallbackVoiceIds: ['JBFqnCBsd6RMkjVDRZzb', 'nPczCjzI2devNBz1zQrb'], // George, Brian
  },
  el_claire_research: {
    primaryVoiceId: 'Xb7hH8MSUJpSbSDYk0k2', // Alice (British RP · Editorial & policy narration)
    elevenLabsName: 'Alice',
    fallbackVoiceIds: ['pFZP5JQG7iQjIQuC4Bku', 'EXAVITQu4vr4xnSDxMaL'], // Lily, Sarah
  },
  el_devon_concise: {
    primaryVoiceId: 'cjVigY5qzO86Huf0OWal', // Eric (North American · Focused conversational/systems)
    elevenLabsName: 'Eric',
    fallbackVoiceIds: ['CwhRBWXzGAHq8TQ4Fs17', 'nPczCjzI2devNBz1zQrb'], // Roger, Brian
  },
};

/**
 * CAIP-2 chain identifiers for Solana x402 V2 `exact` payment scheme.
 */
export const SOLANA_CAIP2_BY_CLUSTER: Record<SolanaClusterSlug, Caip2SolanaNetwork> = {
  'solana-devnet': 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1',
  'solana-mainnet-beta': 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
};

/**
 * Official Circle SPL USDC Mint on Solana Devnet.
 */
export const SOLANA_DEVNET_USDC_MINT = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU';
export const DEMO_PLACEHOLDER_TREASURY = 'Pay402VaultDemo11111111111111111111111111111';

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
  ELEVENLABS_AUDIO_CACHE_MAX_ENTRIES: 24,
  ELEVENLABS_AUDIO_CACHE_TTL_MS: 15 * 60_000, // 15 min isolate cache
  MAX_AUDIO_RESPONSE_BYTES: 5 * 1024 * 1024, // 5 MiB hard ceiling on upstream TTS audio binary
  MAX_REQUEST_BODY_BYTES: 16 * 1024, // 16 KiB max JSON payload
  REQUEST_TIMEOUT_MS: 30_000, // Combined Gemini + ElevenLabs execution budget
  QUOTE_TTL_SECONDS: 120,
  RATE_LIMIT_WINDOW_MS: 60_000,
  RATE_LIMIT_MAX_READ_REQUESTS: 90,
  RATE_LIMIT_MAX_WRITE_REQUESTS: 20,
  RATE_LIMIT_MAX_LIVE_GEMINI_REQUESTS: 10, // Tighter per-IP cap for live Gemini calls
  RATE_LIMIT_MAX_LIVE_TTS_REQUESTS: 12, // Tighter per-IP cap for live ElevenLabs TTS calls
} as const;
