// Only skip complete, reviewed ad assets; discontinuities alone are not ads.
export type AdSegment = { url: string; start: number; duration: number; cc: number };
export type AdRange = { start: number; end: number };
export type AdSignature = { ids: readonly string[]; durations: readonly number[] };

// The contiguous nine-segment commercial reviewed in High Kick S2 E81.
// The opaque IDs are SHA-256 of the original HTTPS origin + path (no tokens).
// Matching another origin, only part of the sequence, or an unreviewed pattern is not sufficient.
// Other CDN variants below were reviewed visually in The Melody of Love,
// A Prayer for the Dying, and The Christophers before accepting them.
const REVIEWED: readonly AdSignature[] = [
  { ids: [
    "2a3716651ec872ab61a660f2630fe0e55fc8ac035106b43365c25f80b581ded6",
    "53550ce1a9da35baea78ceb184ca1e07218eeb8cc0754e79c477ba12cc333166",
    "d849d893e66751b4e93cb0c13dd95284d5246300a0cce84c61f79fb974645e0b",
    "414cfccf37792cca4d17e888dcda749cec6e0f2c45885ec67a22f5b294ad2cbd",
    "0f3b34649ae57ef33672f1f09a15edf2703bc1657bff4014b6128bd180e262fa",
    "058fe13448e02e6ea3cde351e88a801ccd0c824a561358f0340743afbf941c8a",
    "1adc84e7050b8b39d2a66342860a30dc9910867e62c7f546c8957379b288a769",
    "0c58c90adba871dee81f19a2a72b6ff5ca9b134bb6856a57bae27df5a3750bf4",
    "73cb101ad2f3d6a23df001b613a25438f075f6f374a2bfb9cf11c9986edc34cc"
], durations: [5.833, 2.733, 4.167, 4.7, 4.7, 2.0, 5.2, 3.367, 2.0] },
  {"ids":["691abdd9c95df7c641348d461525837da7ed2eac84960ed046dd4d32f1330acb","a23597bb88f9ff72f782e6392ef630b0a6f6dab1d2d169152da3afbbae01d97a","885a3bbdc6fe40b6f6f4cb13ac5a49d23fb3eea3a511d0092542e5265b41db9b","9e8930b5d0598d9ec478f504e1e00696c11d0cde382faff8e88c9f797404165f","e2571a47310329d255f7f395dc2b4093a4828fe9b8175466990648e46ba68509","f953f0524025ca990532b00e308be53a4b6c89b3b2c33e722eead83488dfe4f6","53393fa6531f14ef2b04091d5bddf3c2d77fabe70ce35f28c649aaabee3f6db8","fc5d77367b9a23c43ae4dbb15f3bbd87bb68a64bead68be5cad2dfd1ff9f1d30","7dbc627baee19752a137d925cea7d2f1bee6b370c0b21ebbcd4ff746bbd9f6be"],"durations":[5.833,2.733,4.167,4.7,4.7,2.0,5.2,3.367,2.0]},
];

async function segmentId(raw: string): Promise<string> {
  const url = new URL(raw);
  if (url.protocol !== "https:" && url.protocol !== "http:") return "";
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(url.origin + url.pathname));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function findVerifiedAdBreaks(segments: readonly AdSegment[], signatures = REVIEWED): Promise<AdRange[]> {
  if (!globalThis.crypto?.subtle) return [];
  const ranges: AdRange[] = [];
  try {
    for (let i = 1; i < segments.length; i++) {
      if (segments[i].cc === segments[i - 1].cc) continue;
      let j = i + 1;
      while (j < segments.length && segments[j].cc === segments[i].cc) j++;
      for (const signature of signatures) {
        if (j >= segments.length || j - i !== signature.ids.length) continue;
        const block = segments.slice(i, j);
        if (!block.every((s, k) => Number.isFinite(s.start) && Math.abs(s.duration - signature.durations[k]) < .03 &&
          (k === 0 || Math.abs(s.start - block[k - 1].start - block[k - 1].duration) < .08))) continue;
        const ids = await Promise.all(block.map(s => segmentId(s.url)));
        if (!ids.every((id, k) => id === signature.ids[k])) continue;
        // Decoders/renditions disagree by a few frames at a splice. A small
        // safety margin prevents a rendered ad frame around the proven boundary.
        const start = Math.max(0, block[0].start - .08);
        const end = segments[j].start;
        if (start < end && Math.abs(end - block.at(-1)!.start - block.at(-1)!.duration) < .08) ranges.push({ start, end });
      }
    }
  } catch { return []; }
  return ranges;
}

const RESUME_MARGIN = .20;
export function getAdSkipTarget(ranges: readonly AdRange[], time: number, duration: number): number | null {
  if (!Number.isFinite(time) || !Number.isFinite(duration)) return null;
  const range = ranges.find(range => time >= range.start && time < range.end + RESUME_MARGIN && range.end + RESUME_MARGIN < duration - .25);
  return range ? range.end + RESUME_MARGIN : null;
}

/** The visible clock excludes reviewed ad ranges. Source timestamps remain
 * untouched for playback, captions, and existing watch-history records. */
