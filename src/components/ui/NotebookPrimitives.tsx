import React, { useEffect } from 'react';
import { AlertTriangle, ExternalLink, X } from 'lucide-react';
import { safeExternalUrl } from '../../lib/validators';

type AccentTone = 'yellow' | 'pink' | 'blue' | 'green';

const STICKY_BG: Record<AccentTone, string> = {
  yellow: 'bg-[#FFE45C]',
  pink: 'bg-[#FFB8C8]',
  blue: 'bg-[#A9D8FF]',
  green: 'bg-[#B9E8A9]',
};

/**
 * Notebook-style handwritten section heading on a pastel sticky-note label.
 * Preserves authentic pastel note contrast in both Light Notebook and Dark Graphite modes.
 */
export function StickyHeading({
  children,
  color = 'yellow',
  className = '',
  tilt = '',
}: {
  children: React.ReactNode;
  color?: AccentTone;
  className?: string;
  tilt?: string;
}) {
  return (
    <div className={`inline-flex items-center ${className}`}>
      <h2
        className={`nb-sticky-tag font-marker inline-flex items-center px-2.5 py-0.5 text-[15px] leading-snug font-normal text-[#171717] ${STICKY_BG[color]} ${tilt}`}
      >
        {children}
      </h2>
    </div>
  );
}

/**
 * Compact semantic status tag with consistent pastel notebook accents
 * and strong contrast across both Light Paper and Dark Graphite themes.
 */
export function StatusTag({
  children,
  tone = 'neutral',
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'accent' | 'info' | 'success' | 'danger';
}) {
  const styles: Record<string, string> = {
    neutral:
      'bg-[#F3F2EC] text-[#323232] border border-[#D6D5CE] dark:bg-[#2A2B2F] dark:text-[#E7E4DC] dark:border-[#494A50]',
    accent:
      'bg-[#FFE45C] text-[#171717] font-semibold border border-[#252525]/25 dark:bg-[#FFE45C] dark:text-[#171717] dark:border-[#111214]',
    info:
      'bg-[#A9D8FF]/70 text-[#171717] font-medium border border-[#252525]/20 dark:bg-[#A9D8FF]/20 dark:text-[#A9D8FF] dark:border-[#A9D8FF]/35',
    success:
      'bg-[#B9E8A9]/75 text-[#171717] font-medium border border-[#252525]/20 dark:bg-[#B9E8A9]/20 dark:text-[#B9E8A9] dark:border-[#B9E8A9]/35',
    danger:
      'bg-[#FFB8C8]/80 text-[#171717] font-semibold border border-[#252525]/25 dark:bg-[#FFB8C8]/22 dark:text-[#FFB8C8] dark:border-[#FFB8C8]/40',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs leading-5 whitespace-nowrap ${styles[tone]}`}
    >
      {children}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  accentColor = 'yellow',
  maxWidth = 'max-w-2xl',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  accentColor?: AccentTone;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 dark:bg-black/75 backdrop-blur-[2px] p-4 overflow-y-auto"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidth} bg-[#FAFAF6] dark:bg-[#18191C] border-[1.5px] border-[#252525] dark:border-[#55545A] shadow-[4px_4px_0_#252525] dark:shadow-[4px_4px_0_#070809] rounded-xl my-auto max-h-[90vh] flex flex-col overflow-hidden`}
      >
        <div className="flex items-center justify-between gap-4 px-6 py-4 bg-white dark:bg-[#202124] border-b border-[#E5E4DC] dark:border-[#34353A]">
          <StickyHeading color={accentColor}>{title}</StickyHeading>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[#525252] dark:text-[#B8B5AC] hover:text-[#171717] dark:hover:text-[#F5F2E9] hover:bg-[#F3F2EC] dark:hover:bg-[#2A2B2F] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm Delete',
  loading = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  loading?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} accentColor="pink" maxWidth="max-w-md">
      <div className="space-y-5">
        <div className="flex items-start gap-3 bg-[#FFB8C8]/25 dark:bg-[#FFB8C8]/12 p-4 rounded-lg border border-[#FFB8C8] dark:border-[#FFB8C8]/35">
          <AlertTriangle className="w-5 h-5 text-[#991B1B] dark:text-[#FFB8C8] shrink-0 mt-0.5" />
          <p className="text-sm text-[#171717] dark:text-[#F5F2E9] leading-relaxed">{message}</p>
        </div>
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="nb-btn px-4 py-2 bg-white dark:bg-[#2A2B2F] text-sm text-[#171717] dark:text-[#F5F2E9] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="nb-btn px-4 py-2 bg-[#FFB8C8] border-[#252525] dark:border-[#55545A] text-[#171717] text-sm font-semibold hover:bg-[#FCA5B8] cursor-pointer"
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}) {
  return (
    <div className="bg-white dark:bg-[#202124] border border-dashed border-[#A8A69E] dark:border-[#55545A] rounded-xl p-8 text-center">
      <h3 className="text-base font-semibold text-[#171717] dark:text-[#F5F2E9] mb-1.5">{title}</h3>
      <p className="text-sm text-[#525252] dark:text-[#B8B5AC] max-w-md mx-auto mb-5 leading-relaxed">{description}</p>
      {(actionLabel || secondaryLabel) && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="nb-btn-primary px-4 py-2 text-sm cursor-pointer"
            >
              {actionLabel}
            </button>
          )}
          {secondaryLabel && onSecondary && (
            <button
              type="button"
              onClick={onSecondary}
              className="nb-btn px-4 py-2 bg-white dark:bg-[#2A2B2F] text-sm text-[#171717] dark:text-[#F5F2E9] cursor-pointer"
            >
              {secondaryLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function SafeLink({
  href,
  label,
  className = '',
}: {
  href: string;
  label?: string;
  className?: string;
}) {
  const safe = safeExternalUrl(href);
  if (!safe) return <span className="text-[#8E8C84] dark:text-[#6E6D75]">—</span>;
  const display = label || safe.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
  return (
    <a
      href={safe}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center gap-1 text-[#1D4ED8] dark:text-[#A9D8FF] hover:underline underline-offset-2 transition-colors ${className}`}
    >
      <span className="truncate max-w-[220px]">{display}</span>
      <ExternalLink className="w-3 h-3 shrink-0 opacity-75" />
    </a>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && parsed.error) {
        readable = `${parsed.error} (${parsed.operationType || 'db'} on ${parsed.path || 'workspace'})`;
      }
    } catch {
      // plain string
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#FAFAF6] dark:bg-[#111214]">
          <div className="nb-card max-w-lg w-full p-6 space-y-4">
            <StickyHeading color="pink">Something went wrong</StickyHeading>
            <p className="text-sm text-[#525252] dark:text-[#B8B5AC] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="nb-btn-primary px-4 py-2 text-sm cursor-pointer"
            >
              Reload Workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
