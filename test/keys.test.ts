import assert from "node:assert/strict";
import { test } from "node:test";
import { ed25519 } from "@noble/curves/ed25519";
import { accountSecret, addressOf, classifyImport, parseSecretKey, phraseSeed, siteSecret } from "../src/lib/keys";
import { base58 } from "../src/lib/codec";

const PHRASE = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

test("derives a stable Solana address from a known phrase", () => {
  const secret = accountSecret(phraseSeed(PHRASE), 0);
  const address = addressOf(secret);
  assert.equal(address.length > 30, true);
  assert.equal(addressOf(accountSecret(phraseSeed(PHRASE), 0)), address);
});

test("parseSecretKey accepts 64-byte JSON arrays", () => {
  const secret = accountSecret(phraseSeed(PHRASE), 0);
  const full = new Uint8Array(64);
  full.set(secret, 0);
  full.set(ed25519.getPublicKey(secret), 32);
  const parsed = parseSecretKey(JSON.stringify([...full]));
  assert.equal(base58(parsed), base58(secret));
});

test("site secrets differ by origin", () => {
  const secret = accountSecret(phraseSeed(PHRASE), 0);
  const a = siteSecret(secret, "https://a.example");
  const b = siteSecret(secret, "https://b.example");
  assert.notEqual(base58(a), base58(b));
});

test("classifyImport accepts a valid phrase and rejects a bad one", () => {
  assert.deepEqual(classifyImport(PHRASE), { kind: "phrase" });
  const bad = classifyImport("abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon");
  assert.equal("error" in bad, true);
});

test("classifyImport accepts a JSON secret key", () => {
  const secret = accountSecret(phraseSeed(PHRASE), 0);
  const full = new Uint8Array(64);
  full.set(secret, 0);
  full.set(ed25519.getPublicKey(secret), 32);
  assert.deepEqual(classifyImport(JSON.stringify([...full])), { kind: "key" });
});
