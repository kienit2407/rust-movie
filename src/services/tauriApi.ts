// Typed wrapper around every Rust Tauri command, with a pure web/Playwright
// fallback: KKPhim is fetched directly from https://phimapi.com and the local
// store is backed by localStorage.

import { DEFAULT_PLAYBACK_SEEK_SECONDS, normalizePlaybackSeekSeconds } from "../utils/playbackSeek";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { openUrl } from "@tauri-apps/plugin-opener";

import type {
  AppSettings,
  HlsVariant,
  LocalFavorite,
  LocalSearchHistoryItem,
  LocalWatchHistory,
  FilterQuery,
  MovieDetail,
  MovieListResponse,
  MovieSummary,
  Pagination,
  PlatformInfo,
  StorageStats,
  TaxonomyItem,
} from "../types/movie";

export const FEEDBACK_EMAIL = "trungkien24072005@gmail.com";
export const FEEDBACK_MAILTO =
  "mailto:trungkien24072005@gmail.com?subject=Rust%20Movie%20-%20%C4%90%C3%B3ng%20g%C3%B3p%20%C3%BD%20ki%E1%BA%BFn";

type FeedbackContext = { movieName?: string; movieSlug?: string };

function feedbackDraft(context?: FeedbackContext) {
  const subject = context?.movieName
    ? `Rust Movie - Báo lỗi / Góp ý: ${context.movieName}`
    : "Rust Movie - Đóng góp ý kiến";
  const bodyLines = context?.movieName
    ? [
        `Phim: ${context.movieName}`,
        context.movieSlug ? `Slug: ${context.movieSlug}` : "",
        "Mô tả vấn đề / góp ý của bạn:",
        "",
      ].filter(Boolean)
    : ["Nội dung góp ý / báo lỗi cho Rust Movie:", ""];
  return { subject, body: bodyLines.join("\n") };
}

export function buildFeedbackMailto(context: FeedbackContext): string {
  const { subject, body } = feedbackDraft(context);
  return `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildFeedbackGmailUrl(context?: FeedbackContext): string {
  const { subject, body } = feedbackDraft(context);
  const params = new URLSearchParams({
    view: "cm",
    fs: "1",
    to: FEEDBACK_EMAIL,
    su: subject,
    body,
  });
  return `https://mail.google.com/mail/?${params.toString()}`;
}

export function openFeedbackGmail(context?: {
  movieName?: string;
  movieSlug?: string;
}): Promise<void> {
  return openExternalUrl(buildFeedbackGmailUrl(context));
}

const KKPHIM_API = "https://phimapi.com";
const KKPHIM_IMG_FALLBACK = "https://phimimg.com";

const LS_FAVORITES = "rust_movie_favorites";
const LS_HISTORY = "rust_movie_history";
const LS_SEARCH = "rust_movie_search";
const LS_SETTINGS = "rust_movie_settings";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

// ---------------------------------------------------------------------------
// KKPhim web fallback helpers
// ---------------------------------------------------------------------------

function normalizeImageUrl(url: string | null | undefined, domain?: string): string {
  const trimmed = (url ?? "").trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  if (trimmed.startsWith("//")) return `https:${trimmed}`;
  const base = (domain || KKPHIM_IMG_FALLBACK).replace(/\/+$/, "");
  return `${base}/${trimmed.replace(/^\/+/, "")}`;
}

interface RawTaxonomy {
  id?: string;
  _id?: string;
  name?: string;
  slug?: string;
}

interface RawMovie {
  _id?: string;
  id?: string;
  name?: string;
  slug?: string;
  origin_name?: string;
  originName?: string;
  content?: string;
  poster_url?: string;
  posterUrl?: string;
  thumb_url?: string;
  thumbUrl?: string;
  year?: number | string | null;
  quality?: string;
  lang?: string;
  episode_current?: string;
  episodeCurrent?: string;
  episode_total?: string;
  episodeTotal?: string;
  time?: string;
  movie_type?: string;
  movieType?: string;
  status?: string;
  trailer_url?: string;
  trailerUrl?: string;
  view?: number | string;
  actor?: string[] | string;
  director?: string[] | string;
  category?: RawTaxonomy[] | string[];
  country?: RawTaxonomy[] | string[];
  tmdb?: { vote_average?: number | string | null };
  tmdb_rating?: number | string | null;
  tmdbRating?: number | string | null;
  imdb_id?: string | null;
  imdb?: { rating?: number | string | null; vote_average?: number | string | null };
  imdb_rating?: number | string | null;
  imdbRating?: number | string | null;
  type?: string;
  episodes?: RawEpisodeServer[];
}

