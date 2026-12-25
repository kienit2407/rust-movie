// A new source may be attached to the same media element after an episode ends.
// Metadata is not a promise that playback can start; retry only interrupted starts.
export function startPlaybackWhenReady(video: HTMLMediaElement): () => void {
  let active = true;
  let metadataReady = false;
  let pending = false;
  let attempts = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let metadataFallback: ReturnType<typeof setTimeout> | undefined;

  const stop = () => {
    active = false;
    if (retry !== undefined) clearTimeout(retry);
    if (metadataFallback !== undefined) clearTimeout(metadataFallback);
    video.removeEventListener("loadedmetadata", onMetadata);
    video.removeEventListener("canplay", onReady);
    video.removeEventListener("seeked", onReady);
    video.removeEventListener("playing", onPlaying);
    video.removeEventListener("error", stop);
  };
  const onMetadata = () => {
    metadataReady = true;
    if (metadataFallback !== undefined) clearTimeout(metadataFallback);
    // Native HLS may stop preloading at metadata until play() requests data.
    metadataFallback = setTimeout(() => {
      metadataFallback = undefined;
      attempt(true);
    }, 500);
  };
  const onReady = () => attempt(false);
  const onPlaying = () => { if (metadataReady) stop(); };

  function attempt(allowMetadata: boolean) {
    if (!active || !metadataReady || pending || retry !== undefined || !video.paused) return;
    if (video.readyState < (allowMetadata ? video.HAVE_METADATA : video.HAVE_FUTURE_DATA) ||
        (!allowMetadata && video.seeking)) return;
    if (metadataFallback !== undefined) {
      clearTimeout(metadataFallback);
      metadataFallback = undefined;
    }
    pending = true;
    attempts++;
    void video.play().then(stop, (error: unknown) => {
      pending = false;
      if (!active) return;
      const name = error && typeof error === "object" && "name" in error ? error.name : "";
      // Browser policy must be respected; a genuine denial needs a user gesture.
      if ((name !== "AbortError" && name !== "InvalidStateError") || attempts >= 3) {
        stop();
        return;
      }
      retry = setTimeout(() => {
        retry = undefined;
        attempt(true);
      }, attempts * 200);
    });
  }

  video.addEventListener("loadedmetadata", onMetadata);
  video.addEventListener("canplay", onReady);
  video.addEventListener("seeked", onReady);
  video.addEventListener("playing", onPlaying);
  video.addEventListener("error", stop);
  return stop;
}
