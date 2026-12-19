import { useCallback, useEffect, useRef, useState } from 'react';
import type { MovieSummary } from '../types/movie';
import { useApp } from '../context/AppContext';
import { useI18n } from '../i18n';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Link, useNavigate } from 'react-router-dom';
import { Play, Heart, Info } from 'lucide-react';
import '../styles/hero-spotlight.css';
import CrabLoading from './CrabLoading';

interface HeroSpotlightProps {
  movies: MovieSummary[];
  loading?: boolean;
}

// 75–85vh desktop, compact but cinematic on mobile.
const HERO_HEIGHT = 'h-[64vh] min-h-[480px] sm:h-[70vh] lg:h-[80vh] lg:max-h-[820px]';
const AUTO_ADVANCE_MS = 8000;

const contentContainer = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.07, delayChildren: 0.1 },
  },
};

const contentItem = {
  hidden: { y: 18, opacity: 0 },
  show: {
    y: 0,
    opacity: 1,
    transition: { duration: 0.38, ease: [0.22, 1, 0.36, 1] as const },
  },
};

function HeroSkeleton({ loading }: { loading: boolean }) {
  return (
    <div className={`${HERO_HEIGHT} hero-loading relative grid w-full place-items-center`}>
      <div className="skeleton-shimmer" aria-hidden="true" />
      {loading && <CrabLoading className="relative" label="Đang tải danh mục phim…" />}
    </div>
  );
}

/** Dot-separated metadata line: "IMDb 8.1 • 2026 • FHD • 1 giờ/tập". */
function HeroMeta({ movie }: { movie: MovieSummary }) {
  const parts: string[] = [];
  if (typeof movie.tmdbRating === 'number' && movie.tmdbRating > 0) {
    parts.push(`IMDb ${movie.tmdbRating.toFixed(1)}`);
  }
  if (movie.year != null) parts.push(String(movie.year));
  if (movie.quality) parts.push(movie.quality.toUpperCase());
  if (movie.time) parts.push(movie.time);
  if (movie.category?.[0]?.name) parts.push(movie.category[0].name);
  if (parts.length === 0) return null;
  return (
    <motion.p
      variants={contentItem}
      className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] font-medium text-white/75 sm:text-sm"
    >
      {parts.map((p, i) => (
        <span key={p} className="flex items-center gap-x-2.5">
          {i > 0 && <span aria-hidden className="text-white/35">•</span>}
          <span className={/^\d/.test(p) ? 'tabular-nums' : undefined}>{p}</span>
        </span>
      ))}
    </motion.p>
  );
}

