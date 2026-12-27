import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Cloud, Heart, HardDrive, History, Trash2, X } from '../components/Icon';
import type { MovieSummary } from '../types/movie';
import { useApp } from '../context/AppContext';
import { useI18n } from '../i18n';
import { ContinueWatchingCardPortrait, MovieCardPortrait } from '../components/MovieCards';
import { EmptyState, ErrorState } from '../components/StateViews';
import CrabLoading from '../components/CrabLoading';
import { isTauriRuntime } from '../services/tauriApi';
import { MobileBackButton } from '../components/MobileBackButton';

type Tab = 'favorites' | 'history';

export default function LibraryPage() {
  const {
    favorites,
    removeFavorites,
    watchHistory,
    removeWatchHistory,
    clearWatchHistory,
    user,
    authLoading,
    libraryEpoch,
    favoritesStatus,
    watchHistoryStatus,
    refreshLibrary,
    setAuthModalOpen,
  } = useApp();
  const { t } = useI18n();

  const [tab, setTab] = useState<Tab>('favorites');
  const [confirmEpoch, setConfirmEpoch] = useState<number | null>(null);
  const confirmClear = confirmEpoch === libraryEpoch;
  const accountReady = Boolean(user) && favoritesStatus === 'ready' && watchHistoryStatus === 'ready';
  const unknownSession = !authLoading && libraryEpoch === 0;
  const storageError = unknownSession || favoritesStatus === 'error' || watchHistoryStatus === 'error';
  const status = unknownSession ? 'error' : tab === 'favorites' ? favoritesStatus : watchHistoryStatus;
  const storageLabel = unknownSession ? 'Không xác định được phiên đăng nhập'
    : user ? storageError ? 'Không tải được dữ liệu tài khoản'
      : accountReady ? 'Lưu trong tài khoản Google' : 'Đang tải dữ liệu tài khoản'
    : authLoading || favoritesStatus === 'loading' || watchHistoryStatus === 'loading' ? 'Đang tải thư viện'
    : storageError ? 'Không tải được thư viện cục bộ'
    : isTauriRuntime() ? 'Đã lưu cục bộ trong Rust SQLite' : 'Đã lưu cục bộ trên trình duyệt';

  const toMovieSummary = (f: {
    slug: string;
    name: string;
    originName: string;
    posterUrl: string;
    thumbUrl: string;
    episodeCurrent: string;
    quality: string;
    lang: string;
    year: number | null;
    rating: number | null;
  }): MovieSummary => ({
    id: f.slug,
    name: f.name,
    slug: f.slug,
    originName: f.originName,
    posterUrl: f.posterUrl,
    thumbUrl: f.thumbUrl,
    year: f.year,
    quality: f.quality,
    lang: f.lang,
    episodeCurrent: f.episodeCurrent,
    time: '',
    movieType: '',
    tmdbRating: f.rating,
    category: [],
    country: [],
  });

  return (
    <div className="mx-auto max-w-[1680px] mobile-page-gutter sm:px-6 pb-16 pt-24 lg:px-10">
      <header data-motion-item className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <MobileBackButton />
          <h1 className="font-display text-3xl font-bold text-white">Thư viện của tôi</h1>
        </div>

        <div
          className={
            accountReady
              ? 'inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1.5 text-xs text-emerald-300'
              : 'inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/60'
          }
        >
          {user ? <Cloud className="h-3.5 w-3.5" /> : <HardDrive className="h-3.5 w-3.5" />}
          {storageLabel}
          {!user && !authLoading && !unknownSession && (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="ml-1 min-h-11 rounded-full px-0.5 text-[11px] font-semibold text-black sm:[@media(pointer:fine)]:min-h-0"
            >
              <span className="block rounded-full bg-white px-2.5 py-0.5 transition hover:bg-white/90">Đăng nhập Google</span>
            </button>
          )}
        </div>
      </header>

      <div data-motion-group="compact" className="mb-6 inline-flex max-w-full rounded-full border border-white/10 bg-white/5 p-1 sm:mb-8">
        <button
          type="button"
          onClick={() => setTab('favorites')}
          className="relative min-h-11 rounded-full px-2.5 py-1.5 text-[13px] font-medium text-white/80 transition sm:px-5 sm:py-2 sm:text-sm"
        >
          {status === 'loading' && <CrabLoading label="Đang tải thư viện…" />}
      {status === 'error' && <ErrorState message="Không tải được thư viện. Vui lòng thử lại."
        onRetry={unknownSession ? () => window.location.reload() : refreshLibrary} />}
      {status === 'ready' && tab === 'favorites' && (
            <motion.span
              layoutId="library-tab-pill"
              className="absolute inset-0 rounded-full bg-white/15"
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            />
          )}
          <span className="relative flex items-center gap-1 whitespace-nowrap sm:gap-2">
            <Heart className="size-3.5 shrink-0 sm:size-4" />
            Yêu thích
            <span className="tabular-nums rounded-full bg-white/10 px-1.5 py-0.5 text-[11px] sm:px-2 sm:text-xs">
              {favoritesStatus === 'ready' ? favorites.length : '—'}
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className="relative min-h-11 rounded-full px-2.5 py-1.5 text-[13px] font-medium text-white/80 transition sm:px-5 sm:py-2 sm:text-sm"
        >
          {status === 'ready' && tab === 'history' && (
            <motion.span
              layoutId="library-tab-pill"
              className="absolute inset-0 rounded-full bg-white/15"
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            />
          )}
          <span className="relative flex items-center gap-1 whitespace-nowrap sm:gap-2">
            Lịch sử xem tiếp
            <span className="tabular-nums rounded-full bg-white/10 px-1.5 py-0.5 text-[11px] sm:px-2 sm:text-xs">
              {watchHistoryStatus === 'ready' ? watchHistory.length : '—'}
            </span>
          </span>
        </button>
      </div>

      {status === 'loading' && <CrabLoading label="Đang tải thư viện…" />}
      {status === 'error' && <ErrorState message="Không tải được thư viện. Vui lòng thử lại."
        onRetry={unknownSession ? () => window.location.reload() : refreshLibrary} />}
      {status === 'ready' && tab === 'favorites' && (
        <>
          {favorites.length === 0 ? (
            <EmptyState
              icon={<Heart className="h-6 w-6" />}
              title="Chưa có phim yêu thích"
              description="Nhấn biểu tượng tim trên poster để lưu phim vào đây."
              action={
                <Link
                  to="/"
                  className="rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-white/90"
                >
                  Khám phá phim
                </Link>
              }
            />
          ) : (
            <div data-motion-group className="grid grid-cols-3 gap-3 sm:gap-5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {favorites.map((m) => (
                <div key={m.slug} className="group relative">
                  <MovieCardPortrait movie={toMovieSummary(m)} fluid />
                  <button
                    type="button"
                    aria-label={`Xóa ${m.name} khỏi yêu thích`}
                    onClick={() => removeFavorites([m.slug])}
                    className="absolute right-2 top-2 z-10 rounded-full bg-black/70 p-2 text-white/80 backdrop-blur transition hover:bg-red-500/90 hover:text-white lg:opacity-0 lg:group-hover:opacity-100"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {status === 'ready' && tab === 'history' && (
        <>
          {watchHistory.length === 0 ? (
            <EmptyState
              icon={<History className="h-6 w-6" />}
              title="Chưa có lịch sử xem"
              description="Phim bạn đang xem sẽ xuất hiện ở đây."
              action={
                <Link
                  to="/"
                  className="rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-white/90"
                >
                  Khám phá phim
                </Link>
              }
            />
          ) : (
            <>
              <div className="mb-6 flex justify-end">
                {confirmClear ? (
                  <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm">
                    <span className="text-white/70">Xóa toàn bộ lịch sử {user ? 'tài khoản' : 'trên thiết bị'}?</span>
                    <button
                      type="button"
                      onClick={async () => {
                        if (await clearWatchHistory()) setConfirmEpoch(null);
                      }}
                      className="rounded-lg bg-red-500/90 px-3 py-1 text-xs font-semibold text-white transition hover:bg-red-500"
                    >
                      Xóa hết
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmEpoch(null)}
                      aria-label="Hủy"
                      className="rounded-lg p-1 text-white/50 transition hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmEpoch(libraryEpoch)}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-sm text-white/70 transition hover:border-red-400/40 hover:text-red-300"
                  >
                    <Trash2 className="h-4 w-4" />
                    {t("desktopClearHistory")}
                  </button>
                )}
              </div>

              <div data-motion-group className="grid grid-cols-3 gap-3 sm:gap-5 sm:grid-cols-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {watchHistory.map((h, i) => (
                  <ContinueWatchingCardPortrait
                    key={i}
                    item={h}
                    onRemove={() => removeWatchHistory(h.slug)}
                  />
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}