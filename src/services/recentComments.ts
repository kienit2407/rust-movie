import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getMovieDetail } from "./tauriApi";
import { publicAvatarUrl } from "../utils/communityAvatar";

export interface RecentComment {
  id: string;
  slug: string;
  film: string;
  author: string;
  avatarUrl: string | null;
  excerpt: string;
  createdAt: string;
}

type PublicAuthorRow = { display_name?: string | null; avatar_url?: string | null };

export interface RecentCommentRow {
  id: string;
  movie_slug: string;
  body: string;
  created_at: string;
  author: PublicAuthorRow | PublicAuthorRow[] | null;
}

const url = (import.meta.env.VITE_SUPABASE_URL ?? "").trim();
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim();
let publicClient: SupabaseClient | null = null;
let feedSequence = 0;
export type CommunityFilm = {
  title: string;
  poster: string;
  genres: { name: string; slug: string }[];
};
const filmCache = new Map<string, { film: CommunityFilm | null; expires: number }>();
const filmInFlight = new Map<string, Promise<CommunityFilm | null>>();
export const isCommunitySlug = (value: string) => /^[a-z0-9][a-z0-9-]{0,179}$/i.test(value);
const FEED_SIZE = 4;
// Match the public profile information used by the movie discussion; do not select account fields.
export const PUBLIC_COMMENT_COLUMNS =
  "id, movie_slug, body, created_at, author:profiles!movie_comments_user_id_fkey(display_name,avatar_url)";

export const isRecentCommentsConfigured = Boolean(url && key);

/** Anonymous by design: signed-in privileges must not broaden a public preview. */
export function getPublicCommunityClient() {
  if (!isRecentCommentsConfigured) return null;
  return publicClient ??= createClient(url, key, { accessToken: async () => null });
}

export function publicCommentExcerpt(input: string, max = 160) {
  const clean = input.replace(/[^\s<>@]+@[^\s<>@]+\.[a-z]{2,}/giu, "…").replace(/\s+/gu, " ").trim();
  const chars = Array.from(clean);
  return chars.length > max ? chars.slice(0, max - 1).join("").trimEnd() + "…" : clean;
}

export function publicCommentAuthor(author: RecentCommentRow["author"]) {
  const profile = Array.isArray(author) ? author[0] : author;
  return {
    author: publicCommentExcerpt(profile?.display_name ?? "", 48) || "Người dùng",
    avatarUrl: profile ? publicAvatarUrl(profile.avatar_url, url) : null,
  };
}

export function resolveCommunityFilm(slug: string): Promise<CommunityFilm | null> {
  if (!isCommunitySlug(slug)) return Promise.resolve(null);
  const cached = filmCache.get(slug);
  if (cached && cached.expires > Date.now()) return Promise.resolve(cached.film);
  const pending = filmInFlight.get(slug);
  if (pending) return pending;
  const request = getMovieDetail(slug)
    .then((movie) => movie.slug === slug && movie.name.trim() ? {
      title: movie.name.trim(),
      poster: movie.posterUrl || movie.thumbUrl,
      genres: movie.category,
    } : null)
    .catch(() => null)
    .then((film) => {
      if (filmCache.size >= 50) filmCache.delete(filmCache.keys().next().value!);
      filmCache.set(slug, { film, expires: Date.now() + (film ? 900_000 : 30_000) });
      return film;
    })
    .finally(() => filmInFlight.delete(slug));
  filmInFlight.set(slug, request);
  return request;
}

export async function fetchRecentComments(signal: AbortSignal): Promise<RecentComment[]> {
  const client = getPublicCommunityClient();
  if (!client) return [];
  const { data, error } = await client.from("movie_comments")
    .select(PUBLIC_COMMENT_COLUMNS)
    .is("parent_id", null)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(FEED_SIZE)
    .abortSignal(signal);
  if (error) throw error;
  const rows = (data ?? []) as unknown as RecentCommentRow[];
  return (await Promise.all(rows.map(async (row) => {
    if (!isCommunitySlug(row.movie_slug)) return null;
    const excerpt = publicCommentExcerpt(row.body);
    if (!excerpt) return null;
    const film = await resolveCommunityFilm(row.movie_slug);
    if (!film) return null;
    return {
      id: row.id,
      slug: row.movie_slug,
      film: film.title,
      ...publicCommentAuthor(row.author),
      excerpt,
      createdAt: row.created_at,
    };
  }))).filter((row): row is RecentComment => row !== null);
}

export function subscribeRecentComments(refresh: () => void): () => void {
  const client = getPublicCommunityClient();
  if (!client) return () => {};
  const channel = client
    .channel(`home-public-comments:${++feedSequence}`)
    // Notifications trigger a SELECT. Never show payload records or bypass RLS.
    .on("postgres_changes", { event: "*", schema: "public", table: "movie_comments" }, refresh)
    .subscribe((status) => {
      if (status === "SUBSCRIBED") refresh();
    });
  return () => { void client.removeChannel(channel); };
}
