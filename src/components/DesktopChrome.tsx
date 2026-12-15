// Native desktop chrome: a Liquid Glass sidebar rail (Apple TV / Infuse style)
// plus a slim frameless-window top drag bar. No website navbar, no AI-slop
// eyebrows — sentence-case section labels, monochrome brand, quiet controls.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Film,
  Globe,
  Home,
  Layers,
  Mail,
  Maximize2,
  Minimize2,
  Minus,
  PanelLeft,
  Search,
  Settings,
  Sparkles,
  Tv,
  X,
} from "lucide-react";

import { useApp } from "../context/AppContext";
import { useI18n } from "../i18n";
import {
  FEEDBACK_MAILTO,
  openExternalUrl,
  windowClose,
  windowIsMaximized,
  windowMinimize,
  windowToggleMaximize,
} from "../services/tauriApi";

// ---------------------------------------------------------------------------
// Shared bits
// ---------------------------------------------------------------------------

const RAIL_EXPANDED = "w-[228px]";
const RAIL_COLLAPSED = "w-[70px]";

function NavItem({
  to,
  icon,
  label,
  collapsed,
}: {
  to: string;
  icon: ReactNode;
  label: string;
  collapsed: boolean;
}) {
  const location = useLocation();
  const active =
    to === "/" ? location.pathname === "/" : location.pathname.startsWith(to);

  return (
    <Link
      to={to}
      title={collapsed ? label : undefined}
      className={`relative flex items-center rounded-xl transition-colors duration-150 ${
        collapsed ? "justify-center px-0 py-2" : "gap-3 px-3 py-2"
      } ${
        active
          ? "text-[var(--text-primary)]"
          : "text-[var(--text-secondary)] hover:bg-white/[0.04] hover:text-[var(--text-primary)]"
      }`}
    >
      {active && (
        <motion.span
          layoutId="sidebar-active-pill"
          className="absolute inset-0 rounded-xl bg-white/[0.08] border border-white/[0.09]"
          transition={{ type: "spring", stiffness: 480, damping: 36 }}
        />
      )}
      <span
        className={`relative z-10 flex shrink-0 ${
          active ? "text-[var(--accent-hover)]" : ""
        }`}
      >
        {icon}
      </span>
      {!collapsed && (
        <span className="relative z-10 truncate text-[13px] font-medium">
          {label}
        </span>
      )}
    </Link>
  );
}

function SectionLabel({ children, collapsed }: { children: string; collapsed: boolean }) {
  if (collapsed) {
    return <div className="mx-auto my-1.5 h-px w-6 bg-white/[0.08]" aria-hidden="true" />;
  }
  return (
    <p className="px-3 pb-1 pt-3 text-xs font-medium text-[var(--text-muted)]">
      {children}
    </p>
  );
}

// ---------------------------------------------------------------------------
// AppSidebar — the left Liquid Glass rail
// ---------------------------------------------------------------------------

export interface AppSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export function AppSidebar({ collapsed }: AppSidebarProps) {
  const {
    platform,
    user,
    profile,
    setAuthModalOpen,
    setCommandPaletteOpen,
  } = useApp();
  const { t } = useI18n();

  const isMac = platform.os === "macos";

  const discoverItems = [
    { to: "/", icon: <Home size={17} />, label: t("desktopNavHome") },
    { to: "/kham-pha/list/phim-le", icon: <Film size={17} />, label: t("desktopNavMovies") },
    { to: "/kham-pha/list/phim-bo", icon: <Tv size={17} />, label: t("desktopNavSeries") },
    { to: "/kham-pha/list/hoat-hinh", icon: <Sparkles size={17} />, label: t("desktopNavAnime") },
    { to: "/kham-pha/list/tv-shows", icon: <Clapperboard size={17} />, label: t("desktopNavTvShows") },
  ];

  const mineItems = [
    { to: "/thu-vien", icon: <Bookmark size={17} />, label: t("desktopNavLibrary") },
    { to: "/thong-bao", icon: <Bell size={17} />, label: t("desktopNotifications") },
  ];

