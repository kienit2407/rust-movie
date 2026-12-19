# RustMovie Watch Parties: staging and deployment

Migration: `supabase/migrations/20261219120000_watch_parties.sql`. Apply first to a **staging** project with the existing RustMovie Auth and `public.profiles` schema. This adds invite rooms, seats and messages; no existing film/comment table is modified. It does not create a public directory. Users must sign in and hold an invite link. Use separate browser sessions for two accounts.

In staging, verify the same project is configured for the web build through the existing Supabase URL and anon key. Never embed a service-role key. The client treats the database clock as authoritative; room creation supports 2, 3 or 10 total participants, scheduled up to seven days ahead. The room begins on schedule, supports host pause/play/seek, and expires 12 hours after the planned start. Leaving explicitly releases a member's spot/seat; the host's **close** action closes the room. Navigating away is not a leave action.

## Database contract

The application uses authenticated `watch_party_create`, `watch_party_join`, `watch_party_snapshot`, `watch_party_seat`, `watch_party_send`, `watch_party_playback` and `watch_party_leave` RPCs. Movie and episode are catalogue identifiers; the source is the existing numbered source index, not a media URL. Use a playable matching source for every participant.

Room rows are readable only by their members, and only `watch_party_rooms` is added to an existing `supabase_realtime` publication. The app subscribes to room updates by its UUID. Each join, seat change, chat or playback event advances the room revision; clients then fetch the latest member-only snapshot. Chat and membership have no direct client table access. If Realtime is unavailable, the client polls rather than requiring extra database grants.

Chat allows up to 280 characters and one message per second per member. Snapshots contain at most 40 recent messages, the room retains 80, and expired rooms are pruned in small batches when new rooms are created. This is a short-lived room chat, not a chat archive. A host can have at most five open rooms and create at most twelve rooms per hour.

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
