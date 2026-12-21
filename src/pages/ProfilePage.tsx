import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, Heart, History, LogIn, LogOut, Settings, UserRound } from '../components/Icon';
import { useApp } from '../context/AppContext';
import { isSupabaseConfigured, updateProfile, uploadProfileImage } from '../services/supabaseService';
import { EmptyState } from '../components/StateViews';
import { MobileBackButton } from '../components/MobileBackButton';

export default function ProfilePage() {
  const {
    user,
    profile,
    setAuthModalOpen,
    signInWithGoogle,
    signOut,
    refreshProfile,
    favorites,
    watchHistory,
    showToast,
  } = useApp();

  const [displayName, setDisplayName] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [uploading, setUploading] = useState<'avatar' | 'cover' | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const coverUrl = profile?.coverUrl ?? null;
  const avatarUrl = profile?.avatarUrl ?? user?.avatarUrl ?? null;

  async function handleSaveName() {
    if (!user) return;
    const name = displayName.trim();
    if (!name) return;
    setSavingName(true);
    try {
      await updateProfile(user.id, { displayName: name });
      await refreshProfile();
      showToast('Đã cập nhật tên hiển thị');
    } catch {
      showToast('Cập nhật tên thất bại', 'error');
    } finally {
      setSavingName(false);
    }
  }

  async function handleUploadImage(kind: 'avatar' | 'cover', file: File) {
    if (!user) return;
    setUploading(kind);
    try {
      await uploadProfileImage(kind === 'avatar' ? 'avatars' : 'covers', user.id, file);
      await refreshProfile();
      showToast(kind === 'avatar' ? 'Đã cập nhật ảnh đại diện' : 'Đã cập nhật ảnh bìa');
    } catch {
      showToast('Tải ảnh lên thất bại', 'error');
    } finally {
      setUploading(null);
    }
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-[1040px] mobile-page-gutter sm:px-6 pb-16 pt-24 lg:px-8">
        <div className="liquid-glass-card rounded-3xl p-10 text-center">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-white/5 text-[var(--text-muted)]">
            <UserRound className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-semibold text-[var(--text-primary)]">Bạn đang ở chế độ khách</h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-muted)]">
            Đăng nhập bằng Google để đồng bộ yêu thích, lịch sử xem và nhận thông báo khi có bình luận mới.
          </p>
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="cta-copper mt-5 inline-flex min-h-11 items-center gap-2 rounded-full px-4 py-2 sm:mt-6 sm:px-6 sm:py-2.5 text-sm font-semibold transition hover:brightness-110"
          >
            <LogIn className="h-4 w-4" />
            Đăng nhập với Google
          </button>
        </div>

        <div data-motion-group="panel" className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Link
            to="/yeu-thich"
            className="liquid-glass-card group rounded-2xl p-5 transition hover:border-[var(--accent)]/50"
          >
            <Heart className="h-5 w-5 text-[var(--accent)]" />
            <p className="mt-3 text-lg font-semibold tabular-nums text-[var(--text-primary)]">{favorites.length}</p>
            <p className="text-sm text-[var(--text-muted)]">Yêu thích</p>
          </Link>
          <Link
            to="/lich-su"
            className="liquid-glass-card group rounded-2xl p-5 transition hover:border-[var(--accent)]/50"
          >
            <History className="h-5 w-5 text-[var(--accent)]" />
            <p className="mt-3 text-lg font-semibold tabular-nums text-[var(--text-primary)]">{watchHistory.length}</p>
            <p className="text-sm text-[var(--text-muted)]">Lịch sử xem</p>
          </Link>
          <Link
            to="/cai-dat"
            className="liquid-glass-card group rounded-2xl p-5 transition hover:border-[var(--accent)]/50"
          >
            <Settings className="h-5 w-5 text-[var(--accent)]" />
            <p className="mt-3 text-lg font-semibold text-[var(--text-primary)]">Cài đặt</p>
            <p className="text-sm text-[var(--text-muted)]">Ngôn ngữ, trình phát, cache</p>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1040px] mobile-page-gutter sm:px-6 pb-16 pt-24 lg:px-8">
      {/* Cover banner */}
      <div className="relative">
        <MobileBackButton />
        <div className="h-48 rounded-2xl bg-gradient-to-r from-[var(--bg-surface)] to-[var(--bg-elevated)] bg-cover bg-center border border-white/10 overflow-hidden">
          {coverUrl && <img src={coverUrl} alt="Ảnh bìa" className="h-full w-full object-cover" />}
        </div>
        {isSupabaseConfigured && (
          <>
            <input
              ref={coverInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUploadImage('cover', file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => coverInputRef.current?.click()}
              disabled={uploading !== null}
              className="absolute right-4 top-4 inline-flex items-center gap-2 rounded-lg border border-white/15 bg-black/40 px-3 py-1.5 text-xs font-medium text-white backdrop-blur transition hover:bg-black/60 disabled:opacity-50"
            >
              <Camera className="h-3.5 w-3.5" />
              {uploading === 'cover' ? 'Đang tải…' : 'Đổi ảnh bìa'}
            </button>
          </>
        )}
      </div>

      {/* Avatar overlapping the cover */}
      <div data-motion-item className="-mt-12 pl-8">
        <div className="relative inline-block">
          <div className="w-24 h-24 rounded-full border-4 border-[var(--bg-base)] bg-[var(--bg-surface)] overflow-hidden">
            {avatarUrl ? (
              <img src={avatarUrl} alt="Ảnh đại diện" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                <UserRound className="h-10 w-10" />
              </div>
            )}
          </div>
          {isSupabaseConfigured && (
            <>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleUploadImage('avatar', file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                disabled={uploading !== null}
                title="Đổi ảnh đại diện"
                className="absolute bottom-1 right-1 flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-[var(--bg-elevated)] text-[var(--text-muted)] transition hover:text-[var(--text-primary)] disabled:opacity-50"
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Identity + display name */}
      <div data-motion-group="panel" className="mt-4">
        <h1 className="text-2xl font-semibold text-[var(--text-primary)]">
          {profile?.displayName || user.displayName || user.email || 'Thành viên'}
        </h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">{user.email}</p>

        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center">
          <span data-christmas-input="compact" className="w-full min-w-0 sm:w-72">
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder={profile?.displayName || user.displayName || 'Tên hiển thị mới'}
            className="w-full rounded-xl border border-white/10 bg-[var(--bg-surface)] px-4 py-2 text-sm text-[var(--text-primary)] outline-none transition focus:border-[var(--accent)]"
          />
          </span>
          <button
            type="button"
            onClick={() => void handleSaveName()}
            disabled={savingName || !displayName.trim()}
            className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white transition hover:brightness-110 disabled:opacity-50"
          >
            {savingName ? 'Đang lưu…' : 'Lưu tên'}
          </button>
        </div>
      </div>

      {/* Stats row */}
      <div data-motion-group="panel" className="mt-8 flex gap-4">
        <div className="liquid-glass-card flex-1 rounded-2xl p-5">
          <p className="text-2xl font-semibold tabular-nums text-[var(--text-primary)]">{favorites.length}</p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">Phim yêu thích</p>
        </div>
        <div className="liquid-glass-card flex-1 rounded-2xl p-5">
          <p className="text-2xl font-semibold tabular-nums text-[var(--text-primary)]">{watchHistory.length}</p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">Lượt đã xem</p>
        </div>
      </div>

      {/* Account actions */}
      <div data-motion-item className="liquid-glass-card mt-6 rounded-2xl p-5">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Tài khoản</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void signInWithGoogle(true).catch(() => showToast("Đăng nhập Google thất bại. Vui lòng thử lại.", "error"))}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2 text-sm font-medium text-[var(--text-primary)] transition hover:border-[var(--accent)]/60"
          >
            <LogIn className="h-4 w-4" />
            Thêm / đổi tài khoản Google
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-2 rounded-xl border border-red-500/30 px-4 py-2 text-sm font-medium text-red-400 transition hover:bg-red-500/10"
          >
            <LogOut className="h-4 w-4" />
            Đăng xuất
          </button>
        </div>
      </div>

      {!isSupabaseConfigured && (
        <div className="mt-6">
          <EmptyState
            icon={<UserRound className="h-6 w-6" />}
            title="Chưa cấu hình Supabase"
            description="Đồng bộ ảnh bìa, ảnh đại diện và hồ sơ sẽ hoạt động khi Supabase được cấu hình."
          />
        </div>
      )}
    </div>
  );
}