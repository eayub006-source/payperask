import {
  PaymentAuthorizationResult,
  PaymentQuote,
  SolanaNetwork,
  WalletProviderName,
  WalletState,
} from '../../types';
import { generateDemoId, QUESTION_PRICE_USDC } from '../../utils/format';
import {
  AuthorizePaymentInput,
  CreateQuoteInput,
  PaymentProcessingService,
  WalletConnectionService,
} from './types';

const DEMO_WALLET_ADDRESSES: Record<WalletProviderName, string> = {
  Phantom: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',
  Solflare: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
  Backpack: '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM',
};

const DEMO_TREASURY_VAULT = 'Pay402VaultDemo11111111111111111111111111111';

export class MockSolanaWalletProvider implements WalletConnectionService {
  async connect(providerName: WalletProviderName, network: SolanaNetwork): Promise<WalletState> {
    await new Promise((resolve) => window.setTimeout(resolve, 520));
    return {
      connected: true,
      connecting: false,
      address: DEMO_WALLET_ADDRESSES[providerName],
      providerName,
      network,
      usdcBalance: 24.8,
      mode: 'DEMO',
    };
  }

  async disconnect(network: SolanaNetwork): Promise<WalletState> {
    await new Promise((resolve) => window.setTimeout(resolve, 150));
    return {
      connected: false,
      connecting: false,
      address: null,
      providerName: null,
      network,
      usdcBalance: 0,
      mode: 'DEMO',
    };
  }
}

export class MockX402PaymentProvider implements PaymentProcessingService {
  public readonly protocolVersion = 'x402-v2' as const;

  async requestQuote(input: CreateQuoteInput): Promise<PaymentQuote> {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(resolve, 260);
      if (input.signal) {
        input.signal.addEventListener(
          'abort',
          () => {
            window.clearTimeout(timer);
            reject(new DOMException('Quote request aborted', 'AbortError'));
          },
          { once: true }
        );
      }
    });
    const expiresAt = new Date(Date.now() + 2 * 60 * 1000).toISOString();

    return {
      questionId: generateDemoId('q402'),
      amountUsdc: QUESTION_PRICE_USDC,
      currency: 'USDC',
      protocol: 'x402-v2',
      network: input.network,
      recipientAddress: DEMO_TREASURY_VAULT,
      quoteSource: 'DEMO_SIMULATION',
      runtimeMode: 'DEMO',
      settlementMode: 'DEMO',
      expiresAt,
      mode: 'DEMO',
    };
  }

  async authorizePayment(input: AuthorizePaymentInput): Promise<PaymentAuthorizationResult> {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(resolve, 820);
      if (input.signal) {
        input.signal.addEventListener(
          'abort',
          () => {
            window.clearTimeout(timer);
            reject(new DOMException('Payment authorization aborted', 'AbortError'));
          },
          { once: true }
        );
      }
    });

    if (input.simulateFailure) {
      throw new Error(
        'Simulated wallet rejection: Payment authorization was cancelled in DEMO mode. No USDC was deducted.'
      );
    }

    const txId = generateDemoId('DEMO');

    return {
      transactionId: txId,
      quoteId: input.quote.questionId,
      amountUsdc: input.quote.amountUsdc,
      currency: 'USDC',
      network: input.quote.network,
      status: 'DEMO_SETTLED',
      authorizedAt: new Date().toISOString(),
      mode: 'DEMO',
      paymentProofHeader: `x402-v2 demo_sig=${txId};payer=${input.walletAddress.slice(0, 8)}`,
    };
  }
}
