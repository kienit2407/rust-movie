/** Snapshot the live playhead, not the throttled history entry.
 * When a source is still loading, keep the pending resume position from the trail. */
export function sourceSwitchPosition(
  video: Pick<HTMLMediaElement, "readyState" | "currentTime"> | null | undefined,
  pendingMs: number,
): number {
  if (video && video.readyState >= 1 && Number.isFinite(video.currentTime) && video.currentTime >= 0) {
    return video.currentTime * 1000;
  }
  return Number.isFinite(pendingMs) && pendingMs > 0 ? pendingMs : 0;
}
