import { TransactionRecord, VoiceProfile } from '../types';

export type PromptCategory = 'Protocol & Payments' | 'Economics' | 'Audio Architecture' | 'Security';

export interface CuratedPrompt {
  id: string;
  category: PromptCategory;
  label: string;
  question: string;
  voiceTranscriptSample: string;
}

export const VOICE_PROFILES: VoiceProfile[] = [
  {
    id: 'el_aria_studio',
    name: 'Aria',
    descriptor: 'Calm analytical executive briefing',
    accent: 'Neutral North American',
    tone: 'Measured · 195 Hz',
    cadenceHz: 195,
    providerLabel: 'ElevenLabs Flash v2.5 · Aria',
  },
  {
    id: 'el_marcus_brief',
    name: 'Marcus',
    descriptor: 'Low-register technical desk synthesis',
    accent: 'Transatlantic',
    tone: 'Direct · 142 Hz',
    cadenceHz: 142,
    providerLabel: 'ElevenLabs Flash v2.5 · Callum',
  },
  {
    id: 'el_claire_research',
    name: 'Claire',
    descriptor: 'Editorial research & policy narration',
    accent: 'British RP',
    tone: 'Composed · 215 Hz',
    cadenceHz: 215,
    providerLabel: 'ElevenLabs Flash v2.5 · Alice',
  },
  {
    id: 'el_devon_concise',
    name: 'Devon',
    descriptor: 'Brisk engineering & systems breakdown',
    accent: 'US West Coast',
    tone: 'Focused · 168 Hz',
    cadenceHz: 168,
    providerLabel: 'ElevenLabs Flash v2.5 · Eric',
  },
];

export const PROMPT_CATEGORIES: PromptCategory[] = [
  'Protocol & Payments',
  'Economics',
  'Audio Architecture',
  'Security',
];

export const CURATED_PROMPTS: CuratedPrompt[] = [
  {
    id: 'p_x402_stateless',
    category: 'Protocol & Payments',
    label: 'HTTP 402 stateless settlement',
    question:
      'How does HTTP 402 work with Solana x402 V2 to meter individual AI API requests without user accounts?',
    voiceTranscriptSample:
      'How does HTTP 402 work with Solana x402 V2 to meter individual AI API requests without user accounts?',
  },
  {
    id: 'p_x402_headers',
    category: 'Protocol & Payments',
    label: 'x402 V2 header lifecycle',
    question:
      'Walk through the exact request-challenge-retry lifecycle of x402 V2 PAYMENT-REQUIRED, PAYMENT-SIGNATURE, and PAYMENT-RESPONSE headers.',
    voiceTranscriptSample:
      'Walk through the exact request challenge retry lifecycle of x402 V2 payment required, payment signature, and payment response headers.',
  },
  {
    id: 'p_econ_break_even',
    category: 'Economics',
    label: '0.20 USDC vs. $20/mo subscriptions',
    question:
      'When does usage-based micropayment pricing outperform a $20/month AI subscription for infrequent power users?',
    voiceTranscriptSample:
      'When does usage-based micropayment pricing outperform a twenty dollar monthly AI subscription for infrequent power users?',
  },
  {
    id: 'p_econ_card_rails',
    category: 'Economics',
    label: 'Why card rails fail below $1',
    question:
      'Why do fixed interchange fees make $0.20 per-query metering impossible on traditional card networks without credit packs?',
    voiceTranscriptSample:
      'Why do fixed interchange fees make twenty cent per query metering impossible on traditional card networks without credit packs?',
  },
  {
    id: 'p_audio_latency',
    category: 'Audio Architecture',
    label: 'Sub-second Gemini + TTS pipeline',
    question:
      'What is the ideal end-to-end latency budget for combining Gemini inference with streaming ElevenLabs TTS?',
    voiceTranscriptSample:
      'What is the ideal end-to-end latency budget for combining Gemini inference with streaming ElevenLabs text to speech?',
  },
  {
    id: 'p_audio_cadence',
    category: 'Audio Architecture',
    label: 'Structuring prose for spoken clarity',
    question:
      'How should system prompts adapt written analytical answers so they sound natural and scannable when spoken aloud?',
    voiceTranscriptSample:
      'How should system prompts adapt written analytical answers so they sound natural and scannable when spoken aloud?',
  },
  {
    id: 'p_sec_replay',
    category: 'Security',
    label: 'Preventing SPL replay attacks',
    question:
      'Explain how SPL USDC transfer authorization prevents replay attacks in stateless pay-per-request backends.',
    voiceTranscriptSample:
      'Explain how SPL USDC transfer authorization prevents replay attacks in stateless pay-per-request backends.',
  },
  {
    id: 'p_sec_atomic',
    category: 'Security',
    label: 'Atomic failure & refund guarantees',
    question:
      'How should a pay-per-ask gateway protect users if upstream voice synthesis fails after wallet authorization?',
    voiceTranscriptSample:
      'How should a pay-per-ask gateway protect users if upstream voice synthesis fails after wallet authorization?',
  },
];

