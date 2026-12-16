import assert from "node:assert/strict";
import { test } from "node:test";
import { qrModules, qrSvg } from "../src/lib/qr";

function finder(modules: boolean[][], row: number, col: number) {
  return modules[row]![col] === true && modules[row]![col + 6] === true && modules[row + 3]![col + 3] === true && modules[row + 1]![col + 1] === false;
}

test("QR codes for wallet addresses include finder patterns and scale with payload length", () => {
  const short = qrModules("abc");
  assert.equal(short.length, 21);
  assert.equal(finder(short, 0, 0), true);
  assert.equal(finder(short, 0, short.length - 7), true);
  assert.equal(finder(short, short.length - 7, 0), true);

  const address = qrModules("7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJ9fQaXY");
  assert.equal(address.length, 33);
  assert.equal(finder(address, 0, 0), true);

  const svg = qrSvg("abc");
  assert.match(svg, /^<svg /);
  assert.match(svg, /Address QR code/);
});

test("QR generation is stable for the same address", () => {
  const a = qrModules("7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJ9fQaXY");
  const b = qrModules("7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJ9fQaXY");
  assert.deepEqual(a, b);
});
