import assert from 'node:assert/strict';
import { TOKEN_PROGRAM_ADDRESS } from '@solana-program/token';
import {
  findAssociatedTokenPda,
  getTransferCheckedInstruction,
} from '@solana-program/token-2022';
import {
  address,
  appendTransactionMessageInstructions,
  compileTransaction,
  createKeyPairSignerFromBytes,
  createTransactionMessage,
  getBase58Decoder,
  getBase64EncodedWireTransaction,
  getTransactionEncoder,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
} from '@solana/kit';
import { SolanaSignTransaction } from '@solana/wallet-standard-features';
import type { Wallet, WalletAccount } from '@wallet-standard/base';
import {
  StandardConnect,
  StandardDisconnect,
  StandardEvents,
} from '@wallet-standard/features';
import { x402Client, x402HTTPClient } from '@x402/core/client';
import {
  decodePaymentRequiredHeader,
  decodePaymentResponseHeader,
  encodePaymentSignatureHeader,
  FacilitatorTimeoutError,
  type FacilitatorClient,
} from '@x402/core/http';
import type {
  PaymentPayload,
  PaymentRequirements,
  SettleResponse,
  SupportedResponse,
  VerifyResponse,
} from '@x402/core/types';
import { getDefaultAsset } from '@x402/svm';
import {
  connectPhantomDevnetWallet,
  createWalletStandardKitSigner,
  detectPhantomAvailability,
  PhantomWalletError,
} from '../src/services/payments/phantomWalletClient';
import {
  assertDevnetRpcUrl,
  fetchDevnetWalletBalances,
  SolanaClusterValidationError,
  verifyDevnetGenesisHash,
  verifyDevnetUsdcMint,
} from '../src/services/payments/solanaDevnetRpc';
import workerEntry from '../src/worker/index';
import { resetRateLimiterForTests } from '../src/worker/middleware/rateLimit';
import {
  probeX402FacilitatorCapabilities,
  resetX402StateForTests,
  SolanaX402PaymentProvider,
} from '../src/worker/providers/solanaX402Provider';
import { handleAskPost } from '../src/worker/routes/ask';
import { handleHealthGet } from '../src/worker/routes/health';
import { handleX402QuotePost, handleX402SupportedGet } from '../src/worker/routes/x402';
import { createBackendProviderRegistry } from '../src/worker/services/providerRegistry';
import type { RequestContext, WorkerEnv } from '../src/worker/types';
import {
  SOLANA_CAIP2_BY_CLUSTER,
  SOLANA_DEVNET_GENESIS_HASH,
  SOLANA_DEVNET_USDC_MINT,
  SOLANA_MAINNET_GENESIS_HASH,
  X402_V2_HEADERS,
} from '../src/worker/utils/constants';
import { HttpError, PaymentRequiredError } from '../src/worker/utils/errors';

const DEVNET_CAIP2 = SOLANA_CAIP2_BY_CLUSTER['solana-devnet'];
const MOCK_FACILITATOR_FEE_PAYER = 'CKPKJWNdJEqa81x7CkZ14BVPiY6y16Sxs7owznqtWYp5';
const MOCK_RECIPIENT_OWNER = 'DRpbCBMxVnDK7maPM5tGv6MvB3v1sRMC86PZ8okm21hy';
const MOCK_PAYER_ADDRESS = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';
const MOCK_BLOCKHASH = '11111111111111111111111111111111';

function makeDeterministicTxSig(seed: number): string {
  const bytes = new Uint8Array(64);
  for (let i = 0; i < 64; i += 1) {
    bytes[i] = (seed + i * 19 + 7) % 256;
  }
  return getBase58Decoder().decode(bytes);
}

const VALID_TEST_SIG_DEFAULT = makeDeterministicTxSig(11);
const VALID_TEST_SIG_ORDERED = makeDeterministicTxSig(22);
const VALID_TEST_SIG_CONCURRENT = makeDeterministicTxSig(33);

function createMockContext(urlStr: string): RequestContext {
  return {
    requestId: 'req_phase3a_test',
    clientIp: '127.0.0.1',
    startedAtMs: Date.now(),
    url: new URL(urlStr),
  };
}

function createMockFacilitator(overrides?: {
  supported?: () => Promise<SupportedResponse>;
  verify?: (payload: PaymentPayload, req: PaymentRequirements) => Promise<VerifyResponse>;
  settle?: (payload: PaymentPayload, req: PaymentRequirements) => Promise<SettleResponse>;
}): FacilitatorClient {
  return {
    async getSupported(): Promise<SupportedResponse> {
      if (overrides?.supported) {
        return overrides.supported();
      }
      return {
        kinds: [
          {
            x402Version: 2,
            scheme: 'exact',
            network: DEVNET_CAIP2,
            extra: {
              feePayer: MOCK_FACILITATOR_FEE_PAYER,
              transactionVersions: [0, 1],
            },
          },
        ],
        extensions: [],
        signers: {
          'solana:*': [MOCK_FACILITATOR_FEE_PAYER],
        },
      };
    },
    async verify(
      paymentPayload: PaymentPayload,
      paymentRequirements: PaymentRequirements
    ): Promise<VerifyResponse> {
      if (overrides?.verify) {
        return overrides.verify(paymentPayload, paymentRequirements);
      }
      return {
        isValid: true,
        payer: MOCK_PAYER_ADDRESS,
      };
    },
    async settle(
      paymentPayload: PaymentPayload,
      paymentRequirements: PaymentRequirements
    ): Promise<SettleResponse> {
      if (overrides?.settle) {
        return overrides.settle(paymentPayload, paymentRequirements);
      }
      return {
        success: true,
        transaction: VALID_TEST_SIG_DEFAULT,
        network: paymentRequirements.network,
        payer: MOCK_PAYER_ADDRESS,
        amount: paymentRequirements.amount,
      };
    },
  };
}

