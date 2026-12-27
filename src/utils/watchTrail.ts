export type WatchStop = {
  slug: string;
  title: string;
  server: number;
  episode: number;
  position: number;
};

type Entry = WatchStop & { id: number };

// A watch-only timeline, separate from browser and episode navigation.
export function createWatchTrail() {
  let entries: Entry[] = [];
  let cursor = -1;
  let sequence = 0;
  return {
    clear() { entries = []; cursor = -1; },
    enter(stop: WatchStop, targetId?: number) {
      const existing = targetId == null ? -1 : entries.findIndex((entry) => entry.id === targetId && entry.slug === stop.slug);
      if (existing >= 0) cursor = existing;
      else if (entries[cursor]?.slug !== stop.slug) {
        entries = [...entries.slice(0, cursor + 1), { ...stop, id: ++sequence }].slice(-80);
        cursor = entries.length - 1;
      } else {
        entries[cursor] = { ...stop, id: entries[cursor].id };
      }
      return entries[cursor];
    },
    find(slug: string, id: number | undefined) {
      return id == null ? undefined : entries.find((entry) => entry.id === id && entry.slug === slug);
    },
    update(id: number | undefined, patch: Partial<Pick<WatchStop, "server" | "episode" | "position">>) {
      if (id == null) return;
      const entry = entries.find((candidate) => candidate.id === id);
      if (entry) Object.assign(entry, patch);
    },
    neighbor(id: number | undefined, delta: -1 | 1) {
      if (id == null) return undefined;
      const index = entries.findIndex((entry) => entry.id === id);
      return index < 0 ? undefined : entries[index + delta];
    },
  };
}

export const watchTrail = createWatchTrail();