  const initials = (profile?.displayName || user?.displayName || "U")
    .charAt(0)
    .toUpperCase();

  return (
    <aside
      className={`flex h-full shrink-0 select-none flex-col bg-[#101219] border-r border-white/[0.07] transition-[width] duration-200 ${
        collapsed ? RAIL_COLLAPSED : RAIL_EXPANDED
      }`}
    >
      {/* Top drag strip — macOS Traffic Lights live in this 46px clearance. */}
      <div
        data-tauri-drag-region
        className={`shrink-0 ${isMac ? "pt-[46px]" : "pt-4"}`}
      >
        <div className={`flex items-center ${collapsed ? "justify-center px-0" : "gap-2.5 px-4"}`}>
          <Link to="/" className="flex shrink-0 items-center" aria-label="Rust Movie">
            <img
              src="/app-icon.png"
              alt=""
              aria-hidden="true"
              className="h-8 w-8 rounded-lg shrink-0"
            />
          </Link>
          {!collapsed && (
            <Link
              to="/"
              className="font-display text-[15px] font-bold tracking-tight text-[var(--text-primary)]"
            >
              Rust Movie
            </Link>
          )}
        </div>
      </div>

      {/* Search trigger — quiet elevated pill. */}
      <div className={`shrink-0 ${collapsed ? "px-0 flex justify-center" : "px-3"} pt-3`}>
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className={`flex items-center rounded-lg bg-white/[0.05] border border-white/[0.07] text-[13px] text-[var(--text-muted)] transition-colors duration-150 hover:bg-white/[0.08] hover:text-[var(--text-secondary)] ${
            collapsed ? "h-9 w-9 justify-center" : "h-9 w-full gap-2 px-2.5"
          }`}
        >
          <Search size={14} className="shrink-0" />
          {!collapsed && (
            <>
              <span className="truncate">{t("desktopSearch")}</span>
              <kbd className="ml-auto rounded border border-white/[0.09] bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                {platform.os === "macos" ? "⌘K" : "Ctrl K"}
              </kbd>
            </>
          )}
        </button>
      </div>

      {/* Nav */}
      <nav className="hide-scrollbar mt-2 min-h-0 flex-1 overflow-y-auto px-3">
        <SectionLabel collapsed={collapsed}>{t("desktopSectionDiscover")}</SectionLabel>
        {discoverItems.map((item) => (
          <NavItem key={item.to} {...item} collapsed={collapsed} />
        ))}

        <SectionLabel collapsed={collapsed}>{t("desktopSectionMine")}</SectionLabel>
        {mineItems.map((item) => (
          <NavItem key={item.to} {...item} collapsed={collapsed} />
        ))}
      </nav>

      {/* Bottom pinned dock */}
      <div className="mt-auto shrink-0 border-t border-white/[0.06] p-3 space-y-1">
        {user ? (
          <Link
            to="/ho-so"
            title={collapsed ? profile?.displayName || user.displayName : undefined}
            className={`flex items-center rounded-xl transition-colors duration-150 hover:bg-white/[0.05] ${
              collapsed ? "justify-center px-0 py-2" : "gap-2.5 px-2 py-1.5"
            }`}
          >
            {profile?.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt=""
                className="h-[26px] w-[26px] shrink-0 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[11px] font-bold text-white">
                {initials}
              </span>
            )}
            {!collapsed && (
              <span className="max-w-[130px] truncate text-[13px] font-medium text-[var(--text-primary)]">
                {profile?.displayName || user.displayName}
              </span>
            )}
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            title={collapsed ? t("desktopSignIn") : undefined}
            aria-label={t("desktopSignIn")}
            className={`flex items-center rounded-xl border border-white/[0.1] bg-white/[0.06] text-[13px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-white/20 hover:bg-white/[0.12] ${
              collapsed
                ? "mx-auto h-9 w-9 justify-center"
                : "w-full justify-center gap-2 px-3 py-2"
            }`}
          >
            {collapsed ? (
              <span aria-hidden="true" className="text-[12px] font-semibold">
                {initials}
              </span>
            ) : (
              t("desktopSignIn")
            )}
          </button>
        )}

