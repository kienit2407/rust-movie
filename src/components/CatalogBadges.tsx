import { Badge } from "./reui/watch-primitives";
import { catalogAudio, catalogEpisode } from "../utils/catalogBadges";
import "../styles/catalog-badges.css";

interface Props {
  lang?: string | null;
  episodeCurrent?: string | number | null;
  movieType?: string | null;
  savedEpisode?: string | null;
  layout?: "poster" | "stack" | "inline";
}

export function CatalogBadges({ lang, episodeCurrent, movieType, savedEpisode, layout = "poster" }: Props) {
  const audio = catalogAudio(lang);
  const episode = catalogEpisode(episodeCurrent, movieType) || catalogEpisode(savedEpisode, movieType);
  if (audio.length === 0 && !episode) return null;
  return (
    <span className={`catalog-badges catalog-badges--${layout}`} data-catalog-badges={layout}>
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
