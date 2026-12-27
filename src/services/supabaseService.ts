// Supabase cloud layer: Google-only OAuth (loopback listener in Tauri,
// standard redirect flow on web) plus CRUD/RPC helpers aligned with the live
// `public` PostgreSQL schema (`profiles`, `user_favorites`, `user_watch_history`,
// `movie_comments`, `comment_reactions`, `comment_reports`,
// `comment_notifications`, `movie_engagement`).

/// <reference types="vite/client" />

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { listen } from "@tauri-apps/api/event";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";

import type {
  CommentNotification,
  LocalFavorite,
  LocalWatchHistory,
  MovieComment,
  MovieEngagement,
  UserProfile,
} from "../types/movie";
import { getTrustedCommentGifUrl } from "../utils/commentGif";
import { isTauriRuntime, openExternalUrl, startOAuthListener } from "./tauriApi";

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL ?? "").trim();
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim();

export const isSupabaseConfigured = SUPABASE_URL !== "" && SUPABASE_ANON_KEY !== "";

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: !isTauriRuntime(),
      },
    })
  : null;

/** Payload emitted by the Rust OAuth listener after the loopback redirect. */
interface OAuthCallbackPayload {
  code?: string | null;
  accessToken?: string | null;
  refreshToken?: string | null;
  error?: string | null;
  errorDescription?: string | null;
}

// ---------------------------------------------------------------------------
// Auth — Google only
// ---------------------------------------------------------------------------

let desktopGoogleLogin: Promise<boolean> | null = null;

async function finishDesktopGoogleLogin(client: SupabaseClient, queryParams?: Record<string, string>) {
  let receive!: (payload: OAuthCallbackPayload) => void;
  const callback = new Promise<OAuthCallbackPayload>((resolve) => { receive = resolve; });
  const unlisten = await listen<OAuthCallbackPayload>("oauth-callback", (event) => receive(event.payload));
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const redirectTo = await startOAuthListener();
    const { data, error } = await client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo, skipBrowserRedirect: true, queryParams },
    });
    if (error || !data.url) throw new Error("Không mở được đăng nhập Google. Vui lòng thử lại.");
    await openExternalUrl(data.url);

    const payload = await Promise.race([callback, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Đã hết thời gian đăng nhập. Vui lòng thử lại.")), 180_000);
    })]);
    if (payload.error) throw new Error("Đăng nhập Google đã bị hủy hoặc thất bại. Vui lòng thử lại.");

    const result = payload.code
      ? await client.auth.exchangeCodeForSession(payload.code)
      : payload.accessToken && payload.refreshToken
        ? await client.auth.setSession({ access_token: payload.accessToken, refresh_token: payload.refreshToken })
        : null;
    if (!result?.data.session?.user || result.error) {
      throw new Error("Rust Movie chưa nhận được phiên đăng nhập. Vui lòng thử lại.");
    }
    return true;
  } finally {
    clearTimeout(timer);
    unlisten();
  }
}

// true means the desktop app now holds a verified session; web completes after redirect.
export async function signInWithGoogle(forceAccountPicker = false): Promise<boolean> {
  if (!supabase) throw new Error("Rust Movie chưa cấu hình đăng nhập Google.");
  const queryParams = forceAccountPicker ? { prompt: "select_account" } : undefined;

  if (isTauriRuntime()) {
    desktopGoogleLogin ??= finishDesktopGoogleLogin(supabase, queryParams).finally(() => { desktopGoogleLogin = null; });
    return desktopGoogleLogin;
  }

  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: typeof window !== "undefined" ? window.location.origin : undefined,
      queryParams,
    },
  });
  if (error) throw error;
  return false;
}

