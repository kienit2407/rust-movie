import { describe, expect, it } from "vitest";
import { episodeGroups, episodeNumber, findEpisodeByNumber } from "./episodeGroups";

describe("watch episode groups", () => {
  it("looks up episode numbers from labels, not array position", () => {
    const labels = ["Tập 49", "050", "Tập 51", "Giới thiệu", "062", "Tập 107 cuối"];
    expect(episodeGroups(labels)).toEqual([
      { key: "1", label: "1–50", indexes: [0, 1] },
      { key: "51", label: "51–100", indexes: [2, 4] },
      { key: "101", label: "101–150", indexes: [5] },
      { key: "specials", label: "Tập khác", indexes: [3] },
    ]);
    expect(findEpisodeByNumber(labels, "062")).toBe(4);
    expect(findEpisodeByNumber(labels, "51")).toBe(2);
  });
  it("does not infer numbers from arbitrary labels or jump on malformed input", () => {
    const labels = ["Tập 1", "Tập 62", "Full"];
    for (const query of ["", "0", "63", "62x", "2.1", "9007199254740992"]) expect(findEpisodeByNumber(labels, query)).toBe(-1);
    expect(episodeNumber("Special 62")).toBeNull();
    expect(findEpisodeByNumber(labels, " 62 ")).toBe(1);
  });
});
