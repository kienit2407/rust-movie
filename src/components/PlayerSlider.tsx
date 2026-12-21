import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import "../styles/player-slider.css";

export type BufferedSpan = readonly [startPercent: number, endPercent: number];

type Props = {
  label: string;
  min?: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
  format: (value: number) => string;
  buffered?: readonly BufferedSpan[];
  timeline?: boolean;
  disabled?: boolean;
  className?: string;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  onInteraction?: () => void;
};

export function PlayerSlider({
  label, min = 0, max, step, value, onChange, format, buffered, timeline,
  disabled, className = "", onKeyDown, onInteraction,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [peek, setPeek] = useState<number | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const percent = (n: number) => Math.max(0, Math.min(100, (n - min) / (max - min) * 100));
  const shown = drag ?? value;

  const valueAt = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const rotated = event.currentTarget.closest('[data-player-mode="landscape"]:not(:fullscreen)') &&
      window.matchMedia("(orientation: portrait)").matches;
    const point = rotated ? (event.clientY - rect.top) / rect.height : (event.clientX - rect.left) / rect.width;
    const ratio = Math.max(0, Math.min(1, point));
    if (ratio === 1) return max;
    return Math.min(max, min + Math.round((max - min) * ratio / step) * step);
  };

  const cancel = () => {
    setDrag(null);
    setPeek(null);
    onInteraction?.();
  };

  return (
    <div data-ctrl data-history-gesture-ignore className={`player-slider ${className}`} data-timeline={timeline ? "" : undefined}
      data-dragging={drag !== null ? "" : undefined} data-disabled={disabled ? "" : undefined}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0 || disabled) return;
          event.preventDefault();
          if (event.pointerType !== "touch") inputRef.current?.focus({ preventScroll: true });
          event.currentTarget.setPointerCapture(event.pointerId);
          const next = valueAt(event);
          setPeek(next);
          setDrag(next);
          onInteraction?.();
          if (!timeline) onChange(next);
        }}
        onPointerMove={(event) => {
          const captured = event.currentTarget.hasPointerCapture(event.pointerId);
          if (disabled || (!captured && (!timeline || event.pointerType === "touch"))) return;
          const next = valueAt(event);
          setPeek(next);
          if (captured && next !== drag) {
            setDrag(next);
            if (!timeline) onChange(next);
          }
        }}
        onPointerLeave={() => { if (drag === null) setPeek(null); }}
        onPointerUp={(event) => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
          const next = valueAt(event);
          if (timeline || next !== drag) onChange(next);
          cancel();
        }}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}>
      <div className="player-slider__rail" data-seek-track={timeline ? "" : undefined} aria-hidden="true">
        {buffered?.map(([start, end], index) => <span key={index} className="player-slider__buffer"
          style={{ left: `${start}%`, width: `${end - start}%` }} />)}
        {peek !== null && timeline && drag === null && (
          <span className="player-slider__preview-fill" style={{ width: `${percent(peek)}%` }} />
        )}
        <span className="player-slider__fill" data-film-progress={timeline ? "" : undefined} style={{ width: `${percent(shown)}%` }} />
        <span className="player-slider__thumb" style={{ left: `${percent(shown)}%` }} />
      </div>
      {peek !== null && timeline && <div className="player-slider__peek" style={{ left: `clamp(1.8rem, ${percent(peek)}%, calc(100% - 1.8rem))` }} aria-hidden="true">
        {format(peek)}
      </div>}
      <input ref={inputRef} className="player-slider__input" type="range" aria-label={label}
        aria-valuetext={format(shown)} min={min} max={max} step={step} value={shown} disabled={disabled}
        onKeyDown={(event) => {
          setPeek(null);
          onKeyDown?.(event);
        }}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
      />
    </div>
  );
}
