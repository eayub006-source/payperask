import { VOICE_PROFILES } from '../../data/mockData';
import { SECURITY_LIMITS, VOICE_AUDITION_SAMPLE_TEXT } from '../utils/constants';
import { HttpError } from '../utils/errors';

export interface ValidatedQuestionPayload {
  question: string;
  voiceId: string;
}

export interface ValidatedSpeechPayload {
  text: string;
  voiceId: string;
  audition: boolean;
}

/**
 * Enforces strict request payload size, content-type, and JSON object parsing.
 */
export async function parseBoundedJsonBody(request: Request): Promise<Record<string, unknown>> {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new HttpError(
      415,
      'UNSUPPORTED_MEDIA_TYPE',
      'Expected Content-Type: application/json.'
    );
  }

  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader) {
    const declaredBytes = Number(contentLengthHeader);
    if (Number.isFinite(declaredBytes) && declaredBytes > SECURITY_LIMITS.MAX_REQUEST_BODY_BYTES) {
      throw new HttpError(
        413,
        'PAYLOAD_TOO_LARGE',
        `Request body exceeds the ${SECURITY_LIMITS.MAX_REQUEST_BODY_BYTES} byte limit.`
      );
    }
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    throw new HttpError(400, 'INVALID_REQUEST_BODY', 'Unable to read request body.');
  }

  const actualBytes = new TextEncoder().encode(rawText).byteLength;
  if (actualBytes > SECURITY_LIMITS.MAX_REQUEST_BODY_BYTES) {
    throw new HttpError(
      413,
      'PAYLOAD_TOO_LARGE',
      `Request body exceeds the ${SECURITY_LIMITS.MAX_REQUEST_BODY_BYTES} byte limit.`
    );
  }

  if (!rawText.trim()) {
    throw new HttpError(400, 'EMPTY_REQUEST_BODY', 'Request JSON body cannot be empty.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new HttpError(400, 'MALFORMED_JSON', 'Request body must be valid JSON.');
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new HttpError(400, 'INVALID_JSON_SHAPE', 'Request JSON root must be an object.');
  }

  return parsed as Record<string, unknown>;
}

/**
 * Validates and normalizes a user question and optional voice profile ID.
 * Explicitly ignores any client-supplied payment flags (e.g., `paid`, `paymentStatus`, `settled`).
 */
export function validateQuestionInput(body: Record<string, unknown>): ValidatedQuestionPayload {
  const rawQuestion = body.question;
  if (typeof rawQuestion !== 'string') {
    throw new HttpError(400, 'INVALID_QUESTION', 'Field "question" must be a non-empty string.');
  }

  // Strip ASCII control characters (except standard newlines/tabs) and normalize whitespace
  const sanitized = rawQuestion
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();

  if (sanitized.length < SECURITY_LIMITS.MIN_QUESTION_LENGTH) {
    throw new HttpError(
      400,
      'QUESTION_TOO_SHORT',
      `Question must be at least ${SECURITY_LIMITS.MIN_QUESTION_LENGTH} characters long.`
    );
  }

  if (sanitized.length > SECURITY_LIMITS.MAX_QUESTION_LENGTH) {
    throw new HttpError(
      400,
      'QUESTION_TOO_LONG',
      `Question must not exceed ${SECURITY_LIMITS.MAX_QUESTION_LENGTH} characters.`
    );
  }

  const rawVoiceId = body.voiceId;
  let voiceId = VOICE_PROFILES[0].id;

  if (rawVoiceId !== undefined) {
    if (typeof rawVoiceId !== 'string') {
      throw new HttpError(400, 'INVALID_VOICE_ID', 'Field "voiceId" must be a string.');
    }
    const matchedVoice = VOICE_PROFILES.find((v) => v.id === rawVoiceId.trim());
    if (!matchedVoice) {
      throw new HttpError(400, 'UNKNOWN_VOICE_ID', 'Requested voice profile is not supported.');
    }
    voiceId = matchedVoice.id;
  }

  return {
    question: sanitized,
    voiceId,
  };
}

/**
 * Validates text and studio voice profile ID for standalone TTS synthesis (`POST /api/dev/elevenlabs-tts`).
 * When `audition: true` is specified, locks the text strictly to the fixed short studio audition
 * sentence (`VOICE_AUDITION_SAMPLE_TEXT`) so arbitrary free-text synthesis cannot bypass `X-PAYMENT`.
 */
export function validateSpeechInput(body: Record<string, unknown>): ValidatedSpeechPayload {
  const isAudition = body.audition === true;

  const rawVoiceId = body.voiceId;
  if (rawVoiceId !== undefined && typeof rawVoiceId !== 'string') {
    throw new HttpError(400, 'INVALID_VOICE_ID', 'Field "voiceId" must be a string.');
  }

  const normalizedVoiceId =
    typeof rawVoiceId === 'string' && rawVoiceId.trim()
      ? rawVoiceId.trim()
      : VOICE_PROFILES[0].id;

  const matchedVoice = VOICE_PROFILES.find((v) => v.id === normalizedVoiceId);
  if (!matchedVoice) {
    throw new HttpError(400, 'UNKNOWN_VOICE_ID', 'Requested voice profile is not supported.');
  }

  if (isAudition) {
    return {
      text: VOICE_AUDITION_SAMPLE_TEXT,
      voiceId: matchedVoice.id,
      audition: true,
    };
  }

  const rawText = body.text;
  if (typeof rawText !== 'string') {
    throw new HttpError(400, 'INVALID_SPEECH_TEXT', 'Field "text" must be a non-empty string.');
  }

  const sanitized = rawText
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (sanitized.length < SECURITY_LIMITS.MIN_VOICE_TEXT_LENGTH) {
    throw new HttpError(
      400,
      'EMPTY_SPEECH_TEXT',
      `Speech text must be at least ${SECURITY_LIMITS.MIN_VOICE_TEXT_LENGTH} characters long.`
    );
  }

  if (sanitized.length > SECURITY_LIMITS.MAX_VOICE_TEXT_LENGTH) {
    throw new HttpError(
      400,
      'SPEECH_TEXT_TOO_LONG',
      `Speech text must not exceed ${SECURITY_LIMITS.MAX_VOICE_TEXT_LENGTH} characters.`
    );
  }

  return {
    text: sanitized,
    voiceId: matchedVoice.id,
    audition: false,
  };
}
