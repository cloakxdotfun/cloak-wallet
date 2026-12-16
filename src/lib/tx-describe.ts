import { base58 } from "./codec";
import { parseTransaction, readMessageAccounts } from "./tx-sign";

const SYSTEM_PROGRAM = "11111111111111111111111111111111";
const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

function readCompact(bytes: Uint8Array, offset: number): { value: number; next: number } {
  let value = 0;
  let shift = 0;
  let next = offset;
  for (let i = 0; i < 3; i++) {
    if (next >= bytes.length) throw new Error("Transaction is truncated.");
    const byte = bytes[next++]!;
    value |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) return { value, next };
    shift += 7;
  }
  throw new Error("Transaction length is invalid.");
}

function short(address: string) {
  return address.length > 12 ? `${address.slice(0, 4)}…${address.slice(-4)}` : address;
}

function u64(data: Uint8Array, offset: number): bigint {
  if (offset + 8 > data.length) return 0n;
  return new DataView(data.buffer, data.byteOffset + offset, 8).getBigUint64(0, true);
}

function describeInstruction(program: string, accounts: string[], data: Uint8Array): string {
  if (program === SYSTEM_PROGRAM && data.length >= 12 && new DataView(data.buffer, data.byteOffset, 4).getUint32(0, true) === 2) {
    const lamports = u64(data, 4);
    const sol = Number(lamports) / 1e9;
    return `Transfer ${sol} SOL to ${short(accounts[1] ?? "unknown")}`;
  }
  if ((program === TOKEN_PROGRAM || program === TOKEN_2022) && data[0] === 3 && data.length >= 9) {
    return `Transfer ${u64(data, 1).toString()} token units to ${short(accounts[1] ?? "unknown")}`;
  }
  if ((program === TOKEN_PROGRAM || program === TOKEN_2022) && data[0] === 12 && data.length >= 10) {
    const decimals = data[9] ?? 0;
    const raw = u64(data, 1);
    const amount = Number(raw) / 10 ** decimals;
    return `Transfer ${amount} tokens to ${short(accounts[2] ?? "unknown")}`;
  }
  if (program === "ComputeBudget111111111111111111111111111111") return "Set compute budget";
  return `Call ${short(program)}`;
}

/** Human-readable summary shown before a site transaction is signed. */
export function describeTransaction(bytes: Uint8Array): string {
  try {
    const parsed = parseTransaction(bytes);
    const accounts = readMessageAccounts(parsed.message);
    const keys = accounts.keys.map((key) => base58(key));
    const lines = [
      accounts.versioned ? "Versioned transaction" : "Legacy transaction",
      `Fee payer ${short(keys[0] ?? "unknown")}`,
      `${accounts.requiredSignatures} required signer${accounts.requiredSignatures === 1 ? "" : "s"}`,
    ];
    let offset = accounts.instructionOffset;
    const count = readCompact(parsed.message, offset);
    offset = count.next;
    const shown = Math.min(count.value, 8);
    for (let i = 0; i < shown; i++) {
      if (offset >= parsed.message.length) break;
      const programIndex = parsed.message[offset++]!;
      const accountCount = readCompact(parsed.message, offset);
      offset = accountCount.next;
      const indexes = [...parsed.message.slice(offset, offset + accountCount.value)];
      offset += accountCount.value;
      const dataLen = readCompact(parsed.message, offset);
      offset = dataLen.next;
      const data = parsed.message.slice(offset, offset + dataLen.value);
      offset += dataLen.value;
      const program = keys[programIndex] ?? "unknown";
      const ixAccounts = indexes.map((index) => keys[index] ?? "lookup");
      lines.push(describeInstruction(program, ixAccounts, data));
    }
    if (count.value > shown) lines.push(`${count.value - shown} more instructions`);
    return lines.join("\n");
  } catch (error) {
    return error instanceof Error ? `Could not read this transaction. ${error.message}` : "Could not read this transaction.";
  }
}