interface RawEpisodeItem {
  name?: string;
  slug?: string;
  file?: string;
  filename?: string;
  link_embed?: string;
  linkEmbed?: string;
  link_m3u8?: string;
  linkM3u8?: string;
}

interface RawEpisodeServer {
  server_name?: string;
  serverName?: string;
  server_data?: RawEpisodeItem[];
  serverData?: RawEpisodeItem[];
}

interface RawPagination {
  topPage?: number;
  pageLimit?: number;
  totalItemsPerPage?: number;
  total_items_per_page?: number;
  totalPages?: number;
  total_pages?: number;
  totalItems?: number;
  total_items?: number;
  currentPage?: number;
  current_page?: number;
  page?: number;
}

interface RawListResponse {
  appTitle?: string;
  titlePage?: string;
  APP_DOMAIN_CDN_IMAGE?: string;
  items?: RawMovie[];
  pagination?: RawPagination;
  data?: {
    titlePage?: string;
    APP_DOMAIN_CDN_IMAGE?: string;
    items?: RawMovie[];
    params?: { pagination?: RawPagination };
  };
  status?: boolean;
  msg?: string;
}

function asNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function toTaxonomyItems(raw: RawTaxonomy[] | string[] | undefined): TaxonomyItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((entry) => {
    if (typeof entry === "string") {
      return { id: "", name: entry, slug: "" };
    }
    return {
      id: entry.id ?? entry._id ?? "",
      name: entry.name ?? "",
      slug: entry.slug ?? "",
    };
  });
}

function toSummary(raw: RawMovie, domain?: string): MovieSummary {
  return {
    id: raw._id ?? raw.id ?? raw.slug ?? "",
    name: raw.name ?? "",
    slug: raw.slug ?? "",
    originName: raw.origin_name ?? raw.originName ?? "",
    posterUrl: normalizeImageUrl(raw.poster_url ?? raw.posterUrl, domain),
    thumbUrl: normalizeImageUrl(raw.thumb_url ?? raw.thumbUrl, domain),
    year: asNumber(raw.year),
    quality: raw.quality ?? "",
    lang: raw.lang ?? "",
    episodeCurrent: raw.episode_current ?? raw.episodeCurrent ?? "",
    time: raw.time ?? "",
    movieType: raw.movie_type ?? raw.movieType ?? raw.type ?? "",
    tmdbRating: asNumber(raw.tmdb?.vote_average ?? raw.tmdb_rating ?? raw.tmdbRating),
    imdbRating: asNumber(raw.imdb?.rating ?? raw.imdb?.vote_average ?? raw.imdb_rating ?? raw.imdbRating),
    category: toTaxonomyItems(raw.category),
    country: toTaxonomyItems(raw.country),
  };
}

