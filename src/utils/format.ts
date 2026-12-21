// Pure, dependency-free formatting helpers. Every function here is deterministic
// and side-effect free, so it is trivially unit-testable with Vitest.

/**
 * Format a millisecond duration as `h:mm:ss` (e.g. `1:05:20`) or `m:ss`
 * (e.g. `42:15`) when under an hour. Zero-padded minutes/seconds, tabular-friendly.
 */
export function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0:00";
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${minutes}:${ss}`;
}

/** Position as a percentage of duration, clamped to [0, 100]. */
export function computeProgressPercent(positionMs: number, durationMs: number): number {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return 0;
  if (!Number.isFinite(positionMs) || positionMs <= 0) return 0;
  const percent = (positionMs / durationMs) * 100;
  if (percent >= 100) return 100;
  if (percent <= 0) return 0;
  return percent;
}

/** Human-readable byte size: `812 B`, `12.4 KB`, `3.1 MB`, `1.0 GB`. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value >= 100 ? Math.round(value) : value.toFixed(1)} ${units[unitIndex]}`;
}

export interface AudioBadge {
  code: "PD" | "TM" | "LT";
  label: string;
  tone: "pd" | "tm" | "lt";
}

/**
 * Map a movie `lang` string (and optional server name) to an audio badge:
 * - `PD` (Phụ đề / subbed) when the language is Vietnamese with subtitles,
 * - `TM` (Thuyết minh / dubbed) when a dubbed server or language is detected,
 * - `LT` (Lồng tiếng / voice-over) otherwise (foreign language).
 */
export function detectAudioBadge(lang: string, serverName?: string): AudioBadge {
  const language = (lang ?? "").toLowerCase();
  const server = (serverName ?? "").toLowerCase();
  const has = (src: string, needle: string) => src.includes(needle);

  // 1. The active server name wins (e.g. a "Vietsub" server of a
  //    "Vietsub + Thuyết Minh" movie must stay Phụ đề, not Thuyết minh).
  if (has(server, "thuyết minh") || has(server, "thuyet minh")) {
    return { code: "TM", label: "Thuyết minh", tone: "tm" };
  }
  if (has(server, "lồng tiếng") || has(server, "long tieng")) {
    return { code: "LT", label: "Lồng tiếng", tone: "lt" };
  }
  if (has(server, "vietsub") || has(server, "phụ đề") || has(server, "phu de")) {
    return { code: "PD", label: "Phụ đề", tone: "pd" };
  }
  // 2. Fall back to the movie lang string, which can carry the marker too
  //    (e.g. "Vietsub + Lồng Tiếng" in the lồng-tiếng list).
  if (has(language, "thuyết minh") || has(language, "thuyet minh")) {
    return { code: "TM", label: "Thuyết minh", tone: "tm" };
  }
  if (has(language, "lồng tiếng") || has(language, "long tieng")) {
    return { code: "LT", label: "Lồng tiếng", tone: "lt" };
  }
  if (has(language, "vietsub") || has(language, "phụ đề") || has(language, "phu de")) {
    return { code: "PD", label: "Phụ đề", tone: "pd" };
  }
  const isVietnamese = language.includes("vi") || language.includes("viet");
  if (isVietnamese) {
    return { code: "PD", label: "Phụ đề", tone: "pd" };
  }
  return { code: "LT", label: "Lồng tiếng", tone: "lt" };
}

/**
 * All audio badges a movie supports, parsed from its `lang` string.
 * A lang like "Vietsub + Lồng Tiếng" yields both Phụ đề and Lồng tiếng chips,
 * ordered Thuyết minh → Lồng tiếng → Phụ đề, deduplicated by code.
 */
export function detectAudioBadges(lang: string): AudioBadge[] {
  const language = (lang ?? "").toLowerCase();
  const has = (needle: string) => language.includes(needle);
  const badges: AudioBadge[] = [];
  const push = (b: AudioBadge) => {
    if (!badges.some((x) => x.code === b.code)) badges.push(b);
  };
  if (has("thuyết minh") || has("thuyet minh")) {
    push({ code: "TM", label: "Thuyết minh", tone: "tm" });
  }
  if (has("lồng tiếng") || has("long tieng")) {
    push({ code: "LT", label: "Lồng tiếng", tone: "lt" });
  }
  if (has("vietsub") || has("phụ đề") || has("phu de")) {
    push({ code: "PD", label: "Phụ đề", tone: "pd" });
  }
  if (badges.length > 0) return badges;
  const isVietnamese = language.includes("vi") || language.includes("viet");
  return [
    isVietnamese
      ? { code: "PD", label: "Phụ đề", tone: "pd" }
      : { code: "LT", label: "Lồng tiếng", tone: "lt" },
  ];
}

/**
 * Extract the YouTube video id from any common URL form
 * (watch, youtu.be, shorts, embed) or return the id when it is already raw.
 */
export function extractYoutubeId(url: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) return trimmed;

  const patterns = [
    /(?:youtube\.com\/watch\?(?:.*&)?v=)([A-Za-z0-9_-]{11})/,
    /(?:youtu\.be\/)([A-Za-z0-9_-]{11})/,
    /(?:youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/,
    /(?:youtube\.com\/embed\/)([A-Za-z0-9_-]{11})/,
  ];
  for (const pattern of patterns) {
    const match = trimmed.match(pattern);
    if (match) return match[1];
  }
  return null;
}

/** Fallback embed player URL used when no native stream is available. */
export function buildFallbackEmbedUrl(videoUrl: string): string {
  return `https://player.phimapi.com/player/?url=${encodeURIComponent(videoUrl)}`;
}

/** Truncate to at most `max` characters, appending an ellipsis when cut. */
export function truncateText(text: string, max: number): string {
  if (typeof text !== "string") return "";
  if (max <= 0) return "";
  if (text.length <= max) return text;
  return `${text.slice(0, max).trimEnd()}…`;
}

/**
 * Normalize an episode label to a single canonical form across the app:
 * "Tập 1", "tap 01", "EP 3", "3" → "Tập 01" (zero-padded to 2 digits).
 * Labels that carry extra text ("Tập 1 cuối") are returned untouched.
 */
export function normalizeEpisodeLabel(name: string): string {
  if (typeof name !== "string") return "";
  const trimmed = name.trim();
  const m = trimmed.match(/^(?:(?:tập|tap|ep|episode)\s*)?(\d{1,4})$/i);
  if (!m) return trimmed;
  return `Tập ${m[1].padStart(2, "0")}`;
}

export const ratingLabel = (value: number | null | undefined) =>
  typeof value === "number" && Number.isFinite(value) && value > 0 && value <= 10 ? value.toFixed(1) : null;
