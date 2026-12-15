import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Search, SearchX, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { searchMovies } from '../services/tauriApi';
import type { MovieSummary } from '../types/movie';
import { MovieCardPortrait } from '../components/MovieCards';
import { GridSkeleton } from '../components/Skeletons';
import { EmptyState, ErrorState } from '../components/StateViews';

const PAGE_SIZE = 24;

const YEARS: number[] = Array.from({ length: 27 }, (_, i) => 2026 - i);

const SORTS = [
  { value: 'newest', label: 'Mới cập nhật' },
  { value: 'year', label: 'Năm phát hành' },
  { value: 'rating', label: 'Đánh giá cao' },
  { value: 'view', label: 'Lượt xem' },
];

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { genres, countries, searchHistory, addSearchHistory, removeSearchHistory, clearSearchHistory } = useApp();

  const q = searchParams.get('q') ?? '';
  const page = Math.max(1, Number(searchParams.get('page') ?? '1'));
  const sort = searchParams.get('sort') ?? '';
  const year = searchParams.get('year') ?? '';
  const country = searchParams.get('country') ?? '';
  const genre = searchParams.get('genre') ?? '';

  const [input, setInput] = useState(q);
  const [movies, setMovies] = useState<MovieSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const runSearch = useCallback(async () => {
    if (!q) {
      setMovies([]);
      setTotal(0);
      return;
    }
    setLoading(true);
    setError(false);
    try {
      const params = new URLSearchParams();
      if (sort) params.set('sort', sort);
      if (year) params.set('year', year);
      if (country) params.set('country', country);
      if (genre) params.set('genre', genre);
      params.set('page', String(page));
      const res = await searchMovies(q, params.toString());
      setMovies(res.items);
      setTotal(res.pagination.totalItems);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [q, sort, year, country, genre, page]);

  useEffect(() => {
    void runSearch();
  }, [runSearch]);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const submitSearch = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setInput(trimmed);
    const next = new URLSearchParams();
    next.set('q', trimmed);
    if (sort) next.set('sort', sort);
    if (year) next.set('year', year);
    if (country) next.set('country', country);
    if (genre) next.set('genre', genre);
    setSearchParams(next);
    addSearchHistory(trimmed);
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const goToPage = (p: number) => {
    const next = new URLSearchParams(searchParams);
    next.set('page', String(p));
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="pt-6 max-w-[1680px] mx-auto px-8 lg:px-12 pb-16">
      <div className="mx-auto max-w-3xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitSearch(input);
          }}
          className="relative"
        >
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-white/40" />
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            type="search"
            placeholder="Tìm phim, bộ phim, đạo diễn..."
            className="w-full rounded-2xl border border-white/10 bg-white/5 py-4 pl-12 pr-12 text-lg text-white placeholder:text-white/40 outline-none transition focus:border-white/30"
          />
          <button
            type="submit"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-black transition hover:bg-white/90"
          >
            Tìm
          </button>
        </form>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <select
            value={sort}
            onChange={(e) => updateParam('sort', e.target.value)}
            className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white"
          >
            <option value="">Sắp xếp</option>
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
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
        </div>

        {searchHistory.length > 0 && (
          <div className="mt-6">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs uppercase tracking-wider text-white/40">Tìm kiếm gần đây</span>
              <button
                type="button"
                onClick={clearSearchHistory}
                className="text-xs text-white/50 transition hover:text-white"
              >
                Clear all
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {searchHistory.map((h) => (
                <span
                  key={h.keyword}
                  className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 py-1 pl-3 pr-1 text-sm text-white/80"
                >
                  <button type="button" onClick={() => submitSearch(h.keyword)} className="transition hover:text-white">
                    {h.keyword}
                  </button>
                  <button
                    type="button"
                    aria-label={`Xóa ${h.keyword}`}
                    onClick={() => removeSearchHistory(h.keyword)}
                    className="rounded-full p-1 text-white/40 transition hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="mt-12">
        {q && loading && <GridSkeleton count={18} />}

        {q && !loading && error && (
          <ErrorState message="Không tìm thấy kết quả. Vui lòng thử lại." onRetry={() => void runSearch()} />
        )}

        {q && !loading && !error && movies.length === 0 && (
          <EmptyState icon={<SearchX className="h-6 w-6" />} title="Không tìm thấy phim nào" />
        )}

        {q && !loading && !error && movies.length > 0 && (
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

        {!q && (
          <p className="text-center text-sm text-white/40">Nhập từ khóa để bắt đầu tìm kiếm.</p>
        )}
      </div>
    </div>
  );
}