import { AIAnswerResult } from '../../types';
import { generateDemoId } from '../../utils/format';
import { AIAnswerService, GenerateAnswerInput } from './types';

interface CuratedKnowledgeEntry {
  keywords: string[];
  summary: string;
  bodyParagraphs: string[];
  keyTakeaways: string[];
}

const CURATED_KNOWLEDGE: CuratedKnowledgeEntry[] = [
  {
    keywords: ['x402', '402', 'protocol', 'header', 'meter', 'stateless'],
    summary:
      'HTTP 402 pairs natively with Solana x402 V2 by turning payment challenges into deterministic machine-readable headers, eliminating accounts, API keys, and prepaid balances.',
    bodyParagraphs: [
      'When your client submits a question to the backend, an unpaid call receives an HTTP 402 Payment Required challenge describing the exact 0.20 USDC obligation, recipient SPL token account, Solana Devnet cluster identifier, and short-lived cryptographic nonce.',
      'Your connected Solana wallet signs a scoped authorization payload. The client then replays the request with an X-PAYMENT header carrying that proof. Once the Node.js facilitator validates the payload, Gemini inference and ElevenLabs voice generation execute immediately in a single stateless cycle.',
      'Because settlement happens per request with sub-cent Solana network fees, users never lock funds in platform credits, and developers avoid storing recurring billing profiles.',
    ],
    keyTakeaways: [
      'Zero account registration: wallet signature acts as per-request authorization.',
      'Scoped replay protection via single-use quote IDs and short expiration windows.',
      'Backend holds Gemini and ElevenLabs secrets; client only submits x402 headers.',
    ],
  },
  {
    keywords: ['subscription', 'pricing', 'economics', 'usdc', '20', 'margin', 'cost'],
    summary:
      'At 0.20 USDC per question, pay-per-ask outperforms flat $20/month subscriptions for anyone asking fewer than 100 high-signal queries a month.',
    bodyParagraphs: [
      'Flat $20/month AI tiers rely on breakage—charging episodic users for capacity they rarely touch while throttling burst usage. Traditional card rails cannot price individual prompts at $0.20 because fixed $0.30 + 2.9% processor fees exceed the transaction value.',
      'Settling 0.20 USDC over Solana reduces payment overhead to fractions of a cent. That unlocks sustainable unit economics where a single payment covers frontier LLM reasoning plus neural voice synthesis without monthly lock-in.',
      'For researchers, founders, or mobile professionals who want crisp spoken briefings on demand, paying strictly per resolved question aligns price directly with delivered utility.',
    ],
    keyTakeaways: [
      'Break-even threshold sits at 100 questions/month compared to a $20 SaaS plan.',
      'Card rails fail under $1; Solana SPL USDC makes $0.20 micropayments viable.',
      'Transparent per-query metering prevents surprise renewals and idle seat waste.',
    ],
  },
  {
    keywords: ['latency', 'elevenlabs', 'voice', 'tts', 'streaming', 'gemini', 'audio'],
    summary:
      'Combining fast Gemini Flash/Pro token streaming with chunked ElevenLabs synthesis keeps time-to-first-audio under 1.2 seconds in production architectures.',
    bodyParagraphs: [
      'To make a spoken AI assistant feel responsive rather than batch-processed, the Node.js backend should stream sentences from Google Gemini as soon as the first punctuation boundary is reached rather than waiting for full completion.',
      'Each completed clause is piped into ElevenLabs streaming Text-to-Speech over WebSockets or chunked HTTP, allowing the browser audio buffer to begin playback while downstream paragraphs are still being synthesized.',
      'In this frontend foundation, the audio engine models realistic speech duration, waveform peaks, and playback controls locally so you can validate the end-to-end UX before connecting live API keys.',
    ],
    keyTakeaways: [
      'Sentence-boundary pipelining overlaps LLM generation with TTS synthesis.',
      'Server-side proxy keeps ElevenLabs and Gemini API keys off the client bundle.',
      'Replayable audio state ensures users never pay twice to re-listen to an answer.',
    ],
  },
  {
    keywords: ['replay', 'spl', 'devnet', 'solana', 'wallet', 'security', 'usdc'],
    summary:
      'Stateless pay-per-request backends prevent replay attacks by binding each x402 quote to a unique nonce, prompt hash, and strict expiration slot.',
    bodyParagraphs: [
      'A well-structured x402 V2 payment challenge hashes the normalized user question alongside a server-issued UUID and short validity window (typically 60 to 120 seconds) before requesting wallet authorization.',
      'When the backend receives the signed X-PAYMENT payload on Solana Devnet or Mainnet, it verifies that the quote nonce has not been consumed, confirms the recipient token account matches the service treasury, and checks signature validity before invoking paid AI upstream calls.',
      'If upstream AI or voice synthesis fails prior to delivery, the service can cleanly abort settlement or issue an idempotent retry token so the user is protected.',
    ],
    keyTakeaways: [
      'Bind quote nonces to prompt digests so proofs cannot be reused for new queries.',
      'Enforce short TTL windows on every 402 Payment Required challenge.',
      'Keep idempotency keys per quote so transient network drops do not double-charge.',
    ],
  },
];

