const ROUTE = "/api/film-artwork";
const ARTWORK_ORIGIN = "https://phimimg.com";
const MAX_BYTES = 2_500_000;
const TIMEOUT_MS = 3500;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"]);
const PATH = /^\/(?:[a-z\d_-][a-z\d._-]*\/)*[a-z\d_-][a-z\d._-]*\.(?:jpe?g|png|webp|avif|gif)$/i;

function empty(status, headers = {}) {
  return new Response(null, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

function isRaster(bytes, type) {
  const has = (offset, ...expected) => expected.every((value, index) => bytes[offset + index] === value);
  switch (type) {
    case "image/jpeg": return has(0, 0xff, 0xd8, 0xff);
    case "image/png": return has(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    case "image/webp": return has(0, 0x52, 0x49, 0x46, 0x46) && has(8, 0x57, 0x45, 0x42, 0x50);
    case "image/gif": return has(0, 0x47, 0x49, 0x46, 0x38) && has(5, 0x61) && (bytes[4] === 0x37 || bytes[4] === 0x39);
    case "image/avif": return has(4, 0x66, 0x74, 0x79, 0x70) && (has(8, 0x61, 0x76, 0x69, 0x66) || has(8, 0x61, 0x76, 0x69, 0x73));
    default: return false;
  }
}

/** Single-purpose raster source for the watch view; never proxies caller headers. */
export async function filmArtworkResponse(request, fetcher = fetch, timeoutMs = TIMEOUT_MS) {
  if (request.method !== "GET") return empty(405, { Allow: "GET" });
  const params = new URL(request.url, "http://localhost").searchParams;
  const path = params.get("path");
  if (params.size !== 1 || !path || path.length > 768 || path !== path.trim() || !PATH.test(path)) return empty(400);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const upstream = await fetcher(ARTWORK_ORIGIN + path, {
      method: "GET",
      redirect: "manual",
      credentials: "omit",
      signal: controller.signal,
    });
    if (upstream.status !== 200 || !upstream.body) return empty(upstream.status === 404 ? 404 : 502);
    const type = (upstream.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!IMAGE_TYPES.has(type)) return empty(502);

    const declaredSize = upstream.headers.get("content-length");
    if (declaredSize !== null && Number(declaredSize) > MAX_BYTES) return empty(413);
    const reader = upstream.body.getReader();
    const pieces = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BYTES) return empty(413);
        pieces.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const output = new Uint8Array(size);
    let offset = 0;
    for (const piece of pieces) {
      output.set(piece, offset);
      offset += piece.byteLength;
    }
    if (!isRaster(output, type)) return empty(502);
    return new Response(output, {
      status: 200,
      headers: {
        "Content-Type": type,
        "Content-Length": String(size),
        "Cache-Control": "public, max-age=86400, s-maxage=604800",
        "Cross-Origin-Resource-Policy": "same-origin",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch {
    return empty(controller.signal.aborted ? 504 : 502);
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

export function filmArtworkMiddleware(req, res, next) {
  if (!req.url || req.url.split("?", 1)[0] !== ROUTE) return next();
  const method = req.method ?? "GET";
  void filmArtworkResponse({ method, url: req.url })
    .then(async (response) => {
      const body = response.body ? Buffer.from(await response.arrayBuffer()) : undefined;
      if (res.destroyed) return;
      res.statusCode = response.status;
      response.headers.forEach((value, name) => res.setHeader(name, value));
      res.end(body);
    })
    .catch(() => {
      if (res.destroyed || res.headersSent) return;
      res.statusCode = 502;
      res.setHeader("Cache-Control", "no-store");
      res.end();
    });
}
