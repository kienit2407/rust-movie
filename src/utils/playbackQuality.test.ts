import { describe, expect, it } from "vitest";
import { initialHlsLevel } from "./playbackQuality";

describe("initial HLS rendition", () => {
  it("keeps automatic mode for a single rendition or a legacy setting", () => {
    expect(initialHlsLevel("1080p", [480])).toBe(-1);
    expect(initialHlsLevel("auto", [360, 1080])).toBe(-1);
    expect(initialHlsLevel("hd", [360, 1080])).toBe(-1);
  });
  it("selects only a real rendition and keeps the manifest's original index", () => {
    expect(initialHlsLevel("720p", [1080, 360, 720])).toBe(2);
    expect(initialHlsLevel("1080p", [360, 480])).toBe(1);
    expect(initialHlsLevel("480p", [1080, 720])).toBe(1);
    expect(initialHlsLevel("720p", [0, 0])).toBe(-1);
  });
});
