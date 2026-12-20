import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  Flag,
  Heart,
  Play,
  Share2,
} from "../components/Icon";
import { ArrowLeftIcon, HouseIcon } from "../components/Icon";
import { useApp } from "../context/AppContext";
import {
  getMovieDetail,
  getMoviesByFilter,
  openFeedbackGmail,
} from "../services/tauriApi";
import { recordMovieView } from "../services/supabaseService";
import type { MovieDetail, MovieSummary } from "../types/movie";
import { MobileEpisodeDisclosure } from "../components/MobileEpisodeDisclosure";
import CommentsSection from "../components/CommentsSection";
import { CatalogBadges } from "../components/CatalogBadges";
import { Button } from "../components/reui/watch-primitives";
import { MovieCardPortrait } from "../components/MovieCards";
import { DetailPageSkeleton } from "../components/Skeletons";
import { ErrorState } from "../components/StateViews";
import { getPlayableSourceIndexes } from "../utils/playableSources";
import { SourcePicker } from "../components/SourcePicker";
import { extractYoutubeId } from "../utils/format";

const DETAIL_TABS = ["episodes", "comments", "cast", "recommendations", "trailer"] as const;
type DetailTab = typeof DETAIL_TABS[number];

const fullLabel = (label: string | undefined) => /^(?:tập\s+)?(?:full|trọn bộ|hoàn tất)$/iu.test(label?.trim() ?? "");

/** Dot-separated metadata line: "★ 8.1 • 2026 • FHD • 48 tập • 1 giờ/tập". */
function DetailMetaLine({ movie, standalone }: { movie: MovieDetail; standalone: boolean }) {
  const parts: string[] = [];
  if (typeof movie.tmdbRating === "number" && movie.tmdbRating > 0) {
    parts.push(`★ ${movie.tmdbRating.toFixed(1)}`);
  }
  if (movie.year != null) parts.push(String(movie.year));
  if (movie.quality) parts.push(movie.quality.toUpperCase());
  if (!standalone && movie.episodeCurrent) {
    parts.push(
      movie.episodeTotal
        ? `${movie.episodeCurrent}/${movie.episodeTotal} tập`
        : `${movie.episodeCurrent}`,
    );
  }
  if (movie.time) parts.push(movie.time);
  if (parts.length === 0) return null;
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] font-medium text-white/75 sm:text-sm">
      {parts.map((p, i) => (
        <span key={p} className="flex items-center gap-x-2.5">
          {i > 0 && <span aria-hidden className="text-white/35">•</span>}
          <span className="tabular-nums">{p}</span>
        </span>
      ))}
    </p>
  );
}

