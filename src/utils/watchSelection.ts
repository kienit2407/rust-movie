import { isPlayableEpisode } from "./playableSources";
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
  const exists = (index: number | null | undefined) => index != null && !!servers[index]?.serverData.some(isPlayableEpisode);
  const server = exists(qServer) ? qServer! : exists(history?.lastServerIndex) ? history!.lastServerIndex : Math.max(0, servers.findIndex((source) => source.serverData.some(isPlayableEpisode)));
  const episodes = servers[server]?.serverData ?? [];
  const sameServer = history?.lastServerIndex === server;
  const savedEpisode = sameServer ? history.lastEpisodeIndex : -1;
  const episode = qEpisode != null && isPlayableEpisode(episodes[qEpisode]) ? qEpisode : isPlayableEpisode(episodes[savedEpisode]) ? savedEpisode : Math.max(0, episodes.findIndex(isPlayableEpisode));
  const position = qEpisode == null && episode === savedEpisode ? history?.positionMs ?? 0 : 0;
  return { server, episode, position };
}
