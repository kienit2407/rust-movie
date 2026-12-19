import { describe, expect, it } from "vitest";
import { createHistoryGesture } from "./historyGesture";

describe("macOS WebView history wheel fallback", () => {
  it("recognizes an accumulated negative burst, not a single delta", () => {
    const gesture = createHistoryGesture();
    expect([0, 20, 40, 58].map(time => gesture({ time, x: -20, y: 2 }))).toEqual([null, null, null, -1]);
  });

  it("moves once during momentum and allows a later swipe forward", () => {
    const gesture = createHistoryGesture();
    expect([0, 20, 40, 60, 80, 100].map(time => gesture({ time, x: -28, y: 1 }))).toEqual([null, null, -1, null, null, null]);
    expect([400, 420, 440].map(time => gesture({ time, x: 30, y: 4 }))).toEqual([null, null, 1]);
  });

  it("does not turn vertical scroll tails or reversal jitter into navigation", () => {
    const vertical = createHistoryGesture();
    expect(vertical({ time: 0, x: 4, y: 32 })).toBeNull();
    expect([20, 40, 60].map(time => vertical({ time, x: 30, y: 1 }))).toEqual([null, null, null]);
    const jitter = createHistoryGesture();
    expect([35, -30, 40, -36, 32, -30].map((x, i) => jitter({ time: i * 20, x, y: 2 }))).toEqual(Array(6).fill(null));
  });

  it("does not navigate during or after leaving a consumer in the same burst", () => {
    const gesture = createHistoryGesture();
    expect(gesture({ time: 0, x: -25, y: 0, blocked: true })).toBeNull();
    expect([20, 40, 60].map(time => gesture({ time, x: -28, y: 0 }))).toEqual([null, null, null]);
  });

  it("ignores an isolated horizontal wheel notch", () => {
    expect(createHistoryGesture()({ time: 0, x: 200, y: 0 })).toBeNull();
  });
});
