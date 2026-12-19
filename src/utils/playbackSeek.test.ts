import { describe, expect, it } from "vitest";
import { DEFAULT_PLAYBACK_SEEK_SECONDS, normalizePlaybackSeekSeconds } from "./playbackSeek";

describe("playback time-seek setting", () => {
  it.each([5, 10, 15])("preserves %s seconds", (value) => {
    expect(normalizePlaybackSeekSeconds(value)).toBe(value);
  });
  it.each([undefined, null, '5', 0, -10, 7, 60, Infinity])("restores the default for invalid %s", (value) => {
    expect(normalizePlaybackSeekSeconds(value)).toBe(DEFAULT_PLAYBACK_SEEK_SECONDS);
  });
});
