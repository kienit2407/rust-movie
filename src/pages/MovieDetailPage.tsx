import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { motion } from "motion/react";
import {
  Calendar,
  Clock,
  Flag,
  Heart,
  MonitorPlay,
  Play,
  Share2,
  Star,
  Tag,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import {
  FEEDBACK_MAILTO,
  getMovieDetail,
  getMoviesByFilter,
  openExternalUrl,
} from "../services/tauriApi";
import { recordMovieView } from "../services/supabaseService";
import type { MovieDetail, MovieSummary } from "../types/movie";
import CommentsSection from "../components/CommentsSection";
import { MovieCardPortrait } from "../components/MovieCards";
import { DetailPageSkeleton } from "../components/Skeletons";
import { ErrorState } from "../components/StateViews";
import { detectAudioBadge, extractYoutubeId } from "../utils/format";

type DetailTab = "episodes" | "comments" | "cast" | "recommendations" | "trailer";

const SERVER_TINTS = [
  "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  "border-sky-500/30 bg-sky-500/10 text-sky-300",
  "border-amber-500/30 bg-amber-500/10 text-amber-300",
  "border-violet-500/30 bg-violet-500/10 text-violet-300",
  "border-rose-500/30 bg-rose-500/10 text-rose-300",
];

export default function MovieDetailPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { isFavorite, toggleFavorite, getProgressForMovie, showToast } = useApp();

  const [movie, setMovie] = useState<MovieDetail | null>(null);
  const [related, setRelated] = useState<MovieSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<DetailTab>("episodes");
  const [serverIdx, setServerIdx] = useState(0);
  const [compactView, setCompactView] = useState(true);
  const [epQuery, setEpQuery] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const detail = await getMovieDetail(slug);
      setMovie(detail);
      void recordMovieView(detail.slug);
      const firstGenre = detail.category?.[0];
      if (firstGenre) {
        const res = await getMoviesByFilter("genre", firstGenre.slug, { page: 1, limit: 12 });
        setRelated(res.items.filter((m) => m.slug !== detail.slug));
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

  const servers = movie?.episodes ?? [];
  const activeServer = servers[serverIdx] ?? null;
  const episodes = useMemo(() => activeServer?.serverData ?? [], [activeServer]);
  const resume = movie ? getProgressForMovie(movie.slug) : null;
  const ytId = movie ? extractYoutubeId(movie.trailerUrl) : null;

  const filteredEpisodes = useMemo(() => {
    if (!epQuery.trim()) return episodes;
    const q = epQuery.trim().toLowerCase();
    return episodes.filter((ep) => ep.name.toLowerCase().includes(q));
  }, [episodes, epQuery]);

  if (loading) return <DetailPageSkeleton />;
  if (error || !movie) return <ErrorState message={error ?? ""} onRetry={load} />;

  const tabs: { id: DetailTab; label: string }[] = [
    { id: "episodes", label: "Tập phim" },
    { id: "comments", label: "Bình luận" },
    { id: "cast", label: "Diễn viên" },
    { id: "recommendations", label: "Đề xuất" },
  ];
  if (ytId) tabs.push({ id: "trailer", label: "Trailer" });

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
    <div className="min-h-screen bg-[#0b0c10] pb-20">
      {/* Full-bleed backdrop banner */}
      <div className="relative h-[420px] w-full overflow-hidden">
        <img
          src={movie.posterUrl}
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-sm [mask-image:radial-gradient(ellipse_at_center,black_55%,transparent_100%)]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#0b0c10]/40 to-[#0b0c10]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.05)_1px,transparent_0)] [background-size:22px_22px] mix-blend-overlay" />
      </div>

      {/* Asymmetric cinema layout */}
      <div className="relative z-10 mx-auto -mt-48 grid max-w-[1520px] grid-cols-1 gap-6 px-8 lg:grid-cols-[380px_1fr] lg:px-12">
        {/* Left column */}
        <aside className="h-fit rounded-[20px_44px_20px_20px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 p-7 backdrop-blur-xl">
          <img
            src={movie.posterUrl}
            alt={movie.name}
            className="w-44 rounded-xl shadow-2xl"
            loading="lazy"
          />
          <h1 className="mt-5 font-display text-2xl font-bold leading-tight text-[var(--text-primary)]">
            {movie.name}
          </h1>
          {movie.originName && (
            <p className="mt-1 text-sm text-[var(--accent-bright)]">{movie.originName}</p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
            {movie.tmdbRating != null && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1">
                <Star className="h-3 w-3 text-amber-400" />
                <span className="tabular-nums">{movie.tmdbRating.toFixed(1)}</span>
              </span>
            )}
            {movie.year != null && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1">
                <Calendar className="h-3 w-3" /> {movie.year}
              </span>
            )}
            {movie.quality && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1">
                <MonitorPlay className="h-3 w-3" /> {movie.quality}
              </span>
            )}
            {Number(movie.episodeTotal) > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 tabular-nums">
                {movie.episodeCurrent}/{movie.episodeTotal} tập
              </span>
            )}
            {movie.time && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1">
                <Clock className="h-3 w-3" /> {movie.time}
              </span>
            )}
          </div>

          {movie.category.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {movie.category.map((g) => (
                <Link
                  key={g.slug}
                  to={`/kham-pha/genre/${g.slug}`}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)]/15 px-3 py-1 text-xs text-[var(--accent-bright)] transition hover:bg-[var(--accent)]/25"
                >
                  <Tag className="h-3 w-3" /> {g.name}
                </Link>
              ))}
            </div>
          )}

          {movie.content && (
            <p data-selectable="true" className="mt-5 text-sm leading-relaxed text-[var(--text-secondary)]">
              {movie.content}
            </p>
          )}

          {(movie.director.length > 0 || movie.actor.length > 0) && (
            <div className="mt-5 space-y-2 border-t border-[var(--border-subtle)] pt-4 text-sm">
              {movie.director.length > 0 && (
                <p>
                  <span className="text-[var(--text-muted)]">Đạo diễn: </span>
                  <span className="text-[var(--text-primary)]">{movie.director.join(", ")}</span>
                </p>
              )}
              {movie.actor.length > 0 && (
                <p>
                  <span className="text-[var(--text-muted)]">Diễn viên: </span>
                  <span className="text-[var(--text-primary)]">{movie.actor.join(", ")}</span>
                </p>
              )}
            </div>
          )}
        </aside>

        {/* Right main panel */}
        <main className="rounded-[44px_20px_20px_20px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 p-8 backdrop-blur-xl">
          {/* Action bar */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => navigate(`/xem-phim/${movie.slug}`)}
              className="cta-copper inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold"
            >
              <Play className="h-4 w-4 fill-current" />
              {resume && resume.lastEpisodeIndex >= 0
                ? `Tiếp tục · Tập ${resume.lastEpisodeIndex + 1}`
                : "Xem Ngay"}
            </button>

            <button
              type="button"
              onClick={() => void toggleFavorite(movie)}
              aria-label="Yêu thích"
              className={`inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-subtle)] transition ${
                isFavorite(movie.slug)
                  ? "bg-[var(--accent)]/20 text-[var(--accent-bright)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Heart className={`h-4 w-4 ${isFavorite(movie.slug) ? "fill-current" : ""}`} />
            </button>

            {ytId && (
              <button
                type="button"
                onClick={() => setTab("trailer")}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] px-4 py-2 text-sm text-[var(--text-secondary)] transition hover:border-[var(--accent)] hover:text-[var(--accent-bright)]"
              >
                <Play className="h-3.5 w-3.5" /> Trailer
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleShare()}
              aria-label="Chia sẻ"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
            >
              <Share2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => openExternalUrl(FEEDBACK_MAILTO)}
              aria-label="Báo lỗi / Góp ý"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
            >
              <Flag className="h-4 w-4" />
            </button>
          </div>

          {/* Tabs */}
          <div className="mt-8 flex gap-6 border-b border-[var(--border-subtle)]">
            {tabs.map((tb) => (
              <button
                key={tb.id}
                type="button"
                onClick={() => setTab(tb.id)}
                className={`relative pb-3 text-sm font-medium transition ${
                  tab === tb.id ? "text-[var(--accent-bright)]" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {tb.label}
                {tab === tb.id && (
                  <motion.div
                    layoutId="detail-tab-underline"
                    className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-[var(--accent-hover)]"
                  />
                )}
              </button>
            ))}
          </div>

          {/* Tab content */}
          <div className="mt-6">
            {tab === "episodes" && (
              <div className="space-y-6">
                {/* Server selector */}
                {servers.length > 0 && (
                  <div className="grid grid-cols-3 gap-3">
                    {servers.map((s, i) => {
                      const badge = detectAudioBadge(movie.lang, s.serverName);
                      const tint = SERVER_TINTS[i % SERVER_TINTS.length];
                      const active = i === serverIdx;
                      return (
                        <button
                          key={s.serverName + i}
                          type="button"
                          onClick={() => setServerIdx(i)}
                          className={`rounded-xl border p-3 text-left text-sm transition ${
                            active
                              ? "border-[var(--accent-hover)] bg-[var(--accent)]/10 text-[var(--text-primary)]"
                              : `${tint} opacity-80 hover:opacity-100`
                          }`}
                        >
                          <span className="block font-semibold">{s.serverName}</span>
                          {badge && <span className="mt-0.5 block text-xs opacity-80">{badge.label}</span>}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* View mode + search */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex overflow-hidden rounded-full border border-[var(--border-subtle)] text-xs">
                    <button
                      type="button"
                      onClick={() => setCompactView(true)}
                      className={`px-4 py-1.5 transition ${compactView ? "bg-[var(--accent)]/20 text-[var(--accent-bright)]" : "text-[var(--text-muted)]"}`}
                    >
                      Thu gọn
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompactView(false)}
                      className={`px-4 py-1.5 transition ${!compactView ? "bg-[var(--accent)]/20 text-[var(--accent-bright)]" : "text-[var(--text-muted)]"}`}
                    >
                      Trực quan
                    </button>
                  </div>
                  {episodes.length > 24 && (
                    <input
                      type="search"
                      value={epQuery}
                      onChange={(e) => setEpQuery(e.target.value)}
                      placeholder="Lọc tập..."
                      className="w-44 rounded-full border border-[var(--border-subtle)] bg-transparent px-4 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                    />
                  )}
                </div>

                {/* Episode grid */}
                {filteredEpisodes.length === 0 ? (
                  <p className="text-sm text-[var(--text-muted)]">Không có tập nào khớp.</p>
                ) : compactView ? (
                  <div className="grid grid-cols-8 gap-2">
                    {filteredEpisodes.map((ep, i) => (
                      <button
                        key={ep.name + i}
                        type="button"
                        onClick={() => navigate(`/xem-phim/${movie.slug}?server=${serverIdx}&ep=${i}`)}
                        className="rounded-lg border border-[var(--border-subtle)] px-2 py-2 text-xs text-[var(--text-secondary)] transition hover:border-[var(--accent)] hover:text-[var(--accent-bright)]"
                      >
                        {ep.name}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-4 gap-3 lg:grid-cols-5">
                    {filteredEpisodes.map((ep, i) => (
                      <button
                        key={ep.name + i}
                        type="button"
                        onClick={() => navigate(`/xem-phim/${movie.slug}?server=${serverIdx}&ep=${i}`)}
                        className="group flex flex-col gap-2 rounded-xl border border-[var(--border-subtle)] p-3 text-left transition hover:border-[var(--accent)]"
                      >
                        <span className="flex h-20 items-center justify-center rounded-lg bg-[#07080b] text-[var(--text-muted)] transition group-hover:text-[var(--accent-bright)]">
                          <Play className="h-6 w-6" />
                        </span>
                        <span className="text-xs text-[var(--text-secondary)]">{ep.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === "comments" && <CommentsSection movieSlug={movie.slug} />}

            {tab === "cast" && (
              <div className="flex flex-wrap gap-3">
                {movie.director.length > 0 && (
                  <span className="rounded-full border border-[var(--accent)]/40 px-4 py-2 text-sm text-[var(--accent-bright)]">
                    Đạo diễn: {movie.director.join(", ")}
                  </span>
                )}
                {movie.actor.map((actor) => (
                  <span
                    key={actor}
                    className="rounded-full border border-[var(--border-subtle)] px-4 py-2 text-sm text-[var(--text-secondary)]"
                  >
                    {actor}
                  </span>
                ))}
              </div>
            )}

            {tab === "recommendations" && (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                {related.map((m) => (
                  <MovieCardPortrait key={m.slug} movie={m} />
                ))}
              </div>
            )}

            {tab === "trailer" && ytId && (
              <div className="aspect-video overflow-hidden rounded-2xl bg-[#07080b]">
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
        </main>
      </div>
    </div>
  );
}