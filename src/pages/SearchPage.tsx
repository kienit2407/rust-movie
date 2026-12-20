import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, FilterIcon, Search, SearchX, X } from '../components/Icon';
import { useApp } from '../context/AppContext';
import { searchMovies } from '../services/tauriApi';
import type { MovieSummary } from '../types/movie';
import { MovieCardPortrait } from '../components/MovieCards';
import { Button } from '../components/reui/watch-primitives';
import { MobileBackButton } from '../components/MobileBackButton';
import { GridSkeleton } from '../components/Skeletons';
import { EmptyState, ErrorState } from '../components/StateViews';

const PAGE_SIZE = 24;
type FilterKey = 'sort' | 'year' | 'country' | 'category';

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
  const genre = searchParams.get('category') ?? searchParams.get('genre') ?? '';

  const [input, setInput] = useState(q);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterKey | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const reduceMotion = useReducedMotion();
  const disclosureId = 'search-filters';
  const panelId = 'search-filter-options';
  const filterCount = [sort, year, country, genre].filter(Boolean).length;
  const closeFilters = () => {
    setFiltersOpen(false);
    setActiveFilter(null);
    filterButtonRef.current?.focus();
  };
  const requestRef = useRef(0);
  const [movies, setMovies] = useState<MovieSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const runSearch = useCallback(async () => {
    const requestId = ++requestRef.current;
    if (!q) {
      setMovies([]);
      setTotal(0);
      setLoading(false);
      setError(false);
      return;
    }
    setLoading(true);
    setError(false);
    try {
      const params = new URLSearchParams();
      if (sort) params.set('sort', sort);
      if (year) params.set('year', year);
      if (country) params.set('country', country);
      if (genre) params.set('category', genre);
      params.set('page', String(page));
      params.set('limit', String(PAGE_SIZE));
      const res = await searchMovies(q, params.toString());
      if (requestId !== requestRef.current) return;
      setMovies(res.items);
      setTotal(res.pagination.totalItems);
    } catch {
      if (requestId === requestRef.current) setError(true);
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [q, sort, year, country, genre, page]);

  const invalidateSearch = useCallback(() => { requestRef.current++; }, []);

  useEffect(() => {
    void runSearch();
    return invalidateSearch;
  }, [runSearch, invalidateSearch]);

  // The popup can change the query while this route stays mounted.
  useEffect(() => { setInput(q); setActiveFilter(null); }, [q]);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (key === 'category') next.delete('genre');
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
    if (genre) next.set('category', genre);
    setSearchParams(next);
    addSearchHistory(trimmed);
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const goToPage = (p: number) => {
    const next = new URLSearchParams(searchParams);
    next.set('page', String(p));
    setSearchParams(next);
    document.getElementById('app-scroll-container')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const filters: {
    key: FilterKey;
    name: string;
    value: string;
    options: { value: string; label: string }[];
  }[] = [
    { key: 'sort', name: 'Sắp xếp', value: sort, options: [{ value: '', label: 'Mặc định' }, ...SORTS] },
    { key: 'year', name: 'Năm', value: year, options: [{ value: '', label: 'Mọi năm' }, ...YEARS.map((y) => ({ value: String(y), label: String(y) }))] },
    { key: 'country', name: 'Quốc gia', value: country, options: [{ value: '', label: 'Mọi quốc gia' }, ...countries.map((c) => ({ value: c.slug, label: c.name }))] },
    { key: 'category', name: 'Thể loại', value: genre, options: [{ value: '', label: 'Mọi thể loại' }, ...genres.map((g) => ({ value: g.slug, label: g.name }))] },
  ];
  const choices = filters.find((filter) => filter.key === activeFilter);
  const filterChip = 'min-h-11 min-w-0 max-w-full rounded-full border px-3 text-sm';

  return (
    <div className="mx-auto max-w-[1680px] mobile-page-gutter pb-16 pt-20 sm:px-6 sm:pt-24 lg:px-10">
      <div className="relative z-30 mx-auto max-w-3xl">
        <div className="flex items-center gap-2 sm:gap-3">
          <MobileBackButton />
          <form
            data-christmas-input="rim"
            aria-label="Tìm phim trên trang kết quả"
            onSubmit={(e) => { e.preventDefault(); submitSearch(input); }}
            className="flex min-h-12 min-w-0 flex-1 items-center gap-1 rounded-full border border-white/12 bg-white/[0.06] py-0.5 pl-3 pr-0.5 focus-within:border-white/35 sm:min-h-14 sm:gap-2 sm:pl-4"
          >
            <Search className="size-4 shrink-0 text-white/55 max-[359px]:hidden sm:size-5" aria-hidden />
            <input
              ref={searchRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              type="text"
              name="q"
              enterKeyHint="search"
              aria-label="Tên phim"
              placeholder="Tìm phim, bộ phim, đạo diễn..."
              className="h-11 w-0 min-w-0 flex-1 bg-transparent px-1 text-base text-white outline-none placeholder:text-white/50"
            />
            {input && <button type="button" aria-label="Xóa từ khóa trên trang kết quả"
              onClick={() => { setInput(''); updateParam('q', ''); searchRef.current?.focus(); }}
              className="grid size-11 shrink-0 place-items-center rounded-full text-white/65 hover:bg-white/10 hover:text-white">
              <X className="size-4" aria-hidden />
            </button>}
            <Button type="submit" variant="default" className="min-w-11 shrink-0 rounded-full px-4 max-[359px]:px-2">Tìm</Button>
          </form>
          <button
            ref={filterButtonRef}
            type="button"
            aria-label={filterCount ? `Bộ lọc (${filterCount} đang áp dụng)` : 'Bộ lọc'}
            aria-expanded={filtersOpen}
            aria-controls={disclosureId}
            onClick={() => { if (filtersOpen) closeFilters(); else setFiltersOpen(true); }}
            className={`relative inline-flex size-12 shrink-0 items-center justify-center gap-2 rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 sm:h-14 sm:w-auto sm:px-4 ${filtersOpen || filterCount ? 'border-[var(--accent-bright)]/60 bg-[var(--accent)]/15 text-[var(--accent-bright)]' : 'border-white/12 bg-white/[0.06] text-white/80 hover:bg-white/12 hover:text-white'}`}
          >
            <FilterIcon size={19} />
            <span aria-hidden className="hidden text-sm font-semibold sm:inline">Bộ lọc</span>
            {filterCount > 0 && <span aria-hidden className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-[var(--accent-bright)] px-1 text-xs font-bold leading-5 text-black sm:static">{filterCount}</span>}
          </button>
        </div>

        <div id={disclosureId} hidden={!filtersOpen} onKeyDown={(event) => {
          if (event.key === 'Escape' && !event.defaultPrevented) {
            event.preventDefault();
            closeFilters();
          }
        }}>
          {filtersOpen && <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.16, ease: 'easeOut' }}
          >
            <div aria-label="Bộ lọc tìm kiếm" role="group" className="mt-3 flex flex-wrap items-center gap-2 sm:mt-4">
              {filters.map((filter) => {
                const selected = filter.options.find((option) => option.value === filter.value);
                return <Button key={filter.key} type="button"
                  aria-label={filter.value && selected ? `${filter.name}: ${selected.label}` : filter.name}
                  aria-expanded={activeFilter === filter.key} aria-controls={activeFilter === filter.key ? panelId : undefined}
                  onClick={() => setActiveFilter((v) => v === filter.key ? null : filter.key)}
                  className={`${filterChip} ${filter.value || activeFilter === filter.key ? 'border-white/35 bg-white/[0.13] text-white' : 'border-white/10 text-white/80'}`}>
                  <span className="truncate">{filter.value && selected ? selected.label : filter.name}</span>
                </Button>;
              })}
            </div>

            {choices && (
              <div id={panelId} role="group" aria-label={`Chọn ${choices.name.toLowerCase()}`}
                className="mt-2 max-h-48 overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-white/[0.045] p-2.5 sm:max-h-56 sm:p-3"
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && !event.defaultPrevented) {
                    event.preventDefault();
                    setActiveFilter(null);
                    document.querySelector<HTMLElement>(`[aria-controls="${panelId}"]`)?.focus();
                  }
                }}>
                <div className="flex flex-wrap gap-2">
                  {choices.options.map((option) => (
                    <Button key={option.value} type="button" aria-pressed={option.value === choices.value}
                      onClick={() => {
                        updateParam(choices.key, option.value);
                        document.querySelector<HTMLElement>(`[aria-controls="${panelId}"]`)?.focus();
                        setActiveFilter(null);
                      }}
                      className={`${filterChip} ${option.value === choices.value ? 'border-white bg-white text-black hover:bg-white/90' : 'border-white/12 text-white/80'}`}>
                      <span className="truncate">{option.label}</span>
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </motion.div>}
        </div>

        {searchHistory.length > 0 && (
          <div className="mt-4 sm:mt-6">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs uppercase tracking-wider text-white/60">Tìm kiếm gần đây</span>
              <button
                type="button"
                onClick={clearSearchHistory}
                className="text-xs text-white/50 transition hover:text-white"
              >
                Xóa tất cả
              </button>
            </div>
            <div data-motion-group="compact" className="hide-scrollbar flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
              {searchHistory.map((h) => (
                <span
                  key={h.keyword}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/10 bg-white/5 py-1 pl-3 pr-1 text-sm text-white/80"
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

      <div className="relative z-10 mt-8 sm:mt-12">
        {q && loading && <GridSkeleton count={18} />}

        {q && !loading && error && (
          <ErrorState message="Không tìm thấy kết quả. Vui lòng thử lại." onRetry={() => void runSearch()} />
        )}

        {q && !loading && !error && movies.length === 0 && (
          <EmptyState icon={<SearchX className="h-6 w-6" />} title="Không tìm thấy phim nào" />
        )}

        {q && !loading && !error && movies.length > 0 && (
          <>
            <div data-motion-group
              className="grid grid-cols-3 gap-3 sm:gap-5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
            >
              {movies.map((m) => (
                <MovieCardPortrait key={m.id} movie={m} fluid />
              ))}
            </div>

            {totalPages > 1 && (
              <nav data-motion-group="compact" className="mt-12 flex items-center justify-center gap-4">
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