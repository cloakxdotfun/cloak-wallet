import { generateMnemonic, mnemonicToSeedSync, validateMnemonic } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english";
import { ed25519 } from "@noble/curves/ed25519";
import { hkdf } from "@noble/hashes/hkdf";
import { hmac } from "@noble/hashes/hmac";
import { sha256, sha512 } from "@noble/hashes/sha2";
import { base58, fromBase58, utf8 } from "./codec";

export const WORDLIST = wordlist;

export const normalizePhrase = (p: string) => p.trim().toLowerCase().split(/\s+/).filter(Boolean).join(" ");

export const newPhrase = (words: 12 | 24 = 12) => generateMnemonic(wordlist, words === 24 ? 256 : 128);

export function isPhrase(p: string): boolean {
  const n = normalizePhrase(p);
  const count = n.split(" ").length;
  return (count === 12 || count === 24) && validateMnemonic(n, wordlist);
}

export type ImportKind = "phrase" | "key";

/** Decide whether pasted restore material is a BIP-39 phrase or a Solana secret key. */
export function classifyImport(text: string): { kind: ImportKind } | { error: string } {
  const t = text.trim();
  if (!t) return { error: "Paste a recovery phrase or a Solana private key." };
  const words = normalizePhrase(t).split(" ").filter(Boolean);
  if (words.length >= 12) {
    if (words.length !== 12 && words.length !== 24) {
      return { error: "Recovery phrases are 12 or 24 words." };
    }
    if (!validateMnemonic(normalizePhrase(t), wordlist)) {
      return { error: "That recovery phrase isn’t valid. Check the spelling and word order." };
    }
    return { kind: "phrase" };
  }
  try {
    parseSecretKey(t);
    return { kind: "key" };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "That private key isn’t valid." };
  }
}

export const phraseSeed = (p: string) => mnemonicToSeedSync(normalizePhrase(p));

const HARDENED = 0x80000000;

/** SLIP-0010 Ed25519: hardened indices only. */
export function slip10(seed: Uint8Array, path: readonly number[]): Uint8Array {
  let I = hmac(sha512, utf8("ed25519 seed"), seed);
  let key = I.slice(0, 32);
  let chain = I.slice(32);
  for (const index of path) {
    const data = new Uint8Array(37);
    data.set(key, 1);
    new DataView(data.buffer).setUint32(33, (index | HARDENED) >>> 0);
    I = hmac(sha512, chain, data);
    key = I.slice(0, 32);
    chain = I.slice(32);
  }
  return key;
}

/** Solana account secret at m/44'/501'/index'/0'. */
export const accountSecret = (seed: Uint8Array, index: number) => slip10(seed, [44, 501, index, 0]);

export const addressOf = (secret: Uint8Array) => base58(ed25519.getPublicKey(secret));

export function parseSecretKey(text: string): Uint8Array {
  const t = text.trim();
  let bytes: Uint8Array;
  try {
    if (t.startsWith("[")) {
      const list = JSON.parse(t) as unknown;
      if (!Array.isArray(list) || !list.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) throw new Error("not bytes");
      bytes = Uint8Array.from(list as number[]);
    } else bytes = fromBase58(t);
  } catch {
    throw new Error("That private key isn't valid.");
  }
  if (bytes.length === 64) {
    const secret = bytes.slice(0, 32);
    const pub = ed25519.getPublicKey(secret);
    if (!pub.every((b, i) => b === bytes[32 + i])) throw new Error("That private key doesn't match its own address.");
    return secret;
  }
  if (bytes.length === 32 && t.startsWith("[") && bytes.some((b) => b !== 0)) return bytes;
  if (bytes.length === 32) {
    throw new Error("That looks like an address, not a private key. Export the private key and paste it here.");
  }
  throw new Error("That private key isn't valid.");
}

export const siteSecret = (account: Uint8Array, origin: string) =>
  hkdf(sha256, account, utf8("cloak-wallet/site/v1"), utf8(origin), 32);

/** Derives a privacy account seed from the Solana secret (stable, restorable from the phrase). */
export const privacySeedOf = (secret: Uint8Array) =>
  hkdf(sha256, secret, utf8("cloak-wallet/privacy/v1"), utf8("account"), 32);

export function signBytes(secret: Uint8Array, message: Uint8Array): Uint8Array {
  return ed25519.sign(message, secret);
}

export function secretKey64(secret: Uint8Array): Uint8Array {
  const out = new Uint8Array(64);
  out.set(secret, 0);
  out.set(ed25519.getPublicKey(secret), 32);
  return out;
}
