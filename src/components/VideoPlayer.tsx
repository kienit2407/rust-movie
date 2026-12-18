import { useCallback, useEffect, useRef, useState } from "react";
import Hls, { type Level } from "hls.js";
import { motion, AnimatePresence } from "motion/react";
import {
  Captions,
  ListVideo,
  Lock,
  LockOpen,
  MoonStar,
  Settings2,
  Timer,
  X,
  RotateCcw,
  Sun,
} from "lucide-react";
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
  /** In-player episode switcher. */
  episodeNames?: string[];
  currentEpisodeIdx?: number;
  onSelectEpisode?: (idx: number) => void;
  /** In-player server switcher. */
  serverNames?: string[];
  currentServerIdx?: number;
  onSelectServer?: (idx: number) => void;
}

interface Quality { label: string; index: number }
interface Osd { id: number; text: string; side: "left" | "right" | "center" }
interface SubtitleTrack { index: number; label: string }

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
const SKIP_BACK_SEC = 15;
const SKIP_FWD_SEC = 15;
const KEY_SEEK_SEC = 5;
const TAP_SEEK_SEC = 15;
const DOUBLE_TAP_MS = 280;
const UI_HIDE_MS = 3000;
const INTRO_WINDOW_MS = 180_000; // show "Skip Intro" during first 3 minutes
const INTRO_SKIP_SEC = 85;
const NEXT_UP_WINDOW_MS = 20_000; // next-episode card in last 20s
const HOLD_2X_MS = 300;
const SLEEP_OPTIONS = [
  { value: 0, label: "Tắt" },
  { value: 15, label: "15 phút" },
  { value: 30, label: "30 phút" },
  { value: 45, label: "45 phút" },
  { value: 60, label: "60 phút" },
] as const;

const SHORTCUTS: { keys: string; desc: string }[] = [
  { keys: "Space / K", desc: "Phát / Tạm dừng" },
  { keys: "Giữ Space", desc: "Tua nhanh 2x" },
  { keys: "← →", desc: "Tua ±5 giây" },
  { keys: "J L", desc: "Tua ±10 giây" },
  { keys: "↑ ↓", desc: "Âm lượng" },
  { keys: "M", desc: "Tắt / Bật tiếng" },
  { keys: "F", desc: "Toàn màn hình" },
  { keys: "P", desc: "Picture-in-Picture" },
  { keys: "T", desc: "Tắt đèn (Lights Off)" },
  { keys: "S", desc: "Bỏ qua Intro (+85s)" },
  { keys: "N", desc: "Tập tiếp theo" },
  { keys: "0–9", desc: "Nhảy tới 0–90%" },
  { keys: "?", desc: "Bảng phím tắt" },
];

type OrientationLock = ScreenOrientation & { lock?: (o: string) => Promise<void> };
type SleepMode = { kind: "off" } | { kind: "minutes"; minutes: number; deadline: number } | { kind: "episode" };

// Toàn cục: đổi tập làm VideoPlayer remount (key đổi) — giữ cờ để tự vào lại
// fullscreen sau remount, tránh bị nhảy từ ngang về dọc khi chuyển tập.
let wasFullscreenBeforeRemount = false;

