const mediaUrlPattern =
  /^https:\/\/(?:media[0-4]?\.giphy\.com\/media\/(?:v1\.[A-Za-z0-9_-]+\/)?[A-Za-z0-9_/-]+|i\.giphy\.com\/[A-Za-z0-9_-]+)\.gif(?:\?[A-Za-z0-9._~%=&+/-]+)?$/;
const maxMediaUrlLength = 2048;

/** Match only direct GIPHY GIF rendition URLs. Keep in sync with movie_comments_gif_url_giphy. */
export function getTrustedCommentGifUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const url = value.trim();
  return url.length <= maxMediaUrlLength && mediaUrlPattern.test(url) ? url : null;
}
