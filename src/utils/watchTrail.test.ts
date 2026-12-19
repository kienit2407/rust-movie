import { describe, expect, it } from "vitest";
import { createWatchTrail, type WatchStop } from "./watchTrail";

const stop = (slug: string): WatchStop => ({ slug, title: slug, server: 0, episode: 0, position: 0 });

describe("movie-only watch trail", () => {
  it("walks back and forward, restoring the exact playback checkpoint", () => {
    const trail = createWatchTrail();
    const a = trail.enter(stop("A"));
    trail.update(a.id, { server: 1, episode: 61, position: 30_257 });
    const b = trail.enter(stop("B"));
    const x = trail.enter(stop("X"));
    expect(trail.neighbor(x.id, 1)).toBeUndefined();
    expect(trail.enter(stop("B"), trail.neighbor(x.id, -1)?.id)).toMatchObject({ id: b.id });
    expect(trail.enter(stop("A"), trail.neighbor(b.id, -1)?.id)).toMatchObject({ id: a.id, server: 1, episode: 61, position: 30_257 });
    expect(trail.neighbor(a.id, -1)).toBeUndefined();
    expect(trail.enter(stop("B"), trail.neighbor(a.id, 1)?.id).id).toBe(b.id);
    expect(trail.neighbor(b.id, 1)?.id).toBe(x.id);
  });

  it("drops the old forward path only when a new movie is visited", () => {
    const trail = createWatchTrail();
    const a = trail.enter(stop("A"));
    const b = trail.enter(stop("B"));
    trail.enter(stop("A"), a.id);
    const c = trail.enter(stop("C"));
    expect(trail.find("B", b.id)).toBeUndefined();
    expect(trail.neighbor(a.id, 1)?.id).toBe(c.id);
  });
});
