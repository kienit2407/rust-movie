import { describe, it, expect } from "vitest";

import {
  formatDurationMs,
  computeProgressPercent,
  formatBytes,
  detectAudioBadge,
  extractYoutubeId,
  buildFallbackEmbedUrl,
  truncateText,
} from "./format";

import vi from "../i18n/locales/vi.json";
import en from "../i18n/locales/en.json";
import zh from "../i18n/locales/zh.json";
import ja from "../i18n/locales/ja.json";
import ko from "../i18n/locales/ko.json";
import th from "../i18n/locales/th.json";
import id from "../i18n/locales/id.json";
import fr from "../i18n/locales/fr.json";
import de from "../i18n/locales/de.json";
import es from "../i18n/locales/es.json";
import ru from "../i18n/locales/ru.json";
import hi from "../i18n/locales/hi.json";

// ---------------------------------------------------------------------------
// formatDurationMs
// ---------------------------------------------------------------------------

describe("formatDurationMs", () => {
  it("returns 0:00 for zero, negative and non-finite input", () => {
    expect(formatDurationMs(0)).toBe("0:00");
    expect(formatDurationMs(-5000)).toBe("0:00");
    expect(formatDurationMs(NaN)).toBe("0:00");
    expect(formatDurationMs(Infinity)).toBe("0:00");
  });

  it("formats sub-hour durations as m:ss with zero padding", () => {
    expect(formatDurationMs(65_000)).toBe("1:05");
    expect(formatDurationMs(42_150)).toBe("0:42");
    expect(formatDurationMs(9 * 60_000 + 5_000)).toBe("9:05");
    expect(formatDurationMs(59_999)).toBe("0:59");
  });

  it("formats durations over an hour as h:mm:ss", () => {
    expect(formatDurationMs(3_725_000)).toBe("1:02:05");
    expect(formatDurationMs(2 * 3_600_000 + 15 * 60_000 + 9_000)).toBe("2:15:09");
  });
});

// ---------------------------------------------------------------------------
// computeProgressPercent
// ---------------------------------------------------------------------------