export default function VideoPlayer(props: VideoPlayerProps) {
  const {
    m3u8Url, embedUrl, posterUrl, title, episodeLabel, initialPositionMs,
    hasNextEpisode, onNextEpisode, hasPrevEpisode, onPrevEpisode,
    showBack, backEnabled, onBack, onProgress,
    episodeNames, currentEpisodeIdx, onSelectEpisode,
    serverNames, currentServerIdx, onSelectServer,
  } = props;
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
  const uiVisibleRef = useRef(true);
  const touchWasHiddenRef = useRef(false);
  const lastTouchRef = useRef(0);
  const lastTapRef = useRef(0);
  const tapTimer = useRef<number | null>(null);
  const holdTimer = useRef<number | null>(null);
  const holdActiveRef = useRef(false);
  const lastClickRef = useRef(0);
  const seekTapRef = useRef(0);
  const seekDirRef = useRef<"left" | "right" | null>(null);
  const seekCountRef = useRef(0);
  const swipeRef = useRef<{ x: number; y: number; half: "left" | "right"; active: boolean; edge: boolean } | null>(null);
  const sleepTimerRef = useRef<number | null>(null);
  const resumeToastTimer = useRef<number | null>(null);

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
  const [useEmbed, setUseEmbed] = useState(false);
  const [fatalError, setFatalError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [osd, setOsd] = useState<Osd | null>(null);
  const [scrubPreview, setScrubPreview] = useState<{ pct: number; ms: number } | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [buffering, setBuffering] = useState(false);

  // --- New Netflix-grade feature state -------------------------------------
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [epDrawerOpen, setEpDrawerOpen] = useState(false);
  const [screenLock, setScreenLock] = useState(false);
  const [unlockPeek, setUnlockPeek] = useState(false);
  const [lightsOff, setLightsOff] = useState(false);
  const [aspect, setAspect] = useState<"contain" | "cover">("contain");
  const [timeMode, setTimeMode] = useState<"total" | "remaining">("total");
  const [holdPill, setHoldPill] = useState(false);
  const [resumeToast, setResumeToast] = useState<number | null>(null);
  const [nextCardDismissed, setNextCardDismissed] = useState(false);
  const [sleep, setSleep] = useState<SleepMode>({ kind: "off" });
  const [subtitles, setSubtitles] = useState<SubtitleTrack[]>([]);
  const [activeSubtitle, setActiveSubtitle] = useState(-1);
  const [captionSize, setCaptionSize] = useState<"sm" | "md" | "lg">("md");
  const [brightness, setBrightness] = useState(1);
  const [swipeHud, setSwipeHud] = useState<{ type: "volume" | "brightness"; pct: number } | null>(null);
  const [showKeys, setShowKeys] = useState(false);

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
    setFatalError(false);
    seekedRef.current = false;
    if (Hls.isSupported()) {
      const hls = new Hls({ autoStartLoad: true });
      hlsRef.current = hls;
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        setQualities(data.levels.map((l: Level, i: number) => ({ label: l.height ? `${l.height}p` : `${Math.round(l.bitrate / 1000)}k`, index: i })));
      });
      hls.on(Hls.Events.LEVEL_SWITCHED, (_evt, data) => setCurrentLevel(hls.currentLevel ?? data.level));
      hls.on(Hls.Events.ERROR, (_evt, data) => { if (data.fatal) { setFatalError(true); setLoading(false); } });
      hls.loadSource(m3u8Url);
      return () => { hls.destroy(); hlsRef.current = null; };
    }
    video.src = m3u8Url;
    return () => { video.removeAttribute("src"); video.load(); };
  }, [m3u8Url, useEmbed, retryKey]);

  // Progress reporting (5s) + resume seek + lifecycle auto-save.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || useEmbed) return;
    const report = () => onProgress?.(video.currentTime * 1000, video.duration * 1000);
    const onMeta = () => {
      setDurationMs(video.duration * 1000);
      setLoading(false);
      setNextCardDismissed(false);
      // Collect subtitle tracks for the settings menu.
      const tracks: SubtitleTrack[] = [];
      Array.from(video.textTracks).forEach((tr, i) => {
        if (tr.kind === "subtitles" || tr.kind === "captions") tracks.push({ index: i, label: tr.label || `Phụ đề ${i + 1}` });
      });
      setSubtitles(tracks);
      if (!seekedRef.current && initialPositionMs && initialPositionMs > 15_000 && Number.isFinite(video.duration)) {
        seekedRef.current = true;
        video.currentTime = initialPositionMs / 1000;
        setResumeToast(initialPositionMs);
        if (resumeToastTimer.current) window.clearTimeout(resumeToastTimer.current);
        resumeToastTimer.current = window.setTimeout(() => setResumeToast(null), 5000);
      }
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
    const onVis = () => { if (document.visibilityState === "hidden") report(); };
    video.addEventListener("loadedmetadata", onMeta);
    video.addEventListener("timeupdate", onTime);
    video.addEventListener("pause", report);
    video.addEventListener("waiting", onWaiting);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("canplay", onCanPlay);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", report);
    progressTimer.current = window.setInterval(report, 5_000);
    return () => {
      video.removeEventListener("loadedmetadata", onMeta);
      video.removeEventListener("timeupdate", onTime);
      video.removeEventListener("pause", report);
      video.removeEventListener("waiting", onWaiting);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("canplay", onCanPlay);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", report);
      if (progressTimer.current) window.clearInterval(progressTimer.current);
      if (video.currentTime > 0 && Number.isFinite(video.duration) && video.duration > 0) report();
    };
  }, [useEmbed, m3u8Url, initialPositionMs, onProgress]);

  // Control-bar auto-hide: never while paused, scrubbing, locked or a menu open.
  const pokeUi = useCallback(() => {
    setUiVisible(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      const v = videoRef.current;
      if (!v || scrubbingRef.current) return;
      if (screenLock) return;
      if (settingsOpen || epDrawerOpen || showKeys) return;
      if (!v.paused) setUiVisible(false);
    }, UI_HIDE_MS);
  }, [screenLock, settingsOpen, epDrawerOpen, showKeys]);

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

  // --- Hold-to-2x -----------------------------------------------------------
  const startHold = useCallback(() => {
    if (holdTimer.current) window.clearTimeout(holdTimer.current);
    holdTimer.current = window.setTimeout(() => {
      holdActiveRef.current = true;
      setHoldPill(true);
      const v = videoRef.current;
      if (v) v.playbackRate = 2;
    }, HOLD_2X_MS);
  }, []);

  const endHold = useCallback(() => {
    if (holdTimer.current) { window.clearTimeout(holdTimer.current); holdTimer.current = null; }
    if (holdActiveRef.current) {
      holdActiveRef.current = false;
      setHoldPill(false);
      const v = videoRef.current;
      if (v) v.playbackRate = speed;
    }
  }, [speed]);

  // --- Orientation helpers ---------------------------------------------------
  const lockLandscape = useCallback(() => {
    try {
      const o = screen.orientation as OrientationLock | undefined;
      void o?.lock?.("landscape")?.catch(() => undefined);
    } catch { /* unsupported (iOS Safari) */ }
  }, []);
  const unlockOrientation = useCallback(() => {
    try {
      const o = screen.orientation as OrientationLock | undefined;
      o?.unlock?.();
    } catch { /* noop */ }
  }, []);

  // Tự vào lại fullscreen nếu trước khi remount (đổi tập) đang ở fullscreen.
  useEffect(() => {
    if (!wasFullscreenBeforeRemount) return;
    wasFullscreenBeforeRemount = false;
    const video = videoRef.current as
      | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
      | null;
    const theater = (video?.closest("[data-theater]") as (HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void }) | null) ?? null;
    const run = async () => {
      try {
        if (theater?.requestFullscreen) { await theater.requestFullscreen(); lockLandscape(); return; }
        if (theater?.webkitRequestFullscreen) { await theater.webkitRequestFullscreen(); lockLandscape(); return; }
        if (video?.webkitEnterFullscreen) video.webkitEnterFullscreen();
      } catch { /* người dùng có thể tự bấm lại */ }
    };
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const video = videoRef.current as
      | (HTMLVideoElement & { webkitEnterFullscreen?: () => void; webkitExitFullscreen?: () => void; webkitDisplayingFullscreen?: boolean })
      | null;
    const theater = (video?.closest("[data-theater]") as (HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void }) | null) ?? null;
    const doc = document as Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void };
    const isFs = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement || video?.webkitDisplayingFullscreen);

    if (isFs) {
      try {
        if (doc.fullscreenElement && doc.exitFullscreen) await doc.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
        else if (video?.webkitExitFullscreen) video.webkitExitFullscreen();
      } catch { /* ignore */ }
      unlockOrientation();
      setFullscreen(false);
      return;
    }
    if (theater?.requestFullscreen) {
      try { await theater.requestFullscreen(); lockLandscape(); return; } catch { /* fall through */ }
    }
    if (theater?.webkitRequestFullscreen) {
      try { await theater.webkitRequestFullscreen(); lockLandscape(); return; } catch { /* fall through */ }
    }
    if (video?.webkitEnterFullscreen) {
      try { video.webkitEnterFullscreen(); setFullscreen(true); return; } catch { /* fall through */ }
    }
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
      wasFullscreenBeforeRemount = fs;
      if (!fs) unlockOrientation();
    };
    const onWebkitBegin = () => { setFullscreen(true); wasFullscreenBeforeRemount = true; };
    const onWebkitEnd = () => { setFullscreen(false); wasFullscreenBeforeRemount = false; unlockOrientation(); };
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

  // --- Sleep timer ------------------------------------------------------------
  useEffect(() => {
    if (sleep.kind !== "minutes") {
      if (sleepTimerRef.current) { window.clearInterval(sleepTimerRef.current); sleepTimerRef.current = null; }
      return;
    }
    sleepTimerRef.current = window.setInterval(() => {
      if (Date.now() >= sleep.deadline) {
        const v = videoRef.current;
        if (v) v.pause();
        setSleep({ kind: "off" });
        showOsd("Hẹn giờ: đã tạm dừng");
      }
    }, 1000);
    return () => { if (sleepTimerRef.current) window.clearInterval(sleepTimerRef.current); };
  }, [sleep, showOsd]);

  // --- Keyboard shortcuts (desktop) --------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      const k = e.key.toLowerCase();
      if (k === " ") {
        e.preventDefault();
        if (!e.repeat) startHold();
        return;
      }
      switch (k) {
        case "k": togglePlay(); break;
        case "arrowleft": e.preventDefault(); seekBy(-KEY_SEEK_SEC); break;
        case "arrowright": e.preventDefault(); seekBy(KEY_SEEK_SEC); break;
        case "j": seekBy(-TAP_SEEK_SEC); break;
        case "l": seekBy(TAP_SEEK_SEC); break;
        case "arrowup": e.preventDefault(); changeVolume(0.05); break;
        case "arrowdown": e.preventDefault(); changeVolume(-0.05); break;
        case "m": toggleMute(); break;
        case "f": void toggleFullscreen(); break;
        case "p": void togglePip(); break;
        case "t": setLightsOff((v) => !v); break;
        case "s": {
          const v = videoRef.current;
          if (v && v.currentTime < INTRO_WINDOW_MS / 1000) {
            v.currentTime = Math.min((v.duration || Infinity), v.currentTime + INTRO_SKIP_SEC);
            showOsd(`+${INTRO_SKIP_SEC}s`);
          }
          break;
        }
        case "n": if (hasNextEpisode) onNextEpisode(); break;
        case "?": setShowKeys((v) => !v); break;
        default: {
          if (/^[0-9]$/.test(k)) {
            const v = videoRef.current;
            if (v && Number.isFinite(v.duration)) {
              v.currentTime = (Number(k) / 10) * v.duration;
              showOsd(`${Number(k) * 10}%`);
            }
          }
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === " ") {
        if (holdActiveRef.current) endHold();
        else togglePlay();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [togglePlay, seekBy, changeVolume, toggleMute, toggleFullscreen, togglePip, hasNextEpisode, onNextEpisode, startHold, endHold, showOsd]);

  // Auto-next countdown (ended) + next-up pre-roll card.
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) { setCountdown(null); onNextEpisode(); return; }
    const id = window.setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [countdown, onNextEpisode]);

  const applyLevel = (index: number) => {
    if (hlsRef.current) hlsRef.current.currentLevel = index;
    setCurrentLevel(index);
  };

  const applySpeed = (s: number) => {
    if (videoRef.current) videoRef.current.playbackRate = s;
    setSpeed(s);
  };

  const applySubtitle = (index: number) => {
    const video = videoRef.current;
    if (!video) return;
    Array.from(video.textTracks).forEach((tr, i) => { tr.mode = i === index ? "showing" : "hidden"; });
    setActiveSubtitle(index);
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

  // --- Touch vs mouse interaction on the video surface -------------------------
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

  const onSurfaceClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("[data-ctrl]")) return;
    if (holdActiveRef.current) { holdActiveRef.current = false; setHoldPill(false); return; }
    if (Date.now() - lastTouchRef.current < 700) return;
    const now = Date.now();
    if (now - lastClickRef.current < 300) {
      lastClickRef.current = 0;
      togglePlay();
      void toggleFullscreen();
      return;
    }
    lastClickRef.current = now;
    togglePlay();
  };

  const onSurfaceMouseDown = () => { startHold(); };
  const onSurfaceMouseUp = () => { endHold(); };

  const onSurfaceTouchStart = (e: React.TouchEvent) => {
    lastTouchRef.current = Date.now();
    touchWasHiddenRef.current = !uiVisibleRef.current;
    const t0 = e.touches[0];
    if (t0 && wrapRef.current) {
      const rect = wrapRef.current.getBoundingClientRect();
      swipeRef.current = {
        x: t0.clientX,
        y: t0.clientY,
        half: t0.clientX - rect.left < rect.width / 2 ? "left" : "right",
        active: false,
        // Edge swipe: started within 28px of the left edge → back gesture.
        edge: t0.clientX - rect.left < 28,
      };
    }
    startHold();
    pokeUi();
  };

  const onSurfaceTouchMove = (e: React.TouchEvent) => {
    const s = swipeRef.current;
    if (!s) return;
    const t0 = e.touches[0];
    if (!t0) return;
    const dx = t0.clientX - s.x;
    const dy = t0.clientY - s.y;
    if (!s.active) {
      // Horizontal edge swipe from the left edge: back gesture.
      if (s.edge && Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
        s.active = true;
        if (dx > 0 && backEnabled && onBack) {
          onBack();
          swipeRef.current = null;
        }
        return;
      }
      if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) s.active = true;
      else return;
    }
    // Vertical swipe: right half = volume, left half = brightness (mobile).
    const delta = -dy / 220;
    if (s.half === "right") {
      const v = videoRef.current;
      if (v) {
        v.volume = Math.max(0, Math.min(1, v.volume + delta * 0.25));
        v.muted = v.volume === 0;
        setVolume(v.volume);
        setMuted(v.muted);
        setSwipeHud({ type: "volume", pct: v.volume });
      }
    } else {
      setBrightness((b) => {
        const nb = Math.max(0.25, Math.min(1, b + delta * 0.25));
        setSwipeHud({ type: "brightness", pct: nb });
        return nb;
      });
    }
  };

  const onSurfaceTouchEnd = (e: React.TouchEvent) => {
    lastTouchRef.current = Date.now();
    endHold();
    if (swipeHud) window.setTimeout(() => setSwipeHud(null), 500);
    swipeRef.current = null;
    if ((e.target as HTMLElement).closest("[data-ctrl]")) return;
    const wrap = wrapRef.current;
    if (!wrap) return;
    const now = Date.now();
    const x = e.changedTouches[0]?.clientX ?? 0;

    // Screen lock: taps only peek the unlock button.
    if (screenLock) {
      setUnlockPeek(true);
      window.setTimeout(() => setUnlockPeek(false), 1800);
      return;
    }

    if (now - lastTapRef.current < DOUBLE_TAP_MS) {
      lastTapRef.current = 0;
      if (tapTimer.current) { window.clearTimeout(tapTimer.current); tapTimer.current = null; }
      const rect = wrap.getBoundingClientRect();
      const ratio = rect.width > 0 ? (x - rect.left) / rect.width : 0.5;
      if (ratio < 0.4) seekTap("left");
      else if (ratio > 0.6) seekTap("right");
    } else {
      lastTapRef.current = now;
      if (tapTimer.current) window.clearTimeout(tapTimer.current);
      tapTimer.current = window.setTimeout(() => {
        tapTimer.current = null;
        setUiVisible(touchWasHiddenRef.current);
      }, DOUBLE_TAP_MS);
    }
  };

  const progress = durationMs > 0 ? positionMs / durationMs : 0;
  const remainingMs = Math.max(0, durationMs - positionMs);
  const ctrlBg = "bg-[#07080b]/85 backdrop-blur-md border border-white/10";
  const showIntro = durationMs > 0 && positionMs < INTRO_WINDOW_MS && !fatalError;
  const showNextCard = hasNextEpisode && durationMs > 0 && remainingMs <= NEXT_UP_WINDOW_MS && !nextCardDismissed && countdown === null;

  if (useEmbed) {
    return (
      <div data-theater className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
        <iframe src={buildFallbackEmbedUrl(embedUrl || m3u8Url)} title={title} allowFullScreen className="h-full w-full" />
        <button
          onClick={() => setUseEmbed(false)}
          className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-md bg-black/70 px-3 py-1.5 text-xs font-medium text-white/90 backdrop-blur-sm transition hover:bg-black/90 hover:text-white"
        >
          <RotateCcw size={13} aria-hidden />
          Thử phát lại
        </button>
      </div>
    );
  }

  return (
    <>
      {/* Caption sizing (Netflix-style ::cue control) */}
      <style>{`video::cue { font-size: ${captionSize === "sm" ? "80%" : captionSize === "lg" ? "130%" : "100%"}; }`}</style>

      {/* Lights-off: dim everything around the theater; click to restore. */}
      {lightsOff && (
        <div
          className="fixed inset-0 z-40 bg-black/90"
          onClick={() => setLightsOff(false)}
          aria-hidden
        />
      )}

      <div
        ref={wrapRef}
        data-theater
        onClick={onSurfaceClick}
        onMouseDown={onSurfaceMouseDown}
        onMouseUp={onSurfaceMouseUp}
        onTouchStart={onSurfaceTouchStart}
        onTouchMove={onSurfaceTouchMove}
        onTouchEnd={onSurfaceTouchEnd}
        className={
          fullscreen && !document.fullscreenElement
            ? "group fixed inset-0 z-50 flex items-center justify-center bg-black"
            : `group relative aspect-video w-full overflow-hidden rounded-xl bg-[#07080b] ${lightsOff ? "z-50" : ""}`
        }
      >
        <video
          ref={videoRef} poster={posterUrl} playsInline
          onPlay={() => { setPlaying(true); pokeUi(); }}
          onPause={() => { setPlaying(false); setUiVisible(true); }}
          onVolumeChange={(e) => { setVolume(e.currentTarget.volume); setMuted(e.currentTarget.muted); }}
          onEnded={() => {
            if (sleep.kind === "episode") { showOsd("Hẹn giờ: đã tạm dừng"); return; }
            if (settings.autoNextEpisode && hasNextEpisode) setCountdown(8);
            else if (!hasNextEpisode) showOsd(t("player.ended"));
          }}
          className={`h-full w-full ${aspect === "cover" ? "object-cover" : "object-contain"}`}
          style={{ filter: brightness < 1 ? `brightness(${brightness})` : undefined }}
        />

        {/* Brightness dim overlay (left-half swipe) */}
        {brightness < 1 && (
          <div className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: 1 - brightness }} aria-hidden />
        )}

        {/* Fatal stream error: dark in-player recovery state. */}
        {fatalError && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-[#07080b]/95 px-6 text-center">
            <p className="text-sm font-semibold text-white">Không phát được video này</p>
            <p className="max-w-sm text-xs leading-relaxed text-white/55">
              Máy chủ có thể tạm lỗi hoặc liên kết đã hết hạn. Anh thử phát lại, hoặc chuyển sang trình phát dự phòng.
            </p>
            <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => { setFatalError(false); setRetryKey((k) => k + 1); }}
                className="inline-flex items-center gap-1.5 rounded-md bg-white px-4 py-2 text-xs font-bold text-black transition-transform duration-200 ease-[var(--ease-cinema)] hover:scale-[1.03] active:scale-[0.97]"
              >
                <RotateCcw size={13} aria-hidden /> Thử lại
              </button>
              <button
                type="button"
                onClick={() => { setFatalError(false); setUseEmbed(true); }}
                className="inline-flex items-center gap-1.5 rounded-md bg-white/[0.12] px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/[0.2]"
              >
                Trình phát dự phòng
              </button>
            </div>
          </div>
        )}

        {/* Hold-to-2x pill */}
        <AnimatePresence>
          {holdPill && (
            <motion.div
              initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              className="pointer-events-none absolute right-4 top-4 z-30 rounded-full bg-[#07080b]/85 px-3 py-1.5 text-xs font-bold tabular-nums text-[#e85d3a] backdrop-blur-md"
            >
              2x ⏩
            </motion.div>
          )}
        </AnimatePresence>

        {/* Swipe HUD (volume / brightness) */}
        <AnimatePresence>
          {swipeHud && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
              className="pointer-events-none absolute left-1/2 top-1/2 z-30 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2 rounded-2xl bg-[#07080b]/85 px-5 py-4 backdrop-blur-md"
            >
              <div className="h-24 w-1.5 overflow-hidden rounded-full bg-white/20">
                <div className="w-full rounded-full bg-white" style={{ height: `${swipeHud.pct * 100}%`, marginTop: `${(1 - swipeHud.pct) * 100}%` }} />
              </div>
              <span className="text-xs font-semibold tabular-nums text-white">
                {swipeHud.type === "volume" ? `🔊 ${Math.round(swipeHud.pct * 100)}%` : `☀ ${Math.round(swipeHud.pct * 100)}%`}
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* OSD flashes */}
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

        {/* Resume toast */}
        <AnimatePresence>
          {resumeToast !== null && (
            <motion.div
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}
              data-ctrl
              className={`absolute bottom-24 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-xl px-4 py-2.5 text-xs text-white ${ctrlBg}`}
            >
              <span className="tabular-nums">Tiếp tục từ {formatDurationMs(resumeToast)}</span>
              <button
                type="button"
                onClick={() => { const v = videoRef.current; if (v) v.currentTime = 0; setResumeToast(null); }}
                className="rounded-lg bg-white/[0.14] px-2.5 py-1 font-semibold text-white hover:bg-white/[0.22]"
              >
                Xem từ đầu
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Skip Intro */}
        <AnimatePresence>
          {showIntro && uiVisible && (
            <motion.button
              type="button" data-ctrl
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}
              onClick={() => seekBy(INTRO_SKIP_SEC)}
              className={`absolute bottom-24 right-4 z-30 rounded-lg px-4 py-2 text-xs font-bold text-white ${ctrlBg}`}
            >
              Bỏ qua Intro +{INTRO_SKIP_SEC}s
            </motion.button>
          )}
        </AnimatePresence>

        {/* Next-episode card (last 20s) */}
        <AnimatePresence>
          {showNextCard && (
            <motion.div
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }}
              data-ctrl
              className={`absolute bottom-24 right-4 z-30 flex items-center gap-3 rounded-xl px-4 py-3 text-sm text-white ${ctrlBg}`}
            >
              <Icon name="upcoming-fill" size={18} className="text-[#e85d3a]" />
              <span>
                Tập tiếp theo{settings.autoNextEpisode ? ` sau ${Math.ceil(remainingMs / 1000)}s` : ""}
              </span>
              <button onClick={onNextEpisode} className="rounded-lg bg-[#e85d3a] px-3 py-1 font-semibold text-white">Phát ngay</button>
              <button onClick={() => setNextCardDismissed(true)} aria-label="Hủy" className="text-white/60 hover:text-white"><X size={16} /></button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Screen-lock unlock peek */}
        <AnimatePresence>
          {screenLock && unlockPeek && (
            <motion.button
              type="button" data-ctrl
              initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
              onClick={() => { setScreenLock(false); pokeUi(); }}
              className={`absolute left-1/2 top-1/2 z-30 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold text-white ${ctrlBg}`}
            >
              <LockOpen size={14} /> Mở khóa
            </motion.button>
          )}
        </AnimatePresence>

        {/* Main HUD */}
        <AnimatePresence>
          {uiVisible && !screenLock && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none absolute inset-0 flex flex-col justify-between">
              {/* Top bar */}
              <div data-ctrl className="pointer-events-auto flex items-center gap-2 bg-gradient-to-b from-black/70 to-transparent px-3 py-2 sm:px-4 sm:py-3">
                {showBack && (
                  <button type="button" onClick={() => onBack?.()} disabled={!backEnabled} aria-label="Quay lại"
                    className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${backEnabled ? "hover:bg-white/10" : "cursor-default opacity-30"}`}>
                    <Icon name="chevron-left-fill" size={18} />
                  </button>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{title}</p>
                  <p className="truncate text-xs text-white/50">{episodeLabel}</p>
                </div>
                <button
                  type="button"
                  onClick={() => { setScreenLock(true); setUiVisible(false); }}
                  aria-label="Khóa màn hình"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/80 hover:bg-white/10 sm:hidden"
                >
                  <Lock size={17} />
                </button>
              </div>

              {/* Center: play/pause luôn ở giữa; back + tập trước nằm 2 bên */}
              <div className="flex min-h-0 flex-1 items-center justify-center gap-5 sm:gap-7">
                {loading || buffering ? (
                  <div className="h-16 w-16 animate-spin rounded-full border-[3px] border-[#e85d3a] border-t-transparent" />
                ) : (
                  <>
                    {showBack && (
                      <button
                        type="button" data-ctrl
                        onClick={() => onBack?.()}
                        disabled={!backEnabled}
                        aria-label="Quay lại"
                        className={`liquid-glass-pill pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full text-white shadow-xl transition-transform duration-150 hover:scale-105 active:scale-95 ${backEnabled ? "" : "opacity-30"}`}
                      >
                        <Icon name="chevron-left-fill" size={20} />
                      </button>
                    )}
                    <button
                      type="button" data-ctrl
                      onClick={togglePlay}
                      aria-label={playing ? t("player.pause") : t("player.play")}
                      className="liquid-glass-pill pointer-events-auto flex h-16 w-16 items-center justify-center rounded-full text-white shadow-2xl transition-transform duration-150 hover:scale-105 hover:bg-white/[0.16] active:scale-95"
                    >
                      {playing ? <Icon name="pause-fill" size={28} /> : <Icon name="play-fill" size={28} className="-translate-x-px" />}
                    </button>
                    {hasPrevEpisode && onPrevEpisode && (
                      <button
                        type="button" data-ctrl
                        onClick={onPrevEpisode}
                        aria-label="Tập trước"
                        className="liquid-glass-pill pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full text-white shadow-xl transition-transform duration-150 hover:scale-105 active:scale-95"
                      >
                        <Icon name="skip-previous-fill" size={20} />
                      </button>
                    )}
                  </>
                )}
              </div>

              {/* Bottom bar */}
              <div data-ctrl className="pointer-events-auto bg-gradient-to-t from-black/85 to-transparent px-3 pt-3 sm:px-4 sm:pt-8"
                style={{ paddingBottom: "max(0.375rem, env(safe-area-inset-bottom))" }}>
                {/* Seekbar: 44px touch target, buffered track, drag preview */}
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

                <div className="flex items-center gap-0.5 text-white sm:gap-2">
                  {hasPrevEpisode && onPrevEpisode && (
                    <button type="button" data-ctrl onClick={onPrevEpisode} aria-label="Tập trước" className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"><Icon name="skip-previous-fill" size={18} /></button>
                  )}
                  <button type="button" data-ctrl onClick={togglePlay} aria-label={playing ? t("player.pause") : t("player.play")} className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10">{playing ? <Icon name="pause-fill" size={20} /> : <Icon name="play-fill" size={20} />}</button>
                  {hasNextEpisode && (
                    <button type="button" data-ctrl onClick={onNextEpisode} aria-label="Tập tiếp theo" className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"><Icon name="skip-next-fill" size={18} /></button>
                  )}
                  <button type="button" data-ctrl onClick={() => seekBy(-SKIP_BACK_SEC)} aria-label={t("player.skipBack")} className="relative inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"><Icon name="skip-back-fill" size={18} /><span className="absolute bottom-0 right-0 text-[7px] font-bold leading-none">10</span></button>
                  <button type="button" data-ctrl onClick={() => seekBy(SKIP_FWD_SEC)} aria-label={t("player.skipForward")} className="relative inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"><Icon name="skip-forward-fill" size={18} /><span className="absolute bottom-0 right-0 text-[7px] font-bold leading-none">10</span></button>

                  {/* Volume: mute + hover slider (desktop) */}
                  <div className="group/vol relative flex items-center" data-ctrl>
                    <button type="button" onClick={toggleMute} aria-label="Mute" className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10">{muted || volume === 0 ? <Icon name="volume-mute-fill" size={18} /> : <Icon name="volume-up-fill" size={18} />}</button>
                    <input type="range" min={0} max={1} step={0.05} value={muted ? 0 : volume}
                      onChange={(e) => { const v = videoRef.current; if (v) { v.volume = Number(e.target.value); v.muted = v.volume === 0; } }}
                      className="hidden h-1 w-0 opacity-0 transition-all duration-200 accent-[#e85d3a] group-hover/vol:w-20 group-hover/vol:opacity-100 sm:block" />
                  </div>

                  {/* Time label: click toggles total / remaining */}
                  <button
                    type="button" data-ctrl
                    onClick={() => setTimeMode((m) => (m === "total" ? "remaining" : "total"))}
                    className="ml-0.5 whitespace-nowrap text-[10px] tabular-nums text-white/75 hover:text-white sm:ml-1 sm:text-xs"
                    title="Bấm để đổi tổng thời lượng / thời gian còn lại"
                  >
                    {timeMode === "total"
                      ? `${formatDurationMs(positionMs)} / ${formatDurationMs(durationMs)}`
                      : `-${formatDurationMs(remainingMs)}`}
                  </button>

                  <div className="flex-1" />

                  {/* In-player episodes drawer */}
                  {episodeNames && episodeNames.length > 0 && onSelectEpisode && (
                    <button type="button" data-ctrl onClick={() => { setEpDrawerOpen(true); setSettingsOpen(false); pokeUi(); }} aria-label="Danh sách tập"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10">
                      <ListVideo size={18} />
                    </button>
                  )}

                  {/* Settings popover */}
                  <div className="relative" data-ctrl>
                    <button type="button" onClick={() => { setSettingsOpen((v) => !v); setEpDrawerOpen(false); pokeUi(); }} aria-label="Cài đặt"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10">
                      <Settings2 size={18} />
                    </button>
                    {settingsOpen && (
                      <div className={`absolute bottom-11 right-0 z-30 max-h-[60vh] w-56 overflow-y-auto rounded-xl p-2 text-xs ${ctrlBg}`}>
                        <p className="px-2 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-wider text-white/45">Tốc độ</p>
                        <div className="flex flex-wrap gap-1 px-1">
                          {SPEEDS.map((s) => (
                            <button key={s} type="button" onClick={() => applySpeed(s)}
                              className={`rounded-md px-2 py-1 tabular-nums ${speed === s ? "bg-[#e85d3a] text-white" : "bg-white/[0.07] text-white/75 hover:bg-white/[0.14]"}`}>{s}x</button>
                          ))}
                        </div>
                        <p className="px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-white/45">Khung hình</p>
                        <div className="flex gap-1 px-1">
                          <button type="button" onClick={() => setAspect("contain")} className={`flex-1 rounded-md px-2 py-1 ${aspect === "contain" ? "bg-white text-black" : "bg-white/[0.07] text-white/75"}`}>Vừa khung</button>
                          <button type="button" onClick={() => setAspect("cover")} className={`flex-1 rounded-md px-2 py-1 ${aspect === "cover" ? "bg-white text-black" : "bg-white/[0.07] text-white/75"}`}>Lấp đầy</button>
                        </div>
                        {qualities.length > 0 && (
                          <>
                            <p className="px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-white/45">Chất lượng</p>
                            <button type="button" onClick={() => applyLevel(-1)} className={`block w-full rounded-md px-2 py-1.5 text-left ${currentLevel === -1 ? "text-[#e85d3a]" : "text-white/80 hover:bg-white/[0.08]"}`}>Auto</button>
                            {qualities.map((q) => (
                              <button key={q.index} type="button" onClick={() => applyLevel(q.index)} className={`block w-full rounded-md px-2 py-1.5 text-left ${currentLevel === q.index ? "text-[#e85d3a]" : "text-white/80 hover:bg-white/[0.08]"}`}>{q.label}</button>
                            ))}
                          </>
                        )}
                        {subtitles.length > 0 && (
                          <>
                            <p className="flex items-center gap-1 px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-white/45"><Captions size={11} /> Phụ đề</p>
                            <button type="button" onClick={() => applySubtitle(-1)} className={`block w-full rounded-md px-2 py-1.5 text-left ${activeSubtitle === -1 ? "text-[#e85d3a]" : "text-white/80 hover:bg-white/[0.08]"}`}>Tắt</button>
                            {subtitles.map((s) => (
                              <button key={s.index} type="button" onClick={() => applySubtitle(s.index)} className={`block w-full rounded-md px-2 py-1.5 text-left ${activeSubtitle === s.index ? "text-[#e85d3a]" : "text-white/80 hover:bg-white/[0.08]"}`}>{s.label}</button>
                            ))}
                            <div className="flex gap-1 px-1 pt-1">
                              {(["sm", "md", "lg"] as const).map((c) => (
                                <button key={c} type="button" onClick={() => setCaptionSize(c)} className={`flex-1 rounded-md px-2 py-1 ${captionSize === c ? "bg-white text-black" : "bg-white/[0.07] text-white/75"}`}>{c === "sm" ? "Nhỏ" : c === "md" ? "Vừa" : "Lớn"}</button>
                              ))}
                            </div>
                          </>
                        )}
                        <p className="flex items-center gap-1 px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-white/45"><Timer size={11} /> Hẹn giờ tắt</p>
                        <div className="flex flex-wrap gap-1 px-1 pb-1">
                          {SLEEP_OPTIONS.map((o) => (
                            <button key={o.value} type="button"
                              onClick={() => setSleep(o.value === 0 ? { kind: "off" } : { kind: "minutes", minutes: o.value, deadline: Date.now() + o.value * 60_000 })}
                              className={`rounded-md px-2 py-1 ${sleep.kind === "minutes" && sleep.minutes === o.value ? "bg-[#e85d3a] text-white" : "bg-white/[0.07] text-white/75 hover:bg-white/[0.14]"}`}>{o.label}</button>
                          ))}
                          <button type="button"
                            onClick={() => setSleep({ kind: "episode" })}
                            className={`rounded-md px-2 py-1 ${sleep.kind === "episode" ? "bg-[#e85d3a] text-white" : "bg-white/[0.07] text-white/75 hover:bg-white/[0.14]"}`}>Hết tập này</button>
                        </div>
                      </div>
                    )}
                  </div>

                  <button type="button" data-ctrl onClick={() => setLightsOff((v) => !v)} aria-label="Tắt đèn"
                    className={`hidden h-9 w-9 items-center justify-center rounded-full hover:bg-white/10 sm:inline-flex ${lightsOff ? "text-[#e85d3a]" : ""}`}>
                    {lightsOff ? <Sun size={18} /> : <MoonStar size={18} />}
                  </button>
                  <button type="button" data-ctrl onClick={() => void togglePip()} aria-label="PiP" className="hidden h-9 w-9 items-center justify-center rounded-full hover:bg-white/10 sm:inline-flex"><Icon name="pip-fill" size={18} /></button>
                  <button type="button" data-ctrl onClick={() => void toggleFullscreen()} aria-label="Fullscreen" className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10">{fullscreen ? <Icon name="fullscreen-exit-fill" size={19} /> : <Icon name="fullscreen-fill" size={19} />}</button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* In-player episode drawer (works inside fullscreen too) */}
        <AnimatePresence>
          {epDrawerOpen && episodeNames && onSelectEpisode && (
            <motion.div
              initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 34 }}
              data-ctrl
              className="absolute inset-y-0 right-0 z-40 flex w-64 flex-col bg-[#07080b]/95 backdrop-blur-md"
            >
              <div className="flex items-center justify-between border-b border-white/10 px-3 py-2.5">
                <span className="text-xs font-semibold text-white">Danh sách tập</span>
                <button type="button" onClick={() => setEpDrawerOpen(false)} aria-label="Đóng" className="text-white/60 hover:text-white"><X size={16} /></button>
              </div>
              {serverNames && serverNames.length > 1 && onSelectServer && (
                <div className="flex flex-wrap gap-1 border-b border-white/10 px-3 py-2">
                  {serverNames.map((s, i) => (
                    <button key={s + i} type="button" onClick={() => onSelectServer(i)}
                      className={`rounded-md px-2 py-1 text-[11px] ${i === currentServerIdx ? "bg-white text-black" : "bg-white/[0.08] text-white/70"}`}>{s}</button>
                  ))}
                </div>
              )}
              <div className="hide-scrollbar flex-1 overflow-y-auto p-2">
                {episodeNames.map((name, i) => (
                  <button key={name + i} type="button"
                    onClick={() => { onSelectEpisode(i); setEpDrawerOpen(false); }}
                    className={`mb-1 block w-full rounded-md px-3 py-2 text-left text-xs tabular-nums ${
                      i === currentEpisodeIdx ? "bg-[#e85d3a] font-semibold text-white" : i < (currentEpisodeIdx ?? -1) ? "bg-white/[0.1] text-white/60" : "text-white/80 hover:bg-white/[0.08]"
                    }`}>
                    {name}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Shortcuts panel (?) */}
        <AnimatePresence>
          {showKeys && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}
              data-ctrl
              className={`absolute left-1/2 top-1/2 z-40 w-72 -translate-x-1/2 -translate-y-1/2 rounded-2xl p-4 ${ctrlBg}`}
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Phím tắt</span>
                <button type="button" onClick={() => setShowKeys(false)} aria-label="Đóng" className="text-white/60 hover:text-white"><X size={14} /></button>
              </div>
              {SHORTCUTS.map((s) => (
                <div key={s.keys} className="flex items-center justify-between py-0.5 text-[11px]">
                  <kbd className="rounded bg-white/[0.1] px-1.5 py-0.5 font-mono text-[#e85d3a]">{s.keys}</kbd>
                  <span className="text-white/60">{s.desc}</span>
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Ended countdown (auto-next) */}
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
    </>
  );
}