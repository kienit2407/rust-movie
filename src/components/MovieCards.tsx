import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { MovieSummary, LocalWatchHistory } from '../types/movie';
import { useApp } from '../context/AppContext';
import { AudioBadge } from './StateViews';
import { computeProgressPercent, formatDurationMs } from '../utils/format';
import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import { Play, ChevronLeft, ChevronRight, X, Heart } from 'lucide-react';

/* ------------------------------------------------------------------ */
/* HorizontalRail                                                       */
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
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);
  const [scrollable, setScrollable] = useState(false);

  const syncScrollState = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setScrollable(maxScroll > 8);
    setAtStart(el.scrollLeft <= 4);
    setAtEnd(el.scrollLeft >= maxScroll - 4);
  }, []);

  useEffect(() => {
    syncScrollState();
    const el = scrollerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(syncScrollState);
    observer.observe(el);
    return () => observer.disconnect();
  }, [syncScrollState]);

  const scrollBy = (dir: 1 | -1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(el.clientWidth * 0.8, 320), behavior: 'smooth' });
  };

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
              className="shrink-0 whitespace-nowrap text-xs font-medium text-[var(--accent-bright)] transition-colors hover:text-[var(--accent-hover)] sm:text-sm"
            >
              Xem tất cả ›
            </Link>
          )}
        </div>
      )}

      <div className="relative">
        <div
          ref={scrollerRef}
          onScroll={syncScrollState}
          className="hide-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-4 pt-2 [scrollbar-width:none] sm:-mx-6 sm:gap-4 sm:px-6 lg:-mx-10 lg:px-10 [&::-webkit-scrollbar]:hidden"
        >
          {children}
        </div>

        {scrollable && (
          <>
            <button
              type="button"
              aria-label="Scroll left"
              onClick={() => scrollBy(-1)}
              className={`absolute left-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)]/70 text-[var(--text-primary)] backdrop-blur-md transition-opacity lg:left-4 ${
                atStart ? 'pointer-events-none opacity-0' : 'opacity-0 group-hover/rail:opacity-100'
              }`}
            >
              <ChevronLeft className="h-5 w-5" aria-hidden />
            </button>
            <button
              type="button"
              aria-label="Scroll right"
              onClick={() => scrollBy(1)}
              className={`absolute right-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)]/70 text-[var(--text-primary)] backdrop-blur-md transition-opacity lg:right-4 ${
                atEnd ? 'pointer-events-none opacity-0' : 'opacity-0 group-hover/rail:opacity-100'
              }`}
            >
              <ChevronRight className="h-5 w-5" aria-hidden />
            </button>
          </>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* MovieCardPortrait                                                    */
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
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      className={
        fluid
          ? 'group/card w-full min-w-0'
          : 'group/card w-[124px] shrink-0 pt-1 sm:w-[164px] lg:w-[190px]'
      }
    >
      <Link to={`/phim/${movie.slug}`} className="block">
        <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] transition-shadow duration-200 group-hover/card:shadow-[0_0_0_1px_var(--accent-hover),0_8px_24px_-8px_rgba(200,110,50,0.45)]">
          <img
            src={movie.posterUrl}
            alt={movie.name}
            loading="lazy"
            className="h-full w-full object-cover"
          />
          {/* Play overlay */}
          <span className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all duration-200 group-hover/card:bg-black/35 group-hover/card:opacity-100">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-hover)]/90 text-[var(--accent-cta-text)]">
              <Play className="ml-0.5 h-5 w-5" fill="currentColor" aria-hidden />
            </span>
          </span>
          {/* Bottom-docked audio badge (z-10: stays above the hover overlay) */}
          <span className="absolute bottom-2 left-2 z-10">
            <AudioBadge lang={movie.lang} />
          </span>
        </div>
      </Link>

      <div className="mt-1.5 flex items-start justify-between gap-1.5 sm:mt-2 sm:gap-2">
        <div className="min-w-0">
          <p
            className="truncate text-xs font-medium text-[var(--text-primary)] sm:text-sm"
            title={movie.name}
          >
            {movie.name}
          </p>
          <p className="truncate text-[11px] text-[var(--text-muted)] sm:text-xs">{movie.originName}</p>
        </div>
        <button
          type="button"
          aria-label="Favorite"
          aria-pressed={favorited}
          onClick={() => toggleFavorite(movie)}
          className={`shrink-0 transition-colors ${
            favorited ? 'text-[var(--accent-bright)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Heart className="h-4 w-4" fill={favorited ? 'currentColor' : 'none'} aria-hidden />
        </button>
      </div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* MovieCardLandscape                                                   */
/* ------------------------------------------------------------------ */

interface MovieCardLandscapeProps {
  movie: MovieSummary;
}

export function MovieCardLandscape({ movie }: MovieCardLandscapeProps) {
  return (
    <div className="group/card w-[215px] shrink-0 sm:w-[290px] lg:w-[340px]">
      <Link to={`/phim/${movie.slug}`} className="block">
        <div className="relative aspect-video overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)]">
          <img
            src={movie.thumbUrl}
            alt={movie.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover/card:scale-[1.03]"
          />
          <span className="absolute bottom-2 left-2 z-10">
            <AudioBadge lang={movie.lang} />
          </span>
        </div>
      </Link>
      <div className="mt-2">
        <p className="truncate text-sm font-medium text-[var(--text-primary)]" title={movie.name}>
          {movie.name}
        </p>
        <p className="truncate text-xs text-[var(--text-muted)]">{movie.originName}</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* MovieCardTop10                                                       */
/* ------------------------------------------------------------------ */

interface MovieCardTop10Props {
  movie: MovieSummary;
  rank: number;
}

export function MovieCardTop10({ movie, rank }: MovieCardTop10Props) {
  const slant = rank % 2 === 1 ? 'top10-slant-odd' : 'top10-slant-even';

  return (
    <Link
      to={`/phim/${movie.slug}`}
      className="group/card flex w-[144px] shrink-0 flex-col sm:w-[196px] lg:w-[222px]"
    >
      <div
        className={`${slant} relative aspect-[2/3] overflow-hidden rounded-xl bg-[var(--bg-elevated)] transition-shadow duration-200 group-hover/card:shadow-[inset_0_0_0_2px_var(--accent-hover)]`}
      >
        <img
          src={movie.posterUrl}
          alt={movie.name}
          loading="lazy"
          className="h-full w-full object-cover"
        />
      </div>

      <div className="mt-2 flex items-start gap-2 sm:mt-3 sm:gap-3">
        <span
          aria-hidden
          className="w-10 shrink-0 text-center font-display text-3xl font-black italic leading-none tabular-nums text-[var(--accent-hover)] sm:w-14 sm:text-5xl"
        >
          {rank}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-[var(--text-primary)] sm:text-sm" title={movie.name}>
            {movie.name}
          </p>
          <p className="truncate text-[11px] text-[var(--text-muted)] sm:text-xs">{movie.originName}</p>
          <p className="mt-0.5 truncate text-[11px] tabular-nums text-[var(--text-muted)] sm:text-xs">
            {[movie.year, movie.quality, movie.episodeCurrent].filter(Boolean).join(' · ')}
          </p>
        </div>
      </div>
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* ContinueWatchingCardPortrait                                        */
/* ------------------------------------------------------------------ */

interface ContinueWatchingCardPortraitProps {
  item: LocalWatchHistory;
  onRemove?: () => void;
}

/** Portrait (poster) variant of ContinueWatchingCard for the library grid. */
export function ContinueWatchingCardPortrait({ item, onRemove }: ContinueWatchingCardPortraitProps) {
  const percent = computeProgressPercent(item.positionMs, item.durationMs);
  const remainingMs = Math.max(item.durationMs - item.positionMs, 0);

  return (
    <div className="group/card relative">
      <Link to={`/xem-phim/${item.slug}`} className="block">
        <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)]">
          <img
            src={item.posterUrl || item.thumbUrl}
            alt={item.name}
            loading="lazy"
            className="h-full w-full object-cover"
          />

          {/* Episode badge */}
          <span className="absolute left-2 top-2 rounded-md bg-black/60 px-2 py-0.5 text-xs font-medium tabular-nums text-[var(--text-primary)] backdrop-blur-sm">
            {/^(Tập|Full)\b/i.test(item.lastEpisodeName)
              ? item.lastEpisodeName
              : `Tập ${item.lastEpisodeName}`}
          </span>

          {/* Hover play icon */}
          <span className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all duration-200 group-hover/card:bg-black/35 group-hover/card:opacity-100">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-hover)]/90 text-[var(--accent-cta-text)]">
              <Play className="ml-0.5 h-5 w-5" fill="currentColor" aria-hidden />
            </span>
          </span>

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
        <p className="text-xs tabular-nums text-[var(--text-muted)]">
          {formatDurationMs(item.positionMs)} / {formatDurationMs(item.durationMs)} · còn{' '}
          {formatDurationMs(remainingMs)}
        </p>
      </div>
    </div>
  );
}

/* ContinueWatchingCard                                                 */
/* ------------------------------------------------------------------ */

interface ContinueWatchingCardProps {
  item: LocalWatchHistory;
  onRemove?: () => void;
}

export function ContinueWatchingCard({ item, onRemove }: ContinueWatchingCardProps) {
  const percent = computeProgressPercent(item.positionMs, item.durationMs);
  const remainingMs = Math.max(item.durationMs - item.positionMs, 0);

  return (
    <div className="group/card relative w-[215px] shrink-0 sm:w-[280px]">
      <Link to={`/xem-phim/${item.slug}`} className="block">
        <div className="relative aspect-video overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)]">
          <img
            src={item.thumbUrl}
            alt={item.name}
            loading="lazy"
            className="h-full w-full object-cover"
          />

          {/* Episode badge */}
          <span className="absolute left-2 top-2 rounded-md bg-black/60 px-2 py-0.5 text-xs font-medium tabular-nums text-[var(--text-primary)] backdrop-blur-sm">
            {/^(Tập|Full)\b/i.test(item.lastEpisodeName)
              ? item.lastEpisodeName
              : `Tập ${item.lastEpisodeName}`}
          </span>

          {/* Hover play icon */}
          <span className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all duration-200 group-hover/card:bg-black/35 group-hover/card:opacity-100">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-hover)]/90 text-[var(--accent-cta-text)]">
              <Play className="ml-0.5 h-5 w-5" fill="currentColor" aria-hidden />
            </span>
          </span>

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
        <p className="text-xs tabular-nums text-[var(--text-muted)]">
          {formatDurationMs(item.positionMs)} / {formatDurationMs(item.durationMs)} · còn{' '}
          {formatDurationMs(remainingMs)}
        </p>
      </div>
    </div>
  );
}