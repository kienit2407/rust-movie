import { describe, expect, it, vi } from "vitest";
import { createLibraryStore, type LibraryBackend } from "./libraryStore";
import type { LocalFavorite, LocalWatchHistory } from "../types/movie";

const favorite = (slug: string): LocalFavorite => ({ slug, name: slug, originName: "", posterUrl: "", thumbUrl: "", episodeCurrent: "", quality: "", lang: "", year: null, rating: null, addedAt: 10 });
const history = (slug: string, watchedAt = 10): LocalWatchHistory => ({
  slug, name: slug, originName: "", posterUrl: "", thumbUrl: "", episodeCurrent: "", quality: "", lang: "", year: null, movieType: "", positionMs: watchedAt, durationMs: 100,
  lastServerIndex: 0, lastEpisodeIndex: 0, lastEpisodeName: "Full", lastEpisodeLink: "", lastServerName: "", watchedAt,
});

function setup() {
  const favs = new Map([["guest", [favorite("guest-favorite")]], ["A", [favorite("account-A")]], ["B", [favorite("account-B")]]]);
  const histories = new Map([["guest", [history("guest-history")]], ["A", [history("history-A")]], ["B", [history("history-B")]]]);
  const key = (scope: string | null) => scope ?? "guest";
  const backend: LibraryBackend = {
    readFavorites: vi.fn(async scope => [...(favs.get(key(scope)) ?? [])]),
    readHistory: vi.fn(async scope => [...(histories.get(key(scope)) ?? [])]),
    toggleFavorite: vi.fn(async (scope, item, adding) => {
      const current = (favs.get(key(scope)) ?? []).filter(row => row.slug !== item.slug);
      const next = adding ? [item, ...current] : current;
      favs.set(key(scope), next);
      return scope === null ? next : undefined;
    }),
    removeFavorites: vi.fn(async (scope, slugs) => {
      const next = (favs.get(key(scope)) ?? []).filter(row => !slugs.includes(row.slug));
      favs.set(key(scope), next);
      return scope === null ? next : undefined;
    }),
    saveHistory: vi.fn(async (scope, item) => {
      const next = [item, ...(histories.get(key(scope)) ?? []).filter(row => row.slug !== item.slug)];
      histories.set(key(scope), next);
      return scope === null ? next : undefined;
    }),
    removeHistory: vi.fn(async (scope, slug) => {
      const next = (histories.get(key(scope)) ?? []).filter(row => row.slug !== slug);
      histories.set(key(scope), next);
      return scope === null ? next : undefined;
    }),
    clearHistory: vi.fn(async scope => { histories.set(key(scope), []); }),
  };
  const store = createLibraryStore(backend);
  const loaded = async () => vi.waitFor(() => {
    expect(store.getSnapshot().favoritesStatus).toBe("ready");
    expect(store.getSnapshot().watchHistoryStatus).toBe("ready");
  });
  return { backend, store, favs, histories, loaded };
}

