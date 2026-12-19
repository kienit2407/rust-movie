import { describe, expect, it } from "vitest";
import { queryIndex, resolveWatchSelection } from "./watchSelection";
import type { MovieDetail } from "../types/movie";

const servers: MovieDetail["episodes"] = [1, 3].map((count) => ({
  serverName: String(count),
  serverData: Array.from({ length: count }, (_, i) => ({
    name: String(i + 1), slug: String(i + 1), filename: "", linkEmbed: "", linkM3u8: "/fixture.m3u8",
  })),
}));

describe("watch entry selection", () => {
  it("validates the episode against the requested server", () => {
    expect(resolveWatchSelection(servers, 1, 2)).toEqual({ server: 1, episode: 2, position: 0 });
  });

  it("resumes the stored server and episode when opening without an episode", () => {
    const resume = { lastServerIndex: 1, lastEpisodeIndex: 2, positionMs: 9000 };
    expect(resolveWatchSelection(servers, null, null, resume)).toEqual({ server: 1, episode: 2, position: 9000 });
    expect(resolveWatchSelection(servers, 0, null, resume)).toEqual({ server: 0, episode: 0, position: 0 });
    expect(resolveWatchSelection(servers, 1, 0, resume)).toEqual({ server: 1, episode: 0, position: 0 });
  });

  it("rejects fractional, blank, negative or unsafe query indices", () => {
    for (const value of ["", "1.2", "-1", "1e2", "9007199254740992"]) expect(queryIndex(value)).toBeNull();
    expect(queryIndex("2")).toBe(2);
    expect(resolveWatchSelection(servers, 99, 99)).toEqual({ server: 0, episode: 0, position: 0 });
  });
});
