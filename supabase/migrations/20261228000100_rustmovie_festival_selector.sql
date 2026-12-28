BEGIN;

-- Preserve existing Christmas settings and add only the new selector.
ALTER TABLE public.rustmovie_site_flags ADD COLUMN IF NOT EXISTS value text;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.rustmovie_site_flags'::regclass AND conname = 'rustmovie_festival_value_check') THEN
    ALTER TABLE public.rustmovie_site_flags ADD CONSTRAINT rustmovie_festival_value_check CHECK (
      key <> 'festival_theme' OR value IS NULL OR value IN ('none', 'christmas', 'new_year', 'lunar_new_year')
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'rustmovie_site_flags' AND policyname = 'rustmovie_festival_flag_public_read') THEN
    CREATE POLICY rustmovie_festival_flag_public_read ON public.rustmovie_site_flags
      FOR SELECT TO anon, authenticated USING (key = 'festival_theme');
  END IF;
END $$;

INSERT INTO public.rustmovie_site_flags (key, enabled, value)
VALUES ('festival_theme', false, NULL)
ON CONFLICT (key) DO NOTHING;

GRANT SELECT (value) ON TABLE public.rustmovie_site_flags TO anon, authenticated;

COMMIT;
