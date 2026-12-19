# Watch · poster color and glass

The Watch view keeps its dark layout. Its capsule controls, selected source and
episode, progress bar, and autoplay switch share a contrast-checked accent from
the poster. The movie-surface scrim and tint are purely visual: playback,
episode/source selection, and picture brightness still work independently.

The view keeps an outgoing and an incoming ambient layer through a 520 ms ease.
Pending details or poster decoding keep the old layer visible instead of
flashing the canvas. Reduced-motion disables the fade; missing or unavailable
artwork falls back to the neutral theme. The reference was the cover-to-cover
blend and readable dimming in the local ytm-rs Now Playing implementation;
no Rust code was copied.

Poster colors are sampled in the browser from a small canvas. The known KKPhim
image CDN has no browser CORS opt-in; `/api/film-artwork` serves only bounded raster
image paths from that fixed host. Both Vite dev and Vite preview install this
route; the Vercel entry point is in `api/`. A bare static server has no equivalent
route and safely falls back for CORS-blocked posters. Other image hosts are not
proxied. Neither signup data nor watch history is transmitted by this route.

Run `npm test` for palette contrast, artwork request handling, and existing
player utilities. For local production preview with the artwork route:
`npm run build && npm run preview -- --host 127.0.0.1 --port 4184 --strictPort`.
