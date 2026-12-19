BEGIN;

CREATE TABLE IF NOT EXISTS public.rustmovie_site_flags (
  key text PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT false
);

INSERT INTO public.rustmovie_site_flags (key, enabled)
VALUES ('christmas_theme', false)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.rustmovie_site_flags ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.rustmovie_site_flags FROM PUBLIC, anon, authenticated;
GRANT SELECT (key, enabled) ON TABLE public.rustmovie_site_flags TO anon, authenticated;

DROP POLICY IF EXISTS rustmovie_christmas_flag_public_read ON public.rustmovie_site_flags;
CREATE POLICY rustmovie_christmas_flag_public_read ON public.rustmovie_site_flags
  FOR SELECT TO anon, authenticated USING (key = 'christmas_theme');

COMMIT;