function toDetail(
  raw: RawMovie,
  topLevelEpisodes?: RawEpisodeServer[],
  domain?: string,
): MovieDetail {
  const base = toSummary(raw, domain);
  const episodes: RawEpisodeServer[] = topLevelEpisodes ?? raw.episodes ?? [];
  const rawTrailer = raw.trailer_url ?? raw.trailerUrl ?? "";
  return {
    ...base,
    content: (raw.content ?? "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim(),
    status: raw.status ?? "",
    trailerUrl: rawTrailer.startsWith("http") ? rawTrailer : "",
    episodeTotal: raw.episode_total ?? raw.episodeTotal ?? "",
    view: asNumber(raw.view) ?? 0,
    actor: Array.isArray(raw.actor) ? raw.actor : raw.actor ? [raw.actor] : [],
    director: Array.isArray(raw.director) ? raw.director : raw.director ? [raw.director] : [],
    imdbId: raw.imdb_id ?? null,
    episodes: episodes.map((server) => ({
      serverName: server.server_name ?? server.serverName ?? "",
      serverData: (server.server_data ?? server.serverData ?? []).map((item) => ({
        name: item.name ?? "",
        slug: item.slug ?? "",
        filename: item.file ?? item.filename ?? "",
        linkEmbed: item.link_embed ?? item.linkEmbed ?? "",
        linkM3u8: item.link_m3u8 ?? item.linkM3u8 ?? "",
      })),
    })),
  };
}

function toPagination(raw: RawPagination | undefined): Pagination {
  const totalItems = raw?.totalItems ?? raw?.total_items ?? 0;
  const perPage =
    raw?.totalItemsPerPage ?? raw?.total_items_per_page ?? raw?.pageLimit ?? 24;
  const computedPages = perPage > 0 ? Math.ceil(totalItems / perPage) : 1;
  return {
    totalItems,
    totalItemsPerPage: perPage,
    currentPage: raw?.currentPage ?? raw?.current_page ?? raw?.page ?? raw?.topPage ?? 1,
    totalPages: raw?.totalPages || raw?.total_pages || computedPages || 1,
  };
}

/** Accepts both v3 (top-level items/pagination) and v1 (data.items/data.params.pagination). */
function toListResponse(raw: RawListResponse, titlePage: string): MovieListResponse {
  const domain = raw.APP_DOMAIN_CDN_IMAGE ?? raw.data?.APP_DOMAIN_CDN_IMAGE;
  const items = raw.items ?? raw.data?.items ?? [];
  const pagination = raw.pagination ?? raw.data?.params?.pagination;
  return {
    titlePage: raw.data?.titlePage ?? raw.titlePage ?? raw.appTitle ?? titlePage,
    items: items.map((item) => toSummary(item, domain)),
    pagination: toPagination(pagination),
  };
}

function mapSortAlias(sort: string | null): { sortField?: string; sortType?: string } {
  if (!sort) return {};
  switch (sort) {
    case "newest":
    case "modified.time":
      return { sortField: "modified.time", sortType: "desc" };
    case "year":
      return { sortField: "year", sortType: "desc" };
    case "view":
      return { sortField: "_id", sortType: "desc" };
    case "rating":
      return { sortField: "modified.time", sortType: "desc" };
    default:
      return { sortField: sort };
  }
}

function parseFilterInput(query?: FilterQuery | string): FilterQuery {
  if (!query) return {};
  if (typeof query !== "string") return query;
  const sp = new URLSearchParams(query);
  const out: FilterQuery = {};
  const page = Number(sp.get("page"));
  if (Number.isFinite(page) && page > 0) out.page = page;
  const limit = Number(sp.get("limit"));
  if (Number.isFinite(limit) && limit > 0) out.limit = limit;
  const sortAlias = mapSortAlias(sp.get("sort"));
  const sf = sp.get("sort_field") ?? sp.get("sortField") ?? sortAlias.sortField;
  if (sf) out.sortField = sf;
  const st = sp.get("sort_type") ?? sp.get("sortType") ?? sortAlias.sortType;
  if (st) out.sortType = st;
  const sl = sp.get("sort_lang") ?? sp.get("sortLang") ?? sp.get("language");
  if (sl) out.sortLang = sl;
  const country = sp.get("country");
  if (country) out.country = country;
  const category = sp.get("category") ?? sp.get("genre");
  if (category) out.category = category;
  const year = sp.get("year");
  if (year) out.year = year;
  return out;
}

function filterToQueryString(query?: FilterQuery | string): string {
  const q = parseFilterInput(query);
  const sp = new URLSearchParams();
  sp.set("page", String(q.page ?? 1));
  sp.set("limit", String(q.limit ?? 24));
  if (q.sortField) sp.set("sort_field", q.sortField);
  if (q.sortType) sp.set("sort_type", q.sortType);
  if (q.sortLang) sp.set("sort_lang", q.sortLang);
  if (q.country) sp.set("country", q.country);
  if (q.category) sp.set("category", q.category);
  if (q.year) sp.set("year", q.year);
  return sp.toString();
}

// ---------------------------------------------------------------------------
// Network resilience: timeout + retry (exponential backoff) + SWR cache
// ---------------------------------------------------------------------------

const FETCH_TIMEOUT_MS = 12_000;
const FETCH_RETRIES = 2;

/** fetch with an AbortController timeout so we never spin forever. */
async function fetchWithTimeout(url: string, ms = FETCH_TIMEOUT_MS): Promise<Response> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { headers: { Accept: "application/json" }, signal: ctrl.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

async function kkphimFetch(path: string): Promise<RawListResponse> {
  let lastError: unknown = null;
  for (let attempt = 0; attempt <= FETCH_RETRIES; attempt++) {
    try {
      const response = await fetchWithTimeout(`${KKPHIM_API}${path}`);
      if (!response.ok) {
        throw new Error(`KKPhim request failed (${response.status}) for ${path}`);
      }
      const raw = (await response.json()) as RawListResponse;
      writeListCache(path, raw);
      return raw;
    } catch (e) {
      lastError = e;
      // Only retry transient failures; 4xx-style thrown errors won't heal.
      const msg = e instanceof Error ? e.message : String(e);
      if (/failed \(\d{3}\)/.test(msg) && !/failed \(5\d{2}\)/.test(msg)) break;
      if (attempt < FETCH_RETRIES) {
        await new Promise((r) => window.setTimeout(r, 400 * 2 ** attempt));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

// --- Lightweight SWR cache for list endpoints -------------------------------
// Back-navigation (or remount) shows cached data instantly, then silently
// revalidates in the background. Bounded to 40 entries, 10-minute TTL.

interface CacheEntry {
  data: RawListResponse;
  ts: number;
}

const LIST_CACHE = new Map<string, CacheEntry>();
const LIST_CACHE_MAX = 40;
const LIST_CACHE_TTL_MS = 10 * 60_000;

/** Synchronous cache read for stale-while-revalidate UIs. */
export function readListCache(key: string): RawListResponse | null {
  const hit = LIST_CACHE.get(key);
  if (!hit) return null;
  if (Date.now() - hit.ts > LIST_CACHE_TTL_MS) {
    LIST_CACHE.delete(key);
    return null;
  }
  return hit.data;
}

function writeListCache(key: string, data: RawListResponse): void {
  if (LIST_CACHE.size >= LIST_CACHE_MAX) {
    // Drop the oldest entry (Map iterates in insertion order).
    const oldest = LIST_CACHE.keys().next().value;
    if (oldest !== undefined) LIST_CACHE.delete(oldest);
  }
  LIST_CACHE.set(key, { data, ts: Date.now() });
}

// ---------------------------------------------------------------------------
// localStorage helpers (web fallback)
// ---------------------------------------------------------------------------

function readLocal<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, JSON.stringify(value));
}

function defaultSettings(): AppSettings {
  return {
    language: "vi",
    autoNextEpisode: true,
    defaultQuality: "hd",
    playbackSpeed: 1,
    playbackSeekSeconds: DEFAULT_PLAYBACK_SEEK_SECONDS,
    volume: 1,
    savedAccounts: [],
  };
}

// ---------------------------------------------------------------------------
// Movie / catalog commands
// ---------------------------------------------------------------------------

export function getLatestMovies(page: number, limit: number): Promise<MovieListResponse> {
  if (!isTauriRuntime()) {
    return kkphimFetch(`/danh-sach/phim-moi-cap-nhat?page=${page}`).then((raw) =>
      toListResponse(raw, "Phim mới cập nhật"),
    );
  }
  return invoke<MovieListResponse>("get_latest_movies", { page, limit });
}

export function getMovieDetail(slug: string, { fresh = false } = {}): Promise<MovieDetail> {
  if (!isTauriRuntime()) {
    return fetch(`${KKPHIM_API}/phim/${encodeURIComponent(slug)}`, {
      cache: fresh ? "no-store" : "default",
      headers: { Accept: "application/json" },
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`KKPhim detail failed (${response.status})`);
        const raw = (await response.json()) as {
          APP_DOMAIN_CDN_IMAGE?: string;
          movie?: RawMovie;
          episodes?: RawEpisodeServer[];
        };
        if (!raw.movie) throw new Error(`KKPhim detail missing movie for ${slug}`);
        return toDetail(raw.movie, raw.episodes, raw.APP_DOMAIN_CDN_IMAGE);
      });
  }
  return invoke<MovieDetail>("get_movie_detail", { slug });
}

function extractTaxonomyArray(
  data: RawTaxonomy[] | { items?: RawTaxonomy[]; data?: { items?: RawTaxonomy[] } },
): TaxonomyItem[] {
  const arr = Array.isArray(data)
    ? data
    : (data.items ?? data.data?.items ?? []);
  return arr
    .filter((item) => Boolean(item.name && item.slug))
    .map((item) => ({
      id: item._id ?? item.id ?? "",
      name: item.name ?? "",
      slug: item.slug ?? "",
    }));
}

export function getGenres(): Promise<TaxonomyItem[]> {
  if (!isTauriRuntime()) {
    return fetch(`${KKPHIM_API}/the-loai`, { headers: { Accept: "application/json" } })
      .then(async (res) => {
        if (!res.ok) throw new Error(`KKPhim genres failed (${res.status})`);
        const data = (await res.json()) as
          | RawTaxonomy[]
          | { items?: RawTaxonomy[]; data?: { items?: RawTaxonomy[] } };
        return extractTaxonomyArray(data);
      });
  }
  return invoke<TaxonomyItem[]>("get_genres");
}

export function getCountries(): Promise<TaxonomyItem[]> {
  if (!isTauriRuntime()) {
    return fetch(`${KKPHIM_API}/quoc-gia`, { headers: { Accept: "application/json" } })
      .then(async (res) => {
        if (!res.ok) throw new Error(`KKPhim countries failed (${res.status})`);
        const data = (await res.json()) as
          | RawTaxonomy[]
          | { items?: RawTaxonomy[]; data?: { items?: RawTaxonomy[] } };
        return extractTaxonomyArray(data);
      });
  }
  return invoke<TaxonomyItem[]>("get_countries");
}

const FILTER_PATH_MAP: Record<string, string> = {
  genre: "v1/api/the-loai",
  country: "v1/api/quoc-gia",
  list: "v1/api/danh-sach",
  year: "v1/api/nam",
};

export function getMoviesByFilter(
  filterType: string,
  slug: string,
  query?: FilterQuery | string,
): Promise<MovieListResponse> {
  if (!isTauriRuntime()) {
    const prefix = FILTER_PATH_MAP[filterType] ?? "v1/api/danh-sach";
    const qs = filterToQueryString(query);
    return kkphimFetch(`/${prefix}/${encodeURIComponent(slug)}?${qs}`).then((raw) =>
      toListResponse(raw, slug),
    );
  }
  return invoke<MovieListResponse>("get_movies_by_filter", {
    filterType,
    slug,
    query: parseFilterInput(query),
  });
}

export function searchMovies(
  keyword: string,
  query?: FilterQuery | string,
): Promise<MovieListResponse> {
  if (!isTauriRuntime()) {
    const qs = filterToQueryString(query);
    return kkphimFetch(
      `/v1/api/tim-kiem?keyword=${encodeURIComponent(keyword)}&${qs}`,
    ).then((raw) => toListResponse(raw, `Tìm kiếm: ${keyword}`));
  }
  return invoke<MovieListResponse>("search_movies", {
    keyword,
    query: parseFilterInput(query),
  });
}

// HLS master-playlist parsing lives in Rust; there is no web fallback.
export function parseHlsVariants(m3u8Url: string): Promise<HlsVariant[]> {
  return invoke<HlsVariant[]>("parse_hls_variants", { m3u8Url });
}

export function clearApiCache(): Promise<void> {
  if (!isTauriRuntime()) return Promise.resolve();
  return invoke<void>("clear_api_cache");
}

// ---------------------------------------------------------------------------
// Local store commands (SQLite in Tauri, localStorage in web)
// ---------------------------------------------------------------------------

export function listFavorites(): Promise<LocalFavorite[]> {
  if (!isTauriRuntime()) {
    return Promise.resolve(readLocal<LocalFavorite[]>(LS_FAVORITES, []));
  }
  return invoke<LocalFavorite[]>("list_favorites");
}

export async function toggleFavorite(favorite: LocalFavorite): Promise<LocalFavorite[]> {
  if (!isTauriRuntime()) {
    const current = readLocal<LocalFavorite[]>(LS_FAVORITES, []);
    const exists = current.some((item) => item.slug === favorite.slug);
    const next = exists
      ? current.filter((item) => item.slug !== favorite.slug)
      : [favorite, ...current];
    writeLocal(LS_FAVORITES, next);
    return next;
  }
  await invoke<boolean>("toggle_favorite", { favorite });
  return invoke<LocalFavorite[]>("list_favorites");
}

export async function removeFavorites(slugs: string[]): Promise<LocalFavorite[]> {
  if (!isTauriRuntime()) {
    const next = readLocal<LocalFavorite[]>(LS_FAVORITES, []).filter(
      (item) => !slugs.includes(item.slug),
    );
    writeLocal(LS_FAVORITES, next);
    return next;
  }
  await invoke<number>("remove_favorites", { slugs });
  return invoke<LocalFavorite[]>("list_favorites");
}

export function listWatchHistory(limit: number | null): Promise<LocalWatchHistory[]> {
  if (!isTauriRuntime()) {
    const all = readLocal<LocalWatchHistory[]>(LS_HISTORY, []);
    return Promise.resolve(limit && limit > 0 ? all.slice(0, limit) : all);
  }
  return invoke<LocalWatchHistory[]>("list_watch_history", { limit });
}

export async function upsertWatchHistory(entry: LocalWatchHistory): Promise<LocalWatchHistory[]> {
  if (!isTauriRuntime()) {
    const current = readLocal<LocalWatchHistory[]>(LS_HISTORY, []).filter(
      (item) => item.slug !== entry.slug,
    );
    const next = [entry, ...current];
    writeLocal(LS_HISTORY, next);
    return next;
  }
  await invoke<void>("upsert_watch_history", { entry });
  return invoke<LocalWatchHistory[]>("list_watch_history", { limit: 100 });
}

export async function removeWatchHistory(slug: string): Promise<LocalWatchHistory[]> {
  if (!isTauriRuntime()) {
    const next = readLocal<LocalWatchHistory[]>(LS_HISTORY, []).filter(
      (item) => item.slug !== slug,
    );
    writeLocal(LS_HISTORY, next);
    return next;
  }
  await invoke<void>("remove_watch_history", { slug });
  return invoke<LocalWatchHistory[]>("list_watch_history", { limit: 100 });
}

export function clearWatchHistory(): Promise<void> {
  if (!isTauriRuntime()) {
    writeLocal(LS_HISTORY, []);
    return Promise.resolve();
  }
  return invoke<void>("clear_watch_history");
}

export function listSearchHistory(limit: number | null): Promise<LocalSearchHistoryItem[]> {
  if (!isTauriRuntime()) {
    const all = readLocal<LocalSearchHistoryItem[]>(LS_SEARCH, []);
    return Promise.resolve(limit && limit > 0 ? all.slice(0, limit) : all);
  }
  return invoke<LocalSearchHistoryItem[]>("list_search_history", { limit });
}

export async function addSearchHistory(keyword: string): Promise<LocalSearchHistoryItem[]> {
  if (!isTauriRuntime()) {
    const current = readLocal<LocalSearchHistoryItem[]>(LS_SEARCH, []).filter(
      (item) => item.keyword !== keyword,
    );
    const next = [{ keyword, searchedAt: Date.now() }, ...current];
    writeLocal(LS_SEARCH, next);
    return next;
  }
  await invoke<void>("add_search_history", { keyword });
  return invoke<LocalSearchHistoryItem[]>("list_search_history", { limit: 30 });
}

export async function removeSearchHistory(keyword: string): Promise<LocalSearchHistoryItem[]> {
  if (!isTauriRuntime()) {
    const next = readLocal<LocalSearchHistoryItem[]>(LS_SEARCH, []).filter(
      (item) => item.keyword !== keyword,
    );
    writeLocal(LS_SEARCH, next);
    return next;
  }
  await invoke<void>("remove_search_history", { keyword });
  return invoke<LocalSearchHistoryItem[]>("list_search_history", { limit: 30 });
}

export function clearSearchHistory(): Promise<void> {
  if (!isTauriRuntime()) {
    writeLocal(LS_SEARCH, []);
    return Promise.resolve();
  }
  return invoke<void>("clear_search_history");
}

// ---------------------------------------------------------------------------
// Settings / storage / platform
// ---------------------------------------------------------------------------

export async function getSettings(): Promise<AppSettings> {
  const stored = isTauriRuntime()
    ? await invoke<Partial<AppSettings> | null>("get_settings")
    : readLocal<Partial<AppSettings> | null>(LS_SETTINGS, null);
  return {
    ...defaultSettings(),
    ...stored,
    playbackSeekSeconds: normalizePlaybackSeekSeconds(stored?.playbackSeekSeconds),
  };
}

export function saveSettings(settings: AppSettings): Promise<void> {
  const normalized = {
    ...settings,
    playbackSeekSeconds: normalizePlaybackSeekSeconds(settings.playbackSeekSeconds),
  };
  if (!isTauriRuntime()) {
    writeLocal(LS_SETTINGS, normalized);
    return Promise.resolve();
  }
  return invoke<void>("save_settings", { settings: normalized });
}

export function getStorageStats(): Promise<StorageStats> {
  if (!isTauriRuntime()) {
    const favorites = readLocal<LocalFavorite[]>(LS_FAVORITES, []);
    const history = readLocal<LocalWatchHistory[]>(LS_HISTORY, []);
    const search = readLocal<LocalSearchHistoryItem[]>(LS_SEARCH, []);
    const bytes =
      (window.localStorage.getItem(LS_FAVORITES) ?? "").length +
      (window.localStorage.getItem(LS_HISTORY) ?? "").length +
      (window.localStorage.getItem(LS_SEARCH) ?? "").length +
      (window.localStorage.getItem(LS_SETTINGS) ?? "").length;
    return Promise.resolve({
      dbSizeBytes: bytes,
      memoryCacheEntries: 0,
      favoritesCount: favorites.length,
      historyCount: history.length,
      searchHistoryCount: search.length,
    });
  }
  return invoke<StorageStats>("get_storage_stats");
}

export function startOAuthListener(): Promise<string> {
  if (!isTauriRuntime()) return Promise.resolve("");
  return invoke<string>("start_oauth_listener");
}

export function getPlatformInfo(): Promise<PlatformInfo> {
  if (!isTauriRuntime()) {
    const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
    let os = "macos";
    if (/Windows/i.test(ua)) os = "windows";
    else if (/Linux|X11/i.test(ua)) os = "linux";
    else if (/Mac/i.test(ua)) os = "macos";
    return Promise.resolve({ os, arch: "", version: "" });
  }
  return invoke<PlatformInfo>("get_platform_info");
}

// ---------------------------------------------------------------------------
// External links & window controls
// ---------------------------------------------------------------------------

export async function openExternalUrl(url: string): Promise<void> {
  if (isTauriRuntime()) {
    await openUrl(url);
    return;
  }
  if (url.startsWith("mailto:")) {
    window.location.href = url;
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

export async function windowMinimize(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().minimize();
}

export async function windowToggleMaximize(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().toggleMaximize();
}

export async function windowClose(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().close();
}

export async function windowIsMaximized(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  return getCurrentWindow().isMaximized();
}

export async function windowToggleFullscreen(): Promise<void> {
  if (!isTauriRuntime()) return;
  const win = getCurrentWindow();
  if (await win.isFullscreen()) {
    await win.setFullscreen(false);
  } else {
    await win.setFullscreen(true);
  }
}