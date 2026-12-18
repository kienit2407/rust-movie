// Global error boundary: any runtime crash (missing API field, bad render)
// shows a dark recovery screen instead of a white page.

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RotateCw, Home } from 'lucide-react';

interface Props {
  children: ReactNode;
  /** Optional label so we know which region crashed (dev aid). */
  region?: string;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Keep a console trail for debugging without crashing further.
    console.error(`[ErrorBoundary${this.props.region ? `:${this.props.region}` : ''}]`, error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleHome = () => {
    this.setState({ error: null });
    window.location.hash = '#/';
  };

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div
        role="alert"
        className="flex min-h-[60vh] w-full flex-col items-center justify-center gap-4 px-6 py-16 text-center"
      >
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-soft)]">
          <RotateCw size={22} className="text-[var(--accent-bright)]" aria-hidden />
        </div>
        <h2 className="text-lg font-bold text-[var(--text-primary)]">Đã có lỗi xảy ra</h2>
        <p className="max-w-md text-sm leading-relaxed text-[var(--text-muted)]">
          Ứng dụng gặp sự cố khi hiển thị phần này. Dữ liệu của anh vẫn được lưu — hãy thử tải lại.
        </p>
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={this.handleReload}
            className="inline-flex items-center gap-2 rounded-md bg-white px-5 py-2.5 text-sm font-bold text-black transition-transform duration-200 ease-[var(--ease-cinema)] hover:scale-[1.03] active:scale-[0.97]"
          >
            <RotateCw size={14} aria-hidden /> Tải lại trang
          </button>
          <button
            type="button"
            onClick={this.handleHome}
            className="inline-flex items-center gap-2 rounded-md bg-white/[0.1] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/[0.18]"
          >
            <Home size={14} aria-hidden /> Về trang chủ
          </button>
        </div>
      </div>
    );
  }
}