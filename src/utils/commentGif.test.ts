import { describe, expect, it } from "vitest";
import { getTrustedCommentGifUrl } from "./commentGif";

describe("direct GIPHY attachment URL", () => {
  it("allows only known HTTPS GIF rendition paths", () => {
    for (const url of [
      "https://media.giphy.com/media/z9I1giphy/giphy.gif",
      "https://media2.giphy.com/media/v1.Y0lEPQ/media-id/200.gif",
      "https://media2.giphy.com/media/v1.Y0lEPQ/media-id/200.gif?cid=test",
      "https://media2.giphy.com/media/v1.Y0lEPQ/media-id/giphy.gif?cid=test",
      "https://media2.giphy.com/media/v1.Y0lEPQ/media-id/giphy.gif",
    ]) {
      // API rendition tokens are normally RFC 4648 base64url without padding, but
      // paths with dots (e.g. v1.<token>) are accepted only by the explicit v1 grammar.
      expect(getTrustedCommentGifUrl(url)).toBe(url);
    }
    expect(getTrustedCommentGifUrl(" https://i.giphy.com/abc123.gif ")).toBe("https://i.giphy.com/abc123.gif");
  });

  it("rejects external hosts, credentials, port, insecure protocols, stills, fragments and odd paths", () => {
    for (const url of [
      "http://media.giphy.com/media/a/giphy.gif",
      "https://media.giphy.com.evil.test/media/a/giphy.gif",
      "https://evil.test/media/a/giphy.gif",
      "https://foo@media.giphy.com/media/a/giphy.gif",
      "https://media.giphy.com:443/media/a/giphy.gif",
      "https://media.giphy.com/media/a/giphy.webp",
      "https://media.giphy.com/media/a/giphy.gif#fragment",
      "https://media.giphy.com/media/../../giphy.gif",
      "https://media.giphy.com/media/a/giphy.gif\nhttps://evil.test",
      `https://media.giphy.com/media/${"a".repeat(2050)}/giphy.gif`,
    ]) expect(getTrustedCommentGifUrl(url)).toBeNull();
  });
});
