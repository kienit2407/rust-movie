import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { fetchNotifications, isSupabaseConfigured, markNotificationsRead } from '../services/supabaseService';
import type { CommentNotification } from '../types/movie';
import { EmptyState } from '../components/StateViews';

export default function NotificationsPage() {
  const { user } = useApp();
  const [notifications, setNotifications] = useState<CommentNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [markingRead, setMarkingRead] = useState(false);

  const load = useCallback(async () => {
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
    void load();
  }, [load]);

  const unreadCount = notifications.filter((n) => !n.read).length;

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

  const showEmpty = !user || !isSupabaseConfigured;

  return (
    <div className="pt-6 max-w-[920px] mx-auto px-8 pb-16">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--fg-strong)]">Thông báo</h1>
          <p className="mt-1 text-sm text-[var(--fg-muted)]">
            Bình luận mới và hoạt động liên quan đến phim bạn theo dõi.
          </p>
        </div>
        {!showEmpty && unreadCount > 0 && (
          <button
            type="button"
            onClick={() => void handleMarkAllRead()}
            disabled={markingRead}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2 text-sm font-medium text-[var(--fg-strong)] transition hover:border-[var(--copper)]/60 disabled:opacity-50"
          >
            <CheckCheck className="h-4 w-4" />
            {markingRead ? 'Đang đánh dấu…' : 'Đánh dấu đã đọc'}
          </button>
        )}
      </div>

      <div className="mt-8">
        {showEmpty ? (
          <EmptyState
            icon={<Bell className="h-6 w-6" />}
            title="Chưa có thông báo"
            description="Thông báo bình luận sẽ xuất hiện ở đây khi bạn đăng nhập bằng Google và bật thông báo cho bộ phim bạn theo dõi."
          />
        ) : loading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-20 animate-pulse rounded-2xl border border-white/10 bg-[var(--bg-surface)]"
              />
            ))}
          </div>
        ) : notifications.length === 0 ? (
          <EmptyState
            icon={<Bell className="h-6 w-6" />}
            title="Hộp thông báo trống"
            description="Khi ai đó bình luận về phim bạn theo dõi, thông báo sẽ xuất hiện tại đây."
          />
        ) : (
          <ul className="space-y-3">
            {notifications.map((n) => (
              <li key={n.id}>
                <Link
                  to={`/phim/${n.movieSlug}`}
                  className="flex items-start gap-4 rounded-2xl border border-white/10 bg-[var(--bg-surface)] p-4 transition hover:border-[var(--copper)]/50"
                >
                  <span className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/5 text-[var(--copper)]">
                    <Bell className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-[var(--fg-strong)]">
                        {n.kind === 'reply'
                          ? 'Trả lời mới'
                          : n.kind === 'like'
                            ? 'Lượt thích mới'
                            : 'Nhắc đến bạn'}
                      </span>
                      {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--copper)]" />}
                      <span className="ml-auto shrink-0 text-xs text-[var(--fg-muted)]">
                        {new Date(n.createdAt).toLocaleString('vi-VN')}
                      </span>
                    </span>
                    <span className="mt-1 block truncate text-sm text-[var(--fg-muted)]">{n.message}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}