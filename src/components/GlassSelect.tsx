import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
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

export function GlassSelect({
  value,
  options,
  placeholder,
  ariaLabel,
  onChange,
  className = "",
}: GlassSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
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

      <AnimatePresence>
        {open && (
          <motion.ul
            role="listbox"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 480, damping: 34 }}
            className="liquid-glass hide-scrollbar absolute left-0 top-[calc(100%+8px)] z-50 max-h-72 min-w-[190px] overflow-y-auto rounded-2xl p-1.5"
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
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
