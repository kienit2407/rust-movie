-- Optional, additive support for one directly hosted GIPHY GIF per comment.
-- This migration does not modify body constraints, grants, policies, or realtime.
BEGIN;

ALTER TABLE public.movie_comments ADD COLUMN IF NOT EXISTS gif_url text;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.movie_comments'::regclass
      AND conname = 'movie_comments_gif_url_giphy'
  ) THEN
    ALTER TABLE public.movie_comments
      ADD CONSTRAINT movie_comments_gif_url_giphy
      CHECK (
        gif_url IS NULL OR (
          char_length(gif_url) <= 2048 AND
          gif_url COLLATE "C" ~
            $giphy$^https://(media[0-4]?\.giphy\.com/media/(v1\.[A-Za-z0-9_-]+/)?[A-Za-z0-9_/-]+|i\.giphy\.com/[A-Za-z0-9_-]+)\.gif([?][A-Za-z0-9._~%=&+/-]+)?$$giphy$
        )
      ) NOT VALID;
  END IF;
END;
$migration$;

COMMIT;
