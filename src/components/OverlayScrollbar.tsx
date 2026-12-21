import { useEffect, useRef, type RefObject } from "react";
import { useI18n } from "../i18n";
import "../styles/overlay-scrollbar.css";

export function OverlayScrollbar({ scrollRef, layer = false }: { scrollRef: RefObject<HTMLElement | null>; layer?: boolean }) {
  const railRef = useRef<HTMLDivElement>(null);
  const { t } = useI18n();

  useEffect(() => {
    const scroller = scrollRef.current;
    const rail = railRef.current;
    if (!scroller || !rail) return;

    let frame = 0;
    let dragOffset = 0;
    let thumbHeight = 0;
    const scrollLimit = () => Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    const update = () => {
      frame = 0;
      const max = scrollLimit();
      const track = rail.clientHeight;
      const visible = track > 0 && max > 1 && getComputedStyle(scroller).overflowY === "auto";
      rail.toggleAttribute("data-scrollable", visible);
      if (!visible) return;
      thumbHeight = Math.min(track, Math.max(28, track * scroller.clientHeight / scroller.scrollHeight));
      const position = Math.max(0, Math.min(1, scroller.scrollTop / max));
      rail.style.setProperty("--thumb-height", `${thumbHeight}px`);
      rail.style.setProperty("--thumb-y", `${position * (track - thumbHeight)}px`);
      rail.setAttribute("aria-valuenow", String(Math.round(position * 100)));
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };

    const resize = new ResizeObserver(schedule);
    const observeContents = () => {
      resize.disconnect();
      resize.observe(scroller);
      resize.observe(rail);
      for (const child of scroller.children) resize.observe(child);
      schedule();
    };
    const mutation = new MutationObserver(observeContents);
    mutation.observe(scroller, { childList: true });
    observeContents();

    const moveTo = (clientY: number) => {
      const bounds = rail.getBoundingClientRect();
      const travel = bounds.height - thumbHeight;
      if (travel > 0) scroller.scrollTop = (clientY - bounds.top - dragOffset) / travel * scrollLimit();
    };
    const pointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || !event.isPrimary) return;
      const thumb = rail.firstElementChild?.getBoundingClientRect();
      dragOffset = thumb && event.clientY >= thumb.top && event.clientY <= thumb.bottom
        ? event.clientY - thumb.top : thumbHeight / 2;
      rail.focus({ preventScroll: true });
      rail.setPointerCapture(event.pointerId);
      rail.toggleAttribute("data-dragging", true);
      moveTo(event.clientY);
    };
    const pointerMove = (event: PointerEvent) => {
      if (rail.hasPointerCapture(event.pointerId)) moveTo(event.clientY);
    };
    const stopDrag = () => { rail.removeAttribute("data-dragging"); };
    const keyDown = (event: KeyboardEvent) => {
      const page = scroller.clientHeight;
      const y = scroller.scrollTop;
      const offsets: Record<string, number> = { ArrowDown: y + 40, ArrowUp: y - 40,
        PageDown: y + page, PageUp: y - page, Home: 0, End: scrollLimit() };
      if (!Object.hasOwn(offsets, event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      scroller.scrollTop = offsets[event.key];
    };
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || !event.deltaY) return;
      event.preventDefault();
      scroller.scrollTop += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? scroller.clientHeight : 1);
    };
    scroller.addEventListener("scroll", schedule, { passive: true });
    rail.addEventListener("pointerdown", pointerDown);
    rail.addEventListener("pointermove", pointerMove);
    rail.addEventListener("lostpointercapture", stopDrag);
    rail.addEventListener("keydown", keyDown);
    rail.addEventListener("wheel", wheel, { passive: false });
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      mutation.disconnect();
      scroller.removeEventListener("scroll", schedule);
      rail.removeEventListener("pointerdown", pointerDown);
      rail.removeEventListener("pointermove", pointerMove);
      rail.removeEventListener("lostpointercapture", stopDrag);
      rail.removeEventListener("keydown", keyDown);
      rail.removeEventListener("wheel", wheel);
    };
  }, [scrollRef]);

  return <div ref={railRef} className="overlay-scrollbar" data-scroll-layer={layer || undefined}
    role="scrollbar" tabIndex={0} aria-label={t("pageScrollBar")} aria-controls={layer ? "watch-scroll-container" : "app-scroll-container"}
    aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0}>
    <span aria-hidden="true" />
  </div>;
}
