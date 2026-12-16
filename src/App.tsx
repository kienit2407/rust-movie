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

  // Scroll the content pane to top on every route change.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
    setScrolled(false);
  }, [location.pathname]);

  // On the web, ignore the macOS two-finger swipe (browser back/forward gesture)
  // so it never navigates away while scrolling.
  useEffect(() => {
    const block = (e: Event) => e.preventDefault();
    document.addEventListener("gesturestart", block);
    document.addEventListener("gesturechange", block);
    return () => {
      document.removeEventListener("gesturestart", block);
      document.removeEventListener("gesturechange", block);
    };
  }, []);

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

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[var(--bg-base)] text-[var(--text-primary)]">
      <AppHeader scrolled={scrolled} />

      <main
        id="app-scroll-container"
        ref={scrollRef}
        onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 24)}
        className="flex-1 overflow-y-auto overflow-x-hidden"
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
          >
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
          </motion.div>
        </AnimatePresence>
        <div className="pb-24 md:pb-0">
          <AppFooter />
        </div>
      </main>

      <MobileBottomNav />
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
