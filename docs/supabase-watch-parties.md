# RustMovie Watch Parties: staging and deployment

Apply `supabase/migrations/20261219120000_watch_parties.sql`, `supabase/migrations/20261219120100_watch_party_media.sql`, `supabase/migrations/20261219120200_watch_party_showtime_presence.sql`, `supabase/migrations/20261219120300_watch_party_keep_room.sql`, and `supabase/migrations/20261219120400_watch_party_owner_lobby.sql` in that order to a **staging** project with the existing RustMovie Auth and `public.profiles` schema. This adds invite rooms, seats and messages; no existing film/comment table is modified. It does not create a public directory. Users must sign in and hold an invite link. Use separate browser sessions for two accounts.

In staging, verify the same project is configured for the web build through the existing Supabase URL and anon key. Never embed a service-role key. The client treats the database clock as authoritative; room creation supports 2, 3 or 10 total participants, scheduled up to seven days ahead. The room begins on schedule, supports host pause/play/seek, and expires 12 hours after the planned start. Leaving explicitly releases a member's seat but keeps the room open. The host's **cancel** action closes it immediately. A lost tab is detected by its missing heartbeat.

## Database contract

The application uses authenticated `watch_party_create_single`, `watch_party_join`, `watch_party_snapshot`, `watch_party_seat`, `watch_party_send`, `watch_party_playback`, `watch_party_media`, `watch_party_episode`, `watch_party_start`, `watch_party_heartbeat`, `watch_party_depart`, and `watch_party_cancel` RPCs. Movie and episode are catalogue identifiers; the source is the existing numbered source index, not a media URL. Use a playable matching source for every participant. Before the scheduled start, only the host can change the movie, episode and source with `watch_party_media`; the room link, guests, seats, chat and showtime stay the same. A changed selection increments the room revision. Staging should reject both guest edits and host edits after showtime.

Room rows are readable only by their members, and only `watch_party_rooms` is added to an existing `supabase_realtime` publication. The app subscribes to room updates by its UUID. Each join, seat change, chat or playback event advances the room revision; clients then fetch the latest member-only snapshot. Chat and membership have no direct client table access. If Realtime is unavailable, the client polls rather than requiring extra database grants.

Chat allows up to 280 characters and one message per second per member. Snapshots contain at most 40 recent messages, the room retains 80, and expired rooms are pruned in small batches when new rooms are created. This is a short-lived room chat, not a chat archive. An account can create at most twelve rooms per hour. Patched clients use `watch_party_create_single`, which allows a new room only when the account owns no reusable room. The deployed 1.0.8 client still uses the unchanged `watch_party_create` RPC for staged rollout; it can still own several open rooms. `watch_party_my_room()` returns only the caller's newest reusable room (or null), including an empty room still in grace. It returns the UUID, title, movie slug, showtime, capacity, membership count (not a connection count), and hard expiry. If older clients had already created more than one room, the migration does not close them; cancelling the newest room reveals the next reusable room. Cancelling or waiting for expiry is required to create another room.

## Showtime, episodes and room cleanup

The host can start a waiting screening with `watch_party_start`. It sets the server anchor to now and expiry to 12 hours from now; repeating it after showtime does nothing. `watch_party_episode` switches the episode/source of the current movie before or after showtime without changing membership, chat or seats. After the start it resets playback to zero at the new server anchor, retaining play/pause state.

The client calls authenticated `watch_party_heartbeat` about every 30 seconds while present. `watch_party_depart` keeps the room link, schedule, chat, and host identity, even after the host leaves. When the last participant explicitly leaves, the room stays joinable for ten minutes. The host has a reserved capacity slot, not a reserved seat, and can rejoin via the same invite. For browser crashes or disconnections, the server allows one minute for heartbeat detection plus the full ten-minute grace; an untouched scheduled room is not considered abandoned before showtime. After the applicable grace, the server rejects late joins before cleanup runs. The 12-hour showtime expiry remains a hard limit. `watch_party_cancel` is the original host's explicit, immediate close action and also works while the host is temporarily not a member. The legacy `watch_party_leave` remains available for 1.0.8: guests leave, but a host still closes the room. New clients must use `watch_party_depart` for a non-destructive exit.

