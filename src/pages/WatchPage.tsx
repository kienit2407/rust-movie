import * as Dialog from "@radix-ui/react-dialog";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams, useSearchParams, useNavigate } from "react-router-dom";
import { ArrowLeftIcon, CaretRightIcon, FlagIcon, HeartIcon, CaretLeftIcon } from "../components/Icon";
import { useApp } from "../context/AppContext";
import { getMovieDetail, getMoviesByFilter, listWatchHistory, openFeedbackGmail } from "../services/tauriApi";
import { recordMovieView } from "../services/supabaseService";
import type { MovieDetail, MovieSummary } from "../types/movie";
import CrabLoading from "../components/CrabLoading";
import VideoPlayer from "../components/VideoPlayer";
import CommentsSection from "../components/CommentsSection";
import { ErrorState } from "../components/StateViews";
import { formatDurationMs, normalizeEpisodeLabel } from "../utils/format";
import { queryIndex, resolveWatchSelection } from "../utils/watchSelection";
import { watchTrail } from "../utils/watchTrail";
import { Badge, Button } from "../components/reui/watch-primitives";
import { MobileEpisodeDisclosure } from "../components/MobileEpisodeDisclosure";
import { EpisodePicker } from "../components/EpisodePicker";
import { SourcePicker } from "../components/SourcePicker";
import { CatalogPosterThumbnail } from "../components/CatalogBadges";
import { FilmAmbient } from "../components/FilmAmbient";
import "../styles/watch-film-theme.css";
import { getPlayableSourceIndexes, isPlayableEpisode } from "../utils/playableSources";
import { episodeNumber } from "../utils/episodeGroups";

const SAVE_THROTTLE_MS = 5000;
const RESUME_PROMPT_MIN_MS = 10_000;
const NO_SERVERS: MovieDetail["episodes"] = [];
const NO_EPISODES: MovieDetail["episodes"][number]["serverData"] = [];

