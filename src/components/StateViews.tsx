import type { JSX, ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, RotateCw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { detectAudioBadge } from '../utils/format';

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
  const badge = detectAudioBadge(lang, serverName ?? undefined);
  const rawEp = episodeCurrent != null ? String(episodeCurrent).trim() : "";
  const epDisplay = rawEp && /^\d+$/.test(rawEp) ? `Tập ${rawEp}` : rawEp;

  return (
    <span className="inline-flex items-center gap-1.5 align-middle">
      <span
        className="rounded px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white/95"
        style={{ backgroundColor: BADGE_COLORS[badge.code] ?? '#2b3040' }}
      >
        {badge.label}
      </span>
      {serverName ? (
        <span className="rounded bg-white/8 px-1.5 py-0.5 text-[11px] leading-none text-[var(--text-secondary)]">
          {serverName}
        </span>
      ) : null}
      {epDisplay ? (
        <span className="rounded bg-white/8 px-1.5 py-0.5 text-[11px] font-medium leading-none tabular-nums text-[var(--text-primary)]">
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
      className="mx-auto flex w-full max-w-md flex-col items-center gap-3 rounded-2xl border border-red-500/20 bg-red-500/5 p-6 text-center"
    >
      <AlertTriangle size={22} className="text-red-400" aria-hidden="true" />
      <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title ?? 'Có lỗi xảy ra'}</h3>
      <p className="text-sm leading-relaxed text-[var(--text-muted)]">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-1 flex items-center gap-2 rounded-full bg-[#b87333] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#c98241] active:scale-[0.98]"
      >
        <RotateCw size={14} aria-hidden="true" />
        Thử lại
      </button>
    </div>
  );
}

/* --------------------------------- ToastContainer --------------------------------- */

export function ToastContainer(): JSX.Element {
  const { toast } = useApp();

  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-[60] flex flex-col items-end gap-2">
      <AnimatePresence>
        {toast ? (
          <motion.div
            key={toast.id}
            role="status"
            className="pointer-events-auto max-w-sm rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-sm text-[var(--text-primary)] shadow-2xl"
            initial={{ opacity: 0, y: 24, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          >
            {toast.message}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}