// App shell: providers, hash-based routing and a full-bleed desktop layout
// with a floating Apple Liquid Glass top header above the scrolling canvas.

import { useEffect, useRef, useState } from "react";
import {
  HashRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Analytics } from "@vercel/analytics/react";

import { I18nProvider } from "./i18n";
import { AppProvider } from "./context/AppContext";
import { isTauriRuntime } from "./services/tauriApi";

import { AppHeader, MobileBottomNav } from "./components/DesktopChrome";
import AppFooter from "./components/AppFooter";
import CommandPalette from "./components/CommandPalette";
import AuthModal from "./components/AuthModal";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { ToastContainer } from "./components/StateViews";

import HomePage from "./pages/HomePage";
import ExplorePage from "./pages/ExplorePage";
import SearchPage from "./pages/SearchPage";
import MovieDetailPage from "./pages/MovieDetailPage";
import WatchPage from "./pages/WatchPage";
import LibraryPage from "./pages/LibraryPage";
import ProfilePage from "./pages/ProfilePage";
import NotificationsPage from "./pages/NotificationsPage";
import SettingsPage from "./pages/SettingsPage";

function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const scrollRef = useRef<HTMLElement | null>(null);
  const [scrolled, setScrolled] = useState(false);
  // Immersive theater mode: the main navbar steps aside on the watch page.
  const isWatchPage = location.pathname.startsWith("/xem-phim");

  // Scroll the content pane to top on every route change.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
    setScrolled(false);
  }, [location.pathname]);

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

  // Trackpad swipe back/forward (macOS Safari/Chrome: two-finger horizontal
  // swipe fires native "swipe" events, or wheel deltaX on Chrome). Ignore
  // while a horizontal rail (episode strip, carousels) is under the pointer.
  useEffect(() => {
    let lastNav = 0;
    let wheelTimer = 0;
    const canGo = () => Date.now() - lastNav > 400;
    const fromRail = (e: Event) =>
      !!(e.target instanceof Element && e.target.closest("[data-ep-strip], .hide-scrollbar"));
    function onSwipe(e: Event) {
      if (fromRail(e)) return;
      const se = e as unknown as { direction: string };
      if (!canGo()) return;
      if (se.direction === "left") { lastNav = Date.now(); navigate(-1); }
      else if (se.direction === "right") { lastNav = Date.now(); navigate(1); }
    }
    function onWheel(e: WheelEvent) {
      if (fromRail(e) || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => {
        if (canGo() && Math.abs(e.deltaX) > 60) {
          lastNav = Date.now();
          navigate(e.deltaX < 0 ? -1 : 1);
        }
      }, 50);
    }
    window.addEventListener("swipe", onSwipe);
    window.addEventListener("wheel", onWheel, { passive: true });
    return () => {
      window.removeEventListener("swipe", onSwipe);
      window.removeEventListener("wheel", onWheel);
      window.clearTimeout(wheelTimer);
    };
  }, [navigate]);

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[var(--bg-base)] text-[var(--text-primary)]">
      {!isWatchPage && <AppHeader scrolled={scrolled} />}

      <main
        id="app-scroll-container"
        ref={scrollRef}
        onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 24)}
        className="flex-1 overflow-y-auto overflow-x-hidden"
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={isWatchPage ? "/xem-phim" : location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
          >
            <ErrorBoundary region="routes">
              <Routes location={location}>
                <Route path="/" element={<HomePage />} />
                <Route path="/kham-pha/:filterType/:slug" element={<ExplorePage />} />
                <Route path="/tim-kiem" element={<SearchPage />} />
                <Route path="/phim/:slug" element={<MovieDetailPage />} />
                <Route path="/xem-phim/:slug" element={<WatchPage />} />
                <Route path="/thu-vien" element={<LibraryPage />} />
                <Route path="/yeu-thich" element={<Navigate to="/thu-vien" replace />} />
                <Route path="/lich-su" element={<Navigate to="/thu-vien" replace />} />
                <Route path="/ho-so" element={<ProfilePage />} />
                <Route path="/thong-bao" element={<NotificationsPage />} />
                <Route path="/cai-dat" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </ErrorBoundary>
          </motion.div>
        </AnimatePresence>
        <div className="pb-24 md:pb-0">
          <AppFooter />
        </div>
      </main>

      {!isWatchPage && <MobileBottomNav />}
      <CommandPalette />
      <AuthModal />
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <AppProvider>
        <MotionConfig reducedMotion="user">
          <HashRouter>
            <AppShell />
            {!isTauriRuntime() && <Analytics />}
          </HashRouter>
        </MotionConfig>
      </AppProvider>
    </I18nProvider>
  );
}
