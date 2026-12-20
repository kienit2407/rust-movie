import type { MovieSummary } from "../types/movie";
import { catalogEpisode } from "../utils/catalogBadges";
import { formatDurationMs } from "../utils/format";
import { ClockIcon, FilmSlateIcon, StarIcon } from "./Icon";
import { useI18n } from "../i18n";
import "../styles/film-meta-chips.css";

type FilmMeta = Pick<MovieSummary, "imdbRating" | "tmdbRating" | "year" | "quality" | "episodeCurrent" | "movieType" | "time" | "category"> & { episodeTotal?: string };
const ratingLabel = (value: number | null | undefined) =>
  typeof value === "number" && Number.isFinite(value) && value > 0 && value <= 10 ? value.toFixed(1) : null;

export function FilmMetaChips({ movie, standalone, showGenre }: { movie: FilmMeta; standalone?: boolean; showGenre?: boolean }) {
  const { t } = useI18n();
  const imdb = ratingLabel(movie.imdbRating);
  const tmdb = ratingLabel(movie.tmdbRating);
  const rawQuality = movie.quality.trim();
  const quality = /^(?:full[ -]?hd|1080p)$/i.test(rawQuality) ? "FHD" : rawQuality.toUpperCase();
  const episode = standalone ? "" : catalogEpisode(movie.episodeCurrent, movie.movieType);
  const joinedTotal = /\/\s*(\d+)/.exec(movie.episodeCurrent)?.[1];
  const rawTotal = /^\s*(\d+)/.exec(movie.episodeTotal ?? "")?.[1] ?? joinedTotal;
  const total = rawTotal && episode && Number(rawTotal) >= Number(episode.slice(4)) ? Number(rawTotal) : null;
  const time = /\d/.test(movie.time) ? movie.time.trim() : "";
  const genre = showGenre ? movie.category?.[0]?.name : null;
  if (!imdb && !tmdb && movie.year == null && !quality && !episode && !time && !genre) return null;
  return <ul className="film-meta-chips" aria-label={t("filmMetaInfo")}>
    {imdb && <li className="film-meta-chip film-meta-chip--score" data-meta-chip="imdb" aria-label={`IMDb ${imdb}/10`}>
      <span>IMDb</span><b>{imdb}</b>
    </li>}
    {tmdb && <li className={`film-meta-chip film-meta-chip--${imdb ? "star" : "score"}`} data-meta-chip="tmdb" aria-label={`TMDB ${tmdb}/10`}>
      <StarIcon size={13} weight="fill" aria-hidden /><span>TMDB</span><b>{tmdb}</b>
    </li>}
    {movie.year != null && <li className="film-meta-chip film-meta-chip--year" data-meta-chip="year">{movie.year}</li>}
    {quality && <li className="film-meta-chip film-meta-chip--quality" data-meta-chip="quality">{quality}</li>}
    {episode && <li className="film-meta-chip film-meta-chip--episode" data-meta-chip="episode">
      <FilmSlateIcon size={14} aria-hidden /><span>{total ? `${episode.replace(/^(Tập )0+/, "$1")}/${total}` : episode}</span>
    </li>}
    {time && <li className="film-meta-chip film-meta-chip--neutral" data-meta-chip="duration"><ClockIcon size={13} aria-hidden />{time}</li>}
    {genre && <li className="film-meta-chip film-meta-chip--neutral" data-meta-chip="genre">{genre}</li>}
  </ul>;
}

export function WatchTimeChips({ positionMs, durationMs }: { positionMs: number; durationMs: number }) {
  const { t } = useI18n();
  const timed = Number.isFinite(durationMs) && durationMs > 0;
  const position = Number.isFinite(positionMs) ? Math.max(0, timed ? Math.min(durationMs, positionMs) : positionMs) : 0;
  if (!timed && position === 0) return <p className="watch-time-chips" data-watch-time-chips><span className="watch-time-chip watch-time-chip--meter">{t("filmMetaUnknownTime")}</span></p>;
  const remaining = timed ? Math.max(0, durationMs - position) : null;
  const elapsed = formatDurationMs(position);
  return <p className="watch-time-chips" data-watch-time-chips>
    <span className="watch-time-chip watch-time-chip--meter" aria-label={t("filmMetaWatchedAt", { time: elapsed }) + (timed ? ` / ${formatDurationMs(durationMs)}` : "")}>
      <b>{elapsed}</b>{timed && <span aria-hidden> / {formatDurationMs(durationMs)}</span>}
    </span>
    {remaining != null && (
      remaining < 1_000
        ? <span className="watch-time-chip watch-time-chip--done">{t("filmMetaFinished")}</span>
        : <span className="watch-time-chip watch-time-chip--left"><ClockIcon size={11} aria-hidden />{t("filmMetaTimeLeft", { time: formatDurationMs(remaining) })}</span>
    )}
  </p>;
}
