import {
  parseTransferCheckedInstruction as parseTransferCheckedInstructionToken,
  TOKEN_PROGRAM_ADDRESS,
} from '@solana-program/token';
import {
  findAssociatedTokenPda,
  parseTransferCheckedInstruction as parseTransferCheckedInstruction2022,
  TOKEN_2022_PROGRAM_ADDRESS,
} from '@solana-program/token-2022';
import {
  address,
  decompileTransactionMessage,
  getAddressEncoder,
  getBase58Encoder,
  getBase64Encoder,
  getCompiledTransactionMessageDecoder,
  getTransactionDecoder,
  isAddress,
  verifySignature,
} from '@solana/kit';
import type { X402PaymentRequirements } from '../types';
import { USDC_DECIMALS } from '../utils/constants';

const addressEncoder = getAddressEncoder();
const base58Encoder = getBase58Encoder();
const base64Encoder = getBase64Encoder();
const transactionDecoder = getTransactionDecoder();
const compiledMessageDecoder = getCompiledTransactionMessageDecoder();

export interface IndependentTxVerificationResult {
  valid: boolean;
  payerAddress?: string;
  merchantOwner?: string;
  merchantAssociatedTokenAccount?: string;
  failureReason?: string;
}

/**
 * Derives the canonical SPL Associated Token Account (ATA) PDA for `(ownerAddress, mintAddress)`
 * under the standard SPL Token Program (`TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`).
 */
export async function deriveMerchantUsdcAta(
  ownerAddress: string,
  mintAddress: string,
  tokenProgram: typeof TOKEN_PROGRAM_ADDRESS | typeof TOKEN_2022_PROGRAM_ADDRESS = TOKEN_PROGRAM_ADDRESS
): Promise<string> {
  if (!isAddress(ownerAddress)) {
    throw new Error(`Invalid Solana merchant wallet address: "${ownerAddress}".`);
  }
  if (!isAddress(mintAddress)) {
    throw new Error(`Invalid SPL token mint address: "${mintAddress}".`);
  }

  const [ata] = await findAssociatedTokenPda({
    mint: address(mintAddress),
    owner: address(ownerAddress),
    tokenProgram,
  });
  return ata.toString();
}

/**
 * Validates that a settlement transaction signature returned by the facilitator
 * is a genuine 64-byte Ed25519 signature encoded in Base58 (84–88 characters, valid alphabet).
 */
