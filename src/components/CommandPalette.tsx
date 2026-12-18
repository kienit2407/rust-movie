import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useNavigate } from "react-router-dom";
import {
  Clock,
  Home,
  LayoutGrid,
  Search,
  Settings,
  Sparkles,
  Tv,
  X,
} from "lucide-react";

import { useApp } from "../context/AppContext";
import { useI18n } from "../i18n";
import { searchMovies } from "../services/tauriApi";
import type { MovieSummary } from "../types/movie";

type QuickJump = {
  label: string;
  to: string;
  icon: typeof Home;
};

export default function CommandPalette() {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    searchHistory,
    addSearchHistory,
    removeSearchHistory,
    clearSearchHistory,
  } = useApp();
  const { t } = useI18n();
  const navigate = useNavigate();
  const tr = (key: string, fallback: string) => {
    const val = t(key);
    return val === key ? fallback : val;
  };

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MovieSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(-1);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const quickJumps: QuickJump[] = useMemo(
    () => [
      { label: t("desktopNavHome"), to: "/", icon: Home },
      { label: t("desktopNavMovies"), to: "/kham-pha/list/phim-le", icon: Sparkles },
      { label: t("desktopNavSeries"), to: "/kham-pha/list/phim-bo", icon: Tv },
      { label: t("desktopNavAnime"), to: "/kham-pha/list/hoat-hinh", icon: LayoutGrid },
      { label: t("desktopNavLibrary"), to: "/thu-vien", icon: Clock },
      { label: t("desktopSettings"), to: "/cai-dat", icon: Settings },
    ],
    [t]
  );

  // Reset + focus on open
  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery("");
      setResults([]);
      setSelected(-1);
      setLoading(false);
      const id = requestAnimationFrame(() => inputRef.current?.focus());
      return () => cancelAnimationFrame(id);
    }
  }, [commandPaletteOpen]);

  // Debounced live search (280ms)
  useEffect(() => {
    const q = query.trim();
    setSelected(-1);
    if (!q) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    let cancelled = false;
    const id = window.setTimeout(() => {
      searchMovies(q, "page=1&limit=8")
        .then((res) => {
          if (cancelled) return;
          setResults(res.items ?? []);
          setSelected(-1);
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 280);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
  }, [query]);

  const close = () => setCommandPaletteOpen(false);

  // Escape closes the palette even when focus has left the input
  // (e.g. after clicking a result row).
  useEffect(() => {
    if (!commandPaletteOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commandPaletteOpen]);

  const goMovie = (m: MovieSummary) => {
    close();
    navigate(`/phim/${m.slug}`);
  };

  const submitQuery = () => {
    const q = query.trim();
    if (!q) return;
    addSearchHistory(q);
    close();
    navigate(`/tim-kiem?q=${encodeURIComponent(q)}`);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (results.length === 0) return;
      setSelected((s) => (s < results.length - 1 ? s + 1 : results.length - 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelected((s) => (s > 0 ? s - 1 : -1));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (results.length > 0 && selected >= 0 && results[selected]) {
        goMovie(results[selected]);
      } else {
        submitQuery();
      }
    }
  };

  // Keep selected row in view
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(
      `[data-idx="${selected}"]`
    );
    el?.scrollIntoView({ block: "nearest" });
  }, [selected, results]);

  return (
    <AnimatePresence>
      {commandPaletteOpen && (
        <motion.div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) close();
          }}
          style={{ background: "rgba(5,6,10,0.55)", backdropFilter: "blur(6px)" }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={t("desktopSearch")}
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className="liquid-glass w-[620px] max-w-[92vw] overflow-hidden rounded-3xl"
            onKeyDown={onKeyDown}
          >
            {/* Input row */}
            <div
              className="flex items-center gap-3 px-4"
              style={{ borderBottom: "1px solid var(--border-subtle)" }}
            >
              <Search size={17} className="shrink-0 text-[var(--text-muted)]" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                name="desktop-search"
                aria-label={t("desktopSearchPlaceholder")}
                placeholder={t("desktopSearchPlaceholder")}
                className="h-[54px] flex-1 bg-transparent text-[15px] text-[var(--text-primary)] outline-none focus-visible:outline-none placeholder:text-[var(--text-muted)]"
              />
              {query && (
                <button
                  type="button"
                  aria-label={tr("desktopSearchClear", "Xóa từ khóa")}
                  onClick={() => {
                    setQuery("");
                    inputRef.current?.focus();
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-white/[0.1] hover:text-[var(--text-primary)]"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div ref={listRef} className="max-h-[46vh] overflow-y-auto p-2">
              {/* Loading skeleton */}
              {loading && (
                <div className="space-y-1 p-1">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="flex animate-pulse items-center gap-3 rounded-lg px-2 py-2"
                    >
                      <div
                        className="h-[42px] w-[32px] rounded"
                        style={{ background: "var(--bg-elevated)" }}
                      />
                      <div className="flex-1 space-y-1.5">
                        <div
                          className="h-3 rounded"
                          style={{ background: "var(--bg-elevated)", width: "55%" }}
                        />
                        <div
                          className="h-2.5 rounded"
                          style={{ background: "var(--bg-elevated)", width: "30%" }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Results */}
              {!loading && results.length > 0 && (
                <div>
                  {results.map((m, idx) => (
                    <button
                      key={m.id}
                      type="button"
                      data-idx={idx}
                      onClick={() => goMovie(m)}
                      className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors duration-100 ${
                        idx === selected
                          ? "bg-white/[0.12]"
                          : "hover:bg-white/[0.08]"
                      }`}
                    >
                      {m.posterUrl ? (
                        <img
                          src={m.posterUrl}
                          alt=""
                          loading="lazy"
                          className="h-[46px] w-[34px] shrink-0 rounded object-cover"
                        />
                      ) : (
                        <div
                          className="h-[46px] w-[34px] shrink-0 rounded"
                          style={{ background: "var(--bg-elevated)" }}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13.5px] font-medium text-[var(--text-primary)]">
                          {m.name}
                        </div>
                        <div className="truncate text-[12px] text-[var(--text-muted)]">
                          {m.originName}
                          {m.year ? ` · ${m.year}` : ""}
                        </div>
                      </div>
                      {(m.quality || m.episodeCurrent) && (
                        <span
                          className="shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--accent-hover)]"
                          style={{
                            border: "1px solid var(--border-subtle)",
                            background: "var(--bg-elevated)",
                          }}
                        >
                          {m.episodeCurrent || m.quality}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {/* Empty state: history + quick jumps */}
              {!loading && !query.trim() && (
                <div className="space-y-3 p-1">
                  {searchHistory.length > 0 && (
                    <div>
                      <div className="flex items-center justify-between px-2 pb-1.5">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                          {tr("desktopSearchRecent", "Tìm kiếm gần đây")}
                        </span>
                        <button
                          type="button"
                          onClick={clearSearchHistory}
                          className="text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                        >
                          {tr("desktopSearchClearAll", "Xóa tất cả")}
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5 px-2">
                        {searchHistory.map((h) => (
                          <span
                            key={h.keyword}
                            className="group flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                            style={{
                              background: "var(--bg-elevated)",
                              border: "1px solid var(--border-subtle)",
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => setQuery(h.keyword)}
                              className="max-w-[160px] truncate"
                            >
                              {h.keyword}
                            </button>
                            <button
                              type="button"
                              aria-label={`${tr("desktopSearchRemove", "Xóa")} ${h.keyword}`}
                              onClick={() => void removeSearchHistory(h.keyword)}
                              className="opacity-0 transition-opacity group-hover:opacity-100"
                            >
                              <X size={11} />
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      {tr("desktopSearchQuickJump", "Truy cập nhanh")}
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {quickJumps.map((j) => {
                        const Icon = j.icon;
                        return (
                          <button
                            key={j.to}
                            type="button"
                            onClick={() => {
                              close();
                              navigate(j.to);
                            }}
                            className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[var(--text-secondary)] transition-colors duration-100 hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                          >
                            <Icon size={15} className="text-[var(--accent-hover)]" />
                            {j.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* No results */}
              {!loading && query.trim() && results.length === 0 && (
                <div className="px-3 py-6 text-center text-[13px] text-[var(--text-muted)]">
                  {tr("desktopSearchNoResults", "Không tìm thấy phim phù hợp.")}
                </div>
              )}
            </div>

            {/* Footer hints */}
            <div
              className="flex items-center gap-4 px-4 py-2 text-[11px] text-[var(--text-muted)]"
              style={{ borderTop: "1px solid var(--border-subtle)" }}
            >
              <span>
                <kbd className="rounded bg-white/[0.08] px-1.5 py-0.5">↑↓</kbd>{" "}
                {tr("desktopSearchNavigate", "Di chuyển")}
              </span>
              <span>
                <kbd className="rounded bg-white/[0.08] px-1.5 py-0.5">↵</kbd>{" "}
                {tr("desktopSearchOpen", "Mở")}
              </span>
              <span>
                <kbd className="rounded bg-white/[0.08] px-1.5 py-0.5">esc</kbd>{" "}
                {tr("desktopSearchClose", "Đóng")}
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}