function buildContextualDemoResponse(question: string): Omit<
  AIAnswerResult,
  'answerId' | 'question' | 'modelLabel' | 'latencyMs' | 'createdAt' | 'mode' | 'simulatedNotice'
> {
  const normalized = question.toLowerCase();
  const matched = CURATED_KNOWLEDGE.find((entry) =>
    entry.keywords.some((kw) => normalized.includes(kw))
  );

  if (matched) {
    return {
      summary: matched.summary,
      bodyParagraphs: matched.bodyParagraphs,
      keyTakeaways: matched.keyTakeaways,
    };
  }

  const trimmedQuestion = question.trim();
  return {
    summary: `Simulated structured briefing for "${trimmedQuestion.slice(0, 96)}${
      trimmedQuestion.length > 96 ? '...' : ''
    }" — demonstrating how PayPerAsk formats concise written and spoken responses.`,
    bodyParagraphs: [
      `In production, this prompt is dispatched to a Node.js endpoint gated by x402 V2 payment verification, where Google Gemini synthesizes a direct, citation-ready answer tailored for both reading and natural spoken delivery.`,
      `For your query—"${trimmedQuestion}"—a live Gemini model will prioritize high signal density: opening with a direct executive thesis, following with structured trade-offs or implementation steps, and stripping filler phrases that slow down audio comprehension.`,
      `This response is generated locally by the frontend DEMO provider so you can test the complete pay-per-question flow, audio waveform player, and transaction ledger without live API keys or real USDC transfers.`,
    ],
    keyTakeaways: [
      'Structured for dual consumption: scannable text plus natural spoken cadence.',
      'Gated behind a single 0.20 USDC simulated x402 authorization.',
      'Ready to swap MockGeminiAnswerProvider for your Node.js /api/ask endpoint.',
    ],
  };
}

export class MockGeminiAnswerProvider implements AIAnswerService {
  public readonly providerName = 'Google Gemini (Simulated Demo Provider)';

  async generateAnswer(input: GenerateAnswerInput): Promise<AIAnswerResult> {
    const start = performance.now();

    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(resolve, 950);
      if (input.signal) {
        input.signal.addEventListener(
          'abort',
          () => {
            window.clearTimeout(timer);
            reject(new DOMException('Answer generation aborted', 'AbortError'));
          },
          { once: true }
        );
      }
    });

    const content = buildContextualDemoResponse(input.question);
    const latencyMs = Math.round(performance.now() - start);

    return {
      answerId: generateDemoId('ans'),
      question: input.question.trim(),
      summary: content.summary,
      bodyParagraphs: content.bodyParagraphs,
      keyTakeaways: content.keyTakeaways,
      modelLabel: 'gemini-2.5-pro (DEMO)',
      latencyMs,
      createdAt: new Date().toISOString(),
      mode: 'DEMO',
      simulatedNotice:
        'DEMO mode: Simulated local response. Connect the Node.js Gemini backend to enable live AI inference.',
    };
  }
}
