'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Info, X, Loader2 } from 'lucide-react';

/* ---------- Toast System ---------- */
interface ToastItem {
  id: number;
  type: 'success' | 'error' | 'info' | 'warning';
  message: string;
}

const ToastContext = createContext<{ push: (type: ToastItem['type'], message: string) => void }>({
  push: () => {},
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const push = useCallback((type: ToastItem['type'], message: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  return (
    <ToastContext.Provider value={{ push }}>
      {children}
      <div className="fixed bottom-20 md:bottom-5 right-4 sm:right-5 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100%-2rem)] sm:w-full pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto animate-step-in flex items-start gap-3 rounded-2xl border bg-white/95 dark:bg-[#0D1730]/95 backdrop-blur-md border-slate-200/90 dark:border-slate-700/80 shadow-elevated p-3.5 text-xs sm:text-sm"
          >
            {t.type === 'success' && <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600 shrink-0 mt-0.5" />}
            {t.type === 'error' && <XCircle className="w-4 h-4 sm:w-5 sm:h-5 text-rose-600 shrink-0 mt-0.5" />}
            {t.type === 'warning' && <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 text-amber-500 shrink-0 mt-0.5" />}
            {t.type === 'info' && <Info className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600 shrink-0 mt-0.5" />}
            <span className="flex-1 text-slate-700 dark:text-slate-200 leading-snug font-medium">{t.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

/* ---------- Core Enterprise UI Components ---------- */
export function Card({
  children,
  className = '',
  padding = 'p-5',
}: {
  children: React.ReactNode;
  className?: string;
  padding?: string;
}) {
  return (
    <div
      className={`rounded-2xl bg-white dark:bg-[#0C162E] border border-slate-200/75 dark:border-slate-800/90 shadow-[0_2px_12px_-4px_rgba(11,31,59,0.05)] transition-all duration-200 ${padding} ${className}`}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between pb-4 mb-5 border-b border-slate-200/75 dark:border-slate-800/90">
      <div className="min-w-0">
        {eyebrow && (
          <div className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-indigo-600 dark:text-sky-400 mb-0.5">
            {eyebrow}
          </div>
        )}
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0B1F3B] dark:text-white leading-tight">
          {title}
        </h1>
        {description && (
          <p className="text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 mt-1 max-w-2xl leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  subtext,
  icon,
  accent = 'navy',
  pills,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  icon: React.ReactNode;
  accent?: 'navy' | 'indigo' | 'blue' | 'emerald' | 'amber' | 'rose';
  pills?: { label: string; tone?: 'neutral' | 'emerald' | 'amber' | 'rose' | 'indigo' | 'blue' }[];
}) {
  const accentMap = {
    navy: 'bg-[#0B1F3B]/[0.07] text-[#0B1F3B] dark:bg-sky-500/15 dark:text-sky-300',
    indigo: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/80 dark:text-indigo-300',
    blue: 'bg-blue-50 text-blue-600 dark:bg-blue-950/80 dark:text-blue-300',
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/80 dark:text-emerald-300',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950/80 dark:text-amber-300',
    rose: 'bg-rose-50 text-rose-600 dark:bg-rose-950/80 dark:text-rose-300',
  };

  const pillTone = {
    neutral: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    emerald: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
    amber: 'bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300',
    rose: 'bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300',
    indigo: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300',
    blue: 'bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300',
  };

  return (
    <div className="group rounded-2xl bg-white dark:bg-[#0C162E] border border-slate-200/75 dark:border-slate-800/90 p-4 sm:p-5 shadow-[0_2px_12px_-4px_rgba(11,31,59,0.05)] hover:shadow-[0_12px_28px_-12px_rgba(11,31,59,0.14)] hover:-translate-y-0.5 hover:border-indigo-300/80 dark:hover:border-indigo-700/70 transition-all duration-200">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</div>
          <div className="mt-1.5 text-2xl sm:text-[28px] font-bold tracking-tight tabular-nums text-[#0B1F3B] dark:text-white leading-none">
            {value}
          </div>
          {subtext && !pills && (
            <div className="mt-2 text-[11.5px] text-slate-500 dark:text-slate-400 leading-snug">{subtext}</div>
          )}
        </div>
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${accentMap[accent]}`}>
          {icon}
        </div>
      </div>

      {pills && pills.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80">
          {pills.map((p) => (
            <span
              key={p.label}
              className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold tabular-nums ${pillTone[p.tone || 'neutral']}`}
            >
              {p.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function StatusBadge({ status }: { status?: string | null }) {
  const s = (status || 'unknown').toLowerCase();
  const styles: Record<string, string> = {
    active: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    approved: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    completed: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    published: 'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
    graded: 'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
    competent: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    online: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    normal: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    ongoing: 'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
    in_progress: 'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
    in_review: 'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
    submitted: 'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
    submitted_for_validation: 'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
    pending: 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    pending_verification: 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    revision_required: 'bg-orange-50 text-orange-700 border-orange-200/80 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800',
    warning_1: 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    warning_2: 'bg-orange-50 text-orange-700 border-orange-200/80 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800',
    warning_3: 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
    escalated: 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
    rejected: 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
    suspended: 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
    locked: 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
    terminated: 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
    disconnected: 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
    inactive: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    draft: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    expired: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  };

  const labels: Record<string, string> = {
    active: 'Aktif',
    pending_verification: 'Belum Verifikasi',
    inactive: 'Nonaktif',
    suspended: 'Ditangguhkan',
    locked: 'Terkunci',
    published: 'Dipublikasi',
    ongoing: 'Berlangsung',
    in_progress: 'Berlangsung',
    completed: 'Selesai',
    submitted: 'Terkumpul',
    auto_submitted: 'Auto-Submit',
    graded: 'Dinilai',
    pending: 'Menunggu',
    in_review: 'Ditinjau',
    approved: 'Disetujui',
    rejected: 'Ditolak',
    revision_required: 'Perlu Revisi',
    submitted_for_validation: 'Menunggu Validasi',
    competent: 'Kompeten',
    not_yet_competent: 'Belum Kompeten',
    needs_review: 'Perlu Tinjauan',
    normal: 'Normal',
    warning_1: 'Peringatan 1',
    warning_2: 'Peringatan 2',
    warning_3: 'Peringatan 3',
    escalated: 'Dieskalasi',
    terminated: 'Dihentikan',
    online: 'Online',
    disconnected: 'Terputus',
    reconnected: 'Tersambung Ulang',
    expired: 'Kedaluwarsa',
    exhausted: 'Kuota Habis',
    draft: 'Draf',
    closed: 'Ditutup',
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
        styles[s] || 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300'
      }`}
    >
      {labels[s] || status}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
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
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#050E24]/60 backdrop-blur-[3px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidth} max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-[#0C162E] border border-slate-200/90 dark:border-slate-700 shadow-elevated animate-step-in overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200/80 dark:border-slate-800">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#0B1F3B] dark:text-white">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Tutup modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 sm:p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function LoadingScreen({ label = 'Memuat...' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className="min-h-[300px] flex items-center justify-center animate-page-in"
    >
      <div className="relative w-14 h-14 flex items-center justify-center">
        <div className="absolute -inset-2 rounded-full bg-indigo-500/10 dark:bg-sky-400/10 blur-lg animate-ring-pulse" />
        <svg viewBox="0 0 64 64" className="absolute inset-0 w-full h-full animate-[orbitSpin_1s_linear_infinite]" aria-hidden="true">
          <defs>
            <linearGradient id="seaqilSpinnerOuter" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0B1F3B" stopOpacity="0.1" />
              <stop offset="60%" stopColor="#4F46E5" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="1" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="26" fill="none" stroke="currentColor" className="text-slate-200/70 dark:text-slate-800" strokeWidth="3" />
          <circle cx="32" cy="32" r="26" fill="none" stroke="url(#seaqilSpinnerOuter)" strokeWidth="3.4" strokeLinecap="round" strokeDasharray="72 164" />
        </svg>
        <svg viewBox="0 0 64 64" className="absolute inset-0 w-full h-full animate-[orbitSpinReverse_1.5s_linear_infinite]" aria-hidden="true">
          <circle cx="32" cy="32" r="17" fill="none" stroke="#34D399" strokeOpacity="0.85" strokeWidth="2.4" strokeLinecap="round" strokeDasharray="34 108" />
        </svg>
        <span className="w-2 h-2 rounded-full bg-indigo-600 dark:bg-sky-300 animate-pulse" />
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-4">
      <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 flex items-center justify-center mb-3">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-[#0B1F3B] dark:text-white">{title}</h3>
      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/* ---------- Enterprise Form Primitives & Confirm Dialog ---------- */
export const inputClass =
  'w-full h-10 px-3.5 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-slate-50/70 dark:bg-[#091229] text-[13px] text-[#0B1F3B] dark:text-white placeholder:text-slate-400 focus:outline-none focus:bg-white dark:focus:bg-[#0E1A36] focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 transition-all duration-200';

export const textareaClass =
  'w-full p-3.5 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-slate-50/70 dark:bg-[#091229] text-[13px] text-[#0B1F3B] dark:text-white placeholder:text-slate-400 focus:outline-none focus:bg-white dark:focus:bg-[#0E1A36] focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 transition-all duration-200 leading-relaxed';

export function FormField({
  label,
  required,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-[11.5px] font-semibold text-slate-700 dark:text-slate-300">
          {label}
          {required && <span className="text-rose-500 ml-0.5">*</span>}
        </label>
        {hint && <span className="text-[10.5px] text-slate-400">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

export function ToggleSwitch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (val: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full text-left flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-[#091229] px-3.5 py-2.5 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors"
    >
      <div className="min-w-0">
        <div className="text-xs font-semibold text-[#0B1F3B] dark:text-white">{label}</div>
        {description && <div className="text-[11px] text-slate-400">{description}</div>}
      </div>
      <span
        className={`w-11 h-6 rounded-full p-0.5 flex items-center shrink-0 transition-colors duration-200 ${
          checked ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
        }`}
      >
        <span
          className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Ya, Lanjutkan',
  danger = true,
  loading = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-md">
      <div className="space-y-5">
        <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">{message}</p>
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`h-9 px-4 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 ${
              danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-[#0B1F3B] hover:bg-[#153173]'
            }`}
          >
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
