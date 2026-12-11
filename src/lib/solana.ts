import "server-only";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import {
  AddressLookupTableAccount,
  ComputeBudgetProgram,
  Connection,
  PublicKey,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import { config } from "./config";
import type { JupInstruction } from "./jupiter";
import { USDC_MINT, WSOL_MINT } from "./tokens";

const g = globalThis as unknown as { __conn?: Connection };
export const connection = (g.__conn ??= new Connection(config.SOLANA_RPC_URL, "confirmed"));

export const MEMO_PROGRAM = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
const USDC = new PublicKey(USDC_MINT);

export function isSolanaAddress(s: string) {
  try {
    return new PublicKey(s).toBase58() === s;
  } catch {
    return false;
  }
}

/** The merchant's USDC token account (works for wallets and for PAJ deposit addresses). */
export const usdcAccountOf = (owner: string) => getAssociatedTokenAddressSync(USDC, new PublicKey(owner), true);

export const memoText = (invoiceId: string) => `orcinus:${invoiceId}`;
const memoIx = (text: string) => new TransactionInstruction({ keys: [], programId: MEMO_PROGRAM, data: Buffer.from(text, "utf8") });

const fromJup = (ix: JupInstruction) =>
  new TransactionInstruction({
    programId: new PublicKey(ix.programId),
    keys: ix.accounts.map((a) => ({ pubkey: new PublicKey(a.pubkey), isSigner: a.isSigner, isWritable: a.isWritable })),
    data: Buffer.from(ix.data, "base64"),
  });

async function lookupTables(addresses: string[]) {
  const out: AddressLookupTableAccount[] = [];
  for (const a of addresses) {
    const t = await connection.getAddressLookupTable(new PublicKey(a));
    if (t.value) out.push(t.value);
  }
  return out;
}

async function finish(payer: PublicKey, ixs: TransactionInstruction[], luts: AddressLookupTableAccount[] = []) {
  const { blockhash } = await connection.getLatestBlockhash("confirmed");
  const msg = new TransactionMessage({ payerKey: payer, recentBlockhash: blockhash, instructions: ixs }).compileToV0Message(luts);
  return Buffer.from(new VersionedTransaction(msg).serialize()).toString("base64");
}

/** Customer already holds USDC: a plain transfer to the merchant, plus the invoice memo. */
export async function buildUsdcTransfer(customer: string, merchantOwner: string, units: bigint, invoiceId: string) {
  const payer = new PublicKey(customer);
  const owner = new PublicKey(merchantOwner);
  const from = getAssociatedTokenAddressSync(USDC, payer, true);
  const to = getAssociatedTokenAddressSync(USDC, owner, true);
  return finish(payer, [
    ComputeBudgetProgram.setComputeUnitLimit({ units: 60_000 }),
    ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 200_000 }),
    createAssociatedTokenAccountIdempotentInstruction(payer, to, owner, USDC),
    createTransferCheckedInstruction(from, USDC, to, payer, units, 6),
    memoIx(memoText(invoiceId)),
  ]);
}

/**
 * Any other token: Jupiter swaps it and delivers USDC straight into the
 * merchant's token account in the same transaction. Orcinus never holds funds.
 */
export async function buildSwapTransfer(
  customer: string,
  merchantOwner: string,
  invoiceId: string,
  jupIx: {
    computeBudgetInstructions: JupInstruction[];
    setupInstructions: JupInstruction[];
    swapInstruction: JupInstruction;
    cleanupInstruction: JupInstruction | null;
    otherInstructions: JupInstruction[];
    addressLookupTableAddresses: string[];
  },
) {
  const payer = new PublicKey(customer);
  const owner = new PublicKey(merchantOwner);
  const to = getAssociatedTokenAddressSync(USDC, owner, true);
  const ixs = [
    ...jupIx.computeBudgetInstructions.map(fromJup),
    createAssociatedTokenAccountIdempotentInstruction(payer, to, owner, USDC),
    ...jupIx.setupInstructions.map(fromJup),
    ...(jupIx.otherInstructions ?? []).map(fromJup),
    fromJup(jupIx.swapInstruction),
    ...(jupIx.cleanupInstruction ? [fromJup(jupIx.cleanupInstruction)] : []),
    memoIx(memoText(invoiceId)),
  ];
  return finish(payer, ixs, await lookupTables(jupIx.addressLookupTableAddresses));
}

/* --------------------------------------------------------------- balances */

export type Holding = { mint: string; units: bigint; decimals: number; amount: number };

/** Every token the wallet holds (SOL shown as wrapped SOL's mint), dust excluded. */
export async function holdingsOf(owner: string): Promise<Holding[]> {
  const pk = new PublicKey(owner);
  const [sol, a, b] = await Promise.all([
    connection.getBalance(pk, "confirmed"),
    connection.getParsedTokenAccountsByOwner(pk, { programId: TOKEN_PROGRAM_ID }),
    connection.getParsedTokenAccountsByOwner(pk, { programId: TOKEN_2022_PROGRAM_ID }).catch(() => ({ value: [] })),
  ]);
  const byMint = new Map<string, Holding>();
  for (const acc of [...a.value, ...b.value]) {
    const info = acc.account.data.parsed?.info;
    const units = BigInt(info?.tokenAmount?.amount ?? "0");
    if (units === 0n) continue;
    const prev = byMint.get(info.mint);
    const decimals = info.tokenAmount.decimals as number;
    const total = (prev?.units ?? 0n) + units;
    byMint.set(info.mint, { mint: info.mint, units: total, decimals, amount: Number(total) / 10 ** decimals });
  }
  // Native SOL, keeping 0.01 SOL back for fees and token-account rent.
  const spendable = BigInt(Math.max(0, sol - 10_000_000));
  if (spendable > 0n) {
    const w = byMint.get(WSOL_MINT);
    const units = spendable + (w?.units ?? 0n);
    byMint.set(WSOL_MINT, { mint: WSOL_MINT, units, decimals: 9, amount: Number(units) / 1e9 });
  }
  return [...byMint.values()];
}

const decimalsCache = new Map<string, number>();
export async function mintDecimals(mint: string): Promise<number> {
  if (mint === WSOL_MINT) return 9;
  if (mint === USDC_MINT) return 6;
  const hit = decimalsCache.get(mint);
  if (hit !== undefined) return hit;
  const s = await connection.getTokenSupply(new PublicKey(mint));
  decimalsCache.set(mint, s.value.decimals);
  return s.value.decimals;
}

export async function usdcBalance(owner: string): Promise<number> {
  try {
    const b = await connection.getTokenAccountBalance(usdcAccountOf(owner), "confirmed");
    return Number(b.value.amount) / 1e6;
  } catch {
    return 0;
  }
}

export { ASSOCIATED_TOKEN_PROGRAM_ID };
