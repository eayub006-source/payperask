import {
  address,
  createSolanaRpc,
} from '@solana/kit';

export const SOLANA_DEVNET_CAIP2 = 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1' as const;
export const SOLANA_DEVNET_GENESIS_HASH = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG' as const;
export const SOLANA_MAINNET_GENESIS_HASH = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d' as const;
export const SOLANA_DEVNET_USDC_MINT = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU' as const;
export const DEFAULT_SOLANA_DEVNET_RPC = 'https://api.devnet.solana.com' as const;
export const EXPECTED_USDC_DECIMALS = 6;
export const LAMPORTS_PER_SOL = 1_000_000_000;

export interface VerifiedDevnetEnvironment {
  rpcUrl: string;
  genesisHash: string;
  caip2NetworkId: typeof SOLANA_DEVNET_CAIP2;
  usdcMint: string;
  usdcDecimals: number;
  mintVerified: boolean;
}

export interface OnChainWalletBalances {
  solBalance: number;
  usdcBalance: number;
  usdcAtomicBalance: string;
  usdcDecimals: number;
  usdcMint: string;
  genesisHash: string;
}

export class SolanaClusterValidationError extends Error {
  public readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'SolanaClusterValidationError';
    this.code = code;
  }
}

export function assertDevnetRpcUrl(rpcUrl: string): string {
  const trimmed = rpcUrl.trim() || DEFAULT_SOLANA_DEVNET_RPC;
  const lowered = trimmed.toLowerCase();
  if (lowered.includes('mainnet')) {
    throw new SolanaClusterValidationError(
      'SOLANA_MAINNET_DISALLOWED',
      'Solana Mainnet RPC endpoints are disallowed in Phase 3A. Use Solana Devnet only.'
    );
  }
  return trimmed;
}

/**
 * Queries `getGenesisHash` on the configured Solana RPC endpoint and enforces
 * exact match against the official Solana Devnet genesis hash
 * (`EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG` -> CAIP-2 `solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1`).
 * Explicitly rejects Mainnet (`5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d`) or unknown clusters.
 */
export async function verifyDevnetGenesisHash(
  rpcUrl: string = DEFAULT_SOLANA_DEVNET_RPC
): Promise<string> {
  const safeRpcUrl = assertDevnetRpcUrl(rpcUrl);
  const rpc = createSolanaRpc(safeRpcUrl);
  const genesisHash = String(await rpc.getGenesisHash().send());

  if (
    genesisHash === SOLANA_MAINNET_GENESIS_HASH ||
    genesisHash.startsWith('5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp')
  ) {
    throw new SolanaClusterValidationError(
      'SOLANA_MAINNET_DISALLOWED',
      'Connected RPC returned Solana Mainnet genesis hash. Mainnet is disallowed in Phase 3A.'
    );
  }

  if (genesisHash !== SOLANA_DEVNET_GENESIS_HASH) {
    throw new SolanaClusterValidationError(
      'SOLANA_GENESIS_MISMATCH',
      `RPC genesis hash "${genesisHash}" does not match Solana Devnet (${SOLANA_DEVNET_GENESIS_HASH}).`
    );
  }

  return genesisHash;
}

/**
 * Verifies the official Devnet USDC SPL token mint account on-chain via `getTokenSupply`,
 * confirming decimals (`6`) rather than assuming hardcoded decimals.
 */
export async function verifyDevnetUsdcMint(
  rpcUrl: string = DEFAULT_SOLANA_DEVNET_RPC,
  usdcMintAddress: string = SOLANA_DEVNET_USDC_MINT
): Promise<{ mint: string; decimals: number }> {
  const safeRpcUrl = assertDevnetRpcUrl(rpcUrl);
  const rpc = createSolanaRpc(safeRpcUrl);
  const supplyResp = await rpc.getTokenSupply(address(usdcMintAddress)).send();
  const decimals = Number(supplyResp.value.decimals);

  if (!Number.isInteger(decimals) || decimals !== EXPECTED_USDC_DECIMALS) {
    throw new SolanaClusterValidationError(
      'USDC_DECIMALS_MISMATCH',
      `SPL token mint ${usdcMintAddress} reported ${String(decimals)} decimals; expected ${EXPECTED_USDC_DECIMALS}.`
    );
  }

  return {
    mint: usdcMintAddress,
    decimals,
  };
}

/**
 * Reads both native SOL balance (for rent/account visibility) and SPL USDC token balance
 * (summing all Devnet USDC token accounts owned by `ownerAddress`) after verifying the
 * RPC cluster genesis hash and SPL mint decimals.
 */
export async function fetchDevnetWalletBalances(params: {
  ownerAddress: string;
  rpcUrl?: string;
  usdcMintAddress?: string;
}): Promise<OnChainWalletBalances> {
  const safeRpcUrl = assertDevnetRpcUrl(params.rpcUrl ?? DEFAULT_SOLANA_DEVNET_RPC);
  const usdcMint = params.usdcMintAddress ?? SOLANA_DEVNET_USDC_MINT;

  const [genesisHash, verifiedMint] = await Promise.all([
    verifyDevnetGenesisHash(safeRpcUrl),
    verifyDevnetUsdcMint(safeRpcUrl, usdcMint),
  ]);

  const rpc = createSolanaRpc(safeRpcUrl);
  const owner = address(params.ownerAddress);
  const mint = address(verifiedMint.mint);

  const [lamportsResp, tokenAccountsResp] = await Promise.all([
    rpc.getBalance(owner).send(),
    rpc
      .getTokenAccountsByOwner(
        owner,
        { mint },
        { encoding: 'jsonParsed' }
      )
      .send(),
  ]);

  const lamports = Number(lamportsResp.value);
  const solBalance = Number((lamports / LAMPORTS_PER_SOL).toFixed(6));

  let totalAtomic = 0n;
  for (const item of tokenAccountsResp.value) {
    const parsedData = item.account.data as unknown as {
      parsed?: {
        info?: {
          tokenAmount?: {
            amount?: string;
            decimals?: number;
          };
        };
      };
    };
    const tokenAmount = parsedData?.parsed?.info?.tokenAmount;
    if (tokenAmount && typeof tokenAmount.amount === 'string') {
      if (
        typeof tokenAmount.decimals === 'number' &&
        tokenAmount.decimals !== verifiedMint.decimals
      ) {
        throw new SolanaClusterValidationError(
          'USDC_TOKEN_ACCOUNT_DECIMALS_MISMATCH',
          `Token account decimals (${tokenAmount.decimals}) did not match verified USDC mint decimals (${verifiedMint.decimals}).`
        );
      }
      totalAtomic += BigInt(tokenAmount.amount);
    }
  }

  const divisor = 10 ** verifiedMint.decimals;
  const usdcBalance = Number((Number(totalAtomic) / divisor).toFixed(verifiedMint.decimals));

  return {
    solBalance,
    usdcBalance,
    usdcAtomicBalance: totalAtomic.toString(),
    usdcDecimals: verifiedMint.decimals,
    usdcMint: verifiedMint.mint,
    genesisHash,
  };
}
