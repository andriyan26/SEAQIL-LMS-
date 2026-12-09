'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  WifiOff,
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
  Info,
  StopCircle,
  Search,
  Clock,
  Monitor,
  ChevronDown,
  ChevronUp,
  Flag,
  Check,
  Loader2,
  X,
} from 'lucide-react';
import { apiFetch, formatDateTime, formatTimer } from '@/lib/api';
import {
  Card,
  EmptyState,
  FormField,
  LoadingScreen,
  Modal,
  PageHeader,
  StatCard,
  StatusBadge,
  textareaClass,
  useToast,
} from '@/components/ui';
import { ApiError } from '@/types';

const EVENT_LABELS: Record<string, { label: string; tone: string }> = {
  SESSION_STARTED: { label: 'Mulai Ujian', tone: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300' },
  SESSION_SUBMITTED: { label: 'Ujian Dikumpulkan', tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
  VISIBILITY_HIDDEN: { label: 'Pindah Tab', tone: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300' },
  VISIBILITY_VISIBLE: { label: 'Kembali ke Tab', tone: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
  WINDOW_BLUR: { label: 'Fokus Jendela Hilang', tone: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300' },
  WINDOW_FOCUS: { label: 'Fokus Kembali', tone: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
  FULLSCREEN_EXIT: { label: 'Keluar Layar Penuh', tone: 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300' },
  CONNECTION_LOST: { label: 'Koneksi Terputus', tone: 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300' },
  CONNECTION_RESTORED: { label: 'Tersambung Ulang', tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
  PROCTOR_ESCALATE: { label: 'Dieskalasi Pengawas', tone: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300' },
  PROCTOR_TERMINATE: { label: 'Dihentikan Pengawas', tone: 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300' },
  PROCTOR_CLEAR_FLAG: { label: 'Tanda Dibersihkan', tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
  ADMIN_ESCALATE: { label: 'Dieskalasi Admin', tone: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300' },
  ADMIN_TERMINATE: { label: 'Dihentikan Admin', tone: 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300' },
  ADMIN_CLEAR_FLAG: { label: 'Status Dinormalkan', tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
  PAGEHIDE: { label: 'Keluar Halaman', tone: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300' },
  TERMINATED: { label: 'Dihentikan (Gagal)', tone: 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300' },
  AUTOSAVE: { label: 'Autosave Jawaban', tone: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
};

function getEventMeta(eventType: string, severity?: string) {
  const key = (eventType || '').toUpperCase();
  if (EVENT_LABELS[key]) return EVENT_LABELS[key];
  const fallbackTone =
    severity === 'critical'
      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
      : severity === 'warning'
      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
  return { label: key.replace(/_/g, ' '), tone: fallbackTone };
}

export default function AdminLiveMonitoringPage() {
  const toast = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [filterMode, setFilterMode] = useState<'all' | 'active' | 'flagged'>('all');
  const [search, setSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [showTechNote, setShowTechNote] = useState(false);

  const [actionModal, setActionModal] = useState<{
    session: any;
    action: 'escalate' | 'terminate' | 'clear_flag';
  } | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const res = await apiFetch('/monitoring/live');
      setData(res.data);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
    if (!autoRefresh) return;
    const t = setInterval(() => load(true), 5000);
    return () => clearInterval(t);
  }, [load, autoRefresh]);

  const openActionModal = (session: any, action: 'escalate' | 'terminate' | 'clear_flag') => {
    setActionModal({ session, action });
    setActionReason(
      action === 'terminate'
        ? 'Indikasi pelanggaran berulang selama sesi ujian berlangsung.'
        : action === 'escalate'
        ? 'Perlu peninjauan lanjut oleh asesor/panitia pengawas.'
        : 'Tinjauan selesai — sesi dinyatakan normal.'
    );
  };

  const confirmAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal) return;
    setSubmitting(true);
    try {
      const res = await apiFetch(`/monitoring/sessions/${actionModal.session.id}/action`, {
        method: 'POST',
        body: {
          action: actionModal.action,
          reason: actionReason.trim() || `Tindakan pengawasan langsung: ${actionModal.action}`,
        },
      });
      toast.push('success', res.message || 'Tindakan pengawasan berhasil dicatat.');
      setActionModal(null);
      load();
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !data) return <LoadingScreen label="Menghubungkan ke Live Monitoring SEAQIL..." />;

  const sum = data?.summary || {};
  const allSessions = data?.sessions || [];
  const sessions = allSessions.filter((s: any) => {
    if (filterMode === 'active' && s.status !== 'in_progress') return false;
    if (filterMode === 'flagged' && !s.needs_review) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const hay = `${s.user?.name || ''} ${s.exam?.title || ''} ${s.exam?.code || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const allEvents = data?.recent_events || [];
  const visibleEvents = selectedUserId
    ? allEvents.filter((ev: any) => ev.user?.id === selectedUserId)
    : allEvents;
  const selectedParticipantName = selectedUserId
    ? allSessions.find((s: any) => s.user?.id === selectedUserId)?.user?.name
    : null;

  return (
    <div className="space-y-4 animate-page-in">
      <PageHeader
        eyebrow="Real-Time Proctoring"
        title="Live Exam Monitoring"
        description="Pantau sisa waktu server, koneksi, perpindahan tab, autosave, dan indikasi pelanggaran secara langsung."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              className={`inline-flex items-center gap-2 px-3 h-9 rounded-xl border text-xs font-semibold transition-colors ${
                autoRefresh
                  ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C162E] text-slate-500'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${autoRefresh ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'}`} />
              Auto 5d: {autoRefresh ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => load()}
              className="btn-sheen h-9 px-3.5 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Segarkan
            </button>
          </div>
        }
      />

      {/* 4 Core Monitoring KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StatCard label="Sesi Aktif" value={sum.active_count ?? 0} subtext="Sedang berlangsung" icon={<Activity className="w-5 h-5" />} accent="blue" />
        <StatCard label="Perlu Tinjauan" value={sum.flagged_count ?? 0} subtext="Peringatan / eskalasi" icon={<AlertTriangle className="w-5 h-5" />} accent="amber" />
        <StatCard label="Terputus" value={sum.disconnected_count ?? 0} subtext="Heartbeat > 90 detik" icon={<WifiOff className="w-5 h-5" />} accent="rose" />
        <StatCard label="Terkumpul" value={sum.submitted_count ?? 0} subtext="Submit / auto-submit" icon={<CheckCircle2 className="w-5 h-5" />} accent="emerald" />
      </div>

      {/* Compact Collapsible Browser Proctoring Scope Strip */}
      <div className="rounded-xl border border-blue-200/70 dark:border-blue-900/70 bg-blue-50/60 dark:bg-blue-950/30 px-3.5 py-2 text-xs text-blue-900 dark:text-blue-200">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Info className="w-3.5 h-3.5 shrink-0 text-blue-600 dark:text-sky-400" />
            <span className="truncate">
              <strong>Cakupan Pengawasan Browser:</strong> Mendeteksi perpindahan tab, fokus jendela, layar penuh, dan heartbeat koneksi.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowTechNote((v) => !v)}
            className="shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 dark:text-sky-300 hover:underline"
          >
            {showTechNote ? 'Tutup' : 'Detail'}
            {showTechNote ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
        {showTechNote && data?.technical_limitations && (
          <p className="mt-2 pt-2 border-t border-blue-200/70 dark:border-blue-900/60 text-[11.5px] leading-relaxed text-blue-800/90 dark:text-blue-200/90">
            {data.technical_limitations}
          </p>
        )}
      </div>

      {/* Main Responsive Split Workspace — Zero Horizontal Clipping */}
      <div className="grid xl:grid-cols-12 gap-5 items-start">
        <Card padding="p-0" className="xl:col-span-8 overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-[#0B1F3B] dark:text-white">Sesi Peserta</h2>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                {sessions.length}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:flex-none">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari peserta..."
                  className="w-full sm:w-44 h-8 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div className="flex gap-1 bg-slate-100/80 dark:bg-slate-800/70 p-0.5 rounded-lg">
                {[
                  ['all', 'Semua'],
                  ['active', 'Berlangsung'],
                  ['flagged', 'Tinjauan'],
                ].map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFilterMode(k as any)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all ${
                      filterMode === k
                        ? 'bg-[#0B1F3B] text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-[#0B1F3B]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {sessions.length === 0 ? (
            <EmptyState
              icon={<Activity className="w-5 h-5" />}
              title="Tidak ada sesi ujian pada filter ini"
              description="Ubah filter status atau tunggu peserta memulai sesi ujian."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {sessions.map((s: any) => {
                const isSelected = selectedUserId === s.user?.id;
                const isLive = s.status === 'in_progress';
                return (
                  <div
                    key={s.id}
                    className={`p-4 sm:px-5 transition-colors ${
                      s.needs_review
                        ? 'bg-amber-50/40 dark:bg-amber-950/15'
                        : isSelected
                        ? 'bg-indigo-50/40 dark:bg-indigo-950/20'
                        : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/25'
                    }`}
                  >
                    {/* Top Line: Identity + Status Badges */}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              s.connection_status === 'online'
                                ? 'bg-emerald-500 animate-pulse'
                                : s.connection_status === 'disconnected'
                                ? 'bg-rose-500'
                                : 'bg-slate-400'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedUserId((prev) => (prev === s.user?.id ? null : s.user?.id ?? null))
                            }
                            className="text-sm font-bold text-[#0B1F3B] dark:text-white hover:text-indigo-600 dark:hover:text-sky-300 transition-colors text-left truncate"
                            title="Klik untuk menyaring arus kejadian peserta ini"
                          >
                            {s.user?.name}
                          </button>
                          {s.needs_review && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 text-[10px] font-bold">
                              <ShieldAlert className="w-3 h-3" /> Tinjau
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {s.exam?.title}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 mt-1">
                          <span className="inline-flex items-center gap-1">
                            <Monitor className="w-3 h-3" /> {s.browser_info || 'Browser'}
                          </span>
                          <span>•</span>
                          <span>{s.answers_count ?? 0} soal terjawab</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <StatusBadge status={s.status} />
                        <StatusBadge status={s.violation_status} />
                      </div>
                    </div>

                    {/* Bottom Line: Telemetry Metrics + Action Buttons (Always visible, never clipped) */}
                    <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-4 text-xs">
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          <span className="text-slate-400 text-[11px]">Sisa:</span>
                          <span className="font-mono font-bold tabular-nums text-[#0B1F3B] dark:text-sky-300">
                            {isLive ? formatTimer(s.remaining_seconds) : '—'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <StatusBadge status={s.connection_status} />
                          <span className="text-[10.5px] text-slate-400 hidden md:inline tabular-nums">
                            {s.last_autosave_at ? formatDateTime(s.last_autosave_at) : 'Belum autosave'}
                          </span>
                        </div>

                        <div className="text-[11.5px] tabular-nums">
                          <span className="text-slate-400">Tab:</span>{' '}
                          <strong className={s.tab_switch_count >= 3 ? 'text-rose-600' : 'text-[#0B1F3B] dark:text-white'}>
                            {s.tab_switch_count}x
                          </strong>
                          <span className="text-slate-300 mx-1.5">|</span>
                          <span className="text-slate-400">FS keluar:</span>{' '}
                          <strong className={s.fullscreen_exit_count >= 2 ? 'text-amber-600' : 'text-[#0B1F3B] dark:text-white'}>
                            {s.fullscreen_exit_count}x
                          </strong>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {isLive ? (
                          <>
                            {s.needs_review && (
                              <button
                                type="button"
                                onClick={() => openActionModal(s, 'clear_flag')}
                                className="h-7 px-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-emerald-100 transition-colors"
                              >
                                <Check className="w-3 h-3" /> Normal
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openActionModal(s, 'escalate')}
                              className="h-7 px-2.5 rounded-lg bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/70 dark:text-amber-300 text-amber-800 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                            >
                              <Flag className="w-3 h-3" /> Eskalasi
                            </button>
                            <button
                              type="button"
                              onClick={() => openActionModal(s, 'terminate')}
                              className="h-7 px-2.5 rounded-lg bg-rose-100 hover:bg-rose-200 dark:bg-rose-950/70 dark:text-rose-300 text-rose-700 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                            >
                              <StopCircle className="w-3 h-3" /> Hentikan
                            </button>
                          </>
                        ) : (
                          <span className="text-[11px] text-slate-400 font-medium px-2">Sesi telah berakhir</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Live Event Feed */}
        <Card padding="p-0" className="xl:col-span-4 overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#0B1F3B] dark:text-white">Arus Kejadian Pengawasan</h2>
              <p className="text-[11px] text-slate-400">
                {selectedParticipantName ? `Filter: ${selectedParticipantName}` : 'Aktivitas proctoring terbaru'}
              </p>
            </div>
            {selectedUserId && (
              <button
                type="button"
                onClick={() => setSelectedUserId(null)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200"
              >
                <X className="w-3 h-3" /> Reset
              </button>
            )}
          </div>

          <div className="p-3.5 space-y-2 max-h-[500px] overflow-y-auto sidebar-scroll">
            {visibleEvents.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">Belum ada kejadian pengawasan tercatat.</p>
            ) : (
              visibleEvents.map((ev: any) => {
                const meta = getEventMeta(ev.event_type, ev.severity);
                return (
                  <div
                    key={ev.id}
                    title={ev.event_type}
                    className="rounded-xl border border-slate-200/75 dark:border-slate-800 bg-slate-50/60 dark:bg-[#091229] p-3 text-xs hover:border-indigo-300/70 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#0B1F3B] dark:text-white truncate">{ev.user?.name}</span>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${meta.tone}`}>
                        {meta.label}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1.5">
                      <span className="font-mono">{ev.exam?.code}</span>
                      <span className="tabular-nums">{formatDateTime(ev.occurred_at)}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </div>

      {/* Proctor Action Modal (Replaces native window.confirm) */}
      <Modal
        open={Boolean(actionModal)}
        onClose={() => setActionModal(null)}
        title={
          actionModal?.action === 'terminate'
            ? 'Hentikan Sesi Ujian Peserta'
            : actionModal?.action === 'escalate'
            ? 'Eskalasi Sesi ke Asesor'
            : 'Pulihkan Status Normal Sesi'
        }
        subtitle={actionModal ? `${actionModal.session.user?.name} • ${actionModal.session.exam?.title}` : ''}
        maxWidth="max-w-md"
      >
        <form onSubmit={confirmAction} className="space-y-4">
          <FormField label="Alasan / Catatan Pengawasan" required>
            <textarea
              required
              rows={3}
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              placeholder="Tuliskan alasan tindakan untuk dicatat dalam audit log ujian..."
              className={textareaClass}
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setActionModal(null)}
              className="h-9 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`h-9 px-4 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 ${
                actionModal?.action === 'terminate'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : actionModal?.action === 'escalate'
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {actionModal?.action === 'terminate'
                ? 'Ya, Hentikan Sesi'
                : actionModal?.action === 'escalate'
                ? 'Kirim Eskalasi'
                : 'Simpan Status Normal'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
