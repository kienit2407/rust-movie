import { getBrowseScroller } from "../utils/browseScroll";
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { MovieSummary, LocalWatchHistory } from '../types/movie';
import { useApp } from '../context/AppContext';
import { CatalogBadges } from './CatalogBadges';
import { computeProgressPercent } from '../utils/format';
import { WatchTimeChips } from './FilmMetaChips';
import { Link, useNavigate } from 'react-router-dom';
import { Play, X, Plus, Check, Info, Film, CaretRightIcon } from './Icon';
import { top10Layout } from './top10Layout';

/* ------------------------------------------------------------------ */
/* HorizontalRail — borderless swipeable rail (no arrow buttons)       */
/* ------------------------------------------------------------------ */

interface HorizontalRailProps {
  title?: string;
  subtitle?: string;
  viewAllTo?: string;
  accentLabel?: string;
  children: ReactNode;
}

export function HorizontalRail({
  title,
  subtitle,
  viewAllTo,
  accentLabel,
  children,
}: HorizontalRailProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const rail = scrollerRef.current;
    const page = rail?.closest<HTMLElement>("#app-scroll-container");
    if (!rail || !page) return;
    const forwardVertical = (event: WheelEvent) => {
      // Trackpads send tiny horizontal deltas even during a vertical gesture.
      // Pure vertical wheels and deliberate horizontal pans remain native.
      const { deltaX, deltaY, deltaMode } = event;
      if (!deltaX || Math.abs(deltaY) <= Math.abs(deltaX) || !event.cancelable ||
        event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      const unit = deltaMode === 1 ? (parseFloat(getComputedStyle(page).lineHeight) || 16)
        : deltaMode === 2 ? page.clientHeight : 1;
      (getBrowseScroller() ?? page).scrollBy({ top: deltaY * unit, behavior: "instant" });
    };
    rail.addEventListener("wheel", forwardVertical, { passive: false });
    return () => rail.removeEventListener("wheel", forwardVertical);
  }, []);

  return (
    <section className="group/rail relative">
      {(title || viewAllTo) && (
        <div className="mb-3 flex items-baseline justify-between gap-3 sm:mb-4">
          <div className="min-w-0">
            {title && (
              <h2 className="truncate font-display text-base font-bold text-[var(--text-primary)] sm:text-xl lg:text-2xl">
                {accentLabel && (
                  <span className="mr-2 text-[var(--accent-bright)]">{accentLabel}</span>
                )}
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="mt-1 text-xs text-[var(--text-muted)] sm:text-sm">{subtitle}</p>
            )}
          </div>
          {viewAllTo && (
            <Link
              to={viewAllTo}
              className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-white sm:text-sm"
            >
              Xem tất cả <CaretRightIcon size={12} aria-hidden />
            </Link>
          )}
        </div>
      )}

      <div className="relative">
        {/* Vertical padding gives hover-scaled cards room so nothing clips. */}
        <div
          ref={scrollerRef}
          data-motion-group="rail"
          className="rail-scroll hide-scrollbar flex gap-3 overflow-x-auto pb-6 pt-3 sm:gap-4"
        >
          {children}
        </div>

      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Quick-action overlay shared by hover cards (pointer devices only)   */
/* ------------------------------------------------------------------ */

function CardQuickActions({
  movie,
  inList,
  onToggleList,
}: {
  movie: MovieSummary;
  inList: boolean;
  onToggleList: () => void;
}) {
  const navigate = useNavigate();
  return (
    <span data-motion-quick-actions className="hover-card-actions absolute left-2 top-2 z-10 flex items-center gap-1.5">
      <button
        type="button"
        data-route-preload="xem-phim"
        aria-label={`Phát ${movie.name}`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          navigate(`/xem-phim/${movie.slug}`);
        }}
        className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-black shadow-lg transition-transform duration-150 hover:scale-110"
      >
        <Play className="ml-0.5 h-4 w-4 fill-black" aria-hidden />
      </button>
      <button
        type="button"
        aria-label={inList ? 'Bỏ khỏi danh sách' : 'Thêm vào danh sách'}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onToggleList();
        }}
        className="flex h-8 w-8 items-center justify-center rounded-full border border-white/40 bg-black/50 text-white shadow-lg backdrop-blur-sm transition-transform duration-150 hover:scale-110 hover:border-white"
      >
        {inList ? <Check className="h-4 w-4" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
      </button>
      <Link
        to={`/phim/${movie.slug}`}
        onClick={(e) => e.stopPropagation()}
        aria-label="Thông tin"
        className="flex h-8 w-8 items-center justify-center rounded-full border border-white/40 bg-black/50 text-white shadow-lg backdrop-blur-sm transition-transform duration-150 hover:scale-110 hover:border-white"
      >
        <Info className="h-4 w-4" aria-hidden />
      </Link>
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* MovieCardPortrait — borderless, hover-lift on pointer devices       */
/* ------------------------------------------------------------------ */

interface MovieCardPortraitProps {
  movie: MovieSummary;
  index?: number;
  fluid?: boolean;
}

export function MovieCardPortrait({ movie, fluid = false }: MovieCardPortraitProps) {
  const { isFavorite, toggleFavorite } = useApp();
  const favorited = isFavorite(movie.slug);

  return (
    <div
      className={
        fluid
          ? 'group/card relative w-full min-w-0'
          : 'group/card relative w-[124px] shrink-0 pt-1 sm:w-[164px] lg:w-[186px]'
      }
    >
      <div className="relative">
        <Link to={`/phim/${movie.slug}`} className="hover-card block overflow-hidden rounded-lg bg-[var(--bg-elevated)]">
          <div data-christmas-card="poster" className="relative aspect-[2/3] overflow-hidden">
            <img
              src={movie.posterUrl || movie.thumbUrl}
              alt={movie.name}
              loading="lazy"
              className="h-full w-full object-cover"
            />
            {/* Soft bottom scrim keeps the title legible over busy posters */}
            <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-black/60 to-transparent opacity-0 transition-opacity duration-200 group-hover/card:opacity-100" />
            <CatalogBadges lang={movie.lang} episodeCurrent={movie.episodeCurrent} movieType={movie.movieType} />
          </div>
        </Link>
        <CardQuickActions
          movie={movie}
          inList={favorited}
          onToggleList={() => void toggleFavorite(movie)}
        />
      </div>

      <div className="mt-2 min-w-0">
        <p
          className="truncate text-xs font-medium text-[var(--text-primary)] sm:text-sm"
          title={movie.name}
        >
          {movie.name}
        </p>
        <p className="mt-0.5 truncate text-[11px] tabular-nums text-[var(--text-muted)] sm:text-xs">
          {[movie.year, movie.quality].filter(Boolean).join(' · ') || movie.originName}
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* MovieCardLandscape                                                   */
/* ------------------------------------------------------------------ */

interface MovieCardLandscapeProps {
  movie: MovieSummary;
}

export function MovieCardLandscape({ movie }: MovieCardLandscapeProps) {
  const { isFavorite, toggleFavorite } = useApp();
  const favorited = isFavorite(movie.slug);

  return (
    <div className="group/card relative w-[215px] shrink-0 sm:w-[290px] lg:w-[330px]">
      <div className="relative">
        <Link to={`/phim/${movie.slug}`} className="hover-card block overflow-hidden rounded-lg bg-[var(--bg-elevated)]">
          <div data-christmas-card="poster" className="relative aspect-video overflow-hidden">
            <img
              src={movie.thumbUrl || movie.posterUrl}
              alt={movie.name}
              loading="lazy"
              className="h-full w-full object-cover"
            />
            <CatalogBadges lang={movie.lang} episodeCurrent={movie.episodeCurrent} movieType={movie.movieType} />
          </div>
        </Link>
        <CardQuickActions
          movie={movie}
          inList={favorited}
          onToggleList={() => void toggleFavorite(movie)}
        />
      </div>
      <div className="mt-2 min-w-0">
        <p className="truncate text-sm font-medium text-[var(--text-primary)]" title={movie.name}>
          {movie.name}
        </p>
        <p className="mt-0.5 truncate text-xs tabular-nums text-[var(--text-muted)]">
          {[movie.year, movie.quality].filter(Boolean).join(' · ') || movie.originName}
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* MovieCardTop10 — giant outline rank numeral beside a straight 2:3    */
/* poster (no slant, no clipped artwork).                               */
/* ------------------------------------------------------------------ */

interface MovieCardTop10Props {
  movie: MovieSummary;
  rank: number;
}

export function MovieCardTop10({ movie, rank }: MovieCardTop10Props) {
  const [failedPoster, setFailedPoster] = useState<string | null>(null);
  const hasPoster = Boolean(movie.posterUrl) && failedPoster !== movie.posterUrl;

  return (
    <Link
      to={`/phim/${movie.slug}`}
      className={`group/card ${top10Layout.card} rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-bright)]`}
      aria-label={`${rank}. ${movie.name}`}
    >
      <span aria-hidden className={top10Layout.rank}>
        <span className={`top10-num ${rank === 10 ? "text-[64px] sm:text-[84px] lg:text-[94px]" : "text-[92px] sm:text-[120px] lg:text-[138px]"}`}>
          {rank}
        </span>
      </span>
      <div data-top10-poster data-christmas-card="poster" className={`${top10Layout.poster} ring-inset transition-shadow group-hover/card:ring-1 group-hover/card:ring-white/35`}>
        <span aria-hidden className="absolute inset-0 grid place-items-center bg-white/[0.035] text-white/30">
          <Film className="size-8" aria-hidden />
        </span>
        {hasPoster && (
          <img
            src={movie.posterUrl}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setFailedPoster(movie.posterUrl)}
            className="absolute inset-0 size-full object-cover"
          />
        )}
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/85 to-transparent" />
        <div className="absolute inset-x-[5px] bottom-[5px] flex min-w-0 flex-col gap-1">
          <span className="truncate text-xs font-semibold text-white sm:text-sm" title={movie.name}>{movie.name}</span>
          <CatalogBadges lang={movie.lang} episodeCurrent={movie.episodeCurrent} movieType={movie.movieType} layout="stack" />
        </div>
      </div>
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* ContinueWatchingCard (landscape + portrait variants)                 */
/* ------------------------------------------------------------------ */

interface ContinueWatchingCardProps {
  item: LocalWatchHistory;
  onRemove?: () => void;
}

/** Portrait (poster) variant of ContinueWatchingCard for the library grid. */
export function ContinueWatchingCardPortrait({ item, onRemove }: ContinueWatchingCardProps) {
  const percent = computeProgressPercent(item.positionMs, item.durationMs);

  return (
    <div className="group/card relative w-[124px] shrink-0 pt-1 sm:w-[164px] lg:w-[186px]">
      <Link to={`/xem-phim/${encodeURIComponent(item.slug)}?resume=1`} className="hover-card block overflow-hidden rounded-lg bg-[var(--bg-elevated)]">
        <div data-christmas-card="poster" className="relative aspect-[2/3] overflow-hidden">
          <img
            src={item.posterUrl || item.thumbUrl}
            alt={item.name}
            loading="lazy"
            className="h-full w-full object-cover"
          />

          <CatalogBadges lang={item.lang} episodeCurrent={item.episodeCurrent}
            movieType={item.movieType} savedEpisode={item.lastEpisodeName} />

          {/* Copper progress bar */}
          <span className="absolute bottom-0 left-0 right-0 h-1 bg-black/50">
            <span
              className="block h-full bg-[var(--accent-hover)]"
              style={{ width: `${percent}%` }}
            />
          </span>
        </div>
      </Link>

      {onRemove && (
        <button
          type="button"
          aria-label="Xóa khỏi lịch sử"
          onClick={onRemove}
          className="absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-[var(--text-secondary)] backdrop-blur-sm transition-opacity hover:text-[var(--text-primary)] lg:opacity-0 lg:group-hover/card:opacity-100"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      )}

      <div className="mt-2">
        <p className="truncate text-sm font-medium text-[var(--text-primary)]" title={item.name}>
          {item.name}
        </p>
        <WatchTimeChips positionMs={item.positionMs} durationMs={item.durationMs} />
      </div>
    </div>
  );
}

export function ContinueWatchingCard({ item, onRemove }: ContinueWatchingCardProps) {
  const percent = computeProgressPercent(item.positionMs, item.durationMs);

  return (
    <div className="group/card relative w-[215px] shrink-0 sm:w-[280px]">
      <Link to={`/xem-phim/${encodeURIComponent(item.slug)}?resume=1`} className="hover-card block overflow-hidden rounded-lg bg-[var(--bg-elevated)]">
        <div data-christmas-card="poster" className="relative aspect-video overflow-hidden">
          <img
            src={item.thumbUrl || item.posterUrl}
            alt={item.name}
            loading="lazy"
            className="h-full w-full object-cover"
          />

          <CatalogBadges lang={item.lang} episodeCurrent={item.episodeCurrent}
            movieType={item.movieType} savedEpisode={item.lastEpisodeName} />

          {/* Copper progress bar */}
          <span className="absolute bottom-0 left-0 right-0 h-1 bg-black/50">
            <span
              className="block h-full bg-[var(--accent-hover)]"
              style={{ width: `${percent}%` }}
            />
          </span>
        </div>
      </Link>

      {onRemove && (
        <button
          type="button"
          aria-label="Remove from continue watching"
          onClick={onRemove}
          className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-[var(--text-secondary)] opacity-0 backdrop-blur-sm transition-opacity hover:text-[var(--text-primary)] group-hover/card:opacity-100"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      )}

      <div className="mt-2">
        <p className="truncate text-sm font-medium text-[var(--text-primary)]" title={item.name}>
          {item.name}
        </p>
        <WatchTimeChips positionMs={item.positionMs} durationMs={item.durationMs} />
      </div>
    </div>
  );
}