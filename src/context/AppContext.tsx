import { DEFAULT_PLAYBACK_SEEK_SECONDS } from "../utils/playbackSeek";
// Global app state: platform, settings, taxonomy cache, auth, favorites,
// watch history, search history, command palette and toasts.
//
// Library mutations adopt confirmed storage results; guest and account scopes never merge.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import type {
  AppSettings,
  AuthUser,
  LocalFavorite,
  LocalSearchHistoryItem,
  LocalWatchHistory,
  MovieSummary,
  PlatformInfo,
  TaxonomyItem,
  UserProfile,
} from "../types/movie";
import {
  addSearchHistory as apiAddSearchHistory,
  clearSearchHistory as apiClearSearchHistory,
  clearWatchHistory as apiClearWatchHistory,
  getCountries,
  getGenres,
  getPlatformInfo,
  getSettings,
  listFavorites,
  listSearchHistory,
  listWatchHistory,
  removeFavorites as apiRemoveFavorites,
  removeSearchHistory as apiRemoveSearchHistory,
  removeWatchHistory as apiRemoveWatchHistory,
  saveSettings,
  toggleFavorite as apiToggleFavorite,
  upsertWatchHistory,
} from "../services/tauriApi";
import { useI18n, type LocaleCode } from "../i18n";
import {
  clearCloudWatchHistory,
  fetchCloudFavorites,
  fetchCloudWatchHistory,
  fetchCloudWatchProgress,
  fetchProfile,
  getCurrentSession,
  onAuthStateChange,
  removeCloudFavorites,
  removeCloudWatchHistory,
  signInWithGoogle as supabaseSignInWithGoogle,
  signOut as supabaseSignOut,
  subscribeNotifications,
  syncCloudFavorite,
  upsertCloudWatchHistory,
} from "../services/supabaseService";
import { createLibraryStore, type LibraryStatus } from "./libraryStore";
import { watchTrail } from "../utils/watchTrail";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ToastState {
  id: number;
  message: string;
  tone: "info" | "success" | "error" | "warning";
}

/** Anything with enough fields to build a favorite entry. */
export type FavoriteSource = MovieSummary | LocalFavorite;

