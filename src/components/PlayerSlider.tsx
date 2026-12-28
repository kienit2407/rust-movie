import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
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
  seekFeedback?: { id: number; text: string };
};

function SeekCrab() {
  return <svg className="player-seek-crab" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
    <g fill="none" stroke="#9b4936" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 17 5 20 3.5 24 M11 21 7 24 5.5 27 M13 22 10 26 9 28.5 M22 17 27 20 28.5 24 M21 21 25 24 26.5 27 M19 22 22 26 23 28.5" />
    </g>
    {[false,true].map((mirrored) => <g key={String(mirrored)} transform={mirrored ? "translate(32 0) scale(-1 1)" : undefined}>
      <g className="player-seek-crab__claw">
        <path d="M10.5 16.5 5.9 14l-1.2-4.5" stroke="#9b4936" strokeWidth="2" fill="none" strokeLinecap="round"/>
        <path d="M5.2 12.7C1 12.1.4 8 2.4 4.5L5.8 8l3.4-3c2.2 3.9.4 7.8-4 7.7Z" fill="#fa9b76" stroke="#6f3028" strokeWidth="1.1" strokeLinejoin="round"/>
      </g>
    </g>)}
    <path d="M8 14.8C8 10.6 11.6 8.6 16 8.6s8 2 8 6.2l.7 3.7C24.7 22.6 20.4 25 16 25s-8.7-2.4-8.7-6.5Z" fill="#f07b56" stroke="#6f3028" strokeWidth="1.2"/>
    <path d="M11 13.4c2-2.3 8-2.3 10 0" stroke="#ffbf9c" strokeWidth="1.25" strokeLinecap="round" fill="none"/>
    <circle cx="12.8" cy="15.9" r="1.5" fill="#3a211f"/><circle cx="19.2" cy="15.9" r="1.5" fill="#3a211f"/>
    <circle cx="12.3" cy="15.4" r=".48" fill="#fff"/><circle cx="18.7" cy="15.4" r=".48" fill="#fff"/>
    <path d="M14.5 20q1.5 1.1 3 0" stroke="#6f3028" strokeWidth="1" fill="none" strokeLinecap="round"/>
  </svg>;
}

