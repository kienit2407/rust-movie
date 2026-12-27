import { afterEach, describe, expect, it, vi } from "vitest";
import { createRequestCache } from "./requestCache";

afterEach(() => vi.useRealTimers());

describe("navigation request cache", () => {
  it("shares in-flight requests and short-lived results, then expires", async () => {
    vi.useFakeTimers();
    const load = vi.fn(async () => "data");
    const cached = createRequestCache<string>(2, 100);
    const first = cached("a", load);
    expect(cached("a", load)).toBe(first);
    await first;
    expect(await cached("a", load)).toBe("data");
    expect(load).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(101);
    await cached("a", load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("evicts oldest entries and rejects reuse of sensitive results", async () => {
    const cached = createRequestCache<string>(2, 1000, value => value !== "signed");
    const load = vi.fn(async () => "data");
    await cached("a", load);
    await cached("b", load);
    await cached("c", load);
    await cached("a", load);
    expect(load).toHaveBeenCalledTimes(4);
    const signed = vi.fn(async () => "signed");
    await cached("token", signed);
    await cached("token", signed);
    expect(signed).toHaveBeenCalledTimes(2);
  });

  it("fresh requests bypass cached data and an older in-flight result cannot overwrite", async () => {
    const cached = createRequestCache<string>(2, 1000);
    let resolve!: (value: string) => void;
    const first = cached("a", () => new Promise<string>(done => { resolve = done; }));
    await cached("a", async () => "fresh", true);
    resolve("stale");
    await first;
    expect(await cached("a", async () => "unexpected")).toBe("fresh");
  });

  it("does not retain failed requests", async () => {
    const cached = createRequestCache<string>(2, 1000);
    const load = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce("ok");
    await expect(cached("a", load)).rejects.toThrow("offline");
    await expect(cached("a", load)).resolves.toBe("ok");
  });
});
