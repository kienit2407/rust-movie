import type { JSX } from 'react';
import { Copy, Mail } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SUPPORTED_LOCALES, useI18n, type LocaleCode } from '../i18n';
import { FEEDBACK_EMAIL, openExternalUrl, openFeedbackGmail } from '../services/tauriApi';

const GITHUB_URL = 'https://github.com/kienit2407/rust-movie';

function ShortcutHint({ keys, label }: { keys: string; label: string }): JSX.Element {
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap">
      <kbd className="rounded border border-[var(--border-subtle)] bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-primary)]">
        {keys}
      </kbd>
      <span className="text-[var(--text-muted)]">{label}</span>
    </span>
  );
}

export default function AppFooter(): JSX.Element {
  const { locale, setLocale } = useI18n();
  const { showToast } = useApp();

  return (
    <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-void)]/60">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 text-xs">
        {/* Left: brand + license + attribution */}
        <div className="flex items-center gap-2.5">
          <img src="/app-icon.png" alt="" width={24} height={24} className="rounded-md" />
          <span className="font-medium text-[var(--text-primary)]">Rust Movie v1.0.0</span>
          <span className="rounded-full border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
            GPL-3.0
          </span>
          <span className="hidden text-[var(--text-muted)] sm:inline">· KKPhim</span>
        </div>

        {/* Center: desktop shortcut hints */}
        <div className="hidden items-center gap-4 text-[11px] lg:flex">
          <ShortcutHint keys="⌘K" label="Tìm kiếm" />
          <ShortcutHint keys="Space" label="Phát/Tạm dừng" />
          <ShortcutHint keys="F" label="Toàn màn hình" />
        </div>

        {/* Right: language, GitHub, feedback */}
        <div className="flex items-center gap-3">
          <label className="sr-only" htmlFor="footer-lang">
            Ngôn ngữ
          </label>
          <select
            id="footer-lang"
            value={locale}
            onChange={(e) => setLocale(e.target.value as LocaleCode)}
            className="rounded-lg border border-[var(--border-subtle)] bg-transparent px-2 py-1 text-[11px] text-[var(--text-primary)] outline-none transition hover:bg-white/5"
          >
            {SUPPORTED_LOCALES.map((code) => (
              <option key={code.code} value={code.code}>
                {code.code.toUpperCase()}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void openExternalUrl(GITHUB_URL)}
            className="rounded-lg px-2 py-1 text-[11px] text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
          >
            GitHub
          </button>

          <button
            type="button"
            title={`Gửi góp ý qua Gmail tới ${FEEDBACK_EMAIL}`}
            onClick={() => void openFeedbackGmail()}
            className="flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/5 px-3 py-1.5 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-white/10"
          >
            <Mail size={13} aria-hidden="true" />
            Đóng góp ý kiến
          </button>

          <button
            type="button"
            title={`Sao chép ${FEEDBACK_EMAIL}`}
            aria-label="Sao chép email góp ý"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(FEEDBACK_EMAIL);
                showToast(`Đã sao chép ${FEEDBACK_EMAIL}`);
              } catch {
                showToast('Không sao chép được email.', 'error');
              }
            }}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-white/5 text-[var(--text-muted)] transition hover:bg-white/10 hover:text-[var(--text-primary)] sm:h-7 sm:w-7"
          >
            <Copy size={12} aria-hidden="true" />
          </button>
        </div>
      </div>
    </footer>
  );
}