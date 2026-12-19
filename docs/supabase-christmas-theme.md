# RustMovie Christmas theme switch

Migration: `supabase/migrations/20261219000200_rustmovie_christmas_flag.sql`.
It seeds `christmas_theme` as `false` and preserves the current value on reruns.
There is no calendar-based activation.

In the RustMovie Supabase project's SQL Editor, use an admin session:

```sql
UPDATE public.rustmovie_site_flags SET enabled = true WHERE key = 'christmas_theme';
```

To turn the theme off, run the same statement with `false`. Verify the actual value with:

```sql
SELECT key, enabled FROM public.rustmovie_site_flags WHERE key = 'christmas_theme';
```

The web app reads `/rest/v1/rustmovie_site_flags?select=enabled&key=eq.christmas_theme` through its configured public Supabase client. The browser should only enable the theme for an explicit `true`. A missing row, an unavailable server, or a missing migration leaves it off. Anonymous and signed-in browsers can read this flag but cannot write it. Do not put an admin/service key in the website.

Open tabs recheck about once a minute while visible, and on return after the refresh cooldown. Reloading the page reads the current setting immediately. The local build can optionally use `VITE_RUSTMOVIE_LOCAL_PREVIEW=1` to show the decoration on loopback only with `?previewChristmas=1` before the hash. This does not read or write the live flag. Do not set that optional build variable on production.
