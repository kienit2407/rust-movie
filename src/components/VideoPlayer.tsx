import { useCallback, useEffect, useRef, useState } from "react";
import Hls, { type Level } from "hls.js";
import { motion, AnimatePresence } from "motion/react";
import { X } from "lucide-react";
import Icon from "./Icon";
import { useApp } from "../context/AppContext";
import { useI18n } from "../i18n";
import { formatDurationMs, buildFallbackEmbedUrl } from "../utils/format";

export interface VideoPlayerProps {
  m3u8Url: string;
  embedUrl: string;
  posterUrl?: string;
  title: string;
  episodeLabel: string;
  initialPositionMs?: number;
  hasNextEpisode: boolean;
  onNextEpisode: () => void;
  hasPrevEpisode?: boolean;
  onPrevEpisode?: () => void;
  showBack?: boolean;
  backEnabled?: boolean;
  onBack?: () => void;
  onProgress?: (positionMs: number, durationMs: number) => void;
}

interface Quality { label: string; index: number }
interface Osd { id: number; text: string; side: "left" | "right" | "center" }

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
const SKIP_BACK_SEC = 15;
const SKIP_FWD_SEC = 15;
const KEY_SEEK_SEC = 5;
const TAP_SEEK_SEC = 15;
const DOUBLE_TAP_MS = 280;
const UI_HIDE_MS = 3000;

type OrientationLock = ScreenOrientation & { lock?: (o: string) => Promise<void> };