describe("computeProgressPercent", () => {
  it("computes a simple percentage", () => {
    expect(computeProgressPercent(30_000, 120_000)).toBe(25);
    expect(computeProgressPercent(60_000, 120_000)).toBe(50);
  });

  it("clamps to [0, 100]", () => {
    expect(computeProgressPercent(150_000, 120_000)).toBe(100);
    expect(computeProgressPercent(120_000, 120_000)).toBe(100);
  });

  it("returns 0 for invalid durations or positions", () => {
    expect(computeProgressPercent(50_000, 0)).toBe(0);
    expect(computeProgressPercent(50_000, -1)).toBe(0);
    expect(computeProgressPercent(50_000, NaN)).toBe(0);
    expect(computeProgressPercent(-10, 120_000)).toBe(0);
    expect(computeProgressPercent(0, 120_000)).toBe(0);
    expect(computeProgressPercent(NaN, 120_000)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// formatBytes
// ---------------------------------------------------------------------------

describe("formatBytes", () => {
  it("formats bytes below a kilobyte", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(812)).toBe("812 B");
  });

  it("formats KB, MB, GB and TB with one decimal below 100", () => {
    expect(formatBytes(1024)).toBe("1.0 KB");
    expect(formatBytes(12.4 * 1024)).toBe("12.4 KB");
    expect(formatBytes(3.1 * 1024 * 1024)).toBe("3.1 MB");
    expect(formatBytes(1024 ** 3)).toBe("1.0 GB");
    expect(formatBytes(1024 ** 4)).toBe("1.0 TB");
  });

  it("rounds values of 100 and above to integers", () => {
    expect(formatBytes(150 * 1024)).toBe("150 KB");
    expect(formatBytes(999.6 * 1024)).toBe("1000 KB");
  });

  it("returns 0 B for invalid input", () => {
    expect(formatBytes(-1)).toBe("0 B");
    expect(formatBytes(NaN)).toBe("0 B");
    expect(formatBytes(Infinity)).toBe("0 B");
  });
});

// ---------------------------------------------------------------------------
// detectAudioBadge
// ---------------------------------------------------------------------------

describe("detectAudioBadge", () => {
  it("marks a dubbed server as TM", () => {
    expect(detectAudioBadge("vi", "Server Thuyết Minh")).toMatchObject({
      code: "TM",
      tone: "tm",
    });
    expect(detectAudioBadge("en", "THUYẾT MINH HD")).toMatchObject({ code: "TM" });
  });

  it("marks Vietnamese content as PD (subbed)", () => {
    expect(detectAudioBadge("vi", "Vietsub")).toMatchObject({
      code: "PD",
      label: "Phụ đề",
      tone: "pd",
    });
    expect(detectAudioBadge("vietnamese")).toMatchObject({ code: "PD" });
  });

  it("falls back to LT for foreign languages", () => {
    expect(detectAudioBadge("en", "Lồng tiếng")).toMatchObject({
      code: "LT",
      tone: "lt",
    });
    expect(detectAudioBadge("ja")).toMatchObject({ code: "LT" });
  });

  it("tolerates missing or empty inputs", () => {
    expect(detectAudioBadge("", undefined)).toMatchObject({ code: "LT" });
  });

  it("reads the marker from the lang string when no server is given", () => {
    expect(detectAudioBadge("Vietsub + Lồng Tiếng")).toMatchObject({
      code: "LT",
      tone: "lt",
    });
  });

  it("lets the active server win over a combined lang string", () => {
    expect(detectAudioBadge("Vietsub + Thuyết Minh", "Vietsub")).toMatchObject({
      code: "PD",
      tone: "pd",
    });
    expect(detectAudioBadge("Vietsub + Thuyết Minh", "Thuyết Minh")).toMatchObject({
      code: "TM",
      tone: "tm",
    });
  });
});

// ---------------------------------------------------------------------------
// extractYoutubeId
// ---------------------------------------------------------------------------

describe("extractYoutubeId", () => {
  const id = "dQw4w9WgXcQ";

  it("extracts from watch URLs", () => {
    expect(extractYoutubeId(`https://www.youtube.com/watch?v=${id}`)).toBe(id);
    expect(extractYoutubeId(`https://youtube.com/watch?t=30&v=${id}`)).toBe(id);
  });

  it("extracts from youtu.be, shorts and embed URLs", () => {
    expect(extractYoutubeId(`https://youtu.be/${id}`)).toBe(id);
    expect(extractYoutubeId(`https://www.youtube.com/shorts/${id}`)).toBe(id);
    expect(extractYoutubeId(`https://www.youtube.com/embed/${id}`)).toBe(id);
  });

  it("passes through a raw 11-char id and trims whitespace", () => {
    expect(extractYoutubeId(id)).toBe(id);
    expect(extractYoutubeId(`  ${id}  `)).toBe(id);
  });

  it("returns null for empty or unrecognised input", () => {
    expect(extractYoutubeId("")).toBeNull();
    expect(extractYoutubeId("https://vimeo.com/12345")).toBeNull();
    expect(extractYoutubeId("short")).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// buildFallbackEmbedUrl
// ---------------------------------------------------------------------------

describe("buildFallbackEmbedUrl", () => {
  it("wraps the source URL in the fallback player", () => {
    expect(buildFallbackEmbedUrl("https://example.com/a.mp4")).toBe(
      "https://player.phimapi.com/player/?url=https%3A%2F%2Fexample.com%2Fa.mp4",
    );
  });

  it("encodes special characters", () => {
    const url = buildFallbackEmbedUrl("https://x.com/a b&c=d");
    expect(url.startsWith("https://player.phimapi.com/player/?url=")).toBe(true);
    expect(url).toContain("a%20b%26c%3Dd");
  });
});

// ---------------------------------------------------------------------------
// truncateText
// ---------------------------------------------------------------------------

describe("truncateText", () => {
  it("leaves short text untouched", () => {
    expect(truncateText("hello", 10)).toBe("hello");
    expect(truncateText("hello", 5)).toBe("hello");
  });

  it("truncates and appends an ellipsis", () => {
    expect(truncateText("hello world", 5)).toBe("hello…");
    expect(truncateText("abc  def", 4)).toBe("abc…");
  });

  it("returns empty string for max <= 0 or non-string input", () => {
    expect(truncateText("hello", 0)).toBe("");
    expect(truncateText("hello", -3)).toBe("");
    expect(truncateText(undefined as unknown as string, 5)).toBe("");
  });
});

// ---------------------------------------------------------------------------
// Locale completeness
// ---------------------------------------------------------------------------

const LOCALES: Array<[name: string, dict: Record<string, unknown>]> = [
  ["vi", vi],
  ["en", en],
  ["zh", zh],
  ["ja", ja],
  ["ko", ko],
  ["th", th],
  ["id", id],
  ["fr", fr],
  ["de", de],
  ["es", es],
  ["ru", ru],
  ["hi", hi],
];

const ESSENTIAL_DESKTOP_KEYS = [
  "desktopNavHome",
  "desktopFeedbackTitle",
  "desktopWatchNow",
  "desktopContinueWatching",
] as const;

describe("locale files", () => {
  it("covers all 12 supported locales", () => {
    expect(LOCALES).toHaveLength(12);
  });

  for (const [name, dict] of LOCALES) {
    describe(`locale "${name}"`, () => {
      it("has more than 350 keys", () => {
        expect(Object.keys(dict).length).toBeGreaterThan(350);
      });

      it.each(ESSENTIAL_DESKTOP_KEYS)("includes essential key %s", (key) => {
        expect(Object.prototype.hasOwnProperty.call(dict, key)).toBe(true);
        expect(typeof dict[key]).toBe("string");
        expect((dict[key] as string).length).toBeGreaterThan(0);
      });
    });
  }
});