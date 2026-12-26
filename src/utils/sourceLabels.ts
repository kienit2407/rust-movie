type SourceKind = "subtitle" | "dubbed" | "narrated" | "generic";

function sourceKind(label: string): SourceKind {
  const words = label.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("đ", "d");
  if (/thuyet[\s_-]*minh|\btm\b|narrat/i.test(words)) return "narrated";
  if (/long[\s_-]*tieng|\blt\b|dub/i.test(words)) return "dubbed";
  if (/viet[\s_-]*sub|phu[\s_-]*de|\bvs\b|subtitl/i.test(words)) return "subtitle";
  return "generic";
}

export function parseSourceLabels(names: readonly string[]) {
  const labels = names.map((name, index) =>
    name.trim().replace(/^\[([^\]]+)\]$/u, "$1").replace(/\s+/gu, " ").trim() || `Nguồn ${index + 1}`,
  );
  const totals = new Map<string, number>();
  const used = new Map<string, number>();
  for (const label of labels) {
    const key = label.toLowerCase();
    totals.set(key, (totals.get(key) ?? 0) + 1);
  }
  return labels.map((label) => {
    const key = label.toLowerCase();
    const instance = (used.get(key) ?? 0) + 1;
    used.set(key, instance);
    return { label: (totals.get(key) ?? 0) > 1 ? `${label} · ${instance}` : label, kind: sourceKind(label) };
  });
}
