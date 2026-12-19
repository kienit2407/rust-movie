import { supabase } from "./supabaseService";

export type PartyCapacity = 2 | 3 | 10;
export type PartyMember = { userId: string; name: string; seat: number | null };
export type PartyMessage = { id: string; userId: string; name: string; body: string; createdAt: string };
export type PartyPlayback = { playing: boolean; positionSeconds: number; updatedAt: string };
export type PartyRoom = {
  code: string;
  movieSlug: string;
  movieTitle: string;
  episodeSlug: string;
  sourceKey: string;
  startsAt: string;
  serverNow: string;
  capacity: PartyCapacity;
  hostId: string;
  members: PartyMember[];
  messages: PartyMessage[];
  playback: PartyPlayback;
};
export type OwnedParty = {
  code: string; movieTitle: string; movieSlug: string; startsAt: string;
  capacity: PartyCapacity; memberCount: number; expiresAt: string;
};
export type PartyReading = { room: PartyRoom; clockOffset: number };

const errorMessages: Record<string, string> = {
  watch_party_owner_has_room: "Anh đang có phòng. Hủy phòng đó trước khi tạo phòng mới nhé.",
  watch_party_full: "Phòng đã đủ chỗ.",
  watch_party_seat_taken: "Ghế này vừa có người chọn. Anh chọn ghế khác nhé.",
  watch_party_closed: "Chủ phòng đã đóng phòng hoặc suất chiếu đã kết thúc.",
  watch_party_not_found: "Không tìm thấy phòng. Kiểm tra lại mã hoặc link mời nhé.",
  watch_party_not_member: "Hãy vào phòng trước.",
  watch_party_not_host: "Chỉ chủ phòng mới có thể điều khiển suất chiếu.",
  watch_party_chat_rate: "Anh đang gửi hơi nhanh. Chờ một nhịp rồi thử lại nhé.",
  watch_party_not_started: "Chưa đến giờ chiếu.",
  watch_party_already_started: "Suất chiếu đã bắt đầu. Không thể đổi phim.",
  watch_party_invalid_time: "Chọn giờ chiếu trong bảy ngày tới.",
  watch_party_room_limit: "Anh đã đạt giới hạn tạo phòng. Thử lại sau nhé.",
  watch_party_auth_required: "Phiên đăng nhập đã hết. Đăng nhập lại để vào rạp.",
  watch_party_invalid_movie: "Phim hoặc tập đã chọn không hợp lệ.",
  watch_party_invalid_seat: "Ghế không thuộc phòng này.",
};

export class PartyError extends Error {
  readonly code: string;

  constructor(code: string, fallback?: string) {
    super(errorMessages[code] ?? fallback ?? "Không kết nối được phòng xem chung. Anh thử lại nhé.");
    this.name = "PartyError";
    this.code = code;
  }
}

async function call<T>(rpc: string, params: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  if (!supabase) throw new PartyError("unavailable", "Bản này chưa kết nối dịch vụ xem chung.");
  const query = supabase.rpc(rpc, params);
  const { data, error } = await (signal ? query.abortSignal(signal) : query);
  if (error) {
    const code = error.message.match(/\bwatch_party_[a-z_]+\b/)?.[0] ?? error.code;
    if (code === "PGRST202" || code === "42883") {
      throw new PartyError("not_installed", "Máy chủ chưa bật phòng xem chung.");
    }
    throw new PartyError(code ?? "network");
  }
  return data as T;
}

async function read(rpc: string, params: Record<string, unknown>, signal?: AbortSignal): Promise<PartyReading> {
  const sentAt = Date.now();
  const room = await call<PartyRoom>(rpc, params, signal);
  const clock = Date.parse(room?.serverNow);
  if (!Number.isFinite(clock) || !isPartyCode(room?.code) || ![2, 3, 10].includes(room.capacity) ||
      !Array.isArray(room.members) || !Array.isArray(room.messages) || !room.playback) throw new PartyError("invalid_response");
  return { room, clockOffset: clock - (sentAt + Date.now()) / 2 };
}

