import type { MovieDetail } from "../types/movie";
import { catalogAudio, type CatalogAudioKind } from "./catalogBadges";
import { episodeNumber } from "./episodeGroups";
import { getPlayableSourceIndexes, isPlayableEpisode } from "./playableSources";

type Film = Pick<MovieDetail, "movieType" | "episodeCurrent" | "episodeTotal" | "episodes">;
export type FilmSource = { label: string; server: number; episode: number | null };

const folded = (value: unknown) => String(value ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("đ", "d").trim();
const full = (value: unknown) => /^(?:tap\s+)?(?:full|tron bo|hoan tat|hoan thanh|full movie)$/u.test(folded(value));
const audioLabel: Record<CatalogAudioKind, string> = { vietsub: "Phụ đề", dub: "Lồng tiếng", narration: "Thuyết minh" };

/** A single feature film can have multiple language editions inside one server_data array.
 * Never interpret those editions as episode numbers or change raw API indices. */
export function isStandaloneFilm(movie: Film | null | undefined): boolean {
  if (!movie) return false;
  const type = folded(movie.movieType);
  if (/^(?:series|phim[\s_-]*bo|tv|tvseries)$/.test(type)) return false;
  const explicit = /^(?:single|phim[\s_-]*le|movie|film)$/.test(type);
  const total = /^\s*(\d+)\s*(?:tap)?\s*$/u.exec(folded(movie.episodeTotal));
  if (total && Number(total[1]) > 1) return false;
  const feeds = movie.episodes.map(s => s.serverData.filter(isPlayableEpisode)).filter(s => s.length);
  if (!feeds.length) return explicit;
  // A numbered sequence or unknown extra content should never be hidden as language editions.
  if (feeds.some(s => s.some(ep => (episodeNumber(ep.name) ?? 0) > 1))) return false;
  const variantsOnly = feeds.every(s => s.length === 1 || s.every(ep =>
    full(ep.name) || catalogAudio(ep.name).length === 1 || episodeNumber(ep.name) === 1));
  if (!variantsOnly) return false;
  return explicit || full(movie.episodeCurrent) || (total?.[1] === "1" && feeds.every(s =>
    s.every(ep => full(ep.name) || catalogAudio(ep.name).length === 1 || episodeNumber(ep.name) === 1)));
}

export function filmSources(movie: Film | null | undefined, preferredServer = -1): FilmSource[] {
  if (!movie) return [];
  const indexes = getPlayableSourceIndexes(movie.episodes, preferredServer);
  if (!isStandaloneFilm(movie)) return indexes.map(server => ({ label: movie.episodes[server].serverName, server, episode: null }));
  return indexes.flatMap(server => {
    const feed = movie.episodes[server];
    const variants = feed.serverData.map((ep, episode) => ({ ep, episode })).filter(({ ep }) => isPlayableEpisode(ep));
    const declared = catalogAudio(feed.serverName);
    const explicitKinds = new Set(variants.flatMap(({ ep }) => catalogAudio(ep.name).map(a => a.kind)));
    const unnamed = variants.filter(({ ep }) => catalogAudio(ep.name).length === 0);
    const leftover = declared.filter(a => !explicitKinds.has(a.kind));
    return variants.map(({ ep, episode }) => {
      const kinds = catalogAudio(ep.name);
      // A generic "Full" inherits the one remaining declared format only when unambiguous.
      const kind = kinds.length === 1 ? kinds[0].kind
        : declared.length === 1 ? declared[0].kind
        : unnamed.length === 1 && leftover.length === 1 ? leftover[0].kind
        : null;
      const label = kind ? audioLabel[kind]
        : variants.length === 1 ? feed.serverName || "Bản đầy đủ"
        : full(ep.name) ? "Bản đầy đủ" : ep.name || "Bản đầy đủ";
      return { label, server, episode };
    });
  });
}

export function activeFilmSource(sources: readonly FilmSource[], server: number, episode: number) {
  return sources.findIndex(s => s.server === server && (s.episode == null || s.episode === episode));
}
