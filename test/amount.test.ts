import assert from "node:assert/strict";
import { test } from "node:test";
import { amountError, maxSpendable, sanitizeAmount } from "../src/lib/amount";

test("sanitizeAmount keeps one decimal and caps precision", () => {
  assert.equal(sanitizeAmount("01.2300000004"), "1.230000000");
  assert.equal(sanitizeAmount("1.2.3"), "1.23");
  assert.equal(sanitizeAmount("abc2.5sol"), "2.5");
  assert.equal(sanitizeAmount("."), "0.");
});

test("amountError rejects empty, zero, and over-balance amounts", () => {
  assert.equal(amountError("", "1"), "Enter an amount.");
  assert.equal(amountError("0", "1"), "Enter an amount greater than zero.");
  assert.equal(amountError("2", "1", { label: "SOL" }), "Not enough SOL.");
  assert.equal(amountError("1", "1", { reserve: 0.0001, label: "SOL" }), "Leave a little SOL for the network fee.");
  assert.equal(amountError("0.5", "1"), null);
});

test("maxSpendable reserves the network fee", () => {
  assert.equal(maxSpendable("1.0001", 0.0001), "1");
  assert.equal(maxSpendable("0", 0.0001), "0");
});
