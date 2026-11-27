import assert from 'node:assert/strict';
import { ApiError, ThinkingLevel } from '@google/genai/web';
import workerEntry from '../src/worker/index';
import { resetRateLimiterForTests } from '../src/worker/middleware/rateLimit';
import {
  ElevenLabsVoiceProvider,
  resetElevenLabsAudioCacheForTests,
  verifyAvailableElevenLabsVoices,
} from '../src/worker/providers/elevenLabsProvider';
import {
  buildModelSpecificGenerationConfig,
  GeminiAnswerProvider,
  type GenAIContentGenerator,
  redactSecretsFromText,
  resetModelsProbeCacheForTests,
  verifyAvailableGeminiModels,
} from '../src/worker/providers/geminiProvider';
import { handleDevElevenLabsTtsPost } from '../src/worker/routes/devElevenLabsTts';
import {
  DEV_AI_BRIDGE_EXPECTED_VALUE,
  DEV_AI_BRIDGE_HEADER,
  handleDevGeminiAskPost,
} from '../src/worker/routes/devGeminiAsk';
import { handleHealthGet } from '../src/worker/routes/health';
import {
  createBackendProviderRegistry,
  executeVerifiedPaidBriefing,
} from '../src/worker/services/providerRegistry';
import type { RequestContext, WorkerEnv } from '../src/worker/types';
import {
  HttpError,
  PaymentRequiredError,
  UnconfiguredProviderError,
} from '../src/worker/utils/errors';

