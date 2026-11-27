import type { Caip2SolanaNetwork, SolanaClusterSlug } from '../types';

export const APPLICATION_NAME = 'PayPerAsk';
export const APPLICATION_VERSION = '0.3.1-phase2b-fix';

export const DEFAULT_QUESTION_PRICE_USDC = 0.2;
export const USDC_DECIMALS = 6;
export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
export const DEFAULT_GEMINI_API_VERSION = 'v1beta';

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
  MAX_OUTPUT_TOKENS: 1536, // Sufficient budget for structured JSON summary + 3 paragraphs + 3 takeaways
  GEMINI_THINKING_BUDGET: 0, // Disable thinking tokens on gemini-2.5-flash so output budget goes 100% to JSON
  GEMINI_TIMEOUT_MS: 20_000,
  MAX_VOICE_TEXT_LENGTH: 4000,
  MAX_REQUEST_BODY_BYTES: 16 * 1024, // 16 KiB max JSON payload
  REQUEST_TIMEOUT_MS: 25_000,
  QUOTE_TTL_SECONDS: 120,
  RATE_LIMIT_WINDOW_MS: 60_000,
  RATE_LIMIT_MAX_READ_REQUESTS: 90,
  RATE_LIMIT_MAX_WRITE_REQUESTS: 20,
  RATE_LIMIT_MAX_LIVE_GEMINI_REQUESTS: 10, // Tighter per-IP cap for live Gemini calls
} as const;
