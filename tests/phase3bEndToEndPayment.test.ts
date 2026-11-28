import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
} from '@solana/kit';
import {
  encodePaymentSignatureHeader,
  type FacilitatorClient,
} from '@x402/core/http';
import type {
  PaymentPayload,
  PaymentRequirements,
  SettleResponse,
  SupportedResponse,
  VerifyResponse,
} from '@x402/core/types';
import {
  DEFAULT_ASSETS,
  normalizeNetwork,
  SOLANA_DEVNET_CAIP2 as SDK_SOLANA_DEVNET_CAIP2,
  USDC_DEVNET_ADDRESS as SDK_USDC_DEVNET_ADDRESS,
} from '@x402/svm';
import {
  SOLANA_DEVNET_CAIP2 as FRONTEND_SOLANA_DEVNET_CAIP2,
  SOLANA_DEVNET_GENESIS_HASH as FRONTEND_SOLANA_DEVNET_GENESIS_HASH,
} from '../src/services/payments/solanaDevnetRpc';
import {
  isFacilitatorBackedX402Quote,
  PostSettlementExecutionError,
  requestX402DevnetQuote,
  submitSignedX402Ask,
} from '../src/services/payments/x402ClientService';
import type { PaymentQuote } from '../src/types';
import { resetRateLimiterForTests } from '../src/worker/middleware/rateLimit';
import type { GenAIContentGenerator } from '../src/worker/providers/geminiProvider';
import {
  deriveMerchantUsdcAta,
  isValidSolanaTxSignature,
  verifySolanaTransferTransactionIndependently,
} from '../src/worker/providers/solanaTxVerifier';
import {
  resetX402StateForTests,
  SolanaX402PaymentProvider,
  verifyLiveVoiceReceiptToken,
} from '../src/worker/providers/solanaX402Provider';
import { handleAskPost } from '../src/worker/routes/ask';
import { handleConfigGet } from '../src/worker/routes/config';
import { handleDevElevenLabsTtsPost } from '../src/worker/routes/devElevenLabsTts';
import { DEV_AI_BRIDGE_EXPECTED_VALUE, DEV_AI_BRIDGE_HEADER } from '../src/worker/routes/devGeminiAsk';
import { handleX402QuotePost } from '../src/worker/routes/x402';
import type { RequestContext, WorkerEnv } from '../src/worker/types';
import {
  SOLANA_CAIP2_BY_CLUSTER,
  SOLANA_DEVNET_GENESIS_HASH,
  SOLANA_DEVNET_USDC_MINT,
  X402_V2_HEADERS,
} from '../src/worker/utils/constants';
import { HttpError, PaymentRequiredError } from '../src/worker/utils/errors';

const DEVNET_CAIP2 = SOLANA_CAIP2_BY_CLUSTER['solana-devnet'];
const MAINNET_CAIP2 = SOLANA_CAIP2_BY_CLUSTER['solana-mainnet-beta'];
const MOCK_FACILITATOR_FEE_PAYER = 'CKPKJWNdJEqa81x7CkZ14BVPiY6y16Sxs7owznqtWYp5';
const MOCK_MERCHANT_OWNER = 'DRpbCBMxVnDK7maPM5tGv6MvB3v1sRMC86PZ8okm21hy';
const WRONG_MERCHANT_OWNER = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';
const MOCK_BLOCKHASH = '11111111111111111111111111111111';

function createValidBase58Signature(seedByte: number): string {
  const bytes = new Uint8Array(64);
  for (let i = 0; i < 64; i += 1) {
    bytes[i] = (seedByte + i * 17 + 13) % 256;
  }
  return getBase58Decoder().decode(bytes);
}

function createMockContext(urlStr: string, requestId = 'req_phase3b_test'): RequestContext {
  return {
    requestId,
    clientIp: '127.0.0.1',
    startedAtMs: Date.now(),
    url: new URL(urlStr),
  };
}

async function generateTestSigner() {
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
  return createKeyPairSignerFromBytes(combined64);
}

interface BuildWireTxOptions {
  amountAtomic?: bigint;
  decimals?: number;
  mintAddress?: string;
  destinationAddress?: string;
  recipientOwnerAddress?: string;
  feePayerAddress?: string;
  corruptSignature?: boolean;
  omitSignature?: boolean;
  useFeePayerAsAuthority?: boolean;
  memoNonce?: string;
}

async function buildSignedSplTransferWireTx(options: BuildWireTxOptions = {}): Promise<{
  wireTxBase64: string;
  payerAddress: string;
  destinationAta: string;
}> {
  const signer = await generateTestSigner();
  const mintAddr = options.mintAddress ?? SOLANA_DEVNET_USDC_MINT;
  const recipientOwner = options.recipientOwnerAddress ?? MOCK_MERCHANT_OWNER;
  const feePayerAddr = options.feePayerAddress ?? MOCK_FACILITATOR_FEE_PAYER;

  const [payerAta] = await findAssociatedTokenPda({
    mint: address(mintAddr),
    owner: signer.address,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
  });

  const [derivedMerchantAta] = await findAssociatedTokenPda({
    mint: address(mintAddr),
    owner: address(recipientOwner),
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
  });

  const destinationAta = options.destinationAddress ?? derivedMerchantAta;

  const transferInstruction = options.useFeePayerAsAuthority
    ? {
        ...getTransferCheckedInstruction(
          {
            source: payerAta,
            mint: address(mintAddr),
            destination: address(destinationAta),
            authority: signer,
            amount: options.amountAtomic ?? 200_000n,
            decimals: options.decimals ?? 6,
          },
          { programAddress: TOKEN_PROGRAM_ADDRESS }
        ),
        accounts: [
          { address: payerAta, role: 1 },
          { address: address(mintAddr), role: 0 },
          { address: address(destinationAta), role: 1 },
          { address: address(feePayerAddr), role: 2 },
        ],
      }
    : getTransferCheckedInstruction(
        {
          source: payerAta,
          mint: address(mintAddr),
          destination: address(destinationAta),
          authority: signer,
          amount: options.amountAtomic ?? 200_000n,
          decimals: options.decimals ?? 6,
        },
        { programAddress: TOKEN_PROGRAM_ADDRESS }
      );

  const instructions = [
    transferInstruction as Parameters<typeof appendTransactionMessageInstructions>[0][number],
    ...(options.memoNonce
      ? [
          {
            programAddress: address('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'),
            accounts: [
              {
                address: signer.address,
                role: 2,
              },
            ],
            data: new TextEncoder().encode(options.memoNonce),
          },
        ]
      : []),
  ];

  const txMessage = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(address(feePayerAddr), m),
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
    (m) => appendTransactionMessageInstructions(instructions, m)
  );

  const compiled = compileTransaction(txMessage);

  if (options.omitSignature) {
    return {
      wireTxBase64: getBase64EncodedWireTransaction(compiled),
      payerAddress: signer.address,
      destinationAta,
    };
  }

  const [sigDict] = await signer.signTransactions([
    compiled as unknown as Parameters<typeof signer.signTransactions>[0][number],
  ]);

  const mergedSignatures: Record<string, unknown> = {
    ...compiled.signatures,
    ...sigDict,
  };

  if (options.corruptSignature) {
    const rawSig = sigDict[signer.address];
    if (rawSig) {
      const mutated = new Uint8Array(rawSig as unknown as Uint8Array);
      mutated[0] = (mutated[0] + 1) % 256;
      mutated[13] = (mutated[13] + 7) % 256;
      mergedSignatures[signer.address] = mutated;
    }
  }

  const signedTx = {
    ...compiled,
    signatures: mergedSignatures as typeof compiled.signatures,
  };

  return {
    wireTxBase64: getBase64EncodedWireTransaction(signedTx),
    payerAddress: signer.address,
    destinationAta,
  };
}

