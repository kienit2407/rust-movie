import { useLayoutEffect, useRef, type CSSProperties } from "react";
import "../styles/video-ambient.css";

type Props = {
  video: HTMLVideoElement | null;
  enabled: boolean;
  strength: number;
  spread: number;
  blur: number;
  onReadyChange: (ready: boolean) => void;
};

const SIZE = { width: 40, height: 24 };
const PAD_X = 16, PAD_Y = 9;
const OUT = { width: SIZE.width + PAD_X * 2, height: SIZE.height + PAD_Y * 2 };
const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value));
const percent = (value: number) => clamp(value, 100) / 100;

// Extend the edge pixels outward in their original order. Precompute the tiny
// rectangular projection once; playback only updates its RGB channels.
const projection = Array.from({ length: OUT.width * OUT.height }, (_, i) => {
  const x = i % OUT.width - PAD_X, y = Math.floor(i / OUT.width) - PAD_Y;
  const sx = clamp(x, SIZE.width - 1), sy = clamp(y, SIZE.height - 1);
  const distance = Math.hypot((x - sx) / (PAD_X - 1), (y - sy) / (PAD_Y - 1));
  return { source: (sy * SIZE.width + sx) * 4, distance };
});

export function VideoAmbient({ video, enabled, strength, spread, blur, onReadyChange }: Props) {
  const backdrop = useRef<HTMLDivElement>(null);
  const projector = useRef<HTMLCanvasElement>(null);
  const updateReach = useRef<(value: number) => void>(() => undefined);
  const reach = .32 + .68 * percent(spread);

  useLayoutEffect(() => {
    const layer = backdrop.current;
    const output = projector.current;
    if (!layer || !output || !video || !enabled) {
      onReadyChange(false);
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = SIZE.width;
    canvas.height = SIZE.height;
    const ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
    onReadyChange(false);
    const out = output.getContext("2d");
    if (!ctx || !out) return;
    const rendered = out.createImageData(OUT.width, OUT.height);
    let positioned = false;
    let hasFrame = false;
    function feather(value: number) {
      for (let i = 0; i < projection.length; i++) {
        const fade = 1 - clamp(projection[i].distance / value, 1);
        rendered.data[i * 4 + 3] = Math.round(255 * fade * fade * (3 - 2 * fade));
      }
      if (hasFrame) out?.putImageData(rendered, 0, 0);
    }
    updateReach.current = feather;
    function position() {
      if (!video || !layer) return;
      const frame = video.getBoundingClientRect();
      const host = layer.getBoundingClientRect();
      if (!frame.width || !frame.height) return;
      layer.style.setProperty("--video-frame-x", `${frame.left - host.left}px`);
      layer.style.setProperty("--video-frame-y", `${frame.top - host.top}px`);
      layer.style.setProperty("--video-frame-w", `${frame.width}px`);
      layer.style.setProperty("--video-frame-h", `${frame.height}px`);
      positioned = true;
    }

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mobile = window.matchMedia("(pointer: coarse)");
    const stage = video.closest("[data-theater]");
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    const player = video as HTMLVideoElement & { webkitDisplayingFullscreen?: boolean };
    let disposed = false;
    let timer: number | undefined;
    let lastTime = -1;
    let ready = false;
    let blocked = false;
    let onScreen = typeof IntersectionObserver === "undefined";
    function active() {
      return !disposed && !document.hidden && onScreen && video?.isConnected && !doc.fullscreenElement &&
        !doc.webkitFullscreenElement && !player.webkitDisplayingFullscreen &&
        !stage?.hasAttribute("data-history-gesture-ignore") &&
        !stage?.matches('[data-player-mode="landscape"], [data-player-mode="mini"]');
    }
    function stop() { window.clearTimeout(timer); timer = undefined; }
    function unset() {
      layer?.removeAttribute("data-video-ambient-ready");
      if (ready) onReadyChange(false);
      ready = false;
    }
    function reset() {
      stop();
      unset();
      blocked = false;
      lastTime = -1;
      hasFrame = false;
      // Clears the old pixels and resets origin-clean state for the next source.
      canvas.width = SIZE.width;
    }
    function sample(atSeek = false) {
      if (!video || !ctx || !active() || blocked || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
          video.seeking || !video.videoWidth || !video.videoHeight || (!atSeek && lastTime === video.currentTime)) return;
      try {
        const source = new URL(video.currentSrc, window.location.href);
        // Native cross-origin HTTP media without CORS mode can play, but may
        // not be sampled. Skip it before touching the canvas on source changes.
        if ((source.protocol === "https:" || source.protocol === "http:") &&
            source.origin !== window.location.origin && video.crossOrigin === null) {
          blocked = true;
          unset();
          return;
        }
        ctx.drawImage(video, 0, 0, SIZE.width, SIZE.height);
        const frame = ctx.getImageData(0, 0, SIZE.width, SIZE.height).data;
        for (let i = 0; i < projection.length; i++) {
          const { source } = projection[i];
          const target = i * 4;
          for (let channel = 0; channel < 3; channel++) {
            rendered.data[target + channel] = ready && !atSeek
              ? rendered.data[target + channel] * .34 + frame[source + channel] * .66
              : frame[source + channel];
          }
        }
        hasFrame = true;
        out?.putImageData(rendered, 0, 0);
        if (!positioned) position();
        lastTime = video.currentTime;
        if (!ready) {
          ready = true;
          layer?.setAttribute("data-video-ambient-ready", "");
          onReadyChange(true);
        }
      } catch {
        // Cross-origin media/tainted canvases (or unsupported media) keep the normal poster.
        blocked = true;
        unset();
      }
    }
    function run() {
      stop();
      if (!video || !active() || blocked) return;
      if (!ready || !reduced.matches) sample();
      if (!reduced.matches && !blocked && !video.paused && !video.ended &&
          video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
        timer = window.setTimeout(run, mobile.matches ? 250 : 167);
      }
    }
    const seeked = () => { sample(true); run(); };
    const settled = ["pause", "ended", "waiting", "seeking", "webkitbeginfullscreen"];
    const resumed = ["loadeddata", "canplay", "playing", "webkitendfullscreen"];
    const cleared = ["emptied", "loadstart", "error"];
    for (const event of settled) video.addEventListener(event, stop);
    for (const event of resumed) video.addEventListener(event, run);
    for (const event of cleared) video.addEventListener(event, reset);
    video.addEventListener("seeked", seeked);
    document.addEventListener("visibilitychange", run);
    document.addEventListener("fullscreenchange", run);
    document.addEventListener("webkitfullscreenchange", run);
    reduced.addEventListener("change", run);

    const visibility = typeof IntersectionObserver === "undefined" ? undefined : new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting && entry.intersectionRatio >= .02;
      run();
    }, { threshold: .02 });
    visibility?.observe(video);
    const geometry = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(position);
    geometry?.observe(video);
    if (layer.parentElement) geometry?.observe(layer.parentElement);
    window.addEventListener("resize", position);
    const stageMode = stage && new MutationObserver(() => { position(); run(); });
    if (stage && stageMode) stageMode.observe(stage, {
      attributes: true, attributeFilter: ["data-history-gesture-ignore", "data-player-mode", "data-theater"],
    });
    run();

    return () => {
      disposed = true;
      updateReach.current = () => undefined;
      stop();
      visibility?.disconnect();
      geometry?.disconnect();
      window.removeEventListener("resize", position);
      stageMode?.disconnect();
      for (const event of settled) video.removeEventListener(event, stop);
      for (const event of resumed) video.removeEventListener(event, run);
      for (const event of cleared) video.removeEventListener(event, reset);
      video.removeEventListener("seeked", seeked);
      document.removeEventListener("visibilitychange", run);
      document.removeEventListener("fullscreenchange", run);
      document.removeEventListener("webkitfullscreenchange", run);
      reduced.removeEventListener("change", run);
      canvas.width = 0;
      unset();
    };
  }, [video, enabled, onReadyChange]);

  useLayoutEffect(() => { updateReach.current(reach); }, [video, enabled, onReadyChange, reach]);

  if (!enabled || !video) return null;
  return <div ref={backdrop} className="video-ambient" aria-hidden style={{
    "--video-light-power": .9 * percent(strength),
    "--video-field-x": PAD_X / SIZE.width,
    "--video-field-y": PAD_Y / SIZE.height,
    "--video-light-blur": `${3 + 25 * percent(blur)}px`,
  } as CSSProperties}>
    <canvas ref={projector} width={OUT.width} height={OUT.height} />
  </div>;
}
