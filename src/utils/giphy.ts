import { getTrustedCommentGifUrl } from "./commentGif";

const apiKey = (import.meta.env.VITE_GIPHY_API_KEY as string | undefined)?.trim();
export const isGiphyConfigured = Boolean(apiKey);

export type GiphyResult = { id: string; label: string; url: string; still: string | null };

type GifResponse = {
  data?: {
    id?: string;
    title?: string;
    alt_text?: string;
    images?: { fixed_height?: { url?: string }; fixed_height_still?: { url?: string } };
  }[];
};

export async function fetchGiphy(query: string, signal: AbortSignal, limit = 18): Promise<GiphyResult[]> {
  if (!apiKey) throw new Error("GIPHY not configured");
  const params = new URLSearchParams({ api_key: apiKey, limit: String(limit), rating: "pg" });
  if (query) params.set("q", query);
  const response = await fetch(`https://api.giphy.com/v1/gifs/${query ? "search" : "trending"}?${params}`, {
    signal, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store",
  });
  if (!response.ok) throw new Error(`GIPHY request failed: ${response.status}`);
  const result = (await response.json()) as GifResponse;
  if (!Array.isArray(result.data)) throw new Error("Missing GIPHY results");

  return result.data.flatMap((item) => {
    const url = getTrustedCommentGifUrl(item.images?.fixed_height?.url);
    if (!item.id || !url) return [];
    // Still renditions use the same GIF endpoint format. Never substitute motion for a missing still.
    const still = getTrustedCommentGifUrl(item.images?.fixed_height_still?.url);
    return [{ id: item.id, url, still, label: item.alt_text?.trim() || item.title?.trim() || "Ảnh GIF" }];
  });
}
