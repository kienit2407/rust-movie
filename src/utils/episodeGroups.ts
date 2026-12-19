const EPISODES_PER_GROUP = 50;

export type EpisodeGroup = { key: string; label: string; indexes: number[] };

export function episodeNumber(label: string): number | null {
  const match = /^(?:(?:tập|tap|ep|episode)\s*)?(\d+)(?:\s+(?:cuối|end|final))?$/iu.exec(label.trim());
  const number = match ? Number(match[1]) : NaN;
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

export function episodeGroups(labels: readonly string[]): EpisodeGroup[] {
  const buckets = new Map<number, number[]>();
  const specials: number[] = [];
  labels.forEach((label, index) => {
    const number = episodeNumber(label);
    if (number == null) { specials.push(index); return; }
    const start = Math.floor((number - 1) / EPISODES_PER_GROUP) * EPISODES_PER_GROUP + 1;
    const indexes = buckets.get(start) ?? [];
    indexes.push(index);
    buckets.set(start, indexes);
  });
  const groups = Array.from(buckets, ([start, indexes]) => ({ start, indexes }))
    .sort((a, b) => a.start - b.start)
    .map(({ start, indexes }) => ({
      key: String(start),
      label: `${start}–${start + EPISODES_PER_GROUP - 1}`,
      indexes,
    }));
  if (specials.length) groups.push({ key: "specials", label: "Tập khác", indexes: specials });
  return groups;
}

export function findEpisodeByNumber(labels: readonly string[], query: string): number {
  if (!/^\d+$/u.test(query.trim())) return -1;
  const number = episodeNumber(query);
  return number == null ? -1 : labels.findIndex((label) => episodeNumber(label) === number);
}
