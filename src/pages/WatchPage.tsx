import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams, useNavigate } from "react-router-dom";
import { ChevronLeft, Flag, Heart, Keyboard, Play } from "lucide-react";
import { useApp } from "../context/AppContext";
import { getMovieDetail, getMoviesByFilter, listWatchHistory, openFeedbackGmail } from "../services/tauriApi";
import { recordMovieView } from "../services/supabaseService";
import type { MovieDetail, MovieSummary } from "../types/movie";
import VideoPlayer from "../components/VideoPlayer";
import CommentsSection from "../components/CommentsSection";
import { AudioBadge, ErrorState } from "../components/StateViews";

const SHORTCUTS: { keys: string; desc: string }[] = [
  { keys: "Space / K", desc: "Tạm dừng / Phát" },
  { keys: "← →", desc: "Tua 5 giây" },
  { keys: "J L", desc: "Tua 10 giây" },
  { keys: "↑ ↓", desc: "Tăng / Giảm âm lượng" },
  { keys: "F", desc: "Toàn màn hình" },
  { keys: "M", desc: "Tắt / Bật tiếng" },
  { keys: "P", desc: "Ảnh nền / PiP" },
  { keys: "N", desc: "Tập tiếp theo" },
];

const SAVE_THROTTLE_MS = 5000;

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
  const [showShortcuts, setShowShortcuts] = useState(false);

  const lastSaveRef = useRef(0);
  const recordedRef = useRef(false);
  const resumedRef = useRef(false);

  // Load movie detail
  useEffect(() => {
    let cancelled = false;
    setError(null);
    getMovieDetail(slug)
      .then((d) => {
        if (cancelled) return;
        setMovie(d);
        if (!recordedRef.current) {
          recordedRef.current = true;
          void recordMovieView(d.slug).catch(() => undefined);
        }
        // Restore position from query params or saved progress
        const qServerRaw = searchParams.get("server");
        const qEpRaw = searchParams.get("ep");
        const qServer = qServerRaw == null ? NaN : Number(qServerRaw);
        const qEp = qEpRaw == null ? NaN : Number(qEpRaw);
        if (Number.isFinite(qServer) && qServer >= 0 && qServer < d.episodes.length) setServerIdx(qServer);
        else if (d.episodes.length > 0) setServerIdx(0);
        const epCount = d.episodes[serverIdx >= 0 ? serverIdx : 0]?.serverData?.length ?? 0;
        if (Number.isFinite(qEp) && qEp >= 0 && qEp < epCount) setEpIdx(qEp);
        else {
          const applyResume = (p: { lastEpisodeIndex: number; positionMs: number } | undefined) => {
            if (p && p.lastEpisodeIndex >= 0 && p.lastEpisodeIndex < epCount) {
              setEpIdx(p.lastEpisodeIndex);
              setResumeMs(p.positionMs);
            }
          };
          const p = getProgressForMovie(d.slug);
          if (p) applyResume(p);
          else
            void listWatchHistory(null).then((all) =>
              applyResume(all.find((x) => x.slug === d.slug)),
            );
        }
        const firstCat = d.category?.[0];
        if (firstCat) {
          void getMoviesByFilter("genre", firstCat.slug, { page: 1, limit: 10 })
            .then((res) => {
              if (!cancelled) setRecommendations(res.items);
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

  const servers = movie?.episodes ?? [];
  const activeServer = servers[serverIdx] ?? null;
  const episodes = activeServer?.serverData ?? [];
  const currentEp = episodes[epIdx] ?? null;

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
      setEpIdx(e);
      setResumeMs(0);
      updateUrl(serverIdx, e);
      // Keep the episode strip scrolled to the active episode without letting
      // the browser scroll the whole page into view.
      window.requestAnimationFrame(() => {
        document
          .querySelector('[data-ep-strip] button[aria-current="true"]')
          ?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
      });
    },
    [serverIdx, epIdx, updateUrl],
  );

  const selectServer = useCallback(
    (s: number) => {
      if (s === serverIdx) return;
      setServerIdx(s);
      // A different server is a different video list — go back to its first
      // episode instead of keeping an index that may not exist there.
      setEpIdx(0);
      setResumeMs(0);
      updateUrl(s, 0);
    },
    [serverIdx, epIdx, updateUrl],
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
    if (settings.autoNextEpisode && epIdx + 1 < episodes.length) {
      selectEpisode(epIdx + 1);
      showToast(`Chuyển sang tập ${epIdx + 2}.`);
    }
  }, [settings.autoNextEpisode, epIdx, episodes.length, selectEpisode, showToast]);

  if (error) return <ErrorState message={error} onRetry={() => window.location.reload()} />;
  if (!movie)
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0b0c10]">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-[var(--accent)] border-t-transparent" />
      </div>
    );

  return (
    <div className="min-h-screen bg-[#0b0c10] pt-16">
      {/* Breadcrumb bar */}
      <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 backdrop-blur">
        <div className="mx-auto flex max-w-[1540px] items-center gap-3 px-4 py-3 sm:gap-4 sm:px-6 lg:px-10">
          <Link
            to={`/phim/${movie.slug}`}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm text-[var(--text-muted)] transition hover:text-[var(--accent-bright)]"
          >
            <ChevronLeft className="h-4 w-4 shrink-0" />
            <span>Quay lại<span className="hidden sm:inline"> chi tiết</span></span>
          </Link>
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--text-primary)]">{movie.name}</span>
          {currentEp && (
            <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--accent)]/20 px-3 py-1 text-xs text-[var(--accent-bright)]">
              {currentEp.name}
            </span>
          )}
        </div>
      </div>

      {/* Theater */}
      <div className="mx-auto max-w-[1540px] px-3 pt-4 sm:px-6 sm:pt-5 lg:px-10">
        <div className="mt-2 overflow-hidden rounded-t-2xl bg-[#07080b] sm:mt-6">
          {currentEp ? (
            <VideoPlayer
              key={`${activeServer?.serverName ?? "s"}-${epIdx}`}
              m3u8Url={currentEp.linkM3u8}
              embedUrl={currentEp.linkEmbed}
              posterUrl={movie.thumbUrl || movie.posterUrl}
              title={movie.name}
              episodeLabel={currentEp.name}
              initialPositionMs={resumeMs}
              hasNextEpisode={epIdx + 1 < episodes.length}
              onNextEpisode={handleEnded}
              hasPrevEpisode={epIdx > 0}
              onPrevEpisode={() => selectEpisode(epIdx - 1)}
              showBack
              backEnabled={watchStack.length > 1}
              onBack={goBackMovie}
              onProgress={handleProgress}
            />
          ) : (
            <div className="flex aspect-video items-center justify-center text-sm text-[var(--text-muted)]">
              Không có tập nào cho server này.
            </div>
          )}
        </div>

        {/* Utility bar */}
        <div className="flex flex-col gap-2.5 rounded-b-2xl border-x border-b border-[var(--border-subtle)] bg-[#0e1017] px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div data-ep-strip className="hide-scrollbar flex w-full items-center gap-2 overflow-x-auto sm:w-auto sm:min-w-0">
            {currentEp && (
              <span className="shrink-0 rounded-full bg-[var(--accent)]/15 px-3 py-1 text-xs text-[var(--accent-bright)]">
                {currentEp.name}
              </span>
            )}
            <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto">
              {servers.map((s, i) => (
                <button
                  key={s.serverName + i}
                  type="button"
                  onClick={() => selectServer(i)}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs transition ${
                    i === serverIdx
                      ? "border border-[var(--accent-hover)] bg-[var(--accent)]/15 text-[var(--accent-bright)]"
                      : "border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {s.serverName}
                </button>
              ))}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => void toggleFavorite(movie)}
              aria-label="Yêu thích"
              className={`inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-subtle)] transition ${
                isFavorite(movie.slug) ? "text-[var(--accent-bright)]" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Heart className={`h-4 w-4 ${isFavorite(movie.slug) ? "fill-current" : ""}`} />
            </button>

            <button
              type="button"
              onClick={() => updateSettings({ autoNextEpisode: !settings.autoNextEpisode })}
              aria-pressed={settings.autoNextEpisode}
              className={`rounded-full px-3 py-1.5 text-xs transition ${
                settings.autoNextEpisode
                  ? "bg-[var(--accent)]/20 text-[var(--accent-bright)]"
                  : "border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              Auto-Next {settings.autoNextEpisode ? "Bật" : "Tắt"}
            </button>

            <div className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => setShowShortcuts((v) => !v)}
                aria-label="Phím tắt"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
              >
                <Keyboard className="h-4 w-4" />
              </button>
              {showShortcuts && (
                <div className="absolute bottom-11 right-0 z-20 w-56 rounded-xl border border-[var(--border-subtle)] bg-[#0e1017] p-3 shadow-2xl">
                  {SHORTCUTS.map((s) => (
                    <div key={s.keys} className="flex items-center justify-between py-1 text-xs">
                      <kbd className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[var(--accent-bright)]">
                        {s.keys}
                      </kbd>
                      <span className="text-[var(--text-muted)]">{s.desc}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() =>
                void openFeedbackGmail({
                  movieName: movie.name,
                  movieSlug: movie.slug,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-muted)] transition hover:border-[var(--accent)] hover:text-[var(--accent-bright)]"
            >
              <Flag className="h-3.5 w-3.5" /> Báo lỗi / Góp ý
            </button>
          </div>
        </div>

        {/* Below theater: 2-column split */}
        <div className="mt-8 grid grid-cols-1 gap-8 pb-16 lg:grid-cols-[1fr_360px]">
          {/* Left */}
          <div className="min-w-0 space-y-8">
            {/* Summary strip */}
            <div className="flex items-center gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 p-4">
              <Link to={`/phim/${movie.slug}`}>
                <img src={movie.posterUrl} alt={movie.name} className="h-20 w-14 rounded-lg object-cover" />
              </Link>
              <div className="min-w-0">
                <Link
                  to={`/phim/${movie.slug}`}
                  className="block truncate font-medium text-[var(--text-primary)] hover:text-[var(--accent-bright)]"
                >
                  {movie.name}
                </Link>
                {movie.year != null && <p className="text-xs text-[var(--text-muted)]">{movie.year}</p>}
                <AudioBadge lang={movie.lang} serverName={activeServer?.serverName} episodeCurrent={epIdx + 1} />
              </div>
            </div>

            {/* Episode selector */}
            {episodes.length > 0 && (
              <div>
                <h2 className="mb-3 text-sm font-semibold text-[var(--text-secondary)]">Danh sách tập</h2>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-8 lg:grid-cols-12">
                  {episodes.map((ep, i) => (
                    <button
                      key={ep.name + i}
                      type="button"
                      onClick={() => selectEpisode(i)}
                      className={`inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg border px-2 py-2 text-xs transition ${
                        i === epIdx
                          ? "border-[var(--accent-hover)] bg-[var(--accent)]/20 text-[var(--accent-bright)]"
                          : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent)]"
                      }`}
                    >
                      {i === epIdx && <Play className="h-3 w-3 fill-current" />}
                      {ep.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <CommentsSection movieSlug={movie.slug} />
          </div>

          {/* Right rail */}
          <aside className="space-y-3">
            <h2 className="text-sm font-semibold text-[var(--text-secondary)]">Có thể bạn cũng thích</h2>
            {recommendations.map((m) => (
              <Link
                key={m.slug}
                to={`/phim/${m.slug}`}
                className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/60 p-2 transition hover:border-[var(--accent)]"
              >
                <img src={m.posterUrl} alt={m.name} className="h-16 w-11 rounded-md object-cover" />
                <div className="min-w-0">
                  <p className="truncate text-sm text-[var(--text-primary)]">{m.name}</p>
                  {m.year != null && <p className="text-xs text-[var(--text-muted)]">{m.year}</p>}
                </div>
              </Link>
            ))}
          </aside>
        </div>
      </div>
    </div>
  );
}