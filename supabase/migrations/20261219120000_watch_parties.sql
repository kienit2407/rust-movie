-- RustMovie private invite rooms. Only authenticated RPCs write; only
-- room members can read a room row, including through Realtime.
begin;

create schema if not exists watch_party_private;
revoke all on schema watch_party_private from public, anon, authenticated;

create table public.watch_party_rooms (
  code uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users(id) on delete cascade,
  movie_slug text not null,
  movie_title text not null,
  episode_slug text not null,
  source_key text not null,
  created_at timestamptz not null default clock_timestamp(),
  starts_at timestamptz not null,
  expires_at timestamptz not null,
  capacity integer not null check (capacity in (2, 3, 10)),
  revision bigint not null default 0,
  closed_at timestamptz,
  playing boolean,
  position_seconds double precision not null default 0,
  playback_at timestamptz,
  check (position_seconds between 0 and 43200),
  check (expires_at > starts_at),
  check ((playing is null) = (playback_at is null))
);

create index watch_party_rooms_host_lookup on public.watch_party_rooms (host_id, created_at desc);
create index watch_party_rooms_expiry on public.watch_party_rooms (expires_at);

create table public.watch_party_members (
  room_code uuid not null references public.watch_party_rooms(code) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  seat integer check (seat between 1 and 10),
  joined_at timestamptz not null default clock_timestamp(),
  primary key (room_code, user_id),
  unique (room_code, seat)
);

create table public.watch_party_messages (
  id bigint generated always as identity primary key,
  room_code uuid not null references public.watch_party_rooms(code) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null,
  body text not null check (char_length(body) between 1 and 280),
  created_at timestamptz not null default clock_timestamp()
);

create index watch_party_messages_recent on public.watch_party_messages (room_code, id desc);

alter table public.watch_party_rooms enable row level security;
alter table public.watch_party_members enable row level security;
alter table public.watch_party_messages enable row level security;
revoke all on public.watch_party_rooms, public.watch_party_members, public.watch_party_messages
  from public, anon, authenticated;
revoke all on sequence public.watch_party_messages_id_seq from public, anon, authenticated;
grant select on public.watch_party_rooms to authenticated;

create function watch_party_private.can_read(p_code uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.watch_party_members as m
    where m.room_code = p_code and m.user_id = auth.uid()
  );
$$;

revoke all on function watch_party_private.can_read(uuid) from public, anon, authenticated;
grant usage on schema watch_party_private to authenticated;
grant execute on function watch_party_private.can_read(uuid) to authenticated;

create policy watch_party_member_room_read on public.watch_party_rooms
  for select to authenticated using (watch_party_private.can_read(code));

create function watch_party_private.display_name(p_user uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select left(nullif(btrim(p.display_name), ''), 60) from public.profiles p where p.id = p_user),
    'Khán giả'
  );
$$;

-- Locks one room before any capacity/seat/playback change. All writers hold
-- the same lock, so capacity checks and seat swaps need no optimistic guess.
-- The authorization lookup comes first so strangers cannot lock rooms.
create function watch_party_private.lock_room(p_code uuid, p_allow_join boolean default false)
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
  if v_room.closed_at is not null or v_room.expires_at <= clock_timestamp() then
    raise exception 'watch_party_closed';
  end if;
  if not p_allow_join and not watch_party_private.can_read(p_code) then
    raise exception 'watch_party_not_member';
  end if;
  return v_room;
end;
$$;

create function watch_party_private.signal_room(p_code uuid)
returns void language sql volatile security definer set search_path = ''
as $$
  update public.watch_party_rooms set revision = revision + 1 where code = p_code;
$$;

revoke all on function watch_party_private.display_name(uuid),
  watch_party_private.lock_room(uuid, boolean), watch_party_private.signal_room(uuid)
  from public, anon, authenticated;

create function public.watch_party_snapshot(p_code uuid)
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
  if v_room.closed_at is not null or v_room.expires_at <= v_now then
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

