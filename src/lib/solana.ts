import { ed25519 } from "@noble/curves/ed25519";
import { b64, fromBase58 } from "./codec";
import { addressOf, secretKey64 } from "./keys";
import { activeRpcUrl, explorerTx, rpc, SOL_MINT, type Network, type TokenRow } from "./net";
import { assetUrl, tokenMeta } from "./tokens";

const SYSTEM_PROGRAM = "11111111111111111111111111111111";

function u64le(n: bigint): Uint8Array {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigUint64(0, n, true);
  return out;
}

function compactU16(n: number): Uint8Array {
  if (n < 128) return Uint8Array.of(n);
  if (n < 16384) return Uint8Array.of((n & 0x7f) | 0x80, n >> 7);
  return Uint8Array.of((n & 0x7f) | 0x80, ((n >> 7) & 0x7f) | 0x80, n >> 14);
}

/** Build a legacy SystemProgram.transfer transaction (unsigned bytes before sig). */
export function buildSolTransfer(from: string, to: string, lamports: bigint, recentBlockhash: string): Uint8Array {
  const fromKey = fromBase58(from);
  const toKey = fromBase58(to);
  const blockhash = fromBase58(recentBlockhash);
  const accountKeys = [fromKey, toKey, fromBase58(SYSTEM_PROGRAM)];
  // Message header: 1 required signed, 0 readonly signed, 1 readonly unsigned
  const header = Uint8Array.of(1, 0, 1);
  const keysLen = compactU16(accountKeys.length);
  const keys = new Uint8Array(32 * accountKeys.length);
  accountKeys.forEach((k, i) => keys.set(k, i * 32));
  // Instruction: programIdIndex=2, accounts [0,1], data = transfer(2) + lamports
  const ixData = new Uint8Array(4 + 8);
  new DataView(ixData.buffer).setUint32(0, 2, true);
  ixData.set(u64le(lamports), 4);
  const ix = new Uint8Array([2, 2, 0, 1, ixData.length, ...ixData]);
  const ixCount = compactU16(1);
  const message = new Uint8Array(header.length + keysLen.length + keys.length + 32 + ixCount.length + ix.length);
  let o = 0;
  message.set(header, o); o += header.length;
  message.set(keysLen, o); o += keysLen.length;
  message.set(keys, o); o += keys.length;
  message.set(blockhash, o); o += 32;
  message.set(ixCount, o); o += ixCount.length;
  message.set(ix, o);
  return message;
}

export function signTransactionMessage(secret: Uint8Array, message: Uint8Array): Uint8Array {
  const sig = ed25519.sign(message, secret);
  const wire = new Uint8Array(1 + 64 + message.length);
  wire[0] = 1;
  wire.set(sig, 1);
  wire.set(message, 65);
  return wire;
}

export async function publicBalances(network: Network, address: string): Promise<TokenRow[]> {
  const lamports = await rpc<number>(network, "getBalance", [address, { commitment: "confirmed" }]);
  const solMeta = tokenMeta(SOL_MINT);
  const sol: TokenRow = {
    mint: SOL_MINT,
    sym: solMeta.sym,
    name: solMeta.name,
    amount: String(lamports),
    decimals: 9,
    uiAmount: (lamports / 1e9).toFixed(9).replace(/\.?0+$/, "") || "0",
    icon: assetUrl(solMeta.icon),
  };
  const programs = ["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"];
  const pages = await Promise.all(
    programs.map((programId) =>
      rpc<{
        value: { pubkey: string; account: { data: { parsed: { info: { mint: string; tokenAmount: { amount: string; decimals: number; uiAmountString: string } } } } } }[];
      }>(network, "getTokenAccountsByOwner", [address, { programId }, { encoding: "jsonParsed", commitment: "confirmed" }]).catch(() => ({ value: [] })),
    ),
  );
  const tokenRes = { value: pages.flatMap((page) => page.value ?? []) };
  const tokens: TokenRow[] = (tokenRes.value ?? []).map((row) => {
    const info = row.account.data.parsed.info;
    const ta = info.tokenAmount;
    const meta = tokenMeta(info.mint);
    return {
      mint: info.mint,
      sym: meta.sym,
      name: meta.name,
      amount: ta.amount,
      decimals: ta.decimals,
      uiAmount: ta.uiAmountString,
      icon: assetUrl(meta.icon),
    };
  });
  return [sol, ...tokens.filter((t) => t.amount !== "0")];
}

export async function sendSol(network: Network, secret: Uint8Array, to: string, lamports: bigint): Promise<{ signature: string; url: string }> {
  const from = addressOf(secret);
  const { value } = await rpc<{ value: { blockhash: string } }>(network, "getLatestBlockhash", [{ commitment: "confirmed" }]);
  const message = buildSolTransfer(from, to, lamports, value.blockhash);
  const wire = signTransactionMessage(secret, message);
  const signature = await rpc<string>(network, "sendTransaction", [
    b64(wire),
    { encoding: "base64", skipPreflight: false, preflightCommitment: "confirmed" },
  ]);
  await confirmSignature(network, signature);
  return { signature, url: explorerTx(network, signature) };
}

