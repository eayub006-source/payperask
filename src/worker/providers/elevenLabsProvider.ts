import { VOICE_PROFILES } from '../../data/mockData';
import type {
  SynthesizeVoiceOptions,
  VoiceSynthesisService,
} from '../services/interfaces';
import type {
  ElevenLabsVoiceCatalogSnapshot,
  ProviderSelectionMode,
  ServerVoiceSynthesisOutput,
} from '../types';
import {
  DEFAULT_ELEVENLABS_BASE_URL,
  DEFAULT_ELEVENLABS_FALLBACK_MODEL,
  DEFAULT_ELEVENLABS_MODEL,
  DEFAULT_ELEVENLABS_OUTPUT_FORMAT,
  ELEVENLABS_VOICE_MAPPING,
  SECURITY_LIMITS,
} from '../utils/constants';
import { hasNonEmptySecret } from '../utils/envConfig';
import { HttpError } from '../utils/errors';
import { createRequestId, sha256Hex } from '../utils/http';

export function computeDeterministicPeaks(seedInput: string, count = 48): number[] {
  const peaks: number[] = [];
  let seed = 2166136261;
  for (let i = 0; i < seedInput.length; i += 1) {
    seed ^= seedInput.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  for (let i = 0; i < count; i += 1) {
    const x = Math.sin((seed % 997) + i * 0.63) * 0.5 + 0.5;
    const envelope = Math.sin((i / (count - 1)) * Math.PI);
    const value = Math.min(0.96, Math.max(0.18, x * 0.68 + envelope * 0.32));
    peaks.push(Number(value.toFixed(2)));
  }
  return peaks;
}

/**
 * Derives visual waveform envelope bars directly from MP3 audio frame bytes so the studio
 * waveform visualizer reflects the actual generated audio envelope.
 */
export function computeWaveformPeaksFromAudioBytes(bytes: Uint8Array, count = 48): number[] {
  if (bytes.byteLength < count * 4) {
    return computeDeterministicPeaks(`bytes:${bytes.byteLength}`, count);
  }

  const peaks: number[] = [];
  const blockSize = Math.max(1, Math.floor(bytes.byteLength / count));

  for (let i = 0; i < count; i += 1) {
    const start = i * blockSize;
    const end = Math.min(bytes.byteLength, start + blockSize);
    const stride = Math.max(1, Math.floor((end - start) / 64));
    let acc = 0;
    let samples = 0;
    for (let p = start; p < end; p += stride) {
      acc += Math.abs(bytes[p] - 128);
      samples += 1;
    }
    const avgDeviation = samples > 0 ? acc / samples / 128 : 0.4;
    const windowEnvelope = 0.72 + 0.28 * Math.sin((i / Math.max(1, count - 1)) * Math.PI);
    const normalized = Math.min(0.96, Math.max(0.2, (0.28 + avgDeviation * 0.95) * windowEnvelope));
    peaks.push(Number(normalized.toFixed(2)));
  }

  return peaks;
}

/**
 * Encodes an `ArrayBuffer` / `Uint8Array` into standard base64 safely in Cloudflare Workers
 * without call-stack overflow on multi-hundred-KB MP3 buffers.
 */
export function encodeBytesToBase64(bytes: Uint8Array): string {
  const CHUNK_SIZE = 0x8000; // 32 KiB chunks
  let binary = '';
  for (let offset = 0; offset < bytes.byteLength; offset += CHUNK_SIZE) {
    const slice = bytes.subarray(offset, Math.min(bytes.byteLength, offset + CHUNK_SIZE));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Estimates MP3 playback duration in seconds from CBR bitrate (`mp3_44100_128` -> 128 kbps = 16,000 B/s)
 * with word-cadence sanity bounds when tiny test fixtures are used.
 */
export function estimateMp3DurationSeconds(
  byteLength: number,
  outputFormat: string,
  speechText: string
): number {
  const bitrateMatch = outputFormat.match(/_(\d+)$/);
  const kbps = bitrateMatch ? Number(bitrateMatch[1]) : 128;
  const bytesPerSecond = kbps > 0 ? (kbps * 1000) / 8 : 16_000;

  if (byteLength >= 4096) {
    return Math.max(1, Math.round(byteLength / bytesPerSecond));
  }

  const wordCount = speechText.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(2, Math.round(wordCount / 2.6));
}

/**
 * Strips any potential ElevenLabs (`sk_...`) or Google API keys, `xi-api-key` headers,
 * or bearer tokens from logs and upstream error messages.
 */
export function redactElevenLabsSecrets(input: string, knownSecret?: string): string {
  let out = input;
  if (knownSecret && knownSecret.length >= 6) {
    out = out.split(knownSecret).join('[REDACTED_KEY]');
  }
  return out
    .replace(/\bsk_[0-9A-Za-z\-_]{16,}/g, '[REDACTED_ELEVENLABS_KEY]')
    .replace(/AIza[0-9A-Za-z\-_]{16,}/g, '[REDACTED_GOOGLE_KEY]')
    .replace(/AQ\.[0-9A-Za-z\-_.]{16,}/g, '[REDACTED_GOOGLE_KEY]')
    .replace(/(xi-api-key\s*[=:]\s*)[^\s,"'}]+/gi, '$1[REDACTED]')
    .replace(/(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi, '$1[REDACTED]');
}

/**
 * Resolves a PayPerAsk studio voice profile (`el_aria_studio`, `el_marcus_brief`,
 * `el_claire_research`, `el_devon_concise`) to an ordered list of valid ElevenLabs voice IDs.
 */
export function resolveElevenLabsVoiceCandidates(voiceProfileId: string): {
  profile: (typeof VOICE_PROFILES)[number];
  candidateVoiceIds: string[];
} {
  const profile =
    VOICE_PROFILES.find((v) => v.id === voiceProfileId) ?? VOICE_PROFILES[0];
  const mapping =
    ELEVENLABS_VOICE_MAPPING[profile.id] ?? ELEVENLABS_VOICE_MAPPING.el_aria_studio;

  const candidateVoiceIds = Array.from(
    new Set([mapping.primaryVoiceId, ...mapping.fallbackVoiceIds])
  );

  return {
    profile,
    candidateVoiceIds,
  };
}

/**
 * Explicit DEMO Voice Synthesis Provider (server-side counterpart).
 * Clearly marked `mode: 'DEMO'` — never pretends to return real ElevenLabs neural audio.
 */
export class DemoServerVoiceProvider implements VoiceSynthesisService {
  public readonly providerId = 'demo-elevenlabs-simulator';
  public readonly selectionMode: ProviderSelectionMode = 'demo';

  async synthesize(
    text: string,
    voiceId: string,
    _options?: SynthesizeVoiceOptions
  ): Promise<ServerVoiceSynthesisOutput> {
    const trimmed = text.trim();
    if (!trimmed) {
      throw new HttpError(400, 'EMPTY_SPEECH_TEXT', 'Speech synthesis text cannot be empty.');
    }
    if (trimmed.length > SECURITY_LIMITS.MAX_VOICE_TEXT_LENGTH) {
      throw new HttpError(
        400,
        'SPEECH_TEXT_TOO_LONG',
        `Speech synthesis text cannot exceed ${SECURITY_LIMITS.MAX_VOICE_TEXT_LENGTH} characters.`
      );
    }

    const voice = VOICE_PROFILES.find((v) => v.id === voiceId) ?? VOICE_PROFILES[0];
    const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
    const durationSeconds = Math.max(14, Math.min(48, Math.round(wordCount / 2.6)));

    return {
      audioId: `demo_tts_${createRequestId().slice(0, 12)}`,
      voiceId: voice.id,
      voiceName: voice.name,
      durationSeconds,
      waveformPeaks: computeDeterministicPeaks(`${voice.id}:${trimmed}`),
      transcript: trimmed,
      mode: 'DEMO',
      simulatedNotice:
        'SIMULATED DEMO AUDIO // Deterministic waveform envelope only. Configure ELEVENLABS_API_KEY in Cloudflare Worker secrets for live neural speech.',
    };
  }
}

export interface ElevenLabsProviderConfig {
  apiKey?: string;
  modelId?: string;
  explicitModelPinned?: boolean;
  outputFormat?: string;
  baseUrl?: string;
  fetchOverride?: typeof fetch;
}

interface CachedSynthesisEntry {
  expiresAtMs: number;
  output: ServerVoiceSynthesisOutput;
}

const serverAudioCache = new Map<string, CachedSynthesisEntry>();

export function resetElevenLabsAudioCacheForTests(): void {
  serverAudioCache.clear();
  cachedVoicesProbe = null;
}

function getCachedSynthesis(cacheKey: string, nowMs = Date.now()): ServerVoiceSynthesisOutput | null {
  const entry = serverAudioCache.get(cacheKey);
  if (!entry) return null;
  if (entry.expiresAtMs <= nowMs) {
    serverAudioCache.delete(cacheKey);
    return null;
  }
  // Refresh LRU order
  serverAudioCache.delete(cacheKey);
  serverAudioCache.set(cacheKey, entry);
  return {
    ...entry.output,
    cached: true,
  };
}

function setCachedSynthesis(
  cacheKey: string,
  output: ServerVoiceSynthesisOutput,
  nowMs = Date.now()
): void {
  if (serverAudioCache.size >= SECURITY_LIMITS.ELEVENLABS_AUDIO_CACHE_MAX_ENTRIES) {
    const oldestKey = serverAudioCache.keys().next().value;
    if (oldestKey !== undefined) {
      serverAudioCache.delete(oldestKey);
    }
  }
  serverAudioCache.set(cacheKey, {
    expiresAtMs: nowMs + SECURITY_LIMITS.ELEVENLABS_AUDIO_CACHE_TTL_MS,
    output: { ...output, cached: false },
  });
}

interface ParsedElevenLabsError {
  status: number;
  detailStatus?: string;
  sanitizedMessage: string;
}

async function extractElevenLabsError(
  response: Response,
  knownApiKey?: string
): Promise<ParsedElevenLabsError> {
  let rawBody = '';
  try {
    rawBody = (await response.text()).slice(0, 1200);
  } catch {
    rawBody = '';
  }

  let detailStatus: string | undefined;
  let detailMessage: string | undefined;

  if (rawBody.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawBody) as {
        detail?:
          | string
          | {
              status?: unknown;
              message?: unknown;
            }
          | Array<{ msg?: unknown }>;
        message?: unknown;
      };

      if (typeof parsed.detail === 'string') {
        detailMessage = parsed.detail;
      } else if (Array.isArray(parsed.detail) && parsed.detail.length > 0) {
        const firstMsg = parsed.detail[0]?.msg;
        if (typeof firstMsg === 'string') {
          detailMessage = firstMsg;
        }
      } else if (parsed.detail && typeof parsed.detail === 'object') {
        const detailObj = parsed.detail as { status?: unknown; message?: unknown };
        if (typeof detailObj.status === 'string') {
          detailStatus = detailObj.status;
        }
        if (typeof detailObj.message === 'string') {
          detailMessage = detailObj.message;
        }
      } else if (typeof parsed.message === 'string') {
        detailMessage = parsed.message;
      }
    } catch {
      // Fall back to sanitized plain text
    }
  }

  const sanitizedMessage = redactElevenLabsSecrets(
    (detailMessage || rawBody || `HTTP ${response.status}`).trim(),
    knownApiKey
  ).slice(0, 240);

  return {
    status: response.status,
    detailStatus,
    sanitizedMessage,
  };
}

function mapElevenLabsHttpFailure(
  parsedErr: ParsedElevenLabsError,
  context: { modelId: string; voiceId: string }
): HttpError {
  const safeDetails: Record<string, unknown> = {
    upstreamStatus: parsedErr.status,
    modelId: context.modelId,
    ...(parsedErr.detailStatus ? { upstreamReason: parsedErr.detailStatus } : {}),
  };

  console.error(
    JSON.stringify({
      level: 'error',
      component: 'ElevenLabsVoiceProvider',
      modelId: context.modelId,
      voiceId: context.voiceId,
      upstreamStatus: parsedErr.status,
      upstreamReason: parsedErr.detailStatus ?? null,
      diagnostic: parsedErr.sanitizedMessage,
    })
  );

  if (parsedErr.status === 401 || parsedErr.status === 403) {
    if (parsedErr.detailStatus === 'quota_exceeded') {
      return new HttpError(
        429,
        'ELEVENLABS_QUOTA_EXCEEDED',
        'ElevenLabs character quota has been reached on this account.',
        safeDetails
      );
    }

    return new HttpError(
      502,
      'ELEVENLABS_AUTH_ERROR',
      `ElevenLabs authentication or permission check failed (HTTP ${parsedErr.status}${
        parsedErr.detailStatus ? ` ${parsedErr.detailStatus}` : ''
      }). Verify ELEVENLABS_API_KEY permissions in Cloudflare Worker secrets.`,
      safeDetails
    );
  }

  if (parsedErr.status === 404) {
    return new HttpError(
      502,
      'ELEVENLABS_VOICE_NOT_FOUND',
      'Requested ElevenLabs voice ID was not found on this workspace (HTTP 404).',
      safeDetails
    );
  }

  if (parsedErr.status === 429) {
    return new HttpError(
      429,
      'ELEVENLABS_RATE_LIMITED',
      'ElevenLabs API concurrency or rate limit reached (HTTP 429). Please retry shortly.',
      safeDetails
    );
  }

  if (parsedErr.status === 400 || parsedErr.status === 422) {
    return new HttpError(
      502,
      'ELEVENLABS_BAD_UPSTREAM_REQUEST',
      `ElevenLabs rejected the synthesis parameters (HTTP ${parsedErr.status}).`,
      safeDetails
    );
  }

  if (parsedErr.status >= 500) {
    return new HttpError(
      503,
      'ELEVENLABS_UNAVAILABLE',
      `ElevenLabs Text-to-Speech service is temporarily unavailable (HTTP ${parsedErr.status}).`,
      safeDetails
    );
  }

  return new HttpError(
    502,
    'ELEVENLABS_UPSTREAM_ERROR',
    `ElevenLabs failed to synthesize audio (upstream HTTP ${parsedErr.status}).`,
    safeDetails
  );
}

/**
 * Reads an upstream binary audio response stream with a strict byte ceiling
 * (`SECURITY_LIMITS.MAX_AUDIO_RESPONSE_BYTES`) so oversized responses cannot exhaust Worker memory.
 */
async function readBoundedAudioBytes(
  response: Response,
  maxBytes: number
): Promise<Uint8Array> {
  const declaredLength = response.headers.get('content-length');
  if (declaredLength) {
    const parsedLength = Number(declaredLength);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      throw new HttpError(
        502,
        'ELEVENLABS_RESPONSE_TOO_LARGE',
        `ElevenLabs audio stream exceeded the ${maxBytes} byte safety limit.`
      );
    }
  }

  if (!response.body) {
    const buf = await response.arrayBuffer();
    if (buf.byteLength > maxBytes) {
      throw new HttpError(
        502,
        'ELEVENLABS_RESPONSE_TOO_LARGE',
        `ElevenLabs audio payload exceeded the ${maxBytes} byte safety limit.`
      );
    }
    return new Uint8Array(buf);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel();
          throw new HttpError(
            502,
            'ELEVENLABS_RESPONSE_TOO_LARGE',
            `ElevenLabs audio stream exceeded the ${maxBytes} byte safety limit.`
          );
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

interface CachedVoicesProbe {
  expiresAtMs: number;
  snapshot: ElevenLabsVoiceCatalogSnapshot;
}

let cachedVoicesProbe: CachedVoicesProbe | null = null;

/**
 * Optional zero-generation `GET /v2/voices` probe for `/api/health?verifyVoices=1`.
 * Verifies API key validity and checks whether mapped studio voice IDs exist on the workspace
 * without spending any TTS character credits or exposing secrets.
 */
export async function verifyAvailableElevenLabsVoices(params: {
  apiKey?: string;
  configuredModel: string;
  baseUrl?: string;
  fetchOverride?: typeof fetch;
  bypassCache?: boolean;
}): Promise<ElevenLabsVoiceCatalogSnapshot> {
  const configuredModel = params.configuredModel.trim() || DEFAULT_ELEVENLABS_MODEL;
  const trimmedKey = params.apiKey?.trim();
  const validKey = hasNonEmptySecret(trimmedKey) ? trimmedKey : undefined;
  const baseUrl = (params.baseUrl?.trim() || DEFAULT_ELEVENLABS_BASE_URL).replace(/\/+$/, '');

  if (!validKey) {
    return {
      checkedAt: new Date().toISOString(),
      reachable: false,
      configuredModel,
      totalVoicesReturned: 0,
      mappedProfilesAvailable: {},
      errorCode: 'ELEVENLABS_NOT_CONFIGURED',
      errorMessage: 'ELEVENLABS_API_KEY is not configured on this Worker environment.',
    };
  }

  const nowMs = Date.now();
  if (
    !params.bypassCache &&
    !params.fetchOverride &&
    cachedVoicesProbe &&
    cachedVoicesProbe.expiresAtMs > nowMs
  ) {
    return cachedVoicesProbe.snapshot;
  }

  const controller = new AbortController();
  const timerId = setTimeout(
    () => controller.abort(),
    SECURITY_LIMITS.ELEVENLABS_VOICES_PROBE_TIMEOUT_MS
  );

  try {
    const fetchFn = params.fetchOverride ?? fetch;
    const response = await fetchFn(
      `${baseUrl}/v2/voices?page_size=100&include_total_count=false`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'xi-api-key': validKey,
        },
        signal: controller.signal,
      }
    );

    if (!response.ok) {
      const parsedErr = await extractElevenLabsError(response, validKey);
      const mapped = mapElevenLabsHttpFailure(parsedErr, {
        modelId: configuredModel,
        voiceId: 'voices_list',
      });
      return {
        checkedAt: new Date().toISOString(),
        reachable: false,
        configuredModel,
        totalVoicesReturned: 0,
        mappedProfilesAvailable: {},
        errorCode: mapped.code,
        errorMessage: mapped.message,
      };
    }

    const payload = (await response.json()) as {
      voices?: Array<{ voice_id?: unknown; name?: unknown }>;
    };
    const voiceIds = new Set(
      (Array.isArray(payload.voices) ? payload.voices : [])
        .map((v) => (typeof v?.voice_id === 'string' ? v.voice_id : ''))
        .filter(Boolean)
    );

    const mappedProfilesAvailable: Record<string, boolean> = {};
    for (const profile of VOICE_PROFILES) {
      const { candidateVoiceIds } = resolveElevenLabsVoiceCandidates(profile.id);
      mappedProfilesAvailable[profile.id] = candidateVoiceIds.some((id) => voiceIds.has(id));
    }

    const snapshot: ElevenLabsVoiceCatalogSnapshot = {
      checkedAt: new Date().toISOString(),
      reachable: true,
      configuredModel,
      totalVoicesReturned: voiceIds.size,
      mappedProfilesAvailable,
    };

    if (!params.fetchOverride) {
      cachedVoicesProbe = {
        expiresAtMs: Date.now() + SECURITY_LIMITS.ELEVENLABS_VOICES_CACHE_TTL_MS,
        snapshot,
      };
    }

    return snapshot;
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError');
    return {
      checkedAt: new Date().toISOString(),
      reachable: false,
      configuredModel,
      totalVoicesReturned: 0,
      mappedProfilesAvailable: {},
      errorCode: isTimeout ? 'ELEVENLABS_TIMEOUT' : 'ELEVENLABS_UPSTREAM_ERROR',
      errorMessage: isTimeout
        ? 'ElevenLabs voice catalog check timed out.'
        : 'ElevenLabs voice catalog check failed.',
    };
  } finally {
    clearTimeout(timerId);
  }
}

/**
 * Real Server-Side ElevenLabs Text-to-Speech API Provider (`POST /v1/text-to-speech/{voice_id}`).
 *
 * Security, Reliability & Cost Design:
 * - Reads `ELEVENLABS_API_KEY` exclusively from Cloudflare Worker secrets (`xi-api-key` header).
 * - Maps PayPerAsk profiles (`Aria`, `Marcus`, `Claire`, `Devon`) to official ElevenLabs voice IDs
 *   with automatic fallback if a specific premade voice ID returns `404` on the workspace.
 * - Uses `eleven_flash_v2_5` (`mp3_44100_128`) by default for ~100ms low-latency synthesis,
 *   falling back to `eleven_multilingual_v2` if unpinned and rejected with `400`/`422`.
 * - Enforces input text bounds (`4–4000` chars), `18s` timeout, and `5 MiB` max audio response ceiling.
 * - Caches synthesized audio in-memory per Worker isolate (keyed by SHA-256 of voice + model + text)
 *   so repeated identical requests or re-selections do not trigger redundant paid TTS calls.
 */
export class ElevenLabsVoiceProvider implements VoiceSynthesisService {
  public readonly providerId = 'elevenlabs-tts';
  public readonly selectionMode: ProviderSelectionMode;
  public readonly targetModel: string;
  public readonly explicitModelPinned: boolean;
  public readonly outputFormat: string;
  private readonly apiKey: string | undefined;
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;

  constructor(config: ElevenLabsProviderConfig) {
    const trimmedKey = config.apiKey?.trim();
    const validKey = hasNonEmptySecret(trimmedKey) ? trimmedKey : undefined;
    const explicitModel = config.modelId?.trim();

    this.apiKey = validKey;
    this.targetModel = explicitModel || DEFAULT_ELEVENLABS_MODEL;
    this.explicitModelPinned =
      config.explicitModelPinned ??
      Boolean(explicitModel && explicitModel !== DEFAULT_ELEVENLABS_MODEL);
    this.outputFormat = config.outputFormat?.trim() || DEFAULT_ELEVENLABS_OUTPUT_FORMAT;
    this.baseUrl = (config.baseUrl?.trim() || DEFAULT_ELEVENLABS_BASE_URL).replace(/\/+$/, '');
    this.fetchFn = config.fetchOverride ?? ((input, init) => fetch(input, init));
    this.selectionMode = validKey ? 'live_ready' : 'live_unconfigured';
  }

  async synthesize(
    text: string,
    voiceId: string,
    options?: SynthesizeVoiceOptions
  ): Promise<ServerVoiceSynthesisOutput> {
    if (!this.apiKey) {
      throw new HttpError(
        503,
        'ELEVENLABS_NOT_CONFIGURED',
        'ELEVENLABS_API_KEY is not configured on this Cloudflare Worker environment.'
      );
    }

    const sanitizedText = text
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (sanitizedText.length < SECURITY_LIMITS.MIN_VOICE_TEXT_LENGTH) {
      throw new HttpError(
        400,
        'EMPTY_SPEECH_TEXT',
        `Speech synthesis text must be at least ${SECURITY_LIMITS.MIN_VOICE_TEXT_LENGTH} characters.`
      );
    }
    if (sanitizedText.length > SECURITY_LIMITS.MAX_VOICE_TEXT_LENGTH) {
      throw new HttpError(
        400,
        'SPEECH_TEXT_TOO_LONG',
        `Speech synthesis text cannot exceed ${SECURITY_LIMITS.MAX_VOICE_TEXT_LENGTH} characters.`
      );
    }

    const { profile, candidateVoiceIds } = resolveElevenLabsVoiceCandidates(voiceId);
    const cacheKey = await sha256Hex(
      `${profile.id}|${this.targetModel}|${this.outputFormat}|${sanitizedText}`
    );
    const cachedHit = getCachedSynthesis(cacheKey);
    if (cachedHit) {
      return cachedHit;
    }

    const timeoutController = new AbortController();
    const onParentAbort = () => timeoutController.abort();

    if (options?.signal) {
      if (options.signal.aborted) {
        throw new HttpError(
          504,
          'ELEVENLABS_TIMEOUT',
          'Request aborted before ElevenLabs synthesis started.'
        );
      }
      options.signal.addEventListener('abort', onParentAbort, { once: true });
    }

    const timerId = setTimeout(
      () => timeoutController.abort(),
      SECURITY_LIMITS.ELEVENLABS_TIMEOUT_MS
    );

    try {
      const candidateModels = this.explicitModelPinned
        ? [this.targetModel]
        : Array.from(new Set([this.targetModel, DEFAULT_ELEVENLABS_FALLBACK_MODEL]));

      let lastError: HttpError | null = null;

      for (let vIdx = 0; vIdx < candidateVoiceIds.length; vIdx += 1) {
        const activeElevenVoiceId = candidateVoiceIds[vIdx];

        for (let mIdx = 0; mIdx < candidateModels.length; mIdx += 1) {
          const activeModelId = candidateModels[mIdx];
          const endpoint = `${this.baseUrl}/v1/text-to-speech/${encodeURIComponent(
            activeElevenVoiceId
          )}?output_format=${encodeURIComponent(this.outputFormat)}`;

          let response: Response;
          try {
            response = await this.fetchFn(endpoint, {
              method: 'POST',
              headers: {
                Accept: 'audio/mpeg',
                'Content-Type': 'application/json',
                'xi-api-key': this.apiKey,
              },
              body: JSON.stringify({
                text: sanitizedText,
                model_id: activeModelId,
                voice_settings: {
                  stability: 0.52,
                  similarity_boost: 0.75,
                },
              }),
              signal: timeoutController.signal,
            });
          } catch (err) {
            if (
              err instanceof Error &&
              (err.name === 'AbortError' || err.name === 'TimeoutError')
            ) {
              throw new HttpError(
                504,
                'ELEVENLABS_TIMEOUT',
                'ElevenLabs Text-to-Speech synthesis timed out before completing.',
                { modelId: activeModelId }
              );
            }
            const redacted = redactElevenLabsSecrets(
              err instanceof Error ? err.message : 'Network error',
              this.apiKey
            );
            console.error(
              JSON.stringify({
                level: 'error',
                component: 'ElevenLabsVoiceProvider',
                modelId: activeModelId,
                voiceId: activeElevenVoiceId,
                diagnostic: redacted,
              })
            );
            throw new HttpError(
              502,
              'ELEVENLABS_UPSTREAM_ERROR',
              'Failed to reach ElevenLabs Text-to-Speech API.'
            );
          }

          if (!response.ok) {
            const parsedErr = await extractElevenLabsError(response, this.apiKey);
            const mapped = mapElevenLabsHttpFailure(parsedErr, {
              modelId: activeModelId,
              voiceId: activeElevenVoiceId,
            });

            // If a specific premade voice ID was removed/unavailable (404), try next fallback voice ID
            if (
              mapped.code === 'ELEVENLABS_VOICE_NOT_FOUND' &&
              vIdx < candidateVoiceIds.length - 1
            ) {
              lastError = mapped;
              break; // Break model loop -> advance to next fallback voice ID
            }

            // If primary model ID was rejected (400/422) and model isn't pinned, try fallback model
            if (
              mapped.code === 'ELEVENLABS_BAD_UPSTREAM_REQUEST' &&
              mIdx < candidateModels.length - 1
            ) {
              lastError = mapped;
              continue;
            }

            throw mapped;
          }

          const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
          if (contentType.includes('application/json') || contentType.includes('text/html')) {
            throw new HttpError(
              502,
              'ELEVENLABS_INVALID_AUDIO',
              'ElevenLabs returned a non-audio payload instead of an MP3 stream.'
            );
          }

          const audioBytes = await readBoundedAudioBytes(
            response,
            SECURITY_LIMITS.MAX_AUDIO_RESPONSE_BYTES
          );

          if (audioBytes.byteLength < 64) {
            throw new HttpError(
              502,
              'ELEVENLABS_EMPTY_AUDIO',
              'ElevenLabs returned an empty or truncated audio stream.'
            );
          }

          const audioBase64 = encodeBytesToBase64(audioBytes);
          const durationSeconds = estimateMp3DurationSeconds(
            audioBytes.byteLength,
            this.outputFormat,
            sanitizedText
          );
          const waveformPeaks = computeWaveformPeaksFromAudioBytes(audioBytes);

          const synthesizedOutput: ServerVoiceSynthesisOutput = {
            audioId: `el_tts_${createRequestId().slice(0, 14)}`,
            voiceId: profile.id,
            voiceName: profile.name,
            elevenLabsVoiceId: activeElevenVoiceId,
            modelId: activeModelId,
            durationSeconds,
            waveformPeaks,
            transcript: sanitizedText,
            audioContentType: 'audio/mpeg',
            audioBase64,
            cached: false,
            mode: 'LIVE',
            simulatedNotice:
              'GENUINE ELEVENLABS NEURAL AUDIO // Synthesized server-side via ElevenLabs API. Payment remains simulated in DEMO mode (0.00 real USDC charged).',
          };

          setCachedSynthesis(cacheKey, synthesizedOutput);
          return synthesizedOutput;
        }
      }

      throw (
        lastError ??
        new HttpError(
          502,
          'ELEVENLABS_VOICE_NOT_FOUND',
          'No configured ElevenLabs voice ID succeeded on this workspace.'
        )
      );
    } finally {
      clearTimeout(timerId);
      if (options?.signal) {
        options.signal.removeEventListener('abort', onParentAbort);
      }
    }
  }
}
