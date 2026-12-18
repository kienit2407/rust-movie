import { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Film, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getMoviesByFilter } from '../services/tauriApi';
import type { MovieSummary, TaxonomyItem } from '../types/movie';
import { MovieCardPortrait } from '../components/MovieCards';
import { GlassSelect } from '../components/GlassSelect';
import { MobileBackButton } from '../components/MobileBackButton';
import { GridSkeleton } from '../components/Skeletons';
import { EmptyState, ErrorState } from '../components/StateViews';

const PAGE_SIZE = 24;

const YEARS: number[] = Array.from({ length: 27 }, (_, i) => 2026 - i);

const LANGUAGES = [
  { value: 'vietsub', label: 'Vietsub' },
  { value: 'thuyet-minh', label: 'Thuyết minh' },
  { value: 'long-tieng', label: 'Lồng tiếng' },
];

const SORTS = [
  { value: 'newest', label: 'Mới cập nhật' },
  { value: 'year', label: 'Năm phát hành' },
];

const LIST_LABELS: Record<string, string> = {
  'phim-le': 'Phim Lẻ',
  'phim-bo': 'Phim Bộ',
  'hoat-hinh': 'Hoạt Hình',
  'tv-shows': 'TV Shows',
  'phim-vietsub': 'Phim Vietsub',
  'phim-thuyet-minh': 'Phim Thuyết Minh',
  'phim-long-tieng': 'Phim Lồng Tiếng',
};

