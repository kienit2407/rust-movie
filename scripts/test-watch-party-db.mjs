import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// Optional test tool only; this module is never bundled into RustMovie.
const { PGlite } = await import(process.env.PGLITE_MODULE || "@electric-sql/pglite");
const db = new PGlite();
const host = "10000000-0000-4000-8000-000000000001";
const guest = "10000000-0000-4000-8000-000000000002";
const third = "10000000-0000-4000-8000-000000000003";
const outsider = "10000000-0000-4000-8000-000000000004";
const synthetic = [host,guest,third,outsider,...Array.from({ length: 12 }, (_, index) =>
  "10000000-0000-4000-8000-" + (5 + index).toString().padStart(12, "0"))];

let checks = 0;
function equal(actual, expected) { assert.deepEqual(actual, expected); checks++; }
async function rejects(promise, pattern) { await assert.rejects(promise, pattern); checks++; }

try {
  await db.exec("\
    create role anon; create role authenticated; create schema auth;\
    create table auth.users(id uuid primary key);\
    create table public.profiles(id uuid primary key, display_name text);\
    create function auth.uid() returns uuid language sql stable as $$\
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid\
    $$;\
    alter default privileges in schema public grant all on tables to anon, authenticated;\
    alter default privileges in schema public grant all on sequences to anon, authenticated;\
    alter default privileges in schema public grant execute on functions to anon, authenticated;\
    create publication supabase_realtime;");

  const migration = new URL("../supabase/migrations/20261219120000_watch_parties.sql", import.meta.url);
  await db.exec(await readFile(migration, "utf8"));
  const mediaMigration = new URL("../supabase/migrations/20261219120100_watch_party_media.sql", import.meta.url);
  await db.exec(await readFile(mediaMigration, "utf8"));
  const presenceMigration = new URL("../supabase/migrations/20261219120200_watch_party_showtime_presence.sql", import.meta.url);
  await db.exec(await readFile(presenceMigration, "utf8"));
  const keepRoomMigration = new URL("../supabase/migrations/20261219120300_watch_party_keep_room.sql", import.meta.url);
  await db.exec(await readFile(keepRoomMigration, "utf8"));
  for (const id of synthetic) await db.query("insert into auth.users values ($1)", [id]);
  await db.query("insert into public.profiles values ($1,'Chủ phòng'),($2,'Khách mời')", [host,guest]);

  function as(id, fn) {
    return db.transaction(async (tx) => {
      await tx.exec(id ? "set local role authenticated" : "set local role anon");
      if (id) await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [id]);
      return await fn(tx);
    });
  }

  async function rpc(id, name, ...args) {
    return as(id, async (tx) => {
      const params = args.map((_, i) => "$" + (i+1)).join(",");
      return (await tx.query("select public.watch_party_" + name + "(" + params + ") as value", args)).rows[0].value;
    });
  }

  const future = () => new Date(Date.now() + 120_000).toISOString();
  const create = (id, capacity = 2, startsAt = future(), title = "Đêm chiếu", slug = "conan") =>
    rpc(id, "create", slug, title, "index-0", "1", startsAt, capacity);

  const code = await create(host);
  assert.match(code, /^[0-9a-f-]{36}$/); checks++;
  await rejects(create(null), /permission denied/);
  await rejects(create(host, 4), /watch_party_invalid_capacity/);
  await rejects(create(host, 2, new Date(Date.now() - 120_000).toISOString()), /watch_party_invalid_time/);
  await rejects(create(host, 2, future(), "Đêm chiếu", "/xem-phim/?x=1"), /watch_party_invalid_movie/);
  await rejects(rpc(outsider, "snapshot", code), /watch_party_not_member/);
  await rejects(rpc(outsider, "snapshot", "00000000-0000-4000-8000-000000000001"), /watch_party_not_member/);
  await rejects(rpc(outsider, "seat", code, 1), /watch_party_not_member/);
  await rejects(rpc(outsider, "send", code, "test"), /watch_party_not_member/);
  await rejects(as(null, tx=>tx.query("select * from public.watch_party_rooms")), /permission denied/);
  await rejects(as(outsider, tx=>tx.query("select * from public.watch_party_members")), /permission denied/);
  await rejects(as(outsider, tx=>tx.query("select * from public.watch_party_messages")), /permission denied/);
  await rejects(as(outsider, tx=>tx.query("select * from public.watch_party_messages_id_seq")), /permission denied/);
  await rejects(as(outsider, tx=>tx.query("select watch_party_private.display_name($1)", [host])), /permission denied/);

  equal((await as(outsider, tx=>tx.query("select code from public.watch_party_rooms"))).rows, []);
  equal((await as(host, tx=>tx.query("select code from public.watch_party_rooms"))).rows, [{ code }]);
  await rejects(as(host, tx=>tx.query("update public.watch_party_rooms set capacity = 10 where code = $1", [code])), /permission denied/);
  const publish = await db.query("select tablename from pg_publication_tables where pubname = 'supabase_realtime'");
  equal(publish.rows, [{ tablename: "watch_party_rooms" }]);

  let snapshot = await rpc(host, "snapshot", code);
  equal(snapshot.members, [{ userId: host, name: "Chủ phòng", seat: null }]);
  equal(snapshot.capacity, 2);
  equal(snapshot.sourceKey, "1");
  equal(snapshot.episodeSlug,"index-0");
  equal(snapshot.movieSlug,"conan");
  equal(snapshot.movieTitle,"Đêm chiếu");
  equal(snapshot.playback, { playing: false, positionSeconds: 0, updatedAt: snapshot.startsAt });
  equal(new Date(snapshot.serverNow).getTime() < new Date(snapshot.startsAt).getTime(), true);
  await rejects(rpc(host, "playback", code, true, 5), /watch_party_not_started/);

  snapshot = await rpc(guest, "join", code);
  equal(snapshot.members.map(x=>x.userId), [host, guest]);
  equal((await rpc(guest, "join", code)).members.length, 2);
  await rejects(rpc(third, "join", code), /watch_party_full/);
  await rejects(rpc(guest, "seat", code, 3), /watch_party_invalid_seat/);
  await rpc(host, "seat", code, 1);
  await rejects(rpc(guest, "seat", code, 1), /watch_party_seat_taken/);
  await rpc(guest, "seat", code, 2);
  await rejects(rpc(host, "seat", code, 2), /watch_party_seat_taken/);
  equal((await rpc(host, "snapshot", code)).members.map(x=>x.seat), [1,2]);
  const revBefore = (await as(host, tx=>tx.query("select revision from public.watch_party_rooms where code = $1",[code]))).rows[0].revision;
  await rejects(rpc(guest, "send", code, " "), /watch_party_invalid_message/);
  await rejects(rpc(guest, "send", code, "a".repeat(281)), /watch_party_invalid_message/);
  await rejects(rpc(guest, "send", code, "test\nnext"), /watch_party_invalid_message/);
  snapshot = await rpc(guest, "send", code, " Hay quá! ");
  equal(snapshot.messages[0].body, "Hay quá!");
  equal(snapshot.messages[0].name, "Khách mời");
  equal(typeof snapshot.messages[0].id, "string");
  equal((await rpc(host, "snapshot", code)).messages[0].body, "Hay quá!");
  await rejects(rpc(guest, "send", code, "Spam"), /watch_party_chat_rate/);
  const revAfter = (await as(host,tx=>tx.query("select revision from public.watch_party_rooms where code = $1",[code]))).rows[0].revision;
  equal(BigInt(revAfter) > BigInt(revBefore), true);

  const changeMedia = (id, slug = "sky-cinema", title = " Phim mới ", episode = " index-1 ", source = " 0 ") =>
    rpc(id, "media", code, slug, title, episode, source);
  const getRevision = async () => BigInt((await as(host, tx =>
    tx.query("select revision from public.watch_party_rooms where code = $1", [code]))).rows[0].revision);
  await rejects(changeMedia(null), /permission denied/);
  await rejects(changeMedia(outsider), /watch_party_not_member/);
  await rejects(changeMedia(guest), /watch_party_not_host/);
  await rejects(changeMedia(host, "https://example.test/video"), /watch_party_invalid_movie/);
  await rejects(changeMedia(host, "sky-cinema", "", "index-1"), /watch_party_invalid_movie/);
  await rejects(changeMedia(host, "sky-cinema", "Phim mới", "\nindex-1"), /watch_party_invalid_movie/);
  await rejects(changeMedia(host, "sky-cinema", "Phim mới", "index-1", null), /watch_party_invalid_movie/);
  equal(await getRevision(), BigInt(revAfter));
  const previousMedia = snapshot;
  snapshot = await changeMedia(host);
  equal([snapshot.movieSlug,snapshot.movieTitle,snapshot.episodeSlug,snapshot.sourceKey],
    ["sky-cinema","Phim mới","index-1","0"]);
  equal([snapshot.code,snapshot.hostId,snapshot.capacity,snapshot.startsAt],
    [previousMedia.code,previousMedia.hostId,previousMedia.capacity,previousMedia.startsAt]);
  equal(snapshot.members, previousMedia.members);
  equal(snapshot.messages, previousMedia.messages);
  equal(snapshot.playback, previousMedia.playback);
  equal((await rpc(guest, "snapshot", code)).movieSlug, "sky-cinema");
  equal(await getRevision(), BigInt(revAfter) + 1n);
  await changeMedia(host);
  equal(await getRevision(), BigInt(revAfter) + 1n);

  // Simulate reaching showtime in the fixture without waiting two minutes.
  await db.query("update public.watch_party_rooms set starts_at = clock_timestamp() - interval '20 seconds' where code = $1", [code]);
  snapshot = await rpc(guest, "snapshot", code);
  equal(snapshot.playback, { playing: true, positionSeconds: 0, updatedAt: snapshot.startsAt });
  await rejects(changeMedia(host, "another-movie"), /watch_party_already_started/);
  equal((await rpc(guest, "snapshot", code)).movieSlug, "sky-cinema");
  equal(await getRevision(), BigInt(revAfter) + 1n);
  await rejects(rpc(guest, "playback", code, false, 700), /watch_party_not_host/);
  await rejects(rpc(host, "playback", code, false, -1), /watch_party_invalid_position/);
  await rejects(rpc(host, "playback", code, true, "NaN"), /watch_party_invalid_position/);
  snapshot = await rpc(host, "playback", code, false, 90.5);
  equal(snapshot.playback.playing, false);
  equal(snapshot.playback.positionSeconds, 90.5);
  equal((await rpc(guest, "snapshot", code)).playback, snapshot.playback);

  await rpc(guest, "depart", code);
  equal((await rpc(host, "snapshot", code)).members.length, 1);
  await rejects(rpc(guest, "snapshot", code), /watch_party_not_member/);
  equal((await as(guest, tx=>tx.query("select code from public.watch_party_rooms"))).rows, []);
  await db.query("update public.watch_party_messages set created_at = clock_timestamp() where room_code = $1 and user_id = $2", [code, guest]);
  await rpc(guest, "join", code);
  await rejects(rpc(guest, "send", code, "Still rate-limited after rejoin"), /watch_party_chat_rate/);
  await rpc(guest, "depart", code);
  equal((await rpc(third, "join", code)).members.length, 2);
  equal((await rpc(third, "seat", code, 2)).members.map(x=>x.seat), [1,2]);

  // Test bounded history with a seeded backlog and normal guest send.
  await db.query("insert into public.watch_party_messages(room_code,user_id,author_name,body,created_at) select $1,$2,'Khách',concat('Đoạn ',g),clock_timestamp() - interval '1 minute' from generate_series(1,90) g",[code, third]);
  const history = (await rpc(third, "send", code, "Gần nhất")).messages;
  equal(history.length, 40);
  equal(history.at(-1).body, "Gần nhất");
  equal(Number((await db.query("select count(*) from public.watch_party_messages where room_code = $1", [code])).rows[0].count), 80);
  await rpc(host, "cancel", code);
  await rejects(rpc(third, "snapshot", code), /watch_party_closed/);
  await rejects(rpc(guest, "join", code), /watch_party_closed/);

  // Accepted capacities and bounds under distinct test identities.
  const room3 = await create(host, 3);
  await rpc(guest, "join", room3);
  await rpc(third, "join", room3);
  equal((await rpc(third, "seat", room3, 3)).capacity, 3);
  await rejects(rpc(outsider, "join", room3), /watch_party_full/);
  const room10 = await create(host, 10);
  for (const id of synthetic.slice(1,10)) await rpc(id, "join", room10);
  equal((await rpc(synthetic[9], "seat", room10, 10)).members.length, 10);
  await rejects(rpc(synthetic[10], "join", room10), /watch_party_full/);
  await rejects(rpc(host, "seat", room10, 11), /watch_party_invalid_seat/);

  // Scheduled episode selection and start-now on a different, occupied room.
  const waiting = await rpc(host, "snapshot", room3);
  await rejects(rpc(guest, "start", room3), /watch_party_not_host/);
  await rejects(rpc(guest, "episode", room3, "index-2", "0"), /watch_party_not_host/);
  await rejects(rpc(host, "episode", room3, "", "0"), /watch_party_invalid_movie/);
  const scheduledEp = await rpc(host, "episode", room3, "index-2", "0");
  equal([scheduledEp.movieSlug, scheduledEp.episodeSlug, scheduledEp.sourceKey], [waiting.movieSlug,"index-2","0"]);
  equal(scheduledEp.startsAt, waiting.startsAt);
  equal(scheduledEp.playback, waiting.playback);
  const beforeStart = await rpc(guest, "send", room3, "Chiếu đi");
  const started = await rpc(host, "start", room3);
  equal([started.code, started.members, started.messages], [beforeStart.code, beforeStart.members, beforeStart.messages]);
  equal(started.playback, { playing: true, positionSeconds: 0, updatedAt: started.startsAt });
  equal(Date.parse(started.startsAt) < Date.parse(waiting.startsAt), true);
  equal((await rpc(host, "start", room3)).playback, started.playback);
  equal((await db.query("select expires_at - starts_at = interval '12 hours' as bounded from public.watch_party_rooms where code = $1",[room3])).rows[0].bounded, true);
  await rpc(host, "playback", room3, false, 101);
  const pausedEp = await rpc(host, "episode", room3, "index-3", "0");
  equal([pausedEp.movieSlug, pausedEp.episodeSlug, pausedEp.playback.playing, pausedEp.playback.positionSeconds],
    [waiting.movieSlug, "index-3", false, 0]);
  equal(Date.parse(pausedEp.playback.updatedAt) >= Date.parse(started.playback.updatedAt), true);
  await rpc(host, "playback", room3, true, 42);
  const playingEp = await rpc(host, "episode", room3, "index-4", "1");
  equal([playingEp.playback.playing, playingEp.playback.positionSeconds], [true,0]);
  equal((await rpc(guest, "snapshot", room3)).episodeSlug, "index-4");
  await rejects(rpc(outsider, "heartbeat", room3), /watch_party_not_member/);
  await rejects(rpc(null, "heartbeat", room3), /permission denied/);
  await rejects(as(guest, tx=>tx.query("select watch_party_private.prune_idle()")), /permission denied/);

  // All stale rooms have members in the DB. A live heartbeat protects only the
  // room it occurs in; an empty future screening and new screening get grace.
  const idle = await create(guest);
  const fresh = await create(third);
  const futureWithoutHeartbeat = await create(third);
  const staleClosed = await create(third);
  const expired = await create(third);
  await rpc(guest, "send", idle, "Old chat");
  await rpc(third, "send", expired, "Expired chat");
  await db.query("update public.watch_party_rooms set starts_at = clock_timestamp() - interval '12 minutes' where code in ($1,$2)", [room3,idle]);
  await db.query("update public.watch_party_rooms set starts_at = clock_timestamp() - interval '60 seconds' where code = $1", [fresh]);
  await db.query("update public.watch_party_rooms set starts_at = clock_timestamp() - interval '1 day', expires_at = clock_timestamp() - interval '12 hours' where code = $1", [expired]);
  await rpc(third, "cancel", staleClosed);
  await db.query("update public.watch_party_rooms set closed_at = clock_timestamp() - interval '6 minutes' where code = $1",[staleClosed]);
  await db.query("update public.watch_party_members set last_seen_at = clock_timestamp() - interval '12 minutes' where room_code in ($1,$2,$3,$4)", [room3,idle,fresh,futureWithoutHeartbeat]);
  await db.query("update watch_party_private.maintenance set next_run_at = '-infinity'");
  await db.query("update public.watch_party_members set last_seen_at = clock_timestamp() - interval '10 minutes' where room_code = $1 and user_id = $2", [room3,host]);

  const revisionBeforeHeartbeat = (await as(host, tx=>tx.query("select revision from public.watch_party_rooms where code = $1",[room3]))).rows[0].revision;
  await rpc(host, "heartbeat", room3);
  equal((await as(host, tx=>tx.query("select revision from public.watch_party_rooms where code = $1",[room3]))).rows[0].revision, revisionBeforeHeartbeat);
  equal((await db.query("select last_seen_at > clock_timestamp() - interval '5 seconds' as present from public.watch_party_members where room_code = $1 and user_id = $2", [room3,host])).rows[0].present, true);
  for (const preserved of [room3, fresh, futureWithoutHeartbeat]) {
    equal((await db.query("select code from public.watch_party_rooms where code = $1", [preserved])).rows, [{ code: preserved }]);
  }
  for (const pruned of [idle, staleClosed, expired]) {
    for (const table of ["rooms", "members", "messages"]) {
      equal((await db.query("select * from public.watch_party_" + table + " where " + (table === "rooms" ? "code" : "room_code") + " = $1", [pruned])).rows, []);
    }
  }
  equal((await db.query("select next_run_at > clock_timestamp() as throttled from watch_party_private.maintenance")).rows[0].throttled, true);

  // Leaving and returning on the same invite, with the host spot reserved.
  const reopening = await create(synthetic[10]);
  const oldHost = synthetic[10];
  await rpc(guest, "join", reopening);
  await rejects(rpc(guest, "cancel", reopening), /watch_party_not_host/);
  await rejects(rpc(outsider, "cancel", reopening), /watch_party_not_member/);
  await rejects(rpc(null, "cancel", reopening), /permission denied/);
  await rpc(oldHost, "seat", reopening, 1);
  const original = await rpc(guest, "send", reopening, "Keep chat");
  await rpc(oldHost, "depart", reopening);
  equal((await rpc(guest, "snapshot", reopening)).members.map(m=>m.userId), [guest]);
  await rejects(rpc(third, "join", reopening), /watch_party_full/);
  await rpc(guest, "depart", reopening);
  equal((await db.query("select empty_since is not null as empty from public.watch_party_rooms where code = $1", [reopening])).rows[0].empty, true);
  await db.query("update public.watch_party_rooms set empty_since = clock_timestamp() - interval '9 minutes 50 seconds' where code = $1", [reopening]);
  const reopened = await rpc(oldHost, "join", reopening);
  equal([reopened.code, reopened.startsAt, reopened.hostId, reopened.messages],
    [original.code, original.startsAt, original.hostId, original.messages]);
  equal(reopened.members.map(m=>m.seat), [null]);
  equal((await db.query("select empty_since from public.watch_party_rooms where code = $1", [reopening])).rows[0].empty_since, null);
  await rpc(guest, "join", reopening);
  await rpc(oldHost, "depart", reopening);
  await rpc(oldHost, "cancel", reopening);
  await rejects(rpc(guest, "snapshot", reopening), /watch_party_closed/);

  // The deployed 1.0.8 host still calls the legacy leave RPC to close.
  const legacy = await create(oldHost);
  await rpc(guest, "join", legacy);
  await rpc(guest, "leave", legacy);
  equal((await rpc(oldHost, "snapshot", legacy)).members.map(m=>m.userId), [oldHost]);
  await rpc(guest, "join", legacy);
  await rejects(rpc(null, "depart", legacy), /permission denied/);
  await rpc(oldHost, "leave", legacy);
  await rejects(rpc(guest, "snapshot", legacy), /watch_party_closed/);

  // Enforcement works before maintenance has physically deleted any rows.
  const deadline = await create(oldHost);
  await rpc(oldHost, "depart", deadline);
  await db.query("update public.watch_party_rooms set empty_since = clock_timestamp() - interval '10 minutes 1 second' where code = $1", [deadline]);
  await rejects(rpc(oldHost, "join", deadline), /watch_party_closed/);
  const abandoned = await create(oldHost);
  await db.query("update public.watch_party_rooms set starts_at = clock_timestamp() - interval '13 minutes' where code = $1", [abandoned]);
  await db.query("update public.watch_party_members set last_seen_at = clock_timestamp() - interval '10 minutes 50 seconds' where room_code = $1", [abandoned]);
  equal((await rpc(oldHost, "snapshot", abandoned)).code, abandoned);
  await db.query("update public.watch_party_members set last_seen_at = clock_timestamp() - interval '11 minutes 1 second' where room_code = $1", [abandoned]);
  await rejects(rpc(oldHost, "join", abandoned), /watch_party_closed/);
  await rejects(rpc(oldHost, "heartbeat", abandoned), /watch_party_closed/);
  await rejects(rpc(oldHost, "snapshot", abandoned), /watch_party_closed/);
  await db.query("update watch_party_private.maintenance set next_run_at = '-infinity'");
  await rpc(host, "heartbeat", room3);
  for (const removed of [deadline, abandoned]) {
    equal((await db.query("select code from public.watch_party_rooms where code = $1", [removed])).rows, []);
  }

  for (let i = 0; i < 12; i++) {
    const limited = await create(outsider, 2);
    await rpc(outsider, "cancel", limited);
  }
  await rejects(create(outsider, 2), /watch_party_room_limit/);

  // Upgrade an existing database that already contains multiple owned rooms.
  const oldOwner = synthetic[15];
  const early = await create(oldOwner, 2, future(), "Old screening", "old-screening");
  const latest = await create(oldOwner, 3, future(), "New screening", "new-screening");
  const unpruned = await create(synthetic[14]);
  await rpc(synthetic[14], "depart", unpruned);
  await db.query("update public.watch_party_rooms set empty_since = clock_timestamp() - interval '10 minutes 1 second' where code = $1", [unpruned]);
  const lobbyMigration = new URL("../supabase/migrations/20261219120400_watch_party_owner_lobby.sql", import.meta.url);
  const legacyCreateDef = async () => (await db.query("select pg_get_functiondef('public.watch_party_create(text,text,text,text,timestamptz,integer)'::regprocedure) as definition")).rows[0].definition;
  const legacyDef = await legacyCreateDef();
  await db.exec(await readFile(lobbyMigration, "utf8"));
  equal(await legacyCreateDef(), legacyDef);
  const createSingle = (id, capacity = 2) =>
    rpc(id, "create_single", "conan", "Đêm chiếu", "index-0", "1", future(), capacity);
  await rejects(createSingle(null), /permission denied/);
  await rejects(createSingle(synthetic[13], 4), /watch_party_invalid_capacity/);
  const legacyOne = await create(synthetic[13]);
  const legacyTwo = await create(synthetic[13]);
  equal(legacyOne !== legacyTwo, true);
  equal((await rpc(synthetic[13], "my_room")).code, legacyTwo);
  await rejects(createSingle(synthetic[13]), /watch_party_owner_has_room/);

  await rejects(rpc(null, "my_room"), /permission denied/);
  await rejects(as(guest, tx=>tx.query("select watch_party_private.reusable_owned_room($1, statement_timestamp())", [oldOwner])), /permission denied/);
  equal(await rpc(synthetic[11], "my_room"), null);
  const newest = await rpc(oldOwner, "my_room");
  const latestDb = (await db.query("select starts_at::text, expires_at::text from public.watch_party_rooms where code = $1", [latest])).rows[0];
  equal(Object.keys(newest).sort(), ["capacity","code","expiresAt","memberCount","movieSlug","movieTitle","startsAt"]);
  equal([newest.code,newest.movieSlug,newest.movieTitle,newest.capacity,newest.memberCount], [latest,"new-screening","New screening",3,1]);
  equal([Date.parse(newest.startsAt),Date.parse(newest.expiresAt)],[Date.parse(latestDb.starts_at),Date.parse(latestDb.expires_at)]);
  await rejects(createSingle(oldOwner), /watch_party_owner_has_room/);
  await rpc(oldOwner, "depart", latest);
  const retained = await rpc(oldOwner, "my_room");
  equal([retained.code,retained.memberCount], [latest,0]);
  await rejects(createSingle(oldOwner), /watch_party_owner_has_room/);
  await rpc(oldOwner, "cancel", latest);
  equal((await rpc(oldOwner, "my_room")).code, early);
  await rejects(createSingle(oldOwner), /watch_party_owner_has_room/);
  await rpc(oldOwner, "cancel", early);
  equal(await rpc(oldOwner, "my_room"), null);
  const replacement = await createSingle(oldOwner);
  equal((await rpc(oldOwner, "my_room")).code, replacement);
  await rejects(createSingle(oldOwner), /watch_party_owner_has_room/);
  equal(await rpc(synthetic[14], "my_room"), null);
  const afterExpiry = await createSingle(synthetic[14]);
  equal((await rpc(synthetic[14], "my_room")).code, afterExpiry);
  await rejects(createSingle(outsider), /watch_party_room_limit/);
  const simultaneous = await Promise.allSettled([createSingle(synthetic[12]), createSingle(synthetic[12])]);
  equal(simultaneous.filter(x=>x.status === "fulfilled").length, 1);
  equal(simultaneous.filter(x=>x.status === "rejected" && /watch_party_owner_has_room/.test(x.reason.message)).length, 1);

  console.log("Watch party SQL: " + checks + " assertions passed.");
} finally {
  await db.close();
}
