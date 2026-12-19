import { useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { CaretDownIcon } from "@phosphor-icons/react";
import { Button } from "./reui/watch-primitives";

interface Props {
  children: ReactNode;
  enabled: boolean;
  summary?: string;
  total: number;
  listClassName?: string;
}

// Match Tailwind's lg breakpoint: desktop never uses the disclosure.
const compactQuery = "(width < 64rem)";
function subscribeCompact(onChange: () => void) {
  const query = window.matchMedia(compactQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
const isCompact = () => window.matchMedia(compactQuery).matches;
const serverIsCompact = () => false;

/** Keep episode-changing targets out of the scroll path on compact screens. */
export function MobileEpisodeDisclosure({ children, enabled, summary, total, listClassName = "" }: Props) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const compact = useSyncExternalStore(subscribeCompact, isCompact, serverIsCompact);
  const reducedMotion = useReducedMotion();
  if (!enabled) return children;
  const visible = !compact || expanded;
  const animated = compact && !reducedMotion;
  const label = expanded ? "Ẩn danh sách tập" : "Hiện danh sách tập";

  return (
    <>
      <Button type="button" variant="secondary" aria-label={label} aria-expanded={expanded} aria-controls={id}
        aria-describedby={`${id}-summary`} className="mb-3 w-full px-3 text-left lg:hidden"
        onClick={() => setExpanded((open) => !open)}>
        <span className="flex w-full min-w-0 items-center justify-between gap-2">
          <span>{label}</span>
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <span id={`${id}-summary`} className="truncate">{summary || `${total} tập`}</span>
            <CaretDownIcon size={15} aria-hidden className={`motion-safe:transition-transform ${expanded ? "rotate-180" : ""}`} />
          </span>
        </span>
      </Button>
      <motion.div id={id} initial={false} inert={!visible} aria-hidden={!visible || undefined}
        style={animated ? undefined : { height: visible ? "auto" : 0, opacity: visible ? 1 : 0, visibility: visible ? "visible" : "hidden" }}
        animate={animated ? (visible
          ? { height: "auto", opacity: 1, visibility: "visible" }
          : { height: 0, opacity: 0, transitionEnd: { visibility: "hidden" } }) : undefined}
        transition={{ duration: 0.22, ease: [0.2, 0.65, 0.3, 1] }}
        className="overflow-clip lg:overflow-visible">
        <div className={listClassName}>{children}</div>
      </motion.div>
    </>
  );
}
