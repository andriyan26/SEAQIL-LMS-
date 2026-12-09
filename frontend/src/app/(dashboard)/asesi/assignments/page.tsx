'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Send,
  CheckCircle2,
  Calendar,
  Upload,
  X,
  ClipboardList,
  Award,
  Clock,
  Loader2,
  Edit3,
} from 'lucide-react';
import { apiFetch, formatDateTime } from '@/lib/api';
import {
  Card,
  EmptyState,
  FormField,
  LoadingScreen,
  PageHeader,
  StatCard,
  StatusBadge,
  textareaClass,
  useToast,
} from '@/components/ui';
import { ApiError } from '@/types';

export default function AsesiAssignmentsPage() {
  const toast = useToast();
  const [assignments, setAssignments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'pending' | 'submitted' | 'graded'>('all');
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [files, setFiles] = useState<Record<number, File | null>>({});
  const [editingIds, setEditingIds] = useState<Record<number, boolean>>({});
  const [submittingId, setSubmittingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/assignments');
      setAssignments(res.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async (assignmentId: number) => {
    const text = (drafts[assignmentId] || '').trim();
    const file = files[assignmentId];
    if (!text && !file) {
      toast.push('warning', 'Tuliskan jawaban atau unggah berkas tugas terlebih dahulu.');
      return;
    }
    setSubmittingId(assignmentId);
    try {
      const fd = new FormData();
      if (text) fd.append('content_text', text);
      if (file) fd.append('file', file);
      const res = await apiFetch(`/assignments/${assignmentId}/submit`, {
        method: 'POST',
        body: fd,
        isFormData: true,
      });
      toast.push('success', res.message || 'Tugas berhasil dikumpulkan.');
      setEditingIds((prev) => ({ ...prev, [assignmentId]: false }));
      setFiles((prev) => ({ ...prev, [assignmentId]: null }));
      load();
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setSubmittingId(null);
    }
  };

  const submittedCount = assignments.filter((a) => Boolean(a.my_submission)).length;
  const gradedCount = assignments.filter((a) => a.my_submission?.status === 'graded' || a.my_submission?.score !== null && a.my_submission?.score !== undefined).length;
  const pendingCount = assignments.length - submittedCount;

  const filtered = useMemo(() => {
    return assignments.filter((a) => {
      const sub = a.my_submission;
      if (filter === 'pending') return !sub;
      if (filter === 'submitted') return Boolean(sub) && sub.status !== 'graded';
      if (filter === 'graded') return sub?.status === 'graded' || (sub?.score !== null && sub?.score !== undefined);
      return true;
    });
  }, [assignments, filter]);

  if (loading) return <LoadingScreen label="Memuat daftar tugas Anda..." />;

  return (
    <div className="space-y-4 animate-page-in">
      <PageHeader
        eyebrow="Tugas & Portofolio Pembelajaran"
        title="Pengumpulan Tugas Asesi"
        description="Kumpulkan tugas tertulis atau unggah berkas dokumen untuk dinilai dan diberi umpan balik oleh Asesor SEAQIL."
      />

      {/* 3 Compact Summary Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <StatCard label="Belum Dikumpulkan" value={pendingCount} subtext={`Dari ${assignments.length} total tugas`} icon={<Clock className="w-5 h-5" />} accent="amber" />
        <StatCard label="Sudah Dikumpulkan" value={submittedCount} subtext="Tercatat pada portofolio" icon={<ClipboardList className="w-5 h-5" />} accent="indigo" />
        <StatCard label="Sudah Dinilai" value={gradedCount} subtext="Dengan skor & feedback" icon={<Award className="w-5 h-5" />} accent="emerald" />
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        {[
          ['all', `Semua (${assignments.length})`],
          ['pending', `Belum Dikumpulkan (${pendingCount})`],
          ['submitted', `Menunggu Nilai (${Math.max(0, submittedCount - gradedCount)})`],
          ['graded', `Sudah Dinilai (${gradedCount})`],
        ].map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k as any)}
            className={`px-3 h-8 rounded-xl text-xs font-semibold border transition-all ${
              filter === k
                ? 'bg-[#0B1F3B] text-white border-[#0B1F3B]'
                : 'bg-white dark:bg-[#0C162E] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-300'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FileText className="w-6 h-6" />}
            title="Tidak ada tugas pada filter ini"
            description="Tugas baru dari kursus yang Anda ikuti akan muncul otomatis di halaman ini."
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {filtered.map((a) => {
            const sub = a.my_submission;
            const showEditor = !sub || Boolean(editingIds[a.id]);
            const pickedFile = files[a.id];

            return (
              <Card key={a.id} className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs text-indigo-600 dark:text-sky-400 font-semibold">
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {a.course?.program?.title} • {a.course?.title}
                      </span>
                    </div>
                    <h2 className="text-base font-bold text-[#0B1F3B] dark:text-white mt-1">{a.title}</h2>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                      {a.instructions}
                    </p>
                  </div>
                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1.5 shrink-0">
                    <StatusBadge status={sub?.status || 'pending'} />
                    <div className="text-[11px] text-slate-400 flex items-center gap-1 tabular-nums">
                      <Calendar className="w-3.5 h-3.5" /> Tenggat: {formatDateTime(a.due_date)}
                    </div>
                  </div>
                </div>

                {sub && (
                  <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900 p-4 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-emerald-800 dark:text-emerald-300">
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" /> Terkumpul ({formatDateTime(sub.submitted_at)})
                      </span>
                      <div className="flex items-center gap-2">
                        {sub.score !== null && sub.score !== undefined && (
                          <span className="px-2.5 py-0.5 rounded-lg bg-white dark:bg-[#0C162E] border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 tabular-nums">
                            Nilai: {sub.score} / {a.max_score}
                          </span>
                        )}
                        {!showEditor && (
                          <button
                            type="button"
                            onClick={() => {
                              setDrafts((prev) => ({ ...prev, [a.id]: prev[a.id] ?? sub.content_text ?? '' }));
                              setEditingIds((prev) => ({ ...prev, [a.id]: true }));
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#0C162E] border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/60 transition-colors"
                          >
                            <Edit3 className="w-3 h-3" /> Perbarui
                          </button>
                        )}
                      </div>
                    </div>
                    {sub.content_text && (
                      <p className="text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                        {sub.content_text}
                      </p>
                    )}
                    {sub.feedback && (
                      <div className="pt-2 border-t border-emerald-200/70 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200">
                        <strong>Feedback Asesor:</strong> {sub.feedback}
                      </div>
                    )}
                  </div>
                )}

                {showEditor && (
                  <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <FormField label={sub ? 'Perbarui Jawaban Tugas' : 'Jawaban Tugas Anda'}>
                      <textarea
                        rows={3}
                        value={drafts[a.id] ?? ''}
                        onChange={(e) => setDrafts({ ...drafts, [a.id]: e.target.value })}
                        placeholder="Uraikan jawaban tugas atau tautan portofolio Anda secara jelas..."
                        className={textareaClass}
                      />
                    </FormField>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      {a.allow_file_upload && (
                        <div className="flex items-center gap-2">
                          <label className="cursor-pointer h-9 px-3.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-[#091229] hover:border-indigo-400 text-xs font-semibold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5 transition-colors">
                            <Upload className="w-3.5 h-3.5 text-indigo-600" />
                            {pickedFile ? pickedFile.name : 'Pilih Lampiran (Opsional)'}
                            <input
                              type="file"
                              className="hidden"
                              onChange={(e) => setFiles({ ...files, [a.id]: e.target.files?.[0] || null })}
                            />
                          </label>
                          {pickedFile && (
                            <button
                              type="button"
                              onClick={() => setFiles({ ...files, [a.id]: null })}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              title="Hapus berkas"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}

                      <div className="flex items-center gap-2 ml-auto">
                        {sub && (
                          <button
                            type="button"
                            onClick={() => setEditingIds((prev) => ({ ...prev, [a.id]: false }))}
                            className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                          >
                            Batal
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={submittingId === a.id}
                          onClick={() => submit(a.id)}
                          className="btn-sheen h-9 px-4 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                        >
                          {submittingId === a.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          {submittingId === a.id ? 'Mengirim...' : sub ? 'Kirim Ulang Tugas' : 'Kumpulkan Tugas'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
