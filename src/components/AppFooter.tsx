import { useEffect, useState, type JSX } from 'react';
import { getVersion } from '@tauri-apps/api/app';
import { version as packageVersion } from '../../package.json';
import { Mail } from './Icon';
import { useApp } from '../context/AppContext';
import { GlassSelect } from './GlassSelect';
import { SUPPORTED_LOCALES, useI18n, type LocaleCode } from '../i18n';
import { FEEDBACK_EMAIL, isTauriRuntime, openExternalUrl, openFeedbackGmail } from '../services/tauriApi';

import { ChristmasLights } from './ChristmasAtmosphere';

const GITHUB_URL = 'https://github.com/kienit2407/rust-movie';
declare const __RUST_MOVIE_BUILD__: { label: string } | null;

/**
 * Static cinematic footer at the end of the scroll content — no fixed bar,
 * no fixed overlays eating the viewing area.
 */
export default function AppFooter({ christmas = false }: { christmas?: boolean }): JSX.Element {
  const { locale, setLocale, t } = useI18n();
  const { showToast } = useApp();
  const [version, setVersion] = useState(packageVersion);
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let current = true;
    void getVersion().then((installed) => {
      if (current && installed) setVersion(installed);
    }).catch(() => undefined);
    return () => { current = false; };
  }, []);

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

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)]">
          <p>© {new Date().getFullYear()} Rust Movie · GPL-3.0 · Dữ liệu phim thuộc bản quyền các nhà phân phối.</p>
          <p data-current-version className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.06] px-2 py-1 text-[var(--text-primary)]"
            title={isTauriRuntime() ? undefined : __RUST_MOVIE_BUILD__?.label}>
            <span>{t("footerCurrentVersion")}</span><strong className="font-semibold tabular-nums" translate="no">v{version}</strong>
          </p>
        </div>
      </div>
    </footer>
  );
}