function prettifySlug(raw: string): string {
  return raw
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function resolvePageTitle(
  filterType: string | undefined,
  slug: string | undefined,
  apiTitle: string,
  genres: TaxonomyItem[],
  countries: TaxonomyItem[],
): string {
  const s = decodeURIComponent(slug ?? '').trim();
  const cleanApiTitle = apiTitle.trim();
  // Resolve from the locally cached taxonomy first so the title is stable and never
  // flips between two different strings when the API response arrives.
  if (filterType === 'genre') {
    const found = genres.find((g) => g.slug === s);
    if (found) return found.name;
  }
  if (filterType === 'country') {
    const found = countries.find((c) => c.slug === s);
    if (found) return found.name;
  }
  if (filterType === 'year') {
    return `Phim năm ${s}`;
  }
  if (filterType === 'list' && s in LIST_LABELS) {
    return LIST_LABELS[s];
  }
  if (cleanApiTitle && cleanApiTitle.toLowerCase() !== s.toLowerCase()) {
    return cleanApiTitle;
  }
  return s ? prettifySlug(s) : 'Khám phá';
}

function scrollCanvasTop() {
  document.getElementById('app-scroll-container')?.scrollTo({ top: 0, behavior: 'smooth' });
}

export default function ExplorePage() {
  const { filterType, slug } = useParams<{ filterType: string; slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { genres, countries } = useApp();

  const page = Math.max(1, Number(searchParams.get('page') ?? '1'));
  const country = searchParams.get('country') ?? '';
  const genre = searchParams.get('category') ?? searchParams.get('genre') ?? '';
  const year = searchParams.get('year') ?? '';
  const language = searchParams.get('sort_lang') ?? searchParams.get('language') ?? '';
  const sort = searchParams.get('sort') ?? 'newest';

  const [movies, setMovies] = useState<MovieSummary[]>([]);
  const [apiTitle, setApiTitle] = useState('');
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const params = new URLSearchParams();
      if (country) params.set('country', country);
      if (genre) params.set('category', genre);
      if (year) params.set('year', year);
      if (language) params.set('sort_lang', language);
      if (sort) params.set('sort', sort);
      params.set('page', String(page));
      params.set('limit', String(PAGE_SIZE));
      const res = await getMoviesByFilter(filterType ?? 'list', slug ?? '', params.toString());
      setMovies(res.items);
      setApiTitle(res.titlePage ?? '');
      setTotal(res.pagination.totalItems);
      setTotalPages(
        Math.max(
          1,
          res.pagination.totalPages ||
            Math.ceil((res.pagination.totalItems || res.items.length) / PAGE_SIZE),
        ),
      );
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [filterType, slug, country, genre, year, language, sort, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (key === 'category') next.delete('genre');
    if (key === 'sort_lang') next.delete('language');
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const goToPage = (p: number) => {
    const next = new URLSearchParams(searchParams);
    next.set('page', String(p));
    setSearchParams(next);
    scrollCanvasTop();
  };

  const resetFilters = () => {
    setSearchParams(new URLSearchParams());
    scrollCanvasTop();
  };

  const hasFilters = Boolean(country || genre || year || language || sort !== 'newest');
  const heading = resolvePageTitle(filterType, slug, apiTitle, genres, countries);

  return (
    <div className="mx-auto max-w-[1680px] px-6 pb-16 pt-24 lg:px-10">
      <header className="relative z-30 mb-8 rounded-3xl p-6">
        <div className="liquid-glass-card pointer-events-none absolute inset-0 rounded-3xl" aria-hidden="true" />
        <div className="relative z-10 flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-center gap-3">
            <MobileBackButton />
            <h1 className="font-display text-3xl font-bold tracking-tight text-white">
              {heading}
            </h1>
          </div>
          {!loading && !error && total > 0 && (
            <span className="tabular-nums text-xs text-[var(--text-muted)]">
              {total.toLocaleString('vi-VN')} phim
            </span>
          )}
        </div>

        <div className="relative z-20 mt-5 flex flex-wrap items-center gap-2.5">
          {filterType !== 'country' && (
            <GlassSelect
              ariaLabel="Lọc theo quốc gia"
              value={country}
              onChange={(v) => updateParam('country', v)}
              options={[
                { value: '', label: 'Tất cả quốc gia' },
                ...countries.map((c) => ({ value: c.slug, label: c.name })),
              ]}
            />
          )}

          {filterType !== 'genre' && (
            <GlassSelect
              ariaLabel="Lọc theo thể loại"
              value={genre}
              onChange={(v) => updateParam('category', v)}
              options={[
                { value: '', label: 'Tất cả thể loại' },
                ...genres.map((g) => ({ value: g.slug, label: g.name })),
              ]}
            />
          )}

          <GlassSelect
            ariaLabel="Lọc theo năm"
            value={year}
            onChange={(v) => updateParam('year', v)}
            options={[
              { value: '', label: 'Mọi năm' },
              ...YEARS.map((y) => ({ value: String(y), label: String(y) })),
            ]}
          />

          <GlassSelect
            ariaLabel="Lọc theo ngôn ngữ"
            value={language}
            onChange={(v) => updateParam('sort_lang', v)}
            options={[
              { value: '', label: 'Mọi ngôn ngữ' },
              ...LANGUAGES.map((l) => ({ value: l.value, label: l.label })),
            ]}
          />

          <GlassSelect
            ariaLabel="Sắp xếp"
            value={sort}
            onChange={(v) => updateParam('sort', v)}
            options={SORTS.map((s) => ({ value: s.value, label: s.label }))}
          />

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 text-sm text-white/75 transition hover:border-white/30 hover:text-white"
            >
              <RotateCcw className="h-4 w-4" />
              Đặt lại bộ lọc
            </button>
          )}
        </div>
      </header>

      {loading && <GridSkeleton count={18} />}

      {!loading && error && (
        <ErrorState message="Không tải được danh sách phim. Vui lòng thử lại." onRetry={() => void load()} />
      )}

      {!loading && !error && movies.length === 0 && (
        <EmptyState icon={<Film className="h-6 w-6" />} title="Không tìm thấy phim nào" />
      )}

      {!loading && !error && movies.length > 0 && (
        <>
          <motion.div
            initial="hidden"
            animate="show"
            variants={{ show: { transition: { staggerChildren: 0.03 } } }}
            className="relative z-10 grid grid-cols-3 gap-3 sm:gap-5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
          >
            {movies.map((m) => (
              <MovieCardPortrait key={m.slug || m.id} movie={m} fluid />
            ))}
          </motion.div>

          {totalPages > 1 && (
            <nav className="mt-12 flex items-center justify-center gap-4">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => goToPage(page - 1)}
                className="liquid-glass-pill inline-flex items-center gap-1 rounded-full px-4 py-2 text-sm text-white/85 transition enabled:hover:bg-white/[0.14] disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Trang trước
              </button>
              <span className="tabular-nums text-sm text-white/65">
                Trang {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => goToPage(page + 1)}
                className="liquid-glass-pill inline-flex items-center gap-1 rounded-full px-4 py-2 text-sm text-white/85 transition enabled:hover:bg-white/[0.14] disabled:opacity-40"
              >
                Trang sau
                <ChevronRight className="h-4 w-4" />
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
