import { describe, expect, it } from "vitest";
import type { EpisodeItem } from "../types/movie";
import { getPlayableSourceIndexes } from "./playableSources";
import { resolveWatchSelection } from "./watchSelection";

const episode = (url: string): EpisodeItem => ({
  name: "Tập 1", slug: "tap-1", filename: "", linkM3u8: url, linkEmbed: "",
});
const feeds = [
  { serverName: "Vietsub", serverData: [episode("")] },
  { serverName: "Vietsub", serverData: [episode("/a")] },
  { serverName: " [vietsub] ", serverData: [episode("/a")] },
  { serverName: "Vietsub", serverData: [episode("/b")] },
];

describe("playable source cards", () => {
  it("hides empty feeds and only collapses feeds with equal labels and playback maps", () => {
    expect(getPlayableSourceIndexes(feeds)).toEqual([1, 3]);
    expect(getPlayableSourceIndexes(feeds, 2)).toEqual([2, 3]);
    expect(getPlayableSourceIndexes(feeds.slice(0, 1))).toEqual([]);
  });

  it("finds a real source by default and preserves original indexes for explicit links/resume", () => {
    expect(resolveWatchSelection(feeds, 0, null)).toEqual({ server: 1, episode: 0, position: 0 });
    expect(resolveWatchSelection(feeds, null, null, { lastServerIndex: 2, lastEpisodeIndex: 0, positionMs: 8500 }))
      .toEqual({ server: 2, episode: 0, position: 8500 });
    expect(resolveWatchSelection(feeds, 3, 0)).toEqual({ server: 3, episode: 0, position: 0 });
  });
});
