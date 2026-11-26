import {
  PaymentAuthorizationResult,
  PaymentQuote,
  SolanaNetwork,
  WalletProviderName,
  WalletState,
} from '../../types';

export interface AuthorizePaymentInput {
  quote: PaymentQuote;
  walletAddress: string;
  simulateFailure?: boolean;
  signal?: AbortSignal;
}

export interface CreateQuoteInput {
  question: string;
  network: SolanaNetwork;
  signal?: AbortSignal;
}

/**
 * Service contract for Solana wallet connection Adapter.
 * Designed to swap cleanly with @solana/wallet-adapter-react in LIVE mode.
 */
export interface WalletConnectionService {
  connect(providerName: WalletProviderName, network: SolanaNetwork): Promise<WalletState>;
  disconnect(network: SolanaNetwork): Promise<WalletState>;
}

/**
 * Service contract for x402 V2 payment challenge & authorization.
 * In DEMO mode, simulates an HTTP 402 quote and bounded USDC signature without touching real funds.
 * In LIVE mode, coordinates HTTP 402 challenges and X-PAYMENT headers against the Node.js verifier.
 */
export interface PaymentProcessingService {
  readonly protocolVersion: 'x402-v2';
  requestQuote(input: CreateQuoteInput): Promise<PaymentQuote>;
  authorizePayment(input: AuthorizePaymentInput): Promise<PaymentAuthorizationResult>;
}