export default function VideoPlayer(props: VideoPlayerProps) {
  const { m3u8Url, embedUrl, posterUrl, title, episodeLabel, initialPositionMs, hasNextEpisode, onNextEpisode, hasPrevEpisode, onPrevEpisode, showBack, backEnabled, onBack, onProgress } = props;
  const { settings } = useApp();
  const { t } = useI18n();

  const videoRef = useRef<HTMLVideoElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const hideTimer = useRef<number | null>(null);
  const progressTimer = useRef<number | null>(null);
  const seekedRef = useRef(false);
  const osdId = useRef(0);
  const scrubbingRef = useRef(false);
  const menuOpenRef = useRef<"none" | "quality" | "speed">("none");
  const uiVisibleRef = useRef(true);
  const touchWasHiddenRef = useRef(false);
  const lastTouchRef = useRef(0);
  const lastTapRef = useRef(0);
  const tapTimer = useRef<number | null>(null);

  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [bufferedPct, setBufferedPct] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [uiVisible, setUiVisible] = useState(true);
  const [qualities, setQualities] = useState<Quality[]>([]);
  const [currentLevel, setCurrentLevel] = useState(-1);
  const [speed, setSpeed] = useState(1);
  const [menuOpen, setMenuOpen] = useState<"none" | "quality" | "speed">("none");
  const [useEmbed, setUseEmbed] = useState(false);
  const [osd, setOsd] = useState<Osd | null>(null);
  const [scrubPreview, setScrubPreview] = useState<{ pct: number; ms: number } | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [buffering, setBuffering] = useState(false);

  useEffect(() => { menuOpenRef.current = menuOpen; }, [menuOpen]);
  useEffect(() => { uiVisibleRef.current = uiVisible; }, [uiVisible]);

  const showOsd = useCallback((text: string, side: Osd["side"] = "center") => {
    osdId.current += 1;
    setOsd({ id: osdId.current, text, side });
  }, []);

  useEffect(() => {
    if (!osd) return;
    const id = window.setTimeout(() => setOsd(null), 900);
    return () => window.clearTimeout(id);
  }, [osd]);

  // Attach source: hls.js when supported, native HLS on WebKit, iframe fallback.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || useEmbed) return;
    setLoading(true);
    seekedRef.current = false;
    if (Hls.isSupported()) {
      const hls = new Hls({ autoStartLoad: true });
      hlsRef.current = hls;
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        setQualities(data.levels.map((l: Level, i: number) => ({ label: l.height ? `${l.height}p` : `${Math.round(l.bitrate / 1000)}k`, index: i })));
      });
      hls.on(Hls.Events.LEVEL_SWITCHED, (_evt, data) => setCurrentLevel(hls.currentLevel ?? data.level));
      hls.on(Hls.Events.ERROR, (_evt, data) => { if (data.fatal) setUseEmbed(true); });
      hls.loadSource(m3u8Url);
      return () => { hls.destroy(); hlsRef.current = null; };
    }
    video.src = m3u8Url;
    return () => { video.removeAttribute("src"); video.load(); };
  }, [m3u8Url, useEmbed]);

  // Progress reporting + seek to initial position.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || useEmbed) return;
    const report = () => onProgress?.(video.currentTime * 1000, video.duration * 1000);
    const onMeta = () => {
      setDurationMs(video.duration * 1000);
      setLoading(false);
      if (!seekedRef.current && initialPositionMs && initialPositionMs > 3000 && Number.isFinite(video.duration)) {
        seekedRef.current = true;
        video.currentTime = initialPositionMs / 1000;
      }
      // Auto-play once the source is ready (episode switch, first load).
      if (video.paused) void video.play().catch(() => undefined);
    };
    const onTime = () => {
      setPositionMs(video.currentTime * 1000);
      const b = video.buffered;
      if (b.length > 0 && Number.isFinite(video.duration) && video.duration > 0) {
        setBufferedPct(Math.min(1, b.end(b.length - 1) / video.duration));
      }
    };
    const onWaiting = () => setBuffering(true);
    const onPlaying = () => setBuffering(false);
    const onCanPlay = () => setBuffering(false);
    video.addEventListener("loadedmetadata", onMeta);
    video.addEventListener("timeupdate", onTime);
    video.addEventListener("pause", report);
    video.addEventListener("waiting", onWaiting);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("canplay", onCanPlay);
    progressTimer.current = window.setInterval(report, 10_000);
    return () => {
      video.removeEventListener("loadedmetadata", onMeta);
      video.removeEventListener("timeupdate", onTime);
      video.removeEventListener("pause", report);
      video.removeEventListener("waiting", onWaiting);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("canplay", onCanPlay);
      if (progressTimer.current) window.clearInterval(progressTimer.current);
      // Only report if the media is still valid: hls.destroy() (running in the
      // attach effect's cleanup) resets currentTime to 0, which would otherwise
      // overwrite the saved position with 0 on unmount.
      if (video.currentTime > 0 && Number.isFinite(video.duration) && video.duration > 0) report();
    };
  }, [useEmbed, m3u8Url, initialPositionMs, onProgress]);

  // Control-bar auto-hide: never while paused, scrubbing, or a menu is open.
  const pokeUi = useCallback(() => {
    setUiVisible(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      const v = videoRef.current;
      if (!v || scrubbingRef.current || menuOpenRef.current !== "none") return;
      if (!v.paused) setUiVisible(false);
    }, UI_HIDE_MS);
  }, []);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play().catch(() => undefined);
    else video.pause();
    pokeUi();
  }, [pokeUi]);

  const seekBy = useCallback((deltaSec: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.max(0, Math.min(video.duration || Infinity, video.currentTime + deltaSec));
    showOsd(`${deltaSec > 0 ? "+" : ""}${deltaSec}s`, deltaSec > 0 ? "right" : "left");
    pokeUi();
  }, [pokeUi, showOsd]);

  const changeVolume = useCallback((delta: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = Math.max(0, Math.min(1, video.volume + delta));
    video.muted = video.volume === 0;
    setVolume(video.volume);
    setMuted(video.muted);
    showOsd(`${Math.round(video.volume * 100)}%`);
    pokeUi();
  }, [pokeUi, showOsd]);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setMuted(video.muted);
    showOsd(video.muted ? t("player.muted") : `${Math.round(video.volume * 100)}%`);
  }, [showOsd, t]);

  // Orientation helpers — lock to landscape on mobile fullscreen, never throw.
  const lockLandscape = useCallback(() => {
    try {
      const o = screen.orientation as OrientationLock | undefined;
      void o?.lock?.("landscape")?.catch(() => undefined);
    } catch { /* unsupported (iOS Safari) — native video fullscreen rotates anyway */ }
  }, []);
  const unlockOrientation = useCallback(() => {
    try {
      const o = screen.orientation as OrientationLock | undefined;
      o?.unlock?.();
    } catch { /* noop */ }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const video = videoRef.current as
      | (HTMLVideoElement & {
          webkitEnterFullscreen?: () => void;
          webkitExitFullscreen?: () => void;
          webkitDisplayingFullscreen?: boolean;
        })
      | null;
    const theater = (video?.closest("[data-theater]") as
      | (HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void })
      | null) ?? null;
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };

    const isFs = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement || video?.webkitDisplayingFullscreen);

    if (isFs) {
      try {
        if (doc.fullscreenElement && doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        } else if (video?.webkitExitFullscreen) {
          video.webkitExitFullscreen();
        }
      } catch {
        // ignore exit error
      }
      unlockOrientation();
      setFullscreen(false);
      return;
    }

    // 1. Standard Fullscreen API on theater container (Desktop & Android Chrome)
    if (theater?.requestFullscreen) {
      try {
        await theater.requestFullscreen();
        lockLandscape();
        return;
      } catch {
        // Fall through to WebKit / iOS native fullscreen
      }
    }
    if (theater?.webkitRequestFullscreen) {
      try {
        await theater.webkitRequestFullscreen();
        lockLandscape();
        return;
      } catch {
        // Fall through to iOS video native fullscreen
      }
    }
    // 2. iOS Safari / iOS Chrome native video fullscreen
    if (video?.webkitEnterFullscreen) {
      try {
        video.webkitEnterFullscreen();
        setFullscreen(true);
        return;
      } catch {
        // Fall through to pseudo-fullscreen
      }
    }
    // 3. Last resort: CSS pseudo-fullscreen overlay
    setFullscreen((v) => !v);
  }, [lockLandscape, unlockOrientation]);

  const togglePip = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await video.requestPictureInPicture();
    } catch { /* unsupported */ }
  }, []);

  useEffect(() => {
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    const video = videoRef.current;
    const onFs = () => {
      const fs = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
      setFullscreen(fs);
      if (!fs) unlockOrientation();
    };
    const onWebkitBegin = () => setFullscreen(true);
    const onWebkitEnd = () => { setFullscreen(false); unlockOrientation(); };
    document.addEventListener("fullscreenchange", onFs);
    document.addEventListener("webkitfullscreenchange", onFs);
    video?.addEventListener("webkitbeginfullscreen", onWebkitBegin);
    video?.addEventListener("webkitendfullscreen", onWebkitEnd);
    return () => {
      document.removeEventListener("fullscreenchange", onFs);
      document.removeEventListener("webkitfullscreenchange", onFs);
      video?.removeEventListener("webkitbeginfullscreen", onWebkitBegin);
      video?.removeEventListener("webkitendfullscreen", onWebkitEnd);
    };
  }, [unlockOrientation]);

  // Keyboard shortcuts (desktop).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      switch (e.key.toLowerCase()) {
        case " ": case "k": e.preventDefault(); togglePlay(); break;
        case "arrowleft": e.preventDefault(); seekBy(-KEY_SEEK_SEC); break;
        case "arrowright": e.preventDefault(); seekBy(KEY_SEEK_SEC); break;
        case "j": seekBy(-TAP_SEEK_SEC); break;
        case "l": seekBy(TAP_SEEK_SEC); break;
        case "arrowup": e.preventDefault(); changeVolume(0.05); break;
        case "arrowdown": e.preventDefault(); changeVolume(-0.05); break;
        case "m": toggleMute(); break;
        case "f": void toggleFullscreen(); break;
        case "p": void togglePip(); break;
        case "n": if (hasNextEpisode) onNextEpisode(); break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePlay, seekBy, changeVolume, toggleMute, toggleFullscreen, togglePip, hasNextEpisode, onNextEpisode]);

  // Auto-next countdown.
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) { setCountdown(null); onNextEpisode(); return; }
    const id = window.setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [countdown, onNextEpisode]);

  const applyLevel = (index: number) => {
    if (hlsRef.current) hlsRef.current.currentLevel = index;
    setCurrentLevel(index);
    setMenuOpen("none");
  };

  const applySpeed = (s: number) => {
    if (videoRef.current) videoRef.current.playbackRate = s;
    setSpeed(s);
    setMenuOpen("none");
  };

  const scrub = (clientX: number, track: HTMLElement | null) => {
    const video = videoRef.current;
    if (!video || !track || !Number.isFinite(video.duration)) return null;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    video.currentTime = ratio * video.duration;
    setPositionMs(ratio * video.duration * 1000);
    return { pct: ratio, ms: ratio * video.duration * 1000 };
  };

  // Seekbar pointer drag (mouse + touch), 44px-tall touch target, time preview.
  const onSeekPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const track = e.currentTarget.querySelector("[data-seek-track]") as HTMLElement | null;
    if (!track) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    scrubbingRef.current = true;
    const first = scrub(e.clientX, track);
    if (first) setScrubPreview(first);
    const move = (ev: PointerEvent) => {
      const p = scrub(ev.clientX, track);
      if (p) setScrubPreview(p);
    };
    const up = () => {
      scrubbingRef.current = false;
      setScrubPreview(null);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      pokeUi();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  // --- Touch vs mouse interaction on the video surface ---------------------
  // Mouse: click = play/pause, double-click = fullscreen.
  // Touch: double tap left (<40%) / right (>60%) = seek ±10s, repeated taps in
  //        the same direction within 800ms stack up (10s, 20s, 30s…) like
  //        YouTube; center zone does nothing (play/pause only via buttons).
  const lastClickRef = useRef(0);
  const seekTapRef = useRef(0);
  const seekDirRef = useRef<"left" | "right" | null>(null);
  const seekCountRef = useRef(0);

  const seekTap = useCallback(
    (dir: "left" | "right") => {
      const now = Date.now();
      if (now - seekTapRef.current <= 800 && seekDirRef.current === dir) seekCountRef.current += 1;
      else {
        seekDirRef.current = dir;
        seekCountRef.current = 1;
      }
      seekTapRef.current = now;
      const secs = seekCountRef.current * TAP_SEEK_SEC;
      const video = videoRef.current;
      if (video) {
        video.currentTime = Math.max(0, Math.min(video.duration || Infinity, video.currentTime + (dir === "right" ? secs : -secs)));
      }
      showOsd(`${dir === "right" ? "+" : "-"}${secs}s`, dir);
      pokeUi();
    },
    [pokeUi, showOsd],
  );

  // Mouse: single click = play/pause; two clicks within 300ms = fullscreen
  // (the second click reverts the first toggle so play state is unchanged).
  const onSurfaceClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("[data-ctrl]")) return;
    // Ignore the synthetic click that follows a touch gesture.
    if (Date.now() - lastTouchRef.current < 700) return;
    const now = Date.now();
    if (now - lastClickRef.current < 300) {
      lastClickRef.current = 0;
      togglePlay(); // undo the first click's toggle
      void toggleFullscreen();
      return;
    }
    lastClickRef.current = now;
    togglePlay();
  };

  const onSurfaceTouchStart = () => {
    lastTouchRef.current = Date.now();
    // Remember visibility before pokeUi forces it back on, so the single-tap
    // handler below knows whether this tap should show or hide the controls.
    touchWasHiddenRef.current = !uiVisibleRef.current;
    pokeUi();
  };

  const onSurfaceTouchEnd = (e: React.TouchEvent) => {
    lastTouchRef.current = Date.now();
    if ((e.target as HTMLElement).closest("[data-ctrl]")) return;
    const wrap = wrapRef.current;
    if (!wrap) return;
    const now = Date.now();
    const x = e.changedTouches[0]?.clientX ?? 0;
    if (now - lastTapRef.current < DOUBLE_TAP_MS) {
      lastTapRef.current = 0;
      if (tapTimer.current) { window.clearTimeout(tapTimer.current); tapTimer.current = null; }
      const rect = wrap.getBoundingClientRect();
      const ratio = rect.width > 0 ? (x - rect.left) / rect.width : 0.5;
      if (ratio < 0.4) seekTap("left");
      else if (ratio > 0.6) seekTap("right");
      // Center zone: nothing (play/pause only via buttons), like YouTube.
    } else {
      lastTapRef.current = now;
      if (tapTimer.current) window.clearTimeout(tapTimer.current);
      tapTimer.current = window.setTimeout(() => {
        tapTimer.current = null;
        // UI was hidden before this tap → show it; otherwise hide it.
        setUiVisible(touchWasHiddenRef.current);
      }, DOUBLE_TAP_MS);
    }
  };

  const progress = durationMs > 0 ? positionMs / durationMs : 0;
  const ctrlBg = "bg-[#07080b]/85 backdrop-blur-md border border-white/10";

  if (useEmbed) {
    return (
      <div data-theater className="relative aspect-video w-full overflow-hidden rounded-xl bg-[#07080b]">
        <iframe src={buildFallbackEmbedUrl(embedUrl || m3u8Url)} title={title} allowFullScreen className="h-full w-full" />
        <button onClick={() => setUseEmbed(false)} className={`absolute right-3 top-3 rounded-lg px-3 py-1.5 text-xs text-white ${ctrlBg}`}>
          {t("player.hls")}
        </button>
      </div>
    );
  }

  return (
    <div
      ref={wrapRef}
      data-theater
      onClick={onSurfaceClick}
      onTouchStart={onSurfaceTouchStart}
      onTouchEnd={onSurfaceTouchEnd}
      className={
        fullscreen && !document.fullscreenElement
          ? "group fixed inset-0 z-50 flex items-center justify-center bg-black"
          : "group relative aspect-video w-full overflow-hidden rounded-xl bg-[#07080b]"
      }
    >
      <video
        ref={videoRef} poster={posterUrl} playsInline
        onPlay={() => { setPlaying(true); pokeUi(); }}
        onPause={() => { setPlaying(false); setUiVisible(true); }}
        onVolumeChange={(e) => { setVolume(e.currentTarget.volume); setMuted(e.currentTarget.muted); }}
        onEnded={() => {
          if (settings.autoNextEpisode && hasNextEpisode) setCountdown(8);
          else if (!hasNextEpisode) showOsd(t("player.ended"));
        }}
        className="h-full w-full object-contain"
      />

      {/* Double-tap seek flash (left/right) + center OSD (volume, speed…) */}
      <AnimatePresence>
        {osd && (
          <motion.div key={osd.id} initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
            transition={{ type: "spring", stiffness: 420, damping: 26 }}
            className={`pointer-events-none absolute top-[16%] rounded-full bg-[#07080b]/80 px-5 py-2 text-sm font-semibold text-[#e85d3a] tabular-nums backdrop-blur-md ${
              osd.side === "left" ? "left-[6%]" : osd.side === "right" ? "right-[6%]" : "left-1/2 -translate-x-1/2"
            }`}>
            {osd.text}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {uiVisible && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none absolute inset-0 flex flex-col justify-between">
            <div data-ctrl className="pointer-events-auto flex items-center justify-between bg-gradient-to-b from-black/70 to-transparent px-4 py-2 sm:py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">{title}</p>
                <p className="text-xs text-white/50">{episodeLabel}</p>
              </div>
            </div>

            {/* Center button only while paused (YouTube behavior); spinner while loading/buffering */}
            <div className="flex min-h-0 flex-1 items-center justify-center">
              {loading || buffering ? (
                <div className="h-16 w-16 animate-spin rounded-full border-[3px] border-[#e85d3a] border-t-transparent" />
              ) : !playing ? (
                <button
                  type="button" data-ctrl
                  onClick={togglePlay}
                  aria-label={t("player.play")}
                  className="liquid-glass-pill pointer-events-auto flex h-16 w-16 items-center justify-center rounded-full text-white shadow-2xl transition-transform duration-150 hover:scale-105 hover:bg-white/[0.16] active:scale-95"
                >
                  <Icon name="play-fill" size={28} className="translate-x-0.5" />
                </button>
              ) : null}
            </div>

            <div data-ctrl className="pointer-events-auto bg-gradient-to-t from-black/85 to-transparent px-3 pt-3 sm:px-4 sm:pt-8"
              style={{ paddingBottom: "max(0.375rem, env(safe-area-inset-bottom))" }}>
              {/* Seekbar: 44px touch target, buffered track, drag preview bubble */}
              <div
                onPointerDown={onSeekPointerDown}
                className="group/bar relative -mx-2 mb-1 flex h-11 w-[calc(100%+1rem)] cursor-pointer items-center px-2"
                style={{ touchAction: "none" }}>
                <div data-seek-track className="relative h-1.5 w-full rounded-full bg-white/15 transition-all group-hover/bar:h-2.5">
                  <div className="absolute inset-y-0 left-0 rounded-full bg-white/25" style={{ width: `${bufferedPct * 100}%` }} />
                  <div className="absolute inset-y-0 left-0 rounded-full bg-[#e85d3a]" style={{ width: `${progress * 100}%` }}>
                    <span className="absolute -right-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full bg-[#e85d3a] sm:h-3 sm:w-3 sm:opacity-0 sm:transition-opacity sm:group-hover/bar:opacity-100" />
                  </div>
                </div>
                {scrubPreview && (
                  <span className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded-md bg-[#07080b]/90 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white"
                    style={{ left: `${scrubPreview.pct * 100}%` }}>
                    {formatDurationMs(scrubPreview.ms)}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-0.5 text-white sm:gap-2.5">
                {showBack && (
                  <button type="button" data-ctrl onClick={() => onBack?.()} disabled={!backEnabled} aria-label="Quay lại phim trước" title="Phim trước" className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition ${backEnabled ? "hover:bg-white/10" : "cursor-default opacity-30"}`}><Icon name="chevron-left-fill" size={18} /></button>
                )}
                {hasPrevEpisode && onPrevEpisode && (
                  <button type="button" data-ctrl onClick={onPrevEpisode} aria-label="Tập trước" title="Tập trước" className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"><Icon name="skip-previous-fill" size={18} /></button>
                )}
                <button type="button" data-ctrl onClick={togglePlay} aria-label={playing ? t("player.pause") : t("player.play")} className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10">{playing ? <Icon name="pause-fill" size={20} /> : <Icon name="play-fill" size={20} />}</button>
                {hasNextEpisode && (
                  <button type="button" data-ctrl onClick={onNextEpisode} aria-label="Tập tiếp theo" title={t("player.upNext")} className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"><Icon name="skip-next-fill" size={18} /></button>
                )}
                <button type="button" data-ctrl onClick={() => seekBy(-SKIP_BACK_SEC)} aria-label={t("player.skipBack")} className="relative inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"><Icon name="skip-back-fill" size={18} /><span className="absolute bottom-0 right-0 text-[7px] font-bold leading-none">10</span></button>
                <button type="button" data-ctrl onClick={() => seekBy(SKIP_FWD_SEC)} aria-label={t("player.skipForward")} className="relative inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"><Icon name="skip-forward-fill" size={18} /><span className="absolute bottom-0 right-0 text-[7px] font-bold leading-none">10</span></button>
                <button type="button" data-ctrl onClick={toggleMute} aria-label="Mute" className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10">{muted || volume === 0 ? <Icon name="volume-mute-fill" size={18} /> : <Icon name="volume-up-fill" size={18} />}</button>
                <input type="range" min={0} max={1} step={0.05} value={muted ? 0 : volume} data-ctrl
                  onChange={(e) => { const v = videoRef.current; if (v) { v.volume = Number(e.target.value); v.muted = v.volume === 0; } }}
                  className="hidden h-1 w-24 accent-[#e85d3a] sm:block" />
                <span className="ml-0.5 whitespace-nowrap text-[10px] tabular-nums text-white/75 sm:ml-1 sm:text-xs">{formatDurationMs(positionMs)} / {formatDurationMs(durationMs)}</span>
                <div className="flex-1" />
                <div className="relative" data-ctrl>
                  <button type="button" onClick={() => { setMenuOpen(menuOpen === "quality" ? "none" : "quality"); pokeUi(); }} aria-label="Quality" className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"><Icon name="speed-fill" size={18} /></button>
                  {menuOpen === "quality" && (
                    <div className={`absolute bottom-11 right-0 z-30 w-28 rounded-lg p-1 text-xs ${ctrlBg}`}>
                      <button type="button" onClick={() => applyLevel(-1)} className={`block w-full rounded px-2 py-1.5 text-left ${currentLevel === -1 ? "text-[#e85d3a]" : "text-white/80"}`}>Auto</button>
                      {qualities.map((q) => (
                        <button type="button" key={q.index} onClick={() => applyLevel(q.index)} className={`block w-full rounded px-2 py-1.5 text-left ${currentLevel === q.index ? "text-[#e85d3a]" : "text-white/80"}`}>{q.label}</button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="relative" data-ctrl>
                  <button type="button" onClick={() => { setMenuOpen(menuOpen === "speed" ? "none" : "speed"); pokeUi(); }} className="inline-flex h-9 min-w-9 items-center justify-center rounded-full px-1 text-xs font-semibold tabular-nums hover:bg-white/10">{speed}x</button>
                  {menuOpen === "speed" && (
                    <div className={`absolute bottom-11 right-0 z-30 w-20 rounded-lg p-1 text-xs ${ctrlBg}`}>
                      {SPEEDS.map((s) => (
                        <button type="button" key={s} onClick={() => applySpeed(s)} className={`block w-full rounded px-2 py-1.5 text-left ${speed === s ? "text-[#e85d3a]" : "text-white/80"}`}>{s}x</button>
                      ))}
                    </div>
                  )}
                </div>
                <button type="button" data-ctrl onClick={() => void togglePip()} aria-label="PiP" className="hidden h-9 w-9 items-center justify-center rounded-full hover:bg-white/10 sm:inline-flex"><Icon name="pip-fill" size={18} /></button>
                <button type="button" data-ctrl onClick={() => void toggleFullscreen()} aria-label="Fullscreen" className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10">{fullscreen ? <Icon name="fullscreen-exit-fill" size={19} /> : <Icon name="fullscreen-fill" size={19} />}</button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {countdown !== null && (
          <motion.div data-ctrl initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }}
            className={`absolute bottom-28 right-4 z-30 flex items-center gap-3 rounded-xl px-4 py-3 text-sm text-white sm:bottom-32 ${ctrlBg}`}>
            <Icon name="upcoming-fill" size={18} className="text-[#e85d3a]" />
            <span>{t("player.upNext")} <b className="tabular-nums text-[#e85d3a]">{countdown}s</b></span>
            <button onClick={() => { setCountdown(null); onNextEpisode(); }} className="rounded-lg bg-[#e85d3a] px-3 py-1 font-semibold text-white">{t("player.watchNow")}</button>
            <button onClick={() => setCountdown(null)} aria-label={t("player.cancel")} className="text-white/60 hover:text-white"><X size={16} /></button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}