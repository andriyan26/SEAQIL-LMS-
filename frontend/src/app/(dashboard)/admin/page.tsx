'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  BookOpen,
  FileSpreadsheet,
  Activity,
  ShieldCheck,
  RefreshCw,
  ArrowUpRight,
  SlidersHorizontal,
  Plus,
  Award,
} from 'lucide-react';
import { apiFetch, formatDateTime, formatTimer } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { Card, LoadingScreen, StatCard, StatusBadge, useToast } from '@/components/ui';
import {
  ActivityAreaChart,
  ExamScoreChart,
  LearningProgressBars,
  ValidationDonutChart,
} from '@/components/AnalyticsCharts';

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [periodDays, setPeriodDays] = useState('30');
  const [programId, setProgramId] = useState('');
  const [classId, setClassId] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ period_days: periodDays });
      if (programId) params.set('program_id', programId);
      if (classId) params.set('class_id', classId);
      if (statusFilter) params.set('status', statusFilter);
      const res = await apiFetch(`/dashboard/admin?${params.toString()}`);
      setData(res.data);
    } catch (err: any) {
      toast.push('error', err?.message || 'Gagal memuat data dashboard.');
    } finally {
      setLoading(false);
    }
  }, [periodDays, programId, classId, statusFilter, toast]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) return <LoadingScreen label="Memuat pusat kendali Administrator SEAQIL..." />;

  const s = data?.stats || {};
  const charts = data?.charts || {};

  return (
    <div className="space-y-5 animate-page-in">
      {/* Executive Command Hero Banner — Clean, High-Contrast & To The Point */}
      <div className="relative rounded-2xl overflow-hidden bg-gradient-to-r from-[#07142C] via-[#0F265B] to-[#27388C] text-white p-5 sm:p-6 shadow-[0_14px_34px_-14px_rgba(11,31,59,0.45)]">
        <div className="absolute inset-0 seaqil-grid-bg opacity-55 pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-[0.16em] text-sky-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Administrator Control Tower
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              Halo, {user?.name || 'Administrator'}
            </h1>
            <p className="text-xs sm:text-[13px] text-blue-100/80">
              <strong className="text-white">{s.ongoing_exams ?? 0} ujian</strong> berlangsung •{' '}
              <strong className="text-amber-300">{s.pending_validations ?? 0} validasi</strong> menunggu •{' '}
              <strong className="text-emerald-300">{s.total_certificates ?? 0} sertifikat</strong> resmi terbit.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href="/admin/validations"
              className="h-9 px-3.5 rounded-xl bg-white text-[#0B1F3B] hover:bg-blue-50 text-xs font-bold inline-flex items-center gap-1.5 transition-all shadow-sm"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
              Validation Center
              {(s.pending_validations ?? 0) > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 text-[10px]">
                  {s.pending_validations}
                </span>
              )}
            </Link>
            <Link
              href="/admin/monitoring"
              className="h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5 backdrop-blur-sm transition-all"
            >
              <Activity className="w-3.5 h-3.5 text-rose-300" /> Live Monitor
            </Link>
            <Link
              href="/admin/programs"
              className="h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5 backdrop-blur-sm transition-all"
            >
              <Plus className="w-3.5 h-3.5" /> Program
            </Link>
          </div>
        </div>
      </div>

      {/* Single-Row Clean Filter Strip (Never wraps awkwardly!) */}
      <div className="rounded-2xl bg-white dark:bg-[#0C162E] border border-slate-200/75 dark:border-slate-800 px-4 py-3 flex flex-wrap items-center gap-2.5 shadow-sm">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 mr-1">
          <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-500" /> Filter:
        </span>
        <select
          value={periodDays}
          onChange={(e) => setPeriodDays(e.target.value)}
          className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] px-2.5 text-xs font-medium focus:outline-none focus:border-indigo-500"
        >
          <option value="7">7 Hari</option>
          <option value="30">30 Hari</option>
          <option value="90">90 Hari</option>
        </select>
        <select
          value={programId}
          onChange={(e) => setProgramId(e.target.value)}
          className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] px-2.5 text-xs font-medium max-w-[200px] focus:outline-none focus:border-indigo-500"
        >
          <option value="">Semua Program</option>
          {(data?.filters?.programs || []).map((p: any) => (
            <option key={p.id} value={p.id}>{p.code} — {p.title}</option>
          ))}
        </select>
        <select
          value={classId}
          onChange={(e) => setClassId(e.target.value)}
          className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] px-2.5 text-xs font-medium max-w-[180px] focus:outline-none focus:border-indigo-500"
        >
          <option value="">Semua Kelas</option>
          {(data?.filters?.classes || []).map((c: any) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] px-2.5 text-xs font-medium focus:outline-none focus:border-indigo-500"
        >
          <option value="">Semua Status</option>
          <option value="pending">Menunggu</option>
          <option value="in_review">Ditinjau</option>
          <option value="approved">Disetujui</option>
          <option value="revision_required">Perlu Revisi</option>
        </select>
        <button
          type="button"
          onClick={load}
          className="ml-auto h-8 px-3 rounded-lg bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Segarkan
        </button>
      </div>

      {/* 4 Spacious Executive KPI Cards — All 13 Required Metrics with Zero Text Cutoff! */}
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Total Pengguna"
          value={s.total_users ?? 0}
          icon={<Users className="w-5 h-5" />}
          accent="navy"
          pills={[
            { label: `${s.total_assessors ?? 0} Asesor`, tone: 'indigo' },
            { label: `${s.total_learners ?? 0} Asesi`, tone: 'blue' },
          ]}
        />
        <StatCard
          label="Program Pembelajaran"
          value={s.total_programs ?? 0}
          icon={<BookOpen className="w-5 h-5" />}
          accent="indigo"
          pills={[
            { label: `${s.total_courses ?? 0} Kursus`, tone: 'neutral' },
            { label: `${s.total_classes ?? 0} Kelas`, tone: 'indigo' },
          ]}
        />
        <StatCard
          label="Ujian Digital"
          value={s.total_exams ?? 0}
          icon={<FileSpreadsheet className="w-5 h-5" />}
          accent="blue"
          pills={[
            { label: `${s.ongoing_exams ?? 0} Berlangsung`, tone: 'blue' },
            { label: `${s.completed_exam_participants ?? 0} Selesai`, tone: 'emerald' },
          ]}
        />
        <StatCard
          label="Validation Center"
          value={s.total_validations ?? 0}
          icon={<ShieldCheck className="w-5 h-5" />}
          accent="emerald"
          pills={[
            { label: `${s.pending_validations ?? 0} Menunggu`, tone: 'amber' },
            { label: `${s.approved_validations ?? 0} Disetujui`, tone: 'emerald' },
            { label: `${s.revision_validations ?? 0} Revisi`, tone: 'rose' },
          ]}
        />
      </div>

      {/* 2x2 Analytics Charts */}
      <div className="grid lg:grid-cols-2 gap-5">
        <Card>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-[#0B1F3B] dark:text-white">Progres Pembelajaran per Program</h2>
              <p className="text-[11.5px] text-slate-400">Rata-rata penyelesaian modul peserta</p>
            </div>
            <Link href="/admin/programs" className="text-xs font-semibold text-indigo-600 dark:text-sky-400 inline-flex items-center gap-1 hover:underline">
              Program <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <LearningProgressBars data={charts.learning_progress || []} />
        </Card>

        <Card>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-[#0B1F3B] dark:text-white">Hasil Ujian vs KKM</h2>
              <p className="text-[11.5px] text-slate-400">Perbandingan rata-rata nilai dan passing grade</p>
            </div>
            <Link href="/admin/exams" className="text-xs font-semibold text-indigo-600 dark:text-sky-400 inline-flex items-center gap-1 hover:underline">
              Ujian <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <ExamScoreChart data={charts.exam_results || []} />
        </Card>

        <Card>
          <div className="mb-4">
            <h2 className="text-sm font-bold text-[#0B1F3B] dark:text-white">Aktivitas Platform (7 Hari)</h2>
            <p className="text-[11.5px] text-slate-400">Login pengguna dan aktivitas audit harian</p>
          </div>
          <ActivityAreaChart data={charts.user_activity || []} />
        </Card>

        <Card>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-[#0B1F3B] dark:text-white">Status Validation Center</h2>
              <p className="text-[11.5px] text-slate-400">Distribusi persetujuan &amp; sertifikasi</p>
            </div>
            <Link href="/admin/certificates" className="text-xs font-semibold text-indigo-600 dark:text-sky-400 inline-flex items-center gap-1 hover:underline">
              <Award className="w-3.5 h-3.5" /> {s.total_certificates ?? 0} Sertifikat
            </Link>
          </div>
          <ValidationDonutChart data={charts.validation_status || []} />
        </Card>
      </div>

      {/* Live Monitoring Preview + Recent Audit Activity */}
      <div className="grid lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              <h2 className="text-sm font-bold text-[#0B1F3B] dark:text-white">Monitoring Ujian Aktif</h2>
            </div>
            <Link href="/admin/monitoring" className="text-xs font-semibold text-indigo-600 dark:text-sky-400 hover:underline">
              Lihat Detail →
            </Link>
          </div>

          {(data?.live_monitoring || []).length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">Tidak ada sesi ujian aktif saat ini.</p>
          ) : (
            <div className="space-y-2.5">
              {data.live_monitoring.map((m: any) => (
                <div key={m.id} className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-[#091229] p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#0B1F3B] dark:text-white truncate">{m.participant}</div>
                    <div className="text-[11px] text-slate-500 truncate">{m.exam_title}</div>
                    <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                      Sisa <strong className="text-[#0B1F3B] dark:text-sky-300">{formatTimer(m.remaining_seconds)}</strong> • Tab switch <strong>{m.tab_switch_count}x</strong>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <StatusBadge status={m.connection_status} />
                    <StatusBadge status={m.violation_status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-7">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-[#0B1F3B] dark:text-white">Aktivitas Sistem Terbaru</h2>
            <Link href="/admin/settings" className="text-xs font-semibold text-indigo-600 dark:text-sky-400 hover:underline">
              Audit Logs →
            </Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[290px] overflow-y-auto sidebar-scroll">
            {(data?.recent_activities || []).map((a: any) => (
              <div key={a.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-[#0B1F3B] dark:text-slate-100 flex flex-wrap items-center gap-1.5">
                    <span>{a.user?.name || 'Sistem'}</span>
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-sky-300">
                      {a.action}
                    </span>
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 mt-0.5 truncate">{a.description}</div>
                </div>
                <div className="text-[11px] text-slate-400 shrink-0 tabular-nums">{formatDateTime(a.created_at)}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