export function createCleanTimeline(ranges: readonly AdRange[], duration: number) {
  const total = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const cuts: AdRange[] = [];
  for (const r of [...ranges].sort((a,b) => a.start-b.start)) {
    const end = r.end + RESUME_MARGIN;
    if (!Number.isFinite(r.start) || !Number.isFinite(end) || r.start < 0 || end <= r.start || end >= total - .25) continue;
    const prev = cuts.at(-1);
    if (prev && prev.end >= r.start) prev.end = Math.max(prev.end,end);
    else cuts.push({start:r.start,end});
  }
  const removed = cuts.reduce((n,r) => n + r.end-r.start,0);
  const cleanDuration = Math.max(0,total-removed);
  const clamp = (value: number, max: number) => Number.isFinite(value) ? Math.max(0,Math.min(max,value)) : 0;
  const toClean = (sourceTime: number) => {
    const t = clamp(sourceTime,total);
    return clamp(t - cuts.reduce((n,r) => n + Math.max(0,Math.min(t,r.end)-r.start),0),cleanDuration);
  };
  const toSource = (cleanTime: number) => {
    let t = clamp(cleanTime,cleanDuration);
    for (const r of cuts) {
      if (t >= r.start - .000001) t += r.end-r.start;
      else break;
    }
    return clamp(t,total);
  };
  return { duration:cleanDuration, cuts, toClean, toSource };
}

// Native Safari HLS does not expose loaded fragment timing. Only read the small
// metadata playlist via its normal CORS permissions; never fetch media or keys.
export function parseVodPlaylist(text: string, base: string): AdSegment[] {
  if (!/^#EXTM3U/m.test(text) || !/^#EXT-X-ENDLIST\s*$/m.test(text) || /#EXT-X-BYTERANGE|#EXT-X-GAP/.test(text)) return [];
  const out: AdSegment[] = [];
  let start = 0, cc = 0, duration: number | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "#EXT-X-DISCONTINUITY") cc++;
    else if (line.startsWith("#EXTINF:")) duration = Number(line.slice(8).split(",")[0]);
    else if (line && !line.startsWith("#")) {
      if (duration === null || !Number.isFinite(duration) || duration <= 0) return [];
      try { out.push({ url: new URL(line, base).href, start, cc, duration }); } catch { return []; }
      start += duration; duration = null;
    }
  }
  return out;
}

// Native browsers receive a multivariant playlist instead of the media playlist
// on some sources. Follow only advertised HTTP(S) variants and require agreement.
function masterVariants(text: string, base: string): string[] {
  const lines = text.split(/\r?\n/).map(line => line.trim());
  const variants = new Set<string>();
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].startsWith("#EXT-X-STREAM-INF:")) continue;
    const uri = lines[i + 1];
    if (!uri || uri.startsWith("#")) return [];
    const url = new URL(uri, base);
    if (!["http:", "https:"].includes(url.protocol)) return [];
    variants.add(url.href);
  }
  return variants.size <= 4 ? [...variants] : [];
}

async function readBoundedPlaylist(url: string, signal: AbortSignal): Promise<{ text: string; base: string } | null> {
  const response = await fetch(url, { signal, credentials: "omit" });
  if (!response.ok || !response.body || Number(response.headers.get("content-length") || 0) > 512_000) {
    void response.body?.cancel().catch(() => undefined);
    return null;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0, text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 512_000) return null;
      text += decoder.decode(value, { stream: true });
      if (text.length > 32 && !text.trimStart().startsWith("#EXTM3U")) return null;
    }
    text += decoder.decode();
    return { text, base: response.url || url };
  } finally { void reader.cancel().catch(() => undefined); }
}

export async function loadNativeAdBreaks(url: string, signal: AbortSignal, signatures = REVIEWED): Promise<{ ranges: AdRange[]; duration: number } | null> {
  try {
    const root = await readBoundedPlaylist(url, signal);
    if (!root || signal.aborted) return null;
    const variants = masterVariants(root.text, root.base);
    // A malformed or oversized master is not a media playlist.
    if (root.text.includes("#EXT-X-STREAM-INF:") && !variants.length) return null;
    const manifests = variants.length
      ? await Promise.all(variants.map(uri => readBoundedPlaylist(uri, signal)))
      : [root];
    const plans = await Promise.all(manifests.map(async manifest => {
      if (!manifest || signal.aborted) return null;
      const segments = parseVodPlaylist(manifest.text, manifest.base);
      const last = segments.at(-1);
      if (!last) return null;
      return { ranges: await findVerifiedAdBreaks(segments, signatures), duration: last.start + last.duration };
    }));
    const first = plans[0];
    if (!first || signal.aborted) return null;
    if (!plans.every(plan => plan && Math.abs(plan.duration - first.duration) < .08 &&
      plan.ranges.length === first.ranges.length && plan.ranges.every((range, i) =>
        Math.abs(range.start - first.ranges[i].start) < .08 && Math.abs(range.end - first.ranges[i].end) < .08))) return null;
    return first;
  } catch { return null; }
}