create function public.watch_party_create(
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
  if (select count(*) from public.watch_party_rooms r
      where r.host_id = v_user and r.closed_at is null and r.expires_at > v_now) >= 5
    or (select count(*) from public.watch_party_rooms r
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

create function public.watch_party_join(p_code uuid)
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
  end if;
  return public.watch_party_snapshot(p_code);
end;
$$;

create function public.watch_party_seat(p_code uuid, p_seat integer)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_room public.watch_party_rooms;
begin
  v_room := watch_party_private.lock_room(p_code);
  if p_seat is null or p_seat not between 1 and v_room.capacity then
    raise exception 'watch_party_invalid_seat';
  end if;

  if exists (
    select 1 from public.watch_party_members
    where room_code = p_code and seat = p_seat and user_id <> v_user
  ) then
    raise exception 'watch_party_seat_taken';
  end if;
  update public.watch_party_members set seat = p_seat
    where room_code = p_code and user_id = v_user and seat is distinct from p_seat;
  if found then perform watch_party_private.signal_room(p_code); end if;
  return public.watch_party_snapshot(p_code);
end;
$$;

create function public.watch_party_send(p_code uuid, p_body text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_body text := btrim(p_body);
  v_now timestamptz;
begin
  perform watch_party_private.lock_room(p_code);
  if v_body is null or char_length(v_body) not between 1 and 280 or v_body ~ '[[:cntrl:]]' then
    raise exception 'watch_party_invalid_message';
  end if;

  v_now := clock_timestamp();
  if exists (
    select 1 from public.watch_party_messages
    where room_code = p_code and user_id = v_user and created_at > v_now - interval '1 second'
  ) then
    raise exception 'watch_party_chat_rate';
  end if;

  insert into public.watch_party_messages (room_code, user_id, author_name, body, created_at)
  values (p_code, v_user, watch_party_private.display_name(v_user), v_body, v_now);
  delete from public.watch_party_messages where id in (
    select id from public.watch_party_messages where room_code = p_code order by id desc offset 80
  );

  perform watch_party_private.signal_room(p_code);
  return public.watch_party_snapshot(p_code);
end;
$$;

create function public.watch_party_playback(p_code uuid, p_playing boolean, p_position_seconds double precision)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_room public.watch_party_rooms;
  v_now timestamptz;
begin
  v_room := watch_party_private.lock_room(p_code);
  if v_room.host_id <> auth.uid() then raise exception 'watch_party_not_host'; end if;
  v_now := clock_timestamp();
  if v_room.starts_at > v_now then raise exception 'watch_party_not_started'; end if;
  if p_playing is null or p_position_seconds is null or p_position_seconds not between 0 and 43200 then
    raise exception 'watch_party_invalid_position';
  end if;

  update public.watch_party_rooms
  set playing = p_playing, position_seconds = p_position_seconds, playback_at = v_now, revision = revision + 1
  where code = p_code;
  return public.watch_party_snapshot(p_code);
end;
$$;

create function public.watch_party_leave(p_code uuid)
returns void language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_room public.watch_party_rooms;
begin
  if v_user is null then raise exception 'watch_party_auth_required'; end if;
  if not watch_party_private.can_read(p_code) then return; end if;
  v_room := watch_party_private.lock_room(p_code, true);
  if v_room.host_id = v_user then
    update public.watch_party_rooms set closed_at = clock_timestamp(), revision = revision + 1 where code = p_code;
  else
    delete from public.watch_party_members where room_code = p_code and user_id = v_user;
    if found then perform watch_party_private.signal_room(p_code); end if;
  end if;
end;
$$;

revoke all on function public.watch_party_create(text, text, text, text, timestamptz, integer),
  public.watch_party_join(uuid), public.watch_party_snapshot(uuid), public.watch_party_seat(uuid, integer),
  public.watch_party_send(uuid, text), public.watch_party_playback(uuid, boolean, double precision),
  public.watch_party_leave(uuid) from public, anon, authenticated;
grant execute on function public.watch_party_create(text, text, text, text, timestamptz, integer),
  public.watch_party_join(uuid), public.watch_party_snapshot(uuid), public.watch_party_seat(uuid, integer),
  public.watch_party_send(uuid, text), public.watch_party_playback(uuid, boolean, double precision),
  public.watch_party_leave(uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime' and not puballtables)
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'watch_party_rooms'
    ) then
    alter publication supabase_realtime add table public.watch_party_rooms;
  end if;
end;
$$;

notify pgrst, 'reload schema';

commit;