Physical deletion includes seats and chat. Explicitly cancelled rooms can be reclaimed after five minutes; expired and idle rooms are eligible as soon as their deadline passes. Cleanup runs on heartbeat/create/join/depart/cancel, at most once per minute and up to 12 rooms per pass. A quiet site with no such traffic still enforces the rejoin deadline but will not physically reclaim rows until maintenance runs. For predictable reclamation on a quiet deployment, have an administrator schedule `select watch_party_private.prune_idle();` once per minute using pg_cron **if already enabled**; schedule it as the migration owner or an appropriately privileged operator, never as a client role. This migration does not install or configure cron.

## Database tests and staging smoke

Run the real PostgreSQL-WASM checks without contacting a live database:

```sh
# Run from this checkout. PGlite is an optional test module, not an app dependency.
PGLITE_MODULE=/absolute/path/to/@electric-sql/pglite/dist/index.js node scripts/test-watch-party-db.mjs
```

Cover host creation, joining/leaving, capacity limits, occupied seats, time-based playback, host-only controls, chat rate and bounded history, authenticated vs anonymous/non-member access, and Realtime publication membership. The isolated runner does not exercise Supabase Realtime transport.

For staging end-to-end, create a two-seat room with account A; open the invite with accounts B and C. Verify that C is rejected when full, A and B cannot claim the same seat, changing seats updates both sessions, guest pause/seek cannot alter the show, and messages appear in both sessions. Reload after showtime and confirm the player catches up. Verify account B cannot read an unrelated room without joining. Candidate media can be a harmless local sample. Do not run this smoke test against production without release confirmation.

## Local integration result

The prototype was exercised in real Google Chrome in separate host and mobile-guest contexts against the actual migration in PostgreSQL WASM and an isolated HTTP/WebSocket fixture. Tests covered capacity 2/3/10, a blocked third entrant in a two-seat room, simultaneous claim with a single winner, freeing a seat on move, chat both directions, scheduled playback, host pause/seek, and phone sizing. The local WebSocket fixture simulates Supabase Realtime after successful SQL writes. It is not evidence of hosted Supabase Realtime or production authentication. Manually verify those in staging before shipping.


## Interaction checks before rollout

The RustMovie catalogue uses Radix Dialog, ReUI controls and GlassSelect; verify Escape, focus return, one focus ring, centred loader/empty results, and reduced motion. In a room verify each seat gives a different projective view without remounting the active player, the chat icon alone reveals the centred composer, and guest catalogue is browse-only. On a mobile movie detail or watch page, verify gutters and that swipe scrolling cannot touch the episode list until it is deliberately expanded. Before enabling the feature publicly, confirm hosted Supabase Realtime and configure the periodic cleanup when the site can be idle.


## Viewer and keep-room smoke checks

In separate Chrome sessions, open one invitation with the host and a guest. The host's exit dialog must offer **Rời và giữ phòng** and **Hủy phòng ngay**; guests can only leave. Both can use **Vào lại phòng** to reopen the previous invite. Verify cancellation ends the same room for both. The test migration advances the server-side deadline to validate expiry without waiting ten minutes.

When playing, enter full screen, open the overlay settings, and turn on **Ẩn chat theo thanh điều khiển**. Let controls hide, send a message from the other session, and verify that it fades without showing the controls. **Hiện tin nhắn** off suppresses the transcript. Reopen the settings with a pointer or tap. Exiting full screen must preserve the same video element. Tested in installed Chrome with desktop full screen and the in-page fallback in mobile landscape emulation; no physical iOS device or hosted backend was tested for this revision.

## 1.0.8 database patch rollout

The keep-room and owner-lobby migrations (20261219120300 and 20261219120400) were applied together to Liquid Phim production on 2026-12-19. Readback verified all four new RPCs are available only to authenticated clients, empty-room tracking is present, and the legacy create and leave RPC definitions were unchanged. This database step is compatible with the public 1.0.8 web bundle; release the patched UI separately.