export interface AppContextValue {
  platform: PlatformInfo;
  settings: AppSettings;
  updateSettings: (partial: Partial<AppSettings>) => void;
  genres: TaxonomyItem[];
  countries: TaxonomyItem[];
  user: AuthUser | null;
  profile: UserProfile | null;
  authLoading: boolean;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  signInWithGoogle: (forcePicker?: boolean) => Promise<boolean>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  favorites: LocalFavorite[];
  isFavorite: (slug: string) => boolean;
  toggleFavorite: (movie: FavoriteSource) => Promise<boolean | null>;
  removeFavorites: (slugs: string[]) => Promise<boolean>;
  watchHistory: LocalWatchHistory[];
  getProgressForMovie: (slug: string) => LocalWatchHistory | undefined;
  readWatchProgress: (slug: string) => Promise<LocalWatchHistory | undefined>;
  saveWatchProgress: (entry: LocalWatchHistory) => Promise<boolean>;
  removeWatchHistory: (slug: string) => Promise<boolean>;
  clearWatchHistory: () => Promise<boolean>;
  libraryEpoch: number;
  favoritesStatus: LibraryStatus;
  watchHistoryStatus: LibraryStatus;
  refreshLibrary: () => void;
  searchHistory: LocalSearchHistoryItem[];
  addSearchHistory: (keyword: string) => Promise<void>;
  removeSearchHistory: (keyword: string) => Promise<void>;
  clearSearchHistory: () => Promise<void>;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  isOnline: boolean;
  toast: ToastState | null;
  showToast: (message: string, tone?: ToastState["tone"]) => void;
  closeToast: () => void;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const DEFAULT_SETTINGS: AppSettings = {
  language: "vi",
  autoNextEpisode: true,
  defaultQuality: "hd",
  playbackSpeed: 1,
  playbackSeekSeconds: DEFAULT_PLAYBACK_SEEK_SECONDS,
  volume: 1,
  savedAccounts: [],
};

const DEFAULT_PLATFORM: PlatformInfo = { os: "unknown", arch: "", version: "" };

function toLocalFavorite(source: FavoriteSource): LocalFavorite {
  return {
    slug: source.slug,
    name: source.name,
    originName: source.originName,
    posterUrl: source.posterUrl,
    thumbUrl: source.thumbUrl,
    episodeCurrent: source.episodeCurrent,
    quality: source.quality,
    lang: source.lang,
    year: source.year,
    rating: "tmdbRating" in source ? source.tmdbRating : source.rating,
    addedAt: Date.now(),
  };
}

function toAuthUser(sessionUser: {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}): AuthUser {
  const meta = sessionUser.user_metadata ?? {};
  const fullName =
    typeof meta.full_name === "string" ? meta.full_name :
    typeof meta.name === "string" ? meta.name :
    sessionUser.email ?? "";
  const avatar =
    typeof meta.avatar_url === "string" ? meta.avatar_url : null;
  return {
    id: sessionUser.id,
    email: sessionUser.email ?? null,
    displayName: fullName,
    avatarUrl: avatar,
  };
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

const AppContext = createContext<AppContextValue | null>(null);

export interface AppProviderProps {
  children: ReactNode;
}

export function AppProvider({ children }: AppProviderProps) {
  const { setLocale } = useI18n();

  const [platform, setPlatform] = useState<PlatformInfo>(DEFAULT_PLATFORM);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [genres, setGenres] = useState<TaxonomyItem[]>([]);
  const [countries, setCountries] = useState<TaxonomyItem[]>([]);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [library] = useState(() => createLibraryStore({
    readFavorites: scope => scope === null ? listFavorites() : fetchCloudFavorites(scope),
    readHistory: scope => scope === null ? listWatchHistory(null) : fetchCloudWatchHistory(scope, 100),
    readProgress: fetchCloudWatchProgress,
    toggleFavorite: (scope, entry, adding) => scope === null ? apiToggleFavorite(entry) : syncCloudFavorite(scope, entry, adding),
    removeFavorites: (scope, slugs) => scope === null ? apiRemoveFavorites(slugs) : removeCloudFavorites(scope, slugs),
    saveHistory: (scope, entry) => scope === null ? upsertWatchHistory(entry) : upsertCloudWatchHistory(scope, entry),
    removeHistory: (scope, slug) => scope === null ? apiRemoveWatchHistory(slug) : removeCloudWatchHistory(scope, slug),
    clearHistory: scope => scope === null ? apiClearWatchHistory() : clearCloudWatchHistory(scope),
  }));
  const { epoch: libraryEpoch, favorites, watchHistory, favoritesStatus, watchHistoryStatus } =
    useSyncExternalStore(library.subscribe, library.getSnapshot, library.getSnapshot);
  const activateLibrary = useCallback((scope: string | null) => {
    const changed = library.activate(scope);
    if (changed) watchTrail.clear();
    return changed;
  }, [library]);
  const [searchHistory, setSearchHistory] = useState<LocalSearchHistoryItem[]>([]);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );

  const toastIdRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);

