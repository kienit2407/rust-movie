export const FESTIVAL_THEMES = ["none", "christmas", "new_year", "lunar_new_year"] as const;
export type FestivalTheme = typeof FESTIVAL_THEMES[number];

export function isFestivalTheme(value: unknown): value is FestivalTheme {
  return typeof value === "string" && FESTIVAL_THEMES.includes(value as FestivalTheme);
}

export type FestivalFlag = { key: string; enabled?: boolean; value?: string | null };

// An unset selector retains the old Christmas switch. An explicit "none"
// always turns decorations off, even if the old flag is still enabled.
export function resolveFestivalTheme(flags: readonly FestivalFlag[]): FestivalTheme {
  const selected = flags.find((flag) => flag.key === "festival_theme")?.value;
  if (selected != null) return isFestivalTheme(selected) ? selected : "none";
  return flags.some((flag) => flag.key === "christmas_theme" && flag.enabled === true) ? "christmas" : "none";
}

export function previewFestivalTheme(search: string, allowed: boolean): FestivalTheme | null {
  if (!allowed) return null;
  const params = new URLSearchParams(search);
  const festival = params.get("previewFestival");
  if (isFestivalTheme(festival)) return festival;
  return params.get("previewChristmas") === "1" ? "christmas" : null;
}


export function vietnamNewYear(now = new Date()): number {
  const parts = new Intl.DateTimeFormat("en", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "numeric" }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  return year + (month === 12 ? 1 : 0);
}

// Midnight January 1 in Vietnam is 17:00 UTC on December 31.
export function newYearCountdown(year: number, now = Date.now()): number[] | null {
  const remaining = Math.ceil((Date.UTC(year - 1, 11, 31, 17) - now) / 1000);
  if (remaining <= 0) return null;
  return [Math.floor(remaining / 86400), Math.floor(remaining / 3600) % 24, Math.floor(remaining / 60) % 60, remaining % 60];
}
