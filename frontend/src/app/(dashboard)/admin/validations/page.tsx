'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Eye,
  Clock,
  History,
  Loader2,
  FileCheck2,
} from 'lucide-react';
import { apiFetch, formatDateTime } from '@/lib/api';
import {
  Card,
  ConfirmDialog,
  EmptyState,
  FormField,
  LoadingScreen,
  PageHeader,
  StatusBadge,
  ToggleSwitch,
  inputClass,
  textareaClass,
  useToast,
} from '@/components/ui';
import { ValidationDonutChart } from '@/components/AnalyticsCharts';
import { ApiError } from '@/types';

const TARGET_TYPE_LABELS: Record<string, string> = {
  assessment: 'Asesmen Kompetensi',
  exam_result: 'Hasil Ujian',
  learning_progress: 'Progres Belajar',
  assignment: 'Tugas Peserta',
  document: 'Dokumen Bukti',
};

const STATUS_LABELS: Record<string, string> = {
  pending: 'Menunggu',
  in_review: 'Ditinjau',
  approved: 'Disetujui',
  revision_required: 'Perlu Revisi',
  rejected: 'Ditolak',
};

const SNAPSHOT_KEY_LABELS: Record<string, string> = {
  score: 'Skor Nilai',
  final_score: 'Nilai Akhir',
  assignment_title: 'Judul Tugas',
  exam_title: 'Judul Ujian',
  competency_status: 'Status Kompetensi',
  assessor_notes: 'Catatan Asesor',
  completion_percentage: 'Persentase Progres',
  submitted_at: 'Waktu Pengumpulan',
  grade: 'Predikat',
};

const QUICK_REASONS = [
  'Bukti belajar dan penilaian asesor memenuhi standar kompetensi SEAQIL.',
  'Perlu melengkapi bukti pendukung dan catatan perbaikan dari asesor.',
  'Pengajuan sedang diverifikasi silang oleh tim penjaminan mutu.',
];

