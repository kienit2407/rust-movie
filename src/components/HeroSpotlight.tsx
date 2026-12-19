import { useCallback, useEffect, useRef, useState } from 'react';
import type { MovieSummary } from '../types/movie';
import { useApp } from '../context/AppContext';
import { useI18n } from '../i18n';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { Play, Heart, Info } from 'lucide-react';
import '../styles/hero-spotlight.css';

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

function HeroSkeleton() {
  return (
    <div
      className={`${HERO_HEIGHT} skeleton-shimmer w-full`}
      aria-hidden
    />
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
  const [hovered, setHovered] = useState(false);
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

  return (
    <section
      className={`hero-spotlight relative w-full overflow-hidden bg-[var(--bg-base)] ${HERO_HEIGHT}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      aria-roledescription="carousel"
    >
      <HeroArtwork key={movie.slug} thumbnail={movie.thumbUrl} poster={movie.posterUrl} />

      {/* Two-layer cinematic gradient: dark left for text legibility +
          seamless melt into the page background at the bottom edge. */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(10,10,12,0.55) 0%, transparent 22%, transparent 55%, rgba(10,10,12,0.72) 78%, #0a0a0c 100%), linear-gradient(90deg, rgba(10,10,12,0.9) 0%, rgba(10,10,12,0.5) 45%, rgba(10,10,12,0.05) 100%)',
        }}
      />

      {/* Content */}
      <div className="relative z-10 mx-auto flex h-full max-w-[1680px] items-end justify-start px-5 pb-24 pt-24 sm:px-8 lg:items-center lg:px-10 lg:pb-16">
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
            className="mt-6 flex flex-wrap items-center gap-2 sm:gap-3"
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
        <div className="absolute inset-x-0 bottom-8 z-20 flex items-center justify-center gap-2 px-6 lg:bottom-10">
          {movies.slice(0, 10).map((item, i) => (
            <button
              key={item.slug}
              type="button"
              aria-current={i === activeIndex}
              aria-label={item.name}
              onClick={() => goTo(i)}
              className={`hero-dot w-7 ${i === activeIndex ? 'hero-dot-active' : 'hover:bg-white/60'}`}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export default HeroSpotlight;
type Artwork = { src: string; width: number; height: number };
type Frame = { width: number; height: number };

function useArtwork(src: string) {
  const [candidate, setCandidate] = useState<Artwork | null>();
  useEffect(() => {
    if (!src) return;
    const image = new Image();
    image.onload = () => setCandidate({
      src,
      width: image.naturalWidth,
      height: image.naturalHeight,
    });
    image.onerror = () => setCandidate(null);
    image.src = src;
    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, [src]);
  return src && (candidate === null || candidate?.src === src) ? candidate : undefined;
}

function fillsFrame(artwork: Artwork, frame: Frame) {
  return frame.width > 0 && frame.height > 0 &&
    artwork.width / artwork.height >= 1.3 &&
    artwork.width >= frame.width && artwork.height >= frame.height;
}

function HeroArtwork({ thumbnail, poster }: { thumbnail: string; poster: string }) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<Frame>({ width: 0, height: 0 });
  useEffect(() => {
    const host = frameRef.current;
    if (!host) return;
    const measure = () => setFrame({ width: host.clientWidth, height: host.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  const primaryUrl = thumbnail || poster;
  const primary = useArtwork(primaryUrl);
  const alternateUrl = primaryUrl !== poster && (primary === null ||
    (primary && (primary.width / primary.height < 1.3 || (frame.width >= 640 && !fillsFrame(primary, frame)))))
    ? poster : '';
  const alternate = useArtwork(alternateUrl);

  // An oversized hero frame doesn't make a small provider image sharper.
  // Favor real full-size art; otherwise keep a readable, unscaled inset.
  const coverage = (asset: Artwork) => Math.min(asset.width / Math.max(1, frame.width), asset.height / Math.max(1, frame.height));
  const alternateIsBetter = alternate && (!primary ||
    (alternate.width / alternate.height >= 1.3 &&
     (primary.width / primary.height < 1.3 || coverage(alternate) > coverage(primary))));
  const artwork = alternateIsBetter ? alternate : primary;
  const placement = artwork && fillsFrame(artwork, frame) ? 'cover' : 'native';

  return (
    <div ref={frameRef} className="hero-spotlight-art" aria-hidden>
      <AnimatePresence initial={false}>
        {artwork && <motion.img
          key={artwork.src}
          className="hero-spotlight-art-image"
          data-placement={placement}
          src={artwork.src}
          width={artwork.width}
          height={artwork.height}
          alt=""
          draggable={false}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ opacity: { duration: 0.25 } }}
        />}
      </AnimatePresence>
    </div>
  );
}
