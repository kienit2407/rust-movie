import { CatalogPosterThumbnail } from "../components/CatalogBadges";
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, Film, MessageSquare, Sparkles } from '../components/Icon';
import { useApp } from '../context/AppContext';
import {
  fetchNotifications,
  isSupabaseConfigured,
  markNotificationsRead,
  subscribeNotifications,
} from '../services/supabaseService';
import { getLatestMovies } from '../services/tauriApi';
import type { CommentNotification, MovieSummary } from '../types/movie';
import { EmptyState } from '../components/StateViews';
import { MobileBackButton } from '../components/MobileBackButton';

type NotifTab = 'comments' | 'movies';

export default function NotificationsPage() {
  const { user, favorites, watchHistory } = useApp();
  const [tab, setTab] = useState<NotifTab>('comments');
  const [notifications, setNotifications] = useState<CommentNotification[]>([]);
  const [latestMovies, setLatestMovies] = useState<MovieSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMovies, setLoadingMovies] = useState(true);
  const [markingRead, setMarkingRead] = useState(false);

  const loadCommentsNotif = useCallback(async () => {
    if (!user || !isSupabaseConfigured) return;
    setLoading(true);
    try {
      const list = await fetchNotifications(user.id);
      setNotifications(list);
    } catch {
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadCommentsNotif();
  }, [loadCommentsNotif]);

  // Realtime WebSocket subscription for incoming comment notifications
  useEffect(() => {
    if (!user || !isSupabaseConfigured) return;
    return subscribeNotifications(user.id, (incoming) => {
      setNotifications((prev) =>
        prev.some((n) => n.id === incoming.id) ? prev : [incoming, ...prev],
      );
    });
  }, [user]);

  // Latest movie updates feed
  useEffect(() => {
    let cancelled = false;
    setLoadingMovies(true);
    void getLatestMovies(1, 16)
      .then((res) => {
        if (!cancelled) setLatestMovies(res.items ?? []);
      })
      .catch(() => {
        if (!cancelled) setLatestMovies([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingMovies(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const trackedSlugs = new Set([
    ...favorites.map((f) => f.slug),
    ...watchHistory.map((h) => h.slug),
  ]);

  async function handleMarkAllRead() {
    if (!user) return;
    setMarkingRead(true);
    try {
      await markNotificationsRead(user.id);
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } finally {
      setMarkingRead(false);
    }
  }

  const showCommentsEmpty = !user || !isSupabaseConfigured;

  return (
    <div className="mx-auto max-w-[960px] mobile-page-gutter sm:px-6 pb-16 pt-24 lg:px-8">
      <div data-motion-item className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <MobileBackButton />
          <div>
          <h1 className="text-2xl font-semibold text-[var(--text-primary)]">Thông báo</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Phản hồi bình luận trực tuyến và phim mới cập nhật hàng ngày.
          </p>
          </div>
        </div>
        {tab === 'comments' && !showCommentsEmpty && unreadCount > 0 && (
          <button
            type="button"
            onClick={() => void handleMarkAllRead()}
            disabled={markingRead}
            className="liquid-glass-pill inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium text-[var(--text-primary)] transition hover:bg-white/[0.14] disabled:opacity-50"
          >
            <CheckCheck className="h-4 w-4" />
            {markingRead ? 'Đang đánh dấu…' : 'Đánh dấu đã đọc'}
          </button>
        )}
      </div>

      {/* Liquid Glass Segmented Tabs */}
      <div className="mt-5 inline-flex max-w-full rounded-full sm:mt-6 border border-white/10 bg-white/[0.04] p-1">
        <button
          type="button"
          onClick={() => setTab('comments')}
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[13px] font-medium transition sm:gap-2 sm:px-4 sm:text-sm ${
            tab === 'comments'
              ? 'bg-white/[0.14] text-white'
              : 'text-white/65 hover:text-white'
          }`}
        >
          <MessageSquare className="size-3.5 shrink-0" />
          Bình luận
          {unreadCount > 0 && (
            <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white">
              {unreadCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab('movies')}
          aria-label="Phim mới cập nhật"
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[13px] font-medium transition sm:gap-2 sm:px-4 sm:text-sm ${
            tab === 'movies'
              ? 'bg-white/[0.14] text-white'
              : 'text-white/65 hover:text-white'
          }`}
        >
          <Sparkles className="size-3.5 shrink-0" />
          <span className="min-[360px]:hidden">Phim mới</span>
          <span className="hidden min-[360px]:inline">Phim mới cập nhật</span>
          {latestMovies.length > 0 && (
            <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] tabular-nums text-white/80">
              {latestMovies.length}
            </span>
          )}
        </button>
      </div>

      <div className="mt-7">
        {tab === 'comments' ? (
          showCommentsEmpty ? (
            <EmptyState
              icon={<Bell className="h-6 w-6" />}
              title="Chưa có thông báo bình luận"
              description="Đăng nhập bằng Google để nhận thông báo trực tuyến khi có người trả lời hoặc thích bình luận của bạn."
            />
          ) : loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="skeleton-shimmer h-20 rounded-2xl border border-white/10"
                />
              ))}
            </div>
          ) : notifications.length === 0 ? (
            <EmptyState
              icon={<Bell className="h-6 w-6" />}
              title="Hộp thông báo trống"
              description="Khi ai đó trả lời hoặc thích bình luận của bạn, thông báo sẽ hiện ngay tại đây."
            />
          ) : (
            <ul data-motion-group="panel" className="space-y-3">
              {notifications.map((n) => (
                <li key={n.id}>
                  <Link
                    to={`/phim/${n.movieSlug}`}
                    className="liquid-glass-card flex items-start gap-4 rounded-2xl p-4 transition hover:border-[var(--accent)]/50"
                  >
                    <span className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/5 text-[var(--accent)]">
                      <Bell className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {n.kind === 'reply'
                            ? 'Trả lời mới'
                            : n.kind === 'like'
                              ? 'Lượt thích mới'
                              : 'Nhắc đến bạn'}
                        </span>
                        {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" />}
                        <span className="ml-auto shrink-0 text-xs text-[var(--text-muted)]">
                          {new Date(n.createdAt).toLocaleString('vi-VN')}
                        </span>
                      </span>
                      <span className="mt-1 block truncate text-sm text-[var(--text-muted)]">{n.message}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )
        ) : loadingMovies ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="skeleton-shimmer h-20 rounded-2xl border border-white/10"
              />
            ))}
          </div>
        ) : latestMovies.length === 0 ? (
          <EmptyState
            icon={<Film className="h-6 w-6" />}
            title="Chưa tải được phim mới"
            description="Vui lòng thử lại sau ít phút."
          />
        ) : (
          <ul data-motion-group="panel" className="space-y-3">
            {latestMovies.map((m) => {
              const isTracked = trackedSlugs.has(m.slug);
              return (
                <li key={m.slug}>
                  <Link
                    to={`/phim/${m.slug}`}
                    className="liquid-glass-card flex items-center gap-4 rounded-2xl p-3.5 transition hover:border-[var(--accent)]/50"
                  >
                    <CatalogPosterThumbnail src={m.posterUrl || m.thumbUrl} lang={m.lang}
                      episodeCurrent={m.episodeCurrent} movieType={m.movieType} className="w-12" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-white">
                          {m.name}
                        </span>
                        {isTracked && (
                          <span className="rounded-full bg-[var(--accent)]/20 px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-bright)]">
                            Đang theo dõi
                          </span>
                        )}
                      </div>
                      {m.originName && (
                        <p className="mt-0.5 truncate text-xs text-white/55">{m.originName}</p>
                      )}
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-white/60">
                        {m.quality && <span>{m.quality}</span>}
                        {m.year != null && <span className="tabular-nums">· {m.year}</span>}
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
