import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { Check, ChevronDown } from "lucide-react";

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
}

interface PopoverPos {
  left: number;
  top: number;
  width: number;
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
}: GlassSelectProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<PopoverPos | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  const measure = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    const flipUp = window.innerHeight - r.bottom < 300 && r.top > 320;
    setPos({
      left: Math.min(r.left, window.innerWidth - 200),
      top: flipUp ? r.top - 8 : r.bottom + 8,
      width: Math.max(r.width, 190),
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
    return () => {
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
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
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const selected = options.find((o) => o.value === value);
  const displayLabel = selected?.label ?? placeholder ?? options[0]?.label ?? "";

  return (
    <div ref={rootRef} className={`relative inline-block ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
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

      {open && pos
        ? createPortal(
            <motion.ul
              ref={listRef}
              role="listbox"
              data-motion-group="compact"
              initial={{ opacity: 0, y: pos.flipUp ? 6 : -6, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: pos.flipUp ? 6 : -6, scale: 0.94 }}
              transition={{ type: "spring", stiffness: 480, damping: 34 }}
              style={{
                left: pos.left,
                top: pos.top,
                minWidth: pos.width,
                transform: pos.flipUp ? "translateY(-100%)" : undefined,
              }}
              className="liquid-glass hide-scrollbar fixed z-[70] max-h-72 overflow-y-auto rounded-2xl p-1.5"
            >
              {options.map((opt) => {
                const active = opt.value === value;
                return (
                  <li key={opt.value} role="option" aria-selected={active}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[13px] transition-colors ${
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
            </motion.ul>,
            document.body,
          )
        : null}
    </div>
  );
}