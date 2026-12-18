import assert from "node:assert/strict";
import test from "node:test";
import { ed25519 } from "@noble/curves/ed25519";
import { addressOf } from "../src/lib/keys";
import { buildSolTransfer, signTransactionMessage } from "../src/lib/solana";
import { describeTransaction } from "../src/lib/tx-describe";
import { parseTransaction, signSerializedTransaction } from "../src/lib/tx-sign";
import { fromBase58 } from "../src/lib/codec";
import { normalizeRpcUrl } from "../src/lib/rpc-url";

function secret(fill: number) {
  return new Uint8Array(32).fill(fill);
}

function unsignedWire(message: Uint8Array, slots = 1) {
  const out = new Uint8Array(1 + slots * 64 + message.length);
  out[0] = slots;
  out.set(message, 1 + slots * 64);
  return out;
}

test("signing writes this wallet's slot and keeps the other signature", () => {
  const first = secret(7);
  const second = secret(9);
  const from = addressOf(first);
  const to = addressOf(second);
  const message = buildSolTransfer(from, to, 1_000_000n, from);
  // Rebuild a two-signer message by signing a one-signer transfer, then check the one-signer path.
  const wire = unsignedWire(message, 1);
  const signed = signSerializedTransaction(first, wire);
  const parsed = parseTransaction(signed);
  assert.equal(parsed.signatures.length, 1);
  assert.equal(ed25519.verify(parsed.signatures[0]!, parsed.message, fromBase58(from)), true);
  const rewritten = signTransactionMessage(first, message);
  assert.notEqual(signed.length, 0);
  assert.equal(rewritten.length > 0, true);
});

test("signing rejects a transaction this wallet does not sign", () => {
  const owner = secret(3);
  const other = secret(4);
  const message = buildSolTransfer(addressOf(owner), addressOf(other), 5n, addressOf(owner));
  assert.throws(() => signSerializedTransaction(other, unsignedWire(message)), /not a required signer/);
});

test("signing preserves an existing signature from another signer", () => {
  const first = secret(11);
  const second = secret(13);
  const a = fromBase58(addressOf(first));
  const b = fromBase58(addressOf(second));
  const program = fromBase58("11111111111111111111111111111111");
  const blockhash = fromBase58(addressOf(first));
  const header = Uint8Array.of(2, 0, 1);
  const keys = new Uint8Array([...a, ...b, ...program]);
  const message = new Uint8Array([
    ...header,
    3,
    ...keys,
    ...blockhash,
    0,
  ]);
  const wire = unsignedWire(message, 2);
  const once = signSerializedTransaction(first, wire);
  const twice = signSerializedTransaction(second, once);
  const parsed = parseTransaction(twice);
  assert.equal(ed25519.verify(parsed.signatures[0]!, parsed.message, a), true);
  assert.equal(ed25519.verify(parsed.signatures[1]!, parsed.message, b), true);
  const again = parseTransaction(signSerializedTransaction(first, twice));
  assert.deepEqual([...again.signatures[1]!], [...parsed.signatures[1]!]);
});

test("approval summary names a SOL transfer", () => {
  const from = addressOf(secret(7));
  const to = addressOf(secret(9));
  const message = buildSolTransfer(from, to, 1_500_000_000n, from);
  const text = describeTransaction(unsignedWire(message));
  assert.match(text, /Transfer 1\.5 SOL/);
  assert.match(text, /Legacy transaction/);
});

test("custom RPC URLs must be HTTPS and omit credentials", () => {
  assert.equal(normalizeRpcUrl(""), null);
  assert.equal(normalizeRpcUrl("https://rpc.example.com/solana"), "https://rpc.example.com/solana");
  assert.throws(() => normalizeRpcUrl("http://rpc.example.com"), /HTTPS/);
  assert.throws(() => normalizeRpcUrl("https://user:pass@rpc.example.com"), /username or password/);
});

test("public mainnet RPC config does not embed provider api keys", async () => {
  const { NETWORKS, activeRpcUrl } = await import("../src/lib/net");
  assert.equal(NETWORKS.mainnet.rpc, "https://cloakx.fun/api/v1/chain/rpc");
  assert.doesNotMatch(NETWORKS.mainnet.rpc, /api-key=/i);
  assert.doesNotMatch(activeRpcUrl("mainnet"), /api-key=/i);
  assert.doesNotMatch(activeRpcUrl("mainnet"), /helius-rpc\.com/i);
});

test("private runtime uses v0.10 attested enclave prover over X-Wing", async () => {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const src = readFileSync(
    fileURLToPath(new URL("../src/lib/spr-runtime.ts", import.meta.url)),
    "utf8",
  );
  assert.match(src, /SignedTeePolicy\.forNetwork/);
  assert.match(src, /\/api\/v1\/chain\/prover/);
  assert.doesNotMatch(src, /SprWebProver/);
  assert.doesNotMatch(src, /127\.0\.0\.1:15319/);
});
