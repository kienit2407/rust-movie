import type { EpisodeItem, EpisodeServer } from "../types/movie";

export const isPlayableEpisode = (episode: EpisodeItem | undefined) => Boolean(episode?.linkM3u8.trim() || episode?.linkEmbed.trim());

/** Collapse identical feeds, not equal-looking labels with different streams. */
export function getPlayableSourceIndexes(servers: readonly EpisodeServer[], preferred = -1) {
  const unique = new Map<string, number>();
  servers.forEach((server, index) => {
    if (!server.serverData.some(isPlayableEpisode)) return;
    const key = JSON.stringify([
      server.serverName.normalize("NFKC").trim().replace(/^\[([^\]]+)\]$/u, "$1").replace(/\s+/gu, " ").toLowerCase(),
      server.serverData.filter(isPlayableEpisode).map((ep) => [ep.name, ep.linkM3u8.trim(), ep.linkEmbed.trim()]),
    ]);
    if (!unique.has(key) || index === preferred) unique.set(key, index);
  });
  return [...unique.values()];
}
