import { FilmStripIcon } from "@phosphor-icons/react";
import { Badge } from "./reui/watch-primitives";
import { catalogAudio, catalogEpisode } from "../utils/catalogBadges";
import "../styles/catalog-badges.css";

interface Props {
  lang?: string | null;
  episodeCurrent?: string | number | null;
  movieType?: string | null;
  savedEpisode?: string | null;
  layout?: "poster" | "stack" | "inline";
  compact?: boolean;
}

export function CatalogBadges({ lang, episodeCurrent, movieType, savedEpisode, layout = "poster", compact = false }: Props) {
  const audio = catalogAudio(lang);
  const episode = catalogEpisode(episodeCurrent, movieType) || catalogEpisode(savedEpisode, movieType);
  if (audio.length === 0 && !episode) return null;
  return (
    <span className={`catalog-badges catalog-badges--${layout}${compact ? " catalog-badges--compact" : ""}`} data-catalog-badges={layout}>
      {audio.map(({ kind, label, short }) => (
        <Badge radius="full" key={kind} role="img" aria-label={label} data-catalog-badge={kind} title={label}>
          <span aria-hidden>{short}</span>
        </Badge>
      ))}
      {episode && (
        <Badge radius="full" role="img" aria-label={episode} data-catalog-badge="episode" title={episode}>
          <span aria-hidden>{`T.${Number(episode.slice(4))}`}</span>
        </Badge>
      )}
    </span>
  );
}

export function CatalogPosterThumbnail({ src, alt = "", className = "", ...formats }: Omit<Props, "layout" | "compact"> & {
  src?: string;
  alt?: string;
  className?: string;
}) {
  return (
    <span data-catalog-thumbnail data-christmas-card="thumbnail" className={`relative block h-16 w-11 shrink-0 overflow-hidden rounded-md bg-[var(--bg-elevated)] ${className}`}>
      {src
        ? <img src={src} alt={alt} loading="lazy" decoding="async" className="block size-full object-cover" />
        : <FilmStripIcon aria-hidden className="absolute inset-0 m-auto size-5 text-white/30" />}
      <CatalogBadges {...formats} compact />
    </span>
  );
}
