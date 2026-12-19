import { describe, expect, it, vi } from "vitest";
import { filmArtworkResponse } from "./filmArtwork.mjs";

const PATH = "/upload/vod/dien-anh_01.png";
const PNG_HEADER = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const req = (path = PATH, method = "GET", trailing = "") =>
  new Request("http://movie.test/api/film-artwork?path=" + encodeURIComponent(path) + trailing, { method, headers: { Cookie: "not-for-upstream" } });

describe("film artwork poster route", () => {
  it("gets the fixed-origin raster without forwarding caller data", async () => {
    const fetcher = vi.fn(async () => new Response(PNG_HEADER, { headers: { "Content-Type": "image/png" } }));
    const response = await filmArtworkResponse(req(), fetcher);
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe("https://phimimg.com" + PATH);
    expect(init).toMatchObject({ method: "GET", redirect: "manual", credentials: "omit" });
    expect(init.headers).toBeUndefined();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("public, max-age=86400");
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(PNG_HEADER);
  });

  it.each(["", "poster.jpg", "https://phimimg.com/poster.jpg", "/notes.txt", "/with spaces/poster.jpg", "/poster.jpg\n"])("rejects invalid pathname %j", async (path) => {
    const fetcher = vi.fn();
    const response = await filmArtworkResponse(req(path), fetcher);
    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects extra inputs and unsupported methods without fetching", async () => {
    const fetcher = vi.fn();
    expect((await filmArtworkResponse(req(PATH, "GET", "&extra=1"), fetcher)).status).toBe(400);
    expect((await filmArtworkResponse(req(PATH, "POST"), fetcher)).status).toBe(405);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("does not follow a provider redirect or pass through an unsupported type", async () => {
    const redirect = vi.fn(async () => new Response(null, { status: 302, headers: { Location: "https://phimimg.com/another.png" } }));
    expect((await filmArtworkResponse(req(), redirect)).status).toBe(502);
    expect(redirect).toHaveBeenCalledTimes(1);
    expect((await filmArtworkResponse(req(), async () => new Response("not a raster", { headers: { "Content-Type": "text/plain" } }))).status).toBe(502);
    expect((await filmArtworkResponse(req(), async () => new Response("not png", { headers: { "Content-Type": "image/png" } }))).status).toBe(502);
  });

  it("rejects a declared oversize image before reading it", async () => {
    const result = await filmArtworkResponse(req(), async () => new Response(PNG_HEADER, {
      headers: { "Content-Type": "image/png", "Content-Length": "2500001" },
    }));
    expect(result.status).toBe(413);
  });

  it("caps streamed bytes even when content-length is absent", async () => {
    const result = await filmArtworkResponse(req(), async () => new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(1_400_000));
        controller.enqueue(new Uint8Array(1_400_000));
        controller.close();
      },
    }), { headers: { "Content-Type": "image/png" } }));
    expect(result.status).toBe(413);
  });

  it("times out a stalled upstream body", async () => {
    const result = await filmArtworkResponse(req(), async (_url, init) => new Response(new ReadableStream({
      start(controller) { init.signal.addEventListener("abort", () => controller.error(init.signal.reason), { once: true }); },
    }), { headers: { "Content-Type": "image/png" } }), 10);
    expect(result.status).toBe(504);
  });
});
