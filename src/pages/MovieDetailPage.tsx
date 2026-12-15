import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { motion } from "motion/react";
import {
  Calendar,
  Clock,
  Flag,
  Globe,
  Heart,
  MonitorPlay,
  Play,
  Share2,
  Star,
  Tag,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import {
  getMovieDetail,
  getMoviesByFilter,
  openFeedbackGmail,
} from "../services/tauriApi";
import { recordMovieView } from "../services/supabaseService";
import type { MovieDetail, MovieSummary } from "../types/movie";
import CommentsSection from "../components/CommentsSection";
import { MovieCardPortrait } from "../components/MovieCards";
import { DetailPageSkeleton } from "../components/Skeletons";
import { ErrorState } from "../components/StateViews";
import { detectAudioBadge, extractYoutubeId } from "../utils/format";

type DetailTab = "episodes" | "comments" | "cast" | "recommendations" | "trailer";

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
  const [epQuery, setEpQuery] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setTab("episodes");
    setServerIdx(0);
    setEpQuery("");
    try {
      const detail = await getMovieDetail(slug);
      setMovie(detail);
      void recordMovieView(detail.slug).catch(() => undefined);

      // Load recommendations independently so a secondary API hiccup never breaks the detail page.
      const firstGenre = detail.category?.[0];
      if (firstGenre?.slug) {
        void getMoviesByFilter("genre", firstGenre.slug, { page: 1, limit: 12 })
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
  const favorited = isFavorite(movie.slug);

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
      {/* Full-bleed cinema backdrop under floating Liquid Glass header */}
      <div className="relative h-[440px] w-full overflow-hidden lg:h-[520px]">
        <img
          src={backdropSrc}
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full scale-105 object-cover object-[center_20%] opacity-65"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(11,12,16,0.7) 0%, rgba(11,12,16,0.28) 38%, rgba(11,12,16,0.85) 82%, #0b0c10 100%)",
          }}
        />
      </div>

      {/* Main Apple Liquid Glass content container */}
      <div className="relative z-10 mx-auto -mt-44 max-w-[1440px] space-y-6 px-4 sm:-mt-56 sm:px-6 lg:px-10">
        {/* Hero Glass Card */}
        <section className="liquid-glass rounded-3xl p-5 sm:p-6 lg:p-8">
          <div className="flex flex-col gap-5 sm:gap-7 md:flex-row">
            {/* Poster */}
            <div className="mx-auto shrink-0 md:mx-0">
              <img
                src={movie.posterUrl}
                alt={movie.name}
                className="aspect-[2/3] w-36 rounded-2xl border border-white/15 object-cover shadow-2xl sm:w-44 md:w-52"
              />
            </div>

            {/* Metadata + synopsis + primary CTAs */}
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-white lg:text-4xl">
                {movie.name}
              </h1>
              {movie.originName && (
                <p className="mt-1.5 text-sm font-medium text-white/65">
                  {movie.originName}
                </p>
              )}

              {/* Metadata glass pills */}
              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-white/85">
                {typeof movie.tmdbRating === "number" && movie.tmdbRating > 0 && (
                  <span className="liquid-glass-pill inline-flex items-center gap-1 rounded-full px-3 py-1">
                    <Star className="h-3.5 w-3.5 text-amber-400" />
                    <span className="tabular-nums font-medium">
                      {movie.tmdbRating.toFixed(1)}
                    </span>
                  </span>
                )}
                {movie.year != null && (
                  <span className="liquid-glass-pill inline-flex items-center gap-1 rounded-full px-3 py-1 tabular-nums">
                    <Calendar className="h-3.5 w-3.5 text-white/60" /> {movie.year}
                  </span>
                )}
                {movie.quality && (
                  <span className="liquid-glass-pill inline-flex items-center gap-1 rounded-full px-3 py-1 uppercase">
                    <MonitorPlay className="h-3.5 w-3.5 text-white/60" /> {movie.quality}
                  </span>
                )}
                {movie.episodeCurrent && (
                  <span className="liquid-glass-pill inline-flex items-center gap-1 rounded-full px-3 py-1 tabular-nums">
                    {movie.episodeCurrent}
                    {movie.episodeTotal ? ` / ${movie.episodeTotal}` : ""}
                  </span>
                )}
                {movie.time && (
                  <span className="liquid-glass-pill inline-flex items-center gap-1 rounded-full px-3 py-1">
                    <Clock className="h-3.5 w-3.5 text-white/60" /> {movie.time}
                  </span>
                )}
              </div>

              {/* Genres & Countries */}
              {(movie.category.length > 0 || movie.country.length > 0) && (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {movie.category.map((g) => (
                    <Link
                      key={g.slug || g.name}
                      to={`/kham-pha/genre/${g.slug}`}
                      className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)]/15 px-3 py-1 text-xs font-medium text-[var(--accent-bright)] transition hover:bg-[var(--accent)]/25"
                    >
                      <Tag className="h-3 w-3" /> {g.name}
                    </Link>
                  ))}
                  {movie.country.map((c) => (
                    <Link
                      key={c.slug || c.name}
                      to={`/kham-pha/country/${c.slug}`}
                      className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.06] px-3 py-1 text-xs text-white/80 transition hover:bg-white/[0.12] hover:text-white"
                    >
                      <Globe className="h-3 w-3" /> {c.name}
                    </Link>
                  ))}
                </div>
              )}

              {movie.content && (
                <p
                  data-selectable="true"
                  className="mt-4 max-w-3xl text-sm leading-relaxed text-[var(--text-secondary)]"
                >
                  {movie.content}
                </p>
              )}

              {/* Primary action row */}
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate(`/xem-phim/${movie.slug}`)}
                  className="cta-copper inline-flex h-11 items-center gap-2 rounded-full px-7 text-sm font-semibold transition-transform hover:scale-[1.02] active:scale-[0.98]"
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
                  className={`liquid-glass-pill inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-medium transition ${
                    favorited
                      ? "border-[var(--accent)]/50 bg-[var(--accent)]/20 text-[var(--accent-bright)]"
                      : "text-white/85 hover:bg-white/[0.14]"
                  }`}
                >
                  <Heart className={`h-4 w-4 ${favorited ? "fill-current" : ""}`} />
                  {favorited ? "Đã thích" : "Yêu thích"}
                </button>

                {ytId && (
                  <button
                    type="button"
                    onClick={() => setTab("trailer")}
                    className="liquid-glass-pill inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-medium text-white/85 transition hover:bg-white/[0.14]"
                  >
                    <Play className="h-3.5 w-3.5" /> Trailer
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleShare()}
                  aria-label="Chia sẻ"
                  className="liquid-glass-pill inline-flex h-11 w-11 items-center justify-center rounded-full text-white/80 transition hover:bg-white/[0.14] hover:text-white"
                >
                  <Share2 className="h-4 w-4" />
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
                  className="liquid-glass-pill inline-flex h-11 items-center gap-2 rounded-full px-4 text-xs font-medium text-white/75 transition hover:bg-white/[0.14] hover:text-white"
                >
                  <Flag className="h-3.5 w-3.5" /> Báo lỗi
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Segmented Liquid Glass Panel */}
        <section className="liquid-glass-card rounded-3xl p-6 lg:p-8">
          {/* Segmented tabs */}
          <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.08] pb-4">
            {tabs.map((tb) => {
              const active = tab === tb.id;
              return (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => setTab(tb.id)}
                  className={`relative rounded-full px-4 py-2 text-sm font-medium transition ${
                    active
                      ? "text-white"
                      : "text-[var(--text-muted)] hover:bg-white/[0.06] hover:text-white"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="detail-tab-pill"
                      className="liquid-glass-pill absolute inset-0 rounded-full"
                      transition={{ type: "spring", stiffness: 460, damping: 34 }}
                    />
                  )}
                  <span className="relative z-10">{tb.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-6">
            {tab === "episodes" && (
              <div className="space-y-6">
                {servers.length > 0 && (
                  <div className="flex flex-wrap gap-2.5">
                    {servers.map((s, i) => {
                      const badge = detectAudioBadge(movie.lang, s.serverName);
                      const active = i === serverIdx;
                      return (
                        <button
                          key={s.serverName + i}
                          type="button"
                          onClick={() => setServerIdx(i)}
                          className={`rounded-2xl border px-4 py-2.5 text-left text-sm transition ${
                            active
                              ? "border-[var(--accent)]/60 bg-[var(--accent)]/15 text-white"
                              : "border-white/10 bg-white/[0.04] text-[var(--text-secondary)] hover:bg-white/[0.09] hover:text-white"
                          }`}
                        >
                          <span className="block font-semibold">{s.serverName}</span>
                          {badge && (
                            <span className="mt-0.5 block text-xs text-white/60">
                              {badge.label}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {episodes.length > 24 && (
                  <div className="flex justify-end">
                    <input
                      type="search"
                      value={epQuery}
                      onChange={(e) => setEpQuery(e.target.value)}
                      placeholder="Lọc tập..."
                      className="w-48 rounded-full border border-white/12 bg-white/[0.05] px-4 py-1.5 text-xs text-white outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                )}

                {filteredEpisodes.length === 0 ? (
                  <p className="text-sm text-[var(--text-muted)]">
                    Không có tập nào khả dụng.
                  </p>
                ) : (
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10">
                    {filteredEpisodes.map((ep, i) => (
                      <button
                        key={ep.name + i}
                        type="button"
                        onClick={() =>
                          navigate(`/xem-phim/${movie.slug}?server=${serverIdx}&ep=${i}`)
                        }
                        className="rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-2 text-xs font-medium text-white/85 transition hover:border-[var(--accent)]/60 hover:bg-[var(--accent)]/15 hover:text-white"
                      >
                        {ep.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === "comments" && <CommentsSection movieSlug={movie.slug} />}

            {tab === "cast" && (
              <div className="space-y-4">
                {movie.director.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Đạo diễn
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {movie.director.map((d) => (
                        <span
                          key={d}
                          className="liquid-glass-pill rounded-full px-4 py-2 text-sm text-[var(--accent-bright)]"
                        >
                          {d}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {movie.actor.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Diễn viên
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {movie.actor.map((actor) => (
                        <span
                          key={actor}
                          className="liquid-glass-pill rounded-full px-4 py-2 text-sm text-white/85"
                        >
                          {actor}
                        </span>
                      ))}
                    </div>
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
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
                  {related.map((m) => (
                    <MovieCardPortrait key={m.slug} movie={m} />
                  ))}
                </div>
              )
            )}

            {tab === "trailer" && ytId && (
              <div className="aspect-video overflow-hidden rounded-2xl border border-white/10 bg-[#07080b]">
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
