import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Database,
  ExternalLink,
  Github,
  Globe,
  History,
  LogIn,
  LogOut,
  Mail,
  MonitorPlay,
  Search,
  Trash2,
} from '../components/Icon';
import { useAppVersion } from '../hooks/useAppVersion';
import { useApp } from '../context/AppContext';
import { normalizePlaybackSeekSeconds, PLAYBACK_SEEK_STEPS } from '../utils/playbackSeek';
import { MobileBackButton } from '../components/MobileBackButton';
import { GlassSelect } from '../components/GlassSelect';
import { SUPPORTED_LOCALES, useI18n } from '../i18n';
import {
  clearApiCache,
  FEEDBACK_EMAIL,
  FEEDBACK_MAILTO,
  getStorageStats,
  isTauriRuntime,
  openExternalUrl,
  openFeedbackGmail,
} from '../services/tauriApi';
import type { StorageStats } from '../types/movie';
import { formatBytes } from '../utils/format';

const QUALITY_OPTIONS = ['auto', '1080p', '720p', '480p'] as const;
const SPEED_OPTIONS = ['0.75x', '1x', '1.25x', '1.5x'] as const;

function Section({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="liquid-glass-card rounded-3xl">
      <header className="flex items-center gap-2 border-b border-white/10 px-4 py-3 sm:px-6 sm:py-4">
        <span className="text-[var(--accent)]">{icon}</span>
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h2>
      </header>
      <div className="px-4 py-4 sm:px-6 sm:py-5">{children}</div>
    </section>
  );
}

function Row({ label, hint, control }: { label: string; hint: string; control: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-3 sm:gap-6 sm:py-3.5 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="text-sm font-medium text-[var(--text-primary)]">{label}</p>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{hint}</p>
      </div>
      <div className="max-w-[48%] shrink-0 break-words">{control}</div>
    </div>
  );
}

function Toggle({ checked, label, onChange }: { checked: boolean; label: string; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="flex h-11 w-11 items-center rounded-full sm:[@media(pointer:fine)]:h-8"
    >
      <span aria-hidden="true" className={`relative h-6 w-11 rounded-full transition-colors ${checked ? 'bg-[var(--accent)]' : 'bg-white/10'}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${checked ? 'translate-x-5' : 'translate-x-0'} left-0.5`} />
      </span>
    </button>
  );
}

function PlaybackSelect({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
}) {
  const selected = options.includes(value) ? value : options[0];
  const currentLabel = selected === "auto" ? "Tự động" : selected;
  return (
    <GlassSelect
      ariaLabel={`${label}: ${currentLabel}`}
      value={selected}
      options={options.map((option) => ({ value: option, label: option === "auto" ? "Tự động" : option }))}
      onChange={onChange}
      className="w-28 max-w-full [&>button]:h-11 [&>button]:w-full [&>button]:px-2.5 sm:[@media(pointer:fine)]:[&>button]:h-10"
    />
  );
}

