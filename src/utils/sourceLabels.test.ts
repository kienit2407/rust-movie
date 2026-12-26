import { describe, expect, it } from "vitest";
import { parseSourceLabels } from "./sourceLabels";

describe("Watch source chips", () => {
  it("identifies subtitle, narration, and dub without replacing the supplier label", () => {
    expect(parseSourceLabels(["[Vietsub #2]", "Phụ đề", "Thuyết minh", "Lồng tiếng", "VIP A"])).toEqual([
      { label: "Vietsub #2", kind: "subtitle" },
      { label: "Phụ đề", kind: "subtitle" },
      { label: "Thuyết minh", kind: "narrated" },
      { label: "Lồng tiếng", kind: "dubbed" },
      { label: "VIP A", kind: "generic" },
    ]);
  });
  it("keeps duplicate and missing labels selectable by distinct names", () => {
    expect(parseSourceLabels(["Vietsub", "[Vietsub]", " "]).map((source) => source.label))
      .toEqual(["Vietsub · 1", "Vietsub · 2", "Nguồn 3"]);
  });
});
