/**
 * Retorna true exclusivamente entre 1º de dezembro e 6 de janeiro (inclusive) no calendário local.
 */
export function isChristmasSeason(now: Date = new Date()): boolean {
  const month = now.getMonth();
  const day = now.getDate();
  return (month === 11 && day >= 1) || (month === 0 && day <= 6);
}
