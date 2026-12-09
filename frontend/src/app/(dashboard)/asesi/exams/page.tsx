'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ClipboardCheck,
  KeyRound,
  Clock,
  ShieldCheck,
  PlayCircle,
  Loader2,
  Award,
  CheckCircle2,
  Cloud,
  Sparkles,
} from 'lucide-react';
import { apiFetch, formatDateTime } from '@/lib/api';
import {
  Card,
  EmptyState,
  FormField,
  LoadingScreen,
  Modal,
  PageHeader,
  StatCard,
  StatusBadge,
  inputClass,
  useToast,
} from '@/components/ui';
import { ApiError } from '@/types';

function PassBadge({ passed }: { passed: boolean | null }) {
  if (passed === null || passed === undefined) {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300">
        Menunggu Penilaian
      </span>
    );
  }
  return passed ? (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300">
      Lulus
    </span>
  ) : (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300">
      Belum Lulus
    </span>
  );
}

export default function AsesiExamsPage() {
  const router = useRouter();
  const toast = useToast();
  const [exams, setExams] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [tokenModal, setTokenModal] = useState<any>(null);
  const [tokenInput, setTokenInput] = useState('');
  const [starting, setStarting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [eRes, sRes] = await Promise.all([apiFetch('/exams'), apiFetch('/exam-sessions/my')]);
      setExams(eRes.data || []);
      setSessions(sRes.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const startExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenModal) return;
    setStarting(true);
    try {
      const res = await apiFetch(`/exams/${tokenModal.id}/start`, {
        method: 'POST',
        body: { token: tokenInput.trim() || null },
      });
      toast.push('success', res.message || 'Sesi ujian dimulai.');
      router.push(`/exam/${res.data.id}`);
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setStarting(false);
    }
  };

  if (loading) return <LoadingScreen label="Memuat ruang ujian digital SEAQIL..." />;

  const gradedSessions = sessions.filter((s) => s.total_score !== null && s.total_score !== undefined);
  const avgScore =
    gradedSessions.length > 0
      ? Math.round(
          (gradedSessions.reduce((acc, s) => acc + Number(s.total_score || 0), 0) / gradedSessions.length) * 10
        ) / 10
      : 0;
  const completedCount = sessions.filter((s) => s.status !== 'in_progress').length;

  return (
    <div className="space-y-5 animate-page-in">
      <PageHeader
        eyebrow="Examination Management System"
        title="Ruang Ujian Digital SEAQIL"
        description="Masukkan token resmi dari pengawas untuk memulai ujian dengan timer server, autosave otomatis, dan pemantauan integritas."
      />

      {/* 3 Compact Exam Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <StatCard label="Ujian Tersedia" value={exams.length} subtext="Sesuai program aktif Anda" icon={<ClipboardCheck className="w-5 h-5" />} accent="navy" />
        <StatCard label="Ujian Diselesaikan" value={completedCount} subtext={`${sessions.length} total percobaan`} icon={<CheckCircle2 className="w-5 h-5" />} accent="emerald" />
        <StatCard label="Rata-rata Nilai" value={avgScore || '—'} subtext="Dari sesi yang telah dinilai" icon={<Award className="w-5 h-5" />} accent="indigo" />
      </div>

      {/* Available Exams Grid */}
      {exams.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ClipboardCheck className="w-6 h-6" />}
            title="Belum ada ujian tersedia"
            description="Ujian yang telah dipublikasikan untuk program Anda akan tampil di sini."
          />
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {exams.map((ex) => {
            const activeSession = ex.active_session;
            const attemptsUsed = ex.my_attempts_count ?? 0;
            const exhausted = !activeSession && attemptsUsed >= ex.max_attempts;

            return (
              <Card key={ex.id} className="flex flex-col justify-between gap-4 hover:border-indigo-300/80">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-sky-300">
                      {ex.code}
                    </span>
                    <StatusBadge status={ex.status} />
                  </div>
                  <h2 className="text-base font-bold text-[#0B1F3B] dark:text-white leading-snug">{ex.title}</h2>
                  {ex.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                      {ex.description}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 inline-flex items-center gap-1 font-medium">
                      <Clock className="w-3.5 h-3.5 text-indigo-500" /> {ex.duration_minutes} Menit
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-medium">
                      KKM {ex.passing_grade}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-medium tabular-nums">
                      Percobaan: {attemptsUsed}/{ex.max_attempts}
                    </span>
                    {ex.require_token && (
                      <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-sky-300 inline-flex items-center gap-1 font-semibold">
                        <KeyRound className="w-3 h-3" /> Wajib Token
                      </span>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400 truncate">Program: {ex.program?.code || 'SEAQIL'}</span>
                  {activeSession ? (
                    <button
                      type="button"
                      onClick={() => router.push(`/exam/${activeSession.id}`)}
                      className="btn-sheen h-9 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <PlayCircle className="w-4 h-4" /> Lanjutkan Sesi
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={exhausted}
                      onClick={() => {
                        setTokenModal(ex);
                        setTokenInput(
                          ex.code === 'EXM-HOTS-2026'
                            ? 'SQ-HOTS-2026-DEMO'
                            : ex.code === 'EXM-BIPA-2026'
                            ? 'SQ-BIPA-2026-DEMO'
                            : ''
                        );
                      }}
                      className="btn-sheen h-9 px-4 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-45"
                    >
                      <ClipboardCheck className="w-4 h-4" /> {exhausted ? 'Batas Percobaan Habis' : 'Mulai Ujian'}
                    </button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Results History: Desktop Table + Mobile Card List */}
      <Card padding="p-0" className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-[#0B1F3B] dark:text-white">Riwayat &amp; Hasil Ujian Anda</h2>
            <p className="text-[11px] text-slate-400">{sessions.length} sesi tercatat</p>
          </div>
        </div>

        {sessions.length === 0 ? (
          <EmptyState
            icon={<Award className="w-5 h-5" />}
            title="Belum ada riwayat ujian"
            description="Setelah Anda mengikuti ujian, skor objektif, nilai akhir, dan status kelulusan akan muncul di sini."
          />
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/90 dark:bg-[#091229] text-[10.5px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80 dark:border-slate-800">
                    <th className="py-3 px-5">Ujian</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Objektif</th>
                    <th className="py-3 px-4">Manual</th>
                    <th className="py-3 px-4">Nilai Akhir</th>
                    <th className="py-3 px-4">Kelulusan</th>
                    <th className="py-3 px-5">Waktu Mulai</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sessions.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-5 font-semibold text-[#0B1F3B] dark:text-white">{s.exam?.title}</td>
                      <td className="py-3 px-4"><StatusBadge status={s.status} /></td>
                      <td className="py-3 px-4 tabular-nums">{s.objective_score ?? '—'}</td>
                      <td className="py-3 px-4 tabular-nums">{s.manual_score ?? '—'}</td>
                      <td className="py-3 px-4 font-bold tabular-nums text-indigo-600 dark:text-sky-400">
                        {s.total_score ?? '—'}
                      </td>
                      <td className="py-3 px-4"><PassBadge passed={s.passed} /></td>
                      <td className="py-3 px-5 text-slate-500 tabular-nums whitespace-nowrap">
                        {formatDateTime(s.started_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {sessions.map((s) => (
                <div key={s.id} className="p-4 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-sm text-[#0B1F3B] dark:text-white leading-snug">{s.exam?.title}</div>
                    <PassBadge passed={s.passed} />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-lg bg-slate-50 dark:bg-[#091229] p-2 text-center">
                      <div className="text-[10px] text-slate-400">Objektif</div>
                      <div className="font-bold tabular-nums">{s.objective_score ?? '—'}</div>
                    </div>
                    <div className="rounded-lg bg-slate-50 dark:bg-[#091229] p-2 text-center">
                      <div className="text-[10px] text-slate-400">Manual</div>
                      <div className="font-bold tabular-nums">{s.manual_score ?? '—'}</div>
                    </div>
                    <div className="rounded-lg bg-indigo-50/70 dark:bg-indigo-950/60 p-2 text-center">
                      <div className="text-[10px] text-indigo-600 dark:text-sky-300">Akhir</div>
                      <div className="font-bold tabular-nums text-indigo-700 dark:text-sky-300">{s.total_score ?? '—'}</div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <StatusBadge status={s.status} />
                    <span className="tabular-nums">{formatDateTime(s.started_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      {/* Upgraded Token Verification Modal */}
      <Modal
        open={Boolean(tokenModal)}
        onClose={() => setTokenModal(null)}
        title="Verifikasi Token & Aturan Ujian"
        subtitle={tokenModal?.title}
      >
        {tokenModal && (
          <form onSubmit={startExam} className="space-y-4">
            <div className="rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800 p-4 text-xs text-blue-900 dark:text-blue-200 space-y-2">
              <div className="font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-sky-400" /> Ketentuan Ujian SEAQIL
              </div>
              <p className="leading-relaxed">
                {tokenModal.instructions || 'Kerjakan ujian dengan jujur sesuai batas waktu yang tersedia.'}
              </p>
              <div className="grid sm:grid-cols-2 gap-1.5 pt-1 text-[11px]">
                <div className="rounded-lg bg-white/80 dark:bg-[#0C162E] px-2.5 py-1.5 flex items-center gap-1.5 font-medium">
                  <Clock className="w-3.5 h-3.5 text-indigo-600 shrink-0" /> Timer Server {tokenModal.duration_minutes} Menit
                </div>
                <div className="rounded-lg bg-white/80 dark:bg-[#0C162E] px-2.5 py-1.5 flex items-center gap-1.5 font-medium">
                  <Cloud className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> Autosave Otomatis 10 Detik
                </div>
                <div className="rounded-lg bg-white/80 dark:bg-[#0C162E] px-2.5 py-1.5 flex items-center gap-1.5 font-medium">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-500 shrink-0" /> SEAQIL AI Terkunci Saat Ujian
                </div>
                <div className="rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200/80 dark:border-rose-800 px-2.5 py-1.5 flex items-center gap-1.5 font-semibold text-rose-700 dark:text-rose-300">
                  <ShieldCheck className="w-3.5 h-3.5 text-rose-600 shrink-0" /> Maks. 3x Pindah Halaman (&gt;3x Gagal)
                </div>
              </div>
            </div>

            {tokenModal.require_token && (
              <FormField label="Token Ujian Resmi" required hint="Demo token terisi otomatis di dev">
                <input
                  required
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value.toUpperCase())}
                  placeholder="Contoh: SQ-HOTS-2026-DEMO"
                  className={`${inputClass} h-11 font-mono text-sm font-bold tracking-wider uppercase`}
                />
              </FormField>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setTokenModal(null)}
                className="px-4 h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={starting}
                className="btn-sheen px-5 h-10 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60"
              >
                {starting && <Loader2 className="w-4 h-4 animate-spin" />}
                Verifikasi &amp; Mulai Ujian
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
