-- Keep an empty private room briefly; make cancellation an explicit host action.
begin;

alter table public.watch_party_rooms add column empty_since timestamptz;
create index watch_party_empty_candidates on public.watch_party_rooms (empty_since)
  where empty_since is not null and closed_at is null;

create function watch_party_private.expired_empty(
  p_code uuid, p_empty_since timestamptz, p_starts_at timestamptz, p_now timestamptz
)
returns boolean language sql stable security definer set search_path = ''
as $$
  -- A visible browser heartbeats roughly every 30 seconds. Allow up to one
  -- minute to count disconnected tabs as absent, then a full ten-minute grace.
  select coalesce(
    p_empty_since <= p_now - interval '10 minutes',
    p_starts_at <= p_now - interval '11 minutes'
    and not exists (
      select 1 from public.watch_party_members m
      where m.room_code = p_code and m.last_seen_at > p_now - interval '11 minutes'
    )
  );
$$;
revoke all on function watch_party_private.expired_empty(uuid, timestamptz, timestamptz, timestamptz)
  from public, anon, authenticated;

create or replace function watch_party_private.lock_room(p_code uuid, p_allow_join boolean default false)
returns public.watch_party_rooms
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_room public.watch_party_rooms;
begin
  if auth.uid() is null then raise exception 'watch_party_auth_required'; end if;
  if not p_allow_join and not watch_party_private.can_read(p_code) then
    raise exception 'watch_party_not_member';
  end if;
  select * into v_room from public.watch_party_rooms where code = p_code for update;
  if not found then raise exception 'watch_party_not_found'; end if;
  if v_room.closed_at is not null or v_room.expires_at <= clock_timestamp()
    or watch_party_private.expired_empty(p_code, v_room.empty_since, v_room.starts_at, clock_timestamp()) then
    raise exception 'watch_party_closed';
  end if;
  if not p_allow_join and not watch_party_private.can_read(p_code) then
    raise exception 'watch_party_not_member';
  end if;
  return v_room;
end;
$$;

create or replace function public.watch_party_snapshot(p_code uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_room public.watch_party_rooms;
  v_now timestamptz := statement_timestamp();
  v_members jsonb;
  v_messages jsonb;
begin
  if auth.uid() is null then raise exception 'watch_party_auth_required'; end if;
  if not watch_party_private.can_read(p_code) then raise exception 'watch_party_not_member'; end if;
  select * into v_room from public.watch_party_rooms where code = p_code;
  if not found then raise exception 'watch_party_not_found'; end if;
  if v_room.closed_at is not null or v_room.expires_at <= v_now
    or watch_party_private.expired_empty(p_code, v_room.empty_since, v_room.starts_at, v_now) then
    raise exception 'watch_party_closed';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'userId', m.user_id, 'name', watch_party_private.display_name(m.user_id), 'seat', m.seat
  ) order by m.joined_at, m.user_id), '[]'::jsonb)
  into v_members
  from public.watch_party_members m where m.room_code = p_code;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', msg.id::text, 'userId', msg.user_id, 'name', msg.author_name,
    'body', msg.body, 'createdAt', msg.created_at
  ) order by msg.id), '[]'::jsonb)
  into v_messages
  from (
    select * from public.watch_party_messages where room_code = p_code order by id desc limit 40
  ) msg;

  return jsonb_build_object(
    'code', v_room.code, 'hostId', v_room.host_id,
    'movieSlug', v_room.movie_slug, 'movieTitle', v_room.movie_title,
    'episodeSlug', v_room.episode_slug, 'sourceKey', v_room.source_key,
    'startsAt', v_room.starts_at, 'serverNow', v_now, 'capacity', v_room.capacity,
    'members', v_members, 'messages', v_messages,
    'playback', jsonb_build_object(
      'playing', coalesce(v_room.playing, v_now >= v_room.starts_at),
      'positionSeconds', v_room.position_seconds,
      'updatedAt', coalesce(v_room.playback_at, v_room.starts_at)
    )
  );
end;
$$;

