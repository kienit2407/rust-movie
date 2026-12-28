import { isVideoLetterbox } from "../utils/videoLetterbox";
import * as Dialog from "@radix-ui/react-dialog";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type TouchEvent } from "react";
import { Link, useLocation, useParams, useSearchParams, useNavigate } from "react-router-dom";
import { CaretDownIcon, CaretRightIcon, FlagIcon, HeartIcon, CaretLeftIcon, TicketIcon, Share2 as ShareIcon } from "../components/Icon";
import { useApp } from "../context/AppContext";
import { getMovieDetail, getMoviesByFilter, isTauriRuntime } from "../services/tauriApi";
import { recordMovieView } from "../services/supabaseService";
import type { MovieDetail, MovieSummary } from "../types/movie";
import CrabLoading from "../components/CrabLoading";
import VideoPlayer, { type MobilePlayerView, type MiniPlayerDock } from "../components/VideoPlayer";
import CommentsSection from "../components/CommentsSection";
import { ErrorState } from "../components/StateViews";
import { formatDurationMs, normalizeEpisodeLabel, ratingLabel } from "../utils/format";
import { queryIndex, resolveWatchSelection } from "../utils/watchSelection";
import { watchTrail } from "../utils/watchTrail";
import { Badge, Button } from "../components/reui/watch-primitives";
import { MobileEpisodeDisclosure } from "../components/MobileEpisodeDisclosure";
import { EpisodePicker } from "../components/EpisodePicker";
import { SourcePicker } from "../components/SourcePicker";
import { CatalogPosterThumbnail } from "../components/CatalogBadges";
import { ReportMovieDialog } from "../components/ReportMovieDialog";
import { FilmAmbient } from "../components/FilmAmbient";
import { VideoAmbient } from "../components/VideoAmbient";
import { DEFAULT_VIDEO_AMBIENT, readVideoAmbientSettings, VIDEO_AMBIENT_STORAGE } from "../utils/videoAmbientSettings";
import "../styles/watch-film-theme.css";
import { isPlayableEpisode } from "../utils/playableSources";
import { activeFilmSource, filmSources, isStandaloneFilm } from "../utils/filmSources";
import { episodeNumber } from "../utils/episodeGroups";
import { sourceSwitchPosition } from "../utils/sourceSwitchPosition";

const SAVE_THROTTLE_MS = 5000;
const RESUME_PROMPT_MIN_MS = 10_000;
const NO_SERVERS: MovieDetail["episodes"] = [];
const NO_EPISODES: MovieDetail["episodes"][number]["serverData"] = [];

type WatchLayer = {
  mini: boolean;
  touch: boolean;
  minimize: () => void;
  restore: () => void;
  close: () => void;
  updateMiniSearch: (search: string) => void;
};