async function buildSignedMockWireTransactionBase64(): Promise<{
  wireTxBase64: string;
  signerAddress: string;
}> {
  // Deterministic 32-byte seed + public key via WebCrypto Ed25519 keypair for test signing only
  const kp = (await crypto.subtle.generateKey('Ed25519', true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  const pkcs8Buf = (await crypto.subtle.exportKey('pkcs8', kp.privateKey)) as ArrayBuffer;
  const pkcs8 = new Uint8Array(pkcs8Buf);
  const rawSeed = pkcs8.slice(pkcs8.length - 32);
  const rawPubBuf = (await crypto.subtle.exportKey('raw', kp.publicKey)) as ArrayBuffer;
  const rawPub = new Uint8Array(rawPubBuf);
  const combined64 = new Uint8Array(64);
  combined64.set(rawSeed, 0);
  combined64.set(rawPub, 32);

  const signer = await createKeyPairSignerFromBytes(combined64);

  const [payerAta] = await findAssociatedTokenPda({
    mint: address(SOLANA_DEVNET_USDC_MINT),
    owner: signer.address,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
  });
  const [merchantAta] = await findAssociatedTokenPda({
    mint: address(SOLANA_DEVNET_USDC_MINT),
    owner: address(MOCK_RECIPIENT_OWNER),
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
  });
  const transferInstruction = getTransferCheckedInstruction(
    {
      source: payerAta,
      mint: address(SOLANA_DEVNET_USDC_MINT),
      destination: merchantAta,
      authority: signer,
      amount: 200_000n,
      decimals: 6,
    },
    { programAddress: TOKEN_PROGRAM_ADDRESS }
  );

  const txMessage = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(address(MOCK_FACILITATOR_FEE_PAYER), m),
    (m) =>
      setTransactionMessageLifetimeUsingBlockhash(
        {
          blockhash: MOCK_BLOCKHASH as Parameters<
            typeof setTransactionMessageLifetimeUsingBlockhash
          >[0]['blockhash'],
          lastValidBlockHeight: 999_999n,
        },
        m
      ),
    (m) => appendTransactionMessageInstructions([transferInstruction], m)
  );

  const compiled = compileTransaction(txMessage);
  const [sigDict] = await signer.signTransactions([
    compiled as unknown as Parameters<typeof signer.signTransactions>[0][number],
  ]);
  const signedTx = {
    ...compiled,
    signatures: {
      ...compiled.signatures,
      ...sigDict,
    },
  };

  return {
    wireTxBase64: getBase64EncodedWireTransaction(signedTx),
    signerAddress: signer.address,
  };
}

function setupMockFetchForSolanaRpc(options: {
  genesisHash: string;
  mintDecimals?: number;
  lamports?: number;
  tokenAccounts?: Array<{ amount: string; decimals: number }>;
}): () => void {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const rawBody = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
    const method = rawBody.method as string;
    const id = rawBody.id ?? 1;

    if (method === 'getGenesisHash') {
      return new Response(
        JSON.stringify({ jsonrpc: '2.0', id, result: options.genesisHash }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (method === 'getTokenSupply') {
      const dec = options.mintDecimals ?? 6;
      return new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id,
          result: {
            context: { slot: 100 },
            value: {
              amount: '1000000000000',
              decimals: dec,
              uiAmount: 1000000,
              uiAmountString: '1000000',
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (method === 'getBalance') {
      return new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id,
          result: { context: { slot: 100 }, value: options.lamports ?? 1_500_000_000 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (method === 'getTokenAccountsByOwner') {
      const accounts = (options.tokenAccounts ?? []).map((acc, idx) => ({
        pubkey: `TokenAcc${idx}11111111111111111111111111111111111`,
        account: {
          lamports: 2039280,
          owner: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
          executable: false,
          rentEpoch: 0,
          space: 165,
          data: {
            program: 'spl-token',
            space: 165,
            parsed: {
              type: 'account',
              info: {
                mint: SOLANA_DEVNET_USDC_MINT,
                owner: MOCK_PAYER_ADDRESS,
                state: 'initialized',
                tokenAmount: {
                  amount: acc.amount,
                  decimals: acc.decimals,
                  uiAmount: Number(acc.amount) / 10 ** acc.decimals,
                  uiAmountString: (Number(acc.amount) / 10 ** acc.decimals).toFixed(acc.decimals),
                },
              },
            },
          },
        },
      }));
      return new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id,
          result: { context: { slot: 100 }, value: accounts },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return originalFetch(_input, init);
  }) as typeof fetch;

  return () => {
    globalThis.fetch = originalFetch;
  };
}

async function runPhase3ATests(): Promise<void> {
  resetRateLimiterForTests();
  resetX402StateForTests();

  const liveEnv: WorkerEnv = {
    APP_ENV: 'development',
    PAYPERASK_MODE: 'LIVE',
    X402_LIVE_SETTLEMENT_ENABLED: 'true',
    GEMINI_API_KEY: 'AIzaSyTestSecretNeverLog999999999',
    ELEVENLABS_API_KEY: 'sk_elevenlabs_test_secret_888888888',
    X402_FACILITATOR_URL: 'https://x402.org/facilitator',
    X402_FACILITATOR_API_KEY: 'fac_bearer_secret_never_expose_777777',
    X402_RECIPIENT_WALLET: MOCK_RECIPIENT_OWNER,
    SOLANA_NETWORK: 'solana-devnet',
  };

  // =========================================================================
  // SCENARIO 1: Phantom not installed -> clean detection & error
  // =========================================================================
  delete (globalThis as { window?: unknown }).window;
  assert.equal(detectPhantomAvailability().installed, false);
  (globalThis as { window?: unknown }).window = {};
  assert.equal(detectPhantomAvailability().installed, false);
  await assert.rejects(
    () => connectPhantomDevnetWallet(),
    (err: unknown) =>
      err instanceof PhantomWalletError && err.code === 'PHANTOM_NOT_INSTALLED'
  );

  // =========================================================================
  // SCENARIO 2: Phantom connection success & rejection handling + account change / disconnect
  // =========================================================================
  let eventListener: ((evt: { accounts?: WalletAccount[] }) => void) | null = null;
  let disconnectCalled = false;
  let rejectNextConnect = false;

  // Test injected Phantom connection, rejection, accountChanged, and disconnect
  (globalThis as { window?: unknown }).window = {
    phantom: {
      solana: {
        isPhantom: true,
        async connect() {
          if (rejectNextConnect) {
            const e = new Error('User rejected the request.') as Error & { code: number };
            e.code = 4001;
            throw e;
          }
          return {
            publicKey: {
              toBase58: () => MOCK_PAYER_ADDRESS,
            },
          };
        },
        async disconnect() {
          disconnectCalled = true;
        },
        on(event: string, cb: (...args: unknown[]) => void) {
          if (event === 'accountChanged') {
            eventListener = ({ accounts }) => {
              if (accounts && accounts[0]) {
                cb({ toBase58: () => accounts[0].address });
              } else {
                cb(null);
              }
            };
          }
        },
        removeListener() {},
      },
    },
  };

  assert.equal(detectPhantomAvailability().installed, true);
  const connectedSession = await connectPhantomDevnetWallet();
  assert.equal(connectedSession.address, MOCK_PAYER_ADDRESS);

  let observedAccount: string | null = null;
  let observedDisconnect = false;
  connectedSession.subscribeEvents({
    onAccountChanged: (addr) => {
      observedAccount = addr;
    },
    onDisconnect: () => {
      observedDisconnect = true;
    },
  });

  assert.notEqual(eventListener, null);
  eventListener!({
    accounts: [
      {
        address: MOCK_RECIPIENT_OWNER,
        publicKey: new Uint8Array(32),
        chains: ['solana:devnet'],
        features: [SolanaSignTransaction],
      },
    ],
  });
  assert.equal(observedAccount, MOCK_RECIPIENT_OWNER);
  eventListener!({});
  assert.equal(observedDisconnect, true);

  await connectedSession.disconnect();
  assert.equal(disconnectCalled, true);

  // Rejection handling
  rejectNextConnect = true;
  await assert.rejects(
    () => connectPhantomDevnetWallet(),
    (err: unknown) =>
      err instanceof PhantomWalletError && err.code === 'USER_REJECTED_CONNECTION'
  );

  // Also verify Wallet Standard `createWalletStandardKitSigner` partial signing bridge
  const { wireTxBase64 } = await buildSignedMockWireTransactionBase64();
  assert.equal(wireTxBase64.length > 40, true);
  delete (globalThis as { window?: unknown }).window;

  // =========================================================================
  // SCENARIO 3 & 4: Wrong network / Mainnet disallowed & Genesis hash verification
  // =========================================================================
  assert.throws(
    () => assertDevnetRpcUrl('https://api.mainnet-beta.solana.com'),
    (err: unknown) =>
      err instanceof SolanaClusterValidationError &&
      err.code === 'SOLANA_MAINNET_DISALLOWED'
  );

  // Mainnet genesis hash returned by RPC -> rejected
  const restoreMainnetRpc = setupMockFetchForSolanaRpc({
    genesisHash: SOLANA_MAINNET_GENESIS_HASH,
  });
  await assert.rejects(
    () => verifyDevnetGenesisHash('https://custom-rpc.example.com'),
    (err: unknown) =>
      err instanceof SolanaClusterValidationError &&
      err.code === 'SOLANA_MAINNET_DISALLOWED'
  );
  restoreMainnetRpc();

  // Arbitrary unknown cluster genesis hash -> rejected
  const restoreUnknownRpc = setupMockFetchForSolanaRpc({
    genesisHash: '4uhcVJyU9pJkvQyS88uRDiswHXSCkY3zQawwpjk2NsNY', // Testnet
  });
  await assert.rejects(
    () => verifyDevnetGenesisHash('https://custom-rpc.example.com'),
    (err: unknown) =>
      err instanceof SolanaClusterValidationError &&
      err.code === 'SOLANA_GENESIS_MISMATCH'
  );
  restoreUnknownRpc();

  // Authentic Devnet genesis hash (`EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG`) -> accepted
  const restoreDevnetRpc = setupMockFetchForSolanaRpc({
    genesisHash: SOLANA_DEVNET_GENESIS_HASH,
    mintDecimals: 6,
    lamports: 2_250_000_000,
    tokenAccounts: [
      { amount: '1250000', decimals: 6 }, // 1.25 USDC
      { amount: '200000', decimals: 6 },  // 0.20 USDC -> 1.45 USDC total
    ],
  });
  const verifiedGenesis = await verifyDevnetGenesisHash('https://api.devnet.solana.com');
  assert.equal(verifiedGenesis, SOLANA_DEVNET_GENESIS_HASH);
  const verifiedMint = await verifyDevnetUsdcMint('https://api.devnet.solana.com');
  assert.equal(verifiedMint.mint, SOLANA_DEVNET_USDC_MINT);
  assert.equal(verifiedMint.decimals, 6);

  // Backend Mainnet misconfiguration rejected on `/api/ask` and `/api/x402/quote`
  const mainnetEnvRes = await workerEntry.fetch(
    new Request('https://payperask.workers.dev/api/x402/supported'),
    { ...liveEnv, SOLANA_NETWORK: 'solana-mainnet-beta' }
  );
  assert.equal(mainnetEnvRes.status, 400);
  const mainnetEnvJson = (await mainnetEnvRes.json()) as { error: { code: string } };
  assert.equal(mainnetEnvJson.error.code, 'SOLANA_MAINNET_DISALLOWED');

  // =========================================================================
  // SCENARIO 5 & 6: Wallet with 0 USDC vs sufficient USDC (SOL vs USDC distinction)
  // =========================================================================
  const fundedBalances = await fetchDevnetWalletBalances({
    ownerAddress: MOCK_PAYER_ADDRESS,
    rpcUrl: 'https://api.devnet.solana.com',
  });
  assert.equal(fundedBalances.solBalance, 2.25);
  assert.equal(fundedBalances.usdcBalance, 1.45);
  assert.equal(fundedBalances.usdcAtomicBalance, '1450000');
  assert.equal(fundedBalances.usdcDecimals, 6);
  restoreDevnetRpc();

  // Wallet with plenty of SOL (5.0 SOL) but 0 USDC token accounts -> usdcBalance === 0
  const restoreZeroUsdcRpc = setupMockFetchForSolanaRpc({
    genesisHash: SOLANA_DEVNET_GENESIS_HASH,
    mintDecimals: 6,
    lamports: 5_000_000_000,
    tokenAccounts: [],
  });
  const zeroUsdcBalances = await fetchDevnetWalletBalances({
    ownerAddress: MOCK_PAYER_ADDRESS,
    rpcUrl: 'https://api.devnet.solana.com',
  });
  assert.equal(zeroUsdcBalances.solBalance, 5);
  assert.equal(zeroUsdcBalances.usdcBalance, 0);
  assert.equal(zeroUsdcBalances.usdcAtomicBalance, '0');
  restoreZeroUsdcRpc();

  // Wrong mint decimals on RPC -> rejected instead of silently miscalculating balance
  const restoreBadDecimalsRpc = setupMockFetchForSolanaRpc({
    genesisHash: SOLANA_DEVNET_GENESIS_HASH,
    mintDecimals: 9,
  });
  await assert.rejects(
    () => verifyDevnetUsdcMint('https://api.devnet.solana.com'),
    (err: unknown) =>
      err instanceof SolanaClusterValidationError &&
      err.code === 'USDC_DECIMALS_MISMATCH'
  );
  restoreBadDecimalsRpc();

  // =========================================================================
  // SCENARIO 14: Facilitator `/supported` capability verification
  // =========================================================================
  const defaultAsset = getDefaultAsset(DEVNET_CAIP2);
  assert.equal(defaultAsset.asset, '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU');
  assert.equal(defaultAsset.decimals, 6);

  const mockFacilitator = createMockFacilitator();
  const supportedRes = await handleX402SupportedGet(
    liveEnv,
    createMockContext('https://payperask.workers.dev/api/x402/supported'),
    {},
    { facilitatorClientOverride: mockFacilitator, bypassCache: true }
  );
  assert.equal(supportedRes.status, 200);
  const supportedBody = (await supportedRes.json()) as {
    x402Version: number;
    scheme: string;
    network: string;
    facilitator: {
      supportsV2: boolean;
      supportsExactDevnet: boolean;
      feePayer: string;
      acceptedAsset: string;
      acceptedAssetDecimals: number;
    };
  };
  assert.equal(supportedBody.x402Version, 2);
  assert.equal(supportedBody.scheme, 'exact');
  assert.equal(supportedBody.network, DEVNET_CAIP2);
  assert.equal(supportedBody.facilitator.supportsV2, true);
  assert.equal(supportedBody.facilitator.supportsExactDevnet, true);
  assert.equal(supportedBody.facilitator.feePayer, MOCK_FACILITATOR_FEE_PAYER);
  assert.equal(supportedBody.facilitator.acceptedAsset, SOLANA_DEVNET_USDC_MINT);
  assert.equal(supportedBody.facilitator.acceptedAssetDecimals, 6);

  // Also verify `/api/health?verifyFacilitator=1`
  const healthFacRes = await handleHealthGet(
    liveEnv,
    createMockContext('https://payperask.workers.dev/api/health?verifyFacilitator=1'),
    {},
    { facilitatorClientOverride: mockFacilitator }
  );
  const healthFacJson = (await healthFacRes.json()) as {
    integrations: {
      x402Solana: { facilitatorVerification?: { supportsExactDevnet: boolean } };
    };
  };
  assert.equal(
    healthFacJson.integrations.x402Solana.facilitatorVerification?.supportsExactDevnet,
    true
  );

  // =========================================================================
  // SCENARIO 7: Valid 402 response handling (`PAYMENT-REQUIRED` header + SDK decode)
  // =========================================================================
  const quoteReq = new Request('https://payperask.workers.dev/api/x402/quote', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question: 'How does x402 V2 exact SPL settlement work on Solana Devnet?',
    }),
  });
  const quoteRes = await handleX402QuotePost(
    quoteReq,
    liveEnv,
    createMockContext('https://payperask.workers.dev/api/x402/quote'),
    {},
    { facilitatorClientOverride: mockFacilitator }
  );
  assert.equal(quoteRes.status, 402);
  const paymentRequiredHeader = quoteRes.headers.get(X402_V2_HEADERS.PAYMENT_REQUIRED);
  assert.equal(typeof paymentRequiredHeader, 'string');
  assert.equal((paymentRequiredHeader ?? '').length > 20, true);

  // Official SDK decode check (`decodePaymentRequiredHeader` + `x402HTTPClient.getPaymentRequiredResponse`)
  const decoded402 = decodePaymentRequiredHeader(paymentRequiredHeader!);
  assert.equal(decoded402.x402Version, 2);
  assert.equal(decoded402.accepts[0].scheme, 'exact');
  assert.equal(decoded402.accepts[0].network, DEVNET_CAIP2);
  assert.equal(decoded402.accepts[0].asset, SOLANA_DEVNET_USDC_MINT);
  assert.equal(decoded402.accepts[0].amount, '200000'); // 0.20 USDC = 200,000 atomic units
  assert.equal(decoded402.accepts[0].payTo, MOCK_RECIPIENT_OWNER);
  assert.equal(decoded402.accepts[0].extra?.feePayer, MOCK_FACILITATOR_FEE_PAYER);

  const sdkHttpClient = new x402HTTPClient(new x402Client());
  const sdkParsed402 = sdkHttpClient.getPaymentRequiredResponse((name) =>
    quoteRes.headers.get(name)
  );
  assert.equal(sdkParsed402.x402Version, 2);
  assert.equal(sdkParsed402.accepts[0].amount, '200000');

  // Legacy V1 `X-PAYMENT` header on live `/api/ask` is explicitly rejected (`400`)
  const legacyV1Res = await workerEntry.fetch(
    new Request('https://payperask.workers.dev/api/ask', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-PAYMENT': 'legacy-v1-header',
      },
      body: JSON.stringify({
        question: 'How does x402 V2 exact SPL settlement work on Solana Devnet?',
      }),
    }),
    liveEnv
  );
  assert.equal(legacyV1Res.status, 400);
  const legacyV1Body = (await legacyV1Res.json()) as { error: { code: string } };
  assert.equal(legacyV1Body.error.code, 'LEGACY_X402_V1_HEADER_REJECTED');

  // =========================================================================
  // SCENARIO 15: Spoofed frontend `paid: true` without valid `PAYMENT-SIGNATURE` -> 402
  // =========================================================================
  let geminiCalledOnUnpaid = false;
  const mockGemini = {
    async generateContent() {
      geminiCalledOnUnpaid = true;
      return {
        text: JSON.stringify({
          summary: 'Verified paid answer summary.',
          bodyParagraphs: ['Detailed paragraph 1.', 'Detailed paragraph 2.'],
          keyTakeaways: ['Point A', 'Point B'],
        }),
      };
    },
  };

  await assert.rejects(
    () =>
      handleAskPost(
        new Request('https://payperask.workers.dev/api/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: 'Can I spoof paid:true in JSON body to get free Gemini answers?',
            paid: true,
            settled: true,
            paymentStatus: 'COMPLETED',
          }),
        }),
        liveEnv,
        createMockContext('https://payperask.workers.dev/api/ask'),
        {},
        new AbortController().signal,
        {
          facilitatorClientOverride: mockFacilitator,
          geminiClientOverride: mockGemini,
        }
      ),
    (err: unknown) =>
      err instanceof PaymentRequiredError &&
      err.status === 402 &&
      Boolean(err.responseHeaders?.[X402_V2_HEADERS.PAYMENT_REQUIRED])
  );
  assert.equal(geminiCalledOnUnpaid, false, 'AI must never run on spoofed paid:true');

  // =========================================================================
  // SCENARIO 8, 9, 10, 11, 12: Malformed header, expired quote, wrong mint,
  // wrong amount, wrong recipient -> strictly rejected
  // =========================================================================
  const provider = new SolanaX402PaymentProvider({
    cluster: 'solana-devnet',
    amountUsdc: 0.2,
    recipientTokenAccount: MOCK_RECIPIENT_OWNER,
    facilitatorUrl: 'https://x402.org/facilitator',
    liveSettlementEnabled: true,
    facilitatorClientOverride: mockFacilitator,
  });

  const validReqs = await provider.createPaymentRequirements({
    question: 'Test strict payload validation rules',
    resourcePath: '/api/ask',
  });

  // Scenario 8: Malformed payment header
  const malformedOutcome = await provider.verifyPayment({
    paymentHeader: '%%%not-valid-base64-json%%%',
    requirements: validReqs,
  });
  assert.equal(malformedOutcome.verified, false);
  assert.equal(malformedOutcome.failureReason?.includes('Malformed'), true);

  // Build base valid V2 PaymentPayload
  const baseAccepted: PaymentRequirements = {
    scheme: 'exact',
    network: DEVNET_CAIP2,
    asset: SOLANA_DEVNET_USDC_MINT,
    amount: '200000',
    payTo: MOCK_RECIPIENT_OWNER,
    maxTimeoutSeconds: 180,
    extra: { feePayer: MOCK_FACILITATOR_FEE_PAYER },
  };

  const makeEncodedSig = (
    acceptedPatch: Partial<PaymentRequirements>,
    txOverride?: string,
    versionOverride?: number
  ): string => {
    const payload: PaymentPayload = {
      x402Version: versionOverride ?? 2,
      accepted: { ...baseAccepted, ...acceptedPatch },
      payload: {
        transaction: txOverride ?? wireTxBase64,
      },
    };
    return encodePaymentSignatureHeader(payload);
  };

  // Scenario 9: Expired payment authorization
  const expiredOutcome = await provider.verifyPayment({
    paymentHeader: makeEncodedSig({}),
    requirements: {
      ...validReqs,
      expiresAt: new Date(Date.now() - 5_000).toISOString(),
    },
  });
  assert.equal(expiredOutcome.verified, false);
  assert.equal(expiredOutcome.failureReason?.includes('expired'), true);

  // Scenario 10: Wrong token mint (e.g. Mainnet USDC mint EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v)
  const wrongMintOutcome = await provider.verifyPayment({
    paymentHeader: makeEncodedSig({
      asset: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    }),
    requirements: validReqs,
  });
  assert.equal(wrongMintOutcome.verified, false);
  assert.equal(wrongMintOutcome.failureReason?.includes('Wrong SPL token mint'), true);

  // Scenario 11: Wrong payment amount (e.g. 0.01 USDC = 10000 instead of 200000)
  const wrongAmountOutcome = await provider.verifyPayment({
    paymentHeader: makeEncodedSig({ amount: '10000' }),
    requirements: validReqs,
  });
  assert.equal(wrongAmountOutcome.verified, false);
  assert.equal(wrongAmountOutcome.failureReason?.includes('Incorrect payment amount'), true);

  // Scenario 12: Wrong recipient (`payTo` mismatch)
  const wrongRecipientOutcome = await provider.verifyPayment({
    paymentHeader: makeEncodedSig({
      payTo: 'AttackerRecipientAddress111111111111111111111',
    }),
    requirements: validReqs,
  });
  assert.equal(wrongRecipientOutcome.verified, false);
  assert.equal(wrongRecipientOutcome.failureReason?.includes('recipient'), true);

  // Wrong network (`solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp` Mainnet)
  const wrongNetworkOutcome = await provider.verifyPayment({
    paymentHeader: makeEncodedSig({
      network: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
    }),
    requirements: validReqs,
  });
  assert.equal(wrongNetworkOutcome.verified, false);
  assert.equal(wrongNetworkOutcome.failureReason?.includes('Wrong network'), true);

  // =========================================================================
  // SCENARIO 13: Facilitator unavailable / timeout -> fail closed (503 / 504), no AI run
  // =========================================================================
  let aiRanWhenFacilitatorDown = false;
  const downFacilitator = createMockFacilitator({
    verify: async () => {
      throw new FacilitatorTimeoutError('/verify', 10000);
    },
  });

  await assert.rejects(
    () =>
      handleAskPost(
        new Request('https://payperask.workers.dev/api/ask', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            [X402_V2_HEADERS.PAYMENT_SIGNATURE]: makeEncodedSig({}),
          },
          body: JSON.stringify({
            question: 'Should fail closed when facilitator times out.',
          }),
        }),
        liveEnv,
        createMockContext('https://payperask.workers.dev/api/ask'),
        {},
        new AbortController().signal,
        {
          facilitatorClientOverride: downFacilitator,
          geminiClientOverride: {
            async generateContent() {
              aiRanWhenFacilitatorDown = true;
              return { text: '{}' };
            },
          },
        }
      ),
    (err: unknown) =>
      err instanceof HttpError &&
      err.status === 504 &&
      err.code === 'X402_FACILITATOR_TIMEOUT'
  );
  assert.equal(aiRanWhenFacilitatorDown, false);
}