export function createParty(input: { movieSlug: string; movieTitle: string; episodeSlug: string; sourceKey: string; startsAt: string; capacity: PartyCapacity }) {
  return call<string>("watch_party_create_single", {
    p_movie_slug: input.movieSlug, p_movie_title: input.movieTitle, p_episode_slug: input.episodeSlug,
    p_source_key: input.sourceKey, p_starts_at: input.startsAt, p_capacity: input.capacity,
  });
}

export async function readOwnedParty(signal?: AbortSignal): Promise<OwnedParty | null> {
  const room = await call<OwnedParty | null>("watch_party_my_room", {}, signal);
  if (room === null) return null;
  if (!room || !isPartyCode(room.code) || typeof room.movieTitle !== "string" || typeof room.movieSlug !== "string" ||
      !Number.isFinite(Date.parse(room.startsAt)) || ![2, 3, 10].includes(room.capacity)) throw new PartyError("invalid_response");
  return room;
}

export const readParty = (code: string, signal?: AbortSignal) => read("watch_party_snapshot", { p_code: code }, signal);
export const joinParty = (code: string) => read("watch_party_join", { p_code: code });
export const choosePartySeat = (code: string, seat: number) => read("watch_party_seat", { p_code: code, p_seat: seat });
export const sendPartyChat = (code: string, body: string) => read("watch_party_send", { p_code: code, p_body: body });
export const setPartyPlayback = (code: string, playing: boolean, positionSeconds: number) =>
  read("watch_party_playback", { p_code: code, p_playing: playing, p_position_seconds: positionSeconds });
export const changePartyMedia = (code: string, input: { movieSlug: string; movieTitle: string; episodeSlug: string; sourceKey: string }) =>
  read("watch_party_media", { p_code: code, p_movie_slug: input.movieSlug, p_movie_title: input.movieTitle,
    p_episode_slug: input.episodeSlug, p_source_key: input.sourceKey });
export const changePartyEpisode = (code: string, episodeSlug: string, sourceKey: string) =>
  read("watch_party_episode", { p_code: code, p_episode_slug: episodeSlug, p_source_key: sourceKey });
export const startParty = (code: string) => read("watch_party_start", { p_code: code });
export const pulseParty = (code: string, signal?: AbortSignal) => call<void>("watch_party_heartbeat", { p_code: code }, signal);
export const cancelParty = (code: string) => call<void>("watch_party_cancel", { p_code: code });
export const departParty = (code: string) => call<void>("watch_party_depart", { p_code: code });

export function watchPartyChanges(code: string, refresh: () => void, ready: (healthy: boolean) => void) {
  if (!supabase) return () => undefined;
  const client = supabase;
  const channel = client.channel(`watch-party:${code}`)
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "watch_party_rooms", filter: `code=eq.${code}` }, refresh)
    .subscribe((status) => { ready(status === "SUBSCRIBED"); if (status === "SUBSCRIBED") refresh(); });
  return () => { void client.removeChannel(channel); };
}

const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
export const isPartyCode = (code: unknown): code is string => typeof code === "string" && uuid.test(code);

export function partyShareUrl(code: string, origin: string) {
  if (!isPartyCode(code)) throw new Error("Mã phòng không hợp lệ.");
  const url = new URL("/ve-moi.html", origin);
  url.searchParams.set("phong", code.toLowerCase());
  return url.href;
}

export function parsePartyInvite(raw: string) {
  const trimmed = raw.trim();
  if (isPartyCode(trimmed)) return trimmed.toLowerCase();
  try {
    const parsed = new URL(trimmed);
    if (!["https:", "http:"].includes(parsed.protocol)) return null;
    const code = parsed.pathname === "/ve-moi.html" && !parsed.hash
      ? parsed.searchParams.get("phong")
      : parsed.hash.match(/^#\/xem-chung\/([\da-f-]+)\/?$/i)?.[1];
    return isPartyCode(code) ? code.toLowerCase() : null;
  } catch { return null; }
}

export function playbackPosition(playback: PartyPlayback, now: number) {
  const delta = playback.playing ? Math.max(0, now - Date.parse(playback.updatedAt)) / 1000 : 0;
  return Math.max(0, playback.positionSeconds + (Number.isFinite(delta) ? delta : 0));
}

export function formatPartyCountdown(milliseconds: number) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return [hours, minutes, seconds % 60].map((value) => String(value).padStart(2, "0")).join(":");
}
