import assert from "node:assert/strict";
import { test } from "node:test";
import { planCloakSend } from "../src/lib/privacy";
import type { CloakSession } from "../src/lib/session";

function fakeSession(resolveResult: unknown): CloakSession {
  return {
    address: "Addr",
    origin: "https://cloakx.fun",
    signedIn: () => true,
    login: async () => undefined,
    clear: () => undefined,
    me: async () => ({}),
    request: async () => ({}),
    suggest: async () => [],
    resolve: async () => resolveResult,
    createPayment: async () => ({ id: "pay1" }),
    createSlip: async () => ({ id: "slip1" }),
  };
}

test("planCloakSend uses slip when the handle has no private account", async () => {
  const intent = await planCloakSend(
    fakeSession({ kind: "handle", handle: "alice", hasPrivateAccount: false }),
    "@alice",
  );
  assert.equal(intent.mode, "slip");
});

test("planCloakSend uses direct when the recipient has a private account", async () => {
  const intent = await planCloakSend(
    fakeSession({ kind: "seat", seatNumber: "12", hasPrivateAccount: true }),
    "12",
  );
  assert.equal(intent.mode, "direct");
});
