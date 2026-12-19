import type { MovieDetail } from "../types/movie";

type Resume = { lastServerIndex: number; lastEpisodeIndex: number; positionMs: number };

export function queryIndex(value: string | null): number | null {
  if (value == null || !/^\d+$/.test(value)) return null;
  const index = Number(value);
  return Number.isSafeInteger(index) ? index : null;
}

export function resolveWatchSelection(
  servers: MovieDetail["episodes"],
  qServer: number | null,
  qEpisode: number | null,
  history?: Resume,
) {
  const exists = (index: number | null | undefined) => index != null && Boolean(servers[index]);
  const server = exists(qServer) ? qServer! : exists(history?.lastServerIndex) ? history!.lastServerIndex : 0;
  const episodes = servers[server]?.serverData ?? [];
  const sameServer = history?.lastServerIndex === server;
  const savedEpisode = sameServer ? history.lastEpisodeIndex : -1;
  const episode = qEpisode != null && episodes[qEpisode] ? qEpisode : episodes[savedEpisode] ? savedEpisode : 0;
  const position = qEpisode == null && episode === savedEpisode ? history?.positionMs ?? 0 : 0;
  return { server, episode, position };
}
