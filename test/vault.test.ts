import assert from "node:assert/strict";
import { test } from "node:test";
import { WrongPassword, open, seal } from "../src/lib/vault";
import { accountSecret, addressOf, isPhrase, newPhrase, phraseSeed } from "../src/lib/keys";

test("vault seals and opens with the password", async () => {
  const phrase = newPhrase(12);
  assert.equal(isPhrase(phrase), true);
  const secret = accountSecret(phraseSeed(phrase), 0);
  const secrets = {
    phrase,
    imported: [],
    accounts: [{ id: "1", name: "Account 1", kind: "hd" as const, index: 0, address: addressOf(secret) }],
    nextIndex: 1,
  };
  const { blob } = await seal(secrets, "password-ok");
  const opened = await open(blob, "password-ok");
  assert.equal(opened.secrets.phrase, phrase);
  await assert.rejects(() => open(blob, "wrong-password"), WrongPassword);
});

test("new phrases are 12 words", () => {
  assert.equal(newPhrase(12).split(" ").length, 12);
});
