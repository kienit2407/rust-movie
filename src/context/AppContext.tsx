import { DEFAULT_PLAYBACK_SEEK_SECONDS } from "../utils/playbackSeek";
// Global app state: platform, settings, taxonomy cache, auth, favorites,
// watch history, search history, command palette and toasts.
//
// UI rule: no optimistic state. Every mutation goes through the confirmed
// local SQLite (Tauri) / localStorage response and the returned list is the
// single source of truth written back into context.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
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
  fetchCloudFavorites,
  fetchCloudWatchHistory,
  fetchProfile,
  getCurrentSession,
  onAuthStateChange,
  removeCloudWatchHistory,
  signInWithGoogle as supabaseSignInWithGoogle,
  signOut as supabaseSignOut,
  subscribeNotifications,
  syncCloudFavorite,
  upsertCloudWatchHistory,
} from "../services/supabaseService";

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
  signInWithGoogle: (forcePicker?: boolean) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  favorites: LocalFavorite[];
  isFavorite: (slug: string) => boolean;
  toggleFavorite: (movie: FavoriteSource) => Promise<boolean>;
  removeFavorites: (slugs: string[]) => Promise<void>;
  watchHistory: LocalWatchHistory[];
  getProgressForMovie: (slug: string) => LocalWatchHistory | undefined;
  saveWatchProgress: (entry: LocalWatchHistory) => Promise<void>;
  removeWatchHistory: (slug: string) => Promise<void>;
  clearWatchHistory: () => Promise<void>;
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
  const [favorites, setFavorites] = useState<LocalFavorite[]>([]);
  const [watchHistory, setWatchHistory] = useState<LocalWatchHistory[]>([]);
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
      const [platformInfo, savedSettings, genreList, countryList, favs, history, searches] =
        await Promise.all([
          getPlatformInfo().catch(() => DEFAULT_PLATFORM),
          getSettings().catch(() => DEFAULT_SETTINGS),
          getGenres().catch(() => [] as TaxonomyItem[]),
          getCountries().catch(() => [] as TaxonomyItem[]),
          listFavorites().catch(() => [] as LocalFavorite[]),
          listWatchHistory(null).catch(() => [] as LocalWatchHistory[]),
          listSearchHistory(null).catch(() => [] as LocalSearchHistoryItem[]),
        ]);
      if (cancelled) return;
      setPlatform(platformInfo);
      setSettings(savedSettings);
      // Apply the saved language immediately so boot never flashes the default.
      setLocale(savedSettings.language as LocaleCode);
      setGenres(genreList);
      setCountries(countryList);
      setFavorites(favs);
      setWatchHistory(history);
      setSearchHistory(searches);
    })();

    return () => {
      cancelled = true;
    };
  }, [setLocale]);

  // --- Auth: initial session + live auth-state subscription ----------------
  useEffect(() => {
    let cancelled = false;

    void getCurrentSession()
      .then((session) => {
        if (cancelled) return;
        if (session?.user) {
          setUser(toAuthUser(session.user));
          void fetchProfile(session.user.id).then((p) => {
            if (!cancelled) setProfile(p);
          });
        }
      })
      .finally(() => {
        if (!cancelled) setAuthLoading(false);
      });

    const unsubscribe = onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        setUser(null);
        setProfile(null);
        return;
      }
      const nextUser = toAuthUser(session.user);
      setUser(nextUser);
      void fetchProfile(nextUser.id).then(setProfile);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  // --- Cloud sync when signed in -----------------------------------------
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void Promise.all([
      fetchCloudFavorites(user.id),
      fetchCloudWatchHistory(user.id, 100),
    ]).then(([cloudFavs, cloudHistory]) => {
      if (cancelled) return;
      if (cloudFavs.length > 0) {
        setFavorites((local) => {
          const map = new Map<string, LocalFavorite>();
          for (const item of cloudFavs) map.set(item.slug, item);
          for (const item of local) if (!map.has(item.slug)) map.set(item.slug, item);
          return Array.from(map.values());
        });
      }
      if (cloudHistory.length > 0) {
        setWatchHistory((local) => {
          const map = new Map<string, LocalWatchHistory>();
          for (const item of cloudHistory) map.set(item.slug, item);
          for (const item of local) if (!map.has(item.slug)) map.set(item.slug, item);
          return Array.from(map.values()).sort((a, b) => b.watchedAt - a.watchedAt);
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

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

  const signInWithGoogle = useCallback(async (forcePicker = false) => {
    await supabaseSignInWithGoogle(forcePicker);
  }, []);

  const signOut = useCallback(async () => {
    await supabaseSignOut();
    setUser(null);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!user) {
      setProfile(null);
      return;
    }
    const next = await fetchProfile(user.id);
    setProfile(next);
  }, [user]);

  const isFavorite = useCallback(
    (slug: string) => favorites.some((item) => item.slug === slug),
    [favorites],
  );

  const toggleFavorite = useCallback(async (movie: FavoriteSource): Promise<boolean> => {
    // The Rust/localStorage layer returns the confirmed list; adopt it wholesale.
    const favEntry = toLocalFavorite(movie);
    const next = await apiToggleFavorite(favEntry);
    setFavorites(next);
    const added = next.some((item) => item.slug === movie.slug);
    if (user) void syncCloudFavorite(user.id, favEntry, added);
    return added;
  }, [user]);

  const removeFavorites = useCallback(async (slugs: string[]) => {
    const next = await apiRemoveFavorites(slugs);
    setFavorites(next);
    if (user) {
      for (const s of slugs) {
        void syncCloudFavorite(user.id, { slug: s } as LocalFavorite, false);
      }
    }
  }, [user]);

  const getProgressForMovie = useCallback(
    (slug: string) => watchHistory.find((item) => item.slug === slug),
    [watchHistory],
  );

  const saveWatchProgress = useCallback(async (entry: LocalWatchHistory) => {
    const next = await upsertWatchHistory(entry);
    setWatchHistory(next);
    if (user) void upsertCloudWatchHistory(user.id, entry);
  }, [user]);

  const removeWatchHistory = useCallback(async (slug: string) => {
    const next = await apiRemoveWatchHistory(slug);
    setWatchHistory(next);
    if (user) void removeCloudWatchHistory(user.id, slug);
  }, [user]);

  const clearWatchHistory = useCallback(async () => {
    await apiClearWatchHistory();
    setWatchHistory([]);
  }, []);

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
      saveWatchProgress,
      removeWatchHistory,
      clearWatchHistory,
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
      saveWatchProgress,
      removeWatchHistory,
      clearWatchHistory,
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