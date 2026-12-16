import { useCallback, useEffect, useRef, useState } from "react";
import Hls, { type Level } from "hls.js";
import { motion, AnimatePresence } from "motion/react";
import {
  Play, Pause, Volume2, VolumeX, Maximize2, Minimize2,
  PictureInPicture2, Gauge, MonitorPlay, SkipForward, SkipBack, X,
} from "lucide-react";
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
  onProgress?: (positionMs: number, durationMs: number) => void;
}

interface Quality { label: string; index: number }
interface Osd { id: number; text: string }

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
const SKIP_SEC = 15;

export default function VideoPlayer(props: VideoPlayerProps) {
  const { m3u8Url, embedUrl, posterUrl, title, episodeLabel, initialPositionMs, hasNextEpisode, onNextEpisode, onProgress } = props;
  const { settings } = useApp();
  const { t } = useI18n();

  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const hideTimer = useRef<number | null>(null);
  const progressTimer = useRef<number | null>(null);
  const seekedRef = useRef(false);
  const osdId = useRef(0);

  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [uiVisible, setUiVisible] = useState(true);
  const [qualities, setQualities] = useState<Quality[]>([]);
  const [currentLevel, setCurrentLevel] = useState(-1);
  const [speed, setSpeed] = useState(1);
  const [menuOpen, setMenuOpen] = useState<"none" | "quality" | "speed">("none");
  const [useEmbed, setUseEmbed] = useState(false);
  const [osd, setOsd] = useState<Osd | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [buffering, setBuffering] = useState(false);

  const showOsd = useCallback((text: string) => {
    osdId.current += 1;
    setOsd({ id: osdId.current, text });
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
    const onTime = () => setPositionMs(video.currentTime * 1000);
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

  const pokeUi = useCallback(() => {
    setUiVisible(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => { if (!videoRef.current?.paused) setUiVisible(false); }, 2800);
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
    showOsd(`${deltaSec > 0 ? "+" : ""}${deltaSec}s`);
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
      setFullscreen(false);
      return;
    }

    // 1. Standard Fullscreen API on theater container (Desktop & Android Chrome)
    if (theater?.requestFullscreen) {
      try {
        await theater.requestFullscreen();
        return;
      } catch {
        // Fall through to WebKit / iOS native fullscreen
      }
    }
    if (theater?.webkitRequestFullscreen) {
      try {
        await theater.webkitRequestFullscreen();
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
  }, []);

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
    const onFs = () =>
      setFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    const onWebkitBegin = () => setFullscreen(true);
    const onWebkitEnd = () => setFullscreen(false);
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
  }, []);

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      switch (e.key.toLowerCase()) {
        case " ": case "k": e.preventDefault(); togglePlay(); break;
        case "arrowleft": e.preventDefault(); seekBy(-SKIP_SEC); break;
        case "arrowright": e.preventDefault(); seekBy(SKIP_SEC); break;
        case "arrowup": e.preventDefault(); changeVolume(0.05); break;
        case "arrowdown": e.preventDefault(); changeVolume(-0.05); break;
        case "m": toggleMute(); break;
        case "f": toggleFullscreen(); break;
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
    if (!video || !track || !Number.isFinite(video.duration)) return;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    video.currentTime = ratio * video.duration;
    setPositionMs(ratio * video.duration * 1000);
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
      data-theater
      onMouseMove={pokeUi}
      onTouchStart={pokeUi}
      className={
        fullscreen && !document.fullscreenElement
          ? "group fixed inset-0 z-50 flex items-center justify-center bg-black"
          : "group relative aspect-video w-full overflow-hidden rounded-xl bg-[#07080b]"
      }
    >
      <video
        ref={videoRef} poster={posterUrl} playsInline onClick={togglePlay}
        onPlay={() => { setPlaying(true); pokeUi(); }}
        onPause={() => { setPlaying(false); setUiVisible(true); }}
        onVolumeChange={(e) => { setVolume(e.currentTarget.volume); setMuted(e.currentTarget.muted); }}
        onEnded={() => {
          if (settings.autoNextEpisode && hasNextEpisode) setCountdown(8);
          else if (!hasNextEpisode) showOsd(t("player.ended"));
        }}
        className="h-full w-full object-contain"
      />

      <AnimatePresence>
        {osd && (
          <motion.div key={osd.id} initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
            transition={{ type: "spring", stiffness: 420, damping: 26 }}
            className="pointer-events-none absolute left-1/2 top-[16%] -translate-x-1/2 rounded-full bg-[#07080b]/80 px-5 py-2 text-sm font-semibold text-[#e85d3a] tabular-nums backdrop-blur-md">
            {osd.text}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {uiVisible && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none absolute inset-0 flex flex-col justify-between">
            <div className="pointer-events-auto flex items-center justify-between bg-gradient-to-b from-black/70 to-transparent px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">{title}</p>
                <p className="text-xs text-white/50">{episodeLabel}</p>
              </div>
            </div>

            {/* Center Play / Pause button — spinner replaces the icon while loading/buffering */}
            <div className="flex flex-1 items-center justify-center">
              {loading || buffering ? (
                <div className="h-16 w-16 animate-spin rounded-full border-[3px] border-[#e85d3a] border-t-transparent" />
              ) : (
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={playing ? t("player.pause") : t("player.play")}
                  className="liquid-glass-pill pointer-events-auto flex h-16 w-16 items-center justify-center rounded-full text-white shadow-2xl transition-transform duration-150 hover:scale-105 hover:bg-white/[0.16] active:scale-95"
                >
                  {playing ? (
                    <Pause size={28} fill="currentColor" />
                  ) : (
                    <Play size={28} fill="currentColor" className="translate-x-0.5" />
                  )}
                </button>
              )}
            </div>

            <div className="pointer-events-auto bg-gradient-to-t from-black/85 to-transparent px-3 pb-2.5 pt-6 sm:px-4 sm:pb-3 sm:pt-8">
              <div
                onPointerDown={(e) => {
                  const track = e.currentTarget;
                  scrub(e.clientX, track);
                  const move = (ev: PointerEvent) => scrub(ev.clientX, track);
                  const up = () => {
                    window.removeEventListener("pointermove", move);
                    window.removeEventListener("pointerup", up);
                  };
                  window.addEventListener("pointermove", move);
                  window.addEventListener("pointerup", up);
                }}
                className="group/bar mb-2.5 h-2 w-full cursor-pointer rounded-full bg-white/15 sm:mb-2 sm:h-1.5">
                <div className="relative h-full rounded-full bg-[#e85d3a]" style={{ width: `${progress * 100}%` }}>
                  <span className="absolute -right-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full bg-[#e85d3a] sm:h-3 sm:w-3 sm:opacity-0 sm:transition-opacity sm:group-hover/bar:opacity-100" />
                </div>
              </div>

              <div className="flex items-center gap-2.5 text-white sm:gap-3">
                <button type="button" onClick={togglePlay} aria-label={playing ? t("player.pause") : t("player.play")} className="p-1">{playing ? <Pause size={20} /> : <Play size={20} />}</button>
                <button type="button" onClick={() => seekBy(-SKIP_SEC)} aria-label={t("player.skipBack")} className="p-1"><SkipBack size={18} /></button>
                <button type="button" onClick={() => seekBy(SKIP_SEC)} aria-label={t("player.skipForward")} className="p-1"><SkipForward size={18} /></button>
                <button type="button" onClick={toggleMute} aria-label="Mute" className="p-1">{muted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
                <input type="range" min={0} max={1} step={0.05} value={muted ? 0 : volume}
                  onChange={(e) => { const v = videoRef.current; if (v) { v.volume = Number(e.target.value); v.muted = v.volume === 0; } }}
                  className="hidden h-1 w-24 accent-[#e85d3a] sm:block" />
                <span className="text-[11px] tabular-nums text-white/75 sm:text-xs">{formatDurationMs(positionMs)} / {formatDurationMs(durationMs)}</span>
                <div className="flex-1" />
                <div className="relative">
                  <button type="button" onClick={() => setMenuOpen(menuOpen === "quality" ? "none" : "quality")} aria-label="Quality" className="p-1"><Gauge size={18} /></button>
                  {menuOpen === "quality" && (
                    <div className={`absolute bottom-9 right-0 z-30 w-28 rounded-lg p-1 text-xs ${ctrlBg}`}>
                      <button type="button" onClick={() => applyLevel(-1)} className={`block w-full rounded px-2 py-1.5 text-left ${currentLevel === -1 ? "text-[#e85d3a]" : "text-white/80"}`}>Auto</button>
                      {qualities.map((q) => (
                        <button type="button" key={q.index} onClick={() => applyLevel(q.index)} className={`block w-full rounded px-2 py-1.5 text-left ${currentLevel === q.index ? "text-[#e85d3a]" : "text-white/80"}`}>{q.label}</button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="relative">
                  <button type="button" onClick={() => setMenuOpen(menuOpen === "speed" ? "none" : "speed")} className="px-1 text-xs font-semibold tabular-nums">{speed}x</button>
                  {menuOpen === "speed" && (
                    <div className={`absolute bottom-9 right-0 z-30 w-20 rounded-lg p-1 text-xs ${ctrlBg}`}>
                      {SPEEDS.map((s) => (
                        <button type="button" key={s} onClick={() => applySpeed(s)} className={`block w-full rounded px-2 py-1.5 text-left ${speed === s ? "text-[#e85d3a]" : "text-white/80"}`}>{s}x</button>
                      ))}
                    </div>
                  )}
                </div>
                <button type="button" onClick={() => void togglePip()} aria-label="PiP" className="hidden p-1 sm:inline-flex"><PictureInPicture2 size={18} /></button>
                <button type="button" onClick={() => void toggleFullscreen()} aria-label="Fullscreen" className="p-1">{fullscreen ? <Minimize2 size={19} /> : <Maximize2 size={19} />}</button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {countdown !== null && (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }}
            className={`absolute bottom-20 right-4 flex items-center gap-3 rounded-xl px-4 py-3 text-sm text-white ${ctrlBg}`}>
            <MonitorPlay size={18} className="text-[#e85d3a]" />
            <span>{t("player.upNext")} <b className="tabular-nums text-[#e85d3a]">{countdown}s</b></span>
            <button onClick={() => { setCountdown(null); onNextEpisode(); }} className="rounded-lg bg-[#e85d3a] px-3 py-1 font-semibold text-white">{t("player.watchNow")}</button>
            <button onClick={() => setCountdown(null)} aria-label={t("player.cancel")} className="text-white/60 hover:text-white"><X size={16} /></button>
          </motion.div>
        )}
      </AnimatePresence>

      {hasNextEpisode && (
        <button onClick={onNextEpisode} className={`absolute bottom-3 right-16 hidden items-center gap-1 rounded-lg px-2 py-1 text-xs text-white/70 hover:text-white group-hover:flex ${ctrlBg}`}>
          <SkipForward size={14} /> N
        </button>
      )}
    </div>
  );
}