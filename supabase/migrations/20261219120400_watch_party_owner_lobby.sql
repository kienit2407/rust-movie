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

-- The existing create RPC still serves deployed 1.0.8 clients. New clients
-- use this compatibility wrapper until the separate legacy rollout is retired.
create function public.watch_party_create_single(
  p_movie_slug text, p_movie_title text, p_episode_slug text, p_source_key text,
  p_starts_at timestamptz, p_capacity integer
)
returns uuid language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'watch_party_auth_required'; end if;
  -- Same lock as legacy create: the delegated lock is re-entrant.
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));
  if watch_party_private.reusable_owned_room(v_user, clock_timestamp()) is not null then
    raise exception 'watch_party_owner_has_room';
  end if;
  return public.watch_party_create(
    p_movie_slug, p_movie_title, p_episode_slug, p_source_key, p_starts_at, p_capacity
  );
end;
$$;
revoke all on function public.watch_party_create_single(text, text, text, text, timestamptz, integer)
  from public, anon, authenticated;
grant execute on function public.watch_party_create_single(text, text, text, text, timestamptz, integer)
  to authenticated;

notify pgrst, 'reload schema';
commit;
