import { ed25519 } from "@noble/curves/ed25519";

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

function writeCompact(value: number): number[] {
  const out: number[] = [];
  let n = value;
  for (;;) {
    if (n < 128) {
      out.push(n);
      return out;
    }
    out.push((n & 0x7f) | 0x80);
    n >>= 7;
  }
}

export type ParsedTransaction = {
  signatures: Uint8Array[];
  message: Uint8Array;
};

export type MessageAccounts = {
  versioned: boolean;
  requiredSignatures: number;
  keys: Uint8Array[];
  instructionOffset: number;
};

export function parseTransaction(bytes: Uint8Array): ParsedTransaction {
  if (bytes.length < 3) throw new Error("Transaction is truncated.");
  const count = readCompact(bytes, 0);
  if (count.value < 1 || count.value > 64) throw new Error("Transaction signature count is invalid.");
  const signatures: Uint8Array[] = [];
  let offset = count.next;
  for (let i = 0; i < count.value; i++) {
    if (offset + 64 > bytes.length) throw new Error("Transaction is truncated.");
    signatures.push(bytes.slice(offset, offset + 64));
    offset += 64;
  }
  const message = bytes.slice(offset);
  if (message.length < 4) throw new Error("Transaction message is missing.");
  return { signatures, message };
}

export function readMessageAccounts(message: Uint8Array): MessageAccounts {
  let offset = 0;
  const versioned = (message[0]! & 0x80) !== 0;
  if (versioned) {
    const version = message[0]! & 0x7f;
    if (version !== 0) throw new Error("This transaction version is not supported.");
    offset = 1;
  }
  if (offset + 3 > message.length) throw new Error("Transaction message is truncated.");
  const requiredSignatures = message[offset]!;
  offset += 3;
  const keyCount = readCompact(message, offset);
  offset = keyCount.next;
  if (keyCount.value < 1 || keyCount.value > 256) throw new Error("Transaction account list is invalid.");
  const keys: Uint8Array[] = [];
  for (let i = 0; i < keyCount.value; i++) {
    if (offset + 32 > message.length) throw new Error("Transaction message is truncated.");
    keys.push(message.slice(offset, offset + 32));
    offset += 32;
  }
  if (offset + 32 > message.length) throw new Error("Transaction message is truncated.");
  offset += 32;
  return { versioned, requiredSignatures, keys, instructionOffset: offset };
}

function sameKey(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

export function serializeTransaction(signatures: Uint8Array[], message: Uint8Array): Uint8Array {
  const prefix = writeCompact(signatures.length);
  const out = new Uint8Array(prefix.length + signatures.length * 64 + message.length);
  out.set(prefix, 0);
  let offset = prefix.length;
  for (const signature of signatures) {
    out.set(signature, offset);
    offset += 64;
  }
  out.set(message, offset);
  return out;
}

/** Sign this wallet's slot and keep every other signature already on the transaction. */
export function signSerializedTransaction(secret: Uint8Array, bytes: Uint8Array): Uint8Array {
  const parsed = parseTransaction(bytes);
  const accounts = readMessageAccounts(parsed.message);
  if (parsed.signatures.length < accounts.requiredSignatures) {
    throw new Error("Transaction is missing signature slots.");
  }
  const publicKey = ed25519.getPublicKey(secret);
  const index = accounts.keys
    .slice(0, accounts.requiredSignatures)
    .findIndex((key) => sameKey(key, publicKey));
  if (index < 0) throw new Error("This wallet is not a required signer for that transaction.");
  const signatures = parsed.signatures.map((signature) => signature.slice());
  signatures[index] = Uint8Array.from(ed25519.sign(parsed.message, secret));
  return serializeTransaction(signatures, parsed.message);
}

export function missingSignatures(bytes: Uint8Array): boolean {
  const parsed = parseTransaction(bytes);
  const accounts = readMessageAccounts(parsed.message);
  return parsed.signatures.slice(0, accounts.requiredSignatures).some((signature) => signature.every((byte) => byte === 0));
}
