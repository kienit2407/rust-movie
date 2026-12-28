// App shell: providers, hash-based routing and a full-bleed desktop layout
// with a floating Apple Liquid Glass top header above the scrolling canvas.

import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  HashRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useMatch,
  useNavigate,
  type Location,
} from "react-router-dom";
import CrabLoading from "./components/CrabLoading";
import { PageMotion } from "./components/PageMotion";
import "./styles/page-mesh.css";
import { WatchLayerCovered } from "./context/WatchLayerContext";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Analytics } from "@vercel/analytics/react";

import { I18nProvider } from "./i18n";
import { AppProvider, useApp } from "./context/AppContext";
import { isTauriRuntime } from "./services/tauriApi";
import { createHistoryGesture, ownsWheel } from "./utils/historyGesture";
import { getBrowseScroller } from "./utils/browseScroll";

import { AppHeader, MobileBottomNav } from "./components/DesktopChrome";
import AppFooter from "./components/AppFooter";
import WindowsTitleBar from "./components/WindowsTitleBar";
import { OverlayScrollbar } from "./components/OverlayScrollbar";
import CommandPalette from "./components/CommandPalette";
import AuthModal from "./components/AuthModal";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { ToastContainer } from "./components/StateViews";
import { BuildVersionNotice } from "./components/BuildVersionNotice";
import { ChristmasAtmosphere, ChristmasLights } from "./components/ChristmasAtmosphere";
import { useFestivalTheme } from "./hooks/useFestivalTheme";
import { FestivalAtmosphere, FestivalGarland } from "./components/FestivalAtmosphere";
import { useWebAutoUpdate } from "./hooks/useWebAutoUpdate";
import { useDesktopUpdate } from "./hooks/useDesktopUpdate";
import { DesktopUpdateHeaderAction, DesktopUpdateNotice } from "./components/DesktopUpdateNotice";

import HomePage from "./pages/HomePage";
import { isPartyCode } from "./services/watchParty";

const MOBILE_WATCH = "(pointer: coarse)";
const ROOT_LOCATION: Location = { pathname: "/", search: "", hash: "", state: null, key: "watch-underlay" };

const loadExplorePage = () => import("./pages/ExplorePage");
const ExplorePage = lazy(loadExplorePage);
const loadSearchPage = () => import("./pages/SearchPage");
const SearchPage = lazy(loadSearchPage);
const loadMovieDetailPage = () => import("./pages/MovieDetailPage");
const MovieDetailPage = lazy(loadMovieDetailPage);
const loadWatchPage = () => import("./pages/WatchPage");
const WatchPage = lazy(loadWatchPage);
const loadLibraryPage = () => import("./pages/LibraryPage");
const LibraryPage = lazy(loadLibraryPage);
const loadProfilePage = () => import("./pages/ProfilePage");
const ProfilePage = lazy(loadProfilePage);
const loadNotificationsPage = () => import("./pages/NotificationsPage");
const NotificationsPage = lazy(loadNotificationsPage);
const loadSettingsPage = () => import("./pages/SettingsPage");
const SettingsPage = lazy(loadSettingsPage);
const loadWatchPartyPage = () => import("./pages/WatchPartyPage");
const WatchPartyPage = lazy(loadWatchPartyPage);
const routeLoaders: Record<string, () => Promise<unknown>> = {
  "kham-pha": loadExplorePage,
  "tim-kiem": loadSearchPage,
  phim: loadMovieDetailPage,
  "xem-phim": loadWatchPage,
  "thu-vien": loadLibraryPage,
  "ho-so": loadProfilePage,
  "thong-bao": loadNotificationsPage,
  "cai-dat": loadSettingsPage,
  "xem-chung": loadWatchPartyPage,
};

function preloadRoute(target: EventTarget | null) {
  if (!(target instanceof Element)) return;
  const source = target.closest<HTMLElement>("[data-route-preload], a[href^='#/']");
  const route = source?.dataset.routePreload ?? source?.getAttribute("href")?.slice(2).split(/[/?]/)[0];
  if (route && Object.hasOwn(routeLoaders, route)) void routeLoaders[route]().catch(() => undefined);
}

const routeFallback = <div className="grid min-h-[75dvh] place-items-center"><CrabLoading compact label="Đang tải…" /></div>;

