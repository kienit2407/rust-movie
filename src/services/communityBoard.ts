import { getPublicCommunityClient, isCommunitySlug, publicAuthorName, publicCommentExcerpt, resolveCommunityFilm, type CommunityFilm, type RecentCommentRow } from "./recentComments";

export const COMMUNITY_COMMENT_SAMPLE = 36;
export const COMMUNITY_COMMENT_DAYS = 7;
const COMMENT_REPLY_SAMPLE = 180;
const CARD_LIMIT = 5;
const VIEW_SAMPLE = 8;

type Metric = { slug: string; count: number };
export type RankedFilm = Metric & CommunityFilm;
export type FeaturedComment = RankedFilm & { id: string; author: string; excerpt: string };
export type RankedGenre = { slug: string; name: string; visits: number };
export type CommunityRankings = {
  discussed: FeaturedComment[];
  popular: RankedFilm[];
  liked: RankedFilm[];
  genres: RankedGenre[];
};
export const emptyCommunityRankings: CommunityRankings = { discussed: [], popular: [], liked: [], genres: [] };

function rankCommentThreads(rows: RecentCommentRow[], replies: { parent_id: string }[]) {
  const counts = new Map<string, number>();
  for (const { parent_id: id } of replies) counts.set(id, (counts.get(id) ?? 0) + 1);
  return rows.flatMap((row) => {
    if (!isCommunitySlug(row.movie_slug) || !row.id) return [];
    const excerpt = publicCommentExcerpt(row.body, 106);
    return excerpt ? [{
      slug: row.movie_slug,
      count: counts.get(row.id) ?? 0,
      id: row.id,
      author: publicAuthorName(row.author),
      excerpt,
    }] : [];
  }).sort((a, b) => b.count - a.count).slice(0, CARD_LIMIT);
}

type EngagementRow = { movie_slug: string; view_count?: number; like_count?: number };
type EngagementColumn = "view_count" | "like_count";
function rankMetrics(rows: EngagementRow[], column: EngagementColumn): Metric[] {
  return rows.flatMap((row) => {
    const count = Number(row[column]);
    return isCommunitySlug(row.movie_slug) && Number.isSafeInteger(count) && count > 0
      ? [{ slug: row.movie_slug, count }] : [];
  });
}

function rankGenres(watched: RankedFilm[]): RankedGenre[] {
  const counts = new Map<string, RankedGenre>();
  for (const film of watched) {
    const seen = new Set<string>();
    for (const { slug, name } of film.genres) {
      if (!isCommunitySlug(slug) || !name.trim() || seen.has(slug)) continue;
      seen.add(slug);
      const previous = counts.get(slug);
      counts.set(slug, { slug, name, visits: (previous?.visits ?? 0) + film.count });
    }
  }
  return [...counts.values()].sort((a, b) => b.visits - a.visits || a.slug.localeCompare(b.slug)).slice(0, CARD_LIMIT);
}

export async function fetchCommunityRankings(signal: AbortSignal): Promise<CommunityRankings> {
  const client = getPublicCommunityClient();
  if (!client) return emptyCommunityRankings;
  const from = new Date(Date.now() - COMMUNITY_COMMENT_DAYS * 86_400_000).toISOString();
  const [comments, views, likes] = await Promise.all([
    client.from("movie_comments")
      .select("id, movie_slug, body, created_at, author:profiles!movie_comments_user_id_fkey(display_name)")
      .is("parent_id", null).is("deleted_at", null).gte("created_at", from)
      .order("created_at", { ascending: false }).order("id", { ascending: false })
      .limit(COMMUNITY_COMMENT_SAMPLE).abortSignal(signal),
    client.from("movie_engagement").select("movie_slug,view_count").gt("view_count", 0)
      .order("view_count", { ascending: false }).order("movie_slug", { ascending: true })
      .limit(VIEW_SAMPLE).abortSignal(signal),
    client.from("movie_engagement").select("movie_slug,like_count").gt("like_count", 0)
      .order("like_count", { ascending: false }).order("movie_slug", { ascending: true })
      .limit(CARD_LIMIT).abortSignal(signal),
  ]);
  if (signal.aborted) return emptyCommunityRankings;
  const roots = (comments.data ?? []) as unknown as RecentCommentRow[];
  const rootIds = roots.map(({ id }) => id).filter(Boolean);
  const replies = rootIds.length ? await client.from("movie_comments").select("parent_id")
    .in("parent_id", rootIds).is("deleted_at", null)
    .order("created_at", { ascending: false }).order("id", { ascending: false })
    .limit(COMMENT_REPLY_SAMPLE).abortSignal(signal) : null;
  if (signal.aborted) return emptyCommunityRankings;
  const discussed = rankCommentThreads(roots, (replies?.data ?? []) as { parent_id: string }[]);
  const popular = rankMetrics((views.data ?? []) as EngagementRow[], "view_count");
  const liked = rankMetrics((likes.data ?? []) as EngagementRow[], "like_count");
  const unique = new Set([...discussed, ...popular, ...liked].map(({ slug }) => slug));
  const catalog = new Map(await Promise.all([...unique].map(async (slug) => [slug, await resolveCommunityFilm(slug)] as const)));
  const matched = <T extends Metric>(ranks: T[]) => ranks.flatMap((item) => {
    const film = catalog.get(item.slug);
    return film ? [{ ...item, ...film }] : [];
  });
  const watched = matched(popular);
  return { discussed: matched(discussed), popular: watched.slice(0, CARD_LIMIT), liked: matched(liked), genres: rankGenres(watched) };
}