export async function confirmSignature(network: Network, signature: string) {
  for (let i = 0; i < 20; i++) {
    const status = await rpc<{ value: ({ err: unknown; confirmationStatus?: string } | null)[] }>(network, "getSignatureStatuses", [
      [signature],
      { searchTransactionHistory: true },
    ]);
    const row = status.value?.[0];
    if (row?.err) throw new Error("Transaction failed on chain.");
    if (row?.confirmationStatus === "confirmed" || row?.confirmationStatus === "finalized") return;
    await new Promise((resolve) => setTimeout(resolve, 700));
  }
}

export function parseSolAmount(ui: string): bigint {
  const t = ui.trim();
  if (!/^\d+(\.\d+)?$/.test(t)) throw new Error("Enter a valid SOL amount.");
  const [whole, frac = ""] = t.split(".");
  const padded = (frac + "000000000").slice(0, 9);
  return BigInt(whole) * 1_000_000_000n + BigInt(padded);
}

export function isSolAddress(value: string): boolean {
  try {
    return fromBase58(value).length === 32;
  } catch {
    return false;
  }
}

/** Sign arbitrary bytes (Wallet Standard). */
export function signMessage(secret: Uint8Array, message: Uint8Array) {
  return {
    signature: ed25519.sign(message, secret),
    publicKey: ed25519.getPublicKey(secret),
    secretKey: secretKey64(secret),
  };
}

export function parseTokenAmount(ui: string, decimals: number): bigint {
  const t = ui.trim();
  if (!/^\d+(\.\d+)?$/.test(t)) throw new Error("Enter a valid amount.");
  const [whole, frac = ""] = t.split(".");
  const padded = (frac + "0".repeat(decimals)).slice(0, decimals);
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(padded || "0");
}

/** SPL Token transfer using the wallet's public key as owner. */
export async function sendSpl(
  network: Network,
  secret: Uint8Array,
  mint: string,
  toOwner: string,
  uiAmount: string,
): Promise<{ signature: string; url: string }> {
  const { Connection, Keypair, PublicKey, Transaction } = await import("@solana/web3.js");
  const {
    createAssociatedTokenAccountIdempotentInstruction,
    createTransferCheckedInstruction,
    createTransferCheckedWithFeeInstruction,
    getAssociatedTokenAddressSync,
    getMint,
    getTransferFeeConfig,
    calculateEpochFee,
    TOKEN_PROGRAM_ID,
    TOKEN_2022_PROGRAM_ID,
    ASSOCIATED_TOKEN_PROGRAM_ID,
  } = await import("@solana/spl-token");
  const conn = new Connection(activeRpcUrl(network), "confirmed");
  const kp = Keypair.fromSeed(secret);
  const mintPk = new PublicKey(mint);
  const mintAccount = await conn.getAccountInfo(mintPk);
  if (!mintAccount) throw new Error("Token mint was not found.");
  const programId = mintAccount.owner.equals(TOKEN_2022_PROGRAM_ID) ? TOKEN_2022_PROGRAM_ID : TOKEN_PROGRAM_ID;
  const mintInfo = await getMint(conn, mintPk, "confirmed", programId);
  const amount = parseTokenAmount(uiAmount, mintInfo.decimals);
  const fromAta = getAssociatedTokenAddressSync(mintPk, kp.publicKey, false, programId, ASSOCIATED_TOKEN_PROGRAM_ID);
  const toAta = getAssociatedTokenAddressSync(mintPk, new PublicKey(toOwner), false, programId, ASSOCIATED_TOKEN_PROGRAM_ID);
  const tx = new Transaction();
  tx.add(
    createAssociatedTokenAccountIdempotentInstruction(
      kp.publicKey,
      toAta,
      new PublicKey(toOwner),
      mintPk,
      programId,
      ASSOCIATED_TOKEN_PROGRAM_ID,
    ),
  );
  const feeConfig = programId.equals(TOKEN_2022_PROGRAM_ID) ? getTransferFeeConfig(mintInfo) : null;
  if (feeConfig) {
    const epoch = BigInt((await conn.getEpochInfo()).epoch);
    const fee = calculateEpochFee(feeConfig, epoch, amount);
    tx.add(createTransferCheckedWithFeeInstruction(fromAta, mintPk, toAta, kp.publicKey, amount, mintInfo.decimals, fee, [], programId));
  } else {
    tx.add(createTransferCheckedInstruction(fromAta, mintPk, toAta, kp.publicKey, amount, mintInfo.decimals, [], programId));
  }
  const signature = await conn.sendTransaction(tx, [kp], { skipPreflight: false });
  await confirmSignature(network, signature);
  return { signature, url: explorerTx(network, signature) };
}
