'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  ClipboardCheck,
  Award,
  TrendingUp,
  Sparkles,
  ArrowRight,
  PlayCircle,
  ShieldCheck,
  FileText,
} from 'lucide-react';
import { apiFetch, formatDateTime } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { Card, EmptyState, LoadingScreen, StatCard, StatusBadge, useToast } from '@/components/ui';

export default function AsesiDashboardPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/dashboard/asesi')
      .then((res) => setData(res.data))
      .catch((err: any) => toast.push('error', err?.message || 'Gagal memuat dashboard belajar.'))
      .finally(() => setLoading(false));
  }, [toast]);

  if (loading) return <LoadingScreen label="Menyiapkan ruang belajar Anda..." />;

  const s = data?.stats || {};
  const progress = Math.min(100, Math.round(Number(s.average_progress || 0)));
  const r = 24;
  const c = 2 * Math.PI * r;
  const enrollments = data?.enrollments || [];
  const availableExams = data?.available_exams || [];
  const validations = data?.validations || [];

  return (
    <div className="space-y-5 animate-page-in">
      {/* Executive Learner Hero Banner with Live Progress Ring */}
      <div className="relative rounded-2xl overflow-hidden bg-gradient-to-r from-[#07142C] via-[#102960] to-[#27388C] text-white p-5 sm:p-6 shadow-[0_14px_34px_-14px_rgba(11,31,59,0.45)]">
        <div className="absolute inset-0 seaqil-grid-bg opacity-55 pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative w-16 h-16 shrink-0">
              <svg viewBox="0 0 60 60" className="w-full h-full -rotate-90">
                <circle cx="30" cy="30" r={r} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="5" />
                <circle
                  cx="30"
                  cy="30"
                  r={r}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={`${(progress / 100) * c} ${c}`}
                  className="transition-all duration-700"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center text-xs font-bold tabular-nums">
                {progress}%
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-sky-300">
                Ruang Belajar Asesi
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight mt-0.5 truncate">
                Selamat belajar, {user?.name || 'Peserta'}
              </h1>
              <p className="text-xs sm:text-[13px] text-blue-100/80 mt-0.5">
                <strong className="text-white">{s.enrolled_programs ?? 0}</strong> program aktif •{' '}
                <strong className="text-sky-200">{s.available_exams ?? 0}</strong> ujian tersedia •{' '}
                <strong className="text-emerald-300">{s.certificates_earned ?? 0}</strong> sertifikat diraih.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <Link
              href="/asesi/programs"
              className="h-9 px-4 rounded-xl bg-white text-[#0B1F3B] hover:bg-blue-50 text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors"
            >
              Lanjut Belajar <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/asesi/assignments"
              className="h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-amber-300" /> Tugas
            </Link>
            <Link
              href="/asesi/exams"
              className="h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <ClipboardCheck className="w-3.5 h-3.5 text-sky-300" /> Ujian
            </Link>
            <Link
              href="/ai"
              className="h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-300" /> SEAQIL AI
            </Link>
          </div>
        </div>
      </div>

      {/* Active Exam Alert Banner */}
      {s.active_exam_session && (
        <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-amber-700 dark:text-amber-300 font-bold">
              Sesi Ujian Sedang Berlangsung
            </div>
            <div className="text-sm font-bold text-[#0B1F3B] dark:text-white mt-0.5">
              Anda memiliki sesi ujian aktif yang siap dilanjutkan sebelum waktu berakhir.
            </div>
          </div>
          <Link
            href={`/exam/${s.active_exam_session.id}`}
            className="btn-sheen h-9 px-4 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 self-start sm:self-center"
          >
            <PlayCircle className="w-4 h-4" /> Lanjutkan Ujian
          </Link>
        </div>
      )}

      {/* 4 Core Learner Metrics */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
        <StatCard
          label="Program Diikuti"
          value={s.enrolled_programs ?? 0}
          icon={<BookOpen className="w-5 h-5" />}
          accent="navy"
          pills={[{ label: `${s.completed_programs ?? 0} Selesai`, tone: 'emerald' }]}
        />
        <StatCard
          label="Rata-rata Progres"
          value={`${progress}%`}
          icon={<TrendingUp className="w-5 h-5" />}
          accent="indigo"
          pills={[{ label: 'Otomatis real-time', tone: 'indigo' }]}
        />
        <StatCard
          label="Nilai Ujian"
          value={s.average_exam_score ?? 0}
          icon={<ClipboardCheck className="w-5 h-5" />}
          accent="blue"
          pills={[{ label: `${s.completed_exams ?? 0} Ujian selesai`, tone: 'blue' }]}
        />
        <StatCard
          label="Sertifikat Resmi"
          value={s.certificates_earned ?? 0}
          icon={<Award className="w-5 h-5" />}
          accent="emerald"
          pills={[{ label: 'Verifikasi QR', tone: 'emerald' }]}
        />
      </div>

      {/* Main Split Learner Workspace */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <Card className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#0B1F3B] dark:text-white">Program Pembelajaran Anda</h2>
              <p className="text-[11px] text-slate-400">Lanjutkan modul sesuai target belajar Anda</p>
            </div>
            <Link href="/asesi/programs" className="text-xs font-semibold text-indigo-600 dark:text-sky-400 hover:underline">
              Semua Program →
            </Link>
          </div>

          {enrollments.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="w-5 h-5" />}
              title="Belum terdaftar pada program"
              description="Jelajahi katalog program SEAQIL dan mulai perjalanan belajar bahasa Anda."
              action={
                <Link
                  href="/asesi/programs"
                  className="h-9 px-4 rounded-xl bg-[#0B1F3B] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  Lihat Katalog Program
                </Link>
              }
            />
          ) : (
            <div className="space-y-3">
              {enrollments.map((en: any) => (
                <div
                  key={en.id}
                  className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-[#091229] p-4 hover:border-indigo-300 dark:hover:border-indigo-700 transition-all"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-sky-300">
                        {en.program?.code}
                      </span>
                      <h3 className="text-sm font-bold text-[#0B1F3B] dark:text-white mt-1.5 leading-snug">
                        {en.program?.title}
                      </h3>
                      <p className="text-[11.5px] text-slate-400 mt-0.5">
                        {en.program?.language} • {en.program?.level} • Asesor: {en.learning_class?.assessor?.name || 'Tim SEAQIL'}
                      </p>
                    </div>
                    <StatusBadge status={en.status} />
                  </div>
                  <div className="mt-3.5 flex items-center gap-3">
                    <div className="flex-1 h-2 rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#0B1F3B] via-indigo-600 to-sky-500 transition-all duration-500"
                        style={{ width: `${Math.min(100, en.progress_percent || 0)}%` }}
                      />
                    </div>
                    <span className="text-xs font-bold tabular-nums w-10 text-right text-[#0B1F3B] dark:text-white">
                      {en.progress_percent}%
                    </span>
                    <Link
                      href={`/asesi/programs?id=${en.program_id}`}
                      className="h-8 px-3 rounded-lg bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
                    >
                      Belajar <ArrowRight className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <div className="lg:col-span-5 space-y-5">
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#0B1F3B] dark:text-white">Ujian Tersedia</h2>
              <Link href="/asesi/exams" className="text-xs font-semibold text-indigo-600 dark:text-sky-400 hover:underline">
                Ruang Ujian →
              </Link>
            </div>
            {availableExams.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">Belum ada ujian aktif yang dijadwalkan saat ini.</p>
            ) : (
              <div className="space-y-2.5">
                {availableExams.map((ex: any) => (
                  <div
                    key={ex.id}
                    className="rounded-xl bg-slate-50 dark:bg-[#091229] border border-slate-200/70 dark:border-slate-800 p-3 flex items-center justify-between gap-2 text-xs hover:border-indigo-300 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#0B1F3B] dark:text-white truncate">{ex.title}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {ex.duration_minutes} menit • KKM {ex.passing_grade}
                      </div>
                    </div>
                    <Link
                      href="/asesi/exams"
                      className="h-8 px-3 rounded-lg bg-[#0B1F3B] hover:bg-[#153173] text-white font-semibold inline-flex items-center shrink-0 transition-colors"
                    >
                      Ikuti
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-sky-400" />
                <h2 className="text-sm font-bold text-[#0B1F3B] dark:text-white">Status Validasi &amp; Sertifikasi</h2>
              </div>
              <Link href="/asesi/certificates" className="text-xs font-semibold text-indigo-600 dark:text-sky-400 hover:underline">
                Sertifikat →
              </Link>
            </div>
            {validations.length === 0 ? (
              <p className="text-xs text-slate-400 py-2">Belum ada pengajuan validasi untuk akun Anda.</p>
            ) : (
              <div className="space-y-2">
                {validations.map((v: any) => (
                  <div
                    key={v.id}
                    className="rounded-xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/50 dark:bg-[#091229] p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#0B1F3B] dark:text-white truncate">{v.title}</span>
                      <StatusBadge status={v.status} />
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">{formatDateTime(v.submitted_at)}</div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