function createMockFacilitator(overrides?: {
  verify?: (payload: PaymentPayload, req: PaymentRequirements) => Promise<VerifyResponse>;
  settle?: (payload: PaymentPayload, req: PaymentRequirements) => Promise<SettleResponse>;
}): {
  facilitator: FacilitatorClient;
  counts: { supported: number; verify: number; settle: number };
} {
  const counts = { supported: 0, verify: 0, settle: 0 };
  let settleSeed = 1;

  const facilitator: FacilitatorClient = {
    async getSupported(): Promise<SupportedResponse> {
      counts.supported += 1;
      return {
        kinds: [
          {
            x402Version: 2,
            scheme: 'exact',
            network: DEVNET_CAIP2,
            extra: {
              feePayer: MOCK_FACILITATOR_FEE_PAYER,
            },
          },
        ],
        extensions: [],
        signers: {
          'solana:*': [MOCK_FACILITATOR_FEE_PAYER],
        },
      };
    },
    async verify(payload: PaymentPayload, req: PaymentRequirements): Promise<VerifyResponse> {
      counts.verify += 1;
      if (overrides?.verify) {
        return overrides.verify(payload, req);
      }
      return {
        isValid: true,
      };
    },
    async settle(payload: PaymentPayload, req: PaymentRequirements): Promise<SettleResponse> {
      counts.settle += 1;
      if (overrides?.settle) {
        return overrides.settle(payload, req);
      }
      settleSeed += 1;
      return {
        success: true,
        transaction: createValidBase58Signature(settleSeed),
        network: req.network,
      };
    },
  };

  return { facilitator, counts };
}

function buildPaymentSignatureHeader(
  accepted: PaymentRequirements,
  wireTxBase64: string,
  resourceUrl = 'https://payperask.example.com/api/ask'
): string {
  const payload: PaymentPayload = {
    x402Version: 2,
    resource: {
      url: resourceUrl,
      description: 'PayPerAsk AI Question & Audio Response',
      mimeType: 'application/json',
    },
    accepted,
    payload: {
      transaction: wireTxBase64,
    },
  };
  return encodePaymentSignatureHeader(payload);
}

