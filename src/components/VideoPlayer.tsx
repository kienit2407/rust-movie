import { isVideoLetterbox } from "../utils/videoLetterbox";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import "../styles/player-mobile.css";
import Hls, { type Level } from "hls.js";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import Icon, {
  SkipBackIcon, SkipForwardIcon, ListBulletsIcon as ListVideo,
  MoonIcon as MoonStar,
  Settings as Gear, XIcon as X,
  CaretLeftIcon, CaretRightIcon, MonitorPlay,
  ArrowCounterClockwiseIcon as RotateCcw, SunIcon as Sun, ListChecksIcon as ListEnd,
  ArrowsOutIcon as Maximize, ArrowsInIcon as Minimize, PauseIcon as Pause,
  MiniPlayerIcon, PlayIcon as Play,
  SpeakerHighIcon as Volume2, SpeakerSlashIcon as VolumeX,
} from "./Icon";
import { Button } from "./reui/watch-primitives";
import CrabLoading from "./CrabLoading";
import { PLAYBACK_SEEK_STEPS } from "../utils/playbackSeek";
import { initialHlsLevel } from "../utils/playbackQuality";
import { startPlaybackWhenReady } from "../utils/playbackStartup";
import { PlayerSlider, type BufferedSpan } from "./PlayerSlider";
import { EpisodePicker } from "./EpisodePicker";
import { SourcePicker } from "./SourcePicker";
import { useApp } from "../context/AppContext";
import { useI18n } from "../i18n";
import { formatDurationMs, buildFallbackEmbedUrl } from "../utils/format";
import { DEFAULT_VIDEO_AMBIENT, type VideoAmbientSettings } from "../utils/videoAmbientSettings";
import { createCleanTimeline, findVerifiedAdBreaks, getAdSkipTarget, loadNativeAdBreaks, type AdRange } from "../utils/verifiedAdBreaks";

type MovieDestination = { title: string; onNavigate: () => void };
type PlayerSettingsPanel = "main" | "ambient" | "speed" | "seek" | "aspect" | "quality" | "subtitles" | "sleep";

export type MobilePlayerView = "inline" | "portrait" | "landscape";
export type MiniPlayerDock = { side: "left" | "right"; y: number };
const MINI_EDGE = 10;

export interface VideoPlayerProps {
  watchLayer?: {
    mini: boolean; touch: boolean; minimize: () => void; restore: () => void; close: () => void;
    dock: MiniPlayerDock | null; setDock: (dock: MiniPlayerDock) => void;
  };
  mobileView?: MobilePlayerView;
  onMobileView?: (view: MobilePlayerView) => void;
  portraitTransition?: boolean;
  returnToDetails?: ReactNode;
  onVideoElement?: (video: HTMLVideoElement | null) => void;
  ambient?: { settings: VideoAmbientSettings; onChange: (next: VideoAmbientSettings) => void; usingVideo: boolean };
  desktopTheater?: boolean;
  onToggleDesktopTheater?: () => void;
  m3u8Url: string;
  embedUrl: string;
  posterUrl?: string;
  title: string;
  episodeLabel: string;
  initialPositionMs?: number;
  hasNextEpisode: boolean;
  onNextEpisode: () => void;
  onAutoAdvance: () => void;
  previousMovie?: MovieDestination;
  nextMovie?: MovieDestination;
  onPlaybackPosition?: (positionMs: number) => void;
  onProgress?: (positionMs: number, durationMs: number, force?: boolean) => void;
  /** In-player episode switcher. */
  episodeNames?: string[];
  currentEpisodeIdx?: number;
  onSelectEpisode?: (idx: number) => void;
  /** In-player server switcher. */
  serverNames?: string[];
  sourcePosterUrl?: string;
  currentServerIdx?: number;
  onSelectServer?: (idx: number) => void;
}

interface Quality { label: string; index: number }
interface Osd { id: number; text: string; side: "left" | "right" | "center"; kind?: "autoplay" | "seek-thumb"; delta?: number }
interface SubtitleTrack { index: number; label: string }

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
const DOUBLE_TAP_MS = 280;
const UI_HIDE_MS = 3000;
const NEXT_EPISODE_GRACE_MS = 4_000;
const NEXT_UP_WINDOW_MS = 20_000; // next-episode card in last 20s
const HOLD_2X_MS = 300;
const COMPACT_HUD_QUERY = "(max-width: 639px), (pointer: coarse)";
const SLEEP_OPTIONS = [
  { value: 0, label: "Tắt" },
  { value: 15, label: "15 phút" },
  { value: 30, label: "30 phút" },
  { value: 45, label: "45 phút" },
  { value: 60, label: "60 phút" },
] as const;

const shortcutsFor = (seekSeconds: number, miniAvailable: boolean): { keys: string; desc: string }[] => [
  { keys: "Space / K", desc: "Phát / Tạm dừng" },
  { keys: "Giữ Space", desc: "Tua nhanh 2x" },
  { keys: "← → / J L", desc: `Tua ±${seekSeconds} giây` },
  { keys: "↑ ↓", desc: "Âm lượng" },
  { keys: "M", desc: "Tắt / Bật tiếng" },
  { keys: "F", desc: "Toàn màn hình" },
  ...(miniAvailable ? [{ keys: "I", desc: "Thu / Mở mini-player" }] : []),
  { keys: "T", desc: "Tắt đèn (Lights Off)" },
  { keys: "N", desc: "Tập tiếp theo" },
  { keys: "0–9", desc: "Nhảy tới 0–90%" },
  { keys: "?", desc: "Bảng phím tắt" },
];

function FadingTime({ value }: { value: string }) {
  const reduceMotion = useReducedMotion();
  if (reduceMotion) return <span>{value}</span>;
  const separator = value.lastIndexOf(":");
  const fadeGroup = (part: string) => (
    <span className="inline-grid">
      <AnimatePresence initial={false}>
        <motion.span key={part} className="col-start-1 row-start-1"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={{ duration: 0.65, ease: "easeInOut" }}>
          {part}
        </motion.span>
      </AnimatePresence>
    </span>
  );
  return <span data-playback-clock className="inline-flex items-baseline">
    {fadeGroup(value.slice(0, separator))}:{fadeGroup(value.slice(separator + 1))}
  </span>;
}

type OrientationLock = ScreenOrientation & { lock?: (o: string) => Promise<void> };
type SleepMode = { kind: "off" } | { kind: "minutes"; minutes: number; deadline: number } | { kind: "episode" };

// Toàn cục: đổi tập làm VideoPlayer remount (key đổi) — giữ cờ để tự vào lại
// fullscreen sau remount, tránh bị nhảy từ ngang về dọc khi chuyển tập.
let wasFullscreenBeforeRemount = false;