export default function WatchPage({ layered }: { layered?: WatchLayer }) {
  const { slug = "" } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const routeState = location.state as { watchTrailId?: number; detailEntryIndex?: number; detailSlug?: string } | null;
  const targetId = routeState?.watchTrailId;
  const historyIndex = window.history.state?.idx;
  const backToKnownDetail = routeState?.detailSlug === slug &&
    Number.isInteger(historyIndex) && routeState?.detailEntryIndex === historyIndex - 1;
  const navigate = useNavigate();
  const [trailId, setTrailId] = useState<number>();
  const watchPageRef = useRef<HTMLDivElement>(null);
  const restoreDrawerFocus = useRef(false);
  const pull = useRef<{ x: number; y: number; time: number; action: "expand" | "collapse" | "mini"; pointerId?: number; miniClaimed?: boolean; miniBounds?: { from: DOMRect; to: DOMRect } } | null>(null);
  const miniReturn = useRef<Animation[]>([]);
  const miniSettle = useRef<Animation[]>([]);
  const [mobileView, setMobileView] = useState<MobilePlayerView>("inline");
  const [theaterRequested, setDesktopTheater] = useState(false);
  const [desktopViewport, setDesktopViewport] = useState(() => matchMedia("(min-width: 1024px) and (pointer: fine)").matches);
  useEffect(() => {
    const query = matchMedia("(min-width: 1024px) and (pointer: fine)");
    const update = () => setDesktopViewport(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const theaterAvailable = desktopViewport && !layered?.touch;
  const desktopTheater = theaterAvailable && theaterRequested;
  const localDesktopPreview = import.meta.env.DEV && import.meta.env.VITE_RUSTMOVIE_LOCAL_THEATER === "1" && !layered?.touch;
  const desktopNative = (!layered && isTauriRuntime()) || localDesktopPreview;
  const [portraitTransition, setPortraitTransition] = useState(false);
  const [miniDock, setMiniDock] = useState<MiniPlayerDock | null>(null);
  const [ambientSettings, setAmbientSettings] = useState(() => {
    try { return readVideoAmbientSettings(localStorage.getItem(VIDEO_AMBIENT_STORAGE)); }
    catch { return DEFAULT_VIDEO_AMBIENT; }
  });
  const [ambientVideo, setAmbientVideo] = useState<HTMLVideoElement | null>(null);
  const [ambientReadyVideo, setAmbientReadyVideo] = useState<HTMLVideoElement | null>(null);
  const ambientEnabled = ambientSettings.enabled && !layered?.mini && mobileView === "inline";
  const useAmbientBackdrop = ambientEnabled && ambientVideo !== null && ambientReadyVideo === ambientVideo;
  const reportAmbientReady = useCallback((ready: boolean) => {
    setAmbientReadyVideo(ready ? ambientVideo : null);
  }, [ambientVideo]);
  useEffect(() => {
    try { localStorage.setItem(VIDEO_AMBIENT_STORAGE, JSON.stringify(ambientSettings)); }
    catch { /* Ambient still works for the current page when storage is blocked. */ }
  }, [ambientSettings]);
  const clearMiniMotion = useCallback(() => {
    const page = watchPageRef.current;
    for (const animation of [...miniReturn.current, ...miniSettle.current]) {
      animation.onfinish = null;
      animation.cancel();
    }
    miniReturn.current = [];
    miniSettle.current = [];
    for (const attribute of ["data-watch-dragging", "data-watch-preparing", "data-watch-returning", "data-watch-settling"]) page?.removeAttribute(attribute);
  }, []);
  useLayoutEffect(() => {
    if (layered?.mini) clearMiniMotion();
  }, [layered?.mini, clearMiniMotion]);
  useEffect(() => clearMiniMotion, [clearMiniMotion]);
  const previewMini = useCallback((x: number, y: number) => {
    const start = pull.current;
    const page = watchPageRef.current;
    if (!page || start?.action !== "mini" || !start.miniBounds) return;
    const dy = Math.max(0, y - start.y);
    const dx = x - start.x;
    if (!start.miniClaimed) {
      if (dy < 3 || dy < Math.abs(dx)) return;
      start.miniClaimed = true;
      page.style.setProperty("--watch-drag-origin", "top left");
      page.setAttribute("data-watch-dragging", "");
    }
    const { from, to } = start.miniBounds;
    const progress = Math.min(1, Math.max(0, dy - 3) / Math.max(160, to.y - from.y - 3));
    const scale = 1 + (to.width / from.width - 1) * progress;
    page.style.setProperty("--watch-drag-transform", `translate(${(to.x - from.x) * progress}px, ${(to.y - from.y) * progress}px) scale(${scale})`);
    page.style.setProperty("--watch-drag-opacity", String(1 - progress));
  }, []);
  const returnMiniPreview = useCallback(() => {
    const page = watchPageRef.current;
    if (page?.hasAttribute("data-watch-settling")) return;
    page?.removeAttribute("data-watch-preparing");
    if (!page?.hasAttribute("data-watch-dragging")) return;
    const player = page.querySelector<HTMLElement>("[data-layer-player]");
    const body = page.querySelector<HTMLElement>("[data-watch-scroll-body]");
    const transform = page.style.getPropertyValue("--watch-drag-transform");
    const origin = page.style.getPropertyValue("--watch-drag-origin");
    const opacity = Number(page.style.getPropertyValue("--watch-drag-opacity"));
    page.removeAttribute("data-watch-dragging");
    if (!player || !body || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    page.setAttribute("data-watch-returning", "");
    const options = { duration: 220, easing: "cubic-bezier(.2,.75,.25,1)" };
    const motion = player.animate([{ transform, transformOrigin: origin }, { transform: "none", transformOrigin: origin }], options);
    miniReturn.current = [motion, body.animate([{ opacity }, { opacity: 1 }], options)];
    motion.onfinish = () => { page.removeAttribute("data-watch-returning"); miniReturn.current = []; };
  }, []);
  const settleMiniPreview = (bounds: { from: DOMRect; to: DOMRect }, minimize: () => void) => {
    const page = watchPageRef.current;
    const player = page?.querySelector<HTMLElement>("[data-layer-player]");
    const body = page?.querySelector<HTMLElement>("[data-watch-scroll-body]");
    if (!page || !player || !body || typeof player.animate !== "function") {
      clearMiniMotion();
      minimize();
      return;
    }
    const { from, to } = bounds;
    const dragging = page.hasAttribute("data-watch-dragging");
    const transform = dragging ? page.style.getPropertyValue("--watch-drag-transform") : "none";
    const opacity = dragging ? Number(page.style.getPropertyValue("--watch-drag-opacity")) : 1;
    const scale = Math.min(to.width / from.width, to.height / from.height);
    const target = `translate(${to.x + (to.width - from.width * scale) / 2 - from.x}px, ${to.y + (to.height - from.height * scale) / 2 - from.y}px) scale(${scale})`;
    const options = { duration: 300, easing: "cubic-bezier(.2,.75,.25,1)", fill: "both" } as const;
    page.setAttribute("data-watch-settling", "");
    // Move first, then navigate. Keep the final frame until the mini layout commits.
    const motion = player.animate([{ transform, transformOrigin: "top left" }, { transform: target, transformOrigin: "top left" }], options);
    const content = getComputedStyle(body).display === "contents"
      ? [...Array.from(body.children), ...page.querySelectorAll("[data-watch-header]")] : [body];
    miniSettle.current = [motion, ...content.map(element => element.animate([{ opacity }, { opacity: 0 }], options))];
    motion.onfinish = () => { if (page.isConnected && page.hasAttribute("data-watch-settling")) minimize(); };
  };
  const minimizeFromControl = () => {
    if (!layered || layered.mini || watchPageRef.current?.hasAttribute("data-watch-settling")) return;
    if (layered.touch) setMiniDock(null);
    if (!layered.touch && !document.fullscreenElement && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const page = watchPageRef.current;
      const from = page?.querySelector("[data-layer-player]")?.getBoundingClientRect();
      const to = page?.querySelector(".player-mini-dock-probe")?.getBoundingClientRect();
      if (from?.width && from.height && to?.width && to.height) {
        clearMiniMotion();
        setMiniDock(null);
        settleMiniPreview({ from, to }, layered.minimize);
        return;
      }
    }
    layered.minimize();
  };
  const beginPull = (target: HTMLElement, x: number, y: number, pointerId?: number) => {
    if (!layered?.touch || layered.mini || mobileView === "landscape" || watchPageRef.current?.hasAttribute("data-watch-settling")) return false;
    if (target.closest('button, a, input, [role="slider"], .player-slider, [data-player-settings], .film-discussion-sheet')) return false;
    const collapse = mobileView === "portrait";
    if (collapse) {
      const video = target.closest("[data-theater]")?.querySelector("video") ?? null;
      if (!(isVideoLetterbox(video, y) ?? Boolean(target.closest("[data-portrait-letterbox]")))) return false;
    } else if ((target.closest("[data-watch-scroll-body]")?.scrollTop ?? 0) > 1) return false;
    const action = collapse ? "collapse" : target.closest("[data-gesture-surface]") ? "mini" : "expand";
    clearMiniMotion();
    const page = watchPageRef.current;
    pull.current = { x, y, time: performance.now(), action, pointerId };
    if (action === "mini" && page && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const from = page.querySelector("[data-layer-player]")?.getBoundingClientRect();
      const to = page.querySelector(".player-mini-dock-probe")?.getBoundingClientRect();
      if (from?.width && from.height && to?.width && to.height) {
        pull.current.miniBounds = { from, to };
        page.setAttribute("data-watch-preparing", "");
      }
    }
    return true;
  };
  const endPull = (clientX: number, clientY: number) => {
    const start = pull.current;
    pull.current = null;
    if (!start || !layered || mobileView !== (start.action === "collapse" ? "portrait" : "inline")) { returnMiniPreview(); return; }
    const dy = clientY - start.y;
    const travel = start.action === "collapse" ? Math.abs(dy) : dy;
    if (travel < 55 || (!start.miniClaimed && Math.abs(clientX - start.x) > travel * .58)) { returnMiniPreview(); return; }
    if (start.action === "collapse") {
      setPortraitTransition(!matchMedia("(prefers-reduced-motion: reduce)").matches);
      setMobileView("inline");
      watchPageRef.current?.querySelector("[data-watch-scroll-body]")?.scrollTo({ top: 0 });
      return true;
    }
    if (start.action === "mini") {
      setPortraitTransition(false);
      setMiniDock(null);
      if (start.miniClaimed && start.miniBounds && !matchMedia("(prefers-reduced-motion: reduce)").matches) settleMiniPreview(start.miniBounds, layered.minimize);
      else { clearMiniMotion(); layered.minimize(); }
      return true;
    }
    setPortraitTransition(!matchMedia("(prefers-reduced-motion: reduce)").matches);
    setMobileView("portrait");
    return true;
  };

  useEffect(() => {
    if (mobileView === "landscape" || !layered?.touch) return;
    const page = watchPageRef.current;
    const keepPullGesture = (event: globalThis.TouchEvent) => {
      const start = pull.current;
      const touch = event.touches[0];
      if (!start || !touch) return;
      const delta = touch.clientY - start.y;
      const dy = start.action === "collapse" ? Math.abs(delta) : delta;
      const dragging = page?.hasAttribute("data-watch-dragging");
      if ((dragging || (dy > 8 && dy > Math.abs(touch.clientX - start.x))) && event.cancelable) event.preventDefault();
      if (start.action === "mini" && start.pointerId == null) previewMini(touch.clientX, touch.clientY);
    };
    page?.addEventListener("touchmove", keepPullGesture, { passive: false });
    return () => page?.removeEventListener("touchmove", keepPullGesture);
  }, [mobileView, layered?.touch, previewMini]);

  const { isFavorite, toggleFavorite, readWatchProgress, libraryEpoch, authLoading, saveWatchProgress, settings, updateSettings, showToast } =
    useApp();

  const [loaded, setLoaded] = useState<{ slug: string; targetId: number | undefined; movie: MovieDetail } | null>(null);
  const movie = loaded?.slug === slug && loaded.targetId === targetId ? loaded.movie : null;
  const [recommendations, setRecommendations] = useState<MovieSummary[]>([]);
  const [loadError, setLoadError] = useState<{ slug: string; targetId: number | undefined; message: string } | null>(null);
  const error = loadError?.slug === slug && loadError.targetId === targetId ? loadError.message : null;
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [serverIdx, setServerIdx] = useState(0);
  const [epIdx, setEpIdx] = useState(0);
  const [playerMountEpoch, setPlayerMountEpoch] = useState(0);
  const [resumeMs, setResumeMs] = useState(0);

  const [resumePrompt, setResumePrompt] = useState<{ slug: string; position: number } | null>(null);
  const prompt = resumePrompt?.slug === slug && targetId == null ? resumePrompt : null;

  const lastSaveRef = useRef<{ key: string; time: number; position: number } | null>(null);
  const recordedRef = useRef(false);
  const resumedRef = useRef(false);

  // Load movie detail
  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    setLoadError(null);
    setResumePrompt(null);
    setRecommendations([]);
    recordedRef.current = false;
    resumedRef.current = false;
    lastSaveRef.current = null;
    getMovieDetail(slug, { fresh: loadAttempt > 0 })
      .then(async (d) => {
        if (cancelled) return;
        if (!recordedRef.current) {
          recordedRef.current = true;
          void recordMovieView(d.slug).catch(() => undefined);
        }
        const qServer = queryIndex(searchParams.get("server"));
        const qEp = queryIndex(searchParams.get("ep"));
        const stop = watchTrail.find(d.slug, targetId);
        const history = !stop ? await readWatchProgress(d.slug) : undefined;
        if (cancelled) return;
        const selection = resolveWatchSelection(d.episodes, stop?.server ?? qServer, stop?.episode ?? qEp, history);
        const canSeek = Boolean(d.episodes[selection.server]?.serverData[selection.episode]?.linkM3u8.trim());
        if (canSeek && stop && selection.server === stop.server && selection.episode === stop.episode) {
          selection.position = stop.position;
        } else if (canSeek && !stop && history?.lastServerIndex === selection.server && history.lastEpisodeIndex === selection.episode) {
          const { positionMs, durationMs } = history;
          selection.position = Number.isFinite(positionMs) && positionMs > 0 && !(durationMs > 0 && durationMs - positionMs < 1000) ? positionMs : 0;
        } else if (!canSeek) {
          selection.position = 0;
        }
        if (!stop && searchParams.get("resume") !== "1") {
          if (selection.position > RESUME_PROMPT_MIN_MS) {
            setResumePrompt({ slug: d.slug, position: selection.position });
          } else {
            selection.position = 0;
          }
        }
        const entered = watchTrail.enter({ ...selection, title: d.name, slug: d.slug }, stop?.id);
        setTrailId(entered.id);
        setServerIdx(selection.server);
        setEpIdx(selection.episode);
        setResumeMs(selection.position);
        setLoaded({ slug, targetId, movie: d });
        const firstCat = d.category?.[0];
        if (firstCat) {
          void getMoviesByFilter("genre", firstCat.slug, { page: 1, limit: isTauriRuntime() ? 10 : 20 })
            .then((res) => {
              // Never recommend the movie currently being watched.
              if (!cancelled) setRecommendations(res.items.slice(0, 10).filter((m) => m.slug !== d.slug));
            })
            .catch(() => undefined);
        }
      })
      .catch((e) => {
        if (!cancelled) setLoadError({ slug, targetId, message: e instanceof Error ? e.message : "Không tải được phim." });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, targetId, loadAttempt, authLoading, libraryEpoch]);

  const servers = movie?.episodes ?? NO_SERVERS;
  const standAlone = isStandaloneFilm(movie);
  const sources = useMemo(() => filmSources(movie, serverIdx), [movie, serverIdx]);
  const serverNames = useMemo(() => sources.map(source => source.label), [sources]);
  const activeSourceIndex = activeFilmSource(sources, serverIdx, epIdx);
  const activeServer = servers[serverIdx] ?? null;
  const episodes = activeServer?.serverData ?? NO_EPISODES;
  const episodeNames = useMemo(() => episodes.map((episode) => episode.name), [episodes]);
  const previousEpisodeIndex = standAlone ? -1 : episodes.reduce((previous, episode, index) =>
    index < epIdx && isPlayableEpisode(episode) ? index : previous, -1);
  const nextEpisodeIndex = standAlone ? -1 : episodes.findIndex((episode, index) => index > epIdx && isPlayableEpisode(episode));
  const currentEp = episodes[epIdx] ?? null;
  const currentNumber = currentEp ? episodeNumber(currentEp.name) : null;
  const currentEpLabel = currentEp && !standAlone ? normalizeEpisodeLabel(currentNumber == null ? currentEp.name : String(currentNumber)) : "";
  const prevStop = watchTrail.neighbor(trailId, -1);
  const nextStop = watchTrail.neighbor(trailId, 1);

  const moveBetweenMovies = useCallback((direction: -1 | 1) => {
    const stop = watchTrail.neighbor(trailId, direction);
    if (!stop) return;
    // The player's own film trail owns this navigation, not browser history.
    navigate(`/xem-phim/${encodeURIComponent(stop.slug)}?server=${stop.server}&ep=${stop.episode}`, {
      replace: true,
      state: { ...routeState, watchTrailId: stop.id },
    });
  }, [navigate, routeState, trailId]);

  const saveTrailTime = useCallback((position: number) => {
    const stop = watchTrail.find(slug, trailId);
    if (stop?.server === serverIdx && stop.episode === epIdx) watchTrail.update(trailId, { position });
  }, [slug, trailId, serverIdx, epIdx]);

  const mini = layered?.mini;
  const updateMiniSearch = layered?.updateMiniSearch;
  const updateUrl = useCallback(
    (s: number, e: number) => {
      const next = new URLSearchParams(searchParams);
      next.set("server", String(s));
      next.set("ep", String(e));
      if (mini) updateMiniSearch?.(`?${next}`);
      else setSearchParams(next, { replace: true, state: location.state });
    },
    [searchParams, setSearchParams, location.state, mini, updateMiniSearch],
  );

  const snapshotSourcePosition = useCallback(() => {
    const stop = watchTrail.find(slug, trailId);
    const video = watchPageRef.current?.querySelector<HTMLVideoElement>("[data-theater] video");
    const pending = stop?.server === serverIdx && stop.episode === epIdx ? stop.position : resumeMs;
    return sourceSwitchPosition(video, pending);
  }, [slug, trailId, serverIdx, epIdx, resumeMs]);

  const selectEpisode = useCallback(
    (e: number, keepPlaybackElement = false) => {
      if (e === epIdx || !isPlayableEpisode(episodes[e])) return;
      // Keep the user-started media element during a timed advance. WebKit
      // remembers playback permission per element, not per React component.
      if (!keepPlaybackElement) setPlayerMountEpoch((epoch) => epoch + 1);
      resumedRef.current = false;
      lastSaveRef.current = null;
      watchTrail.update(trailId, { episode: e, position: 0 });
      setEpIdx(e);
      setResumeMs(0);
      updateUrl(serverIdx, e);
    },
    [episodes, serverIdx, epIdx, trailId, updateUrl],
  );

  const selectServer = useCallback(
    (s: number) => {
      if (s === serverIdx || !servers[s]) return;
      const name = episodes[epIdx]?.name;
      const number = name == null ? null : episodeNumber(name);
      const nextEpisodes = servers[s].serverData;
      const exact = nextEpisodes.findIndex((ep) => isPlayableEpisode(ep) && ep.name === name);
      const match = exact >= 0 || number == null ? exact : nextEpisodes.findIndex((ep) => isPlayableEpisode(ep) && episodeNumber(ep.name) === number);
      const nextEp = match >= 0 ? match : Math.max(0, nextEpisodes.findIndex(isPlayableEpisode));
      // Only carry time when changing the source of the same numbered/named episode.
      const position = match >= 0 ? snapshotSourcePosition() : 0;
      resumedRef.current = false;
      lastSaveRef.current = null;
      watchTrail.update(trailId, { server: s, episode: nextEp, position });
      setServerIdx(s);
      setEpIdx(nextEp);
      setResumeMs(position);
      updateUrl(s, nextEp);
    },
    [serverIdx, episodes, epIdx, servers, trailId, updateUrl, snapshotSourcePosition],
  );

  const selectSource = useCallback((index: number) => {
    const source = sources[index];
    if (!source) return;
    if (source.episode == null) { selectServer(source.server); return; }
    if (source.server === serverIdx && source.episode === epIdx) return;
    // The language edition maps to the original API server and episode indexes.
    if (!isPlayableEpisode(servers[source.server]?.serverData[source.episode])) return;
    const position = snapshotSourcePosition();
    setPlayerMountEpoch(epoch => epoch + 1);
    resumedRef.current = false;
    lastSaveRef.current = null;
    watchTrail.update(trailId, { server: source.server, episode: source.episode, position });
    setServerIdx(source.server);
    setEpIdx(source.episode);
    setResumeMs(position);
    updateUrl(source.server, source.episode);
  }, [sources, servers, serverIdx, epIdx, selectServer, trailId, updateUrl, snapshotSourcePosition]);

  const selectServerFromDrawer = useCallback((index: number) => {
    if (index === activeSourceIndex || !sources[index]) return;
    restoreDrawerFocus.current = true;
    selectSource(index);
  }, [activeSourceIndex, sources, selectSource]);

  useEffect(() => {
    if (!restoreDrawerFocus.current) return;
    const frame = window.requestAnimationFrame(() => {
      restoreDrawerFocus.current = false;
      const fullscreen = document.fullscreenElement;
      const focusTarget = fullscreen
        ? fullscreen.querySelector<HTMLButtonElement>('[aria-label="Danh sách tập"]')
        : watchPageRef.current?.querySelector<HTMLButtonElement>('[data-source-picker="page"] [aria-checked="true"]');
      focusTarget?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [serverIdx, epIdx]);

  const handleProgress = useCallback(
    (positionMs: number, durationMs: number, force = false) => {
      if (!Number.isFinite(positionMs) || positionMs < 0 || !Number.isFinite(durationMs) || durationMs <= 0) return;
      // Metadata and pause can be emitted at 0 before the resume seek is applied.
      if (positionMs > 0) resumedRef.current = true;
      else if (!resumedRef.current) return;
      const now = Date.now();
      const key = `${slug}:${serverIdx}:${epIdx}`;
      const last = lastSaveRef.current;
      if (last?.key === key && (last.position === positionMs || (!force && now - last.time < SAVE_THROTTLE_MS))) return;
      const attempt = { key, time: now, position: positionMs };
      lastSaveRef.current = attempt;
      void saveWatchProgress({
        slug,
        name: movie?.name ?? "",
        originName: movie?.originName ?? "",
        posterUrl: movie?.posterUrl ?? "",
        thumbUrl: movie?.thumbUrl ?? "",
        episodeCurrent: movie?.episodeCurrent ?? "",
        quality: movie?.quality ?? "",
        lang: movie?.lang ?? "",
        year: movie?.year ?? null,
        movieType: movie?.movieType ?? "",
        positionMs,
        durationMs,
        lastServerIndex: serverIdx,
        lastEpisodeIndex: epIdx,
        lastEpisodeName: currentEp?.name ?? "",
        lastEpisodeLink: currentEp?.linkM3u8 ?? "",
        lastServerName: activeServer?.serverName ?? "",
        watchedAt: now,
      }).then(saved => {
        if (!saved && lastSaveRef.current === attempt) lastSaveRef.current = { ...attempt, position: NaN };
      });
    },
    [slug, serverIdx, epIdx, movie, currentEp, activeServer, saveWatchProgress],
  );

  const advanceEpisode = useCallback((keepPlaybackElement = false) => {
    if (nextEpisodeIndex < 0) return;
    selectEpisode(nextEpisodeIndex, keepPlaybackElement);
    showToast(`Đang phát ${normalizeEpisodeLabel(episodes[nextEpisodeIndex].name)}.`);
  }, [episodes, nextEpisodeIndex, selectEpisode, showToast]);
  const handleEnded = useCallback(() => advanceEpisode(), [advanceEpisode]);
  const handleAutoAdvance = useCallback(() => advanceEpisode(true), [advanceEpisode]);

  const answerResume = (continueFromSaved: boolean) => {
    if (!prompt) return;
    if (!continueFromSaved) {
      setResumeMs(0);
      watchTrail.update(trailId, { position: 0 });
    }
    setResumePrompt(null);
  };

  const shareMovie = async () => {
    if (!movie) return;
    const url = `https://rustmovie.cv/#/phim/${encodeURIComponent(movie.slug)}`;
    if (navigator.share) {
      try { await navigator.share({ title: movie.name, url }); return; }
      catch (error) { if (error instanceof DOMException && error.name === "AbortError") return; }
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast("Đã sao chép liên kết phim.");
    } catch {
      showToast("Không sao chép được liên kết.");
    }
  };
  const favorite = movie ? isFavorite(movie.slug) : false;
  const showEpisodeControls = episodes.length > 0 && !standAlone;
  const showSource = sources.length > 0;
  const audio = standAlone ? sources[activeSourceIndex]?.label ?? movie?.lang : /thuyết\s*minh/i.test(activeServer?.serverName ?? "")
    ? "Thuyết minh" : /lồng\s*tiếng/i.test(activeServer?.serverName ?? "")
      ? "Lồng tiếng" : /viet\s*sub|phụ\s*đề/i.test(activeServer?.serverName ?? "")
        ? "Phụ đề" : movie?.lang;

  const recommendationsSection = recommendations.length > 0 && <section data-watch-recommendations className="mt-6">
              <h2 className="mb-3 text-base font-semibold">Có thể bạn cũng thích</h2>
              <div data-motion-group className="space-y-1">
                {recommendations.map((m) => {
                  const quality = m.quality?.trim();
                  const fhd = /^(?:fhd|full[ -]?hd|1080p)$/i.test(quality ?? "");
                  const imdb = ratingLabel(m.imdbRating);
                  return <Link key={m.slug} to={`/phim/${m.slug}`} replace
                    className="group flex min-h-14 items-center gap-3 rounded-lg px-2 py-2 hover:bg-white/[0.06]">
                    <CatalogPosterThumbnail src={m.posterUrl || m.thumbUrl} lang={m.lang}
                      episodeCurrent={m.episodeCurrent} movieType={m.movieType} />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-medium">{m.name}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-secondary)]">
                        {m.year != null && <span>{m.year}</span>}
                        {quality && <Badge data-recommendation-badge={fhd ? "fhd" : undefined}>{fhd ? "FHD" : quality}</Badge>}
                        {imdb && <Badge data-recommendation-badge="imdb" aria-label={`IMDb ${imdb}/10`}>IMDb {imdb}</Badge>}
                        {m.time?.trim() && <span>{m.time}</span>}
                      </div>
                    </div>
                    <CaretRightIcon size={16} className="shrink-0 text-[var(--text-secondary)]" aria-hidden />
                  </Link>;
                })}
              </div>
            </section>;

  const detailsLink = movie && (
    <Link to={`/phim/${movie.slug}`} replace aria-label="Chi tiết phim"
      className="watch-action pointer-events-auto group grid size-11 shrink-0 place-items-center rounded-full"
      onClick={(event) => {
        if (!backToKnownDetail || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        navigate(-1);
      }}>
      {layered?.touch ? (
        <span aria-hidden className="grid size-8 place-items-center text-white">
          <CaretDownIcon size={17} weight="bold" />
        </span>
      ) : (
        <span aria-hidden className="grid size-8 place-items-center rounded-full border border-white/15 bg-white/10 group-hover:bg-white/20">
          <CaretLeftIcon size={16} weight="bold" />
        </span>
      )}
    </Link>
  );

  return (
    <div className="watch-page watch-film-theme min-h-screen" data-film-theme="" data-native-watch={desktopNative || undefined} data-desktop-theater={desktopTheater || undefined} data-watch-fixed={(layered?.touch && currentEp != null) || undefined} data-watch-portrait={(layered?.touch && !layered.mini && mobileView === "portrait") || undefined} ref={watchPageRef}
      onTransitionEnd={(event) => {
        if (event.propertyName === "height" && (event.target as HTMLElement).hasAttribute("data-mobile-player")) {
          setPortraitTransition(false);
        }
      }}
      onPointerDownCapture={(event) => {
        const target = event.target as HTMLElement;
        const grip = target.closest<HTMLElement>("[data-watch-header], [data-portrait-letterbox]");
        const surface = target.closest<HTMLElement>("[data-gesture-surface]");
        if (event.isPrimary && (grip || surface || event.pointerType === "mouse" || mobileView === "portrait") &&
          beginPull(target, event.clientX, event.clientY, event.pointerId)) {
          (grip ?? surface ?? event.currentTarget).setPointerCapture(event.pointerId);
        }
      }}
      onPointerMoveCapture={(event) => {
        if (pull.current?.pointerId === event.pointerId) previewMini(event.clientX, event.clientY);
      }}
      onPointerUpCapture={(event) => {
        if (pull.current?.pointerId === event.pointerId && endPull(event.clientX, event.clientY)) event.preventDefault();
      }}
      onPointerCancelCapture={(event) => {
        if (pull.current?.pointerId === event.pointerId) { pull.current = null; returnMiniPreview(); }
      }}
      onTouchStartCapture={(event: TouchEvent<HTMLDivElement>) => {
        if (event.touches.length !== 1) { pull.current = null; returnMiniPreview(); return; }
        if (pull.current?.pointerId != null) return;
        const { clientX, clientY } = event.touches[0];
        beginPull(event.target as HTMLElement, clientX, clientY);
      }}
      onTouchEndCapture={(event: TouchEvent<HTMLDivElement>) => {
        if (!pull.current || pull.current.pointerId != null) return;
        const touch = event.changedTouches[0];
        if (touch && endPull(touch.clientX, touch.clientY)) event.preventDefault();
      }}
      onTouchCancelCapture={() => { if (pull.current && pull.current.pointerId == null) { pull.current = null; returnMiniPreview(); } }}>
      {layered && <div className="player-mini-dock-probe" aria-hidden="true" />}
      {prompt && <Dialog.Root open onOpenChange={(open) => {
        if (!open) navigate(`/phim/${encodeURIComponent(slug)}`, { replace: true });
      }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm" />
          <Dialog.Content data-christmas-card="resume"
            className="fixed left-1/2 top-1/2 z-[71] grid w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 gap-3 rounded-2xl border border-white/15 bg-[#19171b] p-5 text-white shadow-2xl sm:p-6"
            onPointerDownOutside={(event) => event.preventDefault()}
            onOpenAutoFocus={(event) => {
              const action = (event.target as HTMLElement | null)?.querySelector<HTMLElement>("[data-resume-continue]");
              if (action) { event.preventDefault(); action.focus(); }
            }}>
            <Dialog.Title className="text-base font-bold sm:text-lg">Bạn muốn xem tiếp không?</Dialog.Title>
            <Dialog.Description className="text-sm text-white/75">
              {currentEpLabel && <span>{currentEpLabel} · </span>}
              Đã xem đến <strong className="font-semibold tabular-nums text-white">{formatDurationMs(prompt.position)}</strong>.
            </Dialog.Description>
            <div className="mt-1 flex flex-wrap items-center justify-end gap-2">
              <Button className="rounded-lg bg-white/10 px-3 py-2 text-sm hover:bg-white/15" onClick={() => answerResume(false)}>Xem từ đầu</Button>
              <Button data-resume-continue className="rounded-lg bg-white px-3 py-2 text-sm font-semibold text-black hover:bg-white/85" onClick={() => answerResume(true)}>Xem tiếp</Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>}
      <FilmAmbient artwork={loaded?.movie.thumbUrl || loaded?.movie.posterUrl || ""} fallbackArtwork={loaded?.movie.posterUrl || ""}
        backdropHidden={useAmbientBackdrop} />
      <VideoAmbient video={ambientVideo} enabled={ambientEnabled} strength={ambientSettings.strength}
        spread={ambientSettings.spread} blur={ambientSettings.blur} onReadyChange={reportAmbientReady} />
      <div className="watch-film-content mx-auto">
        {error ? (
          <div className="px-5 py-24"><ErrorState message={error} onRetry={() => setLoadAttempt((attempt) => attempt + 1)} /></div>
        ) : movie ? <div className="watch-film-enter">
        {(!layered?.touch || !currentEp) && <header data-watch-header className="flex min-h-14 items-center gap-2 mobile-page-gutter sm:px-4 lg:px-0">
          {detailsLink}
          {!layered?.touch && <span className="min-w-0 truncate text-sm font-semibold sm:text-base">
            Xem phim {movie.name.replace(/\s+full\s*$/iu, "").trim()}
          </span>}
        </header>}
        {/* The sidebar may be much taller; its height belongs below the film info, not inside that row. */}
        <div className="watch-film-layout grid gap-x-8 lg:grid-cols-[minmax(0,1fr)_calc(20rem+10px)] lg:grid-rows-[max-content_max-content_minmax(0,1fr)] lg:items-start xl:grid-cols-[minmax(0,1fr)_calc(22rem+10px)]">
          <div className="watch-film-video min-w-0 overflow-hidden rounded-[10px] bg-black lg:col-start-1 lg:row-start-1">
              {prompt ? <div aria-hidden className="aspect-video bg-black" /> : currentEp ? (
                <VideoPlayer
                  key={`${slug}-${serverIdx}-${playerMountEpoch}`}
                  m3u8Url={currentEp.linkM3u8}
                  embedUrl={currentEp.linkEmbed}
                  posterUrl={movie.thumbUrl || movie.posterUrl}
                  title={movie.name}
                  episodeLabel={currentEpLabel}
                  initialPositionMs={resumeMs}
                  hasNextEpisode={nextEpisodeIndex >= 0}
                  watchLayer={layered ? { ...layered, minimize: minimizeFromControl, dock: miniDock, setDock: setMiniDock } : undefined}
                  mobileView={mobileView}
                  onMobileView={(view) => { setPortraitTransition(false); setMobileView(view); }}
                  portraitTransition={portraitTransition}
                  onVideoElement={setAmbientVideo}
                  ambient={{ settings: ambientSettings, onChange: setAmbientSettings, usingVideo: useAmbientBackdrop }}
                  desktopTheater={desktopTheater}
                  onToggleDesktopTheater={theaterAvailable ? () => setDesktopTheater((active) => !active) : undefined}
                  returnToDetails={layered?.touch ? detailsLink : undefined}
                  onNextEpisode={handleEnded}
                  onAutoAdvance={handleAutoAdvance}
                  previousMovie={prevStop ? { title: prevStop.title, onNavigate: () => moveBetweenMovies(-1) } : undefined}
                  nextMovie={nextStop ? { title: nextStop.title, onNavigate: () => moveBetweenMovies(1) } : undefined}
                  onPlaybackPosition={saveTrailTime}
                  onProgress={handleProgress}
                  episodeNames={showEpisodeControls ? episodeNames : undefined}
                  currentEpisodeIdx={epIdx}
                  onSelectEpisode={selectEpisode}
                  serverNames={serverNames}
                  currentServerIdx={activeSourceIndex}
                  sourcePosterUrl={movie.posterUrl || movie.thumbUrl}
                  onSelectServer={selectServerFromDrawer}
                />
              ) : (
                <div className="grid aspect-video place-items-center px-4 text-center text-sm text-white/75">Nguồn phát này chưa có tập.</div>
              )}
          </div>
          <div data-watch-scroll-body className="watch-film-scroll-body" inert={mini || undefined}>
            <section data-motion-group="panel" className="watch-film-meta min-w-0 mobile-page-gutter sm:px-4 pb-4 pt-4 lg:col-start-1 lg:row-start-2 lg:px-0" aria-label="Thông tin đang xem">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                {currentEpLabel && <Badge variant="info" data-film-badge="episode">{currentEpLabel}</Badge>}
                {movie.year != null && <span>{movie.year}</span>}
                {audio && <Badge>{audio}</Badge>}
              </div>
              <h1 className="mt-2 break-words text-2xl font-semibold leading-tight lg:text-3xl" title={movie.name}>{movie.name}</h1>
              {movie.originName && movie.originName !== movie.name && <p className="mt-1 text-sm text-[var(--text-secondary)]">{movie.originName}</p>}
              <div className="mt-3 flex flex-wrap gap-2" data-mobile-watch-actions={layered?.touch || undefined}>
                <Button variant={favorite ? "default" : "secondary"} data-film-action={favorite ? "primary" : "secondary"} className="gap-2 px-3" aria-pressed={favorite} onClick={() => void toggleFavorite(movie)}>
                  <HeartIcon size={18} weight={favorite ? "fill" : "regular"} aria-hidden /> Yêu thích
                </Button>
                <ReportMovieDialog movieName={movie.name} movieSlug={movie.slug}>
                  <Button data-film-action="secondary" className="gap-2 px-3">
                    <FlagIcon size={18} aria-hidden /> Báo lỗi
                  </Button>
                </ReportMovieDialog>
                {currentEp?.linkM3u8 && (
                  <Link to={`/xem-chung?phim=${encodeURIComponent(movie.slug)}&nguon=${serverIdx}&tap=${epIdx}`}
                    data-film-action="secondary"
                    className="watch-button watch-button-label inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap">
                    <TicketIcon size={18} aria-hidden /> Xem chung
                  </Link>
                )}
                <Button data-film-action="secondary" className="size-11" style={{ paddingInline: 0 }} aria-label="Chia sẻ" title="Chia sẻ" onClick={() => void shareMovie()}>
                  <ShareIcon size={18} aria-hidden />
                </Button>
              </div>
            </section>
          {(showEpisodeControls || showSource || (!desktopTheater && recommendations.length > 0)) && <aside className="watch-film-sidebar min-w-0 mobile-page-gutter sm:px-4 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:px-0" aria-label="Nguồn phát và danh sách tập">
            {(showEpisodeControls || showSource) && <div data-motion-item className={layered?.touch && !showEpisodeControls ? "watch-source-only" : "watch-episode-panel"}>
              {showEpisodeControls && <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <h2 className="text-base font-semibold">Danh sách tập</h2>
                {(!layered?.touch || !currentEp) && <Button role="switch" aria-checked={settings.autoNextEpisode} className="watch-auto-switch"
                  onClick={() => updateSettings({ autoNextEpisode: !settings.autoNextEpisode })}>
                  <span>Tự phát tập sau</span><span className="watch-auto-track" aria-hidden />
                </Button>}
              </div>}

              {showSource && <SourcePicker names={serverNames} selectedIndex={activeSourceIndex} movieTitle={movie.name}
                posterUrl={movie.posterUrl || movie.thumbUrl} compact={Boolean(layered?.touch && showEpisodeControls && episodes.length > 1)} onSelect={selectSource} />}

              {showEpisodeControls && <MobileEpisodeDisclosure key={movie.slug} enabled={episodes.length > 1}
                summary={currentEpLabel} total={episodes.length}>
                {episodes.length > 1 && (
                  <div className="mb-3 grid grid-cols-2 gap-2" aria-label="Đổi tập trong phim">
                    <Button variant="secondary" className="gap-1.5 px-2" disabled={previousEpisodeIndex < 0} onClick={() => selectEpisode(previousEpisodeIndex)}>
                      <CaretLeftIcon size={14} weight="bold" aria-hidden /> Tập trước
                    </Button>
                    <Button variant="secondary" className="gap-1.5 px-2" disabled={nextEpisodeIndex < 0} onClick={handleEnded}>
                      Tập tiếp theo <CaretRightIcon size={14} weight="bold" aria-hidden />
                    </Button>
                  </div>
                )}
                <EpisodePicker key={serverIdx} episodes={episodeNames} activeIndex={epIdx} onSelect={selectEpisode} />
              </MobileEpisodeDisclosure>}
            </div>}

            {!desktopTheater && !layered?.touch && recommendationsSection}
          </aside>}

          <div className={`watch-film-comments min-w-0 mobile-page-gutter pt-3 sm:px-4 lg:col-start-1 lg:row-start-3 lg:px-0 lg:pt-0 ${layered?.touch && mobileView === "inline" ? "pb-2" : "pb-16"}`}>
            <CommentsSection movieSlug={movie.slug} watchMobile={Boolean(layered?.touch && mobileView === "inline")} watchInactive={Boolean(mini)} />
          </div>
          {layered?.touch && recommendationsSection && <div className="mobile-page-gutter pb-16 sm:px-4">{recommendationsSection}</div>}
          {desktopTheater && recommendationsSection && <div className="watch-theater-recommendations mobile-page-gutter sm:px-4 lg:px-0">{recommendationsSection}</div>}
          </div>
        </div>
        </div> : (
          <div className="watch-film-loading grid gap-x-8 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="watch-film-placeholder aspect-video lg:rounded-lg">
              <CrabLoading label="Đang tải phim…" />
            </div>
            <div className="watch-film-placeholder hidden h-48 rounded-xl lg:block" aria-hidden="true" />
          </div>
        )}
      </div>
    </div>
  );
}
