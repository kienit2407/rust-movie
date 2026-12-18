import type { JSX } from 'react';
import { Mail } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SUPPORTED_LOCALES, useI18n, type LocaleCode } from '../i18n';
import { FEEDBACK_EMAIL, openExternalUrl, openFeedbackGmail } from '../services/tauriApi';

const GITHUB_URL = 'https://github.com/kienit2407/rust-movie';

/**
 * Static cinematic footer at the end of the scroll content — no fixed bar,
 * no version/license chrome eating the viewing area.
 */
export default function AppFooter(): JSX.Element {
  const { locale, setLocale } = useI18n();
  const { showToast } = useApp();

  return (
    <footer className="mt-16 border-t border-white/[0.06] bg-[var(--bg-void)]">
      <div className="mx-auto flex max-w-[1680px] flex-col gap-5 px-5 py-10 sm:px-8 lg:px-10">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
          <div className="flex items-center gap-2.5">
            <img src="/app-icon.png" alt="" width={22} height={22} className="rounded-md opacity-80" />
            <span className="font-display text-sm font-semibold text-[var(--text-primary)]">Rust Movie</span>
            <span className="text-xs text-[var(--text-muted)]">·KKPhim</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <label className="sr-only" htmlFor="footer-lang">
              Ngôn ngữ
            </label>
            <select
              id="footer-lang"
              value={locale}
              onChange={(e) => setLocale(e.target.value as LocaleCode)}
              className="rounded-md bg-transparent px-1.5 py-1 text-xs text-[var(--text-secondary)] outline-none transition hover:text-[var(--text-primary)]"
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
              className="text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
            >
              GitHub
            </button>

            <button
              type="button"
              title={`Gửi góp ý qua Gmail tới ${FEEDBACK_EMAIL}`}
              onClick={() => void openFeedbackGmail()}
              className="inline-flex items-center gap-1.5 text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
            >
              <Mail size={13} aria-hidden="true" />
              Góp ý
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
              className="max-w-full truncate text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
            >
              {FEEDBACK_EMAIL}
            </button>
          </div>
        </div>

        <p className="text-[11px] text-[var(--text-muted)]">
          © {new Date().getFullYear()} Rust Movie · GPL-3.0 · Dữ liệu phim thuộc bản quyền các nhà phân phối.
        </p>
      </div>
    </footer>
  );
}