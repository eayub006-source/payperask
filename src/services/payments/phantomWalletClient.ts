import {
  address,
  getTransactionDecoder,
  getTransactionEncoder,
  type SignatureDictionary,
  type Transaction,
  type TransactionPartialSigner,
  type TransactionWithinSizeLimit,
  type TransactionWithLifetime,
} from '@solana/kit';
import {
  SolanaSignTransaction,
  type SolanaSignTransactionFeature,
} from '@solana/wallet-standard-features';
import { getWallets } from '@wallet-standard/app';
import type { Wallet, WalletAccount } from '@wallet-standard/base';
import {
  StandardConnect,
  StandardDisconnect,
  StandardEvents,
  type StandardConnectFeature,
  type StandardDisconnectFeature,
  type StandardEventsFeature,
} from '@wallet-standard/features';

export interface PhantomInjectedPublicKey {
  toBase58(): string;
  toBytes?(): Uint8Array;
}

export interface PhantomInjectedProvider {
  isPhantom?: boolean;
  isConnected?: boolean;
  publicKey?: PhantomInjectedPublicKey | null;
  connect(options?: { onlyIfTrusted?: boolean }): Promise<{ publicKey: PhantomInjectedPublicKey }>;
  disconnect(): Promise<void>;
  signTransaction?<T extends { serialize(): Uint8Array }>(transaction: T): Promise<T>;
  on?(event: 'connect' | 'disconnect' | 'accountChanged', handler: (...args: unknown[]) => void): void;
  removeListener?(
    event: 'connect' | 'disconnect' | 'accountChanged',
    handler: (...args: unknown[]) => void
  ): void;
}

interface BrowserPhantomGlobal {
  addEventListener?: unknown;
  phantom?: {
    solana?: PhantomInjectedProvider;
  };
  solana?: PhantomInjectedProvider;
}

function getBrowserWindow(): BrowserPhantomGlobal | undefined {
  return (globalThis as unknown as { window?: BrowserPhantomGlobal }).window;
}

export type PhantomWalletErrorCode =
  | 'PHANTOM_NOT_INSTALLED'
  | 'USER_REJECTED_CONNECTION'
  | 'USER_REJECTED_SIGNATURE'
  | 'MAINNET_ACCOUNT_DISALLOWED'
  | 'CONNECTION_FAILED'
  | 'SIGNING_FAILED';

export class PhantomWalletError extends Error {
  public readonly code: PhantomWalletErrorCode;
  constructor(code: PhantomWalletErrorCode, message: string) {
    super(message);
    this.name = 'PhantomWalletError';
    this.code = code;
  }
}

function isUserRejection(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  if (code === 4001 || code === 'ACTION_REJECTED') return true;
  const message = String((err as { message?: unknown }).message ?? '').toLowerCase();
  return (
    message.includes('user rejected') ||
    message.includes('rejected the request') ||
    message.includes('cancelled') ||
    message.includes('canceled') ||
    message.includes('declined')
  );
}

/**
 * Discovers Phantom via the official Solana Wallet Standard registry (`@wallet-standard/app`)
 * first, falling back to `window.phantom?.solana` when running in environments that expose
 * only the injected Phantom provider.
 *
 * Security invariant: Never asks for, accepts, or stores seed phrases or private keys.
 */
export function findPhantomStandardWallet(): Wallet | null {
  const win = getBrowserWindow();
  if (!win || typeof win.addEventListener !== 'function') return null;
  try {
    const { get } = getWallets();
    const wallets = get();
    const phantom = wallets.find(
      (w) =>
        w.name.toLowerCase().includes('phantom') &&
        StandardConnect in w.features &&
        SolanaSignTransaction in w.features
    );
    return phantom ?? null;
  } catch {
    return null;
  }
}

export function getInjectedPhantomProvider(): PhantomInjectedProvider | null {
  const win = getBrowserWindow();
  if (!win) return null;
  if (win.phantom?.solana?.isPhantom) {
    return win.phantom.solana;
  }
  if (win.solana?.isPhantom) {
    return win.solana;
  }
  return null;
}

export function detectPhantomAvailability(): {
  installed: boolean;
  viaWalletStandard: boolean;
} {
  const stdWallet = findPhantomStandardWallet();
  if (stdWallet) {
    return { installed: true, viaWalletStandard: true };
  }
  const injected = getInjectedPhantomProvider();
  return {
    installed: Boolean(injected),
    viaWalletStandard: false,
  };
}

