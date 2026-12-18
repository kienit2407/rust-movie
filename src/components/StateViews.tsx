import type { JSX, ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Info, RotateCw, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { detectAudioBadge, detectAudioBadges } from '../utils/format';

/* ---------------------------------- AudioBadge ---------------------------------- */

const BADGE_COLORS: Record<string, string> = {
  PD: '#2b3040',
  TM: '#164e36',
  LT: '#1b3566',
};

interface AudioBadgeProps {
  lang: string;
  serverName?: string | null;
  episodeCurrent?: string | number | null;
}

export function AudioBadge({ lang, serverName, episodeCurrent }: AudioBadgeProps): JSX.Element {
  // Khi có server đang phát thì server quyết định (1 chip); không thì hiện
  // tất cả chip mà bộ phim hỗ trợ (vd "Vietsub + Lồng Tiếng" → 2 chip).
  const badges = serverName
    ? [detectAudioBadge(lang, serverName)]
    : detectAudioBadges(lang);
  const rawEp = episodeCurrent != null ? String(episodeCurrent).trim() : "";
  // Đồng nhất định dạng số tập xuyên suốt app: "Tập 01", không lúc "Tập 1".
  const epDisplay =
    rawEp && /^\d+$/.test(rawEp)
      ? `Tập ${rawEp.padStart(2, "0")}`
      : rawEp;
  // Không hiện chip tên server nếu nó trùng nhãn audio — kể cả khi tên server
  // là "Vietsub" còn nhãn là "Phụ đề" (cùng một khái niệm, tránh hiện 2 chip).
  const serverIsRedundant =
    !!serverName &&
    (badges.some((b) => b.label.toLowerCase() === serverName.trim().toLowerCase()) ||
      badges.some((b) => b.code === detectAudioBadge("", serverName).code));

  return (
    <span className="inline-flex flex-col items-start gap-1.5 align-middle">
      {badges.map((badge) => (
        <span
          key={badge.code}
          className="rounded px-2.5 py-1 text-[11px] font-semibold leading-none text-white/95"
          style={{ backgroundColor: BADGE_COLORS[badge.code] ?? '#2b3040' }}
        >
          {badge.label}
        </span>
      ))}
      {serverName && !serverIsRedundant ? (
        <span className="rounded bg-white/8 px-2.5 py-1 text-[11px] leading-none text-[var(--text-secondary)]">
          {serverName}
        </span>
      ) : null}
      {epDisplay ? (
        <span className="rounded bg-white/8 px-2.5 py-1 text-[11px] font-medium leading-none tabular-nums text-[var(--text-primary)]">
          {epDisplay}
        </span>
      ) : null}
    </span>
  );
}

/* ---------------------------------- EmptyState ---------------------------------- */

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, actionLabel, onAction, action }: EmptyStateProps): JSX.Element {
  return (
    <div className="flex min-h-[240px] flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/5 text-[var(--text-muted)]">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-[var(--text-primary)]">{title}</h3>
      {description ? (
        <p className="max-w-sm text-sm leading-relaxed text-[var(--text-muted)]">{description}</p>
      ) : null}
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="mt-2 rounded-full border border-[var(--border-subtle)] bg-white/5 px-4 py-2 text-sm font-medium text-[var(--text-primary)] transition hover:bg-white/10"
        >
          {actionLabel}
        </button>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

/* ---------------------------------- ErrorState ---------------------------------- */

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry: () => void;
}

export function ErrorState({ title, message, onRetry }: ErrorStateProps): JSX.Element {
  return (
    <div
      role="alert"
      className="mx-auto flex w-full max-w-md flex-col items-center gap-3 rounded-2xl bg-[var(--bg-elevated)] p-8 text-center shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8)] ring-1 ring-white/[0.08]"
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-soft)]">
        <AlertTriangle size={20} className="text-[var(--accent-bright)]" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title ?? 'Có lỗi xảy ra'}</h3>
      <p className="text-sm leading-relaxed text-[var(--text-muted)]">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-2 flex items-center gap-2 rounded-md bg-white px-5 py-2.5 text-sm font-bold text-black transition-transform duration-200 ease-[var(--ease-cinema)] hover:scale-[1.03] active:scale-[0.97]"
      >
        <RotateCw size={14} aria-hidden="true" />
        Thử lại
      </button>
    </div>
  );
}

/* --------------------------------- ToastContainer --------------------------------- */

const TOAST_TONES: Record<
  "info" | "success" | "error" | "warning",
  { icon: JSX.Element; ring: string; iconColor: string }
> = {
  info: {
    icon: <Info size={16} aria-hidden />,
    ring: "ring-white/10",
    iconColor: "text-sky-300",
  },
  success: {
    icon: <CheckCircle2 size={16} aria-hidden />,
    ring: "ring-emerald-400/25",
    iconColor: "text-emerald-400",
  },
  error: {
    icon: <AlertTriangle size={16} aria-hidden />,
    ring: "ring-red-400/30",
    iconColor: "text-red-400",
  },
  warning: {
    icon: <AlertTriangle size={16} aria-hidden />,
    ring: "ring-amber-400/30",
    iconColor: "text-amber-300",
  },
};

export function ToastContainer(): JSX.Element {
  const { toast, closeToast } = useApp();

  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-[60] flex flex-col items-end gap-2">
      <AnimatePresence>
        {toast ? (
          <motion.div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex max-w-sm items-start gap-2.5 rounded-xl bg-[var(--bg-surface)] px-4 py-3 text-sm text-[var(--text-primary)] shadow-2xl ring-1 ${TOAST_TONES[toast.tone].ring}`}
            initial={{ opacity: 0, y: 24, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          >
            <span className={`mt-0.5 shrink-0 ${TOAST_TONES[toast.tone].iconColor}`}>
              {TOAST_TONES[toast.tone].icon}
            </span>
            <span className="min-w-0 flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={closeToast}
              aria-label="Đóng thông báo"
              className="-mr-1 shrink-0 rounded-md p-0.5 text-[var(--text-muted)] transition hover:text-white"
            >
              <X size={14} aria-hidden />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}