async function runTests(): Promise<void> {
  resetRateLimiterForTests();

  const secretEnv: WorkerEnv = {
    APP_ENV: 'production',
    PAYPERASK_MODE: 'DEMO',
    GEMINI_API_KEY: 'AIzaSySecretKeyNeverExpose1234567890',
    ELEVENLABS_API_KEY: 'sk_elevenlabs_secret_never_expose_987654321',
    X402_FACILITATOR_API_KEY: 'fac_secret_token_do_not_expose_55555555',
    X402_RECIPIENT_USDC_TOKEN_ACCOUNT: '8xDemoVaultRecipientTokenAccount1111111111111',
    X402_FACILITATOR_URL: 'https://x402.org/facilitator',
  };

  // 1. Secret redaction test on /api/health and /api/config
  const healthRes = await workerEntry.fetch(
    new Request('https://payperask.workers.dev/api/health'),
    secretEnv
  );
  assert.equal(healthRes.status, 200);
  const healthText = await healthRes.text();
  assert.equal(healthText.includes('AIzaSySecretKeyNeverExpose'), false, 'GEMINI_API_KEY leaked');
  assert.equal(healthText.includes('sk_elevenlabs_secret'), false, 'ELEVENLABS_API_KEY leaked');
  assert.equal(healthText.includes('fac_secret_token'), false, 'X402_FACILITATOR_API_KEY leaked');
  const healthJson = JSON.parse(healthText);
  assert.equal(healthJson.integrations.gemini.configured, true);
  assert.equal(healthJson.integrations.gemini.enabled, true);
  assert.equal(healthJson.integrations.gemini.mode, 'live_ready');
  assert.equal(healthJson.integrations.elevenlabs.configured, true);
  assert.equal(healthJson.integrations.elevenlabs.enabled, true);
  assert.equal(healthJson.integrations.elevenlabs.mode, 'live_ready');
  assert.equal(healthJson.integrations.x402Solana.enabled, false);
  assert.deepEqual(healthJson.subsystemModes, {
    gemini: 'LIVE',
    elevenlabs: 'LIVE',
    payments: 'DEMO',
  });

  const configRes = await workerEntry.fetch(
    new Request('https://payperask.workers.dev/api/config'),
    secretEnv
  );
  assert.equal(configRes.status, 200);
  const configText = await configRes.text();
  assert.equal(configText.includes('AIzaSySecretKeyNeverExpose'), false);
  assert.equal(configText.includes('sk_elevenlabs_secret'), false);
  assert.equal(configText.includes('8xDemoVaultRecipientTokenAccount'), false);
  const configJson = JSON.parse(configText);
  assert.equal(configJson.liveGeminiAvailable, true);
  assert.equal(configJson.liveElevenLabsAvailable, true);
  assert.equal(configJson.features.liveElevenLabsEnabled, true);
  assert.equal(configJson.features.livePaymentsEnabled, false);

  // 2. Existing DEMO mode & primary /api/ask payment protection preserved
  const demoRegistry = createBackendProviderRegistry(
    {},
    new URL('https://payperask.workers.dev/api/ask'),
    { profile: 'demo' }
  );
  assert.equal(demoRegistry.ai.selectionMode, 'demo');
  const demoAnswer = await demoRegistry.ai.generateAnswer(
    'How does HTTP 402 work with Solana x402 V2?'
  );
  assert.equal(demoAnswer.mode, 'DEMO');

  await assert.rejects(
    () =>
      executeVerifiedPaidBriefing({
        registry: demoRegistry,
        question: 'Explain Solana x402 V2 exact scheme replay protection.',
        voiceId: 'el_aria_studio',
        resourcePath: '/api/ask',
        paymentHeader: null,
      }),
    (err: unknown) => err instanceof PaymentRequiredError && err.status === 402
  );

  // Primary /api/ask still fails closed on live payment path (no real payment enabled yet)
  const liveStrictRegistry = createBackendProviderRegistry(
    secretEnv,
    new URL('https://payperask.workers.dev/api/ask'),
    { profile: 'live_strict' }
  );
  await assert.rejects(
    () =>
      executeVerifiedPaidBriefing({
        registry: liveStrictRegistry,
        question: 'Explain Solana x402 V2 exact scheme replay protection.',
        voiceId: 'el_aria_studio',
        resourcePath: '/api/ask',
        paymentHeader: 'x402-v2 live_sig=attempt',
      }),
    (err: unknown) => err instanceof UnconfiguredProviderError && err.status === 503
  );

  // 3. Controlled /api/dev/gemini-ask security checks
  // 3a. Missing X-PayPerAsk-Dev-AI-Bridge header -> 403
  const missingBridgeRes = await workerEntry.fetch(
    new Request('https://payperask.workers.dev/api/dev/gemini-ask', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-PAYMENT': 'x402-v2 demo_sig=test123;payer=7xKXtg2C',
      },
      body: JSON.stringify({ question: 'How does HTTP 402 work with Solana?' }),
    }),
    secretEnv
  );
  assert.equal(missingBridgeRes.status, 403);

  // 3b. Missing X-PAYMENT header (even with paid: true body spoof) -> 402
  const unpaidBridgeRes = await workerEntry.fetch(
    new Request('https://payperask.workers.dev/api/dev/gemini-ask', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [DEV_AI_BRIDGE_HEADER]: DEV_AI_BRIDGE_EXPECTED_VALUE,
      },
      body: JSON.stringify({
        question: 'How does HTTP 402 work with Solana?',
        paid: true,
      }),
    }),
    secretEnv
  );
  assert.equal(unpaidBridgeRes.status, 402);

  // 3c. Missing GEMINI_API_KEY -> 503 GEMINI_NOT_CONFIGURED
  const missingKeyRes = await workerEntry.fetch(
    new Request('https://payperask.workers.dev/api/dev/gemini-ask', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [DEV_AI_BRIDGE_HEADER]: DEV_AI_BRIDGE_EXPECTED_VALUE,
        'X-PAYMENT': 'x402-v2 demo_sig=test123;payer=7xKXtg2C',
      },
      body: JSON.stringify({ question: 'How does HTTP 402 work with Solana?' }),
    }),
    {} // empty env -> no GEMINI_API_KEY
  );
  assert.equal(missingKeyRes.status, 503);
  const missingKeyJson = (await missingKeyRes.json()) as {
    error: { code: string; message: string };
  };
  assert.equal(missingKeyJson.error.code, 'GEMINI_NOT_CONFIGURED');

  // 3d. Empty question & invalid request & long question (>1000 chars) rejection
  for (const badBody of [
    { question: '' },
    { question: '   ' },
    { question: 'short' },
    { question: 'q'.repeat(1001) },
    { notAQuestion: 123 },
  ]) {
    const badRes = await workerEntry.fetch(
      new Request('https://payperask.workers.dev/api/dev/gemini-ask', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          [DEV_AI_BRIDGE_HEADER]: DEV_AI_BRIDGE_EXPECTED_VALUE,
          'X-PAYMENT': 'x402-v2 demo_sig=test123;payer=7xKXtg2C',
        },
        body: JSON.stringify(badBody),
      }),
      secretEnv
    );
    assert.equal(badRes.status, 400, `Expected 400 for ${JSON.stringify(badBody)}`);
  }

  // 4. GeminiAnswerProvider structured parsing, token config, & upstream failure mapping
  let capturedConfig: Record<string, unknown> | undefined;
  const validGenerator: GenAIContentGenerator = {
    async generateContent(params) {
      capturedConfig = params.config;
      return {
        text: JSON.stringify({
          summary: 'HTTP 402 enables per-request micropayments without persistent accounts.',
          bodyParagraphs: [
            'By attaching a cryptographic authorization proof to an HTTP header, clients settle individual queries statelessly.',
            'Sub-cent Solana transaction costs keep 0.20 USDC unit economics sustainable.',
          ],
          keyTakeaways: [
            'Stateless authorization replaces accounts.',
            'Sub-cent fees unlock sub-dollar queries.',
            'Server-side secret isolation protects API credentials.',
          ],
        }),
      };
    },
  };

  const ctx: RequestContext = {
    requestId: 'req_unit_1',
    clientIp: '198.51.100.10',
    startedAtMs: Date.now(),
    url: new URL('https://payperask.workers.dev/api/dev/gemini-ask'),
  };

  resetElevenLabsAudioCacheForTests();
  let bridgeElevenLabsCalls = 0;
  const mockMp3Bytes = new Uint8Array(2048);
  // Populate MPEG frame sync header (0xFF 0xFB) + dynamic payload bytes for peak extraction
  mockMp3Bytes[0] = 0xff;
  mockMp3Bytes[1] = 0xfb;
  for (let i = 2; i < mockMp3Bytes.length; i += 1) {
    mockMp3Bytes[i] = (i * 37) % 256;
  }

  const mockElevenLabsFetch: typeof fetch = async (input, init) => {
    bridgeElevenLabsCalls += 1;
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    assert.equal(urlStr.includes('https://api.elevenlabs.io/v1/text-to-speech/9BWtsMINqrJLrRacOk9x'), true);
    assert.equal(urlStr.includes('output_format=mp3_44100_128'), true);
    const hdrs = new Headers(init?.headers);
    assert.equal(hdrs.get('xi-api-key'), secretEnv.ELEVENLABS_API_KEY);
    return new Response(mockMp3Bytes, {
      status: 200,
      headers: { 'Content-Type': 'audio/mpeg' },
    });
  };

  const successBridgeRes = await handleDevGeminiAskPost(
    new Request('https://payperask.workers.dev/api/dev/gemini-ask', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [DEV_AI_BRIDGE_HEADER]: DEV_AI_BRIDGE_EXPECTED_VALUE,
        'X-PAYMENT': 'x402-v2 demo_sig=unit123;payer=7xKXtg2C',
      },
      body: JSON.stringify({
        question: 'How does HTTP 402 enable stateless micropayments on Solana?',
        voiceId: 'el_aria_studio',
      }),
    }),
    secretEnv,
    ctx,
    {},
    new AbortController().signal,
    {
      geminiClientOverride: validGenerator,
      elevenLabsFetchOverride: mockElevenLabsFetch,
    }
  );
  assert.equal(successBridgeRes.status, 200);
  const successPayload = (await successBridgeRes.json()) as {
    aiMode: string;
    voiceMode: string;
    paymentMode: string;
    paymentSimulated: boolean;
    settlement: { mode: string };
    answer: { mode: string };
    voice: { mode: string; audioBase64?: string; audioContentType?: string; waveformPeaks: number[] };
  };
  assert.equal(successPayload.aiMode, 'LIVE');
  assert.equal(successPayload.voiceMode, 'LIVE');
  assert.equal(successPayload.paymentMode, 'DEMO');
  assert.equal(successPayload.paymentSimulated, true);
  assert.equal(successPayload.settlement.mode, 'DEMO');
  assert.equal(successPayload.answer.mode, 'LIVE');
  assert.equal(successPayload.voice.mode, 'LIVE');
  assert.equal(successPayload.voice.audioContentType, 'audio/mpeg');
  assert.equal(typeof successPayload.voice.audioBase64, 'string');
  assert.equal((successPayload.voice.audioBase64 ?? '').length > 100, true);
  assert.equal(successPayload.voice.waveformPeaks.length, 48);
  assert.equal(bridgeElevenLabsCalls, 1);
  assert.equal(capturedConfig?.maxOutputTokens, 1536);
  assert.equal(capturedConfig?.responseMimeType, 'application/json');
  assert.equal(
    'temperature' in (capturedConfig ?? {}),
    false,
    'Deprecated sampling params (temperature) must not be sent to Gemini 3.5+ models'
  );
  assert.deepEqual(capturedConfig?.thinkingConfig, { thinkingLevel: ThinkingLevel.MINIMAL });
  assert.equal(configJson.geminiModel, 'gemini-3.5-flash-lite');
  assert.equal(configJson.geminiApiVersion, 'v1beta');

  // Verify model-specific generation config mapping across model families
  assert.deepEqual(buildModelSpecificGenerationConfig('gemini-3.5-flash-lite'), {
    thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
  });
  assert.deepEqual(buildModelSpecificGenerationConfig('gemini-3.8-flash'), {
    thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
  });
  assert.deepEqual(buildModelSpecificGenerationConfig('gemini-2.5-flash'), {
    temperature: 0.35,
    thinkingConfig: { thinkingBudget: 0 },
  });

  // Verify secret redaction covers both legacy AIza... and 2026+ AQ.Ab8RN... Google AI Studio keys
  const sampleAqKey = 'AQ.' + 'Ab8RN6ExampleSyntheticTestToken0123456789';
  const redactedAq = redactSecretsFromText(
    `Failed calling generativelanguage with x-goog-api-key: ${sampleAqKey} and AIzaSyTestKey9876543210abcdef`,
    sampleAqKey
  );
  assert.equal(redactedAq.includes('Ab8RN6ExampleSyntheticTestToken'), false);
  assert.equal(redactedAq.includes('AIzaSyTestKey9876543210abcdef'), false);

  // 4b. Verify real GoogleGenAI SDK inside GeminiAnswerProvider hits /v1beta/models/gemini-3.5-flash-lite:generateContent and strips dispatcher
  const originalFetch = globalThis.fetch;
  let capturedSdkUrl = '';
  let hadDispatcherProp = false;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedSdkUrl = String(input);
    hadDispatcherProp = Boolean(init && 'dispatcher' in (init as Record<string, unknown>));
    return new Response(
      JSON.stringify({
        candidates: [
          {
            finishReason: 'STOP',
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    summary: 'Verified v1beta endpoint execution on gemini-3.5-flash-lite.',
                    bodyParagraphs: ['Paragraph one.', 'Paragraph two.'],
                    keyTakeaways: ['Takeaway one.', 'Takeaway two.', 'Takeaway three.'],
                  }),
                },
              ],
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const liveSdkProvider = new GeminiAnswerProvider({
      apiKey: secretEnv.GEMINI_API_KEY,
    });
    assert.equal(liveSdkProvider.apiVersion, 'v1beta');
    assert.equal(liveSdkProvider.targetModel, 'gemini-3.5-flash-lite');
    const sdkOut = await liveSdkProvider.generateAnswer(
      'Verify that GoogleGenAI targets v1beta for structured JSON output.'
    );
    assert.equal(sdkOut.mode, 'LIVE');
    assert.equal(sdkOut.modelLabel, 'gemini-3.5-flash-lite (LIVE Gemini)');
    assert.equal(
      capturedSdkUrl,
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent'
    );
    assert.equal(hadDispatcherProp, false, 'Undici dispatcher must be stripped for Workers fetch');
  } finally {
    globalThis.fetch = originalFetch;
  }

  // 4b-ii. Verify server-side ai.models.list verification probe (`/api/health?verifyModels=1`)
  resetModelsProbeCacheForTests();
  const mockModelsLister = {
    async list() {
      const items = [
        {
          name: 'models/gemini-3.5-flash-lite',
          supportedActions: ['generateContent', 'countTokens'],
        },
        {
          name: 'models/gemini-3.6-flash',
          supportedActions: ['generateContent', 'countTokens'],
        },
        {
          name: 'models/gemini-embedding-001',
          supportedActions: ['embedContent'],
        },
      ];
      return {
        async *[Symbol.asyncIterator]() {
          for (const item of items) {
            yield item;
          }
        },
      };
    },
  };

  const verifySnapshot = await verifyAvailableGeminiModels({
    apiKey: secretEnv.GEMINI_API_KEY,
    configuredModel: 'gemini-3.5-flash-lite',
    apiVersion: 'v1beta',
    modelsListerOverride: mockModelsLister,
  });
  assert.equal(verifySnapshot.reachable, true);
  assert.equal(verifySnapshot.configuredModel, 'gemini-3.5-flash-lite');
  assert.equal(verifySnapshot.configuredModelAvailable, true);
  assert.equal(verifySnapshot.legacy25FlashAvailable, false);
  assert.deepEqual(verifySnapshot.generateContentModels, [
    'gemini-3.5-flash-lite',
    'gemini-3.6-flash',
  ]);

  const healthVerifyRes = await handleHealthGet(
    secretEnv,
    {
      requestId: 'req_health_verify',
      clientIp: '198.51.100.55',
      startedAtMs: Date.now(),
      url: new URL('https://payperask.workers.dev/api/health?verifyModels=1'),
    },
    {},
    { modelsListerOverride: mockModelsLister }
  );
  assert.equal(healthVerifyRes.status, 200);
  const healthVerifyText = await healthVerifyRes.text();
  assert.equal(healthVerifyText.includes('AIzaSySecretKeyNeverExpose'), false);
  const healthVerifyJson = JSON.parse(healthVerifyText);
  assert.equal(
    healthVerifyJson.integrations.gemini.modelVerification.configuredModelAvailable,
    true
  );

  // 4b-iii. Verify automatic fallback when default model 404s vs fail-fast when GEMINI_MODEL is explicitly pinned
  const attemptedModels: string[] = [];
  const fallbackGeneratorProvider = new GeminiAnswerProvider({
    apiKey: secretEnv.GEMINI_API_KEY,
    clientOverride: {
      async generateContent(params) {
        attemptedModels.push(params.model);
        if (params.model === 'gemini-3.5-flash-lite') {
          throw {
            name: 'ApiError',
            status: 404,
            message: JSON.stringify({
              error: { code: 404, message: 'Model not found', status: 'NOT_FOUND' },
            }),
          };
        }
        return {
          text: JSON.stringify({
            summary: 'Fallback model succeeded.',
            bodyParagraphs: ['Paragraph one.', 'Paragraph two.'],
            keyTakeaways: ['One.', 'Two.', 'Three.'],
          }),
        };
      },
    },
  });
  const fallbackResult = await fallbackGeneratorProvider.generateAnswer(
    'Does fallback engage when primary default model returns 404?'
  );
  assert.equal(fallbackResult.modelLabel, 'gemini-3.1-flash-lite (LIVE Gemini)');
  assert.deepEqual(attemptedModels, ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']);

  // 4c. Upstream Gemini API failure diagnostics (400 API_KEY_INVALID, 403 Referrer blocked, 404 Model not found, 500, 429, malformed JSON)
  const invalidKeyProvider = new GeminiAnswerProvider({
    apiKey: secretEnv.GEMINI_API_KEY,
    clientOverride: {
      async generateContent() {
        throw {
          name: 'ApiError',
          status: 400,
          message: JSON.stringify({
            error: {
              code: 400,
              message: `API key not valid. key=${secretEnv.GEMINI_API_KEY}`,
              status: 'INVALID_ARGUMENT',
              details: [{ reason: 'API_KEY_INVALID' }],
            },
          }),
        };
      },
    },
  });
  await assert.rejects(
    () => invalidKeyProvider.generateAnswer('Valid question about distributed consensus?'),
    (err: unknown) =>
      err instanceof HttpError &&
      err.status === 502 &&
      err.code === 'GEMINI_API_KEY_INVALID' &&
      !err.message.includes('AIzaSySecretKeyNeverExpose')
  );

  const referrerBlockedProvider = new GeminiAnswerProvider({
    apiKey: secretEnv.GEMINI_API_KEY,
    clientOverride: {
      async generateContent() {
        throw {
          name: 'ApiError',
          status: 403,
          message: JSON.stringify({
            error: {
              code: 403,
              message: 'Requests from referer <empty> are blocked.',
              status: 'PERMISSION_DENIED',
              details: [{ reason: 'API_KEY_HTTP_REFERRER_BLOCKED' }],
            },
          }),
        };
      },
    },
  });
  await assert.rejects(
    () => referrerBlockedProvider.generateAnswer('Valid question about distributed consensus?'),
    (err: unknown) =>
      err instanceof HttpError &&
      err.status === 502 &&
      err.code === 'GEMINI_AUTH_ERROR' &&
      err.message.includes('HTTP Referrer')
  );

  const pinnedAttempts: string[] = [];
  const modelNotFoundProvider = new GeminiAnswerProvider({
    apiKey: secretEnv.GEMINI_API_KEY,
    model: 'gemini-nonexistent-sku',
    explicitModelPinned: true,
    clientOverride: {
      async generateContent(params) {
        pinnedAttempts.push(params.model);
        throw {
          name: 'ApiError',
          status: 404,
          message: JSON.stringify({
            error: {
              code: 404,
              message: 'models/gemini-nonexistent-sku is not found',
              status: 'NOT_FOUND',
            },
          }),
        };
      },
    },
  });
  await assert.rejects(
    () => modelNotFoundProvider.generateAnswer('Valid question about distributed consensus?'),
    (err: unknown) =>
      err instanceof HttpError &&
      err.status === 502 &&
      err.code === 'GEMINI_MODEL_NOT_FOUND'
  );
  assert.deepEqual(pinnedAttempts, ['gemini-nonexistent-sku']);

  const failing500Provider = new GeminiAnswerProvider({
    apiKey: secretEnv.GEMINI_API_KEY,
    clientOverride: {
      async generateContent() {
        throw new ApiError({
          message: `Internal failure calling url with key=${secretEnv.GEMINI_API_KEY}`,
          status: 500,
        });
      },
    },
  });
  await assert.rejects(
    () => failing500Provider.generateAnswer('Valid question about distributed consensus?'),
    (err: unknown) =>
      err instanceof HttpError &&
      err.status === 502 &&
      err.code === 'GEMINI_UPSTREAM_ERROR' &&
      !err.message.includes('AIzaSySecretKeyNeverExpose')
  );

  const failing429Provider = new GeminiAnswerProvider({
    apiKey: secretEnv.GEMINI_API_KEY,
    clientOverride: {
      async generateContent() {
        throw new ApiError({ message: 'Quota exceeded', status: 429 });
      },
    },
  });
  await assert.rejects(
    () => failing429Provider.generateAnswer('Valid question about distributed consensus?'),
    (err: unknown) =>
      err instanceof HttpError && err.status === 429 && err.code === 'GEMINI_RATE_LIMITED'
  );

  const malformedProvider = new GeminiAnswerProvider({
    apiKey: secretEnv.GEMINI_API_KEY,
    clientOverride: {
      async generateContent() {
        return { text: 'not valid json {{{' };
      },
    },
  });
  await assert.rejects(
    () => malformedProvider.generateAnswer('Valid question about distributed consensus?'),
    (err: unknown) =>
      err instanceof HttpError && err.status === 502 && err.code === 'GEMINI_INVALID_RESPONSE'
  );

  // 5. Rate-limit enforcement on /api/dev/gemini-ask (max 10 req/min per IP)
  resetRateLimiterForTests();
  let saw429 = false;
  for (let i = 0; i < 12; i += 1) {
    const r = await workerEntry.fetch(
      new Request('https://payperask.workers.dev/api/dev/gemini-ask', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '203.0.113.200',
          [DEV_AI_BRIDGE_HEADER]: DEV_AI_BRIDGE_EXPECTED_VALUE,
        },
        body: JSON.stringify({ question: 'Testing live Gemini endpoint rate limit?' }),
      }),
      secretEnv
    );
    if (r.status === 429) {
      saw429 = true;
      break;
    }
  }
  assert.equal(saw429, true, 'Expected 429 rate limit on /api/dev/gemini-ask after 10 requests');

  // 6. Phase 2C — ElevenLabs Voice Synthesis, Caching, Fallbacks, Validation, Redaction & Health Probe
  resetRateLimiterForTests();
  resetElevenLabsAudioCacheForTests();

  // 6a. Secret redaction covers ElevenLabs `sk_...` keys and `xi-api-key` headers
  const redactedSk = redactSecretsFromText(
    'Upstream failed with xi-api-key: sk_a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6 and sk_live_9876543210abcdef123456'
  );
  assert.equal(redactedSk.includes('sk_a1b2c3d4'), false);
  assert.equal(redactedSk.includes('sk_live_9876'), false);
  assert.equal(redactedSk.includes('[REDACTED_ELEVENLABS_KEY]'), true);

  // 6b. Missing ELEVENLABS_API_KEY fails closed when ElevenLabsVoiceProvider is invoked directly
  const unconfiguredVoice = new ElevenLabsVoiceProvider({ apiKey: undefined });
  assert.equal(unconfiguredVoice.selectionMode, 'live_unconfigured');
  await assert.rejects(
    () => unconfiguredVoice.synthesize('Brief protocol summary.', 'el_aria_studio'),
    (err: unknown) => err instanceof HttpError && err.status === 503
  );

  // 6c. Voice ID 404 fallback + unpinned model 422 fallback + SHA-256 isolate cache hit
  const attemptedCalls: Array<{ url: string; modelId: string }> = [];
  const fallbackAwareFetch: typeof fetch = async (input, init) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const parsedBody = JSON.parse(String(init?.body ?? '{}')) as { model_id: string };
    attemptedCalls.push({ url: urlStr, modelId: parsedBody.model_id });

    // Primary Callum voice returns 404 -> provider should fall back to George (JBFqnCBsd6RMkjVDRZzb)
    if (urlStr.includes('N2lVS1w4EtoT3dr4eOWO')) {
      return new Response(JSON.stringify({ detail: { status: 'voice_not_found' } }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    // Primary model `eleven_flash_v2_5` returns 422 -> unpinned provider should fall back to `eleven_multilingual_v2`
    if (parsedBody.model_id === 'eleven_flash_v2_5') {
      return new Response(JSON.stringify({ detail: { status: 'model_not_found' } }), {
        status: 422,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(mockMp3Bytes, {
      status: 200,
      headers: { 'Content-Type': 'audio/mpeg' },
    });
  };

  const liveTtsProvider = new ElevenLabsVoiceProvider({
    apiKey: secretEnv.ELEVENLABS_API_KEY,
    fetchOverride: fallbackAwareFetch,
  });

  const synthOne = await liveTtsProvider.synthesize(
    'Solana x402 binds HTTP 402 quotes to SPL token settlement.',
    'el_marcus_brief'
  );
  assert.equal(synthOne.mode, 'LIVE');
  assert.equal(synthOne.audioContentType, 'audio/mpeg');
  assert.equal(Boolean(synthOne.audioBase64), true);
  assert.equal(attemptedCalls.length, 3);
  assert.equal(attemptedCalls[2]?.url.includes('JBFqnCBsd6RMkjVDRZzb'), true);
  assert.equal(attemptedCalls[2]?.modelId, 'eleven_multilingual_v2');

  // Re-synthesizing identical text + voice hits isolate SHA-256 cache (zero upstream calls)
  const synthCached = await liveTtsProvider.synthesize(
    'Solana x402 binds HTTP 402 quotes to SPL token settlement.',
    'el_marcus_brief'
  );
  assert.equal(synthCached.audioBase64, synthOne.audioBase64);
  assert.equal(attemptedCalls.length, 3, 'Expected cache hit without invoking fetch again');

  // 6d. Oversized audio stream (>5 MiB) is rejected safely with 502 ELEVENLABS_RESPONSE_TOO_LARGE
  const oversizedProvider = new ElevenLabsVoiceProvider({
    apiKey: secretEnv.ELEVENLABS_API_KEY,
    fetchOverride: async () =>
      new Response(new Uint8Array(5 * 1024 * 1024 + 1024), {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg' },
      }),
  });
  await assert.rejects(
    () => oversizedProvider.synthesize('Oversized audio stream test.', 'el_claire_research'),
    (err: unknown) =>
      err instanceof HttpError && err.status === 502 && err.code === 'ELEVENLABS_RESPONSE_TOO_LARGE'
  );

  // 6e. Upstream 401 redacts `sk_...` secret and maps to safe 502 ELEVENLABS_AUTH_ERROR
  const authFailProvider = new ElevenLabsVoiceProvider({
    apiKey: secretEnv.ELEVENLABS_API_KEY,
    fetchOverride: async () =>
      new Response(`Invalid xi-api-key ${secretEnv.ELEVENLABS_API_KEY}`, { status: 401 }),
  });
  await assert.rejects(
    () => authFailProvider.synthesize('Auth error redaction check.', 'el_devon_concise'),
    (err: unknown) =>
      err instanceof HttpError &&
      err.status === 502 &&
      err.code === 'ELEVENLABS_AUTH_ERROR' &&
      !err.message.includes('sk_elevenlabs_secret')
  );

  // 6f. Graceful degradation on /api/dev/gemini-ask when ELEVENLABS_API_KEY is absent or fails
  const geminiOnlyEnv: WorkerEnv = {
    ...secretEnv,
    ELEVENLABS_API_KEY: undefined,
  };
  const geminiOnlyRes = await handleDevGeminiAskPost(
    new Request('https://payperask.workers.dev/api/dev/gemini-ask', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [DEV_AI_BRIDGE_HEADER]: DEV_AI_BRIDGE_EXPECTED_VALUE,
        'X-PAYMENT': 'x402-v2 demo_sig=gemini_only;payer=7xKXtg2C',
      },
      body: JSON.stringify({
        question: 'What happens if Gemini is configured without ElevenLabs?',
        voiceId: 'el_aria_studio',
      }),
    }),
    geminiOnlyEnv,
    { ...ctx, requestId: 'req_gemini_only' },
    {},
    new AbortController().signal,
    { geminiClientOverride: validGenerator }
  );
  assert.equal(geminiOnlyRes.status, 200);
  const geminiOnlyPayload = (await geminiOnlyRes.json()) as {
    aiMode: string;
    voiceMode: string;
    voice: { mode: string; audioBase64?: string };
  };
  assert.equal(geminiOnlyPayload.aiMode, 'LIVE');
  assert.equal(geminiOnlyPayload.voiceMode, 'DEMO');
  assert.equal(geminiOnlyPayload.voice.mode, 'DEMO');
  assert.equal(geminiOnlyPayload.voice.audioBase64, undefined);

  // If ElevenLabs throws upstream 429 during /api/dev/gemini-ask, Gemini answer is preserved and voice falls back honestly to DEMO
  const quotaFallbackRes = await handleDevGeminiAskPost(
    new Request('https://payperask.workers.dev/api/dev/gemini-ask', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [DEV_AI_BRIDGE_HEADER]: DEV_AI_BRIDGE_EXPECTED_VALUE,
        'X-PAYMENT': 'x402-v2 demo_sig=tts_429;payer=7xKXtg2C',
      },
      body: JSON.stringify({
        question: 'How does PayPerAsk handle ElevenLabs quota exhaustion gracefully?',
        voiceId: 'el_aria_studio',
      }),
    }),
    secretEnv,
    { ...ctx, requestId: 'req_tts_fallback' },
    {},
    new AbortController().signal,
    {
      geminiClientOverride: validGenerator,
      elevenLabsFetchOverride: async () => new Response('Quota exceeded', { status: 429 }),
    }
  );
  assert.equal(quotaFallbackRes.status, 200);
  const quotaFallbackJson = (await quotaFallbackRes.json()) as {
    aiMode: string;
    voiceMode: string;
    voiceWarning?: { code: string };
  };
  assert.equal(quotaFallbackJson.aiMode, 'LIVE');
  assert.equal(quotaFallbackJson.voiceMode, 'DEMO');
  assert.equal(quotaFallbackJson.voiceWarning?.code, 'ELEVENLABS_RATE_LIMITED');

  // 6g. Controlled /api/dev/elevenlabs-tts endpoint guards (header, 402 payment, validation, binary MP3)
  const missingBridgeTts = await workerEntry.fetch(
    new Request('https://payperask.workers.dev/api/dev/elevenlabs-tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Hello world briefing.', voiceId: 'el_aria_studio' }),
    }),
    secretEnv
  );
  assert.equal(missingBridgeTts.status, 403);

  const unpaidTts = await workerEntry.fetch(
    new Request('https://payperask.workers.dev/api/dev/elevenlabs-tts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [DEV_AI_BRIDGE_HEADER]: DEV_AI_BRIDGE_EXPECTED_VALUE,
      },
      body: JSON.stringify({ text: 'Hello world briefing.', voiceId: 'el_aria_studio' }),
    }),
    secretEnv
  );
  assert.equal(unpaidTts.status, 402);

  const binaryTtsRes = await handleDevElevenLabsTtsPost(
    new Request('https://payperask.workers.dev/api/dev/elevenlabs-tts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
        [DEV_AI_BRIDGE_HEADER]: DEV_AI_BRIDGE_EXPECTED_VALUE,
        'X-PAYMENT': 'x402-v2 demo_sig=tts_bin;payer=7xKXtg2C',
      },
      body: JSON.stringify({
        text: 'Synthesize binary MP3 stream for HTML5 audio player.',
        voiceId: 'el_claire_research',
        responseFormat: 'binary',
      }),
    }),
    secretEnv,
    {
      requestId: 'req_tts_bin',
      clientIp: '198.51.100.44',
      startedAtMs: Date.now(),
      url: new URL('https://payperask.workers.dev/api/dev/elevenlabs-tts'),
    },
    {},
    new AbortController().signal,
    {
      elevenLabsFetchOverride: async () =>
        new Response(mockMp3Bytes, { status: 200, headers: { 'Content-Type': 'audio/mpeg' } }),
    }
  );
  assert.equal(binaryTtsRes.status, 200);
  assert.equal(binaryTtsRes.headers.get('Content-Type'), 'audio/mpeg');
  assert.equal(binaryTtsRes.headers.get('X-PayPerAsk-Voice-Mode'), 'LIVE');
  assert.equal(binaryTtsRes.headers.get('X-PayPerAsk-Payment-Mode'), 'DEMO');
  const binaryBytes = new Uint8Array(await binaryTtsRes.arrayBuffer());
  assert.equal(binaryBytes.byteLength, mockMp3Bytes.byteLength);

  // 6h. /api/health?verifyVoices=1 non-billable voice catalog probe
  resetElevenLabsAudioCacheForTests();
  const verifyVoicesResult = await verifyAvailableElevenLabsVoices({
    apiKey: secretEnv.ELEVENLABS_API_KEY,
    configuredModel: 'eleven_flash_v2_5',
    fetchOverride: async () =>
      new Response(
        JSON.stringify({
          voices: [
            { voice_id: '9BWtsMINqrJLrRacOk9x', name: 'Aria' },
            { voice_id: 'N2lVS1w4EtoT3dr4eOWO', name: 'Callum' },
            { voice_id: 'Xb7hH8MSUJpSbSDYk0k2', name: 'Alice' },
            { voice_id: 'cjVigY5qzO86Huf0OWal', name: 'Eric' },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      ),
  });
  assert.equal(verifyVoicesResult.reachable, true);
  assert.equal(verifyVoicesResult.totalVoicesReturned, 4);
  assert.equal(verifyVoicesResult.mappedProfilesAvailable.el_aria_studio, true);
  assert.equal(verifyVoicesResult.mappedProfilesAvailable.el_marcus_brief, true);
  assert.equal(verifyVoicesResult.mappedProfilesAvailable.el_claire_research, true);
  assert.equal(verifyVoicesResult.mappedProfilesAvailable.el_devon_concise, true);

  // 6i. Phase 2C.1 — Plan-restricted voice (402 paid_plan_required) fallback + fixed-sentence audition + testVoices=1 probe
  resetElevenLabsAudioCacheForTests();
  const planRestrictedCalls: string[] = [];
  const planFallbackProvider = new ElevenLabsVoiceProvider({
    apiKey: secretEnv.ELEVENLABS_API_KEY,
    fetchOverride: async (input) => {
      const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      planRestrictedCalls.push(urlStr);
      if (urlStr.includes('Xb7hH8MSUJpSbSDYk0k2')) {
        return new Response(
          JSON.stringify({ detail: { status: 'paid_plan_required', message: 'Library voice restricted' } }),
          { status: 402, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(mockMp3Bytes, {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg' },
      });
    },
  });
  const claireOut = await planFallbackProvider.synthesize(
    'PayPerAsk audio briefing ready on Solana x402.',
    'el_claire_research'
  );
  assert.equal(claireOut.mode, 'LIVE');
  assert.equal(claireOut.elevenLabsVoiceId, 'pFZP5JQG7iQjIQuC4Bku');
  assert.equal(planRestrictedCalls.length, 2);

  // Fixed-sentence audition (`audition: true`) works pre-payment and ignores arbitrary client text
  let capturedAuditionText = '';
  const auditionRes = await handleDevElevenLabsTtsPost(
    new Request('https://payperask.workers.dev/api/dev/elevenlabs-tts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [DEV_AI_BRIDGE_HEADER]: DEV_AI_BRIDGE_EXPECTED_VALUE,
      },
      body: JSON.stringify({
        audition: true,
        text: 'Attempt to inject arbitrary long unpaid text that must be ignored!',
        voiceId: 'el_devon_concise',
      }),
    }),
    secretEnv,
    {
      requestId: 'req_audition_1',
      clientIp: '198.51.100.88',
      startedAtMs: Date.now(),
      url: new URL('https://payperask.workers.dev/api/dev/elevenlabs-tts'),
    },
    {},
    new AbortController().signal,
    {
      elevenLabsFetchOverride: async (_input, init) => {
        const parsed = JSON.parse(String(init?.body ?? '{}')) as { text: string };
        capturedAuditionText = parsed.text;
        return new Response(mockMp3Bytes, {
          status: 200,
          headers: { 'Content-Type': 'audio/mpeg' },
        });
      },
    }
  );
  assert.equal(auditionRes.status, 200);
  assert.equal(
    capturedAuditionText,
    'PayPerAsk audio briefing ready on Solana x402.',
    'Audition mode must lock text strictly to VOICE_AUDITION_SAMPLE_TEXT'
  );

  // Genuine 4-voice synthesis verification (`synthesizeSample: true`)
  resetElevenLabsAudioCacheForTests();
  const synthProbe = await verifyAvailableElevenLabsVoices({
    apiKey: secretEnv.ELEVENLABS_API_KEY,
    configuredModel: 'eleven_flash_v2_5',
    synthesizeSample: true,
    fetchOverride: async (input) => {
      const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (urlStr.includes('/v2/voices')) {
        return new Response(
          JSON.stringify({
            voices: [
              { voice_id: '9BWtsMINqrJLrRacOk9x', name: 'Aria', category: 'premade' },
              { voice_id: 'N2lVS1w4EtoT3dr4eOWO', name: 'Callum', category: 'premade' },
              { voice_id: 'Xb7hH8MSUJpSbSDYk0k2', name: 'Alice', category: 'premade' },
              { voice_id: 'cjVigY5qzO86Huf0OWal', name: 'Eric', category: 'premade' },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(mockMp3Bytes, {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg' },
      });
    },
  });
  assert.equal(Boolean(synthProbe.synthesisVerification), true);
  for (const pid of ['el_aria_studio', 'el_marcus_brief', 'el_claire_research', 'el_devon_concise']) {
    const item = synthProbe.synthesisVerification?.profiles[pid];
    assert.equal(item?.synthesisOk, true, `Expected ${pid} synthesisOk === true`);
    assert.equal(item?.validMp3Header, true, `Expected ${pid} validMp3Header === true`);
  }

  console.log(
    '[PASS] All Phase 2C Gemini + ElevenLabs TTS, caching, security, validation, and DEMO separation tests passed.'
  );
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