        <Link
          to="/cai-dat"
          title={collapsed ? t("desktopSettings") : undefined}
          className={`flex items-center rounded-xl text-[13px] font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:bg-white/[0.05] hover:text-[var(--text-primary)] ${
            collapsed ? "justify-center px-0 py-2" : "gap-3 px-3 py-2"
          }`}
        >
          <Settings size={16} className="shrink-0" />
          {!collapsed && <span>{t("desktopSettings")}</span>}
        </Link>

        <button
          type="button"
          onClick={() => void openExternalUrl(FEEDBACK_MAILTO)}
          title="trungkien24072005@gmail.com"
          className={`flex w-full items-center rounded-xl text-[13px] font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:bg-white/[0.05] hover:text-[var(--text-primary)] ${
            collapsed ? "justify-center px-0 py-2" : "gap-3 px-3 py-2"
          }`}
        >
          <Mail size={16} className="shrink-0" />
          {!collapsed && <span>{t("desktopFeedbackButton")}</span>}
        </button>
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------------------
// WindowDragBar — slim native top chrome
// ---------------------------------------------------------------------------

export interface WindowDragBarProps {
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
}

type DropdownKey = "genres" | "countries" | null;

function screenTitle(pathname: string, t: (key: string) => string): string {
  if (pathname === "/") return t("desktopNavHome");
  if (pathname.startsWith("/kham-pha/genre/")) return t("desktopNavGenres");
  if (pathname.startsWith("/kham-pha/country/")) return t("desktopNavCountries");
  if (pathname.startsWith("/kham-pha/")) {
    const slug = pathname.split("/").pop() ?? "";
    if (slug === "phim-le") return t("desktopNavMovies");
    if (slug === "phim-bo") return t("desktopNavSeries");
    if (slug === "hoat-hinh") return t("desktopNavAnime");
    if (slug === "tv-shows") return t("desktopNavTvShows");
    return t("desktopNavMovies");
  }
  if (pathname.startsWith("/tim-kiem")) return t("desktopSearch");
  if (pathname.startsWith("/phim/")) return t("desktopDetailTitle");
  if (pathname.startsWith("/xem-phim/")) return t("desktopWatchTitle");
  if (pathname.startsWith("/thu-vien")) return t("desktopNavLibrary");
  if (pathname.startsWith("/ho-so")) return t("desktopAccount");
  if (pathname.startsWith("/thong-bao")) return t("desktopNotifications");
  if (pathname.startsWith("/cai-dat")) return t("desktopSettings");
  return t("desktopNavHome");
}

export function WindowDragBar({ sidebarCollapsed, onToggleSidebar }: WindowDragBarProps) {
  const { platform, genres, countries } = useApp();
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();

  const [dropdown, setDropdown] = useState<DropdownKey>(null);
  const [maximized, setMaximized] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const isWindows = platform.os === "windows";

  useEffect(() => {
    if (!isWindows) return;
    let cancelled = false;
    const sync = () => {
      windowIsMaximized().then((v) => {
        if (!cancelled) setMaximized(v);
      });
    };
    sync();
    return () => {
      cancelled = true;
    };
  }, [isWindows]);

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

  // Any navigation closes the popovers.
  useEffect(() => {
    setDropdown(null);
  }, [location.pathname]);

  const iconBtn =
    "flex h-[30px] w-[30px] items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors duration-150 hover:bg-white/[0.07] hover:text-[var(--text-primary)]";

  const dropdownBtn =
    "flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:bg-white/[0.07] hover:text-[var(--text-primary)]";

  return (
    <header
      data-tauri-drag-region
      onDoubleClick={() => windowToggleMaximize()}
      className="z-30 flex h-12 shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#0b0c10]/90 px-4 backdrop-blur-xl"
    >
      {/* Left: sidebar toggle, history, screen title */}
      <div className="flex min-w-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label={sidebarCollapsed ? t("desktopExpandSidebar") : t("desktopCollapseSidebar")}
          title={sidebarCollapsed ? t("desktopExpandSidebar") : t("desktopCollapseSidebar")}
          className={iconBtn}
        >
          <PanelLeft size={16} />
        </button>
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label={t("desktopNavBack")}
          title={t("desktopNavBack")}
          className={iconBtn}
        >
          <ChevronLeft size={17} />
        </button>
        <button
          type="button"
          onClick={() => navigate(1)}
          aria-label={t("desktopNavForward")}
          title={t("desktopNavForward")}
          className={iconBtn}
        >
          <ChevronRight size={17} />
        </button>
        <span className="ml-2 min-w-0 truncate text-[13px] font-medium text-[var(--text-secondary)]">
          {screenTitle(location.pathname, t)}
        </span>
      </div>

      {/* Right: taxonomy popovers + frameless window controls */}
      <div className="flex items-center gap-1.5">
        <div
          className="relative"
          ref={dropdown === "genres" ? dropdownRef : undefined}
        >
          <button
            type="button"
            aria-label={t("desktopNavGenres")}
            aria-expanded={dropdown === "genres"}
            onClick={() => setDropdown(dropdown === "genres" ? null : "genres")}
            className={dropdownBtn}
          >
            <Layers size={14} />
            <span className="hidden sm:inline">{t("desktopNavGenres")}</span>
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
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.97 }}
                transition={{ type: "spring", stiffness: 480, damping: 34 }}
                className="liquid-glass absolute right-0 top-[calc(100%+8px)] z-40 w-[420px] rounded-xl p-3"
              >
                <div className="hide-scrollbar grid max-h-[300px] grid-cols-3 gap-1 overflow-y-auto">
                  {genres.map((g) => (
                    <Link
                      key={g.slug}
                      to={`/kham-pha/genre/${g.slug}`}
                      className="truncate rounded-lg px-2.5 py-1.5 text-[13px] text-[var(--text-secondary)] transition-colors duration-150 hover:bg-white/[0.07] hover:text-[var(--text-primary)]"
                    >
                      {g.name}
                    </Link>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div
          className="relative"
          ref={dropdown === "countries" ? dropdownRef : undefined}
        >
          <button
            type="button"
            aria-label={t("desktopNavCountries")}
            aria-expanded={dropdown === "countries"}
            onClick={() =>
              setDropdown(dropdown === "countries" ? null : "countries")
            }
            className={dropdownBtn}
          >
            <Globe size={14} />
            <span className="hidden sm:inline">{t("desktopNavCountries")}</span>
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
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.97 }}
                transition={{ type: "spring", stiffness: 480, damping: 34 }}
                className="liquid-glass absolute right-0 top-[calc(100%+8px)] z-40 w-[420px] rounded-xl p-3"
              >
                <div className="hide-scrollbar grid max-h-[300px] grid-cols-3 gap-1 overflow-y-auto">
                  {countries.map((c) => (
                    <Link
                      key={c.slug}
                      to={`/kham-pha/country/${c.slug}`}
                      className="truncate rounded-lg px-2.5 py-1.5 text-[13px] text-[var(--text-secondary)] transition-colors duration-150 hover:bg-white/[0.07] hover:text-[var(--text-primary)]"
                    >
                      {c.name}
                    </Link>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {isWindows && (
          <div className="ml-1 flex items-center">
            <button
              type="button"
              aria-label="Minimize"
              onClick={() => void windowMinimize()}
              className="flex h-[30px] w-[40px] items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors duration-150 hover:bg-white/[0.07] hover:text-[var(--text-primary)]"
            >
              <Minus size={15} />
            </button>
            <button
              type="button"
              aria-label={maximized ? "Restore" : "Maximize"}
              onClick={() => void windowToggleMaximize()}
              className="flex h-[30px] w-[40px] items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors duration-150 hover:bg-white/[0.07] hover:text-[var(--text-primary)]"
            >
              {maximized ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
            <button
              type="button"
              aria-label="Close"
              onClick={() => void windowClose()}
              className="flex h-[30px] w-[40px] items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[#c42b1c] hover:text-white"
            >
              <X size={15} />
            </button>
          </div>
        )}
      </div>
    </header>
  );
}