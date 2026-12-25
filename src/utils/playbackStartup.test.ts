import { afterEach, describe, expect, it, vi } from "vitest";
import { startPlaybackWhenReady } from "./playbackStartup";

class TestMedia extends EventTarget {
  readonly HAVE_METADATA = 1;
  readonly HAVE_FUTURE_DATA = 3;
  readyState = 0;
  seeking = false;
  paused = true;
  play = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  metadata() { this.readyState = 1; this.dispatchEvent(new Event("loadedmetadata")); }
  ready() { this.readyState = 4; this.dispatchEvent(new Event("canplay")); }
  seeked() { this.seeking = false; this.dispatchEvent(new Event("seeked")); }
  start() { return startPlaybackWhenReady(this as unknown as HTMLMediaElement); }
}

afterEach(() => vi.useRealTimers());

describe("startup playback for a new episode or source", () => {
  it("waits for the new source and any resume seek before playing", async () => {
    const video = new TestMedia();
    video.start();
    video.ready(); // stale event from old source
    expect(video.play).not.toHaveBeenCalled();
    video.metadata();
    video.seeking = true;
    video.ready();
    expect(video.play).not.toHaveBeenCalled();
    video.seeked();
    expect(video.play).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    video.ready();
    expect(video.play).toHaveBeenCalledTimes(1);
  });
  it("starts native HLS when preload stops at metadata", async () => {
    vi.useFakeTimers();
    const video = new TestMedia();
    video.start(); video.metadata();
    await vi.advanceTimersByTimeAsync(499);
    expect(video.play).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(video.play).toHaveBeenCalledTimes(1);
    video.ready();
    expect(video.play).toHaveBeenCalledTimes(1);
  });
  it("retries a transient AbortError and then stops after successful playback", async () => {
    vi.useFakeTimers();
    const video = new TestMedia();
    video.play.mockRejectedValueOnce(new DOMException("interrupted", "AbortError"));
    video.start(); video.metadata(); video.ready();
    await vi.advanceTimersByTimeAsync(210);
    expect(video.play).toHaveBeenCalledTimes(2);
    video.ready(); // a later buffer event must not restart a manual pause
    await vi.advanceTimersByTimeAsync(2000);
    expect(video.play).toHaveBeenCalledTimes(2);
  });
  it("limits repeated interruptions to three attempts", async () => {
    vi.useFakeTimers();
    const video = new TestMedia();
    video.play.mockRejectedValue(new DOMException("interrupted", "AbortError"));
    video.start(); video.metadata(); video.ready();
    await vi.advanceTimersByTimeAsync(2000);
    video.ready();
    expect(video.play).toHaveBeenCalledTimes(3);
  });
  it("does not retry genuine autoplay-policy denial", async () => {
    vi.useFakeTimers();
    const video = new TestMedia();
    video.play.mockRejectedValueOnce(new DOMException("blocked", "NotAllowedError"));
    video.start(); video.metadata(); video.ready();
    await vi.advanceTimersByTimeAsync(2000);
    video.ready();
    expect(video.play).toHaveBeenCalledTimes(1);
  });
  it("cancels queued recovery when the user pauses or the source changes", async () => {
    vi.useFakeTimers();
    const video = new TestMedia();
    video.play.mockRejectedValueOnce(new DOMException("interrupted", "AbortError"));
    const stop = video.start(); video.metadata(); video.ready();
    await vi.advanceTimersByTimeAsync(50);
    stop();
    await vi.advanceTimersByTimeAsync(2000);
    video.ready();
    expect(video.play).toHaveBeenCalledTimes(1);
  });
  it("ignores a late rejection belonging to a previous source", async () => {
    vi.useFakeTimers();
    const video = new TestMedia();
    let rejectOld!: (error: Error) => void;
    video.play.mockImplementationOnce(() => new Promise((_, reject) => { rejectOld = reject; }));
    const stop = video.start(); video.metadata(); video.ready();
    stop();
    video.start(); video.metadata(); video.ready();
    rejectOld(new DOMException("old source", "AbortError"));
    await vi.advanceTimersByTimeAsync(2000);
    expect(video.play).toHaveBeenCalledTimes(2);
  });
});
