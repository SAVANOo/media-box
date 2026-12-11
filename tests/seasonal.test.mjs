import assert from "node:assert/strict";
import test from "node:test";
import { isChristmasSeason } from "../src/utils/seasonal.ts";

test("isChristmasSeason ativa exclusivamente de 1º de dezembro a 6 de janeiro", () => {
  assert.equal(isChristmasSeason(new Date(2026, 10, 30, 23, 59)), false);
  assert.equal(isChristmasSeason(new Date(2026, 11, 1, 0, 0)), true);
  assert.equal(isChristmasSeason(new Date(2026, 11, 25, 12, 0)), true);
  assert.equal(isChristmasSeason(new Date(2027, 0, 1, 0, 0)), true);
  assert.equal(isChristmasSeason(new Date(2027, 0, 6, 23, 59)), true);
  assert.equal(isChristmasSeason(new Date(2027, 0, 7, 0, 0)), false);
});
