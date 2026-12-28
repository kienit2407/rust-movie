import { getBrowseScroller } from "../utils/browseScroll";
import { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Film, RotateCcw } from '../components/Icon';
import { useApp } from '../context/AppContext';
import { getMoviesByFilter } from '../services/tauriApi';
import type { MovieSummary, TaxonomyItem } from '../types/movie';
import { MovieCardPortrait } from '../components/MovieCards';
import { GlassSelect, type GlassSelectOption } from '../components/GlassSelect';
import { CatalogFiltersMenu } from '../components/CatalogFiltersMenu';
import { MobileBackButton } from '../components/MobileBackButton';
import { GridSkeleton } from '../components/Skeletons';
import { EmptyState, ErrorState } from '../components/StateViews';

const PAGE_SIZE = 24;
type FilterKey = 'country' | 'category' | 'year' | 'sort_lang' | 'sort';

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
  getBrowseScroller()?.scrollTo({ top: 0, behavior: 'smooth' });
}

export default function ExplorePage() {
  const { filterType, slug } = useParams<{ filterType: string; slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { genres, countries } = useApp();

  const requestedPage = Number(searchParams.get('page') ?? '1');
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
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

  const filters: { key: FilterKey; name: string; ariaLabel: string; value: string; options: GlassSelectOption[] }[] = [
    ...(filterType !== 'country' ? [{ key: 'country' as const, name: 'Quốc gia', ariaLabel: 'Lọc theo quốc gia', value: country, options: [{ value: '', label: 'Tất cả quốc gia' }, ...countries.map((c) => ({ value: c.slug, label: c.name }))] }] : []),
    ...(filterType !== 'genre' ? [{ key: 'category' as const, name: 'Thể loại', ariaLabel: 'Lọc theo thể loại', value: genre, options: [{ value: '', label: 'Tất cả thể loại' }, ...genres.map((g) => ({ value: g.slug, label: g.name }))] }] : []),
    { key: 'year', name: 'Năm', ariaLabel: 'Lọc theo năm', value: year, options: [{ value: '', label: 'Mọi năm' }, ...YEARS.map((y) => ({ value: String(y), label: String(y) }))] },
    { key: 'sort_lang', name: 'Ngôn ngữ', ariaLabel: 'Lọc theo ngôn ngữ', value: language, options: [{ value: '', label: 'Mọi ngôn ngữ' }, ...LANGUAGES] },
    { key: 'sort', name: 'Sắp xếp', ariaLabel: 'Sắp xếp', value: sort, options: SORTS },
  ];
  const hasFilters = Boolean(country || genre || year || language || sort !== 'newest');
  const heading = resolvePageTitle(filterType, slug, apiTitle, genres, countries);

  return (
    <div className="mx-auto max-w-[1680px] mobile-page-gutter sm:px-6 pb-16 pt-24 lg:px-10">
      <header data-motion-item className="relative z-30 mb-8 rounded-3xl p-6">
        <div className="liquid-glass-card pointer-events-none absolute inset-0 rounded-3xl" aria-hidden="true" />
        <div className="relative z-10 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 sm:flex sm:flex-wrap sm:items-baseline sm:justify-between sm:gap-2">
          <div className="flex min-w-0 items-center gap-3">
            <MobileBackButton />
            <h1 className="min-w-0 break-words font-display text-3xl font-bold tracking-tight text-white">
              {heading}
            </h1>
          </div>
          {!loading && !error && total > 0 && (
            <span className="col-start-1 row-start-2 tabular-nums text-xs text-[var(--text-muted)]">
              {total.toLocaleString('vi-VN')} phim
            </span>
          )}
          <CatalogFiltersMenu filters={filters.map((filter) => ({ ...filter, active: filter.key === 'sort' ? filter.value !== 'newest' : Boolean(filter.value) }))}
            onChange={updateParam} onReset={resetFilters} hasFilters={hasFilters}
            className="col-start-2 row-start-1 row-span-2 sm:hidden" />
        </div>

        <div className="relative z-20 mt-5 hidden flex-wrap items-center gap-2.5 sm:flex">
          {filters.map((filter) => <GlassSelect key={filter.key} ariaLabel={filter.ariaLabel} value={filter.value}
            onChange={(v) => updateParam(filter.key, v)} options={filter.options} />)}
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
          <div data-motion-group
            className="relative z-10 grid grid-cols-3 gap-3 sm:gap-5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
          >
            {movies.map((m) => (
              <MovieCardPortrait key={m.slug || m.id} movie={m} fluid />
            ))}
          </div>

          {totalPages > 1 && (
            <nav data-motion-group="compact" aria-label="Phân trang" className="mt-12 flex flex-wrap items-center justify-center gap-2 sm:gap-4">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => goToPage(page - 1)}
                className="liquid-glass-pill inline-flex items-center gap-1 rounded-full px-4 py-2 text-sm text-white/85 transition enabled:hover:bg-white/[0.14] disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Trang trước
              </button>
              <form
                className="order-last flex w-full items-center justify-center gap-2 text-sm sm:order-none sm:w-auto"
                onSubmit={(event) => {
                  event.preventDefault();
                  const input = event.currentTarget.elements.namedItem('jumpPage');
                  if (!(input instanceof HTMLInputElement)) return;
                  const target = input.valueAsNumber;
                  if (Number.isSafeInteger(target) && target >= 1 && target <= totalPages && target !== page) goToPage(target);
                }}
              >
                <label className="inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums text-white/75">
                  Trang
                  <input key={page} name="jumpPage" type="number" inputMode="numeric" min={1} max={totalPages} step={1}
                    aria-label="Số trang muốn đến" defaultValue={page} required
                    className="min-h-11 w-20 rounded-xl border border-white/25 bg-[var(--bg-elevated)] px-2 text-white" />
                  / {totalPages}
                </label>
                <button type="submit" className="liquid-glass-pill min-h-11 rounded-full px-3 font-medium text-white hover:bg-white/15">Đi</button>
              </form>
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
