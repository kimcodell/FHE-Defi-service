import { test } from "node:test";
import assert from "node:assert/strict";

import { getLendingStep } from "../src/lib/lendingStep.ts";

const base = { hasPermit: true, isLoading: false, readFailed: false, decryptFailed: false,
  collateral: 0n, debt: 0n, methBalance: 1n, lastBorrowed: 0n };

const cases = [
  ["read failure", { readFailed: true, hasPermit: false }, "retry"],
  ["decryption failure", { decryptFailed: true }, "retry"],
  ["no permit", { hasPermit: false, methBalance: 0n }, "unlock"],
  ["initial data loading", { isLoading: true, methBalance: 0n }, "loading"],
  ["unknown debt", { debt: undefined, methBalance: 0n }, "loading"],
  ["unknown funding balance", { methBalance: undefined }, "loading"],
  ["empty wallet", { methBalance: 0n }, "fund"],
  ["ready to deposit", {}, "deposit"],
  ["deposited with empty wallet", { collateral: 1n, methBalance: 0n }, "borrow"],
  ["active debt", { collateral: 1n, debt: 1n, lastBorrowed: 1n }, "repay"],
  ["paid debt with remaining collateral", { collateral: 1n, lastBorrowed: 1n }, "withdraw"],
  ["no collateral left", { collateral: 0n, methBalance: 0n, lastBorrowed: 1n }, "fund"],
];
for (const [name, override, kind] of cases) {
  test(name, () => assert.equal(getLendingStep({ ...base, ...override }).kind, kind));
}
