import { describe, expect, it } from "vitest";
import { catalogAudio, catalogEpisode } from "./catalogBadges";

describe("catalog badges", () => {
  it("shows only recorded formats, all once in the same order", () => {
    expect(catalogAudio("LỒNG TIẾNG + Viet Sub / THUYẾT-MINH + Vietsub").map(x => x.label))
      .toEqual(["Phụ đề (Vietsub)", "Lồng tiếng", "Thuyết minh"]);
    expect(catalogAudio("Phụ đề")).toEqual([{ kind: "vietsub", label: "Phụ đề (Vietsub)", short: "PĐ" }]);
    expect(catalogAudio("Tiếng Anh | Bản gốc")).toEqual([]);
    expect(catalogAudio("")).toEqual([]);
    expect(catalogAudio("Subtitle").map(x => x.short)).toEqual(["PĐ"]);
  });
  it("shows the current episode, including catalogue completion formats", () => {
    expect(catalogEpisode("Tập 006/12", "series")).toBe("Tập 06");
    expect(catalogEpisode("hoàn tất (24/24)", "series")).toBe("Tập 24");
    expect(catalogEpisode("EP. 62 cuối")).toBe("Tập 62");
    expect(catalogEpisode(101)).toBe("Tập 101");
  });
  it("never surfaces Full, trailers or guessed numbers for a standalone", () => {
    expect(catalogEpisode("Full", "single")).toBe("");
    expect(catalogEpisode("[Full (1/1)]")).toBe("");
    expect(catalogEpisode("Tập 1", "single")).toBe("");
    expect(catalogEpisode("Trailer", "series")).toBe("");
    expect(catalogEpisode("Hoàn tất", "series")).toBe("");
  });
});
