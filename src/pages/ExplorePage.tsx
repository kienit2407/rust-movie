import { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Film, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getMoviesByFilter } from '../services/tauriApi';
import type { MovieSummary } from '../types/movie';
import { MovieCardPortrait } from '../components/MovieCards';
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

function titleFor(filterType: string | undefined, slug: string | undefined): string {
  const s = decodeURIComponent(slug ?? '');
  switch (filterType) {
    case 'genre':
      return s;
    case 'country':
      return s;
    case 'year':
      return `Phim năm ${s}`;
    default:
      return s || 'Khám phá';
  }
}

export default function ExplorePage() {
  const { filterType, slug } = useParams<{ filterType: string; slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { genres, countries } = useApp();

  const page = Math.max(1, Number(searchParams.get('page') ?? '1'));
  const country = searchParams.get('country') ?? '';
  const genre = searchParams.get('genre') ?? '';
  const year = searchParams.get('year') ?? '';
  const language = searchParams.get('language') ?? '';
  const sort = searchParams.get('sort') ?? 'newest';

  const [movies, setMovies] = useState<MovieSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const params = new URLSearchParams();
      if (country) params.set('country', country);
      if (genre) params.set('genre', genre);
      if (year) params.set('year', year);
      if (language) params.set('language', language);
      if (sort && sort !== 'newest') params.set('sort', sort);
      params.set('page', String(page));
      const res = await getMoviesByFilter(filterType ?? 'list', slug ?? '', params.toString());
      setMovies(res.items);
      setTotal(res.pagination.totalItems);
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
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const goToPage = (p: number) => {
    const next = new URLSearchParams(searchParams);
    next.set('page', String(p));
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetFilters = () => {
    setSearchParams(new URLSearchParams());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters = Boolean(country || genre || year || language || sort !== 'newest');

  return (
    <div className="pt-6 max-w-[1680px] mx-auto px-8 lg:px-12 pb-16">
      <header className="mb-8">
        <h1 className="font-display text-3xl font-bold text-white">{titleFor(filterType, slug)}</h1>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <select
            value={country}
            onChange={(e) => updateParam('country', e.target.value)}
            className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white"
          >
            <option value="">Tất cả quốc gia</option>
            {countries.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={genre}
            onChange={(e) => updateParam('genre', e.target.value)}
            className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white"
          >
            <option value="">Tất cả thể loại</option>
            {genres.map((g) => (
              <option key={g.slug} value={g.slug}>
                {g.name}
              </option>
            ))}
          </select>

          <select
            value={year}
            onChange={(e) => updateParam('year', e.target.value)}
            className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white"
          >
            <option value="">Mọi năm</option>
            {YEARS.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>

          <select
            value={language}
            onChange={(e) => updateParam('language', e.target.value)}
            className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white"
          >
            <option value="">Mọi ngôn ngữ</option>
            {LANGUAGES.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>

          <select
            value={sort}
            onChange={(e) => updateParam('sort', e.target.value)}
            className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white"
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-white/70 transition hover:border-white/30 hover:text-white"
            >
              <RotateCcw className="h-4 w-4" />
              Reset Filters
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
            className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-5"
          >
            {movies.map((m) => (
              <MovieCardPortrait key={m.id} movie={m} />
            ))}
          </motion.div>

          {totalPages > 1 && (
            <nav className="mt-12 flex items-center justify-center gap-4">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => goToPage(page - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-4 py-2 text-sm text-white/80 transition enabled:hover:border-white/30 enabled:hover:text-white disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Prev
              </button>
              <span className="tabular-nums text-sm text-white/60">
                Page {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => goToPage(page + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-4 py-2 text-sm text-white/80 transition enabled:hover:border-white/30 enabled:hover:text-white disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}