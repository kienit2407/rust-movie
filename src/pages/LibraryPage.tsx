import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Cloud, Heart, HardDrive, History, Trash2, X } from 'lucide-react';
import type { MovieSummary } from '../types/movie';
import { useApp } from '../context/AppContext';
import { useI18n } from '../i18n';
import { ContinueWatchingCard, MovieCardPortrait } from '../components/MovieCards';
import { EmptyState } from '../components/StateViews';

type Tab = 'favorites' | 'history';

export default function LibraryPage() {
  const {
    favorites,
    removeFavorites,
    watchHistory,
    removeWatchHistory,
    clearWatchHistory,
    user,
    setAuthModalOpen,
  } = useApp();
  const { t } = useI18n();

  const [tab, setTab] = useState<Tab>('favorites');
  const [confirmClear, setConfirmClear] = useState(false);

  const isSynced = Boolean(user);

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
    <div className="mx-auto max-w-[1680px] px-6 pb-16 pt-24 lg:px-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-3xl font-bold text-white">Thư viện của tôi</h1>

        <div
          className={
            isSynced
              ? 'inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1.5 text-xs text-emerald-300'
              : 'inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/60'
          }
        >
          {isSynced ? <Cloud className="h-3.5 w-3.5" /> : <HardDrive className="h-3.5 w-3.5" />}
          {isSynced ? 'Đang đồng bộ với Google Account' : 'Đã lưu cục bộ trong Rust SQLite'}
          {!isSynced && (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="ml-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-black transition hover:bg-white/90"
            >
              Đăng nhập Google
            </button>
          )}
        </div>
      </header>

      <div className="mb-8 inline-flex rounded-full border border-white/10 bg-white/5 p-1">
        <button
          type="button"
          onClick={() => setTab('favorites')}
          className="relative rounded-full px-5 py-2 text-sm font-medium text-white/80 transition"
        >
          {tab === 'favorites' && (
            <motion.span
              layoutId="library-tab-pill"
              className="absolute inset-0 rounded-full bg-white/15"
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            />
          )}
          <span className="relative flex items-center gap-2">
            <Heart className="h-4 w-4" />
            Yêu thích
            <span className="tabular-nums rounded-full bg-white/10 px-2 py-0.5 text-xs">
              {favorites.length}
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className="relative rounded-full px-5 py-2 text-sm font-medium text-white/80 transition"
        >
          {tab === 'history' && (
            <motion.span
              layoutId="library-tab-pill"
              className="absolute inset-0 rounded-full bg-white/15"
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            />
          )}
          <span className="relative flex items-center gap-2">
            Lịch sử xem tiếp
            <span className="tabular-nums rounded-full bg-white/10 px-2 py-0.5 text-xs">
              {watchHistory.length}
            </span>
          </span>
        </button>
      </div>

      {tab === 'favorites' && (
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
            <div className="grid grid-cols-3 gap-3 sm:gap-5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {favorites.map((m) => (
                <div key={m.slug} className="group relative">
                  <MovieCardPortrait movie={toMovieSummary(m)} fluid />
                  <button
                    type="button"
                    aria-label={`Xóa ${m.name} khỏi yêu thích`}
                    onClick={() => removeFavorites([m.slug])}
                    className="absolute right-2 top-2 z-10 rounded-full bg-black/70 p-2 text-white/80 opacity-0 backdrop-blur transition group-hover:opacity-100 hover:bg-red-500/90 hover:text-white"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'history' && (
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
                    <span className="text-white/70">Xóa toàn bộ lịch sử?</span>
                    <button
                      type="button"
                      onClick={() => {
                        clearWatchHistory();
                        setConfirmClear(false);
                      }}
                      className="rounded-lg bg-red-500/90 px-3 py-1 text-xs font-semibold text-white transition hover:bg-red-500"
                    >
                      Xóa hết
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      aria-label="Hủy"
                      className="rounded-lg p-1 text-white/50 transition hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-sm text-white/70 transition hover:border-red-400/40 hover:text-red-300"
                  >
                    <Trash2 className="h-4 w-4" />
                    {t("desktopClearHistory")}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {watchHistory.map((h, i) => (
                  <div key={i} className="group relative">
                    <ContinueWatchingCard item={h} />
                    <button
                      type="button"
                      aria-label="Xóa khỏi lịch sử"
                      onClick={() => removeWatchHistory(h.slug)}
                      className="absolute right-2 top-2 z-10 rounded-full bg-black/70 p-2 text-white/80 opacity-0 backdrop-blur transition group-hover:opacity-100 hover:bg-red-500/90 hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}