function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const { platform, authLoading, authModalOpen, commandPaletteOpen, user, libraryEpoch } = useApp();
  const windowsDesktop = isTauriRuntime() && (platform.os === "windows" ||
    (platform.os === "unknown" && /^Win/i.test(navigator.platform)));
  const isMacWebView = isTauriRuntime() && (platform.os === "macos" ||
    (platform.os === "unknown" && /^Mac/i.test(navigator.platform)));
  const scrollRef = useRef<HTMLElement | null>(null);
  const watchScrollRef = useRef<HTMLElement | null>(null);
  const pendingWatchMorph = useRef<{ direction: "shrink" | "grow"; bounds: DOMRect; opacity: number } | null>(null);
  const activeWatchMorph = useRef<{ stop: () => void } | null>(null);
  const historyGestureRef = useRef<ReturnType<typeof createHistoryGesture> | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const festival = useFestivalTheme();
  const christmas = festival === "christmas";
  const desktopUpdate = useDesktopUpdate();
  useEffect(() => {
    const page = document.documentElement;
    page.toggleAttribute("data-christmas-theme", christmas);
    if (festival !== "none") page.dataset.festivalTheme = festival;
    else page.removeAttribute("data-festival-theme");
    return () => { page.removeAttribute("data-christmas-theme"); page.removeAttribute("data-festival-theme"); };
  }, [christmas, festival]);
  // Immersive theater mode: the main navbar steps aside on the watch page.
  const isWatchPage = location.pathname.startsWith("/xem-phim");
  const watchSlug = useMatch("/xem-phim/:slug")?.params.slug;
  const [mobile, setMobile] = useState(() => matchMedia(MOBILE_WATCH).matches);
  const [miniLocation, setMiniLocation] = useState<Location | null>(null);
  const lastBackground = useRef<{ location: Location; index: number } | null>(null);
  useEffect(() => {
    const query = matchMedia(MOBILE_WATCH);
    const sync = () => setMobile(query.matches);
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  useLayoutEffect(() => {
    if (!isWatchPage) lastBackground.current = { location, index: window.history.state?.idx ?? -1 };
  }, [isWatchPage, location]);
  useEffect(() => {
    if (isWatchPage) setMiniLocation(null);
  }, [isWatchPage, location.key]);
  const layeredWatch = isWatchPage && !isTauriRuntime();
  const background = layeredWatch ? lastBackground.current?.location ?? ROOT_LOCATION : location;
  const watchLocation = layeredWatch ? location : isWatchPage ? null : miniLocation;
  const mini = Boolean(watchLocation && !layeredWatch);
  // Capture the live player before navigation; animate the same mounted video
  // from that rectangle to its new dock or inline position after the commit.
  const prepareWatchMorph = (direction: "shrink" | "grow") => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.fullscreenElement) return;
    const layer = watchScrollRef.current;
    if (direction === "shrink" && layer?.querySelector("[data-watch-settling]")) return;
    const player = layer?.querySelector<HTMLElement>("[data-layer-player]");
    const body = layer?.querySelector<HTMLElement>("[data-watch-scroll-body]");
    if (!player || !body || typeof player.animate !== "function") return;
    const bounds = player.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    pendingWatchMorph.current = { direction, bounds,
      opacity: activeWatchMorph.current || layer?.querySelector("[data-watch-dragging]") ? Number(getComputedStyle(body).opacity) : direction === "shrink" ? 1 : 0 };
  };
  useLayoutEffect(() => {
    const pending = pendingWatchMorph.current;
    if (!pending || (pending.direction === "shrink") !== mini) return;
    pendingWatchMorph.current = null;
    activeWatchMorph.current?.stop();
    const layer = watchScrollRef.current;
    const player = layer?.querySelector<HTMLElement>("[data-layer-player]");
    const body = layer?.querySelector<HTMLElement>("[data-watch-scroll-body]");
    layer?.querySelector("[data-watch-dragging]")?.removeAttribute("data-watch-dragging");
    if (!layer || !player || !body) return;
    const { bounds, direction, opacity } = pending;
    layer.dataset.watchMorph = direction;
    const next = player.getBoundingClientRect();
    if (!next.width || !next.height) { layer.removeAttribute("data-watch-morph"); return; }
    const options = { duration: 380, easing: "cubic-bezier(.2,.75,.25,1)", fill: "both" } as const;
    const scale = Math.min(bounds.width / next.width, bounds.height / next.height);
    const videoMotion = player.animate([
      { transformOrigin: "top left", transform: `translate(${bounds.x + (bounds.width - next.width * scale) / 2 - next.x}px, ${bounds.y + (bounds.height - next.height * scale) / 2 - next.y}px) scale(${scale})` },
      { transformOrigin: "top left", transform: "none" },
    ], options);
    const content = mobile ? [body] : [...Array.from(body.children), ...layer.querySelectorAll("[data-watch-header]")];
    const contentMotion = content.map(element => element.animate([{ opacity }, { opacity: mini ? 0 : 1 }], options));
    const stop = () => {
      videoMotion.onfinish = null;
      layer.removeAttribute("data-watch-morph");
      videoMotion.cancel();
      contentMotion.forEach(animation => animation.cancel());
      if (activeWatchMorph.current?.stop === stop) activeWatchMorph.current = null;
    };
    activeWatchMorph.current = { stop };
    videoMotion.onfinish = stop;
    return stop;
  }, [mini, mobile, watchLocation?.pathname]);
  const partyLobby = /^\/xem-chung\/?$/.test(background.pathname);
  const partyRoute = /^\/xem-chung(?:\/|$)/.test(background.pathname);
  const theater = (isWatchPage && !layeredWatch) || (partyRoute && !partyLobby);

  // Watch keeps separate native chrome even when its player owns the body.
  const watchChromeOverlay = isWatchPage && !layeredWatch && (isMacWebView || windowsDesktop);
  const desktopChromeOverlay = !theater && !layeredWatch && (isMacWebView || windowsDesktop);

  const updateMiniSearch = useCallback((search: string) => {
    setMiniLocation((current) => current ? { ...current, search } : current);
  }, []);
  const minimizeWatch = () => {
    prepareWatchMorph("shrink");
    setMiniLocation(location);
    const prior = lastBackground.current;
    const index = window.history.state?.idx;
    if (prior && prior.index >= 0 && prior.index === index - 1) navigate(-1);
    else navigate(background, { replace: true, state: background.state });
  };

  // OAuth currently returns to the origin. Keep a room invitation in this tab.
  useEffect(() => {
    if (!user) return;
    try {
      const key = "rustmovie:watch-party-return";
      const raw = sessionStorage.getItem(key);
      if (!raw) return;
      sessionStorage.removeItem(key);
      const { path, time } = JSON.parse(raw) as { path: string; time: number };
      if (typeof path !== "string" || !Number.isFinite(time) || Date.now() - time > 15 * 60_000 || location.pathname !== "/") return;
      const code = path.startsWith("/xem-chung/") ? path.slice("/xem-chung/".length) : undefined;
      if (path === "/xem-chung" || path.startsWith("/xem-chung?") || isPartyCode(code)) navigate(path, { replace: true });
    } catch { /* Session storage can be blocked by the browser. */ }
  }, [user, location.pathname, navigate]);

  useWebAutoUpdate(location.pathname === "/" && !watchLocation && !authLoading && !authModalOpen && !commandPaletteOpen);

  // Mobile browsing uses the document so Safari can collapse its browser chrome.
  // Keep the existing pane in Watch (including mini), rooms and native desktop.
  const documentBrowseScroll = mobile && !isTauriRuntime() && !isWatchPage && !watchLocation &&
    (location.pathname === "/" || location.pathname.startsWith("/kham-pha/") || location.pathname === "/tim-kiem");
  useLayoutEffect(() => {
    const html = document.documentElement;
    const wasDocumentScroll = html.hasAttribute("data-browse-document-scroll");
    if (wasDocumentScroll === documentBrowseScroll) return;
    const top = getBrowseScroller()?.scrollTop ?? 0;
    html.toggleAttribute("data-browse-document-scroll", documentBrowseScroll);
    getBrowseScroller()?.scrollTo({ top, behavior: "instant" });
    setScrolled(top > 24);
  }, [documentBrowseScroll]);
  useEffect(() => () => document.documentElement.removeAttribute("data-browse-document-scroll"), []);
  useEffect(() => {
    if (!documentBrowseScroll) return;
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [documentBrowseScroll]);

  // Scroll the active content canvas to top on every route change.
  useEffect(() => {
    getBrowseScroller()?.scrollTo({ top: 0 });
    setScrolled(false);
  }, [background.pathname]);

  useEffect(() => {
    if (!layeredWatch) return;
    const playing = [...(scrollRef.current?.querySelectorAll<HTMLMediaElement>("video, audio") ?? [])]
      .filter((media) => !media.paused);
    playing.forEach((media) => media.pause());
    return () => { for (const media of playing) if (media.isConnected) void media.play().catch(() => undefined); };
  }, [layeredWatch]);

  // Global desktop navigation shortcuts.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.metaKey && event.key === "[") {
        event.preventDefault();
        navigate(-1);
        return;
      }
      if (event.metaKey && event.key === "]") {
        event.preventDefault();
        navigate(1);
        return;
      }
      if (event.altKey && event.key === "ArrowLeft") {
        event.preventDefault();
        navigate(-1);
        return;
      }
      if (event.altKey && event.key === "ArrowRight") {
        event.preventDefault();
        navigate(1);
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key === ",") {
        event.preventDefault();
        navigate("/cai-dat");
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate]);

  // Browsers own native back/forward gestures. A macOS Tauri WebView has no
  // browser chrome to do it for us, so qualify a single horizontal wheel burst.
  useEffect(() => {
    if (!isMacWebView) return;
    document.documentElement.classList.add("mac-webview-history");
    // Router navigation can change the effect closure while momentum is still
    // arriving. Keep the burst state across renders to prevent a second step.
    const gesture = (historyGestureRef.current ??= createHistoryGesture());

    function onWheel(event: WheelEvent) {
      const direction = gesture({
        time: event.timeStamp,
        x: event.deltaX,
        y: event.deltaY,
        blocked: event.defaultPrevented || event.deltaMode !== 0 ||
          event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
          authModalOpen || commandPaletteOpen || Boolean(document.fullscreenElement) ||
          ownsWheel(event.target, scrollRef.current),
      });
      if (direction === null) return;
      if (direction === -1 && !(window.history.state?.idx > 0)) {
        // A direct Watch link has no earlier entry; use the same Detail fallback as the back button.
        if (!watchSlug) return;
        if (event.cancelable) event.preventDefault();
        navigate(`/phim/${encodeURIComponent(watchSlug)}`, { replace: true });
        return;
      }
      if (event.cancelable) event.preventDefault();
      navigate(direction);
    }

    window.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      document.documentElement.classList.remove("mac-webview-history");
      window.removeEventListener("wheel", onWheel);
    };
  }, [isMacWebView, navigate, watchSlug, authModalOpen, commandPaletteOpen]);

  return (
    <div data-app-shell data-mac-desktop={isMacWebView || undefined} data-windows-desktop={windowsDesktop || undefined} data-page-mesh={theater ? undefined : ""}
      data-desktop-chrome-overlay={desktopChromeOverlay || undefined}
      data-watch-chrome-overlay={watchChromeOverlay || undefined}
      data-window-scrolled={scrolled || undefined}
      onPointerOver={(event) => { if (event.pointerType === "mouse") preloadRoute(event.target); }}
      onFocus={(event) => preloadRoute(event.target)}
      className={`relative flex ${partyRoute ? "h-dvh" : "h-screen"} w-screen flex-col overflow-hidden bg-[var(--bg-base)] text-[var(--text-primary)]`}>
      {windowsDesktop && !desktopChromeOverlay && <WindowsTitleBar />}
      {isMacWebView && <div className="mac-titlebar-glass" data-mac-titlebar-solo={theater || undefined} data-tauri-drag-region aria-hidden="true" />}
      {!theater && <div className="page-mesh-light" aria-hidden="true"><span /></div>}
      {!theater && <div className="contents" inert={layeredWatch}>
        <AppHeader
          scrolled={scrolled}
          windowControls={windowsDesktop && desktopChromeOverlay ? <WindowsTitleBar inline /> : undefined}
          desktopUpdateAction={<DesktopUpdateHeaderAction controller={desktopUpdate} />}
        />
      </div>}

      <main
        id="app-scroll-container" data-overlay-scroll
        inert={layeredWatch} data-watch-covered={layeredWatch || undefined}
        ref={scrollRef}
        onScroll={(e) => { if (!documentBrowseScroll) setScrolled(e.currentTarget.scrollTop > 24); }}
        className={`min-h-0 flex-1 ${partyLobby ? "overflow-clip max-[900px]:overflow-y-auto max-[900px]:overflow-x-hidden" : "overflow-y-auto overflow-x-hidden"}`}
      >
        <AnimatePresence mode="wait">
          <motion.div
            className={partyLobby ? "h-full" : undefined}
            key={isWatchPage && !layeredWatch ? "/xem-phim" : background.pathname}
            initial={{ opacity: 0, y: partyRoute ? 0 : 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: "easeOut" }}
          >
            <ErrorBoundary region="routes">
              <Suspense fallback={routeFallback}><WatchLayerCovered.Provider value={layeredWatch}><Routes location={background}>
                <Route path="/" element={<HomePage festival={festival} />} />
                <Route path="/kham-pha/:filterType/:slug" element={<ExplorePage />} />
                <Route path="/tim-kiem" element={<SearchPage />} />
                <Route path="/phim/:slug" element={<MovieDetailPage />} />
                <Route path="/xem-phim/:slug" element={<WatchPage key={libraryEpoch} />} />
                <Route path="/xem-chung/:code?" element={<Suspense fallback={<div className="grid min-h-[75dvh] place-items-center"><CrabLoading compact label="Đang mở cửa rạp…" /></div>}><WatchPartyPage /></Suspense>} />
                <Route path="/thu-vien" element={<LibraryPage />} />
                <Route path="/yeu-thich" element={<Navigate to="/thu-vien" replace />} />
                <Route path="/lich-su" element={<Navigate to="/thu-vien" replace />} />
                <Route path="/ho-so" element={<ProfilePage />} />
                <Route path="/thong-bao" element={<NotificationsPage />} />
                <Route path="/cai-dat" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes></WatchLayerCovered.Provider></Suspense>
            </ErrorBoundary>
          </motion.div>
        </AnimatePresence>
        {!partyLobby && !background.pathname.startsWith("/xem-chung/") && <div className="pb-24 md:pb-0">
          <AppFooter christmas={christmas} festival={festival} />
        </div>}
      </main>
      {!layeredWatch && <OverlayScrollbar scrollRef={scrollRef} />}

      {watchLocation && <section ref={watchScrollRef} id="watch-scroll-container" data-overlay-scroll={!mini || undefined} data-watch-layer={mini ? "mini" : "full"} aria-label="Trình xem phim">
        <ErrorBoundary region="watch">
          <Suspense fallback={routeFallback}><Routes location={watchLocation}>
            <Route path="/xem-phim/:slug" element={<WatchPage key={libraryEpoch} layered={{
              mini,
              touch: mobile,
              minimize: minimizeWatch,
              restore: () => { prepareWatchMorph("grow"); navigate(watchLocation, { state: watchLocation.state }); },
              close: () => setMiniLocation(null),
              updateMiniSearch,
            }} />} />
          </Routes></Suspense>
        </ErrorBoundary>
      </section>}
      {layeredWatch && <OverlayScrollbar scrollRef={watchScrollRef} layer />}

      {christmas && <>
        <ChristmasAtmosphere theater={theater} />
        {location.pathname === "/" && <ChristmasLights placement="header" />}
      </>}
      {(festival === "new_year" || festival === "lunar_new_year") && <>
        <FestivalAtmosphere festival={festival} theater={theater} />
        {location.pathname === "/" && <FestivalGarland festival={festival} placement="header" />}
      </>}
      {!theater && <div className="contents" inert={layeredWatch}><MobileBottomNav /></div>}
      <CommandPalette />
      <AuthModal />
      <ToastContainer />
      <DesktopUpdateNotice controller={desktopUpdate} canShow={!theater && !authLoading && !authModalOpen && !commandPaletteOpen} />
      <BuildVersionNotice canShow={!theater && !authModalOpen && !commandPaletteOpen && desktopUpdate.checked && !desktopUpdate.update} mobileNav={!theater} />
    </div>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <AppProvider>
        <MotionConfig reducedMotion="user">
          <PageMotion />
          <HashRouter>
            <AppShell />
            {!isTauriRuntime() && <Analytics />}
          </HashRouter>
        </MotionConfig>
      </AppProvider>
    </I18nProvider>
  );
}
