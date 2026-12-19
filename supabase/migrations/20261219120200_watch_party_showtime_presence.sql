-- Host showtime and episode controls, plus bounded presence-based garbage collection.
begin;

alter table public.watch_party_members add column last_seen_at timestamptz not null default clock_timestamp();
create index watch_party_member_presence on public.watch_party_members (room_code, last_seen_at desc);
create index watch_party_idle_candidates on public.watch_party_rooms (starts_at) where closed_at is null;
create index watch_party_closed_candidates on public.watch_party_rooms (closed_at) where closed_at is not null;

create table watch_party_private.maintenance (
  singleton boolean primary key default true check (singleton),
  next_run_at timestamptz not null default '-infinity'
);
insert into watch_party_private.maintenance default values;
revoke all on watch_party_private.maintenance from public, anon, authenticated;

-- All calls share a one-minute lease. Delete at most 12 per pass; membership and
-- chat cascade. Room locks synchronize with heartbeat and other room writes.
create function watch_party_private.prune_idle()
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
      or (r.closed_at is null and r.starts_at <= v_now - interval '5 minutes' and not exists (
        select 1 from public.watch_party_members m
        where m.room_code = r.code and m.last_seen_at > v_now - interval '5 minutes'
      ))
    limit 12 for update skip locked
  loop
    -- Recheck under the lock if a heartbeat just committed after the scan began.
    delete from public.watch_party_rooms r where r.code = v_candidate and (
      r.expires_at <= v_now or r.closed_at <= v_now - interval '5 minutes'
      or (r.closed_at is null and r.starts_at <= v_now - interval '5 minutes' and not exists (
        select 1 from public.watch_party_members m
        where m.room_code = r.code and m.last_seen_at > v_now - interval '5 minutes'
      ))
    );
  end loop;
end;
$$;

create function public.watch_party_heartbeat(p_code uuid)
returns void language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform watch_party_private.lock_room(p_code);
  update public.watch_party_members set last_seen_at = clock_timestamp()
    where room_code = p_code and user_id = auth.uid()
      and last_seen_at <= clock_timestamp() - interval '15 seconds';
  perform watch_party_private.prune_idle();
end;
$$;

-- Keep the initial and returning member lease current on every successful join.
create or replace function public.watch_party_join(p_code uuid)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_room public.watch_party_rooms;
begin
  v_room := watch_party_private.lock_room(p_code, true);
  if not watch_party_private.can_read(p_code) then
    if (select count(*) from public.watch_party_members where room_code = p_code) >= v_room.capacity then
      raise exception 'watch_party_full';
    end if;
    insert into public.watch_party_members (room_code, user_id) values (p_code, v_user);
    perform watch_party_private.signal_room(p_code);
  else
    update public.watch_party_members set last_seen_at = clock_timestamp()
      where room_code = p_code and user_id = v_user;
  end if;
  perform watch_party_private.prune_idle();
  return public.watch_party_snapshot(p_code);
end;
$$;

create function watch_party_private.prune_after_create()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform watch_party_private.prune_idle();
  return null;
end;
$$;
create trigger watch_party_prune_after_create after insert on public.watch_party_rooms
  for each statement execute function watch_party_private.prune_after_create();

create function public.watch_party_episode(p_code uuid, p_episode_slug text, p_source_key text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_room public.watch_party_rooms;
  v_now timestamptz;
begin
  v_room := watch_party_private.lock_room(p_code);
  if v_room.host_id <> auth.uid() then raise exception 'watch_party_not_host'; end if;
  if p_episode_slug is null or char_length(btrim(p_episode_slug)) not between 1 and 120
    or p_episode_slug ~ '[[:cntrl:]]'
    or p_source_key is null or char_length(btrim(p_source_key)) not between 1 and 160
    or p_source_key ~ '[[:cntrl:]]' then raise exception 'watch_party_invalid_movie'; end if;

  v_now := clock_timestamp();
  update public.watch_party_rooms
  set episode_slug = btrim(p_episode_slug), source_key = btrim(p_source_key),
    position_seconds = 0,
    playing = case when v_now >= starts_at then coalesce(playing, true) else null end,
    playback_at = case when v_now >= starts_at then v_now else null end,
    revision = revision + 1
  where code = p_code and (episode_slug, source_key) is distinct from (btrim(p_episode_slug), btrim(p_source_key));
  return public.watch_party_snapshot(p_code);
end;
$$;

create function public.watch_party_start(p_code uuid)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_room public.watch_party_rooms;
  v_now timestamptz;
begin
  v_room := watch_party_private.lock_room(p_code);
  if v_room.host_id <> auth.uid() then raise exception 'watch_party_not_host'; end if;
  v_now := clock_timestamp();
  -- Set an explicit playback anchor: the statement timestamp used by the
  -- snapshot may precede this clock value by a fraction of a second.
  update public.watch_party_rooms
  set starts_at = v_now, expires_at = v_now + interval '12 hours',
    playing = true, playback_at = v_now, position_seconds = 0, revision = revision + 1
  where code = p_code and starts_at > v_now;
  return public.watch_party_snapshot(p_code);
end;
$$;

revoke all on function watch_party_private.prune_idle(), watch_party_private.prune_after_create()
 from public, anon, authenticated;
revoke all on function public.watch_party_episode(uuid, text, text), public.watch_party_start(uuid),
 public.watch_party_heartbeat(uuid) from public, anon, authenticated;
grant execute on function public.watch_party_episode(uuid, text, text), public.watch_party_start(uuid),
 public.watch_party_heartbeat(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