function validateDevnetAccountChains(account: WalletAccount): void {
  const chains = account.chains ?? [];
  if (chains.length === 0) return;

  // Allow accounts that support `solana:devnet`, `solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1`,
  // or generic `solana:*` multi-chain wallets. Reject accounts locked exclusively to `solana:mainnet`.
  const supportsDevnetOrMulti = chains.some(
    (chain) =>
      chain === 'solana:devnet' ||
      chain === 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1' ||
      chain === 'solana:mainnet' // Phantom multi-chain standard accounts list mainnet+devnet+testnet together
  );
  const onlyMainnet =
    chains.length === 1 &&
    (chains[0] === 'solana:mainnet' ||
      chains[0] === 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp');

  if (onlyMainnet || !supportsDevnetOrMulti) {
    throw new PhantomWalletError(
      'MAINNET_ACCOUNT_DISALLOWED',
      'Solana Mainnet-only wallet sessions are disallowed in Phase 3A. Switch Phantom to Solana Devnet.'
    );
  }
}

export interface ConnectedPhantomSession {
  address: string;
  viaWalletStandard: boolean;
  signer: TransactionPartialSigner;
  disconnect(): Promise<void>;
  subscribeEvents(handlers: {
    onAccountChanged: (newAddress: string | null) => void;
    onDisconnect: () => void;
  }): () => void;
}

/**
 * Creates a `@solana/kit` `TransactionPartialSigner` backed by Solana Wallet Standard
 * `solana:signTransaction` on `solana:devnet`, enabling direct compatibility with
 * `@x402/svm/exact/client` (`ExactSvmScheme`) without importing legacy `@solana/web3.js@1.x`.
 */
export function createWalletStandardKitSigner(
  wallet: Wallet,
  account: WalletAccount
): TransactionPartialSigner {
  const signerAddress = address(account.address);
  const encoder = getTransactionEncoder();
  const decoder = getTransactionDecoder();

  return {
    address: signerAddress,
    async signTransactions(
      transactions: readonly (Transaction &
        TransactionWithinSizeLimit &
        TransactionWithLifetime)[]
    ): Promise<readonly SignatureDictionary[]> {
      const signFeature = wallet.features[
        SolanaSignTransaction
      ] as SolanaSignTransactionFeature[typeof SolanaSignTransaction] | undefined;

      if (!signFeature) {
        throw new PhantomWalletError(
          'SIGNING_FAILED',
          'Connected Phantom wallet does not expose solana:signTransaction.'
        );
      }

      try {
        const inputs = transactions.map((tx) => {
          const encoded = encoder.encode(tx);
          const copy = new Uint8Array(encoded.byteLength);
          copy.set(encoded as unknown as ArrayLike<number>);
          return {
            account,
            transaction: copy,
            chain: 'solana:devnet' as const,
          };
        });
        const outputs = await signFeature.signTransaction(...inputs);
        return outputs.map((out) => {
          const decoded = decoder.decode(out.signedTransaction);
          const sigBytes = decoded.signatures[signerAddress];
          if (!sigBytes) {
            throw new Error('Signed transaction did not include signature for connected wallet.');
          }
          return { [signerAddress]: sigBytes } as SignatureDictionary;
        });
      } catch (err) {
        if (isUserRejection(err)) {
          throw new PhantomWalletError(
            'USER_REJECTED_SIGNATURE',
            'Transaction signature request was cancelled in Phantom.'
          );
        }
        throw new PhantomWalletError(
          'SIGNING_FAILED',
          err instanceof Error ? err.message : 'Phantom failed to sign the Solana Devnet transaction.'
        );
      }
    },
  };
}

/**
 * Connects to Phantom Wallet on Solana Devnet via Wallet Standard (preferred) or
 * `window.phantom?.solana` fallback, returning a clean session + `@solana/kit` signer.
 */
export async function connectPhantomDevnetWallet(options?: {
  silent?: boolean;
}): Promise<ConnectedPhantomSession> {
  const stdWallet = findPhantomStandardWallet();

  if (stdWallet) {
    const connectFeature = stdWallet.features[
      StandardConnect
    ] as StandardConnectFeature[typeof StandardConnect];

    let accounts: readonly WalletAccount[];
    try {
      const result = await connectFeature.connect(
        options?.silent ? { silent: true } : undefined
      );
      accounts = result.accounts;
    } catch (err) {
      if (isUserRejection(err)) {
        throw new PhantomWalletError(
          'USER_REJECTED_CONNECTION',
          'Wallet connection request was rejected in Phantom.'
        );
      }
      throw new PhantomWalletError(
        'CONNECTION_FAILED',
        err instanceof Error ? err.message : 'Failed to connect to Phantom Wallet.'
      );
    }

    const primaryAccount = accounts[0] ?? stdWallet.accounts[0];
    if (!primaryAccount?.address) {
      throw new PhantomWalletError(
        'CONNECTION_FAILED',
        'Phantom did not return an active Solana account.'
      );
    }

    validateDevnetAccountChains(primaryAccount);
    const signer = createWalletStandardKitSigner(stdWallet, primaryAccount);

    return {
      address: primaryAccount.address,
      viaWalletStandard: true,
      signer,
      async disconnect() {
        const disconnectFeature = stdWallet.features[
          StandardDisconnect
        ] as StandardDisconnectFeature[typeof StandardDisconnect] | undefined;
        if (disconnectFeature) {
          await disconnectFeature.disconnect();
        }
      },
      subscribeEvents({ onAccountChanged, onDisconnect }) {
        const eventsFeature = stdWallet.features[
          StandardEvents
        ] as StandardEventsFeature[typeof StandardEvents] | undefined;
        if (!eventsFeature) {
          return () => {};
        }
        return eventsFeature.on('change', ({ accounts: nextAccounts }) => {
          if (!nextAccounts) return;
          if (nextAccounts.length === 0) {
            onDisconnect();
          } else if (nextAccounts[0]?.address) {
            onAccountChanged(nextAccounts[0].address);
          }
        });
      },
    };
  }

  const injected = getInjectedPhantomProvider();
  if (!injected) {
    throw new PhantomWalletError(
      'PHANTOM_NOT_INSTALLED',
      'Phantom Wallet extension was not detected in this browser. Install Phantom (https://phantom.com) or continue in DEMO Wallet mode.'
    );
  }

  let pubkeyBase58: string;
  try {
    const resp = await injected.connect(
      options?.silent ? { onlyIfTrusted: true } : undefined
    );
    pubkeyBase58 = resp.publicKey.toBase58();
  } catch (err) {
    if (isUserRejection(err)) {
      throw new PhantomWalletError(
        'USER_REJECTED_CONNECTION',
        'Wallet connection request was rejected in Phantom.'
      );
    }
    throw new PhantomWalletError(
      'CONNECTION_FAILED',
      err instanceof Error ? err.message : 'Failed to connect to Phantom Wallet.'
    );
  }

  const signerAddress = address(pubkeyBase58);
  const encoder = getTransactionEncoder();
  const decoder = getTransactionDecoder();

  const fallbackSigner: TransactionPartialSigner = {
    address: signerAddress,
    async signTransactions(
      transactions: readonly (Transaction &
        TransactionWithinSizeLimit &
        TransactionWithLifetime)[]
    ): Promise<readonly SignatureDictionary[]> {
      // Re-check if Wallet Standard registered after connect
      const postConnectStd = findPhantomStandardWallet();
      if (postConnectStd && postConnectStd.accounts[0]) {
        const upgraded = createWalletStandardKitSigner(
          postConnectStd,
          postConnectStd.accounts[0]
        );
        return upgraded.signTransactions(transactions);
      }

      if (!injected.signTransaction) {
        throw new PhantomWalletError(
          'SIGNING_FAILED',
          'Phantom provider does not support transaction signing in this context.'
        );
      }

      try {
        const results: SignatureDictionary[] = [];
        for (const tx of transactions) {
          const encoded = encoder.encode(tx);
          const rawBytes = new Uint8Array(encoded.byteLength);
          rawBytes.set(encoded as unknown as ArrayLike<number>);
          const signedShim = await injected.signTransaction({
            serialize: () => rawBytes,
          });
          const signedBytes = signedShim.serialize();
          const decoded = decoder.decode(signedBytes);
          const sigBytes = decoded.signatures[signerAddress];
          if (!sigBytes) {
            throw new Error('Signed transaction did not include signature for connected wallet.');
          }
          results.push({ [signerAddress]: sigBytes } as SignatureDictionary);
        }
        return results;
      } catch (err) {
        if (isUserRejection(err)) {
          throw new PhantomWalletError(
            'USER_REJECTED_SIGNATURE',
            'Transaction signature request was cancelled in Phantom.'
          );
        }
        throw new PhantomWalletError(
          'SIGNING_FAILED',
          err instanceof Error ? err.message : 'Phantom failed to sign transaction.'
        );
      }
    },
  };

  return {
    address: pubkeyBase58,
    viaWalletStandard: false,
    signer: fallbackSigner,
    async disconnect() {
      await injected.disconnect();
    },
    subscribeEvents({ onAccountChanged, onDisconnect }) {
      const handleDisconnect = () => onDisconnect();
      const handleAccountChanged = (newPubkey: unknown) => {
        if (
          newPubkey &&
          typeof newPubkey === 'object' &&
          typeof (newPubkey as PhantomInjectedPublicKey).toBase58 === 'function'
        ) {
          onAccountChanged((newPubkey as PhantomInjectedPublicKey).toBase58());
        } else {
          onDisconnect();
        }
      };

      injected.on?.('disconnect', handleDisconnect);
      injected.on?.('accountChanged', handleAccountChanged);
      return () => {
        injected.removeListener?.('disconnect', handleDisconnect);
        injected.removeListener?.('accountChanged', handleAccountChanged);
      };
    },
  };
}