export default function AdminValidationCenterPage() {
  const toast = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [stats, setStats] = useState<any>({});
  const [selected, setSelected] = useState<any>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [issueCert, setIssueCert] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [confirmRejectOpen, setConfirmRejectOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set('status', statusFilter);
      if (typeFilter) qs.set('target_type', typeFilter);
      const res = await apiFetch(`/validations?${qs.toString()}`);
      setItems(res.data || []);
      setStats(res.stats || {});
      if (res.data?.length) {
        setSelected((prev: any) => (prev ? res.data.find((x: any) => x.id === prev.id) || res.data[0] : res.data[0]));
      } else {
        setSelected(null);
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async (action: 'in_review' | 'approve' | 'reject' | 'request_revision') => {
    if (!selected) return;
    if (!reason.trim()) {
      toast.push('warning', 'Tuliskan alasan keputusan validasi terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch(`/validations/${selected.id}/decide`, {
        method: 'POST',
        body: {
          action,
          decision_reason: reason.trim(),
          notes: notes.trim() || null,
          issue_certificate: action === 'approve' && issueCert,
        },
      });
      toast.push(
        'success',
        res.message + (res.certificate ? ` Sertifikat ${res.certificate.certificate_number} diterbitkan!` : '')
      );
      setReason('');
      setNotes('');
      setConfirmRejectOpen(false);
      await load();
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setSubmitting(false);
    }
  };

  const chartData = [
    { status: 'Menunggu', key: 'pending', count: stats.pending || 0 },
    { status: 'Ditinjau', key: 'in_review', count: stats.in_review || 0 },
    { status: 'Disetujui', key: 'approved', count: stats.approved || 0 },
    { status: 'Perlu Revisi', key: 'revision_required', count: stats.revision_required || 0 },
    { status: 'Ditolak', key: 'rejected', count: stats.rejected || 0 },
  ];

  const statusTabs = [
    { key: '', label: 'Semua', count: stats.total ?? 0, icon: <ShieldCheck className="w-3.5 h-3.5" />, tone: 'text-[#0B1F3B] dark:text-white' },
    { key: 'pending', label: 'Menunggu', count: stats.pending ?? 0, icon: <Clock className="w-3.5 h-3.5" />, tone: 'text-amber-600 dark:text-amber-400' },
    { key: 'in_review', label: 'Ditinjau', count: stats.in_review ?? 0, icon: <Eye className="w-3.5 h-3.5" />, tone: 'text-indigo-600 dark:text-indigo-400' },
    { key: 'approved', label: 'Disetujui', count: stats.approved ?? 0, icon: <CheckCircle2 className="w-3.5 h-3.5" />, tone: 'text-emerald-600 dark:text-emerald-400' },
    { key: 'revision_required', label: 'Perlu Revisi', count: stats.revision_required ?? 0, icon: <RotateCcw className="w-3.5 h-3.5" />, tone: 'text-orange-600 dark:text-orange-400' },
    { key: 'rejected', label: 'Ditolak', count: stats.rejected ?? 0, icon: <XCircle className="w-3.5 h-3.5" />, tone: 'text-rose-600 dark:text-rose-400' },
  ];

  return (
    <div className="space-y-4 animate-page-in">
      <PageHeader
        eyebrow="Quality Assurance & Governance"
        title="Validation Center"
        description="Tinjau bukti belajar, hasil ujian, dan asesmen asesor lalu putuskan dengan jejak audit permanen."
        actions={
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C162E] px-3 text-xs font-semibold text-[#0B1F3B] dark:text-white"
          >
            <option value="">Semua Jenis Pengajuan</option>
            <option value="assessment">Asesmen Kompetensi</option>
            <option value="exam_result">Hasil Ujian</option>
            <option value="learning_progress">Progres Belajar</option>
            <option value="assignment">Tugas Peserta</option>
            <option value="document">Dokumen Bukti</option>
          </select>
        }
      />

      {/* Compact Executive Validation Bar: Interactive Metric Filters + Donut */}
      <div className="grid lg:grid-cols-12 gap-4 items-stretch">
        <Card padding="p-3.5" className="lg:col-span-8 flex flex-col justify-between gap-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {statusTabs.map((t) => {
              const active = statusFilter === t.key;
              return (
                <button
                  key={t.key || 'all'}
                  type="button"
                  onClick={() => setStatusFilter(t.key)}
                  className={`rounded-xl border p-2.5 text-left transition-all duration-200 ${
                    active
                      ? 'bg-[#0B1F3B] text-white border-[#0B1F3B] shadow-sm'
                      : 'bg-slate-50/70 dark:bg-[#091229] border-slate-200/75 dark:border-slate-800 hover:border-indigo-300'
                  }`}
                >
                  <div className={`flex items-center justify-between ${active ? 'text-sky-300' : t.tone}`}>
                    {t.icon}
                    <span className="text-lg font-bold tabular-nums leading-none">{t.count}</span>
                  </div>
                  <div className={`text-[11px] font-semibold mt-1.5 truncate ${active ? 'text-white' : 'text-slate-600 dark:text-slate-300'}`}>
                    {t.label}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
            <span>Klik kartu status di atas untuk menyaring antrean pengajuan secara langsung.</span>
            <span className="font-semibold text-[#0B1F3B] dark:text-slate-200 tabular-nums">
              {items.length} ditampilkan
            </span>
          </div>
        </Card>

        <Card padding="p-4" className="lg:col-span-4 flex items-center">
          <div className="w-full">
            <h3 className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 mb-2">
              Distribusi Validasi
            </h3>
            <ValidationDonutChart data={chartData} />
          </div>
        </Card>
      </div>

      {/* Main Split Review Workspace */}
      {loading ? (
        <LoadingScreen label="Memuat antrean Validation Center..." />
      ) : (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          {/* Left Queue */}
          <div className="lg:col-span-5 space-y-2.5 max-h-[680px] overflow-y-auto sidebar-scroll pr-0.5">
            {items.length === 0 ? (
              <Card>
                <EmptyState
                  icon={<FileCheck2 className="w-5 h-5" />}
                  title="Antrean validasi kosong"
                  description="Tidak ada pengajuan yang cocok dengan filter status atau jenis saat ini."
                />
              </Card>
            ) : (
              items.map((v) => {
                const active = selected?.id === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelected(v)}
                    className={`w-full text-left rounded-2xl border p-4 transition-all duration-200 ${
                      active
                        ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/40 shadow-sm ring-1 ring-indigo-500/20'
                        : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0C162E] hover:border-indigo-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {TARGET_TYPE_LABELS[v.target_type] || v.target_type}
                      </span>
                      <StatusBadge status={v.status} />
                    </div>
                    <div className="text-sm font-bold text-[#0B1F3B] dark:text-white mt-2 leading-snug">{v.title}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{v.summary}</div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80">
                      <span>
                        Asesi: <strong className="text-slate-700 dark:text-slate-200">{v.asesi?.name}</strong>
                      </span>
                      <span className="tabular-nums">{formatDateTime(v.submitted_at)}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Right Decision Workspace */}
          <div className="lg:col-span-7">
            {selected ? (
              <Card className="space-y-5">
                <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={selected.status} />
                      <span className="text-xs font-semibold text-indigo-600 dark:text-sky-400">
                        {TARGET_TYPE_LABELS[selected.target_type] || selected.target_type}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400">ID #{selected.id}</span>
                  </div>
                  <h2 className="text-lg font-bold text-[#0B1F3B] dark:text-white mt-2 leading-snug">{selected.title}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">{selected.summary}</p>
                </div>

                {/* Structured Metadata */}
                <div className="grid sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="rounded-xl bg-slate-50 dark:bg-[#091229] border border-slate-200/70 dark:border-slate-800 p-3">
                    <div className="text-[10.5px] uppercase tracking-wider text-slate-400 font-semibold">Asesi</div>
                    <div className="font-bold text-[#0B1F3B] dark:text-white mt-0.5 truncate">{selected.asesi?.name || '—'}</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-[#091229] border border-slate-200/70 dark:border-slate-800 p-3">
                    <div className="text-[10.5px] uppercase tracking-wider text-slate-400 font-semibold">Asesor Penilai</div>
                    <div className="font-bold text-[#0B1F3B] dark:text-white mt-0.5 truncate">{selected.assessor?.name || 'Sistem LMS'}</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-[#091229] border border-slate-200/70 dark:border-slate-800 p-3">
                    <div className="text-[10.5px] uppercase tracking-wider text-slate-400 font-semibold">Program</div>
                    <div className="font-bold text-[#0B1F3B] dark:text-white mt-0.5 truncate">{selected.program?.title || '—'}</div>
                  </div>
                </div>

                {/* Evidence Snapshot */}
                {selected.payload_snapshot_json && Object.keys(selected.payload_snapshot_json).length > 0 && (
                  <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#091229] p-4">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                      Bukti &amp; Ringkasan Penilaian
                    </div>
                    <div className="grid sm:grid-cols-2 gap-2 text-xs">
                      {Object.entries(selected.payload_snapshot_json).map(([k, val]) => (
                        <div key={k} className="bg-white dark:bg-[#0C162E] rounded-lg px-3 py-2 border border-slate-200/60 dark:border-slate-800">
                          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                            {SNAPSHOT_KEY_LABELS[k] || k.replace(/_/g, ' ')}
                          </div>
                          <div className="font-semibold text-[#0B1F3B] dark:text-slate-200 mt-0.5 break-words">
                            {typeof val === 'object' && val !== null ? JSON.stringify(val) : String(val ?? '—')}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Validator Decision Form */}
                <div className="space-y-3.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-sky-400">
                      Keputusan Validator
                    </h3>
                    <div className="flex flex-wrap gap-1">
                      {QUICK_REASONS.map((preset, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setReason(preset)}
                          className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-[10.5px] font-medium text-slate-600 dark:text-slate-300 transition-colors"
                        >
                          Template #{idx + 1}
                        </button>
                      ))}
                    </div>
                  </div>

                  <FormField label="Alasan Keputusan" required>
                    <input
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Tuliskan dasar keputusan validasi secara jelas..."
                      className={inputClass}
                    />
                  </FormField>

                  <FormField label="Catatan Tambahan / Arahan Revisi" hint="Opsional">
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Berikan catatan tindak lanjut untuk asesor atau peserta jika diperlukan..."
                      className={textareaClass}
                    />
                  </FormField>

                  <ToggleSwitch
                    checked={issueCert}
                    onChange={setIssueCert}
                    label="Terbitkan Sertifikat SEAQIL otomatis saat disetujui"
                    description="Berlaku apabila peserta telah memenuhi seluruh syarat kelulusan program."
                  />

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => decide('approve')}
                      className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 transition-colors"
                    >
                      {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                      Setujui
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => decide('request_revision')}
                      className="h-9 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Minta Revisi
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => decide('in_review')}
                      className="h-9 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" /> Tandai Ditinjau
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        if (!reason.trim()) {
                          toast.push('warning', 'Tuliskan alasan penolakan terlebih dahulu.');
                          return;
                        }
                        setConfirmRejectOpen(true);
                      }}
                      className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 transition-colors"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Tolak
                    </button>
                  </div>
                </div>

                {/* Immutable Audit Trail */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                  <h3 className="text-xs font-bold text-[#0B1F3B] dark:text-white flex items-center gap-1.5 mb-3">
                    <History className="w-4 h-4 text-indigo-600 dark:text-sky-400" /> Jejak Audit Permanen ({selected.logs?.length || 0})
                  </h3>
                  {(selected.logs || []).length === 0 ? (
                    <p className="text-xs text-slate-400">Belum ada riwayat perubahan status.</p>
                  ) : (
                    <div className="space-y-2 border-l-2 border-indigo-100 dark:border-indigo-900 pl-3.5 ml-1">
                      {(selected.logs || []).map((l: any) => (
                        <div key={l.id} className="rounded-xl bg-slate-50 dark:bg-[#091229] border border-slate-200/60 dark:border-slate-800 p-3 text-xs flex items-start justify-between gap-3">
                          <div className="space-y-0.5">
                            <div className="font-semibold text-[#0B1F3B] dark:text-white">
                              {l.actor?.name || 'Sistem'}:{' '}
                              <span className="text-slate-400 font-medium">
                                {STATUS_LABELS[l.previous_status] || l.previous_status || 'Pengajuan Baru'}
                              </span>{' '}
                              →{' '}
                              <span className="text-indigo-600 dark:text-sky-400 font-bold">
                                {STATUS_LABELS[l.new_status] || l.new_status}
                              </span>
                            </div>
                            {l.decision_reason && <div className="text-slate-600 dark:text-slate-300">{l.decision_reason}</div>}
                          </div>
                          <span className="text-[10.5px] text-slate-400 shrink-0 tabular-nums">
                            {formatDateTime(l.created_at)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </Card>
            ) : (
              <Card>
                <EmptyState
                  icon={<ShieldCheck className="w-5 h-5" />}
                  title="Pilih pengajuan validasi"
                  description="Klik salah satu pengajuan di daftar kiri untuk melihat bukti penilaian dan mengambil keputusan."
                />
              </Card>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmRejectOpen}
        onClose={() => setConfirmRejectOpen(false)}
        onConfirm={() => decide('reject')}
        title="Konfirmasi Penolakan Validasi"
        message={`Pengajuan "${selected?.title || ''}" akan ditolak secara permanen dengan alasan: "${reason}". Lanjutkan?`}
        confirmLabel="Ya, Tolak Pengajuan"
        loading={submitting}
      />
    </div>
  );
}
