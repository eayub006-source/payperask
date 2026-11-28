import { RuntimeMode, SolanaNetwork } from '../types';

export interface PublicAppConfig {
  runtimeMode: RuntimeMode;
  apiBasePath: string;
  defaultNetwork: SolanaNetwork;
  solanaRpcUrl: string;
}

const metaEnv =
  ((import.meta as unknown as { env?: Record<string, string | undefined> }).env) ?? {};

const rawMode = metaEnv.VITE_RUNTIME_MODE;
const rawNetwork = metaEnv.VITE_SOLANA_NETWORK;

/**
 * Public frontend runtime configuration read from safe VITE_* variables.
 * Never store API secrets or private keys here.
 */
export const appConfig: PublicAppConfig = {
  // Enforce DEMO until LIVE backend providers are registered
  runtimeMode: rawMode === 'LIVE' ? 'DEMO' : 'DEMO',
  apiBasePath: metaEnv.VITE_API_BASE_PATH || '/api',
  defaultNetwork:
    rawNetwork === 'solana-mainnet-beta' ? 'solana-mainnet-beta' : 'solana-devnet',
  solanaRpcUrl: metaEnv.VITE_SOLANA_RPC_URL || 'https://api.devnet.solana.com',
};
