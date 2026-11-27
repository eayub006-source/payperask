import { VOICE_PROFILES } from '../../data/mockData';
import { SynthesizedVoiceResult, VoiceProfile } from '../../types';
import { appConfig } from '../../utils/env';
import {
  getCachedClientVoiceResult,
  hydrateServerVoicePayload,
  ServerVoiceWirePayload,
} from './audioBlobCache';
import { SynthesizeVoiceInput, VoiceSynthesisService } from './types';

interface DevElevenLabsTtsResponse {
  requestId: string;
  voiceMode: 'LIVE';
  paymentMode: 'DEMO';
  paymentSimulated: boolean;
  voice: ServerVoiceWirePayload;
}

interface BackendApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
    requestId?: string;
  };
}

/**
 * Real Backend ElevenLabs Voice Synthesis Adapter (`POST /api/dev/elevenlabs-tts`).
 *
 * Security & Caching Guarantees:
 * - Never touches or embeds `ELEVENLABS_API_KEY` on the client.
 * - Checks the client-side `Blob` URL cache first so re-selecting an already-synthesized
 *   `(voiceId, transcript)` pair plays instantaneously with zero network or character cost.
 * - Requires simulated x402 authorization header (`X-PAYMENT`) and explicit bridge header,
 *   never claiming real cryptocurrency settlement occurred.
 * - Never fakes `LIVE` audio if the backend call fails; surfaces structured errors cleanly.
 */
export class LiveElevenLabsVoiceProvider implements VoiceSynthesisService {
  public readonly providerName = 'ElevenLabs Text-to-Speech API (Server-Side LIVE)';

  listVoices(): VoiceProfile[] {
    return VOICE_PROFILES;
  }

  getVoiceById(voiceId: string): VoiceProfile {
    return VOICE_PROFILES.find((voice) => voice.id === voiceId) ?? VOICE_PROFILES[0];
  }

  async synthesize(
    text: string,
    voiceId: string,
    signal?: AbortSignal
  ): Promise<SynthesizedVoiceResult> {
    return this.synthesizeSpeech({ text, voiceId, signal });
  }

  async synthesizeSpeech(input: SynthesizeVoiceInput): Promise<SynthesizedVoiceResult> {
    const isAudition = input.audition === true;
    const trimmed = isAudition
      ? 'PayPerAsk audio briefing ready on Solana x402.'
      : input.text.trim();

    const cached = getCachedClientVoiceResult(input.voiceId, trimmed);
    if (cached && cached.audioUrl) {
      return cached;
    }

    if (!isAudition && !input.paymentProof?.paymentProofHeader) {
      throw new Error(
        'Voice synthesis requires an active x402 authorization proof header.'
      );
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-PayPerAsk-Dev-AI-Bridge': 'phase2b-simulated-x402',
    };
    if (input.paymentProof?.paymentProofHeader) {
      headers['X-PAYMENT'] = input.paymentProof.paymentProofHeader;
    }

    const executeFetch = () =>
      fetch(`${appConfig.apiBasePath}/dev/elevenlabs-tts`, {
        method: 'POST',
        headers,
        body: JSON.stringify(
          isAudition
            ? { voiceId: input.voiceId, audition: true }
            : { text: trimmed, voiceId: input.voiceId }
        ),
        signal: input.signal,
      });

    let response: Response;
    try {
      response = await executeFetch();
    } catch (firstErr) {
      if (firstErr instanceof DOMException && firstErr.name === 'AbortError') {
        throw firstErr;
      }
      await new Promise((resolve) => window.setTimeout(resolve, 250));
      if (input.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      response = await executeFetch();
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
        // Ignore non-JSON gateway responses
      }

      const suffix =
        backendCode || requestId
          ? ` [${[backendCode, requestId ? `req:${requestId.slice(0, 8)}` : '']
              .filter(Boolean)
              .join(' · ')}]`
          : '';

      throw new Error(
        (backendMessage ||
          `ElevenLabs TTS backend request failed (HTTP ${response.status}).`) + suffix
      );
    }

    const payload = (await response.json()) as DevElevenLabsTtsResponse;
    if (!payload?.voice || typeof payload.voice.audioId !== 'string') {
      throw new Error('Backend returned an unexpected ElevenLabs TTS response payload.');
    }

    const hydrated = hydrateServerVoicePayload(payload.voice);
    if (hydrated.mode !== 'LIVE' || !hydrated.audioUrl) {
      throw new Error('ElevenLabs backend did not return playable audio bytes.');
    }

    return hydrated;
  }
}
