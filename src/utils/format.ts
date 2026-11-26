import { SolanaNetwork } from '../types';

const parsedPrice = Number(import.meta.env.VITE_QUESTION_PRICE_USDC);
export const QUESTION_PRICE_USDC =
  Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : 0.2;

export function formatUsdc(amount: number): string {
  return `${amount.toFixed(2)} USDC`;
}

export function truncateAddress(address: string, startChars = 4, endChars = 4): string {
  if (!address || address.length <= startChars + endChars + 3) {
    return address;
  }
  return `${address.slice(0, startChars)}...${address.slice(-endChars)}`;
}

export function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDuration(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatNetworkLabel(network: SolanaNetwork): string {
  return network === 'solana-devnet' ? 'Solana Devnet' : 'Solana Mainnet-Beta (Locked)';
}

export function generateDemoId(prefix: string): string {
  const chars = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let suffix = '';
  for (let i = 0; i < 16; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}_${suffix}`;
}