describe("account-scoped library", () => {
  it("does not read or mutate without a confirmed guest or account scope", async () => {
    const { store, backend } = setup();
    expect(await store.toggleFavorite(0, favorite("wrong"))).toBeUndefined();
    expect(backend.readFavorites).not.toHaveBeenCalled();
    expect(backend.toggleFavorite).not.toHaveBeenCalled();
  });

  it("preserves guest records and never copies them into either signed-in account", async () => {
    const { store, backend, favs, histories, loaded } = setup();
    store.activate(null); await loaded();
    const guestEpoch = store.getSnapshot().epoch;
    expect(store.getSnapshot().favorites.map(x => x.slug)).toEqual(["guest-favorite"]);
    store.activate("A");
    expect(store.getSnapshot().favorites).toEqual([]);
    expect(store.getSnapshot().watchHistory).toEqual([]);
    await loaded();
    const a = store.getSnapshot().epoch;
    expect(await store.toggleFavorite(a, favorite("new-A"))).toBe(true);
    expect(await store.saveHistory(a, history("new-H-A"))).toBe(true);
    expect(await store.getProgress(a, "guest-history")).toBeUndefined();
    expect(await store.toggleFavorite(guestEpoch, favorite("old-guest"))).toBeUndefined();
    store.activate("B"); await loaded();
    expect(store.getSnapshot().favorites.map(x => x.slug)).toEqual(["account-B"]);
    expect(store.getSnapshot().watchHistory.map(x => x.slug)).toEqual(["history-B"]);
    store.activate(null); await loaded();
    expect(favs.get("guest")).toEqual([favorite("guest-favorite")]);
    expect(histories.get("guest")).toEqual([history("guest-history")]);
    expect(store.getSnapshot().favorites).toEqual([favorite("guest-favorite")]);
    expect(backend.toggleFavorite).toHaveBeenCalledExactlyOnceWith("A", favorite("new-A"), true);
  });

  it("an empty cloud account stays empty and fresh login reads authoritative remote data", async () => {
    const { backend, favs, histories, store, loaded } = setup();
    favs.set("B", []); histories.set("B", []);
    store.activate("B"); await loaded();
    expect(store.getSnapshot().favorites).toEqual([]);
    expect(store.getSnapshot().watchHistory).toEqual([]);
    expect(backend.toggleFavorite).not.toHaveBeenCalled();
    favs.set("B", [favorite("cross-device")]);
    store.activate(null); await loaded();
    store.activate("B"); await loaded();
    expect(store.getSnapshot().favorites).toEqual([favorite("cross-device")]);
  });

  it("does not show stale A reads when B is activated first", async () => {
    const { backend, store, loaded } = setup();
    let resolve!: (value: LocalFavorite[]) => void;
    vi.mocked(backend.readFavorites).mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    store.activate("A");
    await vi.waitFor(() => expect(resolve).toBeDefined());
    store.activate("B"); await loaded();
    resolve([favorite("late-A")]);
    await Promise.resolve();
    expect(store.getSnapshot().favorites).toEqual([favorite("account-B")]);
  });

  it("orders rapid changes, prevents stale queued actions, and waits for an old in-flight write on returning to the same account", async () => {
    const { backend, store, favs, loaded } = setup();
    store.activate("A"); await loaded();
    const a = store.getSnapshot().epoch;
    let complete!: () => void;
    vi.mocked(backend.toggleFavorite).mockImplementationOnce((_scope, entry) => new Promise(done => {
      complete = () => { favs.set("A", [entry, favorite("account-A")]); done(); };
    }));
    const first = store.toggleFavorite(a, favorite("in-flight"));
    await vi.waitFor(() => expect(complete).toBeDefined());
    const queued = store.toggleFavorite(a, favorite("stale-queued"));
    store.activate("B"); await loaded();
    expect(store.getSnapshot().favorites).toEqual([favorite("account-B")]);
    store.activate("A");
    expect(store.getSnapshot().favorites).toEqual([]);
    expect(store.getSnapshot().favoritesStatus).toBe("loading");
    complete();
    expect(await first).toBeUndefined();
    expect(await queued).toBeUndefined();
    await loaded();
    expect(store.getSnapshot().favorites.map(x => x.slug)).toEqual(["in-flight","account-A"]);
    expect(backend.toggleFavorite).toHaveBeenCalledTimes(1);
    const epoch = store.getSnapshot().epoch;
    const add = store.toggleFavorite(epoch, favorite("twice"));
    const remove = store.toggleFavorite(epoch, favorite("twice"));
    expect(await add).toBe(true);
    expect(await remove).toBe(false);
    expect(store.getSnapshot().favorites.some(x => x.slug === "twice")).toBe(false);
  });

  it("keeps confirmed state on failure, reports load failure distinctly, and avoids guessing a favorite", async () => {
    const { backend, store, loaded } = setup();
    vi.mocked(backend.readFavorites).mockRejectedValueOnce(new Error("offline"));
    store.activate("A");
    await vi.waitFor(() => expect(store.getSnapshot().favoritesStatus).toBe("error"));
    const epoch = store.getSnapshot().epoch;
    vi.mocked(backend.readFavorites).mockRejectedValueOnce(new Error("offline"));
    await expect(store.toggleFavorite(epoch, favorite("danger"))).rejects.toThrow();
    expect(backend.toggleFavorite).not.toHaveBeenCalled();
    await store.refresh(epoch); await loaded();
    vi.mocked(backend.toggleFavorite).mockRejectedValueOnce(new Error("write failed"));
    await expect(store.toggleFavorite(epoch, favorite("nope"))).rejects.toThrow("write failed");
    expect(store.getSnapshot().favorites).toEqual([favorite("account-A")]);
    vi.mocked(backend.saveHistory).mockRejectedValueOnce(new Error("write failed"));
    await expect(store.saveHistory(epoch, history("failed"))).rejects.toThrow("write failed");
    expect(store.getSnapshot().watchHistory).toEqual([history("history-A")]);
  });

  it("looks up older account progress beyond the visible 100 and never reads guest instead", async () => {
    const { backend, store, histories, loaded } = setup();
    histories.set("A", Array.from({ length: 100 }, (_, i) => history(`recent-${i}`)));
    backend.readProgress = vi.fn(async () => history("old-cloud", 83));
    store.activate("A"); await loaded();
    const epoch = store.getSnapshot().epoch;
    expect(await store.getProgress(epoch, "recent-0")).toEqual(history("recent-0"));
    expect(backend.readProgress).not.toHaveBeenCalled();
    expect(await store.getProgress(epoch, "old-cloud")).toEqual(history("old-cloud", 83));
    expect(backend.readProgress).toHaveBeenCalledExactlyOnceWith("A", "old-cloud");
  });

  it("converts continuous playback fractions to integral milliseconds for both account and guest adapters", async () => {
    const { backend, store, loaded } = setup();
    const input = { ...history("continuous"), positionMs: 5123.456, durationMs: 25000.8 };
    for (const scope of ["A", null]) {
      store.activate(scope); await loaded();
      const epoch = store.getSnapshot().epoch;
      expect(await store.saveHistory(epoch, input)).toBe(true);
      expect(backend.saveHistory).toHaveBeenLastCalledWith(scope, { ...input, positionMs: 5123, durationMs: 25001 });
      expect(store.getSnapshot().watchHistory[0]).toMatchObject({ positionMs: 5123, durationMs: 25001 });
    }
  });

  it("clamps rounded end-of-film progress and rejects invalid milliseconds before any write", async () => {
    const { backend, store, loaded } = setup();
    store.activate("A"); await loaded();
    const epoch = store.getSnapshot().epoch;
    const input = { ...history("ended"), positionMs: 25000.9, durationMs: 25000.1 };
    expect(await store.saveHistory(epoch, input)).toBe(true);
    expect(backend.saveHistory).toHaveBeenLastCalledWith("A", { ...input, positionMs: 25000, durationMs: 25000 });
    await expect(store.saveHistory(epoch, { ...input, positionMs: NaN })).rejects.toThrow();
    await expect(store.saveHistory(epoch, { ...input, positionMs: Infinity })).rejects.toThrow();
    await expect(store.saveHistory(epoch, { ...input, durationMs: Infinity })).rejects.toThrow();
    expect(backend.saveHistory).toHaveBeenCalledTimes(1);
  });

  it("clears only current account history, preserves later progress and guest/B stores", async () => {
    const { backend, store, histories, loaded } = setup();
    store.activate("A"); await loaded();
    const epoch = store.getSnapshot().epoch;
    await store.saveHistory(epoch, history("progress", 30));
    await store.saveHistory(epoch, history("progress", 20));
    expect(store.getSnapshot().watchHistory[0].positionMs).toBe(30);
    expect(backend.saveHistory).toHaveBeenCalledTimes(1);
    expect(await store.removeHistory(epoch, "history-A")).toBe(true);
    vi.mocked(backend.clearHistory).mockRejectedValueOnce(new Error("denied"));
    await expect(store.clearHistory(epoch)).rejects.toThrow("denied");
    expect(store.getSnapshot().watchHistory).toEqual([history("progress", 30)]);
    expect(await store.clearHistory(epoch)).toBe(true);
    expect(store.getSnapshot().watchHistory).toEqual([]);
    expect(histories.get("A")).toEqual([]);
    expect(histories.get("B")).toEqual([history("history-B")]);
    expect(histories.get("guest")).toEqual([history("guest-history")]);
  });
});