export function PlayerSlider({
  label, min = 0, max, step, value, onChange, format, buffered, timeline,
  disabled, className = "", onKeyDown, onInteraction, seekFeedback,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const feedbackRef = useRef<HTMLSpanElement>(null);
  const activePointer = useRef<number | null>(null);
  const relativeDrag = useRef<{ ratio: number; value: number; started: number; moved: boolean } | null>(null);
  const [seekPulse, setSeekPulse] = useState(0);
  const [peek, setPeek] = useState<number | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const percent = (n: number) => Math.max(0, Math.min(100, (n - min) / (max - min) * 100));
  const shown = drag ?? value;
  const visibleFeedback = timeline && drag === null ? seekFeedback : undefined;
  const feedbackActive = Boolean(visibleFeedback);
  const feedbackRatio = percent(shown) / 100;
  useLayoutEffect(() => {
    const rail = railRef.current;
    const badge = feedbackRef.current;
    if (!feedbackActive || !rail || !badge) return;
    const update = () => {
      const rect = rail.getBoundingClientRect();
      const style = getComputedStyle(rail);
      const x = rect.left + rect.width * feedbackRatio;
      const margin = badge.offsetWidth * .67 + 3;
      badge.style.setProperty("--player-slider-accent", style.getPropertyValue("--player-slider-accent"));
      badge.style.setProperty("--watch-film-ink", style.getPropertyValue("--watch-film-ink"));
      badge.style.left = `${Math.max(margin, Math.min(window.innerWidth - margin, x))}px`;
      badge.style.top = `${rect.top + rect.height / 2}px`;
      badge.toggleAttribute("data-positioned", rect.width > 0 && rect.bottom >= 0 && rect.top <= window.innerHeight);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(rail);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [feedbackActive, feedbackRatio, visibleFeedback?.id]);

  const wasFeedback = useRef(false);
  useEffect(() => {
    if (wasFeedback.current && !feedbackActive) setSeekPulse((pulse) => pulse + 1);
    wasFeedback.current = feedbackActive;
  }, [feedbackActive]);

  const pointAt = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const extent = Math.max(1, rect.width);
    return { ratio: (event.clientX - rect.left) / extent, extent };
  };
  const valueAtRatio = (ratio: number) => {
    if (ratio >= 1) return max;
    return Math.max(min, Math.min(max, min + Math.round(((max - min) * ratio) / step) * step));
  };
  const valueAt = (event: PointerEvent<HTMLDivElement>) => valueAtRatio(pointAt(event).ratio);
  const dragValueAt = (event: PointerEvent<HTMLDivElement>) => {
    const gesture = relativeDrag.current;
    if (!gesture) return valueAt(event);
    const point = pointAt(event);
    const delta = point.ratio - gesture.ratio;
    if (Math.abs(delta * point.extent) >= 4) gesture.moved = true;
    if (!gesture.moved) return gesture.value;
    return valueAtRatio((gesture.value - min) / (max - min || 1) + delta);
  };

  const cancel = () => {
    activePointer.current = null;
    relativeDrag.current = null;
    setDrag(null);
    setPeek(null);
    onInteraction?.();
  };

  return (
    <div data-ctrl data-history-gesture-ignore className={`player-slider ${className}`} data-timeline={timeline ? "" : undefined}
      data-dragging={drag !== null ? "" : undefined} data-disabled={disabled ? "" : undefined}
        onContextMenu={(event) => { if (timeline) event.preventDefault(); }}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0 || disabled) return;
          event.preventDefault();
          if (!timeline && event.pointerType !== "touch") inputRef.current?.focus({ preventScroll: true });
          activePointer.current = event.pointerId;
          event.currentTarget.setPointerCapture(event.pointerId);
          // Mobile rail holds are relative to the current playhead, not the finger.
          // Only a short stationary tap seeks directly to the touched position.
          const mobile = timeline && Boolean(event.currentTarget.closest("[data-mobile-player]"));
          relativeDrag.current = mobile ? { ratio: pointAt(event).ratio, value, started: performance.now(), moved: false } : null;
          const next = mobile ? value : valueAt(event);
          setPeek(next);
          setDrag(next);
          onInteraction?.();
          if (!timeline) onChange(next);
        }}
        onPointerMove={(event) => {
          const captured = activePointer.current === event.pointerId;
          if (disabled || (!captured && (!timeline || event.pointerType === "touch"))) return;
          const next = captured ? dragValueAt(event) : valueAt(event);
          setPeek(next);
          if (captured && next !== drag) {
            setDrag(next);
            if (!timeline) onChange(next);
          }
        }}
        onPointerLeave={() => { if (drag === null) setPeek(null); }}
        onPointerUp={(event) => {
          if (activePointer.current !== event.pointerId) return;
          const gesture = relativeDrag.current;
          if (gesture) {
            const relativeValue = dragValueAt(event);
            const tap = !gesture.moved && performance.now() - gesture.started < 220;
            if (tap || gesture.moved) {
              const next = tap ? valueAt(event) : relativeValue;
              if (tap || next !== gesture.value) onChange(next);
              setSeekPulse((pulse) => pulse + 1);
            }
          } else {
            const next = valueAt(event);
            if (timeline || next !== drag) onChange(next);
            if (timeline) setSeekPulse((pulse) => pulse + 1);
          }
          cancel();
        }}
        onPointerCancel={(event) => { if (activePointer.current === event.pointerId) cancel(); }}
        onLostPointerCapture={(event) => { if (activePointer.current === event.pointerId) cancel(); }}>
      <div ref={railRef} className="player-slider__rail" data-seek-track={timeline ? "" : undefined} aria-hidden="true">
        <span className="player-slider__paint">
          {buffered?.map(([start, end], index) => <span key={index} className="player-slider__buffer"
            style={{ left: `${start}%`, width: `${end - start}%` }} />)}
          {peek !== null && timeline && drag === null && (
            <span className="player-slider__preview-fill" style={{ width: `${percent(peek)}%` }} />
          )}
          <span className="player-slider__fill" data-film-progress={timeline ? "" : undefined} style={{ width: `${percent(shown)}%` }} />
        </span>
        {!visibleFeedback && <span key={`thumb-${seekPulse}`} className="player-slider__thumb"
          data-seek-pulse={timeline && seekPulse > 0 ? "" : undefined}
          data-crab-thumb={timeline || undefined}
          style={{ left: `${percent(shown)}%` }}>{timeline && <SeekCrab />}</span>}
      </div>
      {visibleFeedback && createPortal(
        <span key={visibleFeedback.id} ref={feedbackRef} className="player-seek-feedback-badge" data-seek-feedback="true" aria-hidden="true">
          <span className="player-seek-feedback-text">{visibleFeedback.text}</span>
        </span>,
        document.fullscreenElement ?? document.body,
      )}
      {peek !== null && timeline && <div className="player-slider__peek" style={{ left: `clamp(1.8rem, ${percent(peek)}%, calc(100% - 1.8rem))` }} aria-hidden="true">
        {format(peek)}
      </div>}
      <input ref={inputRef} className="player-slider__input" type="range" aria-label={label}
        aria-valuetext={format(shown)} min={min} max={max} step={step} value={shown} disabled={disabled}
        onKeyDown={(event) => {
          setPeek(null);
          onKeyDown?.(event);
          if (timeline && event.defaultPrevented && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) setSeekPulse((pulse) => pulse + 1);
        }}
        onChange={(event) => {
          onChange(event.currentTarget.valueAsNumber);
          if (timeline) setSeekPulse((pulse) => pulse + 1);
        }}
      />
    </div>
  );
}
