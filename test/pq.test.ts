import assert from "node:assert/strict";
import { test } from "node:test";
import {
  authorizePq,
  ensurePqMaterial,
  generatePqKeypair,
  parsePqMaterial,
  sealPqMaterial,
  signPq,
  verifyPq,
  verifyPqB64,
} from "../src/lib/pq";
import { authorizeVaultIntent } from "../src/lib/pq-vault-intent";
import { open, seal } from "../src/lib/vault";
import { accountSecret, addressOf, newPhrase, phraseSeed } from "../src/lib/keys";

test("ML-DSA-65 keygen, sign, and verify round-trip", () => {
  const keys = generatePqKeypair();
  assert.equal(keys.publicKey.length, 1952);
  assert.equal(keys.secretKey.length, 4032);
  const message = new TextEncoder().encode("cloak protection proof");
  const signature = signPq(keys.secretKey, message);
  assert.equal(verifyPq(keys.publicKey, message, signature), true);
  assert.equal(verifyPq(keys.publicKey, "tampered", signature), false);
});

test("sealed PQ material survives vault password seal/open", async () => {
  const phrase = newPhrase(12);
  const secret = accountSecret(phraseSeed(phrase), 0);
  const protection = sealPqMaterial(generatePqKeypair());
  const secrets = {
    phrase,
    imported: [],
    accounts: [{ id: "1", name: "Account 1", kind: "hd" as const, index: 0, address: addressOf(secret) }],
    nextIndex: 1,
    protection,
  };
  const { blob } = await seal(secrets, "correct-horse");
  const opened = await open(blob, "correct-horse");
  assert.ok(opened.secrets.protection);
  const parsed = parsePqMaterial(opened.secrets.protection);
  const auth = authorizePq(opened.secrets.protection, "login challenge");
  assert.equal(verifyPqB64(auth.publicKey, "login challenge", auth.signature), true);
  assert.equal(parsed.publicKey.length, 1952);
});

test("ensurePqMaterial is idempotent for valid material", () => {
  const first = ensurePqMaterial(null);
  assert.equal(first.created, true);
  const second = ensurePqMaterial(first.material);
  assert.equal(second.created, false);
  assert.equal(second.material.publicKey, first.material.publicKey);
});

test("vault intent authorization verifies against the encoded message", () => {
  const material = sealPqMaterial(generatePqKeypair());
  const { message, authorization } = authorizeVaultIntent(material, {
    v: 1,
    program: "cloak-pq-vault",
    gasAddress: "So11111111111111111111111111111111111111112",
    vault: "Vault111111111111111111111111111111111111111",
    action: "transfer",
    payloadHash: "aa".repeat(32),
    nonce: "1",
    deadline: Math.floor(Date.now() / 1000) + 120,
  });
  assert.match(message, /^cloak-pq-vault\/v1\n/);
  assert.equal(verifyPqB64(authorization.publicKey, message, authorization.signature), true);
});
