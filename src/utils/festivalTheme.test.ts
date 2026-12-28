import { describe, it, expect } from "vitest";
import { resolveFestivalTheme, previewFestivalTheme, FESTIVAL_THEMES, vietnamNewYear, newYearCountdown } from "./festivalTheme";

describe("festival selector", () => {
  const legacy = { key: "christmas_theme", enabled: true };
  it("preserves active Christmas when the new row is missing or unset", () => {
    expect(resolveFestivalTheme([legacy])).toBe("christmas");
    expect(resolveFestivalTheme([legacy, { key: "festival_theme", value: null }])).toBe("christmas");
    expect(resolveFestivalTheme([])).toBe("none");
  });
  it.each(FESTIVAL_THEMES)("uses explicit %s instead of the previous flag", (theme) => {
    expect(resolveFestivalTheme([legacy, { key: "festival_theme", value: theme }])).toBe(theme);
  });
  it("fails safely with an invalid selection", () => {
    expect(resolveFestivalTheme([legacy, { key: "festival_theme", value: "unknown" }])).toBe("none");
  });
  it("keeps DEV previews isolated and compatible", () => {
    expect(previewFestivalTheme("?previewFestival=new_year", true)).toBe("new_year");
    expect(previewFestivalTheme("?previewFestival=lunar_new_year", true)).toBe("lunar_new_year");
    expect(previewFestivalTheme("?previewFestival=none", true)).toBe("none");
    expect(previewFestivalTheme("?previewChristmas=1", true)).toBe("christmas");
    expect(previewFestivalTheme("?previewFestival=new_year", false)).toBeNull();
  });
});

describe("Vietnam New Year countdown", () => {
  const midnight = Date.parse("2026-12-31T17:00:00Z");
  it("counts down local days, hours, minutes and seconds", () => {
    expect(newYearCountdown(2027, midnight - 90061000)).toEqual([1, 1, 1, 1]);
    expect(newYearCountdown(2027, midnight - 1)).toEqual([0, 0, 0, 1]);
  });
  it("hides at midnight and stays hidden afterward", () => {
    expect(newYearCountdown(2027, midnight)).toBeNull();
    expect(newYearCountdown(2027, midnight + 1000)).toBeNull();
    expect(vietnamNewYear(new Date(midnight - 1))).toBe(2027);
    expect(vietnamNewYear(new Date(midnight))).toBe(2027);
  });
  it("can be reused the following year", () => {
    expect(vietnamNewYear(new Date("2027-12-01T10:00:00Z"))).toBe(2028);
    expect(newYearCountdown(2028, Date.parse("2027-12-31T16:59:59Z"))).toEqual([0, 0, 0, 1]);
  });
});
