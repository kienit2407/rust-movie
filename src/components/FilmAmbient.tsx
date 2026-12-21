import { useEffect, useRef, useState, type CSSProperties } from "react";
import { neutralFilmPalette, pickFilmPalette, type FilmPalette } from "../utils/filmPalette";
import "../styles/film-ambient.css";

type Layer = {
  src?: string;
  cors?: boolean;
  palette: FilmPalette;
  sampled: boolean;
};
type Frame = Layer & { id: number };

const initial: Layer = { palette: neutralFilmPalette, sampled: false };
const pending = new Map<string, Promise<Layer>>();
const MAX_CACHE = 24;
const CDNS = new Set(["phimimg.com", "www.phimimg.com"]);
const FADE_MS = 520;

function httpImage(value: string | undefined): URL | undefined {
  if (!value) return;
  try {
    const resolved = new URL(value, window.location.href);
    if (["https:", "http:"].includes(resolved.protocol) && !resolved.username && !resolved.password) {
      return resolved;
    }
  } catch { /* An absent/malformed poster uses neutral colors. */ }
}

function loadImage(src: string, cors: boolean, timeoutMs = 2200) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    function finish(ready: HTMLImageElement | null) {
      window.clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      resolve(ready);
    }
    const timer = window.setTimeout(() => {
      finish(null);
      image.removeAttribute("src");
    }, timeoutMs);
    if (cors) image.crossOrigin = "anonymous";
    image.onload = () => finish(image);
    image.onerror = () => finish(null);
    image.src = src;
  });
}

function sample(image: HTMLImageElement): FilmPalette | undefined {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 24;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return pickFilmPalette(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
  } catch { /* Non-CORS artwork is safe to display, but not to read. */ }
}

function warmArtwork(artwork: string | undefined, fallbackArtwork: string | undefined): Promise<Layer> {
  const urls = new Map<string, URL>();
  for (const candidate of [artwork, fallbackArtwork]) {
    const parsed = httpImage(candidate);
    if (parsed) urls.set(parsed.href, parsed);
  }
  const key = Array.from(urls.keys()).join("|");
  if (!key) return Promise.resolve(initial);
  const cached = pending.get(key);
  if (cached) return cached;

  const load = (async () => {
    const candidates = Array.from(urls.values());
    const sampledOwners = await Promise.all(candidates.map(async (url): Promise<Layer | null> => {
      const knownCdn = CDNS.has(url.hostname) && !url.port && url.protocol === "https:";
      // The provider's CDN doesn't opt in to browser canvas access. The web host
      // can serve only allowlisted image paths through its first-party endpoint.
      const proxied = knownCdn && !("__TAURI_INTERNALS__" in window);
      const src = proxied ? `/api/film-artwork?path=${encodeURIComponent(url.pathname)}` : url.href;
      const cors = !proxied && url.origin !== window.location.origin;
      const image = await loadImage(src, cors, proxied ? 3800 : 2200);
      if (!image) return null;
      const palette = sample(image);
      return { src, cors, sampled: Boolean(palette), palette: palette ?? neutralFilmPalette };
    }));
    const best = sampledOwners.find((layer) => layer && layer.sampled) ?? sampledOwners.find(Boolean);
    if (best) return best;
    // A read-blocked image can still tint the ambient scene visually; never
    // guess a dominant hue from the title or let the prior movie color persist.
    const visible = await Promise.all(candidates.map(async (url) => (await loadImage(url.href, false))?.src));
    const src = visible.find(Boolean);
    return src ? { ...initial, src } : initial;
  })();
  pending.set(key, load);
  void load.then((theme) => {
    if (!theme.sampled && pending.get(key) === load) pending.delete(key);
  });
  if (pending.size > MAX_CACHE) pending.delete(pending.keys().next().value!);
  return load;
}

/** A stable instance survives movie switches so the previous art can fade out. */
export function FilmAmbient({ artwork, fallbackArtwork, backdropHidden = false }: { artwork?: string; fallbackArtwork?: string; backdropHidden?: boolean }) {
  const anchor = useRef<HTMLDivElement>(null);
  const sequence = useRef(0);
  const active = useRef<Layer>(initial);
  const [layers, setLayers] = useState<Frame[]>([{ ...initial, id: 0 }]);
  const last = layers.at(-1)?.id;

  useEffect(() => {
    let obsolete = false;
    void warmArtwork(artwork, fallbackArtwork).then((theme) => {
      if (obsolete || active.current === theme) return;
      const id = ++sequence.current;
      active.current = theme;
      const host = anchor.current?.parentElement;
      if (host) {
        host.style.setProperty("--film-accent", theme.palette.accent);
        host.style.setProperty("--film-ink", theme.palette.ink);
        host.style.setProperty("--film-rim", theme.palette.rim);
        host.dataset.filmPalette = theme.sampled ? "poster" : "neutral";
      }
      setLayers((current) => [...current.slice(-3), { ...theme, id }]);
    });
    return () => { obsolete = true; };
  }, [artwork, fallbackArtwork]);

  // Keep the underlay until the incoming layer is opaque. An additional rapid
  // switch can begin seamlessly on top of the still-running blend underneath.
  useEffect(() => {
    if (last == null || last === 0) return;
    const timer = window.setTimeout(() => {
      setLayers((current) => current.at(-1)?.id === last ? current.slice(-1) : current);
    }, FADE_MS + 70);
    return () => window.clearTimeout(timer);
  }, [last]);

  return (
    <div aria-hidden className="film-ambient" ref={anchor}>
      {!backdropHidden && layers.map((layer) => (
        <div key={layer.id} className="film-ambient-frame" data-film-ambient-frame={layer.id}
          style={{ "--ambient-hue": layer.palette.ambient, "--ambient-duration": `${FADE_MS}ms` } as CSSProperties}>
          {layer.src && <img src={layer.src} crossOrigin={layer.cors ? "anonymous" : undefined}
            alt="" draggable={false} className="film-ambient-art" />}
        </div>
      ))}
    </div>
  );
}
