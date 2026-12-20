import { describe, expect, it } from "vitest";
import { differentWebBuild, isHomeHash, parseReloadAttempt } from "./webAutoUpdate";
const old = "dpl_testBuild111";
const next = "dpl_testBuild222";

describe("web auto-update", () => {
  it("uses the build identity even when the visible version is unchanged", () => {
    expect(differentWebBuild(old, { id: next, label: "v1.0.9" })).toBe(next);
    expect(differentWebBuild(old, { id: old, label: "v1.0.10" })).toBeNull();
    expect(differentWebBuild(old, { id: "a".repeat(40) })).toBe("a".repeat(40));
  });

  it("ignores malformed or missing manifests", () => {
    for (const data of [null, [], {}, { id: "" }, { id: 25 }, { id: "<html>" }]) {
      expect(differentWebBuild(old, data)).toBeNull();
    }
  });

  it("only allows reloading the homepage, not a player, room, or settings", () => {
    for (const hash of ["", "#", "#/", "#/?previewChristmas=1"]) expect(isHomeHash(hash)).toBe(true);
    for (const hash of ["#/xem-phim/conan", "#/xem-chung", "#/xem-chung/room", "#/cai-dat"]) {
      expect(isHomeHash(hash)).toBe(false);
    }
  });

  it("validates the one-attempt guard for a stale deployment", () => {
    expect(parseReloadAttempt(JSON.stringify({ from: old, to: next }))).toEqual({ from: old, to: next });
    for (const value of [null, "{", '[]', '{"from":3}', '{"from":"x","to":"y"}']) {
      expect(parseReloadAttempt(value)).toBeNull();
    }
  });
});
