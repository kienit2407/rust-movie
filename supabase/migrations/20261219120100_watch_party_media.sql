-- Let the host choose a different catalogue movie, episode or source before showtime.
begin;

create function public.watch_party_media(
  p_code uuid, p_movie_slug text, p_movie_title text, p_episode_slug text, p_source_key text
)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_room public.watch_party_rooms;
begin
  v_room := watch_party_private.lock_room(p_code);
  if v_room.host_id <> auth.uid() then raise exception 'watch_party_not_host'; end if;
  if v_room.starts_at <= clock_timestamp() then raise exception 'watch_party_already_started'; end if;

  -- Same catalogue metadata contract as watch_party_create. No playback URL is accepted.
  if p_movie_slug is null or p_movie_slug !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$'
    or p_movie_title is null or char_length(btrim(p_movie_title)) not between 1 and 180
    or p_movie_title ~ '[[:cntrl:]]'
    or p_episode_slug is null or char_length(btrim(p_episode_slug)) not between 1 and 120
    or p_episode_slug ~ '[[:cntrl:]]'
    or p_source_key is null or char_length(btrim(p_source_key)) not between 1 and 160
    or p_source_key ~ '[[:cntrl:]]' then
    raise exception 'watch_party_invalid_movie';
  end if;

  update public.watch_party_rooms
  set movie_slug = p_movie_slug, movie_title = btrim(p_movie_title),
      episode_slug = btrim(p_episode_slug), source_key = btrim(p_source_key), revision = revision + 1
  where code = p_code and
    (movie_slug, movie_title, episode_slug, source_key) is distinct from
    (p_movie_slug, btrim(p_movie_title), btrim(p_episode_slug), btrim(p_source_key));
  return public.watch_party_snapshot(p_code);
end;
$$;

revoke all on function public.watch_party_media(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.watch_party_media(uuid, text, text, text, text) to authenticated;

notify pgrst, 'reload schema';
commit;
