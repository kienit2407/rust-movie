import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams, useNavigate } from "react-router-dom";
import { ArrowLeft, ChevronRight, Flag, Heart, Play, Server } from "lucide-react";
import { useApp } from "../context/AppContext";
import { getMovieDetail, getMoviesByFilter, listWatchHistory, openFeedbackGmail } from "../services/tauriApi";
import { recordMovieView } from "../services/supabaseService";
import type { MovieDetail, MovieSummary } from "../types/movie";
import VideoPlayer from "../components/VideoPlayer";
import CommentsSection from "../components/CommentsSection";
import { AudioBadge, ErrorState } from "../components/StateViews";
import { normalizeEpisodeLabel } from "../utils/format";
import { queryIndex, resolveWatchSelection } from "../utils/watchSelection";

const SAVE_THROTTLE_MS = 5000;
const NO_SERVERS: MovieDetail["episodes"] = [];
const NO_EPISODES: MovieDetail["episodes"][number]["serverData"] = [];

// Session-wide "back" stack of watched movies (cross-movie, like YouTube back).
// Pushed on every movie slug change; the player's back button pops it.
const watchStack: { slug: string }[] = [];

export default function WatchPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const { isFavorite, toggleFavorite, getProgressForMovie, saveWatchProgress, settings, updateSettings, showToast } =
    useApp();

  const [movie, setMovie] = useState<MovieDetail | null>(null);
  const [recommendations, setRecommendations] = useState<MovieSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [serverIdx, setServerIdx] = useState(0);
  const [epIdx, setEpIdx] = useState(0);
  const [resumeMs, setResumeMs] = useState(0);

  const lastSaveRef = useRef(0);
  const recordedRef = useRef(false);
  const resumedRef = useRef(false);

  // Load movie detail
  useEffect(() => {
    let cancelled = false;
    setError(null);
    setMovie(null);
    setRecommendations([]);
    recordedRef.current = false;
    resumedRef.current = false;
    lastSaveRef.current = 0;
    getMovieDetail(slug)
      .then(async (d) => {
        if (cancelled) return;
        if (!recordedRef.current) {
          recordedRef.current = true;
          void recordMovieView(d.slug).catch(() => undefined);
        }
        const qServer = queryIndex(searchParams.get("server"));
        const qEp = queryIndex(searchParams.get("ep"));
        const history = qEp == null
          ? getProgressForMovie(d.slug) ?? (await listWatchHistory(null).catch(() => [])).find((x) => x.slug === d.slug)
          : undefined;
        if (cancelled) return;
        const selection = resolveWatchSelection(d.episodes, qServer, qEp, history);
        setServerIdx(selection.server);
        setEpIdx(selection.episode);
        setResumeMs(selection.position);
        setMovie(d);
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
        if (!cancelled) setError(e instanceof Error ? e.message : "Không tải được phim.");
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const servers = movie?.episodes ?? NO_SERVERS;
  const activeServer = servers[serverIdx] ?? null;
  const episodes = activeServer?.serverData ?? NO_EPISODES;
  const currentEp = episodes[epIdx] ?? null;
  const currentEpLabel = currentEp ? normalizeEpisodeLabel(currentEp.name) : "";

  const navigate = useNavigate();

  // Track the current movie on the session back-stack (push once per slug).
  useEffect(() => {
    if (!slug) return;
    if (watchStack.length === 0 || watchStack[watchStack.length - 1].slug !== slug) {
      watchStack.push({ slug });
    }
  }, [slug]);

  const goBackMovie = useCallback(() => {
    if (watchStack.length > 1) watchStack.pop();
    const prev = watchStack[watchStack.length - 1];
    if (prev) navigate(`/xem-phim/${prev.slug}`);
  }, [navigate]);

  // Always-available back: previous movie on the stack, else browser history.
  const goBackAlways = useCallback(() => {
    if (watchStack.length > 1) goBackMovie();
    else navigate(`/phim/${slug}`);
  }, [goBackMovie, navigate, slug]);

  const updateUrl = useCallback(
    (s: number, e: number) => {
      const next = new URLSearchParams(searchParams);
      next.set("server", String(s));
      next.set("ep", String(e));
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const selectEpisode = useCallback(
    (e: number) => {
      if (e === epIdx) return;
      resumedRef.current = false;
      lastSaveRef.current = 0;
      setEpIdx(e);
      setResumeMs(0);
      updateUrl(serverIdx, e);
    },
    [serverIdx, epIdx, updateUrl],
  );

  const selectServer = useCallback(
    (s: number) => {
      if (s === serverIdx) return;
      const name = episodes[epIdx]?.name;
      const match = servers[s]?.serverData.findIndex((ep) => ep.name === name) ?? -1;
      const nextEp = Math.max(0, match);
      resumedRef.current = false;
      lastSaveRef.current = 0;
      setServerIdx(s);
      setEpIdx(nextEp);
      setResumeMs(0);
      updateUrl(s, nextEp);
    },
    [serverIdx, episodes, epIdx, servers, updateUrl],
  );

  const handleProgress = useCallback(
    (positionMs: number, durationMs: number) => {
      // Don't overwrite a saved position with 0 before the resume seek has happened.
      if (positionMs > 0) resumedRef.current = true;
      else if (!resumedRef.current && resumeMs > 0) return;
      const now = Date.now();
      if (now - lastSaveRef.current < SAVE_THROTTLE_MS) return;
      lastSaveRef.current = now;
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
    [slug, serverIdx, epIdx, movie, currentEp, activeServer, resumeMs, saveWatchProgress],
  );

  const handleEnded = useCallback(() => {
    if (epIdx + 1 < episodes.length) {
      selectEpisode(epIdx + 1);
      showToast(`Chuyển sang tập ${String(epIdx + 2).padStart(2, "0")}.`);
    }
  }, [epIdx, episodes.length, selectEpisode, showToast]);

  if (error) return <div className="px-5 py-24"><ErrorState message={error} onRetry={() => window.location.reload()} /></div>;
  if (!movie)
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-base)]">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-[var(--accent)] border-t-transparent" />
      </div>
    );

  const favorite = isFavorite(movie.slug);

  return (
    <div className="watch-page min-h-screen">
      <div className="mx-auto max-w-[1568px] lg:px-8">
        <header className="flex min-h-14 items-center gap-2 px-2 sm:px-4 lg:px-0">
          <Link to={`/phim/${movie.slug}`} className="watch-action gap-2 px-2" aria-label="Chi tiết phim">
            <ArrowLeft size={18} aria-hidden /><span>Chi tiết phim</span>
          </Link>
        </header>
        <div className="grid gap-x-8 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0">
            <div className="overflow-hidden bg-black lg:rounded-lg">
              {currentEp ? (
                <VideoPlayer
                  key={`${slug}-${serverIdx}-${epIdx}`}
                  m3u8Url={currentEp.linkM3u8}
                  embedUrl={currentEp.linkEmbed}
                  posterUrl={movie.thumbUrl || movie.posterUrl}
                  title={movie.name}
                  episodeLabel={currentEpLabel}
                  initialPositionMs={resumeMs}
                  hasNextEpisode={epIdx + 1 < episodes.length}
                  onNextEpisode={handleEnded}
                  hasPrevEpisode={epIdx > 0}
                  onPrevEpisode={() => selectEpisode(epIdx - 1)}
                  showBack
                  backEnabled
                  onBack={goBackAlways}
                  onProgress={handleProgress}
                  episodeNames={episodes.map((ep) => normalizeEpisodeLabel(ep.name))}
                  currentEpisodeIdx={epIdx}
                  onSelectEpisode={selectEpisode}
                  serverNames={servers.map((server) => server.serverName)}
                  currentServerIdx={serverIdx}
                  onSelectServer={selectServer}
                />
              ) : (
                <div className="grid aspect-video place-items-center px-4 text-center text-sm text-white/75">Nguồn phát này chưa có tập.</div>
              )}
            </div>
            <section className="px-4 pb-5 pt-4 lg:px-0" aria-label="Thông tin đang xem">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[var(--text-secondary)]">
                {currentEpLabel && <span className="font-semibold text-[var(--accent-bright)]">{currentEpLabel}</span>}
                {movie.year != null && <span>{movie.year}</span>}
                <AudioBadge lang={movie.lang} serverName={activeServer?.serverName} />
              </div>
              <h1 className="mt-2 break-words text-2xl font-semibold leading-tight lg:text-3xl">{movie.name}</h1>
              {movie.originName && movie.originName !== movie.name && <p className="mt-1 text-sm text-[var(--text-secondary)]">{movie.originName}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="watch-action gap-2 bg-white/[0.07] px-3" aria-pressed={favorite} onClick={() => void toggleFavorite(movie)}>
                  <Heart size={18} className={favorite ? "fill-current" : ""} aria-hidden /> Yêu thích
                </button>
                <button type="button" className="watch-action gap-2 px-3" onClick={() => void openFeedbackGmail({ movieName: movie.name, movieSlug: movie.slug })}>
                  <Flag size={18} aria-hidden /> Báo lỗi
                </button>
              </div>
            </section>
          </div>
          <aside className="min-w-0 px-4 lg:row-span-2 lg:px-0" aria-label="Nguồn phát và danh sách tập">
            <div className="border-t border-white/10 bg-white/[0.035] p-4 lg:rounded-lg lg:border">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <h2 className="text-base font-semibold">Danh sách tập</h2>
                <label className="inline-flex min-h-11 items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <input type="checkbox" checked={settings.autoNextEpisode} onChange={(e) => updateSettings({ autoNextEpisode: e.target.checked })} className="size-4 accent-[#e85d3a]" />
                  Tự phát tập sau
                </label>
              </div>

              {servers.length > 0 && (
                <label className="mb-3 flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                  <Server size={18} className="shrink-0" aria-hidden />
                  <span className="shrink-0">Nguồn phát</span>
                  <select aria-label="Nguồn phát" value={serverIdx} onChange={(e) => selectServer(Number(e.target.value))}
                    className="min-h-11 min-w-0 flex-1 rounded-md border border-white/10 bg-[var(--bg-elevated)] px-2 text-[var(--text-primary)]">
                    {servers.map((server, i) => <option key={server.serverName + i} value={i}>{server.serverName}</option>)}
                  </select>
                </label>
              )}

              {episodes.length ? (
                <div className="grid grid-cols-[repeat(auto-fit,minmax(60px,1fr))] gap-2 border-t border-white/10 pt-3 lg:max-h-96 lg:overflow-y-auto">
                  {episodes.map((ep, i) => (
                    <button key={ep.name + i} type="button" aria-current={i === epIdx ? "true" : undefined}
                      onClick={() => selectEpisode(i)} title={normalizeEpisodeLabel(ep.name)}
                      className={`watch-action min-w-0 gap-1.5 px-1 tabular-nums ${i === epIdx ? "bg-white text-black" : "bg-white/[0.07]"}`}>
                      {i === epIdx && <Play size={12} className="shrink-0 fill-current" aria-hidden />}
                      <span className="truncate">{normalizeEpisodeLabel(ep.name)}</span>
                    </button>
                  ))}
                </div>
              ) : <p className="py-3 text-sm text-[var(--text-secondary)]">Chưa có tập để chọn.</p>}
            </div>

            {recommendations.length > 0 && <section className="mt-6">
              <h2 className="mb-3 text-base font-semibold">Có thể bạn cũng thích</h2>
              <div className="space-y-1">
                {recommendations.map((m) => (
                  <Link key={m.slug} to={`/phim/${m.slug}`}
                    className="group flex min-h-14 items-center gap-3 rounded-lg px-2 py-2 hover:bg-white/[0.06]">
                    {m.posterUrl && <img src={m.posterUrl} alt="" loading="lazy" className="h-16 w-11 shrink-0 rounded object-cover" />}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{m.name}</p>
                      {m.year != null && <p className="mt-1 text-xs text-[var(--text-secondary)]">{m.year}</p>}
                    </div>
                    <ChevronRight size={16} className="shrink-0 text-[var(--text-secondary)]" aria-hidden />
                  </Link>
                ))}
              </div>
            </section>}
          </aside>

          <div className="min-w-0 px-4 pb-16 pt-5 lg:px-0">
            <CommentsSection movieSlug={movie.slug} />
          </div>
        </div>
      </div>
    </div>
  );
}