async function runPhase3BTests(): Promise<void> {
  resetRateLimiterForTests();
  resetX402StateForTests();

  const liveEnv: WorkerEnv = {
    APP_ENV: 'development',
    PAYPERASK_MODE: 'LIVE',
    X402_LIVE_SETTLEMENT_ENABLED: 'true',
    GEMINI_API_KEY: 'AIzaSyPhase3BLiveTestKeyNeverLeak999',
    ELEVENLABS_API_KEY: 'sk_elevenlabs_phase3b_live_test_888',
    X402_FACILITATOR_URL: 'https://x402.org/facilitator',
    X402_FACILITATOR_API_KEY: 'fac_secret_phase3b_777',
    X402_RECIPIENT_WALLET: MOCK_MERCHANT_OWNER,
    SOLANA_NETWORK: 'solana-devnet',
  };

  // =========================================================================
  // SCENARIO 1: Payment Requirement Generation (USDC Mint, 6 Decimals, Merchant ATA PDA)
  // =========================================================================
  {
    const { facilitator } = createMockFacilitator();
    const expectedAta = await deriveMerchantUsdcAta(
      MOCK_MERCHANT_OWNER,
      SOLANA_DEVNET_USDC_MINT
    );
    assert.ok(expectedAta.length >= 32 && expectedAta !== MOCK_MERCHANT_OWNER);

    const quoteReq = new Request('https://payperask.example.com/api/x402/quote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Explain Solana x402 V2 atomic settlement.' }),
    });
    const quoteRes = await handleX402QuotePost(
      quoteReq,
      liveEnv,
      createMockContext('https://payperask.example.com/api/x402/quote'),
      {},
      { facilitatorClientOverride: facilitator }
    );
    assert.equal(quoteRes.status, 402);
    assert.ok(quoteRes.headers.get(X402_V2_HEADERS.PAYMENT_REQUIRED));

    const quoteJson = (await quoteRes.json()) as {
      error: {
        code: string;
        details: {
          paymentRequirements: {
            scheme: string;
            network: string;
            asset: string;
            maxAmountRequired: string;
            amountUsdc: number;
            payTo: string;
            merchantAssociatedTokenAccount: string;
            extra: { feePayer: string };
          };
          liveSettlementEnabled: boolean;
          recipientConfigured: boolean;
        };
      };
    };

    const pr = quoteJson.error.details.paymentRequirements;
    assert.equal(pr.scheme, 'exact');
    assert.equal(pr.network, DEVNET_CAIP2);
    assert.equal(pr.asset, SOLANA_DEVNET_USDC_MINT);
    assert.equal(pr.maxAmountRequired, '200000'); // 0.20 USDC @ 6 decimals
    assert.equal(pr.amountUsdc, 0.2);
    assert.equal(pr.payTo, MOCK_MERCHANT_OWNER);
    assert.equal(pr.merchantAssociatedTokenAccount, expectedAta);
    assert.equal(pr.extra.feePayer, MOCK_FACILITATOR_FEE_PAYER);
    assert.equal(quoteJson.error.details.liveSettlementEnabled, true);
    assert.equal(quoteJson.error.details.recipientConfigured, true);

    // Invalid Base58 merchant wallet must fail closed with 503 X402_INVALID_MERCHANT_WALLET
    const badMerchantProvider = new SolanaX402PaymentProvider({
      cluster: 'solana-devnet',
      amountUsdc: 0.2,
      recipientTokenAccount: 'not_a_valid_solana_address_0OIl!',
      facilitatorUrl: 'https://x402.org/facilitator',
      liveSettlementEnabled: true,
      facilitatorClientOverride: facilitator,
    });
    await assert.rejects(
      () =>
        badMerchantProvider.createPaymentRequirements({
          question: 'Test invalid merchant config',
          resourcePath: '/api/ask',
        }),
      (err: unknown) =>
        err instanceof HttpError &&
        err.status === 503 &&
        err.code === 'X402_INVALID_MERCHANT_WALLET'
    );
  }

  // =========================================================================
  // SCENARIO 2: Valid Independent Server-Side Payment Verification & Base58 Signature Check
  // =========================================================================
  {
    const validSig = createValidBase58Signature(42);
    assert.equal(isValidSolanaTxSignature(validSig), true);
    assert.equal(isValidSolanaTxSignature('demo_tx_abc123'), false);
    assert.equal(isValidSolanaTxSignature('1'.repeat(64)), false); // 64 zero bytes must be rejected
    assert.equal(isValidSolanaTxSignature('short'), false);

    const { facilitator } = createMockFacilitator();
    const provider = new SolanaX402PaymentProvider({
      cluster: 'solana-devnet',
      amountUsdc: 0.2,
      recipientTokenAccount: MOCK_MERCHANT_OWNER,
      facilitatorUrl: 'https://x402.org/facilitator',
      liveSettlementEnabled: true,
      facilitatorClientOverride: facilitator,
    });
    const reqs = await provider.createPaymentRequirements({
      question: 'Scenario 2 valid verification',
      resourcePath: '/api/ask',
    });

    const { wireTxBase64, payerAddress, destinationAta } =
      await buildSignedSplTransferWireTx({ memoNonce: 'scenario-2-valid' });

    const independent = await verifySolanaTransferTransactionIndependently(wireTxBase64, reqs);
    assert.equal(independent.valid, true);
    assert.equal(independent.payerAddress, payerAddress);
    assert.equal(independent.merchantOwner, MOCK_MERCHANT_OWNER);
    assert.equal(independent.merchantAssociatedTokenAccount, destinationAta);
  }

  // =========================================================================
  // SCENARIO 3: Invalid Payment Signatures (Tampered Ed25519 Bytes, Missing Sig, FeePayer Drain)
  // =========================================================================
  {
    const { facilitator, counts } = createMockFacilitator();
    const provider = new SolanaX402PaymentProvider({
      cluster: 'solana-devnet',
      amountUsdc: 0.2,
      recipientTokenAccount: MOCK_MERCHANT_OWNER,
      facilitatorUrl: 'https://x402.org/facilitator',
      liveSettlementEnabled: true,
      facilitatorClientOverride: facilitator,
    });
    const reqs = await provider.createPaymentRequirements({
      question: 'Signature validation test',
      resourcePath: '/api/ask',
    });
    const accepted: PaymentRequirements = {
      scheme: 'exact',
      network: DEVNET_CAIP2,
      asset: SOLANA_DEVNET_USDC_MINT,
      amount: '200000',
      payTo: MOCK_MERCHANT_OWNER,
      maxTimeoutSeconds: 180,
      extra: { feePayer: MOCK_FACILITATOR_FEE_PAYER },
    };

    // 3a. Corrupted Ed25519 signature bytes -> rejected BEFORE calling facilitator
    const corrupted = await buildSignedSplTransferWireTx({
      corruptSignature: true,
      memoNonce: 'corrupt-sig',
    });
    const corruptOutcome = await provider.verifyPayment({
      paymentHeader: buildPaymentSignatureHeader(accepted, corrupted.wireTxBase64),
      requirements: reqs,
    });
    assert.equal(corruptOutcome.verified, false);
    assert.match(corruptOutcome.failureReason ?? '', /Invalid Ed25519 cryptographic signature/i);
    assert.equal(counts.verify, 0, 'Facilitator must NOT be called when Ed25519 sig is invalid');
    assert.equal(counts.settle, 0);

    // 3b. Missing payer signature -> rejected BEFORE calling facilitator
    const unsigned = await buildSignedSplTransferWireTx({
      omitSignature: true,
      memoNonce: 'missing-sig',
    });
    const unsignedOutcome = await provider.verifyPayment({
      paymentHeader: buildPaymentSignatureHeader(accepted, unsigned.wireTxBase64),
      requirements: reqs,
    });
    assert.equal(unsignedOutcome.verified, false);
    assert.match(unsignedOutcome.failureReason ?? '', /missing|unsigned/i);
    assert.equal(counts.verify, 0);

    // 3c. Facilitator feePayer used as TransferChecked authority -> rejected
    const feePayerDrain = await buildSignedSplTransferWireTx({
      useFeePayerAsAuthority: true,
      memoNonce: 'feepayer-drain',
    });
    const drainCheck = await verifySolanaTransferTransactionIndependently(
      feePayerDrain.wireTxBase64,
      reqs
    );
    assert.equal(drainCheck.valid, false);
    assert.match(drainCheck.failureReason ?? '', /feePayer cannot be the token authority/i);
  }

  // =========================================================================
  // SCENARIO 4: Wrong Payment Amount & Wrong Token Decimals / Mint
  // =========================================================================
  {
    const { facilitator, counts } = createMockFacilitator();
    const provider = new SolanaX402PaymentProvider({
      cluster: 'solana-devnet',
      amountUsdc: 0.2,
      recipientTokenAccount: MOCK_MERCHANT_OWNER,
      facilitatorUrl: 'https://x402.org/facilitator',
      liveSettlementEnabled: true,
      facilitatorClientOverride: facilitator,
    });
    const reqs = await provider.createPaymentRequirements({
      question: 'Amount check',
      resourcePath: '/api/ask',
    });
    const accepted: PaymentRequirements = {
      scheme: 'exact',
      network: DEVNET_CAIP2,
      asset: SOLANA_DEVNET_USDC_MINT,
      amount: '200000',
      payTo: MOCK_MERCHANT_OWNER,
      maxTimeoutSeconds: 180,
      extra: { feePayer: MOCK_FACILITATOR_FEE_PAYER },
    };

    // Underpayment (0.05 USDC = 50,000 atomic units inside actual SPL instruction, even if outer envelope claims 200000!)
    const underpaid = await buildSignedSplTransferWireTx({
      amountAtomic: 50_000n,
      memoNonce: 'underpaid-50000',
    });
    const underpaidOutcome = await provider.verifyPayment({
      paymentHeader: buildPaymentSignatureHeader(accepted, underpaid.wireTxBase64),
      requirements: reqs,
    });
    assert.equal(underpaidOutcome.verified, false);
    assert.match(underpaidOutcome.failureReason ?? '', /amount.*50000.*200000/i);
    assert.equal(counts.verify, 0);
    assert.equal(counts.settle, 0);

    // Wrong SPL decimals (9 instead of 6)
    const wrongDecimals = await buildSignedSplTransferWireTx({
      decimals: 9,
      memoNonce: 'wrong-decimals',
    });
    const wrongDecOutcome = await provider.verifyPayment({
      paymentHeader: buildPaymentSignatureHeader(accepted, wrongDecimals.wireTxBase64),
      requirements: reqs,
    });
    assert.equal(wrongDecOutcome.verified, false);
    assert.match(wrongDecOutcome.failureReason ?? '', /decimals.*9.*6/i);
  }

  // =========================================================================
  // SCENARIO 5: Wrong Recipient Wallet / Wrong Destination ATA
  // =========================================================================
  {
    const { facilitator, counts } = createMockFacilitator();
    const provider = new SolanaX402PaymentProvider({
      cluster: 'solana-devnet',
      amountUsdc: 0.2,
      recipientTokenAccount: MOCK_MERCHANT_OWNER,
      facilitatorUrl: 'https://x402.org/facilitator',
      liveSettlementEnabled: true,
      facilitatorClientOverride: facilitator,
    });
    const reqs = await provider.createPaymentRequirements({
      question: 'Recipient check',
      resourcePath: '/api/ask',
    });
    const accepted: PaymentRequirements = {
      scheme: 'exact',
      network: DEVNET_CAIP2,
      asset: SOLANA_DEVNET_USDC_MINT,
      amount: '200000',
      payTo: MOCK_MERCHANT_OWNER,
      maxTimeoutSeconds: 180,
      extra: { feePayer: MOCK_FACILITATOR_FEE_PAYER },
    };

    // Envelope claims `payTo: MOCK_MERCHANT_OWNER`, but actual SPL instruction sends to WRONG_MERCHANT_OWNER's ATA!
    const diverted = await buildSignedSplTransferWireTx({
      recipientOwnerAddress: WRONG_MERCHANT_OWNER,
      memoNonce: 'diverted-ata',
    });
    const divertedOutcome = await provider.verifyPayment({
      paymentHeader: buildPaymentSignatureHeader(accepted, diverted.wireTxBase64),
      requirements: reqs,
    });
    assert.equal(divertedOutcome.verified, false);
    assert.match(divertedOutcome.failureReason ?? '', /destination.*does not match merchant USDC ATA/i);
    assert.equal(counts.verify, 0);
    assert.equal(counts.settle, 0);
  }

  // =========================================================================
  // SCENARIO 6: Wrong Network (Mainnet CAIP-2 Rejected & Mainnet Env Misconfig Blocked)
  // =========================================================================
  {
    const { facilitator } = createMockFacilitator();
    const provider = new SolanaX402PaymentProvider({
      cluster: 'solana-devnet',
      amountUsdc: 0.2,
      recipientTokenAccount: MOCK_MERCHANT_OWNER,
      facilitatorUrl: 'https://x402.org/facilitator',
      liveSettlementEnabled: true,
      facilitatorClientOverride: facilitator,
    });
    const reqs = await provider.createPaymentRequirements({
      question: 'Network check',
      resourcePath: '/api/ask',
    });
    const { wireTxBase64 } = await buildSignedSplTransferWireTx({
      memoNonce: 'wrong-network',
    });

    const mainnetAccepted: PaymentRequirements = {
      scheme: 'exact',
      network: MAINNET_CAIP2,
      asset: SOLANA_DEVNET_USDC_MINT,
      amount: '200000',
      payTo: MOCK_MERCHANT_OWNER,
      maxTimeoutSeconds: 180,
      extra: { feePayer: MOCK_FACILITATOR_FEE_PAYER },
    };
    const mainnetOutcome = await provider.verifyPayment({
      paymentHeader: buildPaymentSignatureHeader(mainnetAccepted, wireTxBase64),
      requirements: reqs,
    });
    assert.equal(mainnetOutcome.verified, false);
    assert.match(mainnetOutcome.failureReason ?? '', /network/i);
  }

  // =========================================================================
  // SCENARIO 7: Replayed Transactions & Replayed Settled Tx Signatures Blocked
  // =========================================================================
  {
    resetX402StateForTests();
    const fixedTxSig = createValidBase58Signature(77);
    const { facilitator } = createMockFacilitator({
      settle: async (_payload, req) => ({
        success: true,
        transaction: fixedTxSig,
        network: req.network,
      }),
    });
    const provider = new SolanaX402PaymentProvider({
      cluster: 'solana-devnet',
      amountUsdc: 0.2,
      recipientTokenAccount: MOCK_MERCHANT_OWNER,
      facilitatorUrl: 'https://x402.org/facilitator',
      liveSettlementEnabled: true,
      facilitatorClientOverride: facilitator,
    });
    const reqs = await provider.createPaymentRequirements({
      question: 'Replay check',
      resourcePath: '/api/ask',
    });
    const accepted: PaymentRequirements = {
      scheme: 'exact',
      network: DEVNET_CAIP2,
      asset: SOLANA_DEVNET_USDC_MINT,
      amount: '200000',
      payTo: MOCK_MERCHANT_OWNER,
      maxTimeoutSeconds: 180,
      extra: { feePayer: MOCK_FACILITATOR_FEE_PAYER },
    };

    const tx1 = await buildSignedSplTransferWireTx({ memoNonce: 'replay-1' });
    const header1 = buildPaymentSignatureHeader(accepted, tx1.wireTxBase64);

    const ver1 = await provider.verifyPayment({ paymentHeader: header1, requirements: reqs });
    assert.equal(ver1.verified, true);
    const set1 = await provider.settlePayment({
      paymentHeader: header1,
      requirements: reqs,
      verification: ver1,
    });
    assert.equal(set1.settled, true);
    assert.equal(set1.transactionSignature, fixedTxSig);

    // Replaying exact same signed wire transaction -> verifyPayment rejects immediately
    const replayVer = await provider.verifyPayment({
      paymentHeader: header1,
      requirements: reqs,
    });
    assert.equal(replayVer.verified, false);
    assert.match(replayVer.failureReason ?? '', /Replay rejected/i);

    // Different wire tx returning an already-recorded Solana tx signature -> settlePayment rejects
    const tx2 = await buildSignedSplTransferWireTx({ memoNonce: 'replay-2-dup-sig' });
    const header2 = buildPaymentSignatureHeader(accepted, tx2.wireTxBase64);
    const ver2 = await provider.verifyPayment({ paymentHeader: header2, requirements: reqs });
    assert.equal(ver2.verified, true);
    const set2 = await provider.settlePayment({
      paymentHeader: header2,
      requirements: reqs,
      verification: ver2,
    });
    assert.equal(set2.settled, false);
    assert.match(set2.failureReason ?? '', /Replay rejected/i);
  }

  // =========================================================================
  // SCENARIO 8: Duplicate / Concurrent Requests Prevent Double Settlement
  // =========================================================================
  {
    resetX402StateForTests();
    const { facilitator, counts } = createMockFacilitator({
      settle: async (_payload, req) => {
        await new Promise((r) => setTimeout(r, 25));
        return {
          success: true,
          transaction: createValidBase58Signature(88),
          network: req.network,
        };
      },
    });
    const provider = new SolanaX402PaymentProvider({
      cluster: 'solana-devnet',
      amountUsdc: 0.2,
      recipientTokenAccount: MOCK_MERCHANT_OWNER,
      facilitatorUrl: 'https://x402.org/facilitator',
      liveSettlementEnabled: true,
      facilitatorClientOverride: facilitator,
    });
    const reqs = await provider.createPaymentRequirements({
      question: 'Concurrency check',
      resourcePath: '/api/ask',
    });
    const accepted: PaymentRequirements = {
      scheme: 'exact',
      network: DEVNET_CAIP2,
      asset: SOLANA_DEVNET_USDC_MINT,
      amount: '200000',
      payTo: MOCK_MERCHANT_OWNER,
      maxTimeoutSeconds: 180,
      extra: { feePayer: MOCK_FACILITATOR_FEE_PAYER },
    };

    const tx = await buildSignedSplTransferWireTx({ memoNonce: 'concurrent-flight' });
    const header = buildPaymentSignatureHeader(accepted, tx.wireTxBase64);
    const verification = await provider.verifyPayment({
      paymentHeader: header,
      requirements: reqs,
    });
    assert.equal(verification.verified, true);

    const [outcomeA, outcomeB] = await Promise.all([
      provider.settlePayment({
        paymentHeader: header,
        requirements: reqs,
        verification,
      }),
      provider.settlePayment({
        paymentHeader: header,
        requirements: reqs,
        verification,
      }),
    ]);

    const settledOutcomes = [outcomeA, outcomeB].filter((o) => o.settled);
    const blockedOutcomes = [outcomeA, outcomeB].filter((o) => !o.settled);
    assert.equal(settledOutcomes.length, 1);
    assert.equal(blockedOutcomes.length, 1);
    assert.match(blockedOutcomes[0].failureReason ?? '', /Duplicate or concurrent/i);
    assert.equal(counts.settle, 1, 'Facilitator settle() must execute at most once');
  }

  // =========================================================================
  // SCENARIO 9: Failed / Expired Payments Never Trigger Gemini or ElevenLabs
  // =========================================================================
  {
    resetX402StateForTests();
    let geminiCalls = 0;
    let elevenLabsCalls = 0;

    const mockGemini: GenAIContentGenerator = {
      async generateContent() {
        geminiCalls += 1;
        return { text: '{"summary":"Should not run","bodyParagraphs":["Nope"]}' };
      },
    };
    const mockTtsFetch: typeof fetch = async () => {
      elevenLabsCalls += 1;
      return new Response(new Uint8Array([0xff, 0xfb, 0x90, 0x64]), {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg' },
      });
    };

    // Facilitator rejects due to expired blockhash -> PaymentRequiredError (402), zero Gemini/ElevenLabs calls
    const { facilitator } = createMockFacilitator({
      verify: async () => ({
        isValid: false,
        invalidReason: 'Transaction blockhash expired on Solana Devnet',
      }),
    });

    const accepted: PaymentRequirements = {
      scheme: 'exact',
      network: DEVNET_CAIP2,
      asset: SOLANA_DEVNET_USDC_MINT,
      amount: '200000',
      payTo: MOCK_MERCHANT_OWNER,
      maxTimeoutSeconds: 180,
      extra: { feePayer: MOCK_FACILITATOR_FEE_PAYER },
    };
    const expiredTx = await buildSignedSplTransferWireTx({ memoNonce: 'expired-blockhash' });
    const expiredHeader = buildPaymentSignatureHeader(accepted, expiredTx.wireTxBase64);

    const askReq = new Request('https://payperask.example.com/api/ask', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [X402_V2_HEADERS.PAYMENT_SIGNATURE]: expiredHeader,
      },
      body: JSON.stringify({
        question: 'Will this run Gemini on expired tx?',
        voiceId: 'el_aria_studio',
      }),
    });

    await assert.rejects(
      () =>
        handleAskPost(
          askReq,
          liveEnv,
          createMockContext('https://payperask.example.com/api/ask'),
          {},
          new AbortController().signal,
          {
            geminiClientOverride: mockGemini,
            elevenLabsFetchOverride: mockTtsFetch,
            facilitatorClientOverride: facilitator,
          }
        ),
      (err: unknown) => err instanceof PaymentRequiredError && err.status === 402
    );
    assert.equal(geminiCalls, 0, 'Gemini MUST NOT execute when payment verification fails');
    assert.equal(
      elevenLabsCalls,
      0,
      'ElevenLabs MUST NOT execute when payment verification fails'
    );

    // Malformed non-Base58 settlement signature from facilitator -> rejected (402), zero AI calls
    const { facilitator: badSigFac } = createMockFacilitator({
      settle: async (_p, req) => ({
        success: true,
        transaction: 'invalid_non_base58_tx_hash',
        network: req.network,
      }),
    });
    const badSigTx = await buildSignedSplTransferWireTx({ memoNonce: 'bad-fac-sig' });
    const badSigReq = new Request('https://payperask.example.com/api/ask', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [X402_V2_HEADERS.PAYMENT_SIGNATURE]: buildPaymentSignatureHeader(
          accepted,
          badSigTx.wireTxBase64
        ),
      },
      body: JSON.stringify({
        question: 'Will malformed facilitator tx run Gemini?',
        voiceId: 'el_aria_studio',
      }),
    });

    await assert.rejects(
      () =>
        handleAskPost(
          badSigReq,
          liveEnv,
          createMockContext('https://payperask.example.com/api/ask'),
          {},
          new AbortController().signal,
          {
            geminiClientOverride: mockGemini,
            elevenLabsFetchOverride: mockTtsFetch,
            facilitatorClientOverride: badSigFac,
          }
        ),
      (err: unknown) => err instanceof HttpError && err.status === 402
    );
    assert.equal(geminiCalls, 0);
    assert.equal(elevenLabsCalls, 0);
  }

  // =========================================================================
  // SCENARIO 10: Complete End-to-End Paid AI + ElevenLabs Audio + Voice Channel Re-Synthesis
  // =========================================================================
  {
    resetX402StateForTests();
    const expectedTxSig = createValidBase58Signature(101);
    const { facilitator } = createMockFacilitator({
      settle: async (_p, req) => ({
        success: true,
        transaction: expectedTxSig,
        network: req.network,
      }),
    });

    const mockGemini: GenAIContentGenerator = {
      async generateContent() {
        return {
          text: JSON.stringify({
            summary: 'Solana Devnet x402 V2 settles 0.20 USDC atomically prior to inference.',
            bodyParagraphs: [
              'Layer 1 verifies Ed25519 signatures and SPL TransferChecked instructions independently.',
              'Layer 2 coordinates facilitator settlement and returns a verifiable Base58 signature.',
            ],
          }),
        };
      },
    };

    const fakeMp3Bytes = new Uint8Array(512);
    fakeMp3Bytes.set([0x49, 0x44, 0x33, 0x04, 0x00, 0x00, 0x00, 0x00, 0x0f, 0x7f], 0);
    const mockTtsFetch: typeof fetch = async () =>
      new Response(fakeMp3Bytes, {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg' },
      });

    const accepted: PaymentRequirements = {
      scheme: 'exact',
      network: DEVNET_CAIP2,
      asset: SOLANA_DEVNET_USDC_MINT,
      amount: '200000',
      payTo: MOCK_MERCHANT_OWNER,
      maxTimeoutSeconds: 180,
      extra: { feePayer: MOCK_FACILITATOR_FEE_PAYER },
    };
    const validTx = await buildSignedSplTransferWireTx({ memoNonce: 'e2e-happy-path' });
    const paymentHeader = buildPaymentSignatureHeader(accepted, validTx.wireTxBase64);

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = typeof input === 'string' ? input : input.toString();
      const fullUrl = urlStr.startsWith('http')
        ? urlStr
        : `https://payperask.example.com${urlStr}`;
      const req = new Request(fullUrl, init);
      return handleAskPost(
        req,
        liveEnv,
        createMockContext(fullUrl, 'req_e2e_10'),
        {},
        new AbortController().signal,
        {
          geminiClientOverride: mockGemini,
          elevenLabsFetchOverride: mockTtsFetch,
          facilitatorClientOverride: facilitator,
        }
      );
    }) as typeof fetch;

    try {
      const expectedMerchantAta = await deriveMerchantUsdcAta(
        MOCK_MERCHANT_OWNER,
        SOLANA_DEVNET_USDC_MINT
      );
      const quote: PaymentQuote = {
        questionId: 'quote_e2e_10',
        amountUsdc: 0.2,
        currency: 'USDC',
        protocol: 'x402-v2',
        network: 'solana-devnet',
        recipientAddress: MOCK_MERCHANT_OWNER,
        merchantAssociatedTokenAccount: expectedMerchantAta,
        expiresAt: new Date(Date.now() + 180_000).toISOString(),
        mode: 'LIVE',
      };

      const settled = await submitSignedX402Ask({
        question: 'How does PayPerAsk verify x402 payments end-to-end?',
        voiceId: 'el_aria_studio',
        quote,
        payerWalletAddress: validTx.payerAddress,
        paymentHeaders: {
          [X402_V2_HEADERS.PAYMENT_SIGNATURE]: paymentHeader,
        },
      });

      assert.equal(settled.requestId, 'req_e2e_10');
      assert.equal(settled.authorization.mode, 'LIVE');
      assert.equal(settled.authorization.status, 'LIVE_SETTLED');
      assert.equal(settled.authorization.transactionId, expectedTxSig);
      assert.equal(settled.authorization.payerWallet, validTx.payerAddress);
      assert.equal(settled.authorization.merchantWallet, MOCK_MERCHANT_OWNER);
      assert.equal(settled.authorization.merchantAssociatedTokenAccount, expectedMerchantAta);
      assert.equal(settled.authorization.tokenMint, SOLANA_DEVNET_USDC_MINT);
      assert.equal(settled.answer.mode, 'LIVE');
      assert.ok(settled.answer.summary.includes('0.20 USDC'));
      assert.equal(settled.voice.mode, 'LIVE');
      assert.ok(settled.voice.audioUrl, 'Bundled ElevenLabs audio Blob URL must be hydrated');

      // Verify `liveVoiceReceiptToken` enables post-settlement voice channel switching on `/api/dev/elevenlabs-tts`
      const receiptToken = settled.authorization.paymentProofHeader;
      assert.ok(receiptToken && receiptToken.includes('live_receipt='));
      const verifiedToken = verifyLiveVoiceReceiptToken(receiptToken);
      assert.equal(verifiedToken.valid, true);
      assert.equal(verifiedToken.txSignature, expectedTxSig);

      const ttsReq = new Request('https://payperask.example.com/api/dev/elevenlabs-tts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          [DEV_AI_BRIDGE_HEADER]: DEV_AI_BRIDGE_EXPECTED_VALUE,
          'X-PAYMENT': receiptToken,
        },
        body: JSON.stringify({
          text: settled.answer.summary,
          voiceId: 'el_marcus_brief',
        }),
      });
      const ttsRes = await handleDevElevenLabsTtsPost(
        ttsReq,
        liveEnv,
        createMockContext('https://payperask.example.com/api/dev/elevenlabs-tts'),
        {},
        new AbortController().signal,
        { elevenLabsFetchOverride: mockTtsFetch }
      );
      assert.equal(ttsRes.status, 200);
      const ttsJson = (await ttsRes.json()) as {
        paymentMode: string;
        paymentSimulated: boolean;
        voice: { mode: string; voiceId: string; audioBase64?: string };
      };
      assert.equal(ttsJson.paymentMode, 'LIVE');
      assert.equal(ttsJson.paymentSimulated, false);
      assert.equal(ttsJson.voice.mode, 'LIVE');
      assert.equal(ttsJson.voice.voiceId, 'el_marcus_brief');
      assert.ok(ttsJson.voice.audioBase64);
    } finally {
      globalThis.fetch = originalFetch;
    }
  }

  // =========================================================================
  // SCENARIO 11: Gemini or ElevenLabs Failure AFTER Payment Settlement Preserves Receipt
  // =========================================================================
  {
    resetX402StateForTests();
    const geminiFailTxSig = createValidBase58Signature(111);
    const ttsFailTxSig = createValidBase58Signature(112);
    let callIdx = 0;

    const { facilitator } = createMockFacilitator({
      settle: async (_p, req) => {
        callIdx += 1;
        return {
          success: true,
          transaction: callIdx === 1 ? geminiFailTxSig : ttsFailTxSig,
          network: req.network,
        };
      },
    });

    const accepted: PaymentRequirements = {
      scheme: 'exact',
      network: DEVNET_CAIP2,
      asset: SOLANA_DEVNET_USDC_MINT,
      amount: '200000',
      payTo: MOCK_MERCHANT_OWNER,
      maxTimeoutSeconds: 180,
      extra: { feePayer: MOCK_FACILITATOR_FEE_PAYER },
    };

    // 11a. Gemini fails AFTER on-chain settlement -> HttpError preserves `details.settlement` + client throws PostSettlementExecutionError with confirmed txSignature!
    const failingGemini: GenAIContentGenerator = {
      async generateContent() {
        const upstreamErr = new Error('Upstream model overloaded') as Error & { status: number };
        upstreamErr.status = 503;
        throw upstreamErr;
      },
    };

    const txA = await buildSignedSplTransferWireTx({ memoNonce: 'post-settle-gemini-fail' });
    const headerA = buildPaymentSignatureHeader(accepted, txA.wireTxBase64);

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = typeof input === 'string' ? input : input.toString();
      const fullUrl = urlStr.startsWith('http')
        ? urlStr
        : `https://payperask.example.com${urlStr}`;
      const req = new Request(fullUrl, init);
      try {
        return await handleAskPost(
          req,
          liveEnv,
          createMockContext(fullUrl, 'req_11a'),
          {},
          new AbortController().signal,
          {
            geminiClientOverride: failingGemini,
            facilitatorClientOverride: facilitator,
          }
        );
      } catch (err) {
        if (err instanceof HttpError) {
          return new Response(
            JSON.stringify({
              error: {
                code: err.code,
                message: err.message,
                requestId: 'req_11a',
                details: err.details,
              },
            }),
            { status: err.status, headers: { 'Content-Type': 'application/json' } }
          );
        }
        throw err;
      }
    }) as typeof fetch;

    try {
      const quote: PaymentQuote = {
        questionId: 'quote_11a',
        amountUsdc: 0.2,
        currency: 'USDC',
        protocol: 'x402-v2',
        network: 'solana-devnet',
        recipientAddress: MOCK_MERCHANT_OWNER,
        expiresAt: new Date(Date.now() + 180_000).toISOString(),
        mode: 'LIVE',
      };

      await assert.rejects(
        () =>
          submitSignedX402Ask({
            question: 'What happens if Gemini fails after settlement?',
            voiceId: 'el_aria_studio',
            quote,
            payerWalletAddress: txA.payerAddress,
            paymentHeaders: {
              [X402_V2_HEADERS.PAYMENT_SIGNATURE]: headerA,
            },
          }),
        (err: unknown) =>
          err instanceof PostSettlementExecutionError &&
          err.authorization.status === 'LIVE_SETTLED' &&
          err.authorization.transactionId === geminiFailTxSig &&
          err.authorization.payerWallet === txA.payerAddress &&
          err.requestId === 'req_11a'
      );
    } finally {
      globalThis.fetch = originalFetch;
    }

    // 11b. ElevenLabs fails AFTER Gemini & settlement succeed -> HTTP 200 preserves answer + settled receipt + graceful DEMO audio fallback + `voiceWarning`
    const workingGemini: GenAIContentGenerator = {
      async generateContent() {
        return {
          text: JSON.stringify({
            summary: 'Written briefing preserved despite ElevenLabs outage.',
            bodyParagraphs: ['On-chain settlement and Gemini response remain intact.'],
          }),
        };
      },
    };
    const failingTtsFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ detail: { status: 'quota_exceeded' } }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      });

    const txB = await buildSignedSplTransferWireTx({ memoNonce: 'post-settle-tts-fail' });
    const headerB = buildPaymentSignatureHeader(accepted, txB.wireTxBase64);
    const reqB = new Request('https://payperask.example.com/api/ask', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [X402_V2_HEADERS.PAYMENT_SIGNATURE]: headerB,
      },
      body: JSON.stringify({
        question: 'What happens if ElevenLabs fails after settlement?',
        voiceId: 'el_aria_studio',
      }),
    });

    const resB = await handleAskPost(
      reqB,
      liveEnv,
      createMockContext('https://payperask.example.com/api/ask', 'req_11b'),
      {},
      new AbortController().signal,
      {
        geminiClientOverride: workingGemini,
        elevenLabsFetchOverride: failingTtsFetch,
        facilitatorClientOverride: facilitator,
      }
    );
    assert.equal(resB.status, 200);
    assert.ok(resB.headers.get(X402_V2_HEADERS.PAYMENT_RESPONSE));
    const jsonB = (await resB.json()) as {
      settlement: { transactionSignature: string; payerAddress: string };
      answer: { mode: string; summary: string };
      voice: { mode: string };
      voiceWarning?: { code: string; message: string };
    };
    assert.equal(jsonB.settlement.transactionSignature, ttsFailTxSig);
    assert.equal(jsonB.settlement.payerAddress, txB.payerAddress);
    assert.equal(jsonB.answer.mode, 'LIVE');
    assert.equal(jsonB.voice.mode, 'DEMO'); // Honest fallback label when ElevenLabs fails
    assert.ok(jsonB.voiceWarning?.code);
  }

  // =========================================================================
  // SCENARIO 12: Canonical Solana Devnet CAIP-2, Genesis Hash & @x402/svm SDK Parity Regression
  // =========================================================================
  {
    // 1. Official Solana Devnet genesis hash is 44 chars (`EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG`);
    //    CAIP-2 (`solana:<first_32_chars_of_genesis_hash>`) MUST be 32 chars after `solana:`:
    //    `solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1` (with `q` at index 10 of the reference).
    assert.equal(SOLANA_DEVNET_GENESIS_HASH, 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG');
    assert.equal(SOLANA_DEVNET_GENESIS_HASH.length, 44);
    assert.equal(FRONTEND_SOLANA_DEVNET_GENESIS_HASH, SOLANA_DEVNET_GENESIS_HASH);

    const expectedRef32 = SOLANA_DEVNET_GENESIS_HASH.slice(0, 32);
    assert.equal(expectedRef32, 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1');
    assert.equal(expectedRef32.length, 32);

    const canonicalDevnetCaip2 = `solana:${expectedRef32}`;
    assert.equal(SOLANA_CAIP2_BY_CLUSTER['solana-devnet'], canonicalDevnetCaip2);
    assert.equal(FRONTEND_SOLANA_DEVNET_CAIP2, canonicalDevnetCaip2);
    assert.equal(SDK_SOLANA_DEVNET_CAIP2, canonicalDevnetCaip2);
    assert.equal(SOLANA_DEVNET_USDC_MINT, SDK_USDC_DEVNET_ADDRESS);

    // 2. `@x402/svm` `normalizeNetwork` and `DEFAULT_ASSETS` accept the 32-char reference
    //    and explicitly throw on a 31-char typo (`solana:EtWTRABZaY6iMfeYKouRu166VU2xqa1` missing `q`).
    assert.equal(normalizeNetwork(canonicalDevnetCaip2), canonicalDevnetCaip2);
    assert.ok(Array.isArray(DEFAULT_ASSETS[canonicalDevnetCaip2]));
    assert.throws(
      () =>
        normalizeNetwork(
          'solana:EtWTRABZaY6iMfeYKouRu166VU2xqa1' as Parameters<typeof normalizeNetwork>[0]
        ),
      /Unsupported SVM network/i
    );

    // 3. `/api/config` in default safe idle state (`PAYPERASK_MODE=DEMO`, `X402_LIVE_SETTLEMENT_ENABLED=false`)
    //    emits the exact 32-char CAIP-2 ID, expected genesis hash, DEMO mode, and Mainnet disabled.
    const safeIdleEnv: WorkerEnv = {
      APP_ENV: 'production',
      PAYPERASK_MODE: 'DEMO',
      X402_LIVE_SETTLEMENT_ENABLED: 'false',
      SOLANA_NETWORK: 'solana-devnet',
    };
    const cfgRes = handleConfigGet(
      safeIdleEnv,
      createMockContext('https://payperask.example.com/api/config', 'req_caip2_cfg'),
      {}
    );
    assert.equal(cfgRes.status, 200);
    const cfgJson = (await cfgRes.json()) as {
      mode: string;
      payment: {
        network: string;
        caip2NetworkId: string;
        expectedGenesisHash: string;
        usdcMintAddress: string;
      };
      features: {
        livePaymentsEnabled: boolean;
        mainnetEnabled: boolean;
      };
    };
    assert.equal(cfgJson.mode, 'DEMO');
    assert.equal(cfgJson.payment.network, 'solana-devnet');
    assert.equal(cfgJson.payment.caip2NetworkId, SDK_SOLANA_DEVNET_CAIP2);
    assert.equal(cfgJson.payment.expectedGenesisHash, SOLANA_DEVNET_GENESIS_HASH);
    assert.equal(cfgJson.payment.usdcMintAddress, SDK_USDC_DEVNET_ADDRESS);
    assert.equal(cfgJson.features.livePaymentsEnabled, false);
    assert.equal(cfgJson.features.mainnetEnabled, false);

    // 4. Regression check on committed `wrangler.jsonc` non-secret `vars` defaults:
    //    ensures Cloudflare CI deployments (`wrangler deploy` without `--keep-vars`) always
    //    bind `X402_RECIPIENT_WALLET` while keeping `PAYPERASK_MODE=DEMO` and `X402_LIVE_SETTLEMENT_ENABLED=false`.
    const wranglerRaw = readFileSync('./wrangler.jsonc', 'utf8');
    const wranglerParsed = JSON.parse(wranglerRaw) as {
      name: string;
      main: string;
      assets?: { binding?: string; run_worker_first?: string[] };
      vars?: Record<string, string>;
      previews?: Record<string, unknown>;
    };
    assert.equal(wranglerParsed.name, 'payperask');
    assert.equal(wranglerParsed.main, 'src/worker/index.ts');
    assert.equal(wranglerParsed.assets?.binding, 'ASSETS');
    assert.deepEqual(wranglerParsed.assets?.run_worker_first, ['/api/*']);
    assert.ok(wranglerParsed.previews !== undefined);
    assert.deepEqual(wranglerParsed.vars, {
      PAYPERASK_MODE: 'DEMO',
      SOLANA_NETWORK: 'solana-devnet',
      X402_RECIPIENT_WALLET: 'Hr6JugdUpj98oxY92WoQMU5733iCp9qW2KvWCX78RTuH',
      X402_LIVE_SETTLEMENT_ENABLED: 'false',
    });

    const wranglerEnv: WorkerEnv = {
      APP_ENV: 'production',
      ...wranglerParsed.vars,
    };
    const wranglerCfgRes = handleConfigGet(
      wranglerEnv,
      createMockContext('https://payperask.eayub006.workers.dev/api/config', 'req_wrangler_cfg'),
      {}
    );
    assert.equal(wranglerCfgRes.status, 200);
    const wranglerCfgJson = (await wranglerCfgRes.json()) as {
      mode: string;
      liveModeAvailable: boolean;
      payment: {
        network: string;
        caip2NetworkId: string;
        recipientConfigured: boolean;
        usdcMintAddress: string;
      };
      features: {
        livePaymentsEnabled: boolean;
        mainnetEnabled: boolean;
      };
    };
    assert.equal(wranglerCfgJson.mode, 'DEMO');
    assert.equal(wranglerCfgJson.liveModeAvailable, false);
    assert.equal(wranglerCfgJson.payment.network, 'solana-devnet');
    assert.equal(wranglerCfgJson.payment.caip2NetworkId, SDK_SOLANA_DEVNET_CAIP2);
    assert.equal(wranglerCfgJson.payment.recipientConfigured, true);
    assert.equal(wranglerCfgJson.features.livePaymentsEnabled, false);
    assert.equal(wranglerCfgJson.features.mainnetEnabled, false);

    // Verify `/api/x402/quote` with `wrangler.jsonc` vars uses the configured merchant wallet & derived ATA
    const { facilitator: wranglerFac } = createMockFacilitator();
    const expectedProdMerchantAta = await deriveMerchantUsdcAta(
      'Hr6JugdUpj98oxY92WoQMU5733iCp9qW2KvWCX78RTuH',
      SOLANA_DEVNET_USDC_MINT
    );
    const wranglerQuoteRes = await handleX402QuotePost(
      new Request('https://payperask.eayub006.workers.dev/api/x402/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: 'Verify wrangler.jsonc merchant recipient wallet and ATA.',
        }),
      }),
      wranglerEnv,
      createMockContext('https://payperask.eayub006.workers.dev/api/x402/quote', 'req_wrangler_q'),
      {},
      { facilitatorClientOverride: wranglerFac }
    );
    assert.equal(wranglerQuoteRes.status, 402);
    const wranglerQuoteJson = (await wranglerQuoteRes.json()) as {
      error: {
        details: {
          quoteSource: string;
          runtimeMode: string;
          settlementMode: string;
          recipientConfigured: boolean;
          liveSettlementEnabled: boolean;
          paymentRequirements: {
            payTo: string;
            merchantAssociatedTokenAccount: string;
            asset: string;
            amount: string;
            network: string;
            quoteSource: string;
            settlementMode: string;
            mode: string;
          };
        };
      };
    };
    assert.equal(wranglerQuoteJson.error.details.quoteSource, 'LIVE_FACILITATOR');
    assert.equal(wranglerQuoteJson.error.details.runtimeMode, 'DEMO');
    assert.equal(wranglerQuoteJson.error.details.settlementMode, 'DISABLED');
    assert.equal(wranglerQuoteJson.error.details.recipientConfigured, true);
    assert.equal(wranglerQuoteJson.error.details.liveSettlementEnabled, false);
    assert.equal(
      wranglerQuoteJson.error.details.paymentRequirements.quoteSource,
      'LIVE_FACILITATOR'
    );
    assert.equal(wranglerQuoteJson.error.details.paymentRequirements.settlementMode, 'DISABLED');
    assert.equal(wranglerQuoteJson.error.details.paymentRequirements.mode, 'DEMO');
    assert.equal(
      wranglerQuoteJson.error.details.paymentRequirements.payTo,
      'Hr6JugdUpj98oxY92WoQMU5733iCp9qW2KvWCX78RTuH'
    );
    assert.equal(
      wranglerQuoteJson.error.details.paymentRequirements.merchantAssociatedTokenAccount,
      expectedProdMerchantAta
    );
    assert.equal(
      wranglerQuoteJson.error.details.paymentRequirements.asset,
      SOLANA_DEVNET_USDC_MINT
    );
    assert.equal(wranglerQuoteJson.error.details.paymentRequirements.amount, '200000');
    assert.equal(
      wranglerQuoteJson.error.details.paymentRequirements.network,
      SDK_SOLANA_DEVNET_CAIP2
    );
  }

  // =========================================================================
  // SCENARIO 13: Unambiguous Quote Telemetry (Disabled vs Enabled Settlement) & Client Classification
  // =========================================================================
  {
    const { facilitator: telemetryFac } = createMockFacilitator();
    const originalFetch = globalThis.fetch;

    // 13A. Settlement DISABLED (`PAYPERASK_MODE=DEMO`, `X402_LIVE_SETTLEMENT_ENABLED=false`)
    const disabledSettlementEnv: WorkerEnv = {
      APP_ENV: 'production',
      PAYPERASK_MODE: 'DEMO',
      SOLANA_NETWORK: 'solana-devnet',
      X402_RECIPIENT_WALLET: 'Hr6JugdUpj98oxY92WoQMU5733iCp9qW2KvWCX78RTuH',
      X402_LIVE_SETTLEMENT_ENABLED: 'false',
    };

    try {
      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const urlStr = typeof input === 'string' ? input : input.toString();
        const fullUrl = urlStr.startsWith('http')
          ? urlStr
          : `https://payperask.eayub006.workers.dev${urlStr}`;
        return handleX402QuotePost(
          new Request(fullUrl, init),
          disabledSettlementEnv,
          createMockContext(fullUrl, 'req_telemetry_disabled'),
          {},
          { facilitatorClientOverride: telemetryFac }
        );
      }) as typeof fetch;

      const disabledEnvelope = await requestX402DevnetQuote({
        question: 'Explain how Solana Devnet x402 V2 payments work.',
      });

      assert.equal(disabledEnvelope.quoteSource, 'LIVE_FACILITATOR');
      assert.equal(disabledEnvelope.runtimeMode, 'DEMO');
      assert.equal(disabledEnvelope.settlementMode, 'DISABLED');
      assert.equal(disabledEnvelope.liveSettlementEnabled, false);
      assert.equal(disabledEnvelope.recipientConfigured, true);
      assert.equal(disabledEnvelope.quote.mode, 'DEMO');
      assert.equal(disabledEnvelope.quote.quoteSource, 'LIVE_FACILITATOR');
      assert.equal(disabledEnvelope.quote.runtimeMode, 'DEMO');
      assert.equal(disabledEnvelope.quote.settlementMode, 'DISABLED');
      // Frontend identifies facilitator-backed Devnet quote via `quoteSource` / protocol metadata, NOT `mode === 'LIVE'`
      assert.equal(isFacilitatorBackedX402Quote(disabledEnvelope.quote, 'DEMO'), true);

      // 13B. Settlement ENABLED (`PAYPERASK_MODE=LIVE`, `X402_LIVE_SETTLEMENT_ENABLED=true`)
      const enabledSettlementEnv: WorkerEnv = {
        APP_ENV: 'production',
        PAYPERASK_MODE: 'LIVE',
        SOLANA_NETWORK: 'solana-devnet',
        X402_RECIPIENT_WALLET: 'Hr6JugdUpj98oxY92WoQMU5733iCp9qW2KvWCX78RTuH',
        X402_LIVE_SETTLEMENT_ENABLED: 'true',
      };

      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const urlStr = typeof input === 'string' ? input : input.toString();
        const fullUrl = urlStr.startsWith('http')
          ? urlStr
          : `https://payperask.eayub006.workers.dev${urlStr}`;
        return handleX402QuotePost(
          new Request(fullUrl, init),
          enabledSettlementEnv,
          createMockContext(fullUrl, 'req_telemetry_enabled'),
          {},
          { facilitatorClientOverride: telemetryFac }
        );
      }) as typeof fetch;

      const enabledEnvelope = await requestX402DevnetQuote({
        question: 'Explain how Solana Devnet x402 V2 payments work.',
      });

      assert.equal(enabledEnvelope.quoteSource, 'LIVE_FACILITATOR');
      assert.equal(enabledEnvelope.runtimeMode, 'LIVE');
      assert.equal(enabledEnvelope.settlementMode, 'LIVE');
      assert.equal(enabledEnvelope.liveSettlementEnabled, true);
      assert.equal(enabledEnvelope.recipientConfigured, true);
      assert.equal(enabledEnvelope.quote.mode, 'LIVE');
      assert.equal(enabledEnvelope.quote.quoteSource, 'LIVE_FACILITATOR');
      assert.equal(enabledEnvelope.quote.runtimeMode, 'LIVE');
      assert.equal(enabledEnvelope.quote.settlementMode, 'LIVE');
      assert.equal(isFacilitatorBackedX402Quote(enabledEnvelope.quote, 'DEMO'), true);

      // 13C. Simulated local demo quote (`quoteSource === 'DEMO_SIMULATION'`) is NOT misidentified as facilitator quote
      const simulatedDemoQuote: PaymentQuote = {
        questionId: 'demo_q402_1',
        amountUsdc: 0.2,
        currency: 'USDC',
        protocol: 'x402-v2',
        network: 'solana-devnet',
        recipientAddress: 'Pay402VaultDemo11111111111111111111111111111',
        quoteSource: 'DEMO_SIMULATION',
        runtimeMode: 'DEMO',
        settlementMode: 'DEMO',
        expiresAt: new Date(Date.now() + 120_000).toISOString(),
        mode: 'DEMO',
      };
      assert.equal(isFacilitatorBackedX402Quote(simulatedDemoQuote, 'LIVE'), false);
    } finally {
      globalThis.fetch = originalFetch;
    }

    // 13D. Verify Workspace.tsx has the explicit early guard preventing `signX402DevnetPaymentHeader`
    //      when `quote.liveSettlementEnabled === false` or `quote.settlementMode === 'DISABLED'`.
    const workspaceSource = readFileSync('./src/pages/Workspace.tsx', 'utf8');
    const guardIdx = workspaceSource.indexOf('quote.liveSettlementEnabled === false');
    const signCallIdx = workspaceSource.indexOf('signX402DevnetPaymentHeader({');
    assert.ok(guardIdx > 0, 'Workspace.tsx must explicitly guard quote.liveSettlementEnabled === false');
    assert.ok(signCallIdx > guardIdx, 'Early settlement-disabled guard must precede signX402DevnetPaymentHeader()');

    // 13E. Verify UI payment transparency guards:
    //      - Demo receipts in PaymentStatusCard.tsx are never labeled as on-chain "Settled"
    //      - AnswerPanel.tsx checks `authorization?.status === 'LIVE_SETTLED'` rather than hardcoding Demo
    //      - History.tsx explicitly communicates `localStorage` scope and `0.00 USDC real` for demo records
    const paymentCardSource = readFileSync(
      './src/components/payment/PaymentStatusCard.tsx',
      'utf8'
    );
    assert.ok(
      !paymentCardSource.includes('Settled · demo receipt issued'),
      'PaymentStatusCard.tsx must never label a demo receipt as "Settled"'
    );
    assert.ok(
      !paymentCardSource.includes('Demo settled ('),
      'PaymentStatusCard.tsx must never use "Demo settled" transaction status wording'
    );
    assert.ok(
      paymentCardSource.includes("const isConfirmedOnChain = authorization?.status === 'LIVE_SETTLED'"),
      'PaymentStatusCard.tsx must gate on-chain settlement confirmation on LIVE_SETTLED'
    );

    const answerPanelSource = readFileSync(
      './src/components/chat/AnswerPanel.tsx',
      'utf8'
    );
    assert.ok(
      answerPanelSource.includes("authorization?.status === 'LIVE_SETTLED'"),
      'AnswerPanel.tsx must render payment provenance dynamically from authorization.status'
    );

    const historySource = readFileSync('./src/pages/History.tsx', 'utf8');
    assert.ok(
      historySource.includes('localStorage'),
      'History.tsx must explicitly disclose browser localStorage scope'
    );
    assert.ok(
      historySource.includes('0.00 USDC real'),
      'History.tsx must clearly distinguish 0.00 USDC real charge on simulated entries'
    );
  }

  // ---------------------------------------------------------------------------
  // 14. Unpaid Live Route Rejection & Demo/Real Non-Confusion Invariant
  // ---------------------------------------------------------------------------
  {
    resetX402StateForTests();
    resetRateLimiterForTests();

    const unpaidReq = new Request('https://payperask.eayub006.workers.dev/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: 'Can an unpaid live request trigger Gemini or claim LIVE_SETTLED?',
        paid: true,
        settled: true,
        status: 'LIVE_SETTLED',
      }),
    });

    const unpaidRes = await handleAskPost(
      unpaidReq,
      {
        PAYPERASK_MODE: 'DEMO',
        SOLANA_NETWORK: 'solana-devnet',
        X402_RECIPIENT_WALLET: 'Hr6JugdUpj98oxY92WoQMU5733iCp9qW2KvWCX78RTuH',
        X402_LIVE_SETTLEMENT_ENABLED: 'false',
      },
      createMockContext('https://payperask.eayub006.workers.dev/api/ask', 'req_unpaid_guard'),
      {},
      new AbortController().signal
    );

    assert.equal(unpaidRes.status, 402, 'Unpaid /api/ask must return HTTP 402 Payment Required');
    assert.ok(
      unpaidRes.headers.get(X402_V2_HEADERS.PAYMENT_REQUIRED),
      'Unpaid /api/ask 402 challenge must include PAYMENT-REQUIRED header'
    );

    // Demo ?mode=demo execution must NEVER produce a LIVE settlement or non-null transactionSignature
    const demoSigReq = new Request(
      'https://payperask.eayub006.workers.dev/api/ask?mode=demo',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          [X402_V2_HEADERS.PAYMENT_SIGNATURE]: 'x402-v2 demo_sig=test_demo_only',
        },
        body: JSON.stringify({
          question: 'Verify demo mode never claims on-chain settlement.',
          skipTtsSynthesis: true,
        }),
      }
    );

    const demoSigRes = await handleAskPost(
      demoSigReq,
      {
        PAYPERASK_MODE: 'DEMO',
        SOLANA_NETWORK: 'solana-devnet',
        X402_LIVE_SETTLEMENT_ENABLED: 'false',
      },
      createMockContext(
        'https://payperask.eayub006.workers.dev/api/ask?mode=demo',
        'req_demo_non_confusion'
      ),
      {},
      new AbortController().signal
    );

    assert.equal(demoSigRes.status, 200);
    const demoPayload = (await demoSigRes.json()) as {
      mode: string;
      settlement: { mode: string; transactionSignature: string | null };
    };
    assert.equal(demoPayload.mode, 'DEMO');
    assert.equal(demoPayload.settlement.mode, 'DEMO');
    assert.ok(
      typeof demoPayload.settlement.transactionSignature === 'string' &&
        demoPayload.settlement.transactionSignature.startsWith('DEMO_'),
      'DEMO execution must explicitly prefix placeholder references with DEMO_'
    );
    assert.equal(
      isValidSolanaTxSignature(demoPayload.settlement.transactionSignature),
      false,
      'DEMO placeholder reference must never validate as a real 64-byte Base58 Solana tx signature'
    );
  }

  console.log(
    '[PASS] All 14 Phase 3B End-to-End x402 Payment, Independent Ed25519/SPL Verification, Replay/Concurrency, Paid AI+TTS, Post-Settlement Recovery, CAIP-2 SDK Parity, Quote Telemetry, and Demo/Live Non-Confusion tests passed.'
  );
}

runPhase3BTests().catch((err) => {
  console.error('[FAIL] Phase 3B test suite failed:', err);
  process.exit(1);
});
