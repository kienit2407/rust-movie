import type { JSX } from 'react';
import { Mail } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { GlassSelect } from './GlassSelect';
import { SUPPORTED_LOCALES, useI18n, type LocaleCode } from '../i18n';
import { FEEDBACK_EMAIL, openExternalUrl, openFeedbackGmail } from '../services/tauriApi';

import { ChristmasLights } from './ChristmasAtmosphere';

const GITHUB_URL = 'https://github.com/kienit2407/rust-movie';

/**
 * Static cinematic footer at the end of the scroll content — no fixed bar,
 * no version/license chrome eating the viewing area.
 */
export default function AppFooter({ christmas = false }: { christmas?: boolean }): JSX.Element {
  const { locale, setLocale } = useI18n();
  const { showToast } = useApp();

  return (
    <footer className="relative isolate mt-16 border-t border-white/[0.06] bg-[var(--bg-void)]" data-christmas-footer={christmas || undefined}>
      {christmas && <ChristmasLights placement="footer" />}
      <div className="mx-auto flex max-w-[1680px] flex-col gap-4 px-5 pt-6 pb-20 sm:px-8 md:gap-5 md:py-10 lg:px-10">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
          <div className="flex items-center gap-2.5">
            <img src="/app-icon.png" alt="" width={22} height={22} className="rounded-md opacity-80" />
            <span className="font-display text-sm font-semibold text-[var(--text-primary)]">Rust Movie</span>
            <span className="text-xs text-[var(--text-muted)]">·KKPhim</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0 text-xs md:gap-x-4 md:gap-y-2">
            <GlassSelect
              value={locale}
              ariaLabel={`Ngôn ngữ: ${locale.toUpperCase()}`}
              options={SUPPORTED_LOCALES.map(({ code }) => ({ value: code, label: code.toUpperCase() }))}
              onChange={(value) => setLocale(value as LocaleCode)}
              className="[&>button]:h-11 [&>button]:rounded-md [&>button]:px-2 [&>button]:text-xs md:[@media(pointer:fine)]:[&>button]:h-8"
            />

            <button
              type="button"
              onClick={() => void openExternalUrl(GITHUB_URL)}
              className="min-h-11 min-w-11 md:[@media(pointer:fine)]:min-h-0 md:[@media(pointer:fine)]:min-w-0 text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
            >
              GitHub
            </button>

            <button
              type="button"
              title={`Gửi góp ý qua Gmail tới ${FEEDBACK_EMAIL}`}
              onClick={() => void openFeedbackGmail()}
              className="inline-flex min-h-11 items-center gap-1.5 md:[@media(pointer:fine)]:min-h-0 text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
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
              className="min-h-11 max-w-full truncate md:[@media(pointer:fine)]:min-h-0 text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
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