create or replace function public.watch_party_join(p_code uuid)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_room public.watch_party_rooms;
begin
  v_room := watch_party_private.lock_room(p_code, true);
  if not watch_party_private.can_read(p_code) then
    -- Keep the original host's place available when temporary guests join.
    if (select count(*) from public.watch_party_members where room_code = p_code) >=
      v_room.capacity - (case when v_user <> v_room.host_id and not exists (
        select 1 from public.watch_party_members where room_code = p_code and user_id = v_room.host_id
      ) then 1 else 0 end) then
      raise exception 'watch_party_full';
    end if;
    insert into public.watch_party_members (room_code, user_id) values (p_code, v_user);
    update public.watch_party_rooms set empty_since = null, revision = revision + 1 where code = p_code;
  else
    update public.watch_party_members set last_seen_at = clock_timestamp()
      where room_code = p_code and user_id = v_user;
    update public.watch_party_rooms set empty_since = null where code = p_code and empty_since is not null;
  end if;
  perform watch_party_private.prune_idle();
  return public.watch_party_snapshot(p_code);
end;
$$;

create or replace function watch_party_private.prune_idle()
returns void language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_candidate uuid;
begin
  if not exists (select 1 from watch_party_private.maintenance where next_run_at <= v_now)
    or not pg_try_advisory_xact_lock(47281201) then return; end if;
  update watch_party_private.maintenance set next_run_at = v_now + interval '1 minute'
    where next_run_at <= v_now;
  if not found then return; end if;

  for v_candidate in
    select r.code from public.watch_party_rooms r
    where r.expires_at <= v_now or r.closed_at <= v_now - interval '5 minutes'
      or (r.closed_at is null and (r.empty_since <= v_now - interval '10 minutes'
        or r.starts_at <= v_now - interval '11 minutes')
        and watch_party_private.expired_empty(r.code, r.empty_since, r.starts_at, v_now))
    limit 12 for update skip locked
  loop
    -- Recheck under the lock if a heartbeat just committed after the scan began.
    delete from public.watch_party_rooms r where r.code = v_candidate and (
      r.expires_at <= v_now or r.closed_at <= v_now - interval '5 minutes'
      or (r.closed_at is null and (r.empty_since <= v_now - interval '10 minutes'
        or r.starts_at <= v_now - interval '11 minutes')
        and watch_party_private.expired_empty(r.code, r.empty_since, r.starts_at, v_now))
    );
  end loop;
end;
$$;

-- Retain the 1.0.8 leave RPC, whose host action means “close room”.
create function public.watch_party_depart(p_code uuid)
returns void language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_now timestamptz;
begin
  if v_user is null then raise exception 'watch_party_auth_required'; end if;
  if not watch_party_private.can_read(p_code) then return; end if;
  perform watch_party_private.lock_room(p_code);
  v_now := clock_timestamp();
  delete from public.watch_party_members where room_code = p_code and user_id = v_user;
  if found then
    update public.watch_party_rooms r set
      empty_since = case when not exists (
        select 1 from public.watch_party_members m
        where m.room_code = p_code and m.last_seen_at > v_now - interval '1 minute'
      ) then v_now else null end,
      revision = r.revision + 1
    where code = p_code;
  end if;
  perform watch_party_private.prune_idle();
end;
$$;

-- Do not let a heartbeat from a still-present member leave the room marked empty.
create or replace function public.watch_party_heartbeat(p_code uuid)
returns void language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform watch_party_private.lock_room(p_code);
  update public.watch_party_members set last_seen_at = clock_timestamp()
    where room_code = p_code and user_id = auth.uid()
      and last_seen_at <= clock_timestamp() - interval '15 seconds';
  update public.watch_party_rooms set empty_since = null where code = p_code and empty_since is not null;
  perform watch_party_private.prune_idle();
end;
$$;

create function public.watch_party_cancel(p_code uuid)
returns void language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_room public.watch_party_rooms;
begin
  -- The original host can cancel even after explicitly leaving the room.
  if auth.uid() is null then raise exception 'watch_party_auth_required'; end if;
  if not watch_party_private.can_read(p_code) and not exists (
    select 1 from public.watch_party_rooms where code = p_code and host_id = auth.uid()
  ) then raise exception 'watch_party_not_member'; end if;
  v_room := watch_party_private.lock_room(p_code, true);
  if v_room.host_id <> auth.uid() then raise exception 'watch_party_not_host'; end if;
  update public.watch_party_rooms set closed_at = clock_timestamp(), revision = revision + 1 where code = p_code;
  perform watch_party_private.prune_idle();
end;
$$;
revoke all on function public.watch_party_depart(uuid), public.watch_party_cancel(uuid) from public, anon, authenticated;
grant execute on function public.watch_party_depart(uuid), public.watch_party_cancel(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
