# Optional GIF attachments for film comments

Comments can carry one optional direct GIPHY GIF rendition. The app accepts HTTPS only: `media.giphy.com`, `media0.giphy.com` through `media4.giphy.com`, or the legacy direct `i.giphy.com` GIF form. The URL is validated by the app and a matching database check. No bytes are uploaded to Supabase or proxied through Rust Movie; clients load the validated GIPHY URL directly.

## Deploy explicitly

The repository ships `supabase/migrations/20261219000000_movie_comment_gifs.sql` for a project already running the existing film-comments schema. Review it for your chosen project and apply through your usual migration workflow. Also apply the follow-up `20261219000100_allow_comment_gif_insert.sql` so authenticated users with existing column-specific INSERT grants can include the attachment. It does not grant UPDATE access, grant anonymous access, or change row-level policies. The app does not apply migrations automatically. The migration adds one nullable text column. Its `NOT VALID` check protects new inserts/updates without scanning historical rows during deployment; if the project already had a `gif_url` column, review any pre-existing values before validating the check.

Text-only posting and reading still work against the old schema. Trying to attach a GIF on that schema shows a clear migration-required error; it will not post the text and silently discard the attachment.

Before enabling GIF-only posting, inspect the installed comment-table constraints. Existing environments may enforce a non-blank body independently of this repository:

```sql
SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conrelid = 'public.movie_comments'::regclass
  AND contype = 'c';
```

The new client sends an empty string when a valid GIF is submitted without text. This is compatible with `NOT NULL` alone. A stricter body-length check or trigger may reject that insert; this migration intentionally does not loosen unidentified deployment rules. Use a caption until the deployment owner reviews those rules and explicitly chooses a compatible text-or-GIF policy. Existing row-level access, reply targets, likes, and realtime publication remain unchanged.

## Rollback

Prefer disabling the GIF composer while retaining the nullable column; old clients ignore it. If deliberately rolling back the schema, back up or export attachment references first. Removing the column discards stored links:

```sql
BEGIN;
ALTER TABLE public.movie_comments DROP CONSTRAINT IF EXISTS movie_comments_gif_url_giphy;
ALTER TABLE public.movie_comments DROP COLUMN IF EXISTS gif_url;
COMMIT;
```
