import { AIAnswerResult } from '../../types';
import { appConfig } from '../../utils/env';
import {
  hydrateServerVoicePayload,
  ServerVoiceWirePayload,
} from '../voice/audioBlobCache';
import { AIAnswerService, GenerateAnswerInput } from './types';

interface DevGeminiBridgeResponse {
  requestId: string;
  aiMode: 'LIVE';
  voiceMode?: 'LIVE' | 'DEMO';
  paymentMode: 'DEMO';
  paymentSimulated: boolean;
  answer: AIAnswerResult;
  voice?: ServerVoiceWirePayload;
  voiceWarning?: {
    code: string;
    message: string;
  };
}

interface BackendApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
    requestId?: string;
    details?: {
      upstreamStatus?: number;
      upstreamStatusText?: string;
      upstreamReason?: string;
      model?: string;
      apiVersion?: string;
    };
  };
}

/**
 * Real Backend Google Gemini Answer Adapter (`POST /api/dev/gemini-ask`).
 *
 * Security & Separation Guarantees:
 * - Never touches or embeds `GEMINI_API_KEY` on the client.
 * - Requires an explicit simulated x402 authorization header (`X-PAYMENT`) and explicit
 *   `X-PayPerAsk-Dev-AI-Bridge` header — preserving the payment-gated architecture without
 *   claiming real cryptocurrency settlement occurred.
 * - Never silently falls back to fake/demo answers on failure; surfaces real API errors clearly.
 */
export class LiveGeminiAnswerProvider implements AIAnswerService {
  public readonly providerName = 'Google Gemini API (Server-Side LIVE)';

  async generateAnswer(input: GenerateAnswerInput): Promise<AIAnswerResult> {
    const executeFetch = () =>
      fetch(`${appConfig.apiBasePath}/dev/gemini-ask`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-PAYMENT': input.paymentProof.paymentProofHeader,
          'X-PayPerAsk-Dev-AI-Bridge': 'phase2b-simulated-x402',
        },
        body: JSON.stringify({
          question: input.question.trim(),
          ...(input.voiceId ? { voiceId: input.voiceId } : {}),
        }),
        signal: input.signal,
      });

    let response: Response;
    try {
      response = await executeFetch();
    } catch (firstErr) {
      if (firstErr instanceof DOMException && firstErr.name === 'AbortError') {
        throw firstErr;
      }
      // Retry once after a brief backoff on transient Cloudflare edge / HTTP/2 socket drops ("Failed to fetch")
      await new Promise((resolve) => window.setTimeout(resolve, 350));
      if (input.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      try {
        response = await executeFetch();
      } catch (secondErr) {
        if (secondErr instanceof DOMException && secondErr.name === 'AbortError') {
          throw secondErr;
        }
        throw new Error(
          'Network connection to Cloudflare Worker (/api/dev/gemini-ask) was interrupted before response headers arrived. Please click Retry Briefing.'
        );
      }
    }

    if (!response.ok) {
      let backendMessage: string | undefined;
      let backendCode: string | undefined;
      let requestId: string | undefined;
      try {
        const errPayload = (await response.json()) as BackendApiErrorPayload;
        backendMessage = errPayload.error?.message;
        backendCode = errPayload.error?.code;
        requestId = errPayload.error?.requestId;
      } catch {
        // Ignore non-JSON upstream gateway errors
      }

      const suffix =
        backendCode || requestId
          ? ` [${[backendCode, requestId ? `req:${requestId.slice(0, 8)}` : '']
              .filter(Boolean)
              .join(' · ')}]`
          : '';

      throw new Error(
        (backendMessage ||
          `Google Gemini backend request failed (HTTP ${response.status}).`) + suffix
      );
    }

    const payload = (await response.json()) as DevGeminiBridgeResponse;
    if (!payload?.answer || typeof payload.answer.summary !== 'string') {
      throw new Error('Backend returned an unexpected Gemini response format.');
    }

    const bundledVoice = payload.voice
      ? hydrateServerVoicePayload(payload.voice)
      : undefined;

    return {
      ...payload.answer,
      mode: 'LIVE',
      ...(bundledVoice ? { bundledVoice } : {}),
      ...(payload.voiceWarning ? { voiceWarning: payload.voiceWarning } : {}),
    };
  }
}
