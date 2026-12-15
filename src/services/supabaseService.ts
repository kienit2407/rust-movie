// Supabase cloud layer: Google-only OAuth (desktop deep-link flow in Tauri,
// standard redirect flow on web) plus clean CRUD/RPC helpers for profiles,
// favorites, watch history, comments and notifications.
//
// When VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are missing the module
// degrades gracefully: `isSupabaseConfigured` is false and `supabase` is
// null — nothing here ever throws at import time.

/// <reference types="vite/client" />

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { listen } from "@tauri-apps/api/event";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";

import type {
  CommentNotification,
  MovieComment,
  MovieEngagement,
  UserProfile,
} from "../types/movie";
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

/** Payload emitted by the Rust OAuth listener after the deep-link redirect. */
interface OAuthCallbackPayload {
  url: string;
  code?: string | null;
}

// ---------------------------------------------------------------------------
// Auth — Google only
// ---------------------------------------------------------------------------

/**
 * Desktop (Tauri): start the Rust listener, ask Supabase for the OAuth URL
 * without redirecting the webview, open it externally; the Rust side captures
 * the deep-link redirect and re-emits it as `oauth-callback`.
 * Web: standard `signInWithOAuth` redirect flow.
 */
export async function signInWithGoogle(forceAccountPicker = false): Promise<void> {
  if (!supabase) return;

  const queryParams = forceAccountPicker ? { prompt: "select_account" } : undefined;

  if (isTauriRuntime()) {
    await startOAuthListener();
    await listen<OAuthCallbackPayload>("oauth-callback", () => {
      // The Rust listener already exchanged/handed off the redirect; this
      // event mainly signals completion to any awaiting UI.
    });
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { skipBrowserRedirect: true, queryParams },
    });
    if (error) throw error;
    if (data.url) await openExternalUrl(data.url);
    return;
  }

  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { queryParams },
  });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function getCurrentSession(): Promise<Session | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) return null;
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
// Profile
// ---------------------------------------------------------------------------

export async function fetchProfile(userId: string): Promise<UserProfile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, displayName, avatarUrl, coverUrl, bio, createdAt, updatedAt")
    .eq("id", userId)
    .maybeSingle();
  if (error) return null;
  return (data as UserProfile | null) ?? null;
}

export async function updateProfile(
  userId: string,
  patch: Partial<
    Pick<UserProfile, "username" | "displayName" | "avatarUrl" | "coverUrl" | "bio">
  >,
): Promise<UserProfile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("profiles")
    .update({ ...patch, updatedAt: new Date().toISOString() })
    .eq("id", userId)
    .select("id, username, displayName, avatarUrl, coverUrl, bio, createdAt, updatedAt")
    .maybeSingle();
  if (error) return null;
  return (data as UserProfile | null) ?? null;
}

