export type CatalogAudioKind = "vietsub" | "narration" | "dub";

const toneLabels: readonly { kind: CatalogAudioKind; label: string; short: string; match: RegExp }[] = [
  { kind: "vietsub", label: "Phụ đề (Vietsub)", short: "PĐ", match: /\b(?:viet[\s_-]*sub|phu[\s_-]*de|subtitles?|vs)\b/ },
  { kind: "dub", label: "Lồng tiếng", short: "LT", match: /\b(?:long[\s_-]*tieng|lt|dub|dubbed)\b/ },
  { kind: "narration", label: "Thuyết minh", short: "TM", match: /\b(?:thuyet[\s_-]*minh|tm|narrated|narration)\b/ },
];

function folded(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("đ", "d");
}

/** Lists only explicit formats reported by the catalogue; no guessed defaults. */
export function catalogAudio(lang: string | null | undefined) {
  const value = folded(lang ?? "");
  return toneLabels.filter(({ match }) => match.test(value))
    .map(({ kind, label, short }) => ({ kind, label, short }));
}

/** Catalogue progress, not the total runtime or the standalone "Full" marker. */
export function catalogEpisode(current: string | number | null | undefined, type?: string | null): string {
  if (/^(?:single|phim[\s_-]*le|movie|film)$/.test(folded(type?.trim() ?? ""))) return "";
  const label = folded(String(current ?? "").trim().replace(/^\[(.*)\]$/, "$1").trim());
  if (!label || /^(?:full|trailer|phim le)(?:\s|$)/.test(label)) return "";
  const active = /^(?:(?:tap|ep(?:isode)?)\s*[.:#-]?\s*)?(\d{1,5})(?=\s|\/|[.)-]|$)/.exec(label)
    ?? /^(?:hoan tat|hoan thanh|tron bo|completed)\s*\(\s*(?:tap\s*)?(\d{1,5})(?=\s|\/|[.)-]|$)/.exec(label);
  if (!active) return "";
  const n = Number(active[1]);
  return Number.isInteger(n) && n > 0 ? `Tập ${String(n).padStart(2, "0")}` : "";
}