export function HeroSpotlight({ movies, loading = false }: HeroSpotlightProps) {
  const navigate = useNavigate();
  const { isFavorite, toggleFavorite } = useApp();
  const { t } = useI18n();

  const [index, setIndex] = useState(0);
  const [controlsHovered, setControlsHovered] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);

  const total = movies.length;
  const activeIndex = total > 0 ? index % total : 0;
  const movie = total > 0 ? movies[activeIndex] : null;

  useEffect(() => {
    const onVisibility = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (loading || total <= 1 || controlsHovered || dragging || keyboardFocus || tabHidden) return;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % total);
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(id);
  }, [activeIndex, loading, total, controlsHovered, dragging, keyboardFocus, tabHidden]);

  const goTo = useCallback((i: number) => setIndex(i), []);

  // Drag with mouse / swipe with touch to move between hero movies.
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const swipedRef = useRef(false);
  const SWIPE_MIN = 60;
  const onPointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    swipedRef.current = false;
    if (e.target instanceof Element && e.target.closest('button')) return;
    dragRef.current = { x: e.clientX, y: e.clientY };
    setDragging(true);
  }, []);
  const onPointerUp = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const d = dragRef.current;
      dragRef.current = null;
      setDragging(false);
      if (!d) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy)) return;
      swipedRef.current = true;
      if (total > 1) setIndex((i) => (i + (dx < 0 ? 1 : -1) + total) % total);
    },
    [total],
  );
  const onPointerCancel = useCallback(() => {
    dragRef.current = null;
    setDragging(false);
  }, []);

  if (loading || !movie) {
    return <HeroSkeleton loading={Boolean(loading)} />;
  }

  const favorited = isFavorite(movie.slug);
  const providerBackdrop = movie.thumbUrl || movie.posterUrl;
  const backdropSrc = movie.slug === 'dem-nhac-pop-lich-su'
    ? 'https://image.tmdb.org/t/p/original/2YAsgcRDuISJbp2Fum9wvMCkLZe.jpg'
    : providerBackdrop;

  return (
    <section
      className={`hero-spotlight relative w-full overflow-hidden bg-[var(--bg-base)] ${HERO_HEIGHT}`}
      onPointerLeave={onPointerCancel}
      onFocus={(event) => setKeyboardFocus(event.target.matches(":focus-visible"))}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setKeyboardFocus(false);
      }}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      aria-roledescription="carousel"
    >
      <HeroBackdrop src={backdropSrc} fallback={providerBackdrop} />

      {/* Two-layer cinematic gradient: dark left for text legibility +
          seamless melt into the page background at the bottom edge. */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(10,10,12,0.55) 0%, transparent 22%, transparent 55%, rgba(10,10,12,0.72) 78%, #0a0a0c 100%), linear-gradient(90deg, rgba(10,10,12,0.9) 0%, rgba(10,10,12,0.5) 45%, rgba(10,10,12,0.05) 100%)',
        }}
      />

      <Link
        to={`/phim/${movie.slug}`}
        aria-label={`Thông tin chi tiết: ${movie.name}`}
        className="hero-spotlight-link absolute inset-0 z-[1]"
        draggable={false}
        onClick={(event) => {
          if (event.detail !== 0 && swipedRef.current) event.preventDefault();
        }}
      />

      {/* Content */}
      <div className="pointer-events-none relative z-10 mx-auto flex h-full max-w-[1680px] items-end justify-start mobile-page-gutter pb-24 pt-24 sm:px-8 lg:items-center lg:px-10 lg:pb-16">
        <motion.div
          key={movie.slug}
          className="w-full max-w-[620px]"
          variants={contentContainer}
          initial="hidden"
          animate="show"
        >
          {movie.originName && (
            <motion.p
              variants={contentItem}
              className="text-[13px] font-medium tracking-wide text-white/55"
            >
              {movie.originName}
            </motion.p>
          )}

          <motion.h1
            variants={contentItem}
            className="mt-2 font-display text-[34px] font-bold leading-[1.13] tracking-tight text-white drop-shadow-[0_2px_16px_rgba(0,0,0,0.6)] line-clamp-2 text-balance sm:text-5xl lg:text-[64px]"
          >
            {movie.name}
          </motion.h1>

          <HeroMeta movie={movie} />

          {/* Short synopsis (2 lines) when the feed provides one */}
          {movie.content && (
            <motion.p
              variants={contentItem}
              className="mt-3 max-w-[540px] text-sm leading-relaxed text-white/70 line-clamp-2 sm:text-[15px]"
            >
              {movie.content}
            </motion.p>
          )}

          {/* Netflix CTA cluster */}
          <motion.div
            variants={contentItem}
            data-hero-actions
            className="mt-6 flex flex-wrap items-center gap-2 sm:gap-3"
            onMouseEnter={() => setControlsHovered(true)}
            onMouseLeave={() => setControlsHovered(false)}
          >
            <button
              type="button"
              onClick={() => navigate(`/xem-phim/${movie.slug}`)}
              className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-md bg-white px-4 text-sm font-bold text-black transition-transform duration-200 ease-[var(--ease-cinema)] hover:scale-[1.03] active:scale-[0.97] sm:h-12 sm:px-7 sm:text-[15px]"
            >
              <Play className="h-[18px] w-[18px] shrink-0 fill-black" aria-hidden />
              {t('desktopWatchNow')}
            </button>

            <button
              type="button"
              onClick={() => navigate(`/phim/${movie.slug}`)}
              aria-label="Thông tin chi tiết"
              className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-md bg-white/[0.16] px-3.5 text-sm font-semibold text-white backdrop-blur-sm transition-colors duration-200 hover:bg-white/[0.26] sm:h-12 sm:px-6 sm:text-[15px]"
            >
              <Info className="h-[18px] w-[18px] shrink-0" aria-hidden />
              <span className="sm:hidden">Chi tiết</span>
              <span className="hidden sm:inline">Thông tin chi tiết</span>
            </button>

            <motion.button
              type="button"
              aria-label={favorited ? "Bỏ yêu thích" : "Yêu thích"}
              aria-pressed={favorited}
              whileTap={{ scale: 0.88 }}
              onClick={() => toggleFavorite(movie)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-white/40 text-white/85 transition-colors duration-200 hover:border-white hover:text-white sm:h-12 sm:w-12"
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

      {/* Slim slide indicators — no thumbnail row, no hint text */}
      {total > 1 && (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-5 z-20 flex items-center justify-center gap-1 px-3 sm:gap-2 sm:px-6 lg:bottom-7"
          onMouseEnter={() => setControlsHovered(true)}
          onMouseLeave={() => setControlsHovered(false)}
        >
          {movies.slice(0, 10).map((item, i) => (
            <button
              key={item.slug}
              type="button"
              aria-current={i === activeIndex}
              aria-label={item.name}
              onClick={() => goTo(i)}
              className={`hero-dot w-6 shrink-0 sm:w-7 ${i === activeIndex ? 'hero-dot-active' : ''}`}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function HeroBackdrop({ src, fallback }: { src: string; fallback: string }) {
  const reduceMotion = useReducedMotion();
  const [visibleSrc, setVisibleSrc] = useState("");
  const fade = reduceMotion ? 0 : 0.65;

  useEffect(() => {
    if (!src) return;
    const preloader = new Image();
    preloader.onload = () => setVisibleSrc(preloader.src);
    preloader.onerror = () => {
      if (!fallback || fallback === src) return;
      // The provider is the last stop; don't retry after a second failure.
      preloader.onerror = null;
      preloader.src = fallback;
    };
    preloader.src = src;
    return () => { preloader.onload = null; preloader.onerror = null; };
  }, [src, fallback]);

  return (
    <AnimatePresence>
      {visibleSrc && <motion.img
        key={visibleSrc}
        src={visibleSrc}
        alt=""
        draggable={false}
        className="absolute inset-0 h-full w-full object-cover object-[center_22%] will-change-transform"
        initial={{ opacity: 0, scale: 1 }}
        animate={{ opacity: 1, scale: reduceMotion ? 1 : 1.04 }}
        // Hold the outgoing frame at full opacity underneath until the new
        // frame covers it, so a slow image or overlapping fades can't flash black.
        exit={{ opacity: 0, transition: { opacity: { duration: 0, delay: fade } } }}
        transition={{
          opacity: { duration: fade, ease: "easeInOut" },
          scale: { duration: 8.5, ease: "linear" },
        }}
      />}
    </AnimatePresence>
  );
}

export default HeroSpotlight;
