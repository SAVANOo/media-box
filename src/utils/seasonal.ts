export type SeasonId =
  | "christmas"
  | "new-year"
  | "carnival"
  | "easter"
  | "junina"
  | "halloween";

const VALID_SEASONS = new Set<string>([
  "christmas",
  "new-year",
  "carnival",
  "easter",
  "junina",
  "halloween",
]);

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addLocalDays(base: Date, days: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
}

function isInDayRange(target: Date, start: Date, end: Date): boolean {
  const t = target.getTime();
  return t >= start.getTime() && t <= end.getTime();
}

/**
 * Calcula a data da Páscoa pelo algoritmo Gregoriano Anônimo (calendário local).
 */
export function getEasterDate(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

/**
 * Retorna a temporada sazonal ativa para a data local (ou override via query string `?season=...`).
 */
export function getActiveSeason(
  now: Date = new Date(),
  search?: string
): SeasonId | null {
  if (search) {
    const query = search.startsWith("?") ? search.slice(1) : search;
    const param = new URLSearchParams(query).get("season");
    if (param === "off") {
      return null;
    }
    if (param && VALID_SEASONS.has(param)) {
      return param as SeasonId;
    }
  }

  const month = now.getMonth();
  const day = now.getDate();

  if (month === 11 && day >= 1 && day <= 29) {
    return "christmas";
  }
  if ((month === 11 && day >= 30) || (month === 0 && day <= 6)) {
    return "new-year";
  }
  if (month === 5 && day >= 12 && day <= 29) {
    return "junina";
  }
  if ((month === 9 && day >= 25) || (month === 10 && day <= 2)) {
    return "halloween";
  }

  const today = startOfLocalDay(now);
  const easter = getEasterDate(now.getFullYear());
  if (
    isInDayRange(
      today,
      addLocalDays(easter, -51),
      addLocalDays(easter, -46)
    )
  ) {
    return "carnival";
  }
  if (
    isInDayRange(today, addLocalDays(easter, -3), addLocalDays(easter, 1))
  ) {
    return "easter";
  }

  return null;
}

/**
 * Retorna true exclusivamente durante a janela de Natal (1 Dez – 29 Dez) ou override `?season=christmas`.
 */
export function isChristmasSeason(
  now: Date = new Date(),
  search?: string
): boolean {
  return getActiveSeason(now, search) === "christmas";
}
