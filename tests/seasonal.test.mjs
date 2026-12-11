import assert from "node:assert/strict";
import test from "node:test";
import {
  getActiveSeason,
  getEasterDate,
  isChristmasSeason,
} from "../src/utils/seasonal.ts";

test("getEasterDate calcula Páscoa móvel corretamente para 2026 e 2027", () => {
  const e2026 = getEasterDate(2026);
  assert.equal(e2026.getFullYear(), 2026);
  assert.equal(e2026.getMonth(), 3); // Abril
  assert.equal(e2026.getDate(), 5);

  const e2027 = getEasterDate(2027);
  assert.equal(e2027.getFullYear(), 2027);
  assert.equal(e2027.getMonth(), 2); // Março
  assert.equal(e2027.getDate(), 28);
});

test("getActiveSeason respeita limites exatos de Natal (1 Dez – 29 Dez) e Ano Novo (30 Dez – 6 Jan)", () => {
  assert.equal(getActiveSeason(new Date(2026, 10, 30, 23, 59)), null);
  assert.equal(getActiveSeason(new Date(2026, 11, 1, 0, 0)), "christmas");
  assert.equal(getActiveSeason(new Date(2026, 11, 25, 12, 0)), "christmas");
  assert.equal(getActiveSeason(new Date(2026, 11, 29, 23, 59)), "christmas");

  assert.equal(getActiveSeason(new Date(2026, 11, 30, 0, 0)), "new-year");
  assert.equal(getActiveSeason(new Date(2027, 0, 1, 12, 0)), "new-year");
  assert.equal(getActiveSeason(new Date(2027, 0, 6, 23, 59)), "new-year");
  assert.equal(getActiveSeason(new Date(2027, 0, 7, 0, 0)), null);

  assert.equal(isChristmasSeason(new Date(2026, 11, 11)), true);
  assert.equal(isChristmasSeason(new Date(2026, 11, 30)), false);
});

test("getActiveSeason respeita limites exatos de Carnaval e Páscoa móveis (2026 e 2027)", () => {
  // Carnaval 2026: 13 Fev (-51d) a 18 Fev (-46d)
  assert.equal(getActiveSeason(new Date(2026, 1, 12)), null);
  assert.equal(getActiveSeason(new Date(2026, 1, 13)), "carnival");
  assert.equal(getActiveSeason(new Date(2026, 1, 16)), "carnival");
  assert.equal(getActiveSeason(new Date(2026, 1, 18)), "carnival");
  assert.equal(getActiveSeason(new Date(2026, 1, 19)), null);

  // Páscoa 2026: 2 Abr (-3d) a 6 Abr (+1d)
  assert.equal(getActiveSeason(new Date(2026, 3, 1)), null);
  assert.equal(getActiveSeason(new Date(2026, 3, 2)), "easter");
  assert.equal(getActiveSeason(new Date(2026, 3, 5)), "easter");
  assert.equal(getActiveSeason(new Date(2026, 3, 6)), "easter");
  assert.equal(getActiveSeason(new Date(2026, 3, 7)), null);

  // Carnaval 2027: 5 Fev (-51d) a 10 Fev (-46d)
  assert.equal(getActiveSeason(new Date(2027, 1, 4)), null);
  assert.equal(getActiveSeason(new Date(2027, 1, 5)), "carnival");
  assert.equal(getActiveSeason(new Date(2027, 1, 10)), "carnival");
  assert.equal(getActiveSeason(new Date(2027, 1, 11)), null);

  // Páscoa 2027: 25 Mar (-3d) a 29 Mar (+1d)
  assert.equal(getActiveSeason(new Date(2027, 2, 24)), null);
  assert.equal(getActiveSeason(new Date(2027, 2, 25)), "easter");
  assert.equal(getActiveSeason(new Date(2027, 2, 28)), "easter");
  assert.equal(getActiveSeason(new Date(2027, 2, 29)), "easter");
  assert.equal(getActiveSeason(new Date(2027, 2, 30)), null);
});

test("getActiveSeason respeita limites exatos de São João (12 Jun – 29 Jun) e Halloween (25 Out – 2 Nov)", () => {
  assert.equal(getActiveSeason(new Date(2026, 5, 11)), null);
  assert.equal(getActiveSeason(new Date(2026, 5, 12)), "junina");
  assert.equal(getActiveSeason(new Date(2026, 5, 24)), "junina");
  assert.equal(getActiveSeason(new Date(2026, 5, 29)), "junina");
  assert.equal(getActiveSeason(new Date(2026, 5, 30)), null);

  assert.equal(getActiveSeason(new Date(2026, 9, 24)), null);
  assert.equal(getActiveSeason(new Date(2026, 9, 25)), "halloween");
  assert.equal(getActiveSeason(new Date(2026, 9, 31)), "halloween");
  assert.equal(getActiveSeason(new Date(2026, 10, 2)), "halloween");
  assert.equal(getActiveSeason(new Date(2026, 10, 3)), null);
});

test("getActiveSeason suporta overrides via query string ?season=...", () => {
  const neutralDate = new Date(2026, 7, 15);
  assert.equal(getActiveSeason(neutralDate), null);
  assert.equal(getActiveSeason(neutralDate, "?season=christmas"), "christmas");
  assert.equal(getActiveSeason(neutralDate, "?season=new-year"), "new-year");
  assert.equal(getActiveSeason(neutralDate, "?season=carnival"), "carnival");
  assert.equal(getActiveSeason(neutralDate, "?season=easter"), "easter");
  assert.equal(getActiveSeason(neutralDate, "?season=junina"), "junina");
  assert.equal(getActiveSeason(neutralDate, "?season=halloween"), "halloween");
  assert.equal(getActiveSeason(new Date(2026, 11, 25), "?season=off"), null);
});
