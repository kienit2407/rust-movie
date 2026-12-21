import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useIsPresent, useReducedMotion, type HTMLMotionProps } from "motion/react";
import { Check, ChevronDown } from "./Icon";

export interface GlassSelectOption {
  value: string;
  label: string;
}

export interface GlassSelectProps {
  value: string;
  options: GlassSelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  onChange: (value: string) => void;
  className?: string;
  disabled?: boolean;
  portalContainer?: HTMLElement | null;
}

function SelectMotionList({ ref, ...props }: HTMLMotionProps<"ul"> & { ref: React.Ref<HTMLUListElement> }) {
  const isPresent = useIsPresent();
  return <motion.ul {...props} ref={ref} inert={!isPresent} aria-hidden={!isPresent || undefined} />;
}

interface PopoverPos {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
  flipUp: boolean;
}

/**
 * Filter dropdown that renders its listbox in a body portal with fixed
 * positioning — parent rails with overflow-x-auto can never clip it.
 */
export function GlassSelect({
  value,
  options,
  placeholder,
  ariaLabel,
  onChange,
  className = "",
  disabled = false,
  portalContainer,
}: GlassSelectProps) {
  const [open, setOpen] = useState(false);
  const reducedMotion = useReducedMotion();
  const listId = useId();
  const initialFocus = useRef<"current" | "last">("current");
  const [pos, setPos] = useState<PopoverPos | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  const measure = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
    const viewportWidth = window.visualViewport?.width ?? window.innerWidth;
    const below = viewportHeight - r.bottom - 12;
    const above = r.top - 12;
    const flipUp = below < 280 && above > below;
    const width = Math.min(Math.max(r.width, 170), viewportWidth - 16);
    setPos({
      left: Math.max(8, Math.min(r.left, viewportWidth - width - 8)),
      top: flipUp ? r.top - 8 : r.bottom + 8,
      width,
      maxHeight: Math.max(56, Math.min(288, flipUp ? above : below)),
      flipUp,
    });
  }, []);

  // Reposition on scroll/resize while open (fixed coords go stale otherwise).
  useLayoutEffect(() => {
    if (!open) return;
    measure();
    const onScrollOrResize = () => measure();
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    window.visualViewport?.addEventListener("resize", onScrollOrResize);
    return () => {
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
      window.visualViewport?.removeEventListener("resize", onScrollOrResize);
    };
  }, [open, measure]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const t = e.target as Node;
      // The listbox lives in a body portal, so it is NOT inside rootRef —
      // without this check, mousedown on an option unmounts the list before
      // the click ever fires and the selection is lost.
      if (listRef.current && listRef.current.contains(t)) return;
      if (rootRef.current && !rootRef.current.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const positioned = pos != null;
  useEffect(() => {
    if (!open || !positioned) return;
    const frame = requestAnimationFrame(() => {
      const list = listRef.current;
      if (!list) return;
      const choices = Array.from(list.querySelectorAll<HTMLButtonElement>('[role="option"]'));
      const target = initialFocus.current === "last"
        ? choices.at(-1)
        : choices.find((option) => option.getAttribute("aria-selected") === "true") ?? choices[0];
      if (target) {
        target.focus({ preventScroll: true });
        const itemTop = target.getBoundingClientRect().top - list.getBoundingClientRect().top;
        if (itemTop + target.offsetHeight > list.clientHeight || itemTop < 0) {
          list.scrollTop += itemTop - list.clientHeight / 2;
        }
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [open, positioned]);

  function moveListFocus(event: ReactKeyboardEvent<HTMLUListElement>) {
    if (event.key === "Tab") {
      setOpen(false);
      buttonRef.current?.focus();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const choices = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]'));
    const active = choices.indexOf(document.activeElement as HTMLButtonElement);
    const index = event.key === "Home" ? 0 : event.key === "End" ? choices.length - 1
      : event.key === "ArrowDown" ? Math.min(active + 1, choices.length - 1) : Math.max(0, active - 1);
    choices[index]?.focus();
  }

  const selected = options.find((o) => o.value === value);
  const displayLabel = selected?.label ?? placeholder ?? options[0]?.label ?? "";

  return (
    <div ref={rootRef} className={`relative inline-block ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => { initialFocus.current = "current"; setOpen((v) => !v); }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          initialFocus.current = event.key === "ArrowUp" ? "last" : "current";
          setOpen(true);
        }}
        className={`liquid-glass-pill inline-flex h-10 items-center justify-between gap-2.5 rounded-xl px-3.5 text-sm font-medium transition-colors ${
          value
            ? "border-[var(--accent)]/45 bg-[var(--accent)]/12 text-white"
            : "text-white/85 hover:bg-white/[0.12] hover:text-white"
        }`}
      >
        <span className="truncate">{displayLabel}</span>
        <ChevronDown
          size={15}
          className={`shrink-0 text-white/60 transition-transform duration-200 ${
            open ? "rotate-180 text-white" : ""
          }`}
        />
      </button>

      {createPortal(
        <AnimatePresence>
          {open && pos && (
            <SelectMotionList
              key="glass-select-options"
              ref={listRef}
              role="listbox"
              id={listId}
              aria-label={ariaLabel ?? displayLabel}
              onKeyDown={moveListFocus}
              data-motion-group="compact"
              data-overlay-motion="select"
              initial={reducedMotion ? false : { opacity: 0, y: pos.flipUp ? 16 : -16, scale: 0.965 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: reducedMotion ? 0 : pos.flipUp ? 10 : -10, scale: reducedMotion ? 1 : 0.98, transition: { duration: reducedMotion ? 0 : 0.2 } }}
              transition={{ duration: reducedMotion ? 0 : 0.28, ease: [0.17, 0.8, 0.17, 1] }}
              style={{
                left: pos.left,
                top: pos.flipUp ? undefined : pos.top,
                bottom: pos.flipUp ? window.innerHeight - pos.top : undefined,
                transformOrigin: pos.flipUp ? "bottom center" : "top center",
                width: pos.width,
                maxHeight: pos.maxHeight,
              }}
              className="liquid-glass liquid-glass-menu hide-scrollbar fixed z-[70] max-h-72 overflow-y-auto rounded-2xl p-1.5"
            >
              {options.map((opt) => {
                const active = opt.value === value;
                return (
                  <li key={opt.value} role="presentation">
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      tabIndex={-1}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                        buttonRef.current?.focus();
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-bright)] ${
                        active
                          ? "bg-white/[0.14] font-medium text-white"
                          : "text-white/75 hover:bg-white/[0.08] hover:text-white"
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {active && <Check size={14} className="shrink-0 text-[var(--accent-bright)]" />}
                    </button>
                  </li>
                );
              })}
            </SelectMotionList>
          )}
        </AnimatePresence>,
        portalContainer ?? document.body,
      )}
    </div>
  );
}