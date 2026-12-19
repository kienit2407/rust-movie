-- Recover an owner's open room by account and limit future hosts to one.
begin;

create function watch_party_private.reusable_owned_room(p_host uuid, p_now timestamptz)
returns uuid language sql stable security definer set search_path = ''
as $$
  select r.code from public.watch_party_rooms r
  where r.host_id = p_host
    and r.closed_at is null
    and r.expires_at > p_now
    and not watch_party_private.expired_empty(r.code, r.empty_since, r.starts_at, p_now)
  order by r.created_at desc, r.code desc
  limit 1;
$$;
revoke all on function watch_party_private.reusable_owned_room(uuid, timestamptz)
  from public, anon, authenticated;

create function public.watch_party_my_room()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_code uuid;
begin
  if v_user is null then raise exception 'watch_party_auth_required'; end if;
  v_code := watch_party_private.reusable_owned_room(v_user, statement_timestamp());
  return (
    select jsonb_build_object(
      'code', r.code, 'movieTitle', r.movie_title, 'movieSlug', r.movie_slug,
      'startsAt', r.starts_at, 'capacity', r.capacity, 'expiresAt', r.expires_at,
      'memberCount', (select count(*) from public.watch_party_members m where m.room_code = r.code)
    )
    from public.watch_party_rooms r where r.code = v_code
  );
end;
$$;
revoke all on function public.watch_party_my_room() from public, anon, authenticated;
grant execute on function public.watch_party_my_room() to authenticated;

create or replace function public.watch_party_create(
  p_movie_slug text, p_movie_title text, p_episode_slug text, p_source_key text,
  p_starts_at timestamptz, p_capacity integer
)
returns uuid language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_start timestamptz;
  v_code uuid;
begin
  if v_user is null then raise exception 'watch_party_auth_required'; end if;
  if p_capacity is null or p_capacity not in (2, 3, 10) then
    raise exception 'watch_party_invalid_capacity';
  end if;
  if p_starts_at is null or p_starts_at < v_now - interval '45 seconds'
    or p_starts_at > v_now + interval '7 days' then
    raise exception 'watch_party_invalid_time';
  end if;
  if p_movie_slug is null or p_movie_slug !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$'
    or p_movie_title is null or char_length(btrim(p_movie_title)) not between 1 and 180
    or p_movie_title ~ '[[:cntrl:]]'
    or p_episode_slug is null or char_length(btrim(p_episode_slug)) not between 1 and 120
    or p_episode_slug ~ '[[:cntrl:]]'
    or p_source_key is null or char_length(btrim(p_source_key)) not between 1 and 160
    or p_source_key ~ '[[:cntrl:]]' then
    raise exception 'watch_party_invalid_movie';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));
  if watch_party_private.reusable_owned_room(v_user, clock_timestamp()) is not null then
    raise exception 'watch_party_owner_has_room';
  end if;
  if (select count(*) from public.watch_party_rooms r
      where r.host_id = v_user and r.created_at >= v_now - interval '1 hour') >= 12 then
    raise exception 'watch_party_room_limit';
  end if;

  -- Incremental housekeeping; no extensions or scheduled jobs required.
  delete from public.watch_party_rooms r where r.code in (
    select old.code from public.watch_party_rooms old where old.expires_at <= v_now
    order by old.expires_at limit 12 for update skip locked
  );

  v_start := greatest(p_starts_at, v_now);
  insert into public.watch_party_rooms (
    host_id, movie_slug, movie_title, episode_slug, source_key, starts_at, expires_at, capacity
  ) values (
    v_user, p_movie_slug, btrim(p_movie_title), btrim(p_episode_slug), btrim(p_source_key),
    v_start, v_start + interval '12 hours', p_capacity
  ) returning code into v_code;
  insert into public.watch_party_members (room_code, user_id) values (v_code, v_user);
  return v_code;
end;
$$;

notify pgrst, 'reload schema';
commit;