export async function uploadProfileImage(
  bucket: string,
  userId: string,
  file: File,
): Promise<string | null> {
  if (!supabase) return null;
  const ext = file.name.split(".").pop() ?? "jpg";
  const path = `${userId}/avatar.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    upsert: true,
    contentType: file.type,
  });
  if (error) return null;
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

// ---------------------------------------------------------------------------
// Cloud favorites & watch history
// ---------------------------------------------------------------------------

export async function fetchCloudFavorites(userId: string): Promise<string[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("cloud_favorites")
    .select("movieSlug")
    .eq("userId", userId)
    .order("createdAt", { ascending: false });
  if (error) return [];
  return (data ?? []).map((row) => row.movieSlug as string);
}

/** Returns `true` when the movie is now favorited, `false` when removed. */
export async function toggleCloudFavorite(
  userId: string,
  movieSlug: string,
): Promise<boolean> {
  if (!supabase) return false;
  const { data: existing, error: selectError } = await supabase
    .from("cloud_favorites")
    .select("movieSlug")
    .eq("userId", userId)
    .eq("movieSlug", movieSlug)
    .maybeSingle();
  if (selectError) return false;
  if (existing) {
    const { error } = await supabase
      .from("cloud_favorites")
      .delete()
      .eq("userId", userId)
      .eq("movieSlug", movieSlug);
    return !error && false;
  }
  const { error } = await supabase
    .from("cloud_favorites")
    .insert({ userId, movieSlug, createdAt: new Date().toISOString() });
  return !error;
}

export async function fetchCloudWatchHistory(
  userId: string,
  limit: number | null,
): Promise<unknown[]> {
  if (!supabase) return [];
  let query = supabase
    .from("cloud_watch_history")
    .select("*")
    .eq("userId", userId)
    .order("watchedAt", { ascending: false });
  if (limit && limit > 0) query = query.limit(limit);
  const { data, error } = await query;
  if (error) return [];
  return data ?? [];
}

export async function upsertCloudWatchHistory(
  userId: string,
  entry: Record<string, unknown>,
): Promise<void> {
  if (!supabase) return;
  await supabase
    .from("cloud_watch_history")
    .upsert({ ...entry, userId }, { onConflict: "userId,slug" });
}

export async function removeCloudWatchHistory(userId: string, slug: string): Promise<void> {
  if (!supabase) return;
  await supabase.from("cloud_watch_history").delete().eq("userId", userId).eq("slug", slug);
}

// ---------------------------------------------------------------------------
// Comments
// ---------------------------------------------------------------------------

/** Raw row shape returned by Supabase: the joined `author` may come back as a
 * single object or a zero/one-element array depending on the query shape. */
type CommentRow = Omit<MovieComment, "author"> & {
  author?:
    | Pick<UserProfile, "id" | "username" | "displayName" | "avatarUrl">
    | Pick<UserProfile, "id" | "username" | "displayName" | "avatarUrl">[]
    | null;
};

/** Normalize a comment row, unwrapping the joined author to a single object. */
function toComment(row: CommentRow): MovieComment {
  const author = Array.isArray(row.author) ? (row.author[0] ?? null) : (row.author ?? null);
  return { ...row, author };
}

export async function fetchMovieComments(
  movieSlug: string,
  limit = 30,
  before?: string,
): Promise<MovieComment[]> {
  if (!supabase) return [];
  let query = supabase
    .from("movie_comments")
    .select(
      "id, movieSlug, userId, parentCommentId, content, likeCount, replyCount, createdAt, author:profiles(id, username, displayName, avatarUrl)",
    )
    .eq("movieSlug", movieSlug)
    .is("parentCommentId", null)
    .order("createdAt", { ascending: false })
    .limit(limit);
  if (before) query = query.lt("createdAt", before);
  const { data, error } = await query;
  if (error) return [];
  return (data ?? []).map(toComment);
}

export async function fetchCommentReplies(commentId: string): Promise<MovieComment[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("movie_comments")
    .select(
      "id, movieSlug, userId, parentCommentId, content, likeCount, replyCount, createdAt, author:profiles(id, username, displayName, avatarUrl)",
    )
    .eq("parentCommentId", commentId)
    .order("createdAt", { ascending: true });
  if (error) return [];
  return (data ?? []).map(toComment);
}

export async function postComment(
  movieSlug: string,
  userId: string,
  content: string,
  parentCommentId: string | null = null,
): Promise<MovieComment | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("movie_comments")
    .insert({
      movieSlug,
      userId,
      parentCommentId,
      content,
      likeCount: 0,
      replyCount: 0,
      createdAt: new Date().toISOString(),
    })
    .select(
      "id, movieSlug, userId, parentCommentId, content, likeCount, replyCount, createdAt, author:profiles(id, username, displayName, avatarUrl)",
    )
    .single();
  if (error || !data) return null;
  return toComment(data);
}

export async function deleteComment(commentId: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from("movie_comments").delete().eq("id", commentId);
  return !error;
}

/** Returns `true` when the reaction was added, `false` when removed. */
export async function toggleCommentReaction(
  commentId: string,
  userId: string,
  emoji = "like",
): Promise<boolean> {
  if (!supabase) return false;
  const { data: existing, error: selectError } = await supabase
    .from("comment_reactions")
    .select("id")
    .eq("commentId", commentId)
    .eq("userId", userId)
    .eq("emoji", emoji)
    .maybeSingle();
  if (selectError) return false;
  if (existing) {
    const { error } = await supabase
      .from("comment_reactions")
      .delete()
      .eq("commentId", commentId)
      .eq("userId", userId)
      .eq("emoji", emoji);
    return !error;
  }
  const { error } = await supabase
    .from("comment_reactions")
    .insert({ commentId, userId, emoji, createdAt: new Date().toISOString() });
  return !error;
}

export async function reportComment(
  commentId: string,
  userId: string,
  reason: string,
): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from("comment_reports").insert({
    commentId,
    userId,
    reason,
    createdAt: new Date().toISOString(),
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
    .select("movieSlug, viewCount, likeCount, commentCount, updatedAt")
    .order("viewCount", { ascending: false })
    .limit(limit);
  if (error) return [];
  return (data ?? []) as MovieEngagement[];
}

export async function fetchNotifications(userId: string): Promise<CommentNotification[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("comment_notifications")
    .select("id, userId, actorId, commentId, movieSlug, kind, message, read, createdAt")
    .eq("userId", userId)
    .order("createdAt", { ascending: false })
    .limit(50);
  if (error) return [];
  return (data ?? []) as CommentNotification[];
}

export async function markNotificationsRead(userId: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase
    .from("comment_notifications")
    .update({ read: true })
    .eq("userId", userId)
    .eq("read", false);
  return !error;
}