import { useCallback, useEffect, useState, type JSX } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CloudOff, Loader2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isSupabaseConfigured } from '../services/supabaseService';

function GoogleLogo(): JSX.Element {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"
      />
      <path
        fill="#FF3D00"
        d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"
      />
    </svg>
  );
}

export default function AuthModal(): JSX.Element | null {
  const { authModalOpen, setAuthModalOpen, authLoading, signInWithGoogle, settings } = useApp();
  const [error, setError] = useState<string | null>(null);

  const close = useCallback(() => {
    setAuthModalOpen(false);
    setError(null);
  }, [setAuthModalOpen]);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authModalOpen, close]);

  const handleGoogleSignIn = async (forceAccountPicker: boolean): Promise<void> => {
    setError(null);
    try {
      await signInWithGoogle(forceAccountPicker);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Đăng nhập Google thất bại. Vui lòng thử lại.');
    }
  };

  const savedAccounts = settings.savedAccounts;

  return (
    <AnimatePresence>
      {authModalOpen ? (
        <motion.div
          key="auth-backdrop"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={close}
        >
          <motion.div
            key="auth-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Đăng nhập Rust Movie"
            className="w-full max-w-sm rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl"
            initial={{ opacity: 0, scale: 0.92, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={close}
              aria-label="Đóng"
              className="absolute right-4 top-4 rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-white/5 hover:text-[var(--text-primary)]"
            >
              <X size={16} />
            </button>

            <div className="flex flex-col items-center text-center">
              <img src="/app-icon.png" alt="" width={36} height={36} className="rounded-xl" />
              <h2 className="mt-3 text-lg font-semibold text-[var(--text-primary)]">Rust Movie</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
                Đăng nhập để đồng bộ đám mây: Yêu thích, Tiến độ xem và Bình luận của bạn trên mọi thiết bị.
              </p>
            </div>

            {!isSupabaseConfigured ? (
              <div className="mt-5 flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-void)]/60 p-3.5">
                <CloudOff size={18} className="mt-0.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                <p className="text-left text-xs leading-relaxed text-[var(--text-muted)]">
                  Chưa cấu hình Supabase — app đang chạy ở chế độ khách (SQLite cục bộ), mọi tính năng vẫn hoạt
                  bình thường. Để bật đồng bộ đám mây, mở{' '}
                  <code className="rounded bg-white/10 px-1 py-0.5 font-mono">.env.example</code> và điền thông tin,
                  hoặc xem phần Cài đặt.
                </p>
              </div>
            ) : null}

            <button
              type="button"
              disabled={authLoading}
              onClick={() => void handleGoogleSignIn(false)}
              className="mt-5 flex w-full items-center justify-center gap-3 rounded-full bg-white px-4 py-3 text-sm font-semibold text-[#1f1f1f] shadow-lg shadow-black/30 transition hover:bg-neutral-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {authLoading ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <GoogleLogo />}
              <span>{authLoading ? 'Đang đăng nhập…' : 'Tiếp tục với Google'}</span>
            </button>

            {error ? (
              <p role="alert" className="mt-3 text-center text-xs text-red-400">
                {error}
              </p>
            ) : null}

            {savedAccounts.length > 0 ? (
              <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
                <p className="mb-2 text-center text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
                  Tài khoản đã lưu
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {savedAccounts.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      disabled={authLoading}
                      onClick={() => void handleGoogleSignIn(false)}
                      className="flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-white/5 px-3 py-1.5 text-xs text-[var(--text-primary)] transition hover:bg-white/10 disabled:opacity-60"
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600/80 text-[10px] font-bold text-white"
                      >
                        {acc.email.charAt(0).toUpperCase()}
                      </span>
                      {acc.email}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={() => void handleGoogleSignIn(true)}
                    className="rounded-full border border-dashed border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-muted)] transition hover:bg-white/5 hover:text-[var(--text-primary)] disabled:opacity-60"
                  >
                    Thêm tài khoản khác
                  </button>
                </div>
              </div>
            ) : null}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}