export default function SettingsPage() {
  const version = useAppVersion();
  const {
    user,
    signInWithGoogle,
    signOut,
    settings,
    updateSettings,
    favorites,
    watchHistory,
    clearWatchHistory,
    libraryEpoch,
    favoritesStatus,
    watchHistoryStatus,
    clearSearchHistory,
    platform,
    showToast,
  } = useApp();
  const { t, setLocale } = useI18n();

  const [stats, setStats] = useState<StorageStats | null>(null);
  const [confirmHistoryEpoch, setConfirmHistoryEpoch] = useState<number | null>(null);
  const confirmClearHistory = confirmHistoryEpoch === libraryEpoch;

  useEffect(() => {
    let active = true;
    const refresh = () => void getStorageStats().then((s) => {
      if (active) setStats(s);
    }).catch(() => { if (active) setStats(null); });
    refresh();
    // The web cache expires in memory even while the settings page is open.
    const timer = !isTauriRuntime() ? window.setInterval(refresh, 5000) : undefined;
    return () => {
      active = false;
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, []);

  async function handleClearApiCache() {
    try {
      await clearApiCache();
      setStats(await getStorageStats());
      showToast('Đã xóa cache API');
    } catch {
      showToast('Không thể cập nhật bộ đệm. Vui lòng thử lại.');
    }
  }

  async function handleClearWatchHistory() {
    if (!confirmClearHistory) {
      setConfirmHistoryEpoch(libraryEpoch);
      return;
    }
    if (await clearWatchHistory()) {
      setConfirmHistoryEpoch(null);
      showToast('Đã xóa lịch sử xem');
    }
  }

  return (
    <div data-motion-group="panel" className="mx-auto max-w-[980px] space-y-6 mobile-page-gutter pb-20 sm:px-6 sm:pb-16 pt-24 lg:px-8">
      <div className="flex items-center gap-3">
        <MobileBackButton />
        <div>
          <h1 className="text-2xl font-semibold text-[var(--text-primary)]">{t("desktopSettings")}</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{t("desktopSettingsSubtitle")}</p>
        </div>
      </div>

      {/* Section 1 — Ngôn ngữ */}
      <Section title={t("desktopLanguage")} icon={<Globe className="h-4 w-4" />}>
        <div data-motion-group="compact" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {SUPPORTED_LOCALES.map((l) => {
            const active = l.code === settings.language;
            return (
              <button
                key={l.code}
                type="button"
                onClick={() => {
                  setLocale(l.code);
                  void updateSettings({ language: l.code });
                }}
                className={`min-h-11 rounded-xl border px-2 py-2 text-sm sm:px-3 sm:py-2.5 transition ${
                  active
                    ? 'border-[var(--accent)] ring-1 ring-[var(--accent)] text-[var(--text-primary)] bg-white/5'
                    : 'border-white/10 text-[var(--text-secondary)] hover:border-white/25 hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="flex items-center justify-center gap-1.5">
                  {active && <Check className="h-3.5 w-3.5 text-[var(--accent)]" />}
                  {l.label}
                </span>
              </button>
            );
          })}
        </div>
      </Section>

      {/* Section 2 — Trình phát video */}
      <Section title={t("desktopPlayback")} icon={<MonitorPlay className="h-4 w-4" />}>
        <div data-motion-group="compact" className="divide-y divide-white/5">
          <Row
            label="Tự động chuyển tập"
            hint="Tự sang tập kế tiếp khi xem xong."
            control={
              <Toggle
                checked={Boolean(settings.autoNextEpisode)}
                label="Tự động chuyển tập"
                onChange={(v) => void updateSettings({ autoNextEpisode: v })}
              />
            }
          />
          <Row
            label="Chất lượng mặc định"
            hint="Chỉ áp dụng cho nguồn HLS có nhiều độ phân giải."
            control={
              <PlaybackSelect
                label="Chất lượng mặc định"
                value={settings.defaultQuality ?? 'auto'}
                options={QUALITY_OPTIONS}
                onChange={(v) => void updateSettings({ defaultQuality: v })}
              />
            }
          />
          <Row
            label="Tốc độ phát mặc định"
            hint="Tốc độ khi phát bằng trình phát RustMovie."
            control={
              <PlaybackSelect
                label="Tốc độ phát mặc định"
                value={`${settings.playbackSpeed}x`}
                options={SPEED_OPTIONS}
                onChange={(v) => void updateSettings({ playbackSpeed: parseFloat(v) })}
              />
            }
          />
          <Row
            label="Bước tua"
            hint="Dùng cho phím mũi tên, J/L và chạm hai lần lên video."
            control={
              <PlaybackSelect
                label="Bước tua"
                value={`${settings.playbackSeekSeconds} giây`}
                options={PLAYBACK_SEEK_STEPS.map((seconds) => `${seconds} giây`)}
                onChange={(v) => updateSettings({ playbackSeekSeconds: normalizePlaybackSeekSeconds(Number.parseInt(v, 10)) })}
              />
            }
          />
        </div>
      </Section>

      {/* Section 3 — Bộ nhớ & Cache */}
      <Section title={t("desktopStorage")} icon={<Database className="h-4 w-4" />}>
        <div data-motion-group="compact" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div data-glass-tile className="rounded-xl border border-white/10 bg-[var(--bg-elevated)] p-4">
            <p className="text-lg font-semibold tabular-nums text-[var(--text-primary)]">
              {stats ? formatBytes(stats.dbSizeBytes) : '—'}
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">{isTauriRuntime() ? 'SQLite DB' : 'Dữ liệu trình duyệt (ước tính)'}</p>
          </div>
          <div data-glass-tile className="rounded-xl border border-white/10 bg-[var(--bg-elevated)] p-4">
            <p className="text-lg font-semibold tabular-nums text-[var(--text-primary)]">
              {stats ? stats.memoryCacheEntries.toLocaleString('vi-VN') : '—'}
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">Mục trong memory cache</p>
          </div>
          <div data-glass-tile className="rounded-xl border border-white/10 bg-[var(--bg-elevated)] p-4">
            <p className="text-lg font-semibold tabular-nums text-[var(--text-primary)]">{favoritesStatus === 'ready' ? favorites.length : '—'}</p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">{user ? 'Phim yêu thích (tài khoản)' : 'Phim yêu thích'}</p>
          </div>
          <div data-glass-tile className="rounded-xl border border-white/10 bg-[var(--bg-elevated)] p-4">
            <p className="text-lg font-semibold tabular-nums text-[var(--text-primary)]">{watchHistoryStatus === 'ready' ? watchHistory.length : '—'}</p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">{user ? 'Lượt đã xem (tài khoản)' : 'Lượt đã xem'}</p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => void handleClearApiCache()}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 min-h-11 px-3 py-2 text-sm font-medium sm:[@media(pointer:fine)]:min-h-9 sm:px-4 text-[var(--text-primary)] transition hover:border-[var(--accent)]/60"
          >
            <Trash2 className="h-4 w-4" />
            Xóa cache API
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                await clearSearchHistory();
                setStats(await getStorageStats());
                showToast('Đã xóa lịch sử tìm kiếm');
              } catch {
                showToast('Không thể xóa lịch sử tìm kiếm. Vui lòng thử lại.');
              }
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 min-h-11 px-3 py-2 text-sm font-medium sm:[@media(pointer:fine)]:min-h-9 sm:px-4 text-[var(--text-primary)] transition hover:border-[var(--accent)]/60"
          >
            <Search className="h-4 w-4" />
            Xóa lịch sử tìm kiếm
          </button>
          <button
            type="button"
            onClick={() => void handleClearWatchHistory()}
            onBlur={() => setConfirmHistoryEpoch(null)}
            className={`inline-flex items-center gap-2 rounded-xl border min-h-11 px-3 py-2 text-sm font-medium sm:[@media(pointer:fine)]:min-h-9 sm:px-4 transition ${
              confirmClearHistory
                ? 'border-red-500/50 bg-red-500/10 text-red-400'
                : 'border-white/15 text-[var(--text-primary)] hover:border-red-500/50'
            }`}
          >
            {confirmClearHistory ? <AlertTriangle className="h-4 w-4" /> : <History className="h-4 w-4" />}
            {confirmClearHistory ? 'Xác nhận xóa?' : 'Xóa lịch sử xem'}
          </button>
        </div>
      </Section>

      {/* Section 4 — Tài khoản */}
      <Section title={t("desktopAccount")} icon={<LogIn className="h-4 w-4" />}>
        <div data-motion-group="compact" className="divide-y divide-white/5">
          <Row
            label="Trạng thái"
            hint={user ? 'Đã đăng nhập bằng Google.' : 'Chưa đăng nhập — dữ liệu lưu cục bộ.'}
            control={
              <span className="text-sm text-[var(--text-primary)]">{user ? user.email : 'Khách'}</span>
            }
          />
          <Row
            label="Đổi tài khoản"
            hint="Thêm hoặc chuyển sang tài khoản Google khác."
            control={
              <button
                type="button"
                onClick={() => void signInWithGoogle(true).catch(() => showToast("Đăng nhập Google thất bại. Vui lòng thử lại.", "error"))}
                className="rounded-xl border border-white/15 min-h-11 px-3 py-2 text-sm font-medium sm:[@media(pointer:fine)]:min-h-9 sm:px-4 text-[var(--text-primary)] transition hover:border-[var(--accent)]/60"
              >
                {t("desktopSwitchAccount")}
              </button>
            }
          />
          {user && (
            <Row
              label="Đăng xuất"
              hint="Đăng xuất khỏi tài khoản Google trên thiết bị này."
              control={
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="inline-flex items-center gap-2 rounded-xl border border-red-500/30 min-h-11 px-3 py-2 text-sm font-medium sm:[@media(pointer:fine)]:min-h-9 sm:px-4 text-red-400 transition hover:bg-red-500/10"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              }
            />
          )}
        </div>
      </Section>

      {/* Section 5 — Đóng góp ý kiến & Thông tin ứng dụng */}
      <section data-glass-tile className="rounded-2xl border border-[var(--accent)]/30 bg-[var(--bg-elevated)] p-4 sm:p-6">
        <div className="flex items-start gap-4">
          <img src="/app-icon.png" alt="Rust Movie" className="size-9 shrink-0 rounded-xl sm:size-12" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">Rust Movie v{version}</h2>
              <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                GNU GPL-3.0 · Open Source
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {[platform.os, platform.arch].filter(Boolean).join(" · ")}
            </p>
            <p className="mt-3 text-sm text-[var(--text-secondary)] [overflow-wrap:anywhere]">
              Gặp lỗi hay có ý tưởng? Gửi đánh giá trực tiếp đến{' '}
              <span className="font-medium text-[var(--text-primary)]">trungkien24072005@gmail.com</span>.
            </p>
            <div className="mt-4 flex flex-wrap gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => void openFeedbackGmail()}
                className="cta-copper inline-flex items-center gap-2 rounded-full min-h-11 px-3 py-2 text-sm font-semibold sm:[@media(pointer:fine)]:min-h-9 sm:px-5 transition hover:brightness-110"
              >
                <Mail className="h-4 w-4" />
                Gửi qua Gmail Web
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(FEEDBACK_EMAIL);
                    showToast(`Đã sao chép ${FEEDBACK_EMAIL}`);
                  } catch {
                    showToast('Không sao chép được địa chỉ email.', 'error');
                  }
                }}
                className="inline-flex items-center gap-2 rounded-full border border-white/15 min-h-11 px-3 py-2 text-sm font-medium sm:[@media(pointer:fine)]:min-h-9 sm:px-4 text-[var(--text-primary)] transition hover:border-[var(--accent)]/60"
              >
                <Copy className="h-4 w-4" />
                Sao chép email
              </button>
              <button
                type="button"
                onClick={() => void openExternalUrl(FEEDBACK_MAILTO)}
                className="inline-flex items-center gap-2 rounded-full border border-white/15 min-h-11 px-3 py-2 text-sm font-medium sm:[@media(pointer:fine)]:min-h-9 sm:px-4 text-[var(--text-secondary)] transition hover:border-white/30 hover:text-[var(--text-primary)]"
              >
                <Mail className="h-4 w-4" />
                Mở ứng dụng Mail
              </button>
              <button
                type="button"
                onClick={() => void openExternalUrl('https://github.com/kienit2407/rust-movie')}
                className="inline-flex items-center gap-2 rounded-full border border-white/15 min-h-11 px-3 py-2 text-sm font-medium sm:[@media(pointer:fine)]:min-h-9 sm:px-4 text-[var(--text-primary)] transition hover:border-[var(--accent)]/60"
              >
                <Github className="h-4 w-4" />
                GitHub Repo
                <ExternalLink className="h-3 w-3 opacity-60" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}