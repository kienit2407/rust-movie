import type { LocalFavorite, LocalWatchHistory } from "../types/movie";

export type LibraryStatus = "loading" | "ready" | "error";
type Scope = string | null;
type Kind = "favorites" | "watchHistory";

export interface LibrarySnapshot {
  scope: Scope | undefined;
  epoch: number;
  favorites: LocalFavorite[];
  watchHistory: LocalWatchHistory[];
  favoritesStatus: LibraryStatus;
  watchHistoryStatus: LibraryStatus;
}

export interface LibraryBackend {
  readFavorites(scope: Scope): Promise<LocalFavorite[]>;
  readHistory(scope: Scope): Promise<LocalWatchHistory[]>;
  readProgress?(scope: string, slug: string): Promise<LocalWatchHistory | undefined>;
  toggleFavorite(scope: Scope, entry: LocalFavorite, adding: boolean): Promise<LocalFavorite[] | void>;
  removeFavorites(scope: Scope, slugs: string[]): Promise<LocalFavorite[] | void>;
  saveHistory(scope: Scope, entry: LocalWatchHistory): Promise<LocalWatchHistory[] | void>;
  removeHistory(scope: Scope, slug: string): Promise<LocalWatchHistory[] | void>;
  clearHistory(scope: Scope): Promise<void>;
}

