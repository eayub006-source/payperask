import assert from 'node:assert/strict';
import workerEntry from '../src/worker/index';
import type { WorkerEnv } from '../src/worker/types';
import { resetRateLimiterForTests } from '../src/worker/middleware/rateLimit';
import {
  createBackendProviderRegistry,
  executeVerifiedPaidBriefing,
} from '../src/worker/services/providerRegistry';
import { PaymentRequiredError, UnconfiguredProviderError } from '../src/worker/utils/errors';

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
  assert.equal(healthJson.integrations.gemini.enabled, false);
  assert.equal(healthJson.integrations.elevenlabs.configured, true);
  assert.equal(healthJson.integrations.x402Solana.configured, true);

  const configRes = await workerEntry.fetch(
    new Request('https://payperask.workers.dev/api/config'),
    secretEnv
  );
  assert.equal(configRes.status, 200);
  const configText = await configRes.text();
  assert.equal(configText.includes('AIzaSySecretKeyNeverExpose'), false);
  assert.equal(configText.includes('sk_elevenlabs_secret'), false);
  assert.equal(configText.includes('8xDemoVaultRecipientTokenAccount'), false);

  // 2. Provider selection & payment gate invariants
  const demoRegistry = createBackendProviderRegistry(
    {},
    new URL('https://payperask.workers.dev/api/ask'),
    { preferLiveTargets: false }
  );
  assert.equal(demoRegistry.ai.selectionMode, 'demo');
  assert.equal(demoRegistry.voice.selectionMode, 'demo');
  assert.equal(demoRegistry.payments.selectionMode, 'demo');

  // Unpaid call must throw PaymentRequiredError BEFORE AI generation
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

  // Live target registry must fail closed (UnconfiguredProviderError) and never fake live output
  const liveRegistry = createBackendProviderRegistry(
    secretEnv,
    new URL('https://payperask.workers.dev/api/ask'),
    { preferLiveTargets: true }
  );
  assert.equal(liveRegistry.ai.selectionMode, 'live_unconfigured');
  assert.equal(liveRegistry.voice.selectionMode, 'live_unconfigured');
  assert.equal(liveRegistry.payments.selectionMode, 'live_unconfigured');

  await assert.rejects(
    () =>
      executeVerifiedPaidBriefing({
        registry: liveRegistry,
        question: 'Explain Solana x402 V2 exact scheme replay protection.',
        voiceId: 'el_aria_studio',
        resourcePath: '/api/ask',
        paymentHeader: 'x402-v2 live_sig=attempt',
      }),
    (err: unknown) => err instanceof UnconfiguredProviderError && err.status === 503
  );

  console.log('[PASS] All Worker unit & security invariant assertions succeeded.');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