  // --- Boot: platform, settings, taxonomy cache, local stores, session -----
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const [platformInfo, savedSettings, genreList, countryList, searches] =
        await Promise.all([
          getPlatformInfo().catch(() => DEFAULT_PLATFORM),
          getSettings().catch(() => DEFAULT_SETTINGS),
          getGenres().catch(() => [] as TaxonomyItem[]),
          getCountries().catch(() => [] as TaxonomyItem[]),
          listSearchHistory(null).catch(() => [] as LocalSearchHistoryItem[]),
        ]);
      if (cancelled) return;
      setPlatform(platformInfo);
      setSettings(savedSettings);
      // Apply the saved language immediately so boot never flashes the default.
      setLocale(savedSettings.language as LocaleCode);
      setGenres(genreList);
      setCountries(countryList);
      setSearchHistory(searches);
    })();

    return () => {
      cancelled = true;
    };
  }, [setLocale]);

  // --- Auth: initial session + live auth-state subscription ----------------
  useEffect(() => {
    let cancelled = false;
    let version = 0;
    const apply = (session: Awaited<ReturnType<typeof getCurrentSession>>) => {
      const revision = ++version;
      const next = session?.user ? toAuthUser(session.user) : null;
      const changed = activateLibrary(next?.id ?? null);
      setUser(next);
      if (changed) setProfile(null);
      setAuthLoading(false);
      if (next) void fetchProfile(next.id).then(profile => {
        if (!cancelled && version === revision) setProfile(profile);
      });
    };
    const unsubscribe = onAuthStateChange((event, session) => {
      if (!cancelled && !(event === "INITIAL_SESSION" && version > 0)) apply(session);
    });
    const initialVersion = version;
    void getCurrentSession().then(session => {
      if (!cancelled && version === initialVersion) apply(session);
    }).catch(() => {
      // Unknown session is not a guest session. Do not touch device data.
      if (!cancelled && version === initialVersion) setAuthLoading(false);
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [activateLibrary]);

  // --- Global desktop shortcuts ---------------------------------------------
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandPaletteOpen((open) => !open);
      }
    }

    function onContextMenu(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (
        target.closest(
          'input, textarea, [data-selectable="true"], [contenteditable="true"]',
        )
      ) {
        return;
      }
      event.preventDefault();
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("contextmenu", onContextMenu);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("contextmenu", onContextMenu);
    };
  }, []);

  // --- Toast auto-dismiss -----------------------------------------------------
  useEffect(
    () => () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    },
    [],
  );

  // --- Actions -----------------------------------------------------------------

  const updateSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings((current) => {
      const next = { ...current, ...partial };
      void saveSettings(next);
      return next;
    });
    // Keep the live locale in sync with a language change.
    if (partial.language) setLocale(partial.language as LocaleCode);
  }, [setLocale]);

  const signInWithGoogle = useCallback((forcePicker = false) => supabaseSignInWithGoogle(forcePicker), []);

  const refreshProfile = useCallback(async () => {
    if (!user) {
      setProfile(null);
      return;
    }
    const epoch = library.getSnapshot().epoch;
    const next = await fetchProfile(user.id);
    if (library.getSnapshot().epoch === epoch) setProfile(next);
  }, [user, library]);

  const isFavorite = useCallback(
    (slug: string) => favorites.some((item) => item.slug === slug),
    [favorites],
  );

  const getProgressForMovie = useCallback(
    (slug: string) => watchHistory.find((item) => item.slug === slug),
    [watchHistory],
  );

  const addSearchHistory = useCallback(async (keyword: string) => {
    const trimmed = keyword.trim();
    if (!trimmed) return;
    const next = await apiAddSearchHistory(trimmed);
    setSearchHistory(next);
  }, []);

  const removeSearchHistory = useCallback(async (keyword: string) => {
    const next = await apiRemoveSearchHistory(keyword);
    setSearchHistory(next);
  }, []);

  const clearSearchHistory = useCallback(async () => {
    await apiClearSearchHistory();
    setSearchHistory([]);
  }, []);

  const showToast = useCallback((message: string, tone: ToastState["tone"] = "info") => {
    // Dedupe: the same message fired in a burst (double-click, retry loop)
    // just restarts the existing toast instead of stacking new ones.
    setToast((current) => {
      if (current && current.message === message && current.tone === tone) {
        return { ...current, id: current.id }; // keep identity; timer restarts below
      }
      toastIdRef.current += 1;
      return { id: toastIdRef.current, message, tone };
    });
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  const closeToast = useCallback(() => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  const signOut = useCallback(async () => {
    const epoch = library.getSnapshot().epoch;
    try {
      await supabaseSignOut();
      if (library.getSnapshot().epoch === epoch) {
        activateLibrary(null);
        setUser(null);
        setProfile(null);
      }
    } catch {
      showToast("Không đăng xuất được. Vui lòng thử lại.", "error");
    }
  }, [activateLibrary, library, showToast]);

  const reportLibraryError = useCallback((message: string) => {
    if (library.getSnapshot().epoch === libraryEpoch) showToast(message, "error");
  }, [library, libraryEpoch, showToast]);
  const refreshLibrary = useCallback(() => { void library.refresh(libraryEpoch); }, [library, libraryEpoch]);

  useEffect(() => {
    if (!authLoading && libraryEpoch === 0) reportLibraryError("Không xác định được phiên đăng nhập. Vui lòng tải lại.");
    else if (favoritesStatus === "error" || watchHistoryStatus === "error") {
      reportLibraryError("Không tải được thư viện. Vui lòng thử lại.");
    }
  }, [authLoading, libraryEpoch, favoritesStatus, watchHistoryStatus, reportLibraryError]);

  const toggleFavorite = useCallback(async (movie: FavoriteSource): Promise<boolean | null> => {
    try { return (await library.toggleFavorite(libraryEpoch, toLocalFavorite(movie))) ?? null; }
    catch { reportLibraryError("Không lưu được phim yêu thích. Vui lòng thử lại."); return null; }
  }, [library, libraryEpoch, reportLibraryError]);
  const removeFavorites = useCallback(async (slugs: string[]) => {
    try { return (await library.removeFavorites(libraryEpoch, slugs)) === true; }
    catch { reportLibraryError("Không xóa được phim yêu thích. Vui lòng thử lại."); return false; }
  }, [library, libraryEpoch, reportLibraryError]);
  const readWatchProgress = useCallback(async (slug: string) => {
    try { return await library.getProgress(libraryEpoch, slug); }
    catch { reportLibraryError("Không tải được tiến độ xem. Vui lòng thử lại."); return undefined; }
  }, [library, libraryEpoch, reportLibraryError]);
  const progressFailureRef = useRef<{ epoch: number; time: number } | null>(null);
  const saveWatchProgress = useCallback(async (entry: LocalWatchHistory) => {
    try {
      const saved = (await library.saveHistory(libraryEpoch, entry)) === true;
      if (saved && progressFailureRef.current?.epoch === libraryEpoch) progressFailureRef.current = null;
      return saved;
    } catch (error) {
      if (library.getSnapshot().epoch !== libraryEpoch) return false;
      // Warn immediately, but an ongoing connection/schema failure must not interrupt every 5s.
      const now = Date.now();
      const previous = progressFailureRef.current;
      if (!previous || previous.epoch !== libraryEpoch || now - previous.time >= 30_000) {
        progressFailureRef.current = { epoch: libraryEpoch, time: now };
        reportLibraryError("Không lưu được tiến độ xem. Vui lòng thử lại.");
      }
      console.warn("[library] watch progress save failed", typeof error === "object" && error && "code" in error ? error.code : "storage error");
      return false;
    }
  }, [library, libraryEpoch, reportLibraryError]);
  const removeWatchHistory = useCallback(async (slug: string) => {
    try { return (await library.removeHistory(libraryEpoch, slug)) === true; }
    catch { reportLibraryError("Không xóa được phim khỏi lịch sử. Vui lòng thử lại."); return false; }
  }, [library, libraryEpoch, reportLibraryError]);
  const clearWatchHistory = useCallback(async () => {
    try { return (await library.clearHistory(libraryEpoch)) === true; }
    catch { reportLibraryError("Không xóa được lịch sử xem. Vui lòng thử lại."); return false; }
  }, [library, libraryEpoch, reportLibraryError]);

  // --- Network resilience: online/offline detection -------------------------
  useEffect(() => {
    const goOnline = () => {
      setIsOnline(true);
      showToast("Đã kết nối lại mạng", "success");
    };
    const goOffline = () => {
      setIsOnline(false);
      showToast("Mất kết nối mạng — đang chờ kết nối lại…", "warning");
    };
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, [showToast]);

  // --- Global Realtime WebSocket toast for incoming comment replies --------
  useEffect(() => {
    if (!user) return;
    return subscribeNotifications(user.id, (n) => {
      showToast(n.message || "Bạn có phản hồi bình luận mới", "info");
    });
  }, [user, showToast]);

  const value = useMemo<AppContextValue>(
    () => ({
      platform,
      settings,
      updateSettings,
      genres,
      countries,
      user,
      profile,
      authLoading,
      authModalOpen,
      setAuthModalOpen,
      signInWithGoogle,
      signOut,
      refreshProfile,
      favorites,
      isFavorite,
      toggleFavorite,
      removeFavorites,
      watchHistory,
      getProgressForMovie,
      readWatchProgress,
      saveWatchProgress,
      removeWatchHistory,
      clearWatchHistory,
      libraryEpoch,
      favoritesStatus,
      watchHistoryStatus,
      refreshLibrary,
      searchHistory,
      addSearchHistory,
      removeSearchHistory,
      clearSearchHistory,
      commandPaletteOpen,
      setCommandPaletteOpen,
      isOnline,
      toast,
      showToast,
      closeToast,
    }),
    [
      platform,
      settings,
      updateSettings,
      genres,
      countries,
      user,
      profile,
      authLoading,
      authModalOpen,
      signInWithGoogle,
      signOut,
      refreshProfile,
      favorites,
      isFavorite,
      toggleFavorite,
      removeFavorites,
      watchHistory,
      getProgressForMovie,
      readWatchProgress,
      saveWatchProgress,
      removeWatchHistory,
      clearWatchHistory,
      libraryEpoch,
      favoritesStatus,
      watchHistoryStatus,
      refreshLibrary,
      searchHistory,
      addSearchHistory,
      removeSearchHistory,
      clearSearchHistory,
      commandPaletteOpen,
      isOnline,
      toast,
      showToast,
      closeToast,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within an AppProvider");
  return ctx;
}