// One authoritative store at a time. Each epoch owns its queue and snapshot;
// work from an earlier login/logout can never mutate a later account's view.
export function createLibraryStore(backend: LibraryBackend) {
  let state: LibrarySnapshot = {
    scope: undefined, epoch: 0, favorites: [], watchHistory: [],
    favoritesStatus: "loading", watchHistoryStatus: "loading",
  };
  const pending = { favorites: new Map<Scope, Promise<unknown>>(), watchHistory: new Map<Scope, Promise<unknown>>() };
  const listeners = new Set<() => void>();
  const publish = (patch: Partial<LibrarySnapshot>) => {
    state = { ...state, ...patch };
    listeners.forEach(listener => listener());
  };
  const current = (epoch: number) => state.epoch === epoch && state.scope !== undefined;

  function enqueue<T>(epoch: number, kind: Kind, work: (scope: Scope) => Promise<T>): Promise<T | undefined> {
    const scope = state.scope;
    if (!current(epoch) || scope === undefined) return Promise.resolve(undefined);
    const tasks = pending[kind];
    const result = (tasks.get(scope) ?? Promise.resolve()).then(async () => {
      if (!current(epoch)) return undefined;
      const value = await work(scope);
      return current(epoch) ? value : undefined;
    });
    // Retain only unfinished work for this identity so A→B→A cannot read
    // before an already-started A write finishes; B proceeds independently.
    const tail = result.catch(() => undefined);
    tasks.set(scope, tail);
    void tail.then(() => { if (tasks.get(scope) === tail) tasks.delete(scope); });
    return result;
  }

  async function load(epoch: number, scope: Scope, kind: Kind) {
    const status = kind === "favorites" ? "favoritesStatus" : "watchHistoryStatus";
    if (!current(epoch)) return;
    publish({ [status]: "loading" });
    try {
      const items = await (kind === "favorites" ? backend.readFavorites(scope) : backend.readHistory(scope));
      if (current(epoch)) publish({ [kind]: items, [status]: "ready" });
    } catch {
      if (current(epoch)) publish({ [status]: "error" });
    }
  }

  const refresh = (epoch: number) => Promise.all([
    enqueue(epoch, "favorites", scope => load(epoch, scope, "favorites")),
    enqueue(epoch, "watchHistory", scope => load(epoch, scope, "watchHistory")),
  ]);

  // Do not guess whether an item exists after a failed read.
  async function ensureReady(epoch: number, scope: Scope, kind: Kind) {
    const status = kind === "favorites" ? "favoritesStatus" : "watchHistoryStatus";
    if (state[status] !== "ready") await load(epoch, scope, kind);
    if (!current(epoch)) return false;
    if (state[status] !== "ready") throw new Error("Không tải được thư viện. Vui lòng thử lại.");
    return true;
  }

  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    activate(scope: Scope) {
      if (state.scope === scope) return false;
      publish({ scope, epoch: state.epoch + 1, favorites: [], watchHistory: [],
        favoritesStatus: "loading", watchHistoryStatus: "loading" });
      void refresh(state.epoch);
      return true;
    },
    refresh,
    async getProgress(epoch: number, slug: string) {
      return enqueue(epoch, "watchHistory", async scope => {
        if (!await ensureReady(epoch, scope, "watchHistory")) return undefined;
        const cached = state.watchHistory.find(item => item.slug === slug);
        // The visible account history is capped at 100, so older films need one exact read.
        if (!cached && scope !== null && state.watchHistory.length >= 100) return backend.readProgress?.(scope, slug);
        return cached;
      });
    },
    toggleFavorite(epoch: number, entry: LocalFavorite) {
      return enqueue(epoch, "favorites", async scope => {
        if (!await ensureReady(epoch, scope, "favorites")) return undefined;
        const adding = !state.favorites.some(item => item.slug === entry.slug);
        const confirmed = await backend.toggleFavorite(scope, entry, adding);
        if (!current(epoch)) return undefined;
        const favorites = confirmed ?? (adding ? [entry, ...state.favorites] : state.favorites.filter(item => item.slug !== entry.slug));
        publish({ favorites });
        return favorites.some(item => item.slug === entry.slug);
      });
    },
    removeFavorites(epoch: number, slugs: string[]) {
      return enqueue(epoch, "favorites", async scope => {
        if (!await ensureReady(epoch, scope, "favorites")) return undefined;
        const confirmed = await backend.removeFavorites(scope, slugs);
        if (current(epoch)) publish({ favorites: confirmed ?? state.favorites.filter(item => !slugs.includes(item.slug)) });
        return true;
      });
    },
    saveHistory(epoch: number, entry: LocalWatchHistory) {
      return enqueue(epoch, "watchHistory", async scope => {
        if (!await ensureReady(epoch, scope, "watchHistory")) return undefined;
        const previous = state.watchHistory.find(item => item.slug === entry.slug);
        if (previous && previous.watchedAt > entry.watchedAt) return true;
        // HTMLMediaElement exposes fractional seconds; storage and the Rust DTO use integral milliseconds.
        const durationMs = Math.max(1, Math.round(entry.durationMs));
        const positionMs = Math.min(durationMs, Math.round(entry.positionMs));
        if (!Number.isFinite(entry.positionMs) || !Number.isSafeInteger(durationMs) || !Number.isSafeInteger(positionMs) || entry.durationMs <= 0 || entry.positionMs < 0) {
          throw new Error("Tiến độ xem không hợp lệ.");
        }
        const normalized = { ...entry, positionMs, durationMs };
        const confirmed = await backend.saveHistory(scope, normalized);
        if (current(epoch)) publish({ watchHistory: confirmed ?? [normalized, ...state.watchHistory.filter(item => item.slug !== normalized.slug)].slice(0, 100) });
        return true;
      });
    },
    removeHistory(epoch: number, slug: string) {
      return enqueue(epoch, "watchHistory", async scope => {
        if (!await ensureReady(epoch, scope, "watchHistory")) return undefined;
        const confirmed = await backend.removeHistory(scope, slug);
        if (current(epoch)) publish({ watchHistory: confirmed ?? state.watchHistory.filter(item => item.slug !== slug) });
        return true;
      });
    },
    clearHistory(epoch: number) {
      return enqueue(epoch, "watchHistory", async scope => {
        await backend.clearHistory(scope);
        if (current(epoch)) publish({ watchHistory: [], watchHistoryStatus: "ready" });
        return true;
      });
    },
  };
}
