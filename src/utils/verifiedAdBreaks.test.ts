import { describe, expect, it, vi } from "vitest";
import { createCleanTimeline, findVerifiedAdBreaks, getAdSkipTarget, loadNativeAdBreaks, parseVodPlaylist, type AdSegment } from "./verifiedAdBreaks";

const digest = async (url: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(new URL(url).origin + new URL(url).pathname)))].map(x => x.toString(16).padStart(2,"0")).join("");
const urls = ["https://media.example/ad-1.ts", "https://media.example/ad-2.ts"];
const signature = { ids: await Promise.all(urls.map(digest)), durations: [3, 4] };
const playlist: AdSegment[] = [
  { url: "https://media.example/film.ts", start: 0, duration: 10, cc: 0 },
  { url: urls[0], start: 10, duration: 3, cc: 1 },
  { url: urls[1], start: 13, duration: 4, cc: 1 },
  { url: "https://media.example/film2.ts", start: 17, duration: 10, cc: 2 },
];

describe("verified full-screen ad breaks", () => {
  it("matches the complete reviewed sequence regardless of its position", async () => {
    expect(await findVerifiedAdBreaks(playlist, [signature])).toEqual([{start: 9.92, end:17}]);
    expect(await findVerifiedAdBreaks(playlist.map(s=>({...s,start:s.start+40})), [signature])).toEqual([{start:49.92,end:57}]);
  });
  it("never skips a bare boundary, partial signature, foreign origin or changed duration", async () => {
    for(const blocks of [
      playlist.map(s=>({...s,url:s.url.replace("ad-2","other")})),
      playlist.map(s=>({...s,url:s.url.replace("media.example","different.example")})),
      playlist.map(s=>s.url===urls[1]?{...s,duration:4.5}:s),
      playlist.map(s=>({...s,cc:0})),
      playlist.slice(0,-1),
    ]) expect(await findVerifiedAdBreaks(blocks,[signature])).toEqual([]);
  });
  it("parses bounded VOD only and preserves original timing", () => {
    const raw="#EXTM3U\n#EXTINF:10,\nfilm.ts\n#EXT-X-DISCONTINUITY\n#EXTINF:3,\nad-1.ts\n#EXTINF:4,\nad-2.ts\n#EXT-X-DISCONTINUITY\n#EXTINF:10,\nfilm2.ts\n#EXT-X-ENDLIST\n";
    expect(parseVodPlaylist(raw,"https://media.example/list.m3u8")).toEqual(playlist);
    expect(parseVodPlaylist(raw.replace("#EXT-X-ENDLIST",""),"https://media.example/list.m3u8")).toEqual([]);
    expect(getAdSkipTarget([{start:9.92,end:17}],9.9,27)).toBeNull();
    expect(getAdSkipTarget([{start:9.92,end:17}],10.2,27)).toBeCloseTo(17.20);
    expect(getAdSkipTarget([{start:9.92,end:17}],17,27)).toBeCloseTo(17.2);
    expect(getAdSkipTarget([{start:9.92,end:17}],17.2,27)).toBeNull();
  });
});

describe("continuous clean timeline", () => {
  it("collapses the complete removed span and preserves both sides of the seam", () => {
    const t=createCleanTimeline([{start:898.52,end:933.3}],1475.3);
    expect(t.duration).toBeCloseTo(1440.32);
    expect(t.toClean(898.52)).toBeCloseTo(898.52);
    expect(t.toClean(912)).toBeCloseTo(898.52);
    expect(t.toClean(933.5)).toBeCloseTo(898.52);
    expect(t.toSource(898.52)).toBeCloseTo(933.5);
    expect(t.toSource(899.52)).toBeCloseTo(934.5);
    expect(t.toSource(t.duration)).toBeCloseTo(1475.3);
  });
  it("handles multiple cuts and unchanged source timelines", () => {
    const t=createCleanTimeline([{start:10,end:20},{start:50,end:55}],100);
    expect(t.duration).toBeCloseTo(84.6);
    expect(t.toSource(t.toClean(70))).toBeCloseTo(70);
    expect(t.toSource(t.toClean(51))).toBeCloseTo(55.2);
    expect(createCleanTimeline([],100).toSource(41)).toBe(41);
  });
});

describe("native HLS playlist resolution", () => {
  const root = "https://media.example/master.m3u8";
  const media = "#EXTM3U\n#EXTINF:10,\nfilm.ts\n#EXT-X-DISCONTINUITY\n#EXTINF:3,\nad-1.ts\n#EXTINF:4,\nad-2.ts\n#EXT-X-DISCONTINUITY\n#EXTINF:10,\nfilm2.ts\n#EXT-X-ENDLIST\n";
  const master = "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1000000\nlow.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=2000000\nhigh.m3u8\n";
  it("loads one bounded child per rendition and detects the same break", async () => {
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(async url => new Response(String(url) === root ? master : media));
    try {
      expect(await loadNativeAdBreaks(root, new AbortController().signal, [signature])).toEqual({ ranges:[{start:9.92,end:17}], duration:27 });
      expect(fetcher.mock.calls.map(call => call[0])).toEqual([root,"https://media.example/low.m3u8","https://media.example/high.m3u8"]);
    } finally { fetcher.mockRestore(); }
  });
  it("fails closed when any rendition differs, is invalid, or unavailable", async () => {
    for (const invalid of [media.replace("ad-2.ts","film-extra.ts"), media.replace("EXT-X-ENDLIST",""), "not a playlist"]) {
      const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(async url => new Response(String(url) === root ? master : String(url).endsWith("low.m3u8") ? media : invalid));
      try { expect(await loadNativeAdBreaks(root,new AbortController().signal,[signature])).toBeNull(); }
      finally { fetcher.mockRestore(); }
    }
  });
});