export function isValidSolanaTxSignature(signature: string | null | undefined): boolean {
  if (typeof signature !== 'string') return false;
  const trimmed = signature.trim();
  if (trimmed.length < 43 || trimmed.length > 90) return false;
  if (!/^[1-9A-HJ-NP-Za-km-z]+$/.test(trimmed)) return false;
  try {
    const decoded = base58Encoder.encode(trimmed);
    if (decoded.byteLength !== 64) return false;
    for (let i = 0; i < decoded.byteLength; i += 1) {
      if (decoded[i] !== 0) return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function verifyEd25519MessageSignature(
  signerAddr: string,
  signatureBytes: Uint8Array,
  messageBytes: Uint8Array
): Promise<boolean> {
  try {
    const pubKeyBytes = addressEncoder.encode(address(signerAddr));
    const pubCopy = new Uint8Array(pubKeyBytes.byteLength);
    pubCopy.set(pubKeyBytes as unknown as ArrayLike<number>);
    const sigCopy = new Uint8Array(signatureBytes.byteLength);
    sigCopy.set(signatureBytes as unknown as ArrayLike<number>);
    const msgCopy = new Uint8Array(messageBytes.byteLength);
    msgCopy.set(messageBytes as unknown as ArrayLike<number>);

    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      pubCopy,
      'Ed25519',
      true,
      ['verify']
    );
    return await verifySignature(
      cryptoKey,
      sigCopy as unknown as Parameters<typeof verifySignature>[1],
      msgCopy as unknown as Parameters<typeof verifySignature>[2]
    );
  } catch {
    return false;
  }
}

/**
 * Independently decodes, decompiles, and cryptographically verifies the client's
 * partially-signed Solana wire transaction BEFORE and IN ADDITION TO facilitator verification:
 *
 * 1. Verifies static feePayer matches the facilitator `extra.feePayer`.
 * 2. Cryptographically verifies every non-feePayer Ed25519 signature over `messageBytes`.
 * 3. Extracts the SPL `TransferChecked` instruction and verifies:
 *    - `mint === requirements.asset` (Devnet USDC)
 *    - `decimals === 6`
 *    - `amount === BigInt(expectedAmount)` (`200000` atomic units = `0.20 USDC`)
 *    - `destination === findAssociatedTokenPda(mint, payTo)` (exact merchant ATA)
 *    - `authority` is a verified transaction signer and NOT the facilitator `feePayer`.
 */
export async function verifySolanaTransferTransactionIndependently(
  wireTransactionBase64: string,
  requirements: X402PaymentRequirements
): Promise<IndependentTxVerificationResult> {
  let wireBytes: ReadonlyUint8Array;
  try {
    wireBytes = base64Encoder.encode(wireTransactionBase64.trim());
  } catch {
    return {
      valid: false,
      failureReason: 'Wire transaction is not valid Base64.',
    };
  }

  let decodedTx;
  let compiled;
  try {
    decodedTx = transactionDecoder.decode(wireBytes);
    compiled = compiledMessageDecoder.decode(decodedTx.messageBytes);
  } catch {
    return {
      valid: false,
      failureReason: 'Wire transaction could not be decoded as a valid Solana transaction.',
    };
  }

  const expectedFeePayer =
    typeof requirements.extra?.feePayer === 'string' ? requirements.extra.feePayer : '';
  const staticFeePayer = compiled.staticAccounts[0]?.toString() ?? '';
  if (expectedFeePayer && staticFeePayer !== expectedFeePayer) {
    return {
      valid: false,
      failureReason: `Transaction feePayer (${staticFeePayer}) does not match facilitator feePayer (${expectedFeePayer}).`,
    };
  }

  const numSigners = compiled.header.numSignerAccounts;
  if (numSigners < 2) {
    return {
      valid: false,
      failureReason: 'Transaction is missing a customer token authority signer.',
    };
  }

  const verifiedSigners = new Set<string>();
  const msgBytes = new Uint8Array(decodedTx.messageBytes.byteLength);
  msgBytes.set(decodedTx.messageBytes as unknown as ArrayLike<number>);

  for (let i = 1; i < numSigners; i += 1) {
    const signerAddr = compiled.staticAccounts[i]?.toString();
    if (!signerAddr) {
      return { valid: false, failureReason: 'Malformed static signer account table.' };
    }
    const rawSig = decodedTx.signatures[address(signerAddr)];
    if (!rawSig || rawSig.byteLength !== 64) {
      return {
        valid: false,
        failureReason: `Missing 64-byte Ed25519 signature for required signer ${signerAddr}.`,
      };
    }
    const sigCopy = new Uint8Array(64);
    sigCopy.set(rawSig as unknown as ArrayLike<number>);

    // Reject all-zero (unsigned) signature slots
    if (sigCopy.every((b) => b === 0)) {
      return {
        valid: false,
        failureReason: `Unsigned signature slot for required signer ${signerAddr}.`,
      };
    }

    const sigOk = await verifyEd25519MessageSignature(signerAddr, sigCopy, msgBytes);
    if (!sigOk) {
      return {
        valid: false,
        failureReason: `Invalid Ed25519 cryptographic signature for signer ${signerAddr}.`,
      };
    }
    verifiedSigners.add(signerAddr);
  }

  // If the transaction uses Address Lookup Tables, static decompilation without RPC LUT lookup
  // isn't available synchronously; ensure standard v0/legacy static messages are verified in full.
  const hasLookups =
    'addressTableLookups' in compiled &&
    Array.isArray(compiled.addressTableLookups) &&
    compiled.addressTableLookups.length > 0;
  if (hasLookups) {
    return {
      valid: false,
      failureReason:
        'Address Lookup Table transactions are not supported for direct SPL TransferChecked verification.',
    };
  }

  let decompiled;
  try {
    decompiled = decompileTransactionMessage(compiled);
  } catch {
    return {
      valid: false,
      failureReason: 'Could not decompile Solana transaction message instructions.',
    };
  }

  const instructions = decompiled.instructions ?? [];
  const tokenInstructions = instructions.filter((ix) => {
    const prog = ix.programAddress.toString();
    return (
      prog === TOKEN_PROGRAM_ADDRESS.toString() ||
      prog === TOKEN_2022_PROGRAM_ADDRESS.toString()
    );
  });

  if (tokenInstructions.length === 0) {
    return {
      valid: false,
      failureReason: 'Transaction does not contain an SPL Token TransferChecked instruction.',
    };
  }

  const transferIx = tokenInstructions[0];
  const tokenProgramStr = transferIx.programAddress.toString();
  const isToken2022 = tokenProgramStr === TOKEN_2022_PROGRAM_ADDRESS.toString();

  let parsedTransfer;
  try {
    parsedTransfer = isToken2022
      ? parseTransferCheckedInstruction2022(
          transferIx as Parameters<typeof parseTransferCheckedInstruction2022>[0]
        )
      : parseTransferCheckedInstructionToken(
          transferIx as Parameters<typeof parseTransferCheckedInstructionToken>[0]
        );
  } catch {
    return {
      valid: false,
      failureReason: 'Failed to parse SPL Token TransferChecked instruction.',
    };
  }

  const authorityAddr = parsedTransfer.accounts.authority.address.toString();
  if (expectedFeePayer && authorityAddr === expectedFeePayer) {
    return {
      valid: false,
      failureReason: 'Invalid transfer: facilitator feePayer cannot be the token authority.',
    };
  }
  if (!verifiedSigners.has(authorityAddr)) {
    return {
      valid: false,
      failureReason: `Transfer authority (${authorityAddr}) did not sign the transaction.`,
    };
  }

  const mintAddr = parsedTransfer.accounts.mint.address.toString();
  if (mintAddr !== requirements.asset) {
    return {
      valid: false,
      failureReason: `SPL TransferChecked mint (${mintAddr}) does not match required Devnet USDC mint (${requirements.asset}).`,
    };
  }

  if (parsedTransfer.data.decimals !== USDC_DECIMALS) {
    return {
      valid: false,
      failureReason: `SPL TransferChecked decimals (${parsedTransfer.data.decimals}) must equal ${USDC_DECIMALS}.`,
    };
  }

  const expectedAmount = BigInt(requirements.amount ?? requirements.maxAmountRequired);
  if (parsedTransfer.data.amount !== expectedAmount) {
    return {
      valid: false,
      failureReason: `SPL TransferChecked amount (${parsedTransfer.data.amount.toString()}) does not match required ${expectedAmount.toString()} atomic units.`,
    };
  }

  let expectedDestAta: string;
  try {
    expectedDestAta = await deriveMerchantUsdcAta(
      requirements.payTo,
      requirements.asset,
      isToken2022 ? TOKEN_2022_PROGRAM_ADDRESS : TOKEN_PROGRAM_ADDRESS
    );
  } catch (err) {
    return {
      valid: false,
      failureReason:
        err instanceof Error ? err.message : 'Invalid merchant recipient address configuration.',
    };
  }

  const actualDest = parsedTransfer.accounts.destination.address.toString();
  // Accept either the derived ATA for `payTo` OR direct match if `payTo` was configured as the ATA itself
  if (actualDest !== expectedDestAta && actualDest !== requirements.payTo) {
    return {
      valid: false,
      failureReason: `SPL TransferChecked destination (${actualDest}) does not match merchant USDC ATA (${expectedDestAta}).`,
    };
  }

  return {
    valid: true,
    payerAddress: authorityAddr,
    merchantOwner: requirements.payTo,
    merchantAssociatedTokenAccount: expectedDestAta,
  };
}

type ReadonlyUint8Array = ReturnType<typeof base64Encoder.encode>;
