import type { PlaybackSeekSeconds } from "../utils/playbackSeek";

// Domain types mirroring the Rust `camelCase` structs in src-tauri/src/models.rs,
// plus the Supabase-side domain types used by the web/desktop data layer.

// ---------------------------------------------------------------------------
// KKPhim API / Tauri models (serde rename_all = "camelCase")
// ---------------------------------------------------------------------------

export interface TaxonomyItem {
  id: string;
  name: string;
  slug: string;
}

export interface MovieSummary {
  id: string;
  name: string;
  slug: string;
  originName: string;
  posterUrl: string;
  thumbUrl: string;
  year: number | null;
  quality: string;
  lang: string;
  episodeCurrent: string;
  time: string;
  movieType: string;
  tmdbRating: number | null;
  imdbRating?: number | null;
  category: TaxonomyItem[];
  country: TaxonomyItem[];
  /** Optional short synopsis when the feed provides one (hero banner). */
  content?: string;
}

export interface Pagination {
  totalItems: number;
  totalItemsPerPage: number;
  currentPage: number;
  totalPages: number;
}

export interface MovieListResponse {
  titlePage: string;
  items: MovieSummary[];
  pagination: Pagination;
}

export interface EpisodeItem {
  name: string;
  slug: string;
  filename: string;
  linkEmbed: string;
  linkM3u8: string;
}

export interface EpisodeServer {
  serverName: string;
  serverData: EpisodeItem[];
}

export interface MovieDetail {
  id: string;
  name: string;
  slug: string;
  originName: string;
  content: string;
  movieType: string;
  status: string;
  posterUrl: string;
  thumbUrl: string;
  trailerUrl: string;
  time: string;
  episodeCurrent: string;
  episodeTotal: string;
  quality: string;
  lang: string;
  year: number | null;
  view: number;
  actor: string[];
  director: string[];
  category: TaxonomyItem[];
  country: TaxonomyItem[];
  tmdbRating: number | null;
  imdbRating?: number | null;
  imdbId: string | null;
  episodes: EpisodeServer[];
}

export interface FilterQuery {
  page?: number;
  limit?: number;
  sortField?: string;
  sortType?: string;
  sortLang?: string;
  country?: string;
  category?: string;
  year?: string;
}

export interface HlsVariant {
  label: string;
  url: string;
  resolution: string | null;
  height: number;
  bandwidth: number;
}

// ---------------------------------------------------------------------------
// Local storage models (SQLite via Tauri, localStorage in web fallback)
// ---------------------------------------------------------------------------

export interface LocalFavorite {
  slug: string;
  name: string;
  originName: string;
  posterUrl: string;
  thumbUrl: string;
  episodeCurrent: string;
  quality: string;
  lang: string;
  year: number | null;
  rating: number | null;
  addedAt: number;
}

export interface LocalWatchHistory {
  slug: string;
  name: string;
  originName: string;
  posterUrl: string;
  thumbUrl: string;
  episodeCurrent: string;
  quality: string;
  lang: string;
  year: number | null;
  movieType: string;
  positionMs: number;
  durationMs: number;
  lastServerIndex: number;
  lastEpisodeIndex: number;
  lastEpisodeName: string;
  lastEpisodeLink: string;
  lastServerName: string;
  watchedAt: number;
}

export interface LocalSearchHistoryItem {
  keyword: string;
  searchedAt: number;
}

export interface SavedAccount {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  lastUsedAt: number;
}

export interface AppSettings {
  language: string;
  autoNextEpisode: boolean;
  defaultQuality: string;
  playbackSpeed: number;
  playbackSeekSeconds: PlaybackSeekSeconds;
  volume: number;
  savedAccounts: SavedAccount[];
}

export interface StorageStats {
  dbSizeBytes: number;
  memoryCacheEntries: number;
  favoritesCount: number;
  historyCount: number;
  searchHistoryCount: number;
}

export interface PlatformInfo {
  os: string;
  arch: string;
  version: string;
}

// ---------------------------------------------------------------------------
// Supabase domain types
// ---------------------------------------------------------------------------

/** Lightweight auth user exposed to the UI layer. */
export interface AuthUser {
  id: string;
  email: string | null;
  displayName: string;
  avatarUrl: string | null;
}

/** Row of the `profiles` table. */
export interface UserProfile {
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  coverUrl: string | null;
  bio: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Row of the `movie_comments` table (with joined author profile). */
export interface MovieComment {
  id: string;
  movieSlug: string;
  userId: string;
  parentCommentId: string | null;
  replyToUserId?: string | null;
  replyToCommentId?: string | null;
  content: string;
  gifUrl?: string | null;
  likeCount: number;
  replyCount: number;
  createdAt: string;
  author?: Pick<UserProfile, "id" | "username" | "displayName" | "avatarUrl"> | null;
  replyToAuthor?: Pick<UserProfile, "id" | "displayName"> | null;
}

/** Row of the `comment_notifications` table. */
export interface CommentNotification {
  id: string;
  userId: string;
  actorId: string | null;
  commentId: string | null;
  movieSlug: string;
  kind: "reply" | "like" | "mention";
  message: string;
  read: boolean;
  createdAt: string;
}

/** Row of the `movie_engagement` table. */
export interface MovieEngagement {
  movieSlug: string;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  updatedAt: string;
}