export default function WatchPage() {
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

  const { isFavorite, toggleFavorite, getProgressForMovie, saveWatchProgress, settings, updateSettings, showToast } =
    useApp();

  const [loaded, setLoaded] = useState<{ slug: string; targetId: number | undefined; movie: MovieDetail } | null>(null);
  const movie = loaded?.slug === slug && loaded.targetId === targetId ? loaded.movie : null;
  const [recommendations, setRecommendations] = useState<MovieSummary[]>([]);
  const [loadError, setLoadError] = useState<{ slug: string; targetId: number | undefined; message: string } | null>(null);
  const error = loadError?.slug === slug && loadError.targetId === targetId ? loadError.message : null;
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [serverIdx, setServerIdx] = useState(0);
  const [epIdx, setEpIdx] = useState(0);
  const [resumeMs, setResumeMs] = useState(0);

  const [resumePrompt, setResumePrompt] = useState<{ slug: string; position: number } | null>(null);
  const prompt = resumePrompt?.slug === slug && targetId == null ? resumePrompt : null;

  const lastSaveRef = useRef<{ key: string; time: number; position: number } | null>(null);
  const recordedRef = useRef(false);
  const resumedRef = useRef(false);

  // Load movie detail
  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    setResumePrompt(null);
    setRecommendations([]);
    recordedRef.current = false;
    resumedRef.current = false;
    lastSaveRef.current = null;
    getMovieDetail(slug)
      .then(async (d) => {
        if (cancelled) return;
        if (!recordedRef.current) {
          recordedRef.current = true;
          void recordMovieView(d.slug).catch(() => undefined);
        }
        const qServer = queryIndex(searchParams.get("server"));
        const qEp = queryIndex(searchParams.get("ep"));
        const stop = watchTrail.find(d.slug, targetId);
        const cachedHistory = !stop ? getProgressForMovie(d.slug) : undefined;
        const localHistory = !stop ? (await listWatchHistory(null).catch(() => [])).find((x) => x.slug === d.slug) : undefined;
        const history = localHistory && (!cachedHistory || localHistory.watchedAt >= cachedHistory.watchedAt)
          ? localHistory : cachedHistory;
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
          void getMoviesByFilter("genre", firstCat.slug, { page: 1, limit: 10 })
            .then((res) => {
              // Never recommend the movie currently being watched.
              if (!cancelled) setRecommendations(res.items.filter((m) => m.slug !== d.slug));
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
  }, [slug, targetId, loadAttempt]);

  const servers = movie?.episodes ?? NO_SERVERS;
  const sourceIndexes = useMemo(() => getPlayableSourceIndexes(servers, serverIdx), [servers, serverIdx]);
  const serverNames = useMemo(() => sourceIndexes.map((index) => servers[index].serverName), [servers, sourceIndexes]);
  const activeSourceIndex = sourceIndexes.indexOf(serverIdx);
  const activeServer = servers[serverIdx] ?? null;
  const episodes = activeServer?.serverData ?? NO_EPISODES;
  const episodeNames = useMemo(() => episodes.map((episode) => episode.name), [episodes]);
  const previousEpisodeIndex = episodes.reduce((previous, episode, index) =>
    index < epIdx && isPlayableEpisode(episode) ? index : previous, -1);
  const nextEpisodeIndex = episodes.findIndex((episode, index) => index > epIdx && isPlayableEpisode(episode));
  const currentEp = episodes[epIdx] ?? null;
  const standAlone = episodes.length === 1 && (movie?.movieType === "single" || /^(?:tập\s+)?(?:full|trọn bộ|hoàn tất)$/iu.test(currentEp?.name.trim() ?? ""));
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

  const updateUrl = useCallback(
    (s: number, e: number) => {
      const next = new URLSearchParams(searchParams);
      next.set("server", String(s));
      next.set("ep", String(e));
      setSearchParams(next, { replace: true, state: location.state });
    },
    [searchParams, setSearchParams, location.state],
  );

  const selectEpisode = useCallback(
    (e: number) => {
      if (e === epIdx || !isPlayableEpisode(episodes[e])) return;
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
      resumedRef.current = false;
      lastSaveRef.current = null;
      watchTrail.update(trailId, { server: s, episode: nextEp, position: 0 });
      setServerIdx(s);
      setEpIdx(nextEp);
      setResumeMs(0);
      updateUrl(s, nextEp);
    },
    [serverIdx, episodes, epIdx, servers, trailId, updateUrl],
  );

  const selectServerFromDrawer = useCallback((index: number) => {
    if (index === serverIdx || !servers[index]) return;
    restoreDrawerFocus.current = true;
    selectServer(index);
  }, [serverIdx, servers, selectServer]);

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
  }, [serverIdx]);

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
      lastSaveRef.current = { key, time: now, position: positionMs };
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
      });
    },
    [slug, serverIdx, epIdx, movie, currentEp, activeServer, saveWatchProgress],
  );

  const handleEnded = useCallback(() => {
    if (nextEpisodeIndex < 0) return;
    selectEpisode(nextEpisodeIndex);
    showToast(`Đang phát ${normalizeEpisodeLabel(episodes[nextEpisodeIndex].name)}.`);
  }, [episodes, nextEpisodeIndex, selectEpisode, showToast]);

  const answerResume = (continueFromSaved: boolean) => {
    if (!prompt) return;
    if (!continueFromSaved) {
      setResumeMs(0);
      watchTrail.update(trailId, { position: 0 });
    }
    setResumePrompt(null);
  };

  const favorite = movie ? isFavorite(movie.slug) : false;
  const showEpisodeControls = episodes.length > 0 && !standAlone;
  const showSource = sourceIndexes.length > 0;
  const audio = /thuyết\s*minh/i.test(activeServer?.serverName ?? "")
    ? "Thuyết minh" : /lồng\s*tiếng/i.test(activeServer?.serverName ?? "")
      ? "Lồng tiếng" : /viet\s*sub|phụ\s*đề/i.test(activeServer?.serverName ?? "")
        ? "Phụ đề" : movie?.lang;

  return (
    <div className="watch-page watch-film-theme min-h-screen" data-film-theme="" ref={watchPageRef}>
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
      <FilmAmbient artwork={loaded?.movie.thumbUrl || loaded?.movie.posterUrl || ""} fallbackArtwork={loaded?.movie.posterUrl || ""} />
      <div className="watch-film-content mx-auto max-w-[1568px] lg:px-8">
        {error ? (
          <div className="px-5 py-24"><ErrorState message={error} onRetry={() => setLoadAttempt((attempt) => attempt + 1)} /></div>
        ) : movie ? <div className="watch-film-enter">
        <header className="flex min-h-14 items-center gap-2 mobile-page-gutter sm:px-4 lg:px-0">
          <Link to={`/phim/${movie.slug}`} replace className="watch-action gap-2 px-2" aria-label="Chi tiết phim"
            onClick={(event) => {
              if (!backToKnownDetail || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              navigate(-1);
            }}
          >
            <ArrowLeftIcon size={18} aria-hidden /><span>Chi tiết phim</span>
          </Link>
          {currentEp?.linkM3u8 && <Link
            to={`/xem-chung?phim=${encodeURIComponent(movie.slug)}&nguon=${serverIdx}&tap=${epIdx}`}
            className="watch-action ml-auto gap-2 px-3">Xem chung</Link>}
        </header>
        <div className="grid gap-x-8 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0">
            <div className="watch-film-video overflow-hidden bg-black lg:rounded-lg">
              {prompt ? <div aria-hidden className="aspect-video bg-black" /> : currentEp ? (
                <VideoPlayer
                  key={`${slug}-${serverIdx}-${epIdx}`}
                  m3u8Url={currentEp.linkM3u8}
                  embedUrl={currentEp.linkEmbed}
                  posterUrl={movie.thumbUrl || movie.posterUrl}
                  title={movie.name}
                  episodeLabel={currentEpLabel}
                  initialPositionMs={resumeMs}
                  hasNextEpisode={nextEpisodeIndex >= 0}
                  onNextEpisode={handleEnded}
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
                  onSelectServer={(index) => selectServerFromDrawer(sourceIndexes[index])}
                />
              ) : (
                <div className="grid aspect-video place-items-center px-4 text-center text-sm text-white/75">Nguồn phát này chưa có tập.</div>
              )}
            </div>
            <section data-motion-group="panel" className="watch-film-meta mobile-page-gutter sm:px-4 pb-5 pt-4 lg:px-0" aria-label="Thông tin đang xem">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                {currentEpLabel && <Badge variant="info" data-film-badge="episode">{currentEpLabel}</Badge>}
                {movie.year != null && <span>{movie.year}</span>}
                {audio && <Badge>{audio}</Badge>}
              </div>
              <h1 className="mt-2 break-words text-2xl font-semibold leading-tight lg:text-3xl">{movie.name}</h1>
              {movie.originName && movie.originName !== movie.name && <p className="mt-1 text-sm text-[var(--text-secondary)]">{movie.originName}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="default" data-film-action="primary" className="gap-2 px-3" aria-pressed={favorite} onClick={() => void toggleFavorite(movie)}>
                  <HeartIcon size={18} weight={favorite ? "fill" : "regular"} aria-hidden /> Yêu thích
                </Button>
                <Button data-film-action="secondary" className="gap-2 px-3" onClick={() => void openFeedbackGmail({ movieName: movie.name, movieSlug: movie.slug })}>
                  <FlagIcon size={18} aria-hidden /> Báo lỗi
                </Button>
              </div>
            </section>
          </div>
          {(showEpisodeControls || showSource || recommendations.length > 0) && <aside className="min-w-0 mobile-page-gutter sm:px-4 lg:row-span-2 lg:px-0" aria-label="Nguồn phát và danh sách tập">
            {(showEpisodeControls || showSource) && <div data-motion-item className="watch-episode-panel">
              {showEpisodeControls && <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <h2 className="text-base font-semibold">Danh sách tập</h2>
                <Button role="switch" aria-checked={settings.autoNextEpisode} className="watch-auto-switch"
                  onClick={() => updateSettings({ autoNextEpisode: !settings.autoNextEpisode })}>
                  <span>Tự phát tập sau</span><span className="watch-auto-track" aria-hidden />
                </Button>
              </div>}

              {showSource && <SourcePicker names={serverNames} selectedIndex={activeSourceIndex} movieTitle={movie.name}
                posterUrl={movie.posterUrl || movie.thumbUrl} onSelect={(index) => selectServer(sourceIndexes[index])} />}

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

            {recommendations.length > 0 && <section className="mt-6">
              <h2 className="mb-3 text-base font-semibold">Có thể bạn cũng thích</h2>
              <div data-motion-group className="space-y-1">
                {recommendations.map((m) => (
                  <Link key={m.slug} to={`/phim/${m.slug}`} replace
                    className="group flex min-h-14 items-center gap-3 rounded-lg px-2 py-2 hover:bg-white/[0.06]">
                    <CatalogPosterThumbnail src={m.posterUrl || m.thumbUrl} lang={m.lang}
                      episodeCurrent={m.episodeCurrent} movieType={m.movieType} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{m.name}</p>
                      {m.year != null && <p className="mt-1 text-xs text-[var(--text-secondary)]">{m.year}</p>}
                    </div>
                    <CaretRightIcon size={16} className="shrink-0 text-[var(--text-secondary)]" aria-hidden />
                  </Link>
                ))}
              </div>
            </section>}
          </aside>}

          <div className="min-w-0 mobile-page-gutter sm:px-4 pb-16 pt-5 lg:px-0">
            <CommentsSection movieSlug={movie.slug} />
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
