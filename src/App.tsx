// App shell: providers, hash-based routing and a true 2-pane desktop layout —
// Liquid Glass sidebar rail on the left, frameless window chrome + the single
// scrolling content surface on the right.
//
// HashRouter is deliberate: it works identically on the Tauri production
// origin (tauri:// / https://tauri.localhost) and on the Vite dev server,
// with no server-side rewrite rules needed.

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

import { I18nProvider } from "./i18n";
import { AppProvider } from "./context/AppContext";

import { AppSidebar, WindowDragBar } from "./components/DesktopChrome";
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

// Below this viewport width the rail collapses so 1024×640 stays spacious.
const SIDEBAR_AUTO_COLLAPSE_WIDTH = 1160;

function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const scrollRef = useRef<HTMLElement | null>(null);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () =>
      typeof window !== "undefined" &&
      window.innerWidth < SIDEBAR_AUTO_COLLAPSE_WIDTH,
  );

  // Auto-respond across the 1160px threshold on resize.
  useEffect(() => {
    const onResize = () => {
      setSidebarCollapsed(window.innerWidth < SIDEBAR_AUTO_COLLAPSE_WIDTH);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Scroll the content pane to top on every route change (native-app feel).
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [location.pathname]);

  // Global desktop navigation shortcuts:
  // - macOS: Cmd+[ / Cmd+]  |  Windows/Linux: Alt+ArrowLeft / Alt+ArrowRight
  // - Cmd+, / Ctrl+, opens Settings (the native desktop Settings shortcut).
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
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--bg-base)] text-[var(--text-primary)]">
      <AppSidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <WindowDragBar
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={() => setSidebarCollapsed((v) => !v)}
        />

        <main
          id="app-scroll-container"
          ref={scrollRef}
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
          <AppFooter />
        </main>
      </div>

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
          </HashRouter>
        </MotionConfig>
      </AppProvider>
    </I18nProvider>
  );
}