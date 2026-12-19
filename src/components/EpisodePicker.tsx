import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { PlayIcon } from "@phosphor-icons/react";
import { normalizeEpisodeLabel } from "../utils/format";
import { episodeGroups, episodeNumber, findEpisodeByNumber } from "../utils/episodeGroups";
import { Button } from "./reui/watch-primitives";
import "../styles/watch-episode-picker.css";

type Props = {
  episodes: readonly string[];
  activeIndex: number;
  onSelect: (index: number) => void;
  appearance?: "panel" | "screen";
};

export function EpisodePicker({ episodes, activeIndex, onSelect, appearance = "panel" }: Props) {
  const groups = useMemo(() => episodeGroups(episodes), [episodes]);
  const [browse, setBrowse] = useState<{ key: string; episode: number }>();
  const [query, setQuery] = useState("");
  const [invalid, setInvalid] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const fieldId = useId();
  const activeGroup = groups.find((group) => group.indexes.includes(activeIndex));
  const group = (browse?.episode === activeIndex && groups.find((item) => item.key === browse.key)) || activeGroup || groups[0];

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    list.scrollTop = 0;
    const active = list.querySelector<HTMLElement>('[aria-current="true"]');
    if (active && active.offsetTop + active.offsetHeight > list.clientHeight) {
      list.scrollTop = active.offsetTop;
    }
  }, [group?.key, activeIndex]);

  if (!group) return null;
  const showQuickJump = groups.length > 1 || episodes.length > 20;
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const match = findEpisodeByNumber(episodes, query);
    if (match < 0) { setInvalid(true); return; }
    setInvalid(false);
    setQuery("");
    setBrowse(undefined);
    onSelect(match);
  };

  return (
    <div className="episode-picker" data-episode-picker={appearance}>
      {groups.length > 1 && (
        <div data-motion-group="compact" className="episode-picker-ranges" role="group" aria-label="Khoảng tập">
          {groups.map((item) => (
            <Button key={item.key} aria-pressed={group.key === item.key} className="episode-range"
              onClick={() => setBrowse({ key: item.key, episode: activeIndex })}>
              {item.label}
            </Button>
          ))}
        </div>
      )}
      {showQuickJump && (
        <form className="episode-jump" onSubmit={submit} aria-label="Tìm tập theo số">
          <label htmlFor={fieldId}>Đến tập</label>
          <span data-christmas-input="mini">
          <input id={fieldId} value={query} inputMode="numeric" type="text" autoComplete="off"
            placeholder="Số tập" maxLength={8}
            onChange={(event) => { setQuery(event.target.value); setInvalid(false); }}
            aria-invalid={invalid || undefined} aria-describedby={invalid ? `${fieldId}-error` : undefined} />
          </span>
          <Button type="submit" className="episode-jump-submit">Đi</Button>
          {invalid && <p id={`${fieldId}-error`} role="status">Không tìm thấy số tập trong nguồn này.</p>}
        </form>
      )}
      <div data-motion-group="compact" ref={listRef} className="episode-picker-list" role="group" aria-label="Tập trong khoảng đang chọn">
        {group.indexes.map((index) => {
          const number = episodeNumber(episodes[index]);
          const label = number == null ? normalizeEpisodeLabel(episodes[index]) : `Tập ${number}`;
          return (
            <Button key={index} title={label} aria-label={label} aria-current={index === activeIndex ? "true" : undefined}
              onClick={() => onSelect(index)} className="episode-picker-item">
              {index === activeIndex && <PlayIcon size={10} weight="fill" aria-hidden />}
              <span className="truncate">{number == null ? label : String(number).padStart(2, "0")}</span>
            </Button>
          );
        })}
      </div>
    </div>
  );
}