// Preserved export alias for backward compatibility across existing components
export const SAMPLE_PROMPTS = CURATED_PROMPTS.slice(0, 4);

export const INITIAL_DEMO_TRANSACTIONS: TransactionRecord[] = [
  {
    id: 'demo_tx_01',
    txHashPlaceholder: 'DEMO_5xK9mP8vQ2rL7nW4jT6cY1bH3zF8dR9sV2pA4eU',
    question:
      'How does HTTP 402 work with Solana x402 V2 to meter individual AI API requests without user accounts?',
    answerSummary:
      'The server responds with HTTP 402 Payment Required containing a signed quote payload; the client signs an SPL USDC authorization and retries with an X-PAYMENT header.',
    answerBody: [
      'In an x402 V2 request flow, an unauthenticated request to a protected inference endpoint initially returns an HTTP 402 Payment Required status along with structured payment parameters: price (0.20 USDC), SPL token mint, recipient vault, expiry timestamp, and a unique nonce.',
      'Instead of maintaining credit card ledgers or session cookies, the client wallet signs a bounded transfer authorization on Solana. The client resends the prompt with the signed payload attached in the X-PAYMENT header, allowing the Node.js verifier to settle and release Gemini + ElevenLabs execution atomically.',
    ],
    amountUsdc: 0.2,
    currency: 'USDC',
    status: 'DEMO_COMPLETED',
    createdAt: '2026-11-26T03:42:00.000Z',
    network: 'solana-devnet',
    voiceId: 'el_aria_studio',
    voiceName: 'Aria',
    durationSeconds: 26,
    mode: 'DEMO',
  },
  {
    id: 'demo_tx_02',
    txHashPlaceholder: 'DEMO_8nQ3wL6kZ9tM2xR5vC7bN1yJ4hG6fD3sP9qE2mK',
    question:
      'When does usage-based micropayment pricing outperform a $20/month AI subscription for infrequent power users?',
    answerSummary:
      'Users asking fewer than 100 high-intent questions per month save immediately at 0.20 USDC per query while retaining frontier model and voice synthesis quality.',
    answerBody: [
      'A standard $20/month AI subscription assumes habitual daily prompting. However, many researchers, executives, and developers use voice synthesis and deep synthesis episodically—often 15 to 45 high-value queries a month.',
      'At 0.20 USDC per question, 30 queries cost 6.00 USDC with zero recurring lock-in or idle subscription waste, while sub-cent Solana network fees keep unit margins viable for the operator.',
    ],
    amountUsdc: 0.2,
    currency: 'USDC',
    status: 'DEMO_COMPLETED',
    createdAt: '2026-11-25T19:15:00.000Z',
    network: 'solana-devnet',
    voiceId: 'el_marcus_brief',
    voiceName: 'Marcus',
    durationSeconds: 22,
    mode: 'DEMO',
  },
  {
    id: 'demo_tx_03',
    txHashPlaceholder: 'DEMO_2vB7cX4zL9pK1mN8qW3rT6yU5jH2gF4dS7aE9wQ',
    question:
      'Compare streaming chunked TTS versus full-response synthesis for technical explanations.',
    answerSummary:
      'Simulated timeout example showing how non-settled or cancelled x402 quotes fail safely without deducting funds.',
    amountUsdc: 0.2,
    currency: 'USDC',
    status: 'DEMO_FAILED',
    createdAt: '2026-11-24T14:08:00.000Z',
    network: 'solana-devnet',
    voiceId: 'el_claire_research',
    voiceName: 'Claire',
    durationSeconds: 0,
    mode: 'DEMO',
  },
];
