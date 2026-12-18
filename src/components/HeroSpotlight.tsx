import { useCallback, useEffect, useRef, useState } from 'react';
import type { MovieSummary } from '../types/movie';
import { useApp } from '../context/AppContext';
import { useI18n } from '../i18n';
import { AudioBadge } from './StateViews';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { Play, Heart, Info } from 'lucide-react';
import Icon from './Icon';

interface HeroSpotlightProps {
  movies: MovieSummary[];
  loading?: boolean;
}

const HERO_HEIGHT = 'h-[540px] lg:h-[620px]';
const AUTO_ADVANCE_MS = 8000;

const contentContainer = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.08, delayChildren: 0.15 },
  },
};

const contentItem = {
  hidden: { y: 16, opacity: 0 },
  show: {
    y: 0,
    opacity: 1,
    transition: { type: 'spring' as const, stiffness: 260, damping: 24 },
  },
};

function HeroSkeleton() {
  return (
    <div
      className={`${HERO_HEIGHT} skeleton-shimmer w-full`}
      aria-hidden
    />
  );
}

export function HeroSpotlight({ movies, loading = false }: HeroSpotlightProps) {
  const navigate = useNavigate();
  const { isFavorite, toggleFavorite } = useApp();
  const { t } = useI18n();

  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);

  const total = movies.length;
  const activeIndex = total > 0 ? index % total : 0;
  const movie = total > 0 ? movies[activeIndex] : null;

  const queue = movies.slice(0, 10);

  useEffect(() => {
    const onVisibility = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (loading || total <= 1 || hovered || tabHidden) return;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % total);
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(id);
  }, [loading, total, hovered, tabHidden]);

  const goTo = useCallback((i: number) => setIndex(i), []);

  // Drag with mouse / swipe with touch to move between hero movies.
  const dragRef = useRef<{ x: number; y: number; active: boolean } | null>(null);
  const SWIPE_MIN = 60;
  const onPointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragRef.current = { x: e.clientX, y: e.clientY, active: true };
  }, []);
  const onPointerUp = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const d = dragRef.current;
      dragRef.current = null;
      if (!d || !d.active || total <= 1) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy)) return;
      setIndex((i) => (i + (dx < 0 ? 1 : -1) + total) % total);
    },
    [total],
  );
  const onPointerCancel = useCallback(() => {
    dragRef.current = null;
  }, []);

  if (loading || !movie) {
    return <HeroSkeleton />;
  }

  const favorited = isFavorite(movie.slug);
  const backdropSrc = movie.thumbUrl || movie.posterUrl;

  return (
    <section
      className={`relative w-full overflow-hidden bg-[#0b0c10] ${HERO_HEIGHT}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      aria-roledescription="carousel"
    >
      {/* Backdrop with crossfade + gentle Ken Burns zoom */}
      <AnimatePresence mode="wait">
        <motion.img
          key={movie.slug}
          src={backdropSrc}
          alt=""
          className="absolute inset-0 h-full w-full object-cover object-[center_20%]"
          initial={{ opacity: 0, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.75, ease: 'easeOut' }}
        />
      </AnimatePresence>

      {/* Clean full-bleed cinema gradient overlay blending into top header & bottom canvas */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(11,12,16,0.68) 0%, transparent 26%, rgba(11,12,16,0.45) 72%, #0b0c10 100%), linear-gradient(90deg, rgba(11,12,16,0.92) 0%, rgba(11,12,16,0.55) 48%, rgba(11,12,16,0.18) 100%)',
        }}
      />

      {/* Inner aligned container */}
      <div className="relative z-10 mx-auto flex h-full max-w-[1680px] items-end justify-between px-6 pb-36 pt-20 lg:items-center lg:px-10 lg:pb-10">
        <motion.div
          key={movie.slug}
          className="w-full max-w-[580px]"
          variants={contentContainer}
          initial="hidden"
          animate="show"
        >
          <motion.p
            variants={contentItem}
            className="font-display text-sm text-white/65"
          >
            {movie.originName}
          </motion.p>

          <motion.h1
            variants={contentItem}
            className="mt-2 font-display text-3xl font-bold leading-[1.12] tracking-tight text-white line-clamp-2 lg:text-[42px]"
          >
            {movie.name}
          </motion.h1>

          <motion.div
            variants={contentItem}
            className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-white/70"
          >
            {typeof movie.tmdbRating === 'number' && movie.tmdbRating > 0 && (
              <span className="tabular-nums">IMDb {movie.tmdbRating.toFixed(1)}</span>
            )}
            {movie.year != null && (
              <span className="tabular-nums">{movie.year}</span>
            )}
            {movie.quality && <span className="uppercase">{movie.quality}</span>}
            <AudioBadge lang={movie.lang} episodeCurrent={movie.episodeCurrent} />
          </motion.div>

          <motion.div
            variants={contentItem}
            className="mt-6 flex flex-wrap items-center gap-2.5 sm:gap-3"
          >
            <button
              type="button"
              onClick={() => navigate(`/xem-phim/${movie.slug}`)}
              className="cta-copper inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full px-5 text-sm font-semibold text-[#0b0c10] transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98] sm:px-6"
            >
              <Play className="h-4 w-4 shrink-0" fill="currentColor" aria-hidden />
              {t('desktopWatchNow')}
            </button>

            <button
              type="button"
              onClick={() => navigate(`/phim/${movie.slug}`)}
              className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full border border-white/15 bg-white/10 px-4 text-sm font-medium text-white backdrop-blur-md transition-colors hover:bg-white/18 sm:px-5"
            >
              <Info className="h-4 w-4 shrink-0" aria-hidden />
              {t('desktopMoreInfo')}
            </button>

            <motion.button
              type="button"
              aria-label="Yêu thích"
              aria-pressed={favorited}
              whileTap={{ scale: 0.88 }}
              onClick={() => toggleFavorite(movie)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white/80 backdrop-blur-md transition-colors hover:bg-white/18 hover:text-white"
            >
              <motion.span
                key={favorited ? 'on' : 'off'}
                initial={{ scale: 0.5 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 520, damping: 14 }}
                className="flex items-center justify-center"
              >
                <Heart
                  className="h-5 w-5"
                  fill={favorited ? 'currentColor' : 'none'}
                  aria-hidden
                />
              </motion.span>
            </motion.button>
          </motion.div>
        </motion.div>
      </div>

      {/* Bottom queue indicator: single glass pill (arrows + thumbnails) with the
          hint on its own line below — nothing overlaps or clips the rings. */}
      {queue.length > 1 && (
        <div className="absolute inset-x-0 bottom-4 z-20 flex flex-col items-center gap-1.5 px-4">
          <div className="flex max-w-full items-center gap-1 rounded-full border border-white/10 bg-black/45 p-1 shadow-2xl backdrop-blur-md">
            <button
              type="button"
              aria-label="Phim trước"
              onClick={() => setIndex((i) => (i - 1 + total) % total)}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/70 transition hover:bg-white/10 hover:text-white"
            >
              <Icon name="chevron-left-fill" size={14} />
            </button>
            <div className="hide-scrollbar flex items-center gap-2 overflow-x-auto px-1 py-1.5">
              {queue.map((item, i) => {
                const isActive = i === activeIndex;
                return (
                  <button
                    key={item.slug}
                    type="button"
                    aria-current={isActive}
                    aria-label={item.name}
                    title={item.name}
                    onClick={() => goTo(i)}
                    className={`relative h-9 w-9 shrink-0 rounded-full transition-all duration-300 lg:h-11 lg:w-11 ${
                      isActive
                        ? 'scale-105 ring-2 ring-[var(--accent-hover)]'
                        : 'opacity-55 ring-1 ring-white/25 hover:opacity-100 hover:ring-white/60'
                    }`}
                  >
                    <img
                      src={item.thumbUrl || item.posterUrl}
                      alt=""
                      loading="lazy"
                      className="h-full w-full rounded-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              aria-label="Phim sau"
              onClick={() => setIndex((i) => (i + 1) % total)}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/70 transition hover:bg-white/10 hover:text-white"
            >
              <Icon name="chevron-right-fill" size={14} />
            </button>
          </div>
          <span className="text-[10px] font-medium uppercase tracking-widest text-white/40">
            <span className="lg:hidden">Vuốt để đổi phim</span>
            <span className="hidden lg:inline">Kéo hoặc ← → để đổi phim</span>
          </span>
        </div>
      )}
    </section>
  );
}

export default HeroSpotlight;