export async function signOut(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function getCurrentSession(): Promise<Session | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

export function onAuthStateChange(
  cb: (event: AuthChangeEvent, session: Session | null) => void,
): () => void {
  if (!supabase) return () => undefined;
  const { data } = supabase.auth.onAuthStateChange(cb);
  return () => data.subscription.unsubscribe();
}

// ---------------------------------------------------------------------------
// Profile (`profiles`: id, display_name, avatar_url, cover_url, created_at, updated_at)
// ---------------------------------------------------------------------------

interface RawProfileRow {
  id: string;
  display_name?: string | null;
  avatar_url?: string | null;
  cover_url?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

function toUserProfile(row: RawProfileRow): UserProfile {
  return {
    id: row.id,
    username: null,
    displayName: row.display_name ?? null,
    avatarUrl: row.avatar_url ?? null,
    coverUrl: row.cover_url ?? null,
    bio: null,
    createdAt: row.created_at ?? "",
    updatedAt: row.updated_at ?? "",
  };
}

export async function fetchProfile(userId: string): Promise<UserProfile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name, avatar_url, cover_url, created_at, updated_at")
    .eq("id", userId)
    .maybeSingle();
  if (error) {
    console.warn("[supabase] fetchProfile failed:", error.message, error.code);
    return null;
  }
  return data ? toUserProfile(data as RawProfileRow) : null;
}

export async function updateProfile(
  userId: string,
  patch: Partial<Pick<UserProfile, "displayName" | "avatarUrl" | "coverUrl">>,
): Promise<UserProfile | null> {
  if (!supabase) return null;
  const dbPatch: Record<string, unknown> = {
    id: userId,
    updated_at: new Date().toISOString(),
  };
  if (patch.displayName !== undefined) dbPatch.display_name = patch.displayName;
  if (patch.avatarUrl !== undefined) dbPatch.avatar_url = patch.avatarUrl;
  if (patch.coverUrl !== undefined) dbPatch.cover_url = patch.coverUrl;

  const { data, error } = await supabase
    .from("profiles")
    .upsert(dbPatch, { onConflict: "id" })
    .select("id, display_name, avatar_url, cover_url, created_at, updated_at")
    .maybeSingle();
  if (error) {
    console.warn("[supabase] updateProfile failed:", error.message);
    return null;
  }
  return data ? toUserProfile(data as RawProfileRow) : null;
}

export async function uploadProfileImage(
  bucket: string,
  userId: string,
  file: File,
): Promise<string | null> {
  if (!supabase) return null;
  const ext = file.name.split(".").pop() ?? "jpg";
  const path = `${userId}/${bucket}-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    upsert: true,
    contentType: file.type,
  });
  if (error) {
    console.warn("[supabase] uploadProfileImage failed:", error.message);
    return null;
  }
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  const publicUrl = data.publicUrl;
  await updateProfile(
    userId,
    bucket === "avatars" ? { avatarUrl: publicUrl } : { coverUrl: publicUrl },
  );
  return publicUrl;
}

// ---------------------------------------------------------------------------
// Cloud favorites (`user_favorites`) & watch history (`user_watch_history`)
// ---------------------------------------------------------------------------

interface RawFavoriteRow {
  movie_slug?: string;
  name?: string;
  origin_name?: string;
  poster_url?: string;
  thumb_url?: string;
  episode_current?: string;
  quality?: string;
  lang?: string;
  year?: number | null;
  rating?: number | null;
  added_at?: string;
}

function toLocalFavoriteFromRow(row: RawFavoriteRow): LocalFavorite {
  return {
    slug: row.movie_slug ?? "",
    name: row.name ?? row.movie_slug ?? "",
    originName: row.origin_name ?? "",
    posterUrl: row.poster_url ?? "",
    thumbUrl: row.thumb_url ?? "",
    episodeCurrent: row.episode_current ?? "",
    quality: row.quality ?? "",
    lang: row.lang ?? "",
    year: row.year ?? null,
    rating: row.rating ?? null,
    addedAt: row.added_at ? Date.parse(row.added_at) || Date.now() : Date.now(),
  };
}

export async function fetchCloudFavorites(userId: string): Promise<LocalFavorite[]> {
  if (!supabase) throw new Error("Chưa cấu hình lưu trữ tài khoản.");
  const { data, error } = await supabase
    .from("user_favorites")
    .select("*")
    .eq("user_id", userId)
    .order("added_at", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as RawFavoriteRow[])
    .filter((r) => Boolean(r.movie_slug))
    .map(toLocalFavoriteFromRow);
}

export async function syncCloudFavorite(
  userId: string,
  fav: LocalFavorite,
  isAdding: boolean,
): Promise<void> {
  if (!supabase) throw new Error("Chưa cấu hình lưu trữ tài khoản.");
  if (!isAdding) {
    const { error } = await supabase
      .from("user_favorites")
      .delete()
      .eq("user_id", userId)
      .eq("movie_slug", fav.slug);
    if (error) throw error;
    return;
  }
  const { error } = await supabase.from("user_favorites").upsert(
    {
      user_id: userId,
      movie_slug: fav.slug,
      name: fav.name,
      origin_name: fav.originName,
      poster_url: fav.posterUrl,
      thumb_url: fav.thumbUrl,
      episode_current: fav.episodeCurrent,
      quality: fav.quality,
      lang: fav.lang,
      year: fav.year ?? 0,
      rating: fav.rating,
      added_at: new Date(fav.addedAt || Date.now()).toISOString(),
    },
    { onConflict: "user_id,movie_slug" },
  );
  if (error) throw error;
}

interface RawHistoryRow {
  movie_slug?: string;
  name?: string;
  origin_name?: string;
  poster_url?: string;
  thumb_url?: string;
  episode_current?: string;
  quality?: string;
  lang?: string;
  year?: number | null;
  movie_type?: string;
  position_ms?: number;
  duration_ms?: number;
  last_server_index?: number;
  last_episode_index?: number;
  last_episode_name?: string;
  last_episode_link?: string;
  last_server_name?: string;
  watched_at?: string | number | null;
  updated_at?: string | null;
}

function toLocalHistoryFromRow(row: RawHistoryRow): LocalWatchHistory {
  const rawWatched = row.watched_at ?? row.updated_at;
  const watchedAt =
    typeof rawWatched === "number"
      ? rawWatched
      : rawWatched
        ? Date.parse(rawWatched) || Date.now()
        : Date.now();
  return {
    slug: row.movie_slug ?? "",
    name: row.name ?? row.movie_slug ?? "",
    originName: row.origin_name ?? "",
    posterUrl: row.poster_url ?? "",
    thumbUrl: row.thumb_url ?? "",
    episodeCurrent: row.episode_current ?? "",
    quality: row.quality ?? "",
    lang: row.lang ?? "",
    year: row.year ?? null,
    movieType: row.movie_type ?? "",
    positionMs: row.position_ms ?? 0,
    durationMs: row.duration_ms ?? 0,
    lastServerIndex: row.last_server_index ?? 0,
    lastEpisodeIndex: row.last_episode_index ?? 0,
    lastEpisodeName: row.last_episode_name ?? "",
    lastEpisodeLink: row.last_episode_link ?? "",
    lastServerName: row.last_server_name ?? "",
    watchedAt,
  };
}

export async function fetchCloudWatchHistory(
  userId: string,
  limit: number | null,
): Promise<LocalWatchHistory[]> {
  if (!supabase) throw new Error("Chưa cấu hình lưu trữ tài khoản.");
  let query = supabase
    .from("user_watch_history")
    .select("*")
    .eq("user_id", userId)
    .order("watched_at", { ascending: false });
  if (limit && limit > 0) query = query.limit(limit);
  const { data, error } = await query;
  if (error) throw error;
  return ((data ?? []) as RawHistoryRow[])
    .filter((r) => Boolean(r.movie_slug))
    .map(toLocalHistoryFromRow);
}

export async function fetchCloudWatchProgress(userId: string, slug: string): Promise<LocalWatchHistory | undefined> {
  if (!supabase) throw new Error("Chưa cấu hình lưu trữ tài khoản.");
  const { data, error } = await supabase.from("user_watch_history").select("*").eq("user_id", userId).eq("movie_slug", slug).maybeSingle();
  if (error) throw error;
  return data ? toLocalHistoryFromRow(data as RawHistoryRow) : undefined;
}

export async function upsertCloudWatchHistory(
  userId: string,
  entry: LocalWatchHistory,
): Promise<void> {
  if (!supabase) throw new Error("Chưa cấu hình lưu trữ tài khoản.");
  const { error } = await supabase.from("user_watch_history").upsert(
    {
      user_id: userId,
      movie_slug: entry.slug,
      name: entry.name,
      origin_name: entry.originName,
      poster_url: entry.posterUrl,
      thumb_url: entry.thumbUrl,
      episode_current: entry.episodeCurrent,
      quality: entry.quality,
      lang: entry.lang,
      year: entry.year ?? 0,
      movie_type: entry.movieType,
      position_ms: entry.positionMs,
      duration_ms: entry.durationMs || 0,
      last_server_index: entry.lastServerIndex,
      last_episode_index: entry.lastEpisodeIndex,
      last_episode_name: entry.lastEpisodeName,
      last_episode_link: entry.lastEpisodeLink,
      last_server_name: entry.lastServerName,
      watched_at: new Date(entry.watchedAt || Date.now()).toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,movie_slug" },
  );
  if (error) throw error;
}

export async function removeCloudWatchHistory(userId: string, slug: string): Promise<void> {
  if (!supabase) throw new Error("Chưa cấu hình lưu trữ tài khoản.");
  const { error } = await supabase
    .from("user_watch_history")
    .delete()
    .eq("user_id", userId)
    .eq("movie_slug", slug);
  if (error) throw error;
}


export async function removeCloudFavorites(userId: string, slugs: string[]): Promise<void> {
  if (!supabase) throw new Error("Chưa cấu hình lưu trữ tài khoản.");
  if (!slugs.length) return;
  const { error } = await supabase.from("user_favorites").delete().eq("user_id", userId).in("movie_slug", slugs);
  if (error) throw error;
}

export async function clearCloudWatchHistory(userId: string): Promise<void> {
  if (!supabase) throw new Error("Chưa cấu hình lưu trữ tài khoản.");
  const { error } = await supabase.from("user_watch_history").delete().eq("user_id", userId);
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Comments (`movie_comments`, `comment_reactions`, `comment_reports`)
// ---------------------------------------------------------------------------

interface RawCommentRow {
  id: string;
  movie_slug: string;
  user_id: string;
  parent_id: string | null;
  reply_to_user_id?: string | null;
  reply_to_comment_id?: string | null;
  body: string;
  gif_url?: string | null;
  created_at: string;
  children?: { count: number }[];
  likes?: { count: number }[];
  author?:
    | { id: string; display_name?: string | null; avatar_url?: string | null }
    | { id: string; display_name?: string | null; avatar_url?: string | null }[]
    | null;
  replyToAuthor?:
    | { id: string; display_name?: string | null }
    | { id: string; display_name?: string | null }[]
    | null;
}

export type ThreadComment = MovieComment & { viewerLiked?: boolean };

function toComment(row: RawCommentRow): ThreadComment {
  const rawAuthor = Array.isArray(row.author)
    ? (row.author[0] ?? null)
    : (row.author ?? null);
  const rawReplyTo = Array.isArray(row.replyToAuthor)
    ? (row.replyToAuthor[0] ?? null)
    : (row.replyToAuthor ?? null);
  return {
    id: row.id,
    movieSlug: row.movie_slug,
    userId: row.user_id,
    parentCommentId: row.parent_id,
    replyToUserId: row.reply_to_user_id ?? null,
    replyToCommentId: row.reply_to_comment_id ?? null,
    content: row.body,
    gifUrl: getTrustedCommentGifUrl(row.gif_url),
    likeCount: row.likes?.[0]?.count ?? 0,
    replyCount: row.children?.[0]?.count ?? 0,
    createdAt: row.created_at,
    author: rawAuthor
      ? {
          id: rawAuthor.id,
          username: null,
          displayName: rawAuthor.display_name ?? null,
          avatarUrl: rawAuthor.avatar_url ?? null,
        }
      : null,
    replyToAuthor: rawReplyTo
      ? {
          id: rawReplyTo.id,
          displayName: rawReplyTo.display_name ?? null,
        }
      : null,
  };
}

const COMMENT_SELECT =
  "id, movie_slug, user_id, parent_id, reply_to_user_id, reply_to_comment_id, body, created_at, author:profiles!movie_comments_user_id_fkey(id, display_name, avatar_url), replyToAuthor:profiles!movie_comments_reply_to_user_id_fkey(id, display_name)";

const COMMENT_GIF_UNAVAILABLE_MS = 60_000;
let skipCommentGifUntil = 0;
function missingCommentGifColumn(error: { code?: string; message?: string } | null) {
  return !!error && (error.code === "42703" || error.code === "PGRST204") && /\bgif_url\b/i.test(error.message ?? "");
}

export interface CommentPage { items: ThreadComment[]; hasMore: boolean; cursor?: ThreadComment; total?: number }

export async function fetchCommentPage(
  movieSlug: string,
  { rootId, cursor, viewerId }: { rootId?: string; cursor?: ThreadComment; viewerId?: string } = {},
): Promise<CommentPage> {
  if (!supabase) return { items: [], hasMore: false };
  const limit = rootId ? 10 : 20;
  const direction = rootId ? "gt" : "lt";
  const queryPage = (withGif: boolean) => {
    const columns = COMMENT_SELECT + (withGif ? ",gif_url" : "") +
      ",likes:comment_reactions(count)" + (rootId ? "" : ",children:movie_comments!parent_id(count)");
    let query = supabase!.from("movie_comments").select(columns, !rootId && !cursor ? { count: "exact" } : undefined).eq("movie_slug", movieSlug)
      .is("deleted_at", null).eq("likes.reaction", 1)
      .order("created_at", { ascending: !!rootId }).order("id", { ascending: !!rootId })
      .limit(limit + 1);
    query = rootId ? query.eq("parent_id", rootId) : query.is("parent_id", null).is("children.deleted_at", null);
    if (cursor) {
      query = query.or(`created_at.${direction}.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.${direction}.${cursor.id})`);
    }
    return query;
  };
  const withGif = Date.now() >= skipCommentGifUntil;
  let { data, error, count } = await queryPage(withGif);
  if (withGif && missingCommentGifColumn(error)) {
    skipCommentGifUntil = Date.now() + COMMENT_GIF_UNAVAILABLE_MS;
    ({ data, error, count } = await queryPage(false));
  }
  if (error) throw new Error("Không tải được bình luận.");
  const rows = ((data ?? []) as unknown as RawCommentRow[]);
  const items = rows.slice(0, limit).map(toComment);
  if (viewerId && items.length) {
    const mine = await supabase.from("comment_reactions").select("comment_id")
      .eq("user_id", viewerId).eq("reaction", 1).in("comment_id", items.map(({ id }) => id)).limit(items.length);
    if (!mine.error) {
      const liked = new Set((mine.data ?? []).map(({ comment_id }) => comment_id));
      for (const item of items) item.viewerLiked = liked.has(item.id);
    }
  }
  return { items, hasMore: rows.length > limit, cursor: items.at(-1), total: count ?? undefined };
}

export async function postComment(
  movieSlug: string,
  userId: string,
  content: string,
  parentCommentId: string | null = null,
  replyTo?: { userId: string; commentId: string } | null,
  gifUrl?: string,
): Promise<MovieComment | null> {
  if (!supabase) return null;
  const gif = getTrustedCommentGifUrl(gifUrl);
  if (gifUrl != null && !gif) throw new Error("Ảnh GIF không phải liên kết GIPHY hợp lệ.");
  if (!content.trim() && !gif) throw new Error("Nhập bình luận hoặc chọn một GIF.");
  const { data, error } = await supabase
    .from("movie_comments")
    .insert({
      movie_slug: movieSlug,
      user_id: userId,
      parent_id: parentCommentId,
      reply_to_user_id: replyTo?.userId ?? null,
      reply_to_comment_id: replyTo?.commentId ?? null,
      body: content,
      ...(gif ? { gif_url: gif } : {}),
    })
    .select(gif ? `${COMMENT_SELECT},gif_url` : COMMENT_SELECT)
    .single();
  if (error || !data) {
    if (gif && missingCommentGifColumn(error)) {
      throw new Error("Máy chủ chưa hỗ trợ gửi GIF trong bình luận.");
    }
    if (gif && error?.code === "42501") {
      throw new Error("Chưa có quyền gửi bình luận kèm GIF. Anh thử tải lại hoặc gửi bình luận chỉ có chữ.");
    }
    if (gif && !content.trim() && error?.code === "23514") {
      throw new Error("Máy chủ chưa cho phép bình luận chỉ có GIF. Hãy thêm một lời nhắn.");
    }
    console.warn("[supabase] postComment failed:", error?.message);
    throw new Error(error?.message ?? "Không gửi được bình luận");
  }
  if (gif) skipCommentGifUntil = 0;
  return toComment(data as unknown as RawCommentRow);
}

export async function deleteComment(commentId: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase
    .from("movie_comments")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", commentId);
  return !error;
}

export async function setCommentLiked(commentId: string, userId: string, liked: boolean): Promise<void> {
  if (!supabase) throw new Error("Bình luận chưa được kết nối.");
  if (liked) {
    const { error } = await supabase.from("comment_reactions").insert({ comment_id: commentId, user_id: userId, reaction: 1 });
    // Another tab may already have sent the same like.
    if (error && error.code !== "23505") throw new Error("Không lưu được lượt thích bình luận.");
  } else {
    const { error } = await supabase.from("comment_reactions").delete()
      .eq("comment_id", commentId).eq("user_id", userId).eq("reaction", 1);
    if (error) throw new Error("Không bỏ thích được bình luận.");
  }
}

export async function reportComment(
  commentId: string,
  userId: string,
  reason: string,
): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from("comment_reports").insert({
    comment_id: commentId,
    user_id: userId,
    reason,
  });
  return !error;
}

// ---------------------------------------------------------------------------
// Engagement & notifications
// ---------------------------------------------------------------------------

export async function recordMovieView(movieSlug: string): Promise<void> {
  if (!supabase) return;
  await supabase.rpc("record_movie_view", { p_movie_slug: movieSlug });
}

export async function fetchTopEngagement(limit = 20): Promise<MovieEngagement[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("movie_engagement")
    .select("movie_slug, view_count, like_count, updated_at")
    .order("view_count", { ascending: false })
    .limit(limit);
  if (error) return [];
  return (data ?? []).map((row) => ({
    movieSlug: (row as { movie_slug: string }).movie_slug,
    viewCount: (row as { view_count?: number }).view_count ?? 0,
    likeCount: (row as { like_count?: number }).like_count ?? 0,
    commentCount: 0,
    updatedAt: (row as { updated_at?: string }).updated_at ?? "",
  }));
}

interface RawNotificationRow {
  id: string;
  recipient_id?: string;
  actor_id?: string | null;
  comment_id?: string | null;
  movie_slug?: string;
  type?: "comment_reply" | "comment_reaction";
  actor_name?: string;
  body_preview?: string;
  read_at?: string | null;
  created_at?: string;
}

export async function fetchNotifications(userId: string): Promise<CommentNotification[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("comment_notifications")
    .select("*")
    .eq("recipient_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) {
    console.warn("[supabase] fetchNotifications failed:", error.message);
    return [];
  }
  return ((data ?? []) as RawNotificationRow[]).map((n) => ({
    id: n.id,
    userId: n.recipient_id ?? userId,
    actorId: n.actor_id ?? null,
    commentId: n.comment_id ?? null,
    movieSlug: n.movie_slug ?? "",
    kind: n.type === "comment_reaction" ? "like" : "reply",
    message: n.actor_name
      ? `${n.actor_name}: ${n.body_preview ?? ""}`.trim()
      : (n.body_preview ?? ""),
    read: Boolean(n.read_at),
    createdAt: n.created_at ?? "",
  }));
}

export async function markNotificationsRead(userId: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase
    .from("comment_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", userId)
    .is("read_at", null);
  return !error;
}

// ---------------------------------------------------------------------------
// Realtime WebSocket subscriptions (Supabase Realtime postgres_changes)

let realtimeChannelSeq = 0;
// ---------------------------------------------------------------------------

export function subscribeMovieComments(
  movieSlug: string,
  onChange: (payload: { eventType: string; parentId: string | null; id?: string; deleted: boolean }) => void,
): () => void {
  if (!supabase) return () => undefined;
  const client = supabase;
  // Unique channel name per subscription: supabase returns the *existing*
  // channel for a duplicate name, and calling .on() on an already-subscribed
  // channel throws "cannot add postgres_changes callbacks after subscribe()".
  const channel = client
    .channel(`movie_comments:${movieSlug}:${++realtimeChannelSeq}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "movie_comments",
        filter: `movie_slug=eq.${movieSlug}`,
      },
      (payload) => {
        const rec = (payload.eventType === "DELETE" ? payload.old : payload.new) as
          { id?: string; parent_id?: string | null; deleted_at?: string | null } | undefined;
        onChange({
          eventType: payload.eventType,
          parentId: rec?.parent_id ?? null,
          id: rec?.id,
          deleted: payload.eventType === "DELETE" || Boolean(rec?.deleted_at),
        });
      },
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

export function subscribeNotifications(
  userId: string,
  onInsert: (notification: CommentNotification) => void,
): () => void {
  if (!supabase) return () => undefined;
  const client = supabase;
  // Unique channel name per subscription (see subscribeMovieComments).
  const channel = client
    .channel(`comment_notifications:${userId}:${++realtimeChannelSeq}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "comment_notifications",
        filter: `recipient_id=eq.${userId}`,
      },
      (payload) => {
        const n = payload.new as RawNotificationRow;
        if (!n?.id) return;
        onInsert({
          id: n.id,
          userId: n.recipient_id ?? userId,
          actorId: n.actor_id ?? null,
          commentId: n.comment_id ?? null,
          movieSlug: n.movie_slug ?? "",
          kind: n.type === "comment_reaction" ? "like" : "reply",
          message: n.actor_name
            ? `${n.actor_name}: ${n.body_preview ?? ""}`.trim()
            : (n.body_preview ?? ""),
          read: Boolean(n.read_at),
          createdAt: n.created_at ?? new Date().toISOString(),
        });
      },
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}
