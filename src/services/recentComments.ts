import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getMovieDetail } from "./tauriApi";

export interface RecentComment {
  id: string;
  slug: string;
  film: string;
  author: string;
  excerpt: string;
  createdAt: string;
}

interface RecentCommentRow {
  id: string;
  movie_slug: string;
  body: string;
  created_at: string;
  author: { display_name?: string | null } | { display_name?: string | null }[] | null;
}

const url = (import.meta.env.VITE_SUPABASE_URL ?? "").trim();
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim();
let publicClient: SupabaseClient | null = null;
let feedSequence = 0;
const titleCache = new Map<string, { title: string; expires: number }>();
const titleInFlight = new Map<string, Promise<string>>();
const FEED_SIZE = 4;

export const isRecentCommentsConfigured = Boolean(url && key);

/** Anonymous by design: signed-in privileges must not broaden a public preview. */
function getPublicClient() {
  if (!isRecentCommentsConfigured) return null;
  return publicClient ??= createClient(url, key, { accessToken: async () => null });
}

export function publicCommentExcerpt(input: string, max = 160) {
  const clean = input.replace(/[^\s<>@]+@[^\s<>@]+\.[a-z]{2,}/giu, "…").replace(/\s+/gu, " ").trim();
  const chars = Array.from(clean);
  return chars.length > max ? chars.slice(0, max - 1).join("").trimEnd() + "…" : clean;
}

function publicAuthorName(author: RecentCommentRow["author"]) {
  const profile = Array.isArray(author) ? author[0] : author;
  return publicCommentExcerpt(profile?.display_name ?? "", 48) || "Người dùng";
}

async function resolveTitle(slug: string): Promise<string> {
  const cached = titleCache.get(slug);
  if (cached && cached.expires > Date.now()) return cached.title;
  const pending = titleInFlight.get(slug);
  if (pending) return pending;
  const request = getMovieDetail(slug)
    .then((movie) => movie.slug === slug ? movie.name.trim() : "")
    .catch(() => "")
    .then((title) => {
      if (titleCache.size >= 50) titleCache.delete(titleCache.keys().next().value!);
      titleCache.set(slug, { title, expires: Date.now() + (title ? 900_000 : 30_000) });
      return title;
    })
    .finally(() => titleInFlight.delete(slug));
  titleInFlight.set(slug, request);
  return request;
}

export async function fetchRecentComments(signal: AbortSignal): Promise<RecentComment[]> {
  const client = getPublicClient();
  if (!client) return [];
  const { data, error } = await client.from("movie_comments")
    .select("id, movie_slug, body, created_at, author:profiles!movie_comments_user_id_fkey(display_name)")
    .is("parent_id", null)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(FEED_SIZE)
    .abortSignal(signal);
  if (error) throw error;
  const rows = (data ?? []) as unknown as RecentCommentRow[];
  return (await Promise.all(rows.map(async (row) => {
    if (!/^[a-z0-9][a-z0-9-]{0,179}$/i.test(row.movie_slug)) return null;
    const excerpt = publicCommentExcerpt(row.body);
    if (!excerpt) return null;
    const film = await resolveTitle(row.movie_slug);
    if (!film) return null;
    return {
      id: row.id,
      slug: row.movie_slug,
      film,
      author: publicAuthorName(row.author),
      excerpt,
      createdAt: row.created_at,
    };
  }))).filter((row): row is RecentComment => row !== null);
}

export function subscribeRecentComments(refresh: () => void): () => void {
  const client = getPublicClient();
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
