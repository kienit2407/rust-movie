import { useEffect, useId, useRef, type KeyboardEvent } from "react";
import {
  CheckIcon, ClosedCaptioningIcon, HardDrivesIcon, MicrophoneStageIcon, SpeakerHighIcon,
} from "./Icon";
import { Button } from "./reui/watch-primitives";
import { parseSourceLabels } from "../utils/sourceLabels";
import "../styles/watch-source-picker.css";

const sourceTypeIcon = {
  subtitle: ClosedCaptioningIcon,
  dubbed: MicrophoneStageIcon,
  narrated: SpeakerHighIcon,
  generic: HardDrivesIcon,
};

interface Props {
  names: readonly string[];
  selectedIndex: number;
  onSelect: (index: number) => void;
  placement?: "page" | "drawer";
  posterUrl?: string;
  movieTitle: string;
  compact?: boolean;
}

export function SourcePicker({ names, selectedIndex, onSelect, posterUrl, movieTitle, placement = "page", compact = false }: Props) {
  const headingId = useId();
  const chips = useRef<HTMLDivElement>(null);
  const sources = parseSourceLabels(names);

  function chipAt(index: number) {
    return chips.current?.querySelector<HTMLButtonElement>(`[data-source-index="${index}"]`);
  }

  useEffect(() => {
    const selected = chips.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]');
    if (selected) revealChip(chips.current, selected);
  }, [selectedIndex, names.length]);

  useEffect(() => {
    if (placement === "drawer") chips.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
  }, [placement]);

  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = names.length - 1;
    let next: number;
    switch (event.key) {
      case "ArrowRight": case "ArrowDown": next = index === last ? 0 : index + 1; break;
      case "ArrowLeft": case "ArrowUp": next = index === 0 ? last : index - 1; break;
      case "Home": next = 0; break;
      case "End": next = last; break;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
    const chip = chipAt(next);
    if (chip) {
      chip.focus({ preventScroll: true });
      revealChip(chips.current, chip);
    }
    onSelect(next);
  }

  if (!names.length) return null;
  const single = names.length === 1;

  return (
    <div className="watch-source-picker" data-source-picker={placement} data-source-compact={compact || undefined}>
      <div className="watch-source-label" id={headingId}><HardDrivesIcon size={15} aria-hidden /> Nguồn phát</div>
      {/* Match the app's horizontal source strip on phones; clicking never scrolls the full page. */}
      <div data-motion-group="compact" className="watch-source-options" ref={chips} role="radiogroup" aria-labelledby={headingId} data-ep-strip>
        {sources.map(({ label, kind }, index) => {
          const selected = single || index === selectedIndex;
          const Icon = sourceTypeIcon[kind];
          return (
            <Button key={index} type="button" role="radio" aria-checked={selected} tabIndex={selected ? 0 : -1}
              data-source-index={index} data-source-kind={kind} className="watch-source-chip" title={label} aria-label={label}
              disabled={single} onClick={() => { if (!selected) onSelect(index); }} onKeyDown={(event) => move(event, index)}>
              {!compact && posterUrl && <img className="watch-source-art" src={posterUrl} alt="" decoding="async" loading="lazy"
                draggable={false} onError={(event) => { event.currentTarget.hidden = true; }} key={posterUrl} />}
              <span className="watch-source-copy">
                <span className="watch-source-format"><Icon size={15} aria-hidden /><span>{label}</span></span>
                {!compact && <strong className="watch-source-title">{movieTitle}</strong>}
                {!compact && selected && !single && <span className="watch-source-status"><CheckIcon className="watch-source-check" size={12} weight="bold" aria-hidden />Đang chọn</span>}
              </span>
            </Button>
          );
        })}
      </div>
    </div>
  );
}


function revealChip(list: HTMLDivElement | null, chip: HTMLButtonElement) {
  if (!list) return;
  const { left, right, top, bottom } = chip.getBoundingClientRect();
  const bounds = list.getBoundingClientRect();
  if (left < bounds.left) list.scrollLeft -= bounds.left - left + 2;
  else if (right > bounds.right) list.scrollLeft += right - bounds.right + 2;
  if (top < bounds.top) list.scrollTop -= bounds.top - top + 2;
  else if (bottom > bounds.bottom) list.scrollTop += bottom - bounds.bottom + 2;
}
