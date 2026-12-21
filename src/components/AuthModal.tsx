import { useCallback, useEffect, useRef, useState, type JSX } from 'react';
import { createPortal } from 'react-dom';
import { CloudOff, Loader2, X } from './Icon';
import { useApp } from '../context/AppContext';
import { isSupabaseConfigured } from '../services/supabaseService';
import '../styles/shared-overlay-motion.css';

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
  const [signingIn, setSigningIn] = useState(false);
  const busy = authLoading || signingIn;
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const close = useCallback(() => {
    setAuthModalOpen(false);
    setError(null);
  }, [setAuthModalOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (authModalOpen && !dialog.open) dialog.showModal();
    if (!authModalOpen && dialog.open) dialog.close();
  }, [authModalOpen]);

  const handleGoogleSignIn = async (forceAccountPicker: boolean): Promise<void> => {
    setError(null);
    setSigningIn(true);
    try {
      if (await signInWithGoogle(forceAccountPicker)) close();
    } catch (e) {
      if (dialogRef.current?.open) setError(e instanceof Error ? e.message : 'Đăng nhập Google thất bại. Vui lòng thử lại.');
    } finally {
      setSigningIn(false);
    }
  };

  const savedAccounts = settings.savedAccounts;

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-label="Đăng nhập Rust Movie"
      data-native-overlay="auth"
      className="m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-4 text-inherit backdrop:bg-black/70 backdrop:backdrop-blur-sm"
      onCancel={(event) => { event.preventDefault(); close(); }}
      onClose={() => { if (!dialogRef.current?.open) close(); }}
      onClick={(event) => { if (event.currentTarget === event.target) close(); }}
    >
      <div
        data-native-overlay-panel
        className="liquid-glass mx-auto w-full max-w-sm max-h-[calc(100dvh-32px)] overflow-y-auto overscroll-contain rounded-3xl p-4 sm:p-6"
      >
            <button
              type="button"
              onClick={close}
              aria-label="Đóng"
              className="absolute right-2 top-2 grid size-11 place-items-center rounded-lg sm:right-4 sm:top-4 sm:[@media(pointer:fine)]:size-9 text-[var(--text-muted)] transition-colors hover:bg-white/5 hover:text-[var(--text-primary)]"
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
              disabled={busy}
              onClick={() => void handleGoogleSignIn(false)}
              className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-white px-3 py-2 sm:mt-5 sm:gap-3 sm:px-4 sm:py-3 text-sm font-semibold text-[#1f1f1f] shadow-lg shadow-black/30 transition hover:bg-neutral-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {busy ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <GoogleLogo />}
              <span>{busy ? 'Đang đăng nhập…' : 'Tiếp tục với Google'}</span>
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
                      disabled={busy}
                      onClick={() => void handleGoogleSignIn(false)}
                      className="flex min-h-11 items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-white/5 px-3 py-1.5 sm:[@media(pointer:fine)]:min-h-8 text-xs text-[var(--text-primary)] transition hover:bg-white/10 disabled:opacity-60"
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
                    disabled={busy}
                    onClick={() => void handleGoogleSignIn(true)}
                    className="rounded-full border border-dashed border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-muted)] transition hover:bg-white/5 hover:text-[var(--text-primary)] disabled:opacity-60"
                  >
                    Thêm tài khoản khác
                  </button>
                </div>
              </div>
            ) : null}
      </div>
    </dialog>,
    document.body,
  );
}