export default function MovieDetailPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { isFavorite, toggleFavorite, getProgressForMovie, showToast } = useApp();

  const [movie, setMovie] = useState<MovieDetail | null>(null);
  const [related, setRelated] = useState<MovieSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const { hash } = useLocation();
  const tab = DETAIL_TABS.find((candidate) => candidate === searchParams.get("tab")) ?? "episodes";
  const setTab = (next: DetailTab) => {
    setSearchParams((previous) => {
      const params = new URLSearchParams(previous);
      if (next === "episodes") params.delete("tab");
      else params.set("tab", next);
      return params;
    }, { replace: true, preventScrollReset: true });
  };
  const [serverChoice, setServerChoice] = useState<number | null>(null);
  const [epQuery, setEpQuery] = useState("");
  const [epGroup, setEpGroup] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setServerChoice(null);
    setEpQuery("");
    setEpGroup(0);
    try {
      const detail = await getMovieDetail(slug);
      setMovie(detail);
      void recordMovieView(detail.slug).catch(() => undefined);

      // Load recommendations independently so a secondary API hiccup never breaks the detail page.
      const firstGenre = detail.category?.[0];
      if (firstGenre?.slug) {
        void getMoviesByFilter("genre", firstGenre.slug, { page: 1, limit: 20 })
          .then((res) => {
            setRelated(res.items.filter((m) => m.slug !== detail.slug));
          })
          .catch(() => setRelated([]));
      } else {
        setRelated([]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tải được thông tin phim.");
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (loading || !movie || tab !== "comments" || hash !== "#binh-luan") return;
    document.getElementById("binh-luan")?.scrollIntoView({ block: "start" });
  }, [hash, loading, movie, tab]);

  const servers = movie?.episodes ?? [];
  const resume = movie ? getProgressForMovie(movie.slug) : null;
  const playableSources = getPlayableSourceIndexes(servers, serverChoice ?? resume?.lastServerIndex ?? -1);
  const movieType = movie?.movieType.trim().toLowerCase();
  const standalone = playableSources.length > 0 && playableSources.every((i) => servers[i].serverData.length === 1) && (
    movieType === "single" || (movieType !== "series" && (
      fullLabel(movie?.episodeCurrent) || playableSources.every((i) => fullLabel(servers[i].serverData[0].name))
    ))
  );
  // Labels use the visible positions; playback retains the original API index.
  const sourceIndexes = playableSources;
  const savedServer = resume?.lastServerIndex ?? -1;
  const defaultServer = standalone && sourceIndexes.includes(savedServer) ? savedServer : sourceIndexes[0] ?? 0;
  const serverIdx = serverChoice ?? defaultServer;
  const activeServer = servers[serverIdx] ?? null;
  const episodes = useMemo(() => activeServer?.serverData ?? [], [activeServer]);
  const ytId = movie ? extractYoutubeId(movie.trailerUrl) : null;

  // Episode grouping for long series (50 per block) + quick search.
  const EP_GROUP_SIZE = 50;
  const groupCount = Math.max(1, Math.ceil(episodes.length / EP_GROUP_SIZE));
  const groupedEpisodes = useMemo(() => {
    const start = groupCount <= 1 ? 0 : epGroup * EP_GROUP_SIZE;
    return episodes.slice(start, start + EP_GROUP_SIZE)
      .map((episode, offset) => ({ episode, index: start + offset }));
  }, [episodes, epGroup, groupCount]);

  const filteredEpisodes = useMemo(() => {
    const q = epQuery.trim().toLowerCase();
    return q ? groupedEpisodes.filter(({ episode }) => episode.name.toLowerCase().includes(q)) : groupedEpisodes;
  }, [groupedEpisodes, epQuery]);

  if (loading) {
    return (
      <div className="pt-16">
        <DetailPageSkeleton />
      </div>
    );
  }
  if (error || !movie) {
    return (
      <div className="pt-24">
        <ErrorState message={error ?? ""} onRetry={load} />
      </div>
    );
  }

  const tabs: { id: DetailTab; label: string }[] = [
    { id: "episodes", label: "Tập phim" },
    { id: "comments", label: "Bình luận" },
    { id: "cast", label: "Diễn viên" },
    { id: "recommendations", label: "Đề xuất" },
  ];
  if (ytId) tabs.push({ id: "trailer", label: "Trailer" });

  const backdropSrc = movie.thumbUrl || movie.posterUrl;
  const posterFormats = [movie.lang, ...playableSources.map((index) => servers[index].serverName)].filter(Boolean).join(" · ");
  const routerIndex = typeof window === "undefined" ? undefined : window.history.state?.idx;
  const canGoBack = Number.isInteger(routerIndex) && routerIndex > 0;
  const watchOrigin = { detailEntryIndex: routerIndex, detailSlug: movie.slug };
  const backLabel = canGoBack ? "Quay lại" : "Về trang chủ";
  const favorited = isFavorite(movie.slug);
  const watchedUpTo = resume?.lastEpisodeIndex ?? -1;
  const canResumeStandalone = standalone && savedServer === serverIdx && resume?.lastEpisodeIndex === 0 && resume.positionMs > 0;
  const watchPath = `/xem-phim/${movie.slug}`;
  const watchTarget = standalone
    // No explicit episode for same-source resume: Watch restores its timestamp.
    ? `${watchPath}?server=${serverIdx}${canResumeStandalone ? "" : "&ep=0"}`
    : watchPath;

  const handleShare = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      showToast("Đã sao chép liên kết phim.");
    } catch {
      showToast("Không sao chép được liên kết.");
    }
  };

  return (
    <div className="min-h-screen pb-20">
      {/* Backdrop-first: large art melting seamlessly into the dark canvas */}
      <div className="relative h-[52vh] min-h-[380px] w-full overflow-hidden lg:h-[60vh]">
        <img
          src={backdropSrc}
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full object-cover object-[center_18%]"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(10,10,12,0.55) 0%, rgba(10,10,12,0.15) 30%, rgba(10,10,12,0.78) 74%, #0a0a0c 100%), linear-gradient(90deg, rgba(10,10,12,0.85) 0%, rgba(10,10,12,0.35) 50%, rgba(10,10,12,0.1) 100%)",
          }}
        />
        {/* Keep this inside the cover, below the fixed 64px navigation hit area. */}
        <div className="absolute left-4 top-[4.75rem] z-10 sm:left-6 lg:left-8">
          <Button data-detail-back aria-label={`${backLabel} từ chi tiết phim`} title={backLabel}
            className="gap-2 rounded-full border border-white/25 bg-black/70 px-3 text-white backdrop-blur-md hover:bg-black/90 focus-visible:outline-white"
            onClick={() => {
              if (canGoBack) navigate(-1);
              else navigate("/", { replace: true });
            }}>
            {canGoBack ? <ArrowLeftIcon size={17} aria-hidden /> : <HouseIcon size={17} aria-hidden />}
            {backLabel}
          </Button>
        </div>
      </div>

      {/* 2-column info block overlapping the backdrop — borderless */}
      <div className="relative z-10 mx-auto -mt-36 max-w-[1280px] mobile-page-gutter sm:px-6 lg:-mt-44 lg:px-10">
        <div className="flex flex-col gap-8 lg:flex-row lg:gap-12">
          {/* Left: poster + title + meta + actions + synopsis */}
          <div className="flex min-w-0 flex-1 flex-col gap-6 sm:flex-row">
            <div className="relative mx-auto aspect-[2/3] w-40 shrink-0 overflow-hidden rounded-xl shadow-[0_24px_60px_-16px_rgba(0,0,0,0.9)] sm:mx-0 sm:w-48 lg:w-[240px]" data-motion-item data-detail-poster data-christmas-card="poster">
              <img src={movie.posterUrl || movie.thumbUrl} alt={movie.name} className="h-full w-full object-cover" />
              <CatalogBadges lang={posterFormats} episodeCurrent={movie.episodeCurrent} movieType={movie.movieType} />
            </div>

            <div data-motion-group="panel" className="min-w-0 flex-1">
              <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-white lg:text-[42px] lg:leading-[1.08]">
                {movie.name}
              </h1>
              {movie.originName && (
                <p className="mt-1.5 text-sm font-medium text-white/55">{movie.originName}</p>
              )}

              <DetailMetaLine movie={movie} standalone={standalone} />

              {/* Primary action row */}
              <div data-detail-actions className="mt-6 flex flex-wrap items-center gap-2 sm:gap-2.5">
                <button
                  type="button"
                  onClick={() => navigate(watchTarget, { state: watchOrigin })}
                  className="inline-flex h-11 items-center gap-2 rounded-md bg-white px-4 sm:h-12 sm:px-7 text-sm font-bold text-black transition-transform duration-200 ease-[var(--ease-cinema)] hover:scale-[1.03] active:scale-[0.97]"
                >
                  <Play className="h-[18px] w-[18px] fill-black" />
                  {standalone
                    ? (canResumeStandalone ? "Tiếp tục xem" : "Xem Ngay")
                    : (resume && resume.lastEpisodeIndex >= 0 ? `Tiếp tục · Tập ${resume.lastEpisodeIndex + 1}` : "Xem Ngay")}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void toggleFavorite(movie).then((added) =>
                      showToast(
                        added ? `Đã thêm "${movie.name}" vào danh sách yêu thích.` : `Đã bỏ "${movie.name}" khỏi danh sách yêu thích.`,
                        added ? "success" : "info",
                      ),
                    );
                  }}
                  aria-label={favorited ? "Bỏ yêu thích" : "Yêu thích"}
                  className={`flex size-11 items-center justify-center rounded-full border-2 sm:size-12 transition ${
                    favorited
                      ? "border-[var(--accent-hover)] text-[var(--accent-bright)]"
                      : "border-white/35 text-white/85 hover:border-white hover:text-white"
                  }`}
                >
                  <Heart className={`h-5 w-5 ${favorited ? "fill-current" : ""}`} />
                </button>

                {ytId && (
                  <button
                    type="button"
                    onClick={() => setTab("trailer")}
                    className="inline-flex h-11 items-center gap-2 rounded-md bg-white/[0.12] px-3.5 sm:h-12 sm:px-5 text-sm font-semibold text-white transition hover:bg-white/[0.2]"
                  >
                    <Play className="h-4 w-4" /> Trailer
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleShare()}
                  aria-label="Chia sẻ"
                  className="flex size-11 items-center justify-center rounded-full border-2 sm:size-12 border-white/35 text-white/85 transition hover:border-white hover:text-white"
                >
                  <Share2 className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void openFeedbackGmail({
                      movieName: movie.name,
                      movieSlug: movie.slug,
                    })
                  }
                  aria-label="Báo lỗi phim qua Gmail"
                  title="Báo lỗi phim qua Gmail"
                  className="flex size-11 items-center justify-center rounded-full border-2 sm:size-12 border-white/35 text-white/70 transition hover:border-white hover:text-white"
                >
                  <Flag className="h-5 w-5" />
                </button>
              </div>

              {movie.content && (
                <p
                  data-selectable="true"
                  className="mt-6 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]"
                >
                  {movie.content}
                </p>
              )}
            </div>
          </div>

          {/* Right: compact facts column — plain linked text, no pill spam */}
          <aside data-motion-group="compact" className="w-full shrink-0 space-y-4 text-sm lg:w-72 lg:pt-2">
            {movie.category.length > 0 && (
              <p className="leading-relaxed">
                <span className="text-[var(--text-muted)]">Thể loại: </span>
                {movie.category.map((g, i) => (
                  <span key={g.slug || g.name}>
                    {i > 0 && <span className="text-[var(--text-muted)]"> · </span>}
                    <Link
                      to={`/kham-pha/genre/${g.slug}`}
                      className="text-[var(--text-secondary)] transition hover:text-white"
                    >
                      {g.name}
                    </Link>
                  </span>
                ))}
              </p>
            )}
            {movie.country.length > 0 && (
              <p className="leading-relaxed">
                <span className="text-[var(--text-muted)]">Quốc gia: </span>
                {movie.country.map((c, i) => (
                  <span key={c.slug || c.name}>
                    {i > 0 && <span className="text-[var(--text-muted)]"> · </span>}
                    <Link
                      to={`/kham-pha/country/${c.slug}`}
                      className="text-[var(--text-secondary)] transition hover:text-white"
                    >
                      {c.name}
                    </Link>
                  </span>
                ))}
              </p>
            )}
            {movie.director.length > 0 && (
              <p className="leading-relaxed">
                <span className="text-[var(--text-muted)]">Đạo diễn: </span>
                <span className="text-[var(--text-secondary)]">{movie.director.join(", ")}</span>
              </p>
            )}
            {movie.actor.length > 0 && (
              <p className="leading-relaxed">
                <span className="text-[var(--text-muted)]">Diễn viên: </span>
                <span className="text-[var(--text-secondary)]">{movie.actor.join(", ")}</span>
              </p>
            )}
            {movie.status && (
              <p className="leading-relaxed">
                <span className="text-[var(--text-muted)]">Trạng thái: </span>
                <span className="text-[var(--text-secondary)]">{movie.status}</span>
              </p>
            )}
            {movie.view != null && movie.view > 0 && (
              <p className="leading-relaxed tabular-nums">
                <span className="text-[var(--text-muted)]">Lượt xem: </span>
                <span className="text-[var(--text-secondary)]">
                  {movie.view.toLocaleString("vi-VN")}
                </span>
              </p>
            )}
          </aside>
        </div>

        {/* Tabs — borderless underline style */}
        <section className="mt-12">
          <div className="flex flex-wrap items-center gap-5 border-b border-white/[0.08]">
            {tabs.map((tb) => {
              const active = tab === tb.id;
              return (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => setTab(tb.id)}
                  className={`relative -mb-px whitespace-nowrap pb-3 text-sm transition-colors ${
                    active
                      ? "font-semibold text-white"
                      : "font-medium text-[var(--text-muted)] hover:text-white"
                  }`}
                >
                  {tb.label}
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-0 bottom-0 h-0.5 origin-left rounded-full bg-[var(--accent-hover)] transition-transform duration-300 ease-[var(--ease-cinema)] ${
                      active ? "scale-x-100" : "scale-x-0"
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <div className="mt-6">
            {tab === "episodes" && (
              <div className="space-y-5">
                <SourcePicker names={sourceIndexes.map((index) => servers[index].serverName)} movieTitle={movie.name}
                  posterUrl={movie.posterUrl || movie.thumbUrl}
                  selectedIndex={sourceIndexes.indexOf(serverIdx)} onSelect={(index) => {
                    setServerChoice(sourceIndexes[index]);
                    setEpGroup(0);
                  }} />


                <MobileEpisodeDisclosure key={movie.slug} enabled={!standalone && episodes.length > 1}
                  summary={watchedUpTo >= 0 && savedServer === serverIdx ? episodes[watchedUpTo]?.name : undefined}
                  total={episodes.length} listClassName="space-y-5">
                {!standalone && (episodes.length > 24 || groupCount > 1) && (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {groupCount > 1 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {Array.from({ length: groupCount }, (_, g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => setEpGroup(g)}
                            className={`rounded-md px-3 py-1.5 text-xs font-medium tabular-nums transition ${
                              g === epGroup
                                ? "bg-white/[0.16] text-white"
                                : "text-[var(--text-muted)] hover:bg-white/[0.08] hover:text-white"
                            }`}
                          >
                            {g * EP_GROUP_SIZE + 1}–{Math.min((g + 1) * EP_GROUP_SIZE, episodes.length)}
                          </button>
                        ))}
                      </div>
                    )}
                    <span data-christmas-input="compact">
                    <input
                      type="search"
                      value={epQuery}
                      onChange={(e) => setEpQuery(e.target.value)}
                      placeholder="Tìm tập…"
                      aria-label="Tìm tập"
                      className="h-9 w-44 rounded-md bg-white/[0.07] px-3.5 text-xs text-white placeholder:text-[var(--text-muted)] outline-none ring-1 ring-white/10 focus:ring-white/30"
                    />
                    </span>
                  </div>
                )}

                {!standalone && (filteredEpisodes.length === 0 ? (
                  <p className="text-sm text-[var(--text-muted)]">
                    Không có tập nào khả dụng.
                  </p>
                ) : (
                  <div data-motion-group="compact" className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10">
                    {filteredEpisodes.map(({ episode: ep, index: globalIdx }) => {
                      const isCurrent = globalIdx === watchedUpTo;
                      const isWatched = globalIdx < watchedUpTo;
                      return (
                        <button
                          key={ep.name + globalIdx}
                          type="button"
                          onClick={() =>
                            navigate(`/xem-phim/${movie.slug}?server=${serverIdx}&ep=${globalIdx}`, { state: watchOrigin })
                          }
                          className={`relative rounded-md px-2.5 py-2.5 text-xs font-medium tabular-nums transition ${
                            isCurrent
                              ? "bg-[var(--accent)] text-white"
                              : isWatched
                                ? "bg-white/[0.1] text-[var(--text-secondary)] hover:bg-white/[0.16] hover:text-white"
                                : "bg-white/[0.05] text-[var(--text-secondary)] hover:bg-white/[0.12] hover:text-white"
                          }`}
                        >
                          {ep.name}
                          {isWatched && (
                            <span
                              aria-hidden
                              className="absolute inset-x-2.5 bottom-1 h-0.5 rounded-full bg-[var(--accent-hover)]/70"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
                </MobileEpisodeDisclosure>
              </div>
            )}

            {tab === "comments" && (
              <div id="binh-luan" className="scroll-mt-24">
                <CommentsSection movieSlug={movie.slug} />
              </div>
            )}

            {tab === "cast" && (
              <div className="space-y-5">
                {movie.director.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Đạo diễn
                    </h3>
                    <p className="text-sm text-white/85">{movie.director.join(", ")}</p>
                  </div>
                )}
                {movie.actor.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Diễn viên
                    </h3>
                    <p className="text-sm leading-relaxed text-white/85">{movie.actor.join(", ")}</p>
                  </div>
                )}
                {movie.director.length === 0 && movie.actor.length === 0 && (
                  <p className="text-sm text-[var(--text-muted)]">
                    Chưa có thông tin diễn viên cho phim này.
                  </p>
                )}
              </div>
            )}

            {tab === "recommendations" && (
              related.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">
                  Chưa có phim đề xuất cùng thể loại.
                </p>
              ) : (
                <div data-motion-group className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
                  {related.map((m) => (
                    <MovieCardPortrait key={m.slug} movie={m} fluid />
                  ))}
                </div>
              )
            )}

            {tab === "trailer" && ytId && (
              <div className="aspect-video overflow-hidden rounded-xl bg-[var(--bg-void)]">
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${ytId}`}
                  title={`Trailer ${movie.name}`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="h-full w-full"
                />
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}