export default function VideoPlayer(props: VideoPlayerProps) {
  const {
    m3u8Url, embedUrl, posterUrl, title, episodeLabel, initialPositionMs,
    watchLayer, mobileView = "inline", onMobileView, portraitTransition, returnToDetails,
    desktopTheater, onToggleDesktopTheater, onVideoElement, ambient,
    hasNextEpisode, onNextEpisode, onAutoAdvance, previousMovie, nextMovie, onProgress, onPlaybackPosition,
    episodeNames, currentEpisodeIdx, onSelectEpisode,
    serverNames, currentServerIdx, onSelectServer, sourcePosterUrl,
  } = props;
  const { settings, updateSettings, authModalOpen, commandPaletteOpen } = useApp();
  const miniPlayer = Boolean(watchLayer?.mini);
  const mobileHud = Boolean(watchLayer?.touch);
  const mobileExpanded = mobileView !== "inline" && !miniPlayer;
  const displayMode = miniPlayer ? "mini" : mobileView;
  const seekSeconds = settings.playbackSeekSeconds;
  const preferredQuality = settings.defaultQuality;
  const preferredSpeed = SPEEDS.find((value) => value === settings.playbackSpeed) ?? 1;
  const { t } = useI18n();

  const videoRef = useRef<HTMLVideoElement>(null);
  const bindVideo = useCallback((element: HTMLVideoElement | null) => {
    videoRef.current = element;
    onVideoElement?.(element);
  }, [onVideoElement]);
  const wrapRef = useRef<HTMLDivElement>(null);
  const mobileFullscreen = useRef<{ native: boolean; kind: "element" | "video" } | null>(null);
  const miniGesture = useRef<{ id: number; x: number; y: number; rect: DOMRect; moved: boolean } | null>(null);
  const ignoreMiniClick = useRef(false);
  const [miniDrag, setMiniDrag] = useState<{ left: number; top: number } | null>(null);
  const startMiniDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || !event.isPrimary) return;
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    ignoreMiniClick.current = false;
    miniGesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, rect, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const miniPoint = (event: PointerEvent<HTMLButtonElement>, gesture: NonNullable<typeof miniGesture.current>) => {
    const maxX = Math.max(MINI_EDGE, window.innerWidth - gesture.rect.width - MINI_EDGE);
    const maxY = Math.max(MINI_EDGE, window.innerHeight - gesture.rect.height - MINI_EDGE);
    return {
      left: Math.max(MINI_EDGE, Math.min(maxX, gesture.rect.left + event.clientX - gesture.x)),
      top: Math.max(MINI_EDGE, Math.min(maxY, gesture.rect.top + event.clientY - gesture.y)),
      maxY,
    };
  };
  const moveMini = (event: PointerEvent<HTMLButtonElement>) => {
    const gesture = miniGesture.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    if (!gesture.moved && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 7) return;
    gesture.moved = true;
    ignoreMiniClick.current = true;
    const { left, top } = miniPoint(event, gesture);
    setMiniDrag({ left, top });
  };
  const endMiniDrag = (event: PointerEvent<HTMLButtonElement>, canceled = false) => {
    const gesture = miniGesture.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    miniGesture.current = null;
    const moved = gesture.moved || Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) >= 7;
    if (moved) ignoreMiniClick.current = true;
    if (moved && !canceled) {
      event.preventDefault();
      // Safari may dispatch the drag's trailing click to the page below the moving mini player.
      const guard = new AbortController();
      document.addEventListener("click", (click) => {
        if (!click.clientX && !click.clientY && !click.detail) return;
        click.preventDefault();
        click.stopImmediatePropagation();
        guard.abort();
      }, { capture: true, signal: guard.signal });
      document.addEventListener("pointerdown", () => guard.abort(), { capture: true, once: true, signal: guard.signal });
      window.setTimeout(() => guard.abort(), 450);
      const { left, top, maxY } = miniPoint(event, gesture);
      watchLayer?.setDock({
        side: left + gesture.rect.width / 2 < window.innerWidth / 2 ? "left" : "right",
        y: (top - MINI_EDGE) / Math.max(1, maxY - MINI_EDGE),
      });
    }
    setMiniDrag(null);
  };
  const miniStyle = miniPlayer && (miniDrag || watchLayer?.dock)
    ? ({ "--mini-y": watchLayer?.dock?.y, ...miniDrag } as CSSProperties)
    : undefined;
  const hlsRef = useRef<Hls | null>(null);
  const hideTimer = useRef<number | null>(null);
  const progressTimer = useRef<number | null>(null);
  const seekedRef = useRef(false);
  const endedRef = useRef(false);
  const startupRef = useRef<(() => void) | null>(null);
  const cancelStartupPlayback = useCallback(() => {
    startupRef.current?.();
    startupRef.current = null;
  }, []);
  const osdId = useRef(0);
  const isSpaceDown = useRef(false);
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
  const swipeRef = useRef<{ x: number; y: number; half: "left" | "right"; active: boolean; moved: boolean; letterbox: boolean; startLevel: number } | null>(null);
  const swipeHudTimer = useRef<number | null>(null);
  const ignoreClickRef = useRef(false);
  const sleepTimerRef = useRef<number | null>(null);

  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [pictureRatio, setPictureRatio] = useState(0);
  const [buffered, setBuffered] = useState<BufferedSpan[]>([]);
  const [fullscreen, setFullscreen] = useState(false);
  const [uiVisible, setUiVisible] = useState(true);
  const [qualities, setQualities] = useState<Quality[]>([]);
  const [currentLevel, setCurrentLevel] = useState(-1);
  const [speed, setSpeed] = useState<number>(preferredSpeed);
  const [useEmbed, setUseEmbed] = useState(false);
  const [fatalError, setFatalError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [osd, setOsd] = useState<Osd | null>(null);

  const [loading, setLoading] = useState(true);
  const [buffering, setBuffering] = useState(false);
  const [skipAds, setSkipAds] = useState(() => {
    try { return localStorage.getItem("rustmovie:skip-verified-ads:v1") !== "off"; }
    catch { return true; }
  });
  const [adPlan, setAdPlan] = useState<{ ranges: AdRange[]; duration: number } | null>(null);
  const [adSkipped, setAdSkipped] = useState(0);
  const cleanTimeline = useMemo(() => createCleanTimeline(
    skipAds && adPlan && Math.abs(durationMs / 1000 - adPlan.duration) <= 1 ? adPlan.ranges : [],
    durationMs / 1000,
  ), [skipAds, adPlan, durationMs]);
  const shownDurationMs = cleanTimeline.duration * 1000;
  const shownPositionMs = cleanTimeline.toClean(positionMs / 1000) * 1000;
  const shownBuffered = useMemo(() => {
    if (!cleanTimeline.cuts.length || !durationMs || !shownDurationMs) return buffered;
    const mapped: BufferedSpan[] = [];
    for (const [a,b] of buffered) {
      const lo = cleanTimeline.toClean(a * durationMs / 100_000) / cleanTimeline.duration * 100;
      const hi = cleanTimeline.toClean(b * durationMs / 100_000) / cleanTimeline.duration * 100;
      if (hi <= lo) continue;
      const prev = mapped.at(-1);
      if (prev && lo <= prev[1] + .01) mapped[mapped.length-1] = [prev[0],Math.max(prev[1],hi)];
      else mapped.push([lo,hi]);
    }
    return mapped;
  }, [cleanTimeline, buffered, durationMs, shownDurationMs]);
  const adCoverRef = useRef<HTMLCanvasElement>(null);
  const adTransitionCleanup = useRef<(() => void) | null>(null);
  const clearAdTransition = useCallback(() => {
    adTransitionCleanup.current?.();
    adTransitionCleanup.current = null;
    if (adCoverRef.current) adCoverRef.current.hidden = true;
  }, []);
  useEffect(() => clearAdTransition, [clearAdTransition, m3u8Url, currentEpisodeIdx, useEmbed]);
  const jumpAcrossAd = useCallback((video: HTMLVideoElement, target: number, safeFrame: boolean) => {
    const cover = adCoverRef.current;
    // Freeze only the last already-decoded film frame. No extra video requests.
    if (cover && cover.hidden) {
      const width = Math.min(video.videoWidth || 1, 1280);
      cover.width = width;
      cover.height = Math.max(1, Math.round(width * (video.videoHeight || 1) / (video.videoWidth || 1)));
      cover.style.objectFit = getComputedStyle(video).objectFit;
      const context = cover.getContext("2d");
      context?.clearRect(0, 0, cover.width, cover.height);
      if (safeFrame && video.readyState >= 2 && !video.seeking) {
        try { context?.drawImage(video, 0, 0, cover.width, cover.height); } catch { /* black while seeking */ }
      }
      cover.hidden = false;
    }
    adTransitionCleanup.current?.();
    let frame: number | undefined;
    let done = false;
    let paint: number | undefined;
    const cleanup = () => {
      if (frame !== undefined) video.cancelVideoFrameCallback?.(frame);
      if (timer !== undefined) window.clearTimeout(timer);
      if (paint !== undefined) window.cancelAnimationFrame(paint);
      video.removeEventListener("seeked", inspect);
      video.removeEventListener("error", finish);
    };
    const finish = () => {
      if (done) return;
      done = true;
      cleanup();
      adTransitionCleanup.current = null;
      if (cover) cover.hidden = true;
    };
    const inspect = () => {
      if (video.seeking || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
      if (video.paused || typeof video.requestVideoFrameCallback !== "function") {
        // iOS may not dispatch a fresh video-frame callback after a paused seek.
        // Wait for the newly decoded target and two compositor ticks instead.
        paint = requestAnimationFrame(() => {
          paint = requestAnimationFrame(() => {
            if (!video.seeking && Math.abs(video.currentTime - target) < .15) finish();
          });
        });
      }
    };
    const awaitFrame = () => {
      frame = video.requestVideoFrameCallback((_now, meta) => {
        frame = undefined;
        if (!video.seeking && meta.mediaTime >= target - .12 && Math.abs(video.currentTime - target) < 1) finish();
        else if (!done) awaitFrame();
      });
    };
    adTransitionCleanup.current = cleanup;
    video.addEventListener("seeked", inspect);
    video.addEventListener("error", finish, { once: true });
    if (typeof video.requestVideoFrameCallback === "function") awaitFrame();
    // Do not leave a frozen screen if the browser never returns a new frame.
    const timer = window.setTimeout(finish, 2500);
    video.currentTime = target;
  }, []);
  const seekTo = useCallback((video: HTMLVideoElement, requested: number) => {
    const target = skipAds && adPlan && Math.abs(video.duration - adPlan.duration) <= 1
      ? getAdSkipTarget(adPlan.ranges, requested, video.duration) : null;
    if (target !== null) {
      const safeFrame = !adPlan!.ranges.some(r => video.currentTime > r.start && video.currentTime < r.end);
      jumpAcrossAd(video, target, safeFrame);
      setAdSkipped(count => count + 1);
      return target;
    }
    clearAdTransition();
    video.currentTime = requested;
    return requested;
  }, [skipAds, adPlan, jumpAcrossAd, clearAdTransition]);

  const seekClean = useCallback((video: HTMLVideoElement, requested: number) => {
    if (!cleanTimeline.cuts.length) return seekTo(video, requested);
    const target = cleanTimeline.toSource(requested);
    const from = video.currentTime;
    const crossesCut = cleanTimeline.cuts.some(r => Math.min(from,target) <= r.start && Math.max(from,target) >= r.end);
    if (crossesCut) {
      jumpAcrossAd(video, target, !cleanTimeline.cuts.some(r => from > r.start && from < r.end));
      return target;
    }
    return seekTo(video, target);
  }, [cleanTimeline, seekTo, jumpAcrossAd]);

  useEffect(() => {
    try { localStorage.setItem("rustmovie:skip-verified-ads:v1", skipAds ? "on" : "off"); } catch { /* session only */ }
  }, [skipAds]);


  // --- New Netflix-grade feature state -------------------------------------
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsPanel, setSettingsPanel] = useState<PlayerSettingsPanel>("main");
  const settingsMenuRef = useRef<HTMLDivElement>(null);
  const previousSettingsPanel = useRef<PlayerSettingsPanel>("main");
  useEffect(() => {
    if (!settingsOpen) { previousSettingsPanel.current = "main"; return; }
    if (previousSettingsPanel.current === settingsPanel) return;
    const previous = previousSettingsPanel.current;
    previousSettingsPanel.current = settingsPanel;
    settingsMenuRef.current?.querySelector<HTMLButtonElement>(settingsPanel === "main"
      ? `[data-player-settings-row="${previous}"]` : "[data-player-settings-back]")?.focus({ preventScroll: true });
  }, [settingsOpen, settingsPanel]);
  const [compactHud, setCompactHud] = useState(() => window.matchMedia(COMPACT_HUD_QUERY).matches);
  useEffect(() => {
    const query = window.matchMedia(COMPACT_HUD_QUERY);
    const sync = () => setCompactHud(query.matches);
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    if (!settingsOpen || compactHud) return;
    const panel = settingsMenuRef.current;
    const trigger = wrapRef.current?.querySelector("[data-player-settings-trigger]");
    if (trigger?.matches(":focus-visible") && document.activeElement === trigger) {
      panel?.querySelector<HTMLButtonElement>(".player-settings-row")?.focus({ preventScroll: true });
    }
    const dismiss = (event: globalThis.PointerEvent) => {
      if (!(event.target instanceof Node) || panel?.contains(event.target) || trigger?.contains(event.target)) return;
      setSettingsOpen(false);
      setSettingsPanel("main");
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [settingsOpen, compactHud]);
  const [epDrawerOpen, setEpDrawerOpen] = useState(false);
  const [lightsOff, setLightsOff] = useState(false);
  const [aspect, setAspect] = useState<"contain" | "cover">("contain");
  const [timeMode, setTimeMode] = useState<"total" | "remaining">("total");
  const [holdPill, setHoldPill] = useState(false);
  const [nextCardDismissed, setNextCardDismissed] = useState(false);
  const [finished, setFinished] = useState<"ended" | "sleep" | null>(null);
  const [nextSeconds, setNextSeconds] = useState(NEXT_EPISODE_GRACE_MS / 1_000);
  const [sleep, setSleep] = useState<SleepMode>({ kind: "off" });
  const [subtitles, setSubtitles] = useState<SubtitleTrack[]>([]);
  const [activeSubtitle, setActiveSubtitle] = useState(-1);
  const [captionSize, setCaptionSize] = useState<"sm" | "md" | "lg">("md");
  const [brightness, setBrightness] = useState(1);
  const [swipeHud, setSwipeHud] = useState<{ type: "volume" | "brightness"; pct: number } | null>(null);
  const [showKeys, setShowKeys] = useState(false);

  useEffect(() => { uiVisibleRef.current = uiVisible; }, [uiVisible]);
  useEffect(() => () => {
    for (const timer of [tapTimer, holdTimer, swipeHudTimer]) {
      if (timer.current != null) window.clearTimeout(timer.current);
    }
  }, []);

  const showOsd = useCallback((text: string, side: Osd["side"] = "center", kind?: Osd["kind"]) => {
    osdId.current += 1;
    setOsd({ id: osdId.current, text, side, kind });
  }, []);

  useEffect(() => {
    if (!osd) return;
    const id = window.setTimeout(() => setOsd(null), 900);
    return () => window.clearTimeout(id);
  }, [osd]);

  useEffect(() => {
    setSpeed(preferredSpeed);
    const video = videoRef.current;
    if (video) {
      video.defaultPlaybackRate = preferredSpeed;
      video.playbackRate = preferredSpeed;
    }
  }, [preferredSpeed]);

  // Attach source: hls.js when supported, native HLS on WebKit, iframe fallback.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || useEmbed) return;
    if (!m3u8Url) { if (embedUrl) setUseEmbed(true); else { setFatalError(true); setLoading(false); } return; }
    setLoading(true);
    setFatalError(false);
    setQualities([]);
    setCurrentLevel(-1);
    setAdPlan(null);
    setAdSkipped(0);
    setPositionMs(0);
    setDurationMs(0);
    setPictureRatio(0);
    setBuffered([]);
    setBuffering(false);
    setSubtitles([]);
    setActiveSubtitle(-1);
    seekedRef.current = false;
    endedRef.current = false;
    setFinished(null);
    startupRef.current = startPlaybackWhenReady(video);
    if (!/\.mp4(?:[?#]|$)/i.test(m3u8Url) && Hls.isSupported()) {
      const hls = new Hls({ autoStartLoad: false });
      hlsRef.current = hls;
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        setQualities(data.levels.map((l: Level, i: number) => ({ label: l.height ? `${l.height}p` : `${Math.round(l.bitrate / 1000)}k`, index: i })));
        const level = initialHlsLevel(preferredQuality, data.levels.map((rendition) => rendition.height));
        if (level >= 0) hls.startLevel = level;
        hls.startLoad();
      });
      let generation = 0;
      hls.on(Hls.Events.LEVEL_LOADED, (_evt, { details }) => {
        const revision = ++generation;
        setAdPlan(null);
        if (details.live || !details.fragments.length) return;
        const segments = details.fragments.map(f => ({ url: f.url, start: f.start, duration: f.duration, cc: f.cc }));
        const last = segments[segments.length - 1];
        void findVerifiedAdBreaks(segments).then(ranges => {
          if (generation === revision) setAdPlan({ ranges, duration: last.start + last.duration });
        });
      });
      hls.on(Hls.Events.ERROR, (_evt, data) => { if (data.fatal) { cancelStartupPlayback(); setFatalError(true); setLoading(false); } });
      hls.loadSource(m3u8Url);
      return () => { cancelStartupPlayback(); generation++; hls.destroy(); hlsRef.current = null; };
    }
    const abort = new AbortController();
    if (!/\.mp4(?:[?#]|$)/i.test(m3u8Url)) {
      void loadNativeAdBreaks(m3u8Url, abort.signal).then(plan => {
        if (!abort.signal.aborted) setAdPlan(plan);
      });
    }
    video.src = m3u8Url;
    return () => { cancelStartupPlayback(); abort.abort(); video.removeAttribute("src"); video.load(); };
  }, [m3u8Url, embedUrl, useEmbed, retryKey, preferredQuality, currentEpisodeIdx, cancelStartupPlayback]);

  // No second video/download: extend the existing HLS forward buffer near a
  // verified break, then seek on the same media element and original timeline.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || useEmbed || !skipAds || !adPlan?.ranges.length) return;
    const hls = hlsRef.current;
    const normalBuffer = hls?.config.maxBufferLength ?? 30;
    let frame: number | undefined;
    let lastSeek: number | null = null;
    const restoreBuffer = () => { if (hls) hls.config.maxBufferLength = normalBuffer; };
    function cancelFrame() {
      if (frame !== undefined) video?.cancelVideoFrameCallback?.(frame);
      frame = undefined;
    }
    function check(mediaTime?: number) {
      if (!video || video.paused || video.seeking || !Number.isFinite(video.duration) ||
        Math.abs(video.duration - adPlan!.duration) > 1) { restoreBuffer(); return; }
      const time = Math.max(video.currentTime, typeof mediaTime === "number" ? mediaTime : video.currentTime);
      const range = adPlan!.ranges.find(r => r.end > time && r.start - time <= 14);
      if (lastSeek !== null && getAdSkipTarget(adPlan!.ranges, time, video.duration) !== lastSeek) lastSeek = null;
      if (!range) { restoreBuffer(); cancelFrame(); return; }
      if (hls) hls.config.maxBufferLength = Math.max(normalBuffer, Math.min(52, range.end - time + 4));
      const target = getAdSkipTarget(adPlan!.ranges, time, video.duration);
      if (target !== null && lastSeek !== target) {
        lastSeek = target;
        cancelFrame();
        restoreBuffer();
        jumpAcrossAd(video, target, time <= range.start + .10);
        setAdSkipped(count => count + 1);
        return;
      }
      if (frame === undefined && range.start - time <= 1.5 && video.requestVideoFrameCallback) {
        frame = video.requestVideoFrameCallback((_now, metadata) => { frame = undefined; check(metadata.mediaTime); });
      }
    }
    const checkCurrent = () => check();
    const redirectExternalSeek = () => {
      if (Math.abs(video.duration - adPlan.duration) > 1) return;
      const target = getAdSkipTarget(adPlan.ranges, video.currentTime, video.duration);
      if (target !== null && lastSeek !== target) {
        lastSeek = target;
        jumpAcrossAd(video, target, false);
        setAdSkipped(count => count + 1);
      }
    };
    video.addEventListener("seeking", redirectExternalSeek);
    video.addEventListener("timeupdate", checkCurrent);
    video.addEventListener("playing", checkCurrent);
    video.addEventListener("seeked", checkCurrent);
    check();
    return () => {
      cancelFrame(); restoreBuffer();
      video.removeEventListener("seeking", redirectExternalSeek);
      video.removeEventListener("timeupdate", checkCurrent);
      video.removeEventListener("playing", checkCurrent);
      video.removeEventListener("seeked", checkCurrent);
    };
  }, [adPlan, skipAds, useEmbed, jumpAcrossAd]);

  const finishPlayback = useCallback(() => {
    if (endedRef.current) return;
    endedRef.current = true;
    cancelStartupPlayback();
    // HLS can report a confirmed end without the browser's native ended event.
    videoRef.current?.pause();
    setBuffering(false);
    setPlaying(false);
    setUiVisible(true);
    setFinished(sleep.kind === "episode" ? "sleep" : "ended");
  }, [sleep.kind, cancelStartupPlayback]);

  useEffect(() => {
    const hls = hlsRef.current;
    if (!hls) return;
    hls.on(Hls.Events.MEDIA_ENDED, finishPlayback);
    return () => { hls.off(Hls.Events.MEDIA_ENDED, finishPlayback); };
  }, [m3u8Url, embedUrl, useEmbed, retryKey, preferredQuality, currentEpisodeIdx, finishPlayback]);

  const willAutoAdvance = finished === "ended" && settings.autoNextEpisode && hasNextEpisode;
  useEffect(() => {
    if (!willAutoAdvance) return;
    const deadline = performance.now() + NEXT_EPISODE_GRACE_MS;
    let timer: number;
    const tick = () => {
      if (!endedRef.current) return;
      const left = deadline - performance.now();
      if (left <= 0) {
        onAutoAdvance();
        return;
      }
      setNextSeconds(Math.ceil(left / 1_000));
      timer = window.setTimeout(tick, left % 1_000 || 1_000);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [willAutoAdvance, onAutoAdvance]);

  const replayEpisode = () => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration)) return;
    cancelStartupPlayback();
    endedRef.current = false;
    setFinished(null);
    setNextCardDismissed(false);
    video.currentTime = 0;
    onPlaybackPosition?.(0);
    void video.play().catch(() => undefined);
  };

  // Progress reporting (5s) + resume seek + lifecycle auto-save.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || useEmbed) return;
    let latest = { position: 0, duration: 0 };
    const samplePlayhead = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        latest = { position: video.currentTime * 1000, duration: video.duration * 1000 };
      }
      return latest;
    };
    const report = (force = false) => {
      const { position, duration } = samplePlayhead();
      if (duration > 0) onProgress?.(position, duration, force);
    };
    const reportNow = () => report(true);
    const onVideoResize = () => {
      if (video.videoWidth > 0 && video.videoHeight > 0) setPictureRatio(video.videoWidth / video.videoHeight);
    };
    const onMeta = () => {
      setDurationMs(video.duration * 1000);
      onVideoResize();
      setLoading(false);
      setNextCardDismissed(false);
      // Collect subtitle tracks for the settings menu.
      const tracks: SubtitleTrack[] = [];
      Array.from(video.textTracks).forEach((tr, i) => {
        if (tr.kind === "subtitles" || tr.kind === "captions") tracks.push({ index: i, label: tr.label || `Phụ đề ${i + 1}` });
      });
      setSubtitles(tracks);
      if (!seekedRef.current && initialPositionMs && initialPositionMs > 0 && Number.isFinite(video.duration)) {
        seekedRef.current = true;
        video.currentTime = Math.min(initialPositionMs / 1000, Math.max(0, video.duration - 0.5));
      }
    };
    const onBuffer = () => {
      const ranges = video.buffered;
      const duration = video.duration;
      const next: BufferedSpan[] = [];
      if (Number.isFinite(duration) && duration > 0) {
        for (let i = 0; i < ranges.length; i++) {
          const start = Math.max(0, ranges.start(i) / duration * 100);
          const end = Math.min(100, ranges.end(i) / duration * 100);
          if (end > start) next.push([start, end]);
        }
      }
      setBuffered((current) => current.length === next.length
        && current.every(([start, end], i) => start === next[i][0] && end === next[i][1]) ? current : next);
    };
    const onTime = () => {
      samplePlayhead();
      setPositionMs(video.currentTime * 1000);
      // Ignore the transient zero while the replacement media still awaits its resume seek.
      // Otherwise a rapid source switch could overwrite the pending shared playhead.
      if (video.readyState >= HTMLMediaElement.HAVE_METADATA && (!(initialPositionMs && initialPositionMs > 0) || seekedRef.current)) {
        onPlaybackPosition?.(video.currentTime * 1000);
      }
      onBuffer();
    };
    const onWaiting = () => setBuffering(true);
    const onPlaying = () => setBuffering(false);
    const onCanPlay = () => setBuffering(false);
    const onVis = () => { if (document.visibilityState === "hidden") reportNow(); };
    video.addEventListener("loadedmetadata", onMeta);
    video.addEventListener("resize", onVideoResize);
    video.addEventListener("timeupdate", onTime);
    video.addEventListener("progress", onBuffer);
    video.addEventListener("durationchange", onBuffer);
    video.addEventListener("emptied", onBuffer);
    video.addEventListener("pause", reportNow);
    video.addEventListener("seeked", reportNow);
    video.addEventListener("waiting", onWaiting);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("canplay", onCanPlay);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", reportNow);
    progressTimer.current = window.setInterval(() => report(), 5_000);
    return () => {
      video.removeEventListener("loadedmetadata", onMeta);
      video.removeEventListener("resize", onVideoResize);
      video.removeEventListener("timeupdate", onTime);
      video.removeEventListener("progress", onBuffer);
      video.removeEventListener("durationchange", onBuffer);
      video.removeEventListener("emptied", onBuffer);
      video.removeEventListener("pause", reportNow);
      video.removeEventListener("seeked", reportNow);
      video.removeEventListener("waiting", onWaiting);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("canplay", onCanPlay);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", reportNow);
      if (progressTimer.current) window.clearInterval(progressTimer.current);
      if (samplePlayhead().position > 0) reportNow();
    };
  }, [useEmbed, m3u8Url, currentEpisodeIdx, initialPositionMs, onProgress, onPlaybackPosition]);

  // Keep controls visible while paused, keyboard-focused, or an overlay is open.
  const pokeUi = useCallback(() => {
    setUiVisible(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      const v = videoRef.current;
      if (!v || wrapRef.current?.querySelector(":focus-visible, .player-slider[data-dragging]")) return;
      if (window.matchMedia("(hover: hover)").matches &&
          wrapRef.current?.querySelector("[data-player-control-cluster] .watch-control:hover, [data-volume-control] .watch-control:hover")) return;
      if (settingsOpen || epDrawerOpen || showKeys) return;
      if (!v.paused) setUiVisible(false);
    }, UI_HIDE_MS);
  }, [settingsOpen, epDrawerOpen, showKeys]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    cancelStartupPlayback();
    if (video.paused) void video.play().catch(() => undefined);
    else video.pause();
    pokeUi();
  }, [pokeUi, cancelStartupPlayback]);

  const seekBy = useCallback((deltaSec: number) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration)) return;
    const target = Math.max(0, Math.min(cleanTimeline.duration || Infinity, cleanTimeline.toClean(video.currentTime) + deltaSec));
    const actual = seekClean(video, target);
    setPositionMs(actual * 1000);
    if (mobileHud) {
      showOsd(`${deltaSec > 0 ? "+" : ""}${deltaSec}s`, deltaSec > 0 ? "right" : "left");
    } else {
      const id = ++osdId.current;
      setOsd((previous) => {
        const prior = previous?.kind === "seek-thumb" ? previous.delta : undefined;
        const total = prior !== undefined && Math.sign(prior) === Math.sign(deltaSec) ? prior + deltaSec : deltaSec;
        return { id, text: `${total > 0 ? "+" : ""}${total}s`, side: "center", kind: "seek-thumb", delta: total };
      });
    }
    pokeUi();
  }, [pokeUi, showOsd, seekClean, cleanTimeline, mobileHud]);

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
    if (wrapRef.current?.hasAttribute("data-mobile-player")) {
      // A source change can replace the fullscreen element before its exit
      // event reaches the old player. Never carry that mode to a new element.
      wasFullscreenBeforeRemount = false;
      if (mobileView === "landscape" && !mobileFullscreen.current) {
        unlockOrientation();
        onMobileView?.("inline");
      }
      return;
    }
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

  const changeMobileView = async (view: MobilePlayerView) => {
    setSettingsOpen(false);
    setEpDrawerOpen(false);
    setUiVisible(true);
    const wrap = wrapRef.current as (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void }) | null;
    const video = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void; webkitExitFullscreen?: () => void; webkitDisplayingFullscreen?: boolean }) | null;
    const doc = document as Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void };
    if (!wrap) return;
    if (view !== "landscape") {
      mobileFullscreen.current = null;
      onMobileView?.(view);
      try {
        if (doc.fullscreenElement === wrap) await doc.exitFullscreen();
        else if (doc.webkitFullscreenElement === wrap) await doc.webkitExitFullscreen?.();
        else if (video?.webkitDisplayingFullscreen) video.webkitExitFullscreen?.();
      } catch { /* Browser may already have exited. */ }
      unlockOrientation();
      return;
    }
    if (mobileFullscreen.current) return;
    const request: { native: boolean; kind: "element" | "video" } = { native: false, kind: "element" };
    mobileFullscreen.current = request;
    const entered = () => {
      if (mobileFullscreen.current !== request) return false;
      request.native = true;
      onMobileView?.("landscape");
      return true;
    };
    const requestElementFullscreen = async () => {
      if (typeof wrap.requestFullscreen === "function" && doc.fullscreenEnabled !== false) {
        try { await wrap.requestFullscreen(); return doc.fullscreenElement === wrap; } catch { /* try WebKit */ }
      }
      if (wrap.webkitRequestFullscreen) {
        try { await wrap.webkitRequestFullscreen(); return doc.webkitFullscreenElement === wrap; } catch { /* try native video */ }
      }
      return false;
    };
    // Invoke Safari video fullscreen synchronously when element fullscreen is
    // unsupported: iOS requires the originating user gesture.
    const elementSupported = (typeof wrap.requestFullscreen === "function" && doc.fullscreenEnabled !== false) || wrap.webkitRequestFullscreen;
    if (elementSupported && await requestElementFullscreen()) {
      if (!entered()) {
        if (doc.fullscreenElement === wrap) await doc.exitFullscreen().catch(() => undefined);
        else if (doc.webkitFullscreenElement === wrap) await doc.webkitExitFullscreen?.();
        return;
      }
      try {
        await (screen.orientation as OrientationLock | undefined)?.lock?.("landscape");
        if (mobileFullscreen.current !== request && !mobileFullscreen.current) unlockOrientation();
      } catch { /* Stay fullscreen; the user can physically rotate the device. */ }
      return;
    }
    if (mobileFullscreen.current !== request) return;
    if (video?.webkitEnterFullscreen) {
      try {
        request.kind = "video";
        video.webkitEnterFullscreen();
        if (video.webkitDisplayingFullscreen) entered();
        // A void WebKit method can be silently denied. Wait for the native
        // begin event instead of faking fullscreen in the page.
        window.setTimeout(() => {
          if (mobileFullscreen.current === request && !request.native) {
            mobileFullscreen.current = null;
            showOsd("Trình duyệt không hỗ trợ toàn màn hình");
          }
        }, 1000);
        return;
      } catch { /* Unsupported or denied by the browser. */ }
    }
    mobileFullscreen.current = null;
    showOsd("Trình duyệt không hỗ trợ toàn màn hình");
  };

  useEffect(() => {
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    const video = videoRef.current;
    const onFs = () => {
      const fs = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
      setFullscreen(fs);
      wasFullscreenBeforeRemount = fs && !wrapRef.current?.hasAttribute("data-mobile-player");
      const request = mobileFullscreen.current;
      if (fs && request?.kind === "element" && (doc.fullscreenElement || doc.webkitFullscreenElement) === wrapRef.current) {
        request.native = true;
        onMobileView?.("landscape");
      } else if (!fs && request?.kind !== "video") {
        unlockOrientation();
        if (request?.native) {
          mobileFullscreen.current = null;
          onMobileView?.("inline");
        }
      }
    };
    const onWebkitBegin = () => {
      setFullscreen(true);
      const mobile = wrapRef.current?.hasAttribute("data-mobile-player");
      wasFullscreenBeforeRemount = !mobile;
      if (mobile && mobileFullscreen.current) {
        mobileFullscreen.current.native = true;
        onMobileView?.("landscape");
      }
    };
    const onWebkitEnd = () => {
      setFullscreen(false);
      wasFullscreenBeforeRemount = false;
      unlockOrientation();
      if (mobileFullscreen.current) {
        mobileFullscreen.current = null;
        onMobileView?.("inline");
      }
    };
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
  }, [unlockOrientation, onMobileView]);

  // --- Sleep timer ------------------------------------------------------------
  useEffect(() => {
    if (sleep.kind !== "minutes") {
      if (sleepTimerRef.current) { window.clearInterval(sleepTimerRef.current); sleepTimerRef.current = null; }
      return;
    }
    sleepTimerRef.current = window.setInterval(() => {
      if (Date.now() >= sleep.deadline) {
        const v = videoRef.current;
        cancelStartupPlayback();
        if (v) v.pause();
        setSleep({ kind: "off" });
        showOsd("Hẹn giờ: đã tạm dừng");
      }
    }, 1000);
    return () => { if (sleepTimerRef.current) window.clearInterval(sleepTimerRef.current); };
  }, [sleep, showOsd, cancelStartupPlayback]);

  const closePlayerSettings = useCallback(() => {
    setSettingsOpen(false);
    wrapRef.current?.querySelector<HTMLButtonElement>('[aria-label="Cài đặt"]')?.focus({ preventScroll: true });
  }, []);

  const closeEpisodeDrawer = useCallback(() => {
    setEpDrawerOpen(false);
    wrapRef.current?.querySelector<HTMLButtonElement>('[aria-label="Danh sách tập"]')?.focus({ preventScroll: true });
  }, []);

  // --- Keyboard shortcuts (desktop) --------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const k = e.key.toLowerCase();
      if (k === "escape") { if (settingsOpen) closePlayerSettings(); if (epDrawerOpen) closeEpisodeDrawer(); setShowKeys(false); return; }
      if (k === "i" && watchLayer && !mobileHud) {
        if (e.defaultPrevented || e.repeat || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey ||
          (el instanceof HTMLElement && el.closest("input, textarea, select, [contenteditable]:not([contenteditable=false])")) ||
          authModalOpen || commandPaletteOpen || settingsOpen || epDrawerOpen || showKeys ||
          document.querySelector('dialog[open], [role="dialog"]:not([hidden])') ||
          wrapRef.current?.closest("[data-watch-settling], [data-watch-morph]")) return;
        e.preventDefault();
        if (watchLayer.mini) watchLayer.restore();
        else if (fullscreen) void toggleFullscreen().then(watchLayer.minimize);
        else watchLayer.minimize();
        return;
      }
      if (el?.closest("input, textarea, select, button, a, [contenteditable=true]") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (k === " ") {
        e.preventDefault();
        if (!e.repeat) { isSpaceDown.current = true; startHold(); }
        return;
      }
      switch (k) {
        case "k": togglePlay(); break;
        case "arrowleft": e.preventDefault(); seekBy(-seekSeconds); break;
        case "arrowright": e.preventDefault(); seekBy(seekSeconds); break;
        case "j": seekBy(-seekSeconds); break;
        case "l": seekBy(seekSeconds); break;
        case "arrowup": e.preventDefault(); changeVolume(0.05); break;
        case "arrowdown": e.preventDefault(); changeVolume(-0.05); break;
        case "m": toggleMute(); break;
        case "f": void toggleFullscreen(); break;
        case "t": setLightsOff((v) => !v); break;
        case "n": if (hasNextEpisode) onNextEpisode(); break;
        case "?": setShowKeys((v) => !v); break;
        default: {
          if (/^[0-9]$/.test(k)) {
            const v = videoRef.current;
            if (v && Number.isFinite(v.duration)) {
              seekClean(v, (Number(k) / 10) * cleanTimeline.duration);
              showOsd(`${Number(k) * 10}%`, "center", mobileHud ? undefined : "seek-thumb");
              pokeUi();
            }
          }
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === " " && isSpaceDown.current) {
        isSpaceDown.current = false;
        const held = holdActiveRef.current;
        endHold();
        if (!held) togglePlay();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [togglePlay, seekBy, seekClean, cleanTimeline, seekSeconds, changeVolume, toggleMute, toggleFullscreen, hasNextEpisode, onNextEpisode, startHold, endHold, showOsd, settingsOpen, closePlayerSettings, epDrawerOpen, closeEpisodeDrawer, mobileHud, pokeUi, watchLayer, fullscreen, authModalOpen, commandPaletteOpen, showKeys]);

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
      const secs = seekCountRef.current * seekSeconds;
      const video = videoRef.current;
      if (video && Number.isFinite(video.duration)) {
        seekClean(video, Math.max(0, Math.min(cleanTimeline.duration || Infinity, cleanTimeline.toClean(video.currentTime) + (dir === "right" ? seekSeconds : -seekSeconds))));
      }
      showOsd(`${dir === "right" ? "+" : "-"}${secs}s`, dir);
      pokeUi();
    },
    [pokeUi, seekSeconds, showOsd, seekClean, cleanTimeline],
  );

  const onSurfaceClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("[data-ctrl]")) return;
    if (ignoreClickRef.current) { ignoreClickRef.current = false; return; }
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

  const onSurfaceMouseDown = (e: React.MouseEvent) => {
    ignoreClickRef.current = false;
    if (e.button === 0 && Date.now() - lastTouchRef.current > 700) startHold();
  };
  const onSurfaceMouseUp = () => {
    ignoreClickRef.current = holdActiveRef.current;
    endHold();
  };

  const onSurfaceTouchStart = (e: React.TouchEvent) => {
    lastTouchRef.current = Date.now();
    if (e.touches.length !== 1) { swipeRef.current = null; endHold(); return; }
    touchWasHiddenRef.current = !uiVisibleRef.current;
    const touch = e.touches[0];
    const rect = e.currentTarget.getBoundingClientRect();
    const x = touch.clientX;
    const y = touch.clientY;
    const half = x - rect.left < rect.width / 2 ? "left" : "right";
    const video = videoRef.current;
    const letterbox = mobileView === "portrait" && isVideoLetterbox(video, touch.clientY) === true;
    swipeRef.current = { x, y, half, active: false, moved: false, letterbox,
      startLevel: half === "left" ? brightness : video?.muted ? 0 : video?.volume ?? 1 };
    if (!letterbox) startHold();
    // A touch can become a mini-player drag; reveal the HUD only for a tap.
    if (!watchLayer?.touch || mobileView !== "inline") pokeUi();
  };

  const onSurfaceTouchMove = (e: React.TouchEvent) => {
    const gesture = swipeRef.current;
    if (!gesture || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - gesture.x;
    const dy = touch.clientY - gesture.y;
    if (!gesture.moved && Math.hypot(dx, dy) >= 10) {
      gesture.moved = true;
      gesture.active = Math.abs(dy) > Math.abs(dx);
      if (gesture.active && dy < 0 && watchLayer?.touch && mobileView === "inline") pokeUi();
      endHold();
      if (tapTimer.current) window.clearTimeout(tapTimer.current);
      tapTimer.current = null;
      lastTapRef.current = 0;
      if (swipeHudTimer.current) window.clearTimeout(swipeHudTimer.current);
    }
    if (!gesture.active || gesture.letterbox || e.currentTarget.closest("[data-watch-dragging]")) return;
    if (dy > 0 && watchLayer?.touch && mobileView === "inline" &&
      (e.currentTarget.closest("[data-watch-layer]")?.scrollTop ?? 0) <= 1) return;
    const delta = -dy / Math.max(120, e.currentTarget.clientHeight * 0.72);
    if (gesture.half === "left") {
      const next = Math.max(0.25, Math.min(1, gesture.startLevel + delta));
      setBrightness(next);
      setSwipeHud({ type: "brightness", pct: next });
    } else {
      const v = videoRef.current;
      if (!v) return;
      const next = Math.max(0, Math.min(1, gesture.startLevel + delta));
      v.volume = next;
      if (Math.abs(v.volume - next) > 0.01) {
        setSwipeHud(null);
        showOsd("Dùng phím âm lượng trên thiết bị");
        return;
      }
      v.muted = v.volume === 0;
      setVolume(v.volume);
      setMuted(v.muted);
      setSwipeHud({ type: "volume", pct: v.volume });
    }
  };

  const clearTouch = () => {
    const gesture = swipeRef.current;
    swipeRef.current = null;
    if (swipeHudTimer.current) window.clearTimeout(swipeHudTimer.current);
    swipeHudTimer.current = window.setTimeout(() => setSwipeHud(null), 500);
    const held = holdActiveRef.current;
    endHold();
    return !gesture || gesture.moved || held;
  };

  const onSurfaceTouchEnd = (e: React.TouchEvent) => {
    lastTouchRef.current = Date.now();
    if (clearTouch() || e.currentTarget.closest("[data-watch-returning], [data-watch-settling]")) return;
    const wrap = wrapRef.current;
    if (!wrap) return;
    const now = Date.now();
    const touch = e.changedTouches[0];

    if (now - lastTapRef.current < DOUBLE_TAP_MS) {
      lastTapRef.current = 0;
      if (tapTimer.current) { window.clearTimeout(tapTimer.current); tapTimer.current = null; }
      const rect = wrap.getBoundingClientRect();
      const ratio = touch && rect.width > 0
        ? (touch.clientX - rect.left) / rect.width
        : 0.5;
      if (ratio < 0.4) seekTap("left");
      else if (ratio > 0.6) seekTap("right");
    } else {
      lastTapRef.current = now;
      if (tapTimer.current) window.clearTimeout(tapTimer.current);
      tapTimer.current = window.setTimeout(() => {
        tapTimer.current = null;
        if (!playing || touchWasHiddenRef.current) pokeUi();
        else setUiVisible(false);
      }, DOUBLE_TAP_MS);
    }
  };

  const canSeek = Number.isFinite(durationMs) && durationMs > 0;
  const applySliderVolume = (value: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = value;
    if (Math.abs(video.volume - value) > 0.01 && value !== 0) {
      showOsd("Dùng phím âm lượng trên thiết bị");
      return;
    }
    video.muted = value === 0;
    setVolume(video.volume);
    setMuted(video.muted);
  };
  const volumeSlider = (className: string) => <PlayerSlider label="Âm lượng" max={1} step={0.05}
    value={muted ? 0 : volume} onChange={applySliderVolume} onInteraction={pokeUi}
    format={(value) => `${Math.round(value * 100)}%`} className={className} />;
  const remainingMs = Math.max(0, durationMs - positionMs);
  const currentTimeLabel = timeMode === "total" ? formatDurationMs(shownPositionMs) : `-${formatDurationMs(Math.max(0,shownDurationMs-shownPositionMs))}`;
  const durationLabel = formatDurationMs(shownDurationMs);
  const ctrlBg = "bg-[#07080b]/85 backdrop-blur-md border border-white/10";
  const rememberPlayhead = () => {
    const video = videoRef.current;
    if (video && video.readyState >= HTMLMediaElement.HAVE_METADATA) onPlaybackPosition?.(video.currentTime * 1000);
  };
  const showNextCard = finished !== null ||
    (hasNextEpisode && durationMs > 0 && remainingMs <= Math.min(NEXT_UP_WINDOW_MS, durationMs * 0.12) && !nextCardDismissed && positionMs < durationMs);

  const settingsTitles: Record<PlayerSettingsPanel, string> = {
    main: "Cài đặt phát", ambient: "Ambient", speed: "Tốc độ phát", seek: "Bước tua",
    aspect: "Khung hình", quality: "Chất lượng", subtitles: "Phụ đề", sleep: "Hẹn giờ tắt",
  };
  const settingsIcons = {
    ambient: "playbackGlow", subtitles: "playbackText", sleep: "playbackSleep", speed: "playbackSpeed",
    quality: "playbackResolution", seek: "playbackSeek", aspect: "playbackAspect",
  } as const;
  const settingsRow = (panel: keyof typeof settingsIcons, value: string) => (
    <button type="button" data-player-settings-row={panel} className="player-settings-row"
      onClick={() => setSettingsPanel(panel)}>
      <Icon name={settingsIcons[panel]} size={17} /><span>{settingsTitles[panel]}</span>
      <span className="player-settings-row-value">{value}</span><CaretRightIcon size={14} aria-hidden />
    </button>
  );
  const settingsChoice = (label: string, selected: boolean, apply: () => void, back = true) => (
    <button type="button" key={label} className="player-settings-choice" aria-pressed={selected}
      onClick={() => { apply(); if (back) setSettingsPanel("main"); }}>
      <span className="player-settings-check" aria-hidden>{selected ? "✓" : ""}</span>{label}
    </button>
  );
  const settingsHeader = (mobile = false) => <>
    {settingsPanel !== "main" && <button type="button" data-player-settings-back className="player-settings-icon"
      aria-label="Quay lại cài đặt" onClick={() => setSettingsPanel("main")}><CaretLeftIcon size={16} aria-hidden /></button>}
    {mobile ? <Dialog.Title className="player-settings-title">{settingsTitles[settingsPanel]}</Dialog.Title>
      : <p className="player-settings-title">{settingsTitles[settingsPanel]}</p>}
    <button type="button" aria-label="Đóng cài đặt" className="player-settings-icon" onClick={closePlayerSettings}><X size={16} aria-hidden /></button>
  </>;
  const sleepLabel = sleep.kind === "episode" ? "Hết tập này" : sleep.kind === "minutes"
    ? `${sleep.minutes} phút` : "Tắt";
  const playbackSettings = settingsOpen || compactHud ? (<>
    {settingsPanel === "main" && <>
      {ambient && settingsRow("ambient", ambient.settings.enabled ? "Bật" : "Tắt")}
      <button type="button" role="switch" aria-label="Bỏ qua quảng cáo video" aria-checked={skipAds}
        className="player-settings-row" onClick={() => setSkipAds(value => !value)}>
        <Icon name="playbackAdSkip" size={17} /><span>Bỏ qua quảng cáo video</span>
        <span className="player-settings-row-value">{skipAds ? "Bật" : "Tắt"}</span>
        <span aria-hidden className="watch-auto-switch" aria-checked={skipAds}><span className="watch-auto-track" /></span>
      </button>
      {skipAds && <p className="px-3 pb-1 text-[11px] text-white/60" role="status">
        {adPlan?.ranges.length ? `Đã xác nhận ${adPlan.ranges.length} đoạn · đã bỏ qua ${adSkipped}` : "Chưa có đoạn quảng cáo được xác minh."}
      </p>}
      {subtitles.length > 0 && settingsRow("subtitles", subtitles.find((s) => s.index === activeSubtitle)?.label ?? "Tắt")}
      {settingsRow("sleep", sleepLabel)}
      {settingsRow("speed", speed === 1 ? "Bình thường" : `${speed}×`)}
      {qualities.length > 1 && settingsRow("quality", qualities.find((q) => q.index === currentLevel)?.label ?? "Tự động")}
      {settingsRow("seek", `${seekSeconds} giây`)}
      {settingsRow("aspect", aspect === "contain" ? "Vừa khung" : "Lấp đầy")}
      {positionMs > 0 && <button type="button" className="player-settings-row" onClick={() => {
        const video = videoRef.current;
        if (video) { video.currentTime = 0; onPlaybackPosition?.(0); }
        closePlayerSettings();
      }}><Icon name="playbackRestart" size={17} /><span>Xem từ đầu</span></button>}
    </>}
      {settingsPanel === "ambient" && ambient && <section className="player-ambient-settings" aria-label="Cài đặt Ambient">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold">Ambient</p>
            <p className="mt-1 text-[11px] text-white/70" aria-live="polite">
              {ambient.usingVideo ? "Đang lấy màu từ video" : "Đang dùng nền poster"}
            </p>
          </div>
          <Button type="button" role="switch" aria-label="Ambient" aria-checked={ambient.settings.enabled}
            className="watch-auto-switch" onClick={() => {
              ambient.onChange({ ...ambient.settings, enabled: !ambient.settings.enabled });
              pokeUi();
            }}>
            <span className="watch-auto-track" aria-hidden />
          </Button>
        </div>
        {ambient.settings.enabled && <>
          <p className="mb-1 mt-2 text-[11px] text-white/65">Nguồn không hỗ trợ lấy màu sẽ giữ nền poster.</p>
          {([["strength", "Cường độ"], ["spread", "Độ lan"], ["blur", "Độ mờ"]] as const).map(([key, label]) => (
            <div key={key} className="flex min-h-9 items-center gap-3">
              <span className="w-20 shrink-0">{label}</span>
              <PlayerSlider label={label} min={0} max={100} step={5} value={ambient.settings[key]}
                onChange={(value) => ambient.onChange({ ...ambient.settings, [key]: value })}
                onInteraction={pokeUi} format={(value) => `${value}%`} className="flex-1" />
              <span className="w-8 text-right tabular-nums text-white/75" aria-hidden>{ambient.settings[key]}%</span>
            </div>
          ))}
        </>}
        <Button type="button" variant="secondary" className="player-ambient-reset mt-1 gap-1.5 px-2.5"
          onClick={() => {
            ambient.onChange({ ...DEFAULT_VIDEO_AMBIENT, enabled: ambient.settings.enabled });
            pokeUi();
          }}>
          <Icon name="playbackDefaults" size={13} /> Đặt lại
        </Button>
      </section>}
    {settingsPanel === "speed" && SPEEDS.map((s) => settingsChoice(s === 1 ? "Bình thường" : `${s}×`, speed === s, () => applySpeed(s)))}
    {settingsPanel === "seek" && PLAYBACK_SEEK_STEPS.map((seconds) => settingsChoice(`${seconds} giây`, seekSeconds === seconds, () => {
      seekCountRef.current = 0;
      seekDirRef.current = null;
      updateSettings({ playbackSeekSeconds: seconds });
    }))}
    {settingsPanel === "aspect" && <>
      {settingsChoice("Vừa khung", aspect === "contain", () => setAspect("contain"))}
      {settingsChoice("Lấp đầy", aspect === "cover", () => setAspect("cover"))}
    </>}
    {settingsPanel === "quality" && <>
      {settingsChoice("Tự động", currentLevel === -1, () => applyLevel(-1))}
      {qualities.map((quality) => settingsChoice(quality.label, currentLevel === quality.index, () => applyLevel(quality.index)))}
    </>}
    {settingsPanel === "subtitles" && <>
      {settingsChoice("Tắt", activeSubtitle === -1, () => applySubtitle(-1), false)}
      {subtitles.map((sub) => settingsChoice(sub.label, activeSubtitle === sub.index, () => applySubtitle(sub.index), false))}
      <p className="px-3 py-2 text-xs text-white/65">Cỡ chữ phụ đề</p>
      <div className="flex gap-1 px-2 pb-2">
        {(["sm", "md", "lg"] as const).map((size) => settingsChoice(size === "sm" ? "Nhỏ" : size === "md" ? "Vừa" : "Lớn",
          captionSize === size, () => setCaptionSize(size), false))}
      </div>
    </>}
    {settingsPanel === "sleep" && <>
      {SLEEP_OPTIONS.map(({ value, label }) => settingsChoice(label, label === sleepLabel, () =>
        setSleep(value === 0 ? { kind: "off" } : { kind: "minutes", minutes: value, deadline: Date.now() + value * 60_000 })))}
      {settingsChoice("Hết tập này", sleep.kind === "episode", () => setSleep({ kind: "episode" }))}
    </>}
  </>) : null;

  const theaterToggle = onToggleDesktopTheater && !fullscreen && (
    <Button type="button" size="icon" data-ctrl data-theater-toggle
      className="hidden lg:inline-grid [@media(pointer:coarse)]:hidden"
      aria-label="Chế độ Nhà hát" aria-pressed={Boolean(desktopTheater)}
      data-control-tooltip={desktopTheater ? "Thoát chế độ Nhà hát" : undefined}
      onClick={onToggleDesktopTheater}>
      <MonitorPlay size={19} aria-hidden />
    </Button>
  );


  const timelineSlider = (
    <PlayerSlider label="Tiến độ phát" timeline buffered={shownBuffered}
      max={canSeek ? shownDurationMs : 1} step={100} disabled={!canSeek}
      value={canSeek ? Math.max(0, Math.min(shownDurationMs, shownPositionMs)) : 0}
      format={formatDurationMs} onInteraction={pokeUi}
      seekFeedback={!mobileHud && osd?.kind === "seek-thumb" ? { id: osd.id, text: osd.text } : undefined}
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
          event.preventDefault();
          seekBy(event.key === "ArrowLeft" || event.key === "ArrowDown" ? -seekSeconds : seekSeconds);
        }
      }}
      onChange={(time) => {
        const video = videoRef.current;
        if (!video) return;
        const actual = seekClean(video, time / 1000) * 1000;
        setPositionMs(actual);
        setOsd((current) => current?.kind === "seek-thumb" ? null : current);
        onPlaybackPosition?.(actual);
        pokeUi();
      }}
    />
  );
  const muteButton = <Button size="icon" data-ctrl onClick={toggleMute} aria-label={muted ? "Bật tiếng" : "Tắt tiếng"} className="watch-control">{muted || volume === 0 ? <VolumeX /> : <Volume2 />}</Button>;
  const settingsButton = <Button size="icon" data-ctrl data-player-settings-trigger onClick={() => { setSettingsPanel("main"); setSettingsOpen((v) => !v); setEpDrawerOpen(false); pokeUi(); }} aria-label="Cài đặt" aria-expanded={settingsOpen} aria-haspopup={compactHud ? "dialog" : undefined}
    className="watch-control"><Gear /></Button>;
  const miniButton = watchLayer && <Button size="icon" data-ctrl aria-label="Thu nhỏ thành mini player" aria-keyshortcuts={!mobileHud ? "I" : undefined} data-control-tooltip={!mobileHud ? "Thu nhỏ thành mini-player (I)" : undefined} className="watch-control"
    onClick={() => { void changeMobileView("inline"); watchLayer.minimize(); }}><MiniPlayerIcon /></Button>;
  const rotateButton = <Button size="icon" data-ctrl aria-label={mobileView === "landscape" ? "Thoát toàn màn hình" : "Toàn màn hình"}
    className="watch-control" onClick={() => void changeMobileView(mobileView === "landscape" ? "inline" : "landscape")}>
      {mobileView === "landscape" ? <Minimize /> : <Maximize />}
    </Button>;
  const autoNextSwitch = mobileHud && Boolean(episodeNames?.length) && (
    <button className="player-mobile-autoplay" type="button" data-ctrl role="switch"
      aria-label="Tự phát tập sau" aria-checked={settings.autoNextEpisode}
      onClick={() => { const enabled = !settings.autoNextEpisode; updateSettings({ autoNextEpisode: enabled }); showOsd(enabled ? "Đã bật tự phát tập sau" : "Đã tắt tự phát tập sau", "center", "autoplay"); pokeUi(); }}>
      <span aria-hidden className="player-mobile-autoplay-track">
        <span className="player-mobile-autoplay-thumb">
          <Play className="player-mobile-autoplay-play" size={10} weight="fill" aria-hidden />
          <Pause className="player-mobile-autoplay-pause" size={10} weight="fill" aria-hidden />
        </span>
      </span>
    </button>
  );
  const timeReadout = <>
    <FadingTime value={currentTimeLabel} />
    {timeMode === "total" && <span className="whitespace-pre"> / {durationLabel}</span>}
  </>;

  const autoNextToast = <AnimatePresence>
    {osd?.kind === "autoplay" && <motion.div key={osd.id} role="status" data-autoplay-toast
      initial={{ opacity: 0, scale: .95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
      transition={{ duration: .16 }} className="player-mobile-autoplay-toast">{osd.text}</motion.div>}
  </AnimatePresence>;

  if (useEmbed) {
    return (
      <div data-theater className="relative aspect-video w-full overflow-hidden bg-black">
        <iframe src={buildFallbackEmbedUrl(embedUrl || m3u8Url)} title={title} allowFullScreen className="h-full w-full" />
        {autoNextToast}
        {returnToDetails && <div className="absolute left-2 top-2 z-10">{returnToDetails}</div>}
        {theaterToggle && <div className="absolute bottom-3 right-3 z-10">{theaterToggle}</div>}
        {(autoNextSwitch || m3u8Url) && <div className="absolute right-2 top-2 z-10 flex items-center gap-1">
          {autoNextSwitch}
          {m3u8Url && <Button type="button" onClick={() => setUseEmbed(false)}
            className="inline-flex items-center gap-1.5 rounded-md bg-black/70 px-3 py-1.5 text-xs font-medium text-white/90 backdrop-blur-sm transition hover:bg-black/90 hover:text-white">
            <RotateCcw size={13} aria-hidden /> Thử phát lại
          </Button>}
        </div>}
        {(previousMovie || nextMovie) && (
          <div className="absolute bottom-2 left-2 flex gap-2" role="group" aria-label="Điều hướng phim">
            {previousMovie && <MovieHistoryButton destination={previousMovie} direction="previous" onBeforeNavigate={rememberPlayhead} />}
            {nextMovie && <MovieHistoryButton destination={nextMovie} direction="next" onBeforeNavigate={rememberPlayhead} />}
          </div>
        )}
        {hasNextEpisode && (
          <Button type="button" onClick={onNextEpisode} className="absolute bottom-2 right-2 bg-black/75 px-3 text-white">
            Tập tiếp theo
          </Button>
        )}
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
        data-layer-player={watchLayer ? "" : undefined}
        data-mobile-player={watchLayer?.touch ? "" : undefined}
        data-player-mode={displayMode}
        data-mini-side={miniPlayer ? watchLayer?.dock?.side : undefined}
        data-mini-dragging={miniPlayer && miniDrag ? "" : undefined}
        style={mobileView === "portrait" && !miniPlayer && aspect === "contain" && pictureRatio > 0
          ? ({ "--picture-height": `${100 / pictureRatio}cqw`, "--picture-width": `${100 * pictureRatio}dvh` } as CSSProperties)
          : miniStyle}
        data-portrait-transition={portraitTransition || undefined}
        data-history-gesture-ignore={fullscreen ? '' : undefined}
        onClick={onSurfaceClick}
        onMouseMove={() => { if (Date.now() - lastTouchRef.current > 700) pokeUi(); }}
        onFocus={pokeUi}
        className={
          fullscreen && !watchLayer?.touch && !document.fullscreenElement
            ? "group fixed inset-0 z-50 flex items-center justify-center bg-black"
            : `group relative aspect-video w-full overflow-hidden bg-[#07080b] ${lightsOff ? "z-50" : ""}`
        }
      >
        <video
          ref={bindVideo} poster={posterUrl} playsInline disablePictureInPicture
          onError={() => { setFatalError(true); setLoading(false); }}
          onPlay={() => {
            if (endedRef.current) {
              endedRef.current = false;
              setFinished(null);
            }
            setPlaying(true);
            pokeUi();
          }}
          onPause={() => { setPlaying(false); setUiVisible(true); }}
          onVolumeChange={(e) => { setVolume(e.currentTarget.volume); setMuted(e.currentTarget.muted); }}
          onEnded={finishPlayback}
          className={`h-full w-full ${aspect === "cover" ? "object-cover" : "object-contain"}`}
          style={{ filter: brightness < 1 ? `brightness(${brightness})` : undefined }}
        />

        <canvas ref={adCoverRef} hidden aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[2] size-full bg-black" />

        {miniPlayer && watchLayer && (
          <div data-ctrl className="player-mini-controls">
            <button type="button" aria-label="Mở lại trình xem phim" aria-keyshortcuts={!mobileHud ? "I" : undefined} className="player-mini-open"
              onPointerDown={startMiniDrag} onPointerMove={moveMini}
              onPointerUp={(event) => endMiniDrag(event)} onPointerCancel={(event) => endMiniDrag(event, true)}
              onLostPointerCapture={(event) => endMiniDrag(event, true)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") ignoreMiniClick.current = false;
              }}
              onClick={() => {
                if (ignoreMiniClick.current) {
                  ignoreMiniClick.current = false;
                  return;
                }
                watchLayer.restore();
              }} />
            <button type="button" aria-label={playing ? "Tạm dừng mini player" : "Phát mini player"} onClick={finished ? replayEpisode : togglePlay}>
              {playing ? <Pause size={17} aria-hidden /> : <Play size={17} aria-hidden />}
            </button>
            <button type="button" aria-label="Đóng mini player" onClick={watchLayer.close}><X size={17} aria-hidden /></button>
          </div>
        )}
        {/* Only the film surface owns vertical gestures; nothing below it is scroll-locked. */}
        <div
          data-gesture-surface
          hidden={miniPlayer}
          aria-hidden
          className="absolute inset-0 touch-none"
          onMouseDown={onSurfaceMouseDown}
          onMouseUp={onSurfaceMouseUp}
          onMouseLeave={endHold}
          onTouchStart={onSurfaceTouchStart}
          onTouchMove={onSurfaceTouchMove}
          onTouchEnd={onSurfaceTouchEnd}
          onTouchCancel={clearTouch}
        />

        {watchLayer?.touch && !miniPlayer && mobileView === "inline" && (
          <div data-watch-header data-ctrl aria-hidden className="player-pull-zone" onClick={pokeUi} />
        )}
        {mobileView === "portrait" && !miniPlayer && aspect === "contain" && pictureRatio > 0 && (
          <>
            <div data-ctrl data-portrait-letterbox="top" aria-hidden className="player-portrait-letterbox"
              onClick={pokeUi} />
            <div data-ctrl data-portrait-letterbox="bottom" aria-hidden className="player-portrait-letterbox"
              onClick={pokeUi} />
          </>
        )}

        {!fatalError && (loading || buffering) && (
          <div className="pointer-events-none absolute inset-0 z-[5] grid place-items-center">
            <CrabLoading compact label={loading ? "Đang tải video…" : "Đang tải dữ liệu phát…"} />
          </div>
        )}

        {/* Fatal stream error: dark in-player recovery state. */}
        {fatalError && (
          <div data-ctrl className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-[#07080b]/95 px-6 text-center">
            <p className="text-sm font-semibold text-white">Không phát được video này</p>
            <p className="max-w-sm text-xs leading-relaxed text-white/55">
              Thử lại hoặc chọn nguồn phát khác.
            </p>
            <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
              <Button
                type="button"
                onClick={() => { setFatalError(false); setRetryKey((k) => k + 1); }}
                className="inline-flex items-center gap-1.5 rounded-md bg-white px-4 py-2 text-xs font-bold text-black transition-transform duration-200 ease-[var(--ease-cinema)] hover:scale-[1.03] active:scale-[0.97]"
              >
                <RotateCcw size={13} aria-hidden /> Thử lại
              </Button>
              {(embedUrl || m3u8Url) && <Button
                type="button"
                onClick={() => { setFatalError(false); setUseEmbed(true); }}
                className="inline-flex items-center gap-1.5 rounded-md bg-white/[0.12] px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/[0.2]"
              >
                Trình phát dự phòng
              </Button>}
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
              Tốc độ 2×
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
              <div className="relative h-14 w-1.5 overflow-hidden rounded-full bg-white/20">
                <div className="absolute inset-x-0 bottom-0 rounded-full bg-white" style={{ height: `${swipeHud.pct * 100}%` }} />
              </div>
              <span className="flex items-center gap-2 text-xs font-semibold tabular-nums text-white">
                {swipeHud.type === "volume" ? <Volume2 size={16} aria-hidden /> : <Sun size={16} aria-hidden />}
                {Math.round(swipeHud.pct * 100)}%
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* OSD flashes */}
        <AnimatePresence>
          {osd && osd.kind !== "autoplay" && osd.kind !== "seek-thumb" && (
            <motion.div key={osd.id} data-player-osd={osd.side} initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 420, damping: 26 }}
              className={`pointer-events-none absolute top-[16%] rounded-full bg-[#07080b]/80 px-5 py-2 text-sm font-semibold text-[#e85d3a] tabular-nums backdrop-blur-md ${
                osd.side === "left" ? "left-[6%]" : osd.side === "right" ? "right-[6%]" : "left-1/2 -translate-x-1/2"
              }`}>
              {osd.text}
            </motion.div>
          )}
        </AnimatePresence>

        {!miniPlayer && autoNextToast}

        {/* Next-episode card (last 20s) */}
        <AnimatePresence>
          {showNextCard && !miniPlayer && (
            <motion.div
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }}
              data-ctrl data-next-banner={finished ? "finished" : "preview"}
              className={`absolute right-2 top-2 z-30 items-center gap-1.5 rounded-xl p-2 text-xs text-white sm:bottom-24 sm:right-4 sm:top-auto sm:gap-3 sm:px-4 sm:py-3 sm:text-sm ${finished ? "flex" : "hidden [@media(pointer:fine)]:md:flex"} ${ctrlBg}`}
            >
              <ListEnd size={18} className="hidden shrink-0 sm:block" aria-hidden />
              <span role={finished ? "status" : undefined}>
                {finished === "sleep" ? "Hẹn giờ: đã dừng" : willAutoAdvance ? "Sắp chuyển tập" : hasNextEpisode ? "Tập tiếp theo" : t("player.ended")}
              </span>
              {willAutoAdvance && <span aria-hidden data-next-seconds className="shrink-0 font-semibold tabular-nums text-[#ffae95]">{nextSeconds}s</span>}
              {hasNextEpisode && <Button type="button" onClick={onNextEpisode} className="shrink-0 rounded-lg bg-[#e85d3a] px-2 py-1 font-semibold text-white sm:px-3">Phát ngay</Button>}
              {!finished && <Button type="button" onClick={() => setNextCardDismissed(true)} aria-label="Hủy" className="text-white/60 hover:text-white"><X size={16} /></Button>}
            </motion.div>
          )}
        </AnimatePresence>

        {canSeek && !fatalError && !mobileHud && (
          <div className="player-edge-progress" data-visible={!uiVisible ? "true" : undefined} aria-hidden="true">
            <span data-film-progress style={{ width: `${Math.max(0, Math.min(100, shownPositionMs / shownDurationMs * 100))}%` }} />
          </div>
        )}

        {/* Mobile progress stays interactive even after the HUD fades away. */}
        {mobileHud && !miniPlayer && !fatalError && (
          <div data-ctrl data-player-mobile-progress data-hud-visible={uiVisible || undefined} className="player-mobile-progress">
            {timelineSlider}
          </div>
        )}

        {/* Main HUD */}
        <AnimatePresence>
          {uiVisible && !miniPlayer && (
            <motion.div data-player-hud initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between">
              {mobileHud ? (
                <div className="player-mobile-top" data-player-mobile-tools>
                  {returnToDetails}
                  {episodeLabel && <p className="player-mobile-episode">{episodeLabel}</p>}
                  <div className="player-mobile-tool-list">
                    {autoNextSwitch}
                    {muteButton}
                    {settingsButton}
                    {miniButton}
                  </div>
                </div>
              ) : (returnToDetails || episodeLabel) && (
                <div data-ctrl data-player-hud-title className={`pointer-events-none flex items-center gap-2 bg-gradient-to-b from-black/70 to-transparent px-3 py-2 sm:px-4 sm:py-3 ${finished && !returnToDetails ? "invisible sm:visible" : ""}`}>
                  {returnToDetails}
                  {episodeLabel && <p className="min-w-0 flex-1 truncate text-xs font-medium text-white/75">{episodeLabel}</p>}
                </div>
              )}

              <div className="absolute inset-0 grid place-items-center">
                {!loading && !buffering && !fatalError && (
                  <div data-player-transport role="group" aria-label="Phát và điều hướng phim" className="player-hud-transport grid items-center justify-items-center">
                    <div className="grid w-full place-items-center">{previousMovie && <MovieHistoryButton destination={previousMovie} direction="previous" onBeforeNavigate={rememberPlayhead} />}</div>
                    <Button data-ctrl size="transport" onClick={finished ? replayEpisode : togglePlay}
                      aria-label={finished ? "Xem lại" : playing ? t("player.pause") : t("player.play")}
                      className="watch-film-play pointer-events-auto">
                      {finished ? <RotateCcw size={24} weight="bold" aria-hidden />
                        : playing ? <Pause size={24} weight="fill" /> : <Play size={24} weight="fill" />}
                    </Button>
                    <div className="grid w-full place-items-center">{nextMovie && <MovieHistoryButton destination={nextMovie} direction="next" onBeforeNavigate={rememberPlayhead} />}</div>
                  </div>
                )}
              </div>

              {/* Bottom bar: mobile utilities live at the top, above the film. */}
              {mobileHud ? (
                <div data-ctrl data-player-mobile-bottom className="player-mobile-bottom">
                  <Button type="button" onClick={() => setTimeMode((m) => m === "total" ? "remaining" : "total")}
                    aria-label={timeMode === "total" ? `${currentTimeLabel} / ${durationLabel}` : currentTimeLabel}
                    className="player-mobile-time">
                    <span aria-hidden className="inline-flex items-baseline rounded-full bg-black/30 px-2.5 py-[5px]">{timeReadout}</span>
                  </Button>
                  {rotateButton}
                </div>
              ) : <div data-ctrl className="player-hud-bottom pointer-events-auto relative mt-auto bg-gradient-to-t from-black/85 to-transparent px-2 pt-0 sm:px-4">
                {timelineSlider}

                <div className="player-hud-actions flex items-center gap-0.5 text-white sm:gap-2">
                  <div className="relative flex shrink-0 items-center gap-2.5" data-ctrl data-volume-control onMouseLeave={pokeUi}>
                    {muteButton}
                    {volumeSlider("hidden w-[4.75rem] lg:block [@media(pointer:coarse)]:hidden")}
                  </div>

                  {/* Time label: click toggles total / remaining */}
                  <Button
                    type="button" data-ctrl
                    onClick={() => setTimeMode((m) => (m === "total" ? "remaining" : "total"))}
                    className="min-h-11 shrink-0 whitespace-nowrap text-[11px] leading-none tabular-nums text-white/80 hover:bg-transparent hover:text-white sm:ml-1 sm:text-xs"
                    aria-label={timeMode === "total" ? `${currentTimeLabel} / ${durationLabel}` : currentTimeLabel}
                    title="Bấm để đổi tổng thời lượng / thời gian còn lại"
                  >
                    <span aria-hidden className="inline-flex items-baseline rounded-full bg-black/30 px-2.5 py-[5px]">
                      {timeReadout}
                    </span>
                  </Button>

                  <div className="flex-1" />

                  <div data-player-control-cluster data-ctrl onMouseLeave={pokeUi} className="player-control-cluster flex shrink-0 items-center">
                  {/* In-player episodes drawer */}
                  {fullscreen && !watchLayer?.touch && episodeNames && episodeNames.length > 0 && onSelectEpisode && (
                    <Button type="button" data-ctrl onClick={() => { setEpDrawerOpen(true); setSettingsOpen(false); pokeUi(); }} aria-label="Danh sách tập"
                      className="watch-control max-[350px]:hidden">
                      <ListVideo />
                    </Button>
                  )}

                  {/* Settings popover */}
                  <div className="relative" data-ctrl>
                    {settingsButton}
                  </div>


                  <Button type="button" data-ctrl onClick={() => setLightsOff((v) => !v)} aria-label={lightsOff ? "Bật đèn" : "Tắt đèn"} aria-pressed={lightsOff}
                    className={`watch-control hidden sm:inline-grid [@media(pointer:coarse)]:hidden ${lightsOff ? "text-[#e85d3a]" : ""}`}>
                    {lightsOff ? <Sun /> : <MoonStar />}
                  </Button>
                  {miniButton}
                  {theaterToggle}
                  <Button size="icon" data-ctrl onClick={() => void toggleFullscreen()} aria-label={fullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"} className="watch-control">{fullscreen ? <Minimize /> : <Maximize />}</Button>
                  </div>
                </div>
              </div>}
            </motion.div>
          )}
        </AnimatePresence>

        {compactHud ? (
          <Dialog.Root open={settingsOpen} onOpenChange={(open) => { if (!open) closePlayerSettings(); }}>
            <Dialog.Portal container={document.fullscreenElement instanceof HTMLElement ? document.fullscreenElement : mobileExpanded ? wrapRef.current ?? undefined : undefined}>
              <Dialog.Overlay data-ctrl className="player-settings-shade" />
              <Dialog.Content ref={settingsMenuRef} data-ctrl data-player-settings className="player-settings-sheet text-xs"
                aria-describedby={undefined}
                onOpenAutoFocus={(event) => { event.preventDefault(); (event.target as HTMLElement | null)?.querySelector<HTMLButtonElement>('[aria-label="Đóng cài đặt"]')?.focus({ preventScroll: true }); }}
                onCloseAutoFocus={(event) => { event.preventDefault(); closePlayerSettings(); }}>
                <header className="player-settings-heading">{settingsHeader(true)}</header>
                <div className="player-settings-options">{playbackSettings}</div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        ) : (
          <AnimatePresence>
            {settingsOpen && (
              <motion.div ref={settingsMenuRef} key="playback-settings" data-ctrl data-player-settings role="region" aria-label="Cài đặt phát"
                initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 5, pointerEvents: "none" }}
                transition={{ duration: .16 }}
                className="player-settings-popover text-xs">
                <header className="player-settings-heading">{settingsHeader()}</header>
                <div className="player-settings-options">{playbackSettings}</div>
              </motion.div>
            )}
          </AnimatePresence>
        )}

        {/* In-player episode drawer (works inside fullscreen too) */}
        <AnimatePresence>
          {epDrawerOpen && episodeNames && onSelectEpisode && (
            <motion.div
              initial={{ x: "100%", opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: "100%", opacity: 0, pointerEvents: "none" }}
              transition={{ type: "spring", stiffness: 380, damping: 34 }}
              data-ctrl
              className="watch-film-popover absolute inset-y-0 right-0 z-40 flex w-[min(100%,20rem)] flex-col bg-[#111113] text-white"
            >
              <div className="flex items-center justify-between border-b border-white/10 px-3 py-2.5">
                <span className="text-xs font-semibold text-white">Danh sách tập</span>
                <Button type="button" onClick={closeEpisodeDrawer} aria-label="Đóng" className="text-white/60 hover:text-white"><X size={16} /></Button>
              </div>
              {serverNames && onSelectServer && <SourcePicker placement="drawer" compact={Boolean(mobileHud && (episodeNames?.length ?? 0) > 1)} names={serverNames} movieTitle={title} posterUrl={sourcePosterUrl || posterUrl}
                selectedIndex={currentServerIdx ?? 0} onSelect={onSelectServer} />}
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3">
                <EpisodePicker appearance="screen" episodes={episodeNames} activeIndex={currentEpisodeIdx ?? 0}
                  onSelect={(index) => { onSelectEpisode(index); setEpDrawerOpen(false); }} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Shortcuts panel (?) */}
        <AnimatePresence>
          {showKeys && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.94, pointerEvents: "none" }}
              data-ctrl
              className={`absolute left-1/2 top-1/2 z-40 w-72 -translate-x-1/2 -translate-y-1/2 rounded-2xl p-4 ${ctrlBg}`}
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Phím tắt</span>
                <Button type="button" onClick={() => setShowKeys(false)} aria-label="Đóng" className="text-white/60 hover:text-white"><X size={14} /></Button>
              </div>
              {shortcutsFor(seekSeconds, Boolean(watchLayer && !mobileHud)).map((s) => (
                <div key={s.keys} className="flex items-center justify-between py-0.5 text-[11px]">
                  <kbd className="rounded bg-white/[0.1] px-1.5 py-0.5 font-mono text-[#e85d3a]">{s.keys}</kbd>
                  <span className="text-white/60">{s.desc}</span>
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

      </div>
    </>
  );
}

function MovieHistoryButton({ destination, direction, onBeforeNavigate }: { destination: MovieDestination; direction: "previous" | "next"; onBeforeNavigate: () => void }) {
  const previous = direction === "previous";
  const label = previous ? "Quay lại phim trước" : "Tiến tới phim kế";
  return <Button data-ctrl size="transport" onClick={() => { onBeforeNavigate(); destination.onNavigate(); }}
    className="pointer-events-auto" aria-label={`${label}: ${destination.title}`} title={`${label}: ${destination.title}`}>
    {previous ? <SkipBackIcon size={20} weight="fill" /> : <SkipForwardIcon size={20} weight="fill" />}
  </Button>;
}
