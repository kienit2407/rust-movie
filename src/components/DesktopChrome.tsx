// Native desktop Top Header: Apple Liquid Glass floating bar over full-bleed
// hero banners, with taxonomy popovers, quick search, account & window controls.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useIsPresent, useReducedMotion, type HTMLMotionProps } from "motion/react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Globe,
  Home,
  Layers,
  Maximize2,
  Menu,
  Minimize2,
  Minus,
  Search,
  Settings,
  TicketIcon,
  UserRound,
  X,
} from "./Icon";

import { useApp } from "../context/AppContext";
import { useI18n } from "../i18n";
import "../styles/mobile-bottom-nav.css";
import {
  isTauriRuntime,
  windowClose,
  windowIsMaximized,
  windowMinimize,
  windowToggleMaximize,
} from "../services/tauriApi";

function HeaderPresenceLayer(props: HTMLMotionProps<"div">) {
  const present = useIsPresent();
  return <motion.div {...props} inert={!present} aria-hidden={!present || undefined} />;
}

type DropdownKey = "genres" | "countries" | null;

export interface AppHeaderProps {
  scrolled: boolean;
  desktopUpdateAction?: ReactNode;
}

export function AppHeader({ scrolled, desktopUpdateAction }: AppHeaderProps) {
  const reducedMotion = useReducedMotion();
  const menuTransition = { duration: reducedMotion ? 0 : 0.28, ease: [0.17, 0.8, 0.17, 1] as [number, number, number, number] };
  const taxonomyInitial = reducedMotion ? false : { opacity: 0, y: -17, scale: 0.965 };
  const taxonomyExit = { opacity: 0, y: reducedMotion ? 0 : -10, scale: reducedMotion ? 1 : 0.985, transition: { duration: reducedMotion ? 0 : 0.2 } };

  const {
    platform,
    genres,
    countries,
    user,
    profile,
    setAuthModalOpen,
    commandPaletteOpen,
    setCommandPaletteOpen,
  } = useApp();
  const { t } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();

  const [dropdown, setDropdown] = useState<DropdownKey>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSection, setMobileSection] = useState<DropdownKey>(null);
  const [maximized, setMaximized] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const mobileMenuButtonRef = useRef<HTMLButtonElement | null>(null);
  const genresBtnRef = useRef<HTMLButtonElement | null>(null);
  const countriesBtnRef = useRef<HTMLButtonElement | null>(null);
  const dragRegion = isTauriRuntime() ? "" : undefined;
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
      if (e.key === "Escape") {
        setDropdown(null);
        (dropdown === "genres" ? genresBtnRef : countriesBtnRef).current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [dropdown]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || commandPaletteOpen) return;
      setMobileMenuOpen(false);
      mobileMenuButtonRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileMenuOpen, commandPaletteOpen]);

  useEffect(() => {
    setDropdown(null);
    setMobileMenuOpen(false);
    setMobileSection(null);
  }, [location.pathname, location.search]);

  const navItems = [
    { to: "/", label: t("desktopNavHome") },
    { to: "/kham-pha/list/phim-le", label: t("desktopNavMovies") },
    { to: "/kham-pha/list/phim-bo", label: t("desktopNavSeries") },
    { to: "/kham-pha/list/hoat-hinh", label: t("desktopNavAnime") },
    { to: "/kham-pha/list/tv-shows", label: t("desktopNavTvShows") },
    { to: "/xem-chung", label: "Xem chung" },
  ];

  const isNavActive = (to: string) =>
    to === "/" ? location.pathname === "/" : location.pathname.startsWith(to);

  const initials = (profile?.displayName || user?.displayName || "U")
    .charAt(0)
    .toUpperCase();

  return (
    <header
      data-tauri-drag-region={dragRegion}
      className="fixed inset-x-0 top-0 z-40 h-16 select-none"
    >
      {/* Backdrop layer: transparent gradient at top of page, solid blurred
          cinema black once scrolled (300ms, opacity/backdrop only). */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-[background-color,backdrop-filter,box-shadow] duration-300 ${
          scrolled
            ? "bg-[#0a0a0c]/90 shadow-[0_10px_30px_rgba(0,0,0,0.5)] backdrop-blur-md"
            : "bg-gradient-to-b from-black/80 via-black/35 to-transparent"
        }`}
      />
      <div
        data-tauri-drag-region={dragRegion}
        className="relative z-10 mx-auto flex h-full max-w-[1680px] items-center justify-between gap-2 px-3 sm:gap-4 sm:px-5 lg:px-8"
      >
        {/* Left: Brand + primary navigation */}
        <div data-tauri-drag-region={dragRegion} className="flex min-w-0 items-center gap-2 lg:gap-4 2xl:gap-5">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2 rounded-xl py-1 pr-1 transition-opacity hover:opacity-90 sm:shrink-0 sm:gap-2.5"
            aria-label="Rust Movie"
          >
            <img
              src="/app-icon.png"
              alt=""
              aria-hidden="true"
              className="h-8 w-8 shrink-0 rounded-lg shadow-md"
            />
            <span className="truncate font-display text-[15px] font-bold tracking-tight text-[var(--text-primary)] max-[359px]:hidden">
              Rust Movie
            </span>
          </Link>

          {/* Back / Forward navigation for desktop app mode */}
          <div className="hidden items-center gap-1 2xl:flex">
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
            className="hidden items-center gap-1 xl:flex"
          >
            {navItems.map((item) => {
              const active = isNavActive(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? "page" : undefined}
                  className={`group relative whitespace-nowrap px-2.5 py-1.5 text-[13px] transition-colors duration-200 2xl:px-3 ${
                    active
                      ? "font-semibold text-white"
                      : "font-medium text-white/65 hover:text-white"
                  }`}
                >
                  {item.label}
                  {/* Thin glow underline — transform-only animation */}
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-2.5 -bottom-0.5 h-px origin-center bg-[var(--accent-hover)] shadow-[0_0_8px_rgba(242,116,82,0.9)] transition-transform duration-300 ease-[var(--ease-cinema)] 2xl:inset-x-3 ${
                      active ? "scale-x-100" : "scale-x-0 group-hover:scale-x-50"
                    }`}
                  />
                </Link>
              );
            })}

            {/* Taxonomy dropdowns share one container ref so switching Genres <-> Countries works smoothly */}
            <div className="flex items-center gap-1" ref={dropdownRef}>
              {/* Genres dropdown */}
              <div className="relative">
                <button
                  type="button"
                  ref={genresBtnRef}
                  aria-label={t("desktopNavGenres")}
                  aria-expanded={dropdown === "genres"}
                  onClick={() =>
                    setDropdown(dropdown === "genres" ? null : "genres")
                  }
                  className={`flex items-center gap-1 whitespace-nowrap px-2.5 py-1.5 text-[13px] font-medium transition-colors duration-150 2xl:px-3 ${
                    location.pathname.startsWith("/kham-pha/genre/") ||
                    dropdown === "genres"
                      ? "text-white"
                      : "text-white/65 hover:text-white"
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
                    <HeaderPresenceLayer
                      initial={taxonomyInitial}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={taxonomyExit}
                      transition={menuTransition}
                      data-overlay-motion="taxonomy"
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
                    </HeaderPresenceLayer>
                  )}
                </AnimatePresence>
              </div>

              {/* Countries dropdown */}
              <div className="relative">
                <button
                  type="button"
                  ref={countriesBtnRef}
                  aria-label={t("desktopNavCountries")}
                  aria-expanded={dropdown === "countries"}
                  onClick={() =>
                    setDropdown(dropdown === "countries" ? null : "countries")
                  }
                  className={`flex items-center gap-1 whitespace-nowrap px-2.5 py-1.5 text-[13px] font-medium transition-colors duration-150 2xl:px-3 ${
                    location.pathname.startsWith("/kham-pha/country/") ||
                    dropdown === "countries"
                      ? "text-white"
                      : "text-white/65 hover:text-white"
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
                    <HeaderPresenceLayer
                      initial={taxonomyInitial}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={taxonomyExit}
                      transition={menuTransition}
                      data-overlay-motion="taxonomy"
                      style={
                        countriesBtnRef.current
                          ? {
                              left: Math.max(
                                0,
                                Math.min(
                                  0,
                                  window.innerWidth -
                                    16 -
                                    (countriesBtnRef.current.getBoundingClientRect().left + 440),
                                ),
                              ),
                            }
                          : undefined
                      }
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
                    </HeaderPresenceLayer>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </nav>
        </div>

        {/* Search uses the original shared popup; it never widens the header. */}
        <div data-tauri-drag-region={dragRegion} className="flex min-w-0 shrink-0 items-center gap-0.5 sm:gap-1">
          {desktopUpdateAction}
          <button
            type="button"
            onClick={() => {
              setDropdown(null);
              setMobileMenuOpen(false);
              setCommandPaletteOpen(true);
            }}
            title={t("desktopSearch")}
            aria-label={t("desktopSearch")}
            aria-haspopup="dialog"
            aria-expanded={commandPaletteOpen}
            className="flex size-11 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/[0.08] hover:text-white"
          >
            <Search size={18} aria-hidden />
          </button>

          <Link
            to="/xem-chung"
            data-compact-party
            title="Xem chung"
            aria-label="Xem chung"
            aria-current={isNavActive("/xem-chung") ? "page" : undefined}
            className="grid size-11 shrink-0 place-items-center rounded-full text-[#ffca88] outline-offset-[-4px] motion-safe:transition-colors hover:bg-[#ffb774]/15 focus-visible:outline-2 focus-visible:outline-[#ffca88] aria-[current=page]:bg-[#ffb774]/15 xl:hidden"
          >
            <TicketIcon size={22} weight="duotone" aria-hidden />
          </Link>

          <Link
            to="/thu-vien"
            title={t("desktopNavLibrary")}
            aria-label={t("desktopNavLibrary")}
            className={`hidden h-9 w-9 items-center justify-center rounded-full transition-colors md:flex ${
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
            className={`hidden h-9 w-9 items-center justify-center rounded-full transition-colors md:flex ${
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
            className={`hidden h-9 w-9 items-center justify-center rounded-full transition-colors md:flex ${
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
              className="ml-1 flex h-9 items-center gap-2 rounded-full bg-white/[0.08] p-1.5 text-[13px] font-medium text-white transition hover:bg-white/[0.14] sm:pr-3"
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
              className="ml-1 h-9 rounded-full bg-white/[0.1] px-3.5 text-[12px] font-medium text-white transition hover:bg-white/[0.18] sm:px-4 sm:text-[13px]"
            >
              {t("desktopSignIn")}
            </button>
          )}

          {/* Compact / Mobile menu toggle */}
          <button
            type="button"
            ref={mobileMenuButtonRef}
            aria-controls="app-mobile-menu"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? "Đóng menu" : "Mở menu"}
            aria-expanded={mobileMenuOpen}
            className="ml-1 flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.08] text-white xl:hidden"
          >
            {mobileMenuOpen ? <X size={17} /> : <Menu size={17} />}
          </button>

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

      {/* Mobile Liquid Glass Navigation Sheet */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <HeaderPresenceLayer
            initial={reducedMotion ? false : { opacity: 0, x: 24, y: -16, scale: 0.98 }}
            animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: reducedMotion ? 0 : 16, y: reducedMotion ? 0 : -10, transition: { duration: reducedMotion ? 0 : 0.2 } }}
            transition={menuTransition}
            data-overlay-motion="navigation"
            id="app-mobile-menu"
            className="liquid-glass mx-3 mt-2 max-h-[calc(100vh-84px)] overflow-y-auto rounded-3xl p-4 xl:hidden"
          >
            <nav className="space-y-1">
              {navItems.filter((item) => item.to !== "/xem-chung").map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`block rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    isNavActive(item.to)
                      ? "bg-white/[0.14] text-white"
                      : "text-white/75 hover:bg-white/[0.08] hover:text-white"
                  }`}
                >
                  {item.label}
                </Link>
              ))}

              {/* Mobile Genres accordion */}
              <div>
                <button
                  type="button"
                  aria-expanded={mobileSection === "genres"}
                  onClick={() =>
                    setMobileSection(mobileSection === "genres" ? null : "genres")
                  }
                  className="flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium text-white/80 hover:bg-white/[0.08]"
                >
                  <span className="flex items-center gap-2">
                    <Layers size={15} /> {t("desktopNavGenres")}
                  </span>
                  <ChevronDown
                    size={15}
                    className={`transition-transform ${mobileSection === "genres" ? "rotate-180" : ""}`}
                  />
                </button>
                <AnimatePresence initial={false}>
                {mobileSection === "genres" && (
                  <HeaderPresenceLayer
                    initial={reducedMotion ? false : { opacity: 0, height: 0, y: -6 }}
                    animate={{ opacity: 1, height: "auto", y: 0 }}
                    exit={{ opacity: 0, height: 0, y: reducedMotion ? 0 : -6 }}
                    transition={menuTransition}
                    data-overlay-motion="accordion"
                    className="overflow-hidden"
                  >
                  <div className="mt-1 grid grid-cols-2 gap-1 px-2 pb-2">
                    {genres.map((g) => (
                      <Link
                        key={g.slug}
                        to={`/kham-pha/genre/${g.slug}`}
                        className="truncate rounded-lg px-2.5 py-1.5 text-xs text-white/75 hover:bg-white/[0.08] hover:text-white"
                      >
                        {g.name}
                      </Link>
                    ))}
                  </div>
                  </HeaderPresenceLayer>
                )}
                </AnimatePresence>
              </div>

              {/* Mobile Countries accordion */}
              <div>
                <button
                  type="button"
                  aria-expanded={mobileSection === "countries"}
                  onClick={() =>
                    setMobileSection(mobileSection === "countries" ? null : "countries")
                  }
                  className="flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium text-white/80 hover:bg-white/[0.08]"
                >
                  <span className="flex items-center gap-2">
                    <Globe size={15} /> {t("desktopNavCountries")}
                  </span>
                  <ChevronDown
                    size={15}
                    className={`transition-transform ${mobileSection === "countries" ? "rotate-180" : ""}`}
                  />
                </button>
                <AnimatePresence initial={false}>
                {mobileSection === "countries" && (
                  <HeaderPresenceLayer
                    initial={reducedMotion ? false : { opacity: 0, height: 0, y: -6 }}
                    animate={{ opacity: 1, height: "auto", y: 0 }}
                    exit={{ opacity: 0, height: 0, y: reducedMotion ? 0 : -6 }}
                    transition={menuTransition}
                    data-overlay-motion="accordion"
                    className="overflow-hidden"
                  >
                  <div className="mt-1 grid grid-cols-2 gap-1 px-2 pb-2">
                    {countries.map((c) => (
                      <Link
                        key={c.slug}
                        to={`/kham-pha/country/${c.slug}`}
                        className="truncate rounded-lg px-2.5 py-1.5 text-xs text-white/75 hover:bg-white/[0.08] hover:text-white"
                      >
                        {c.name}
                      </Link>
                    ))}
                  </div>
                  </HeaderPresenceLayer>
                )}
                </AnimatePresence>
              </div>
            </nav>

            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/10 pt-3">
              <Link
                to="/thu-vien"
                className="flex flex-col items-center gap-1 rounded-xl bg-white/[0.05] py-2.5 text-xs text-white/80 hover:bg-white/[0.1]"
              >
                <Bookmark size={16} />
                <span>{t("desktopNavLibrary")}</span>
              </Link>
              <Link
                to="/thong-bao"
                className="flex flex-col items-center gap-1 rounded-xl bg-white/[0.05] py-2.5 text-xs text-white/80 hover:bg-white/[0.1]"
              >
                <Bell size={16} />
                <span>{t("desktopNotifications")}</span>
              </Link>
              <Link
                to="/cai-dat"
                className="flex flex-col items-center gap-1 rounded-xl bg-white/[0.05] py-2.5 text-xs text-white/80 hover:bg-white/[0.1]"
              >
                <Settings size={16} />
                <span>{t("desktopSettings")}</span>
              </Link>
            </div>
          </HeaderPresenceLayer>
        )}
      </AnimatePresence>
    </header>
  );
}

// ---------------------------------------------------------------------------
// MobileBottomNav — floating Apple Liquid Glass bottom tab bar (< md only)
// ---------------------------------------------------------------------------

export function MobileBottomNav() {
  const { commandPaletteOpen, setCommandPaletteOpen } = useApp();
  const location = useLocation();
  const { t } = useI18n();

  const tabs = [
    { to: "/", label: t("desktopNavHome"), icon: Home, match: (p: string) => p === "/" },
    {
      to: "/kham-pha/list/phim-le",
      label: "Khám phá",
      icon: Compass,
      match: (p: string) => p.startsWith("/kham-pha/"),
    },
    {
      to: "/tim-kiem",
      label: "Tìm kiếm",
      icon: Search,
      match: (p: string) => p.startsWith("/tim-kiem"),
    },
    {
      to: "/thu-vien",
      label: t("desktopNavLibrary"),
      icon: Bookmark,
      match: (p: string) => p.startsWith("/thu-vien"),
    },
    {
      to: "/ho-so",
      label: "Hồ sơ",
      icon: UserRound,
      match: (p: string) => p.startsWith("/ho-so") || p.startsWith("/cai-dat") || p.startsWith("/thong-bao"),
    },
  ];

  return (
    <nav
      aria-label="Điều hướng di động"
      className="mobile-bottom-nav fixed z-40 flex items-center justify-around rounded-full p-1.5 md:hidden"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = tab.match(location.pathname);
        const itemClass = "mobile-bottom-nav__tab relative flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-[10px]";
        const content = (
          <>
            {active && (
              <motion.span
                layoutId="mobile-bottom-nav-pill"
                className="mobile-bottom-nav__pill absolute inset-0 rounded-full"
                transition={{ type: "spring", stiffness: 460, damping: 34 }}
              />
            )}
            <Icon size={18} aria-hidden className="relative z-10" />
            <span className="relative z-10 max-w-full truncate">{tab.label}</span>
          </>
        );
        return tab.to === "/tim-kiem" ? (
          <button key={tab.to} type="button" aria-haspopup="dialog" aria-expanded={commandPaletteOpen}
            data-active={active || commandPaletteOpen ? "" : undefined} className={itemClass} onClick={() => setCommandPaletteOpen(true)}>
            {content}
          </button>
        ) : (
          <Link key={tab.to} to={tab.to} aria-current={active ? "page" : undefined} data-active={active ? "" : undefined} className={itemClass}>
            {content}
          </Link>
        );
      })}
    </nav>
  );
}
