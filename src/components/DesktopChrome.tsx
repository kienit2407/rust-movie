// Native desktop Top Header: Apple Liquid Glass floating bar over full-bleed
// hero banners, with taxonomy popovers, quick search, account & window controls.

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Globe,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  Search,
  Settings,
  X,
} from "lucide-react";

import { useApp } from "../context/AppContext";
import { useI18n } from "../i18n";
import {
  isTauriRuntime,
  windowClose,
  windowIsMaximized,
  windowMinimize,
  windowToggleMaximize,
} from "../services/tauriApi";

type DropdownKey = "genres" | "countries" | null;

export interface AppHeaderProps {
  scrolled: boolean;
}

export function AppHeader({ scrolled }: AppHeaderProps) {
  const {
    platform,
    genres,
    countries,
    user,
    profile,
    setAuthModalOpen,
    setCommandPaletteOpen,
  } = useApp();
  const { t } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();

  const [dropdown, setDropdown] = useState<DropdownKey>(null);
  const [maximized, setMaximized] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const isMacDesktop = isTauriRuntime() && platform.os === "macos";
  const isWindowsDesktop = isTauriRuntime() && platform.os === "windows";

  useEffect(() => {
    if (!isWindowsDesktop) return;
    let cancelled = false;
    windowIsMaximized().then((v) => {
      if (!cancelled) setMaximized(v);
    });
    return () => {
      cancelled = true;
    };
  }, [isWindowsDesktop]);

  // Outside click / Escape closes the taxonomy popovers.
  useEffect(() => {
    if (!dropdown) return;
    const onPointerDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdown(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDropdown(null);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [dropdown]);

  useEffect(() => {
    setDropdown(null);
  }, [location.pathname, location.search]);

  const navItems = [
    { to: "/", label: t("desktopNavHome") },
    { to: "/kham-pha/list/phim-le", label: t("desktopNavMovies") },
    { to: "/kham-pha/list/phim-bo", label: t("desktopNavSeries") },
    { to: "/kham-pha/list/hoat-hinh", label: t("desktopNavAnime") },
    { to: "/kham-pha/list/tv-shows", label: t("desktopNavTvShows") },
  ];

  const isNavActive = (to: string) =>
    to === "/" ? location.pathname === "/" : location.pathname.startsWith(to);

  const initials = (profile?.displayName || user?.displayName || "U")
    .charAt(0)
    .toUpperCase();

  return (
    <header
      data-tauri-drag-region
      onDoubleClick={() => {
        if (isTauriRuntime()) void windowToggleMaximize();
      }}
      className="fixed inset-x-0 top-0 z-40 h-16 select-none"
    >
      {/* Separate backdrop layer so child Liquid Glass popovers can blur page content behind the header */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-all duration-300 ${
          scrolled
            ? "border-b border-white/[0.12] bg-[#0b0c10]/68 shadow-[0_12px_36px_rgba(0,0,0,0.45)] backdrop-blur-2xl backdrop-saturate-150"
            : "bg-gradient-to-b from-[#0b0c10]/85 via-[#0b0c10]/45 to-transparent"
        }`}
      />
      <div
        className={`relative z-10 mx-auto flex h-full max-w-[1680px] items-center justify-between gap-4 px-5 lg:px-8 ${
          isMacDesktop ? "pl-[88px] lg:pl-[92px]" : ""
        }`}
      >
        {/* Left: Brand + primary navigation */}
        <div className="flex min-w-0 items-center gap-2 lg:gap-5">
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2.5 rounded-xl py-1 pr-1 transition-opacity hover:opacity-90"
            aria-label="Rust Movie"
          >
            <img
              src="/app-icon.png"
              alt=""
              aria-hidden="true"
              className="h-8 w-8 rounded-lg shadow-md"
            />
            <span className="font-display text-[15px] font-bold tracking-tight text-[var(--text-primary)]">
              Rust Movie
            </span>
          </Link>

          {/* Back / Forward navigation for desktop app mode */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label={t("desktopNavBack")}
              title={t("desktopNavBack")}
              className="flex h-8 w-8 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/[0.1] hover:text-white"
            >
              <ChevronLeft size={17} />
            </button>
            <button
              type="button"
              onClick={() => navigate(1)}
              aria-label={t("desktopNavForward")}
              title={t("desktopNavForward")}
              className="flex h-8 w-8 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/[0.1] hover:text-white"
            >
              <ChevronRight size={17} />
            </button>
          </div>

          <nav
            aria-label="Điều hướng chính"
            className="hidden items-center gap-1 md:flex"
          >
            {navItems.map((item) => {
              const active = isNavActive(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`relative rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors duration-150 ${
                    active
                      ? "text-white"
                      : "text-white/72 hover:bg-white/[0.07] hover:text-white"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="header-active-pill"
                      className="liquid-glass-pill absolute inset-0 rounded-full"
                      transition={{ type: "spring", stiffness: 460, damping: 34 }}
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </Link>
              );
            })}

            {/* Taxonomy dropdowns share one container ref so switching Genres <-> Countries works smoothly */}
            <div className="flex items-center gap-1" ref={dropdownRef}>
              {/* Genres dropdown */}
              <div className="relative">
                <button
                  type="button"
                  aria-label={t("desktopNavGenres")}
                  aria-expanded={dropdown === "genres"}
                  onClick={() =>
                    setDropdown(dropdown === "genres" ? null : "genres")
                  }
                  className={`flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors duration-150 ${
                    location.pathname.startsWith("/kham-pha/genre/") ||
                    dropdown === "genres"
                      ? "bg-white/[0.1] text-white"
                      : "text-white/72 hover:bg-white/[0.07] hover:text-white"
                  }`}
                >
                  <Layers size={14} />
                  <span>{t("desktopNavGenres")}</span>
                  <ChevronDown
                    size={13}
                    className={`transition-transform duration-200 ${
                      dropdown === "genres" ? "rotate-180" : ""
                    }`}
                  />
                </button>
                <AnimatePresence>
                  {dropdown === "genres" && (
                    <motion.div
                      initial={{ opacity: 0, y: -8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -8, scale: 0.97 }}
                      transition={{ type: "spring", stiffness: 480, damping: 34 }}
                      className="liquid-glass absolute left-0 top-[calc(100%+14px)] z-50 w-[440px] rounded-2xl p-3.5"
                    >
                      {genres.length === 0 ? (
                        <p className="px-2 py-4 text-center text-xs text-[var(--text-muted)]">
                          Đang tải danh sách thể loại…
                        </p>
                      ) : (
                        <div className="hide-scrollbar grid max-h-[320px] grid-cols-3 gap-1 overflow-y-auto">
                          {genres.map((g) => (
                            <Link
                              key={g.slug}
                              to={`/kham-pha/genre/${g.slug}`}
                              className="truncate rounded-xl px-3 py-2 text-[13px] text-[var(--text-secondary)] transition-colors duration-150 hover:bg-white/[0.09] hover:text-white"
                            >
                              {g.name}
                            </Link>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Countries dropdown */}
              <div className="relative">
                <button
                  type="button"
                  aria-label={t("desktopNavCountries")}
                  aria-expanded={dropdown === "countries"}
                  onClick={() =>
                    setDropdown(dropdown === "countries" ? null : "countries")
                  }
                  className={`flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors duration-150 ${
                    location.pathname.startsWith("/kham-pha/country/") ||
                    dropdown === "countries"
                      ? "bg-white/[0.1] text-white"
                      : "text-white/72 hover:bg-white/[0.07] hover:text-white"
                  }`}
                >
                  <Globe size={14} />
                  <span>{t("desktopNavCountries")}</span>
                  <ChevronDown
                    size={13}
                    className={`transition-transform duration-200 ${
                      dropdown === "countries" ? "rotate-180" : ""
                    }`}
                  />
                </button>
                <AnimatePresence>
                  {dropdown === "countries" && (
                    <motion.div
                      initial={{ opacity: 0, y: -8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -8, scale: 0.97 }}
                      transition={{ type: "spring", stiffness: 480, damping: 34 }}
                      className="liquid-glass absolute left-0 top-[calc(100%+14px)] z-50 w-[440px] rounded-2xl p-3.5"
                    >
                      {countries.length === 0 ? (
                        <p className="px-2 py-4 text-center text-xs text-[var(--text-muted)]">
                          Đang tải danh sách quốc gia…
                        </p>
                      ) : (
                        <div className="hide-scrollbar grid max-h-[320px] grid-cols-3 gap-1 overflow-y-auto">
                          {countries.map((c) => (
                            <Link
                              key={c.slug}
                              to={`/kham-pha/country/${c.slug}`}
                              className="truncate rounded-xl px-3 py-2 text-[13px] text-[var(--text-secondary)] transition-colors duration-150 hover:bg-white/[0.09] hover:text-white"
                            >
                              {c.name}
                            </Link>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </nav>
        </div>

        {/* Right: Search pill + utility icons + account + Windows controls */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            aria-label={t("desktopSearch")}
            className="liquid-glass-pill flex h-9 items-center gap-2 rounded-full px-3 text-[13px] text-white/75 transition-colors hover:bg-white/[0.13] hover:text-white lg:w-[210px]"
          >
            <Search size={14} className="shrink-0" />
            <span className="hidden truncate lg:inline">{t("desktopSearch")}</span>
            <kbd className="ml-auto hidden rounded border border-white/[0.12] bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-white/60 lg:inline">
              {platform.os === "macos" ? "⌘K" : "Ctrl K"}
            </kbd>
          </button>

          <Link
            to="/thu-vien"
            title={t("desktopNavLibrary")}
            aria-label={t("desktopNavLibrary")}
            className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
              location.pathname.startsWith("/thu-vien")
                ? "bg-white/[0.14] text-white"
                : "text-white/70 hover:bg-white/[0.08] hover:text-white"
            }`}
          >
            <Bookmark size={16} />
          </Link>

          <Link
            to="/thong-bao"
            title={t("desktopNotifications")}
            aria-label={t("desktopNotifications")}
            className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
              location.pathname.startsWith("/thong-bao")
                ? "bg-white/[0.14] text-white"
                : "text-white/70 hover:bg-white/[0.08] hover:text-white"
            }`}
          >
            <Bell size={16} />
          </Link>

          <Link
            to="/cai-dat"
            title={t("desktopSettings")}
            aria-label={t("desktopSettings")}
            className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
              location.pathname.startsWith("/cai-dat")
                ? "bg-white/[0.14] text-white"
                : "text-white/70 hover:bg-white/[0.08] hover:text-white"
            }`}
          >
            <Settings size={16} />
          </Link>

          {user ? (
            <Link
              to="/ho-so"
              className="liquid-glass-pill ml-1 flex h-9 items-center gap-2 rounded-full pl-1.5 pr-3 text-[13px] font-medium text-white transition hover:bg-white/[0.14]"
            >
              {(profile?.avatarUrl || user.avatarUrl) ? (
                <img
                  src={profile?.avatarUrl || user.avatarUrl || ""}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-6 w-6 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] text-[11px] font-bold text-white">
                  {initials}
                </span>
              )}
              <span className="hidden max-w-[100px] truncate sm:inline">
                {profile?.displayName || user.displayName}
              </span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="liquid-glass-pill ml-1 h-9 rounded-full px-4 text-[13px] font-medium text-white transition hover:bg-white/[0.16]"
            >
              {t("desktopSignIn")}
            </button>
          )}

          {isWindowsDesktop && (
            <div className="ml-2 flex items-center border-l border-white/10 pl-2">
              <button
                type="button"
                aria-label="Minimize"
                onClick={() => void windowMinimize()}
                className="flex h-8 w-9 items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-white/[0.08] hover:text-white"
              >
                <Minus size={15} />
              </button>
              <button
                type="button"
                aria-label={maximized ? "Restore" : "Maximize"}
                onClick={() => void windowToggleMaximize()}
                className="flex h-8 w-9 items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-white/[0.08] hover:text-white"
              >
                {maximized ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              </button>
              <button
                type="button"
                aria-label="Close"
                onClick={() => void windowClose()}
                className="flex h-8 w-9 items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-[#c42b1c] hover:text-white"
              >
                <X size={15} />
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
