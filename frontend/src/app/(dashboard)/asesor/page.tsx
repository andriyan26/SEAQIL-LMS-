'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ClipboardCheck,
  Users,
  CheckCircle2,
  Clock,
  ArrowRight,
  Sparkles,
  Search,
  UserCheck,
  ShieldCheck,
  FileCheck2,
} from 'lucide-react';
import { apiFetch, formatDateTime } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { Card, EmptyState, LoadingScreen, StatCard, StatusBadge, useToast } from '@/components/ui';

export default function AssessorDashboardPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    apiFetch('/dashboard/asesor')
      .then((res) => setData(res.data))
      .catch((err: any) => toast.push('error', err?.message || 'Gagal memuat dashboard asesor.'))
      .finally(() => setLoading(false));
  }, [toast]);

  const tasks = data?.tasks || [];
  const filteredTasks = useMemo(() => {
    return tasks.filter((t: any) => {
      if (statusFilter && t.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${t.asesi?.name || ''} ${t.program?.title || ''} ${t.exam?.title || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, statusFilter, search]);

  if (loading) return <LoadingScreen label="Memuat ruang kerja Asesor SEAQIL..." />;

  const s = data?.stats || {};
  const totalTasks = tasks.length;
  const completedCount = (s.submitted_for_validation ?? 0) + (s.approved_assessments ?? 0);
  const completionPct = totalTasks > 0 ? Math.min(100, Math.round((completedCount / totalTasks) * 100)) : 0;

  return (
    <div className="space-y-5 animate-page-in">
      {/* Executive Assessor Hero Banner */}
      <div className="relative rounded-2xl overflow-hidden bg-gradient-to-r from-[#07142C] via-[#132961] to-[#312E81] text-white p-5 sm:p-6 shadow-[0_14px_34px_-14px_rgba(11,31,59,0.45)]">
        <div className="absolute inset-0 seaqil-grid-bg opacity-55 pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-[0.16em] text-sky-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Ruang Kerja Asesor SEAQIL
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Halo, {user?.name || 'Asesor'}</h1>
            <p className="text-xs sm:text-[13px] text-blue-100/80">
              <strong className="text-amber-300">{s.pending_assessments ?? 0} tugas penilaian</strong> menunggu pemeriksaan •{' '}
              <strong className="text-white">{s.assigned_participants ?? 0} peserta binaan</strong> pada{' '}
              <strong className="text-sky-200">{s.assigned_programs ?? 0} program</strong>.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Link
              href="/asesor/assessments"
              className="h-9 px-4 rounded-xl bg-white text-[#0B1F3B] hover:bg-blue-50 text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors"
            >
              Meja Penilaian <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/asesor/participants"
              className="h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <UserCheck className="w-3.5 h-3.5 text-sky-300" /> Peserta Binaan
            </Link>
            <Link
              href="/ai"
              className="h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-300" /> AI Feedback
            </Link>
          </div>
        </div>
      </div>

      {/* 4 Clean Hero Stat Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
        <StatCard
          label="Peserta Binaan"
          value={s.assigned_participants ?? 0}
          icon={<Users className="w-5 h-5" />}
          accent="navy"
          pills={[{ label: `${s.assigned_programs ?? 0} Program`, tone: 'indigo' }]}
        />
        <StatCard
          label="Menunggu Dinilai"
          value={s.pending_assessments ?? 0}
          icon={<Clock className="w-5 h-5" />}
          accent="amber"
          pills={[{ label: `${s.revision_required ?? 0} Perlu Revisi`, tone: 'rose' }]}
        />
        <StatCard
          label="Diajukan Validasi"
          value={s.submitted_for_validation ?? 0}
          icon={<ClipboardCheck className="w-5 h-5" />}
          accent="indigo"
          pills={[{ label: 'Validation Center', tone: 'indigo' }]}
        />
        <StatCard
          label="Disetujui Admin"
          value={s.approved_assessments ?? 0}
          icon={<CheckCircle2 className="w-5 h-5" />}
          accent="emerald"
          pills={[{ label: 'Validasi Selesai', tone: 'emerald' }]}
        />
      </div>

      {/* Split Workspace: Task Queue + Assessor Progress & Workflow */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <Card padding="p-0" className="lg:col-span-8 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#0B1F3B] dark:text-white">
                  Antrean Tugas Asesmen ({filteredTasks.length})
                </h2>
                <p className="text-[11.5px] text-slate-400">Menampilkan peserta pada program penugasan Anda</p>
              </div>
              <Link
                href="/asesor/assessments"
                className="text-xs font-semibold text-indigo-600 dark:text-sky-400 hover:underline"
              >
                Buka Workbench →
              </Link>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama peserta, program, atau ujian..."
                  className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {[
                  ['', 'Semua'],
                  ['pending', 'Menunggu'],
                  ['revision_required', 'Revisi'],
                  ['submitted_for_validation', 'Validasi'],
                  ['approved', 'Disetujui'],
                ].map(([k, lbl]) => (
                  <button
                    key={k || 'all'}
                    type="button"
                    onClick={() => setStatusFilter(k)}
                    className={`px-2.5 h-8 rounded-lg text-[11px] font-semibold transition-all ${
                      statusFilter === k
                        ? 'bg-[#0B1F3B] text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredTasks.length === 0 ? (
            <EmptyState
              icon={<FileCheck2 className="w-5 h-5" />}
              title="Tidak ada tugas asesmen pada filter ini"
              description="Coba pilih status lain atau hapus kata kunci pencarian."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredTasks.map((t: any) => (
                <div
                  key={t.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/25 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#0B1F3B] dark:text-white">{t.asesi?.name}</span>
                      <StatusBadge status={t.status} />
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {t.program?.title} • {t.exam?.title || 'Asesmen Kompetensi'}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 mt-1.5 tabular-nums">
                      <span>
                        Objektif: <strong className="text-slate-700 dark:text-slate-200">{t.objective_score}</strong>
                      </span>
                      <span>•</span>
                      <span>
                        Nilai Akhir: <strong className="text-indigo-600 dark:text-sky-400">{t.final_score}</strong>
                      </span>
                      {t.submitted_at && (
                        <>
                          <span>•</span>
                          <span>{formatDateTime(t.submitted_at)}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <Link
                    href={`/asesor/assessments?id=${t.id}`}
                    className="btn-sheen h-9 px-4 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-center shrink-0"
                  >
                    Periksa &amp; Nilai <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Right Side: Completion Summary & Quick Workflow */}
        <div className="lg:col-span-4 space-y-4">
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0B1F3B] dark:text-white">Progres Penilaian</h3>
              <span className="text-sm font-bold tabular-nums text-indigo-600 dark:text-sky-400">{completionPct}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#0B1F3B] via-indigo-600 to-sky-500 transition-all duration-500"
                style={{ width: `${completionPct}%` }}
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              <strong className="text-[#0B1F3B] dark:text-white">{completedCount}</strong> dari{' '}
              <strong className="text-[#0B1F3B] dark:text-white">{totalTasks}</strong> asesmen sudah diajukan atau disetujui di Validation Center.
            </p>
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-sky-400" />
              <h3 className="text-sm font-bold text-[#0B1F3B] dark:text-white">Alur Standar Asesmen</h3>
            </div>
            <ol className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-sky-300 font-bold text-[11px] flex items-center justify-center shrink-0">
                  1
                </span>
                <span>Tinjau jawaban esai/berkas peserta dan lengkapi skor rubrik kriteria SEAQIL.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-sky-300 font-bold text-[11px] flex items-center justify-center shrink-0">
                  2
                </span>
                <span>Berikan rekomendasi kompetensi dan umpan balik pedagogis yang membangun.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-sky-300 font-bold text-[11px] flex items-center justify-center shrink-0">
                  3
                </span>
                <span>Ajukan ke Validation Center untuk verifikasi akhir &amp; penerbitan sertifikat.</span>
              </li>
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
}