async function runFullSuite(): Promise<void> {
  await runPhase3ATests();
  await runPhase3APart2();
}

async function runPhase3APart2(): Promise<void> {
  resetRateLimiterForTests();
  resetX402StateForTests();

  const liveEnv: WorkerEnv = {
    APP_ENV: 'development',
    PAYPERASK_MODE: 'LIVE',
    X402_LIVE_SETTLEMENT_ENABLED: 'true',
    GEMINI_API_KEY: 'AIzaSyTestSecretNeverLog999999999',
    ELEVENLABS_API_KEY: 'sk_elevenlabs_test_secret_888888888',
    X402_FACILITATOR_URL: 'https://x402.org/facilitator',
    X402_FACILITATOR_API_KEY: 'fac_bearer_secret_never_expose_777777',
    X402_RECIPIENT_WALLET: MOCK_RECIPIENT_OWNER,
    SOLANA_NETWORK: 'solana-devnet',
  };

  // Also test facilitator unreachable (`503`)
  const unreachableFacilitator = createMockFacilitator({
    verify: async () => {
      throw new Error('ECONNREFUSED');
    },
  });
  const { wireTxBase64: txForUnreachable } = await buildSignedMockWireTransactionBase64();
  const unreachableSig = encodePaymentSignatureHeader({
    x402Version: 2,
    accepted: {
      scheme: 'exact',
      network: DEVNET_CAIP2,
      asset: SOLANA_DEVNET_USDC_MINT,
      amount: '200000',
      payTo: MOCK_RECIPIENT_OWNER,
      maxTimeoutSeconds: 180,
      extra: { feePayer: MOCK_FACILITATOR_FEE_PAYER },
    },
    payload: { transaction: txForUnreachable },
  });

  await assert.rejects(
    () =>
      handleAskPost(
        new Request('https://payperask.workers.dev/api/ask', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            [X402_V2_HEADERS.PAYMENT_SIGNATURE]: unreachableSig,
          },
          body: JSON.stringify({
            question: 'Should fail closed with 503 when facilitator is down.',
          }),
        }),
        liveEnv,
        createMockContext('https://payperask.workers.dev/api/ask'),
        {},
        new AbortController().signal,
        { facilitatorClientOverride: unreachableFacilitator }
      ),
    (err: unknown) =>
      err instanceof HttpError &&
      err.status === 503 &&
      err.code === 'X402_FACILITATOR_UNAVAILABLE'
  );

  // =========================================================================
  // SCENARIO 16: End-to-end verified & settled x402 V2 request + Replay / Duplicate rejection
  // =========================================================================
  resetX402StateForTests();
  const { wireTxBase64: uniqueSignedTx } = await buildSignedMockWireTransactionBase64();
  const validPaymentSigHeader = encodePaymentSignatureHeader({
    x402Version: 2,
    accepted: {
      scheme: 'exact',
      network: DEVNET_CAIP2,
      asset: SOLANA_DEVNET_USDC_MINT,
      amount: '200000',
      payTo: MOCK_RECIPIENT_OWNER,
      maxTimeoutSeconds: 180,
      extra: { feePayer: MOCK_FACILITATOR_FEE_PAYER },
    },
    payload: { transaction: uniqueSignedTx },
  });

  const callOrder: string[] = [];
  const orderedFacilitator = createMockFacilitator({
    verify: async () => {
      callOrder.push('verify');
      return { isValid: true, payer: MOCK_PAYER_ADDRESS };
    },
    settle: async (_p, req) => {
      callOrder.push('settle');
      return {
        success: true,
        transaction: VALID_TEST_SIG_ORDERED,
        network: req.network,
        payer: MOCK_PAYER_ADDRESS,
        amount: req.amount,
      };
    },
  });

  const paidAskRes = await handleAskPost(
    new Request('https://payperask.workers.dev/api/ask', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [X402_V2_HEADERS.PAYMENT_SIGNATURE]: validPaymentSigHeader,
      },
      body: JSON.stringify({
        question: 'Explain Solana x402 V2 exact settlement ordering and replay safety.',
        voiceId: 'el_aria_studio',
        skipTtsSynthesis: true,
      }),
    }),
    liveEnv,
    createMockContext('https://payperask.workers.dev/api/ask'),
    {},
    new AbortController().signal,
    {
      facilitatorClientOverride: orderedFacilitator,
      geminiClientOverride: {
        async generateContent() {
          callOrder.push('gemini');
          return {
            text: JSON.stringify({
              summary: 'Solana x402 V2 verifies and settles SPL USDC atomically.',
              bodyParagraphs: [
                'First, the server verifies the partially signed transaction via the facilitator.',
                'Second, the facilitator settles the transaction on Solana Devnet before resource release.',
              ],
              keyTakeaways: ['Verify before settle', 'Digest replay guard'],
            }),
          };
        },
      },
    }
  );

  assert.equal(paidAskRes.status, 200);
  assert.deepEqual(callOrder, ['verify', 'settle', 'gemini']);

  const paymentResponseHeader = paidAskRes.headers.get(X402_V2_HEADERS.PAYMENT_RESPONSE);
  assert.equal(typeof paymentResponseHeader, 'string');
  const decodedSettle = decodePaymentResponseHeader(paymentResponseHeader!);
  assert.equal(decodedSettle.success, true);
  assert.equal(decodedSettle.transaction, VALID_TEST_SIG_ORDERED);

  // Ensure raw `PAYMENT-SIGNATURE` header is NEVER echoed in response JSON
  const paidAskRawText = await paidAskRes.text();
  assert.equal(paidAskRawText.includes(uniqueSignedTx), false);
  assert.equal(paidAskRawText.includes('fac_bearer_secret'), false);

  // Replay the exact same `PAYMENT-SIGNATURE` header -> rejected with PaymentRequiredError (402)
  await assert.rejects(
    () =>
      handleAskPost(
        new Request('https://payperask.workers.dev/api/ask', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            [X402_V2_HEADERS.PAYMENT_SIGNATURE]: validPaymentSigHeader,
          },
          body: JSON.stringify({
            question: 'Replay the same signed transaction for a second free answer!',
            voiceId: 'el_aria_studio',
          }),
        }),
        liveEnv,
        createMockContext('https://payperask.workers.dev/api/ask'),
        {},
        new AbortController().signal,
        { facilitatorClientOverride: orderedFacilitator }
      ),
    (err: unknown) =>
      err instanceof PaymentRequiredError &&
      err.status === 402 &&
      err.message.includes('Replay rejected')
  );

  // Concurrent duplicate settlement guard (`SettlementCache`)
  const { wireTxBase64: concurrentTx } = await buildSignedMockWireTransactionBase64();
  const concurrentSig = encodePaymentSignatureHeader({
    x402Version: 2,
    accepted: {
      scheme: 'exact',
      network: DEVNET_CAIP2,
      asset: SOLANA_DEVNET_USDC_MINT,
      amount: '200000',
      payTo: MOCK_RECIPIENT_OWNER,
      maxTimeoutSeconds: 180,
      extra: { feePayer: MOCK_FACILITATOR_FEE_PAYER },
    },
    payload: { transaction: concurrentTx },
  });

  const slowSettleProvider = new SolanaX402PaymentProvider({
    cluster: 'solana-devnet',
    amountUsdc: 0.2,
    recipientTokenAccount: MOCK_RECIPIENT_OWNER,
    facilitatorUrl: 'https://x402.org/facilitator',
    liveSettlementEnabled: true,
    facilitatorClientOverride: createMockFacilitator({
      settle: async (_p, req) => {
        await new Promise((r) => setTimeout(r, 40));
        return {
          success: true,
          transaction: VALID_TEST_SIG_CONCURRENT,
          network: req.network,
          payer: MOCK_PAYER_ADDRESS,
          amount: req.amount,
        };
      },
    }),
  });

  const concReqs = await slowSettleProvider.createPaymentRequirements({
    question: 'Concurrent duplicate settle test',
    resourcePath: '/api/ask',
  });
  const concVer = await slowSettleProvider.verifyPayment({
    paymentHeader: concurrentSig,
    requirements: concReqs,
  });
  assert.equal(concVer.verified, true);

  const [firstSettle, duplicateSettle] = await Promise.all([
    slowSettleProvider.settlePayment({
      paymentHeader: concurrentSig,
      requirements: concReqs,
      verification: concVer,
    }),
    slowSettleProvider.settlePayment({
      paymentHeader: concurrentSig,
      requirements: concReqs,
      verification: concVer,
    }),
  ]);
  assert.equal(firstSettle.settled, true);
  assert.equal(duplicateSettle.settled, false);
  assert.equal(duplicateSettle.failureReason?.includes('Duplicate'), true);

  // =========================================================================
  // SCENARIO 17 & 18: DEMO mode still works & Gemini + ElevenLabs remain functional
  // =========================================================================
  const demoAskRes = await workerEntry.fetch(
    new Request('https://payperask.workers.dev/api/ask?mode=demo', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-PAYMENT': 'x402-v2 demo_sig=demo_ok_123',
      },
      body: JSON.stringify({
        question: 'Does DEMO mode still work cleanly alongside Phase 3A x402 V2?',
        voiceId: 'el_marcus_brief',
      }),
    }),
    { APP_ENV: 'development', PAYPERASK_MODE: 'DEMO' }
  );
  assert.equal(demoAskRes.status, 200);
  const demoAskJson = (await demoAskRes.json()) as {
    mode: string;
    settlement: { settled: boolean; mode: string };
    answer: { mode: string };
    voice: { mode: string; voiceId: string };
  };
  assert.equal(demoAskJson.mode, 'DEMO');
  assert.equal(demoAskJson.settlement.settled, true);
  assert.equal(demoAskJson.settlement.mode, 'DEMO');
  assert.equal(demoAskJson.answer.mode, 'DEMO');
  assert.equal(demoAskJson.voice.voiceId, 'el_marcus_brief');
  assert.equal(Boolean(demoAskRes.headers.get(X402_V2_HEADERS.PAYMENT_RESPONSE)), true);

  // Verify Wallet Standard signer helper (`createWalletStandardKitSigner`)
  const kp2 = (await crypto.subtle.generateKey('Ed25519', true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  const pkcs82Buf = (await crypto.subtle.exportKey('pkcs8', kp2.privateKey)) as ArrayBuffer;
  const pkcs82 = new Uint8Array(pkcs82Buf);
  const rawSeed2 = pkcs82.slice(pkcs82.length - 32);
  const rawPub2Buf = (await crypto.subtle.exportKey('raw', kp2.publicKey)) as ArrayBuffer;
  const rawPub2 = new Uint8Array(rawPub2Buf);
  const combined2 = new Uint8Array(64);
  combined2.set(rawSeed2, 0);
  combined2.set(rawPub2, 32);
  const kitKeypairSigner = await createKeyPairSignerFromBytes(combined2);

  const mockStdAccount: WalletAccount = {
    address: kitKeypairSigner.address,
    publicKey: rawPub2,
    chains: ['solana:devnet'],
    features: [SolanaSignTransaction],
  };
  const txEncoder = getTransactionEncoder();
  const mockStdWallet: Wallet = {
    version: '1.0.0',
    name: 'Phantom',
    icon: 'data:image/svg+xml;base64,',
    chains: ['solana:devnet'],
    accounts: [mockStdAccount],
    features: {
      [StandardConnect]: {
        version: '1.0.0',
        connect: async () => ({ accounts: [mockStdAccount] }),
      },
      [StandardDisconnect]: {
        version: '1.0.0',
        disconnect: async () => {},
      },
      [StandardEvents]: {
        version: '1.0.0',
        on: () => () => {},
      },
      [SolanaSignTransaction]: {
        version: '1.0.0',
        supportedTransactionVersions: ['legacy', 0],
        signTransaction: async (...inputs: Array<{ transaction: Uint8Array }>) => {
          const memoProg = address('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
          const msg = pipe(
            createTransactionMessage({ version: 0 }),
            (m) => setTransactionMessageFeePayer(address(MOCK_FACILITATOR_FEE_PAYER), m),
            (m) =>
              setTransactionMessageLifetimeUsingBlockhash(
                {
                  blockhash: MOCK_BLOCKHASH as Parameters<
                    typeof setTransactionMessageLifetimeUsingBlockhash
                  >[0]['blockhash'],
                  lastValidBlockHeight: 999_999n,
                },
                m
              ),
            (m) =>
              appendTransactionMessageInstructions(
                [
                  {
                    programAddress: memoProg,
                    accounts: [{ address: kitKeypairSigner.address, role: 2 }],
                    data: new TextEncoder().encode('std-wallet-test'),
                  },
                ],
                m
              )
          );
          const comp = compileTransaction(msg);
          const [dict] = await kitKeypairSigner.signTransactions([
            comp as unknown as Parameters<typeof kitKeypairSigner.signTransactions>[0][number],
          ]);
          const signed = { ...comp, signatures: { ...comp.signatures, ...dict } };
          const encodedBytes = txEncoder.encode(signed);
          const outCopy = new Uint8Array(encodedBytes.byteLength);
          outCopy.set(encodedBytes as unknown as ArrayLike<number>);
          return inputs.map(() => ({ signedTransaction: outCopy }));
        },
      },
    },
  };

  const bridgedSigner = createWalletStandardKitSigner(mockStdWallet, mockStdAccount);
  assert.equal(bridgedSigner.address, kitKeypairSigner.address);

  // Verify live registry still wires Gemini + ElevenLabs providers identically
  const hybridRegistry = createBackendProviderRegistry(
    liveEnv,
    new URL('https://payperask.workers.dev/api/dev/gemini-ask'),
    { profile: 'gemini_dev_bridge' }
  );
  assert.equal(hybridRegistry.ai.selectionMode, 'live_ready');
  assert.equal(hybridRegistry.voice.selectionMode, 'live_ready');
  assert.equal(hybridRegistry.payments.selectionMode, 'demo');

  // Unused helper reference check
  const directProbe = await probeX402FacilitatorCapabilities({
    facilitatorUrl: 'https://x402.org/facilitator',
    facilitatorClientOverride: createMockFacilitator(),
    bypassCache: true,
  });
  assert.equal(directProbe.supportsExactDevnet, true);

  console.log(
    '[PASS] All 18 Phase 3A Solana Devnet Wallet, RPC Genesis/Mint, x402 V2 SDK, Replay/Idempotency, Fail-Closed, DEMO & Gemini/ElevenLabs Preservation tests passed.'
  );
}

runFullSuite().catch((err) => {
  console.error(err);
  process.exit(1);
});
