import { describe, expect, it } from "vitest";
import { sourceSwitchPosition } from "./sourceSwitchPosition";

describe("same-film source switch playhead", () => {
  it("uses the exact live timestamp instead of older persisted history", () => {
    expect(sourceSwitchPosition({readyState: 4, currentTime: 35.75}, 30_000)).toBe(35_750);
  });
  it("keeps the pending timestamp while a new source is loading", () => {
    expect(sourceSwitchPosition({readyState: 0, currentTime: 0}, 35_750)).toBe(35_750);
    expect(sourceSwitchPosition(null, 35_750)).toBe(35_750);
  });
  it("allows an intentional seek to zero, and rejects invalid values", () => {
    expect(sourceSwitchPosition({readyState: 4, currentTime: 0}, 35_750)).toBe(0);
    expect(sourceSwitchPosition({readyState: 1, currentTime: NaN}, NaN)).toBe(0);
  });
});
