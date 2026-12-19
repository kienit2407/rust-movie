-- Keep the existing column-scoped comment permissions: allow writing the
-- optional GIF only on INSERT, through the existing authenticated RLS policy.
GRANT INSERT (gif_url) ON TABLE public.movie_comments TO authenticated;
