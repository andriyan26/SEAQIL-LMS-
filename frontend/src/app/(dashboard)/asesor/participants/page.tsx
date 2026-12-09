'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  UserCheck,
  Building2,
  BookOpen,
  Search,
  Users,
  Layers,
  CheckCircle2,
  ArrowRight,
  Calendar,
} from 'lucide-react';
import { apiFetch, formatDate } from '@/lib/api';
import { Card, EmptyState, LoadingScreen, PageHeader, StatCard, StatusBadge, useToast } from '@/components/ui';

export default function AssessorParticipantsPage() {
  const toast = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [programFilter, setProgramFilter] = useState('');

  useEffect(() => {
    apiFetch('/assessments/participants')
      .then((res) => setRows(res.data || []))
      .catch((err: any) => toast.push('error', err?.message || 'Gagal memuat peserta binaan.'))
      .finally(() => setLoading(false));
  }, [toast]);

  const programs = useMemo(() => {
    const map = new Map<string, string>();
    rows.forEach((r) => {
      if (r.program?.title) map.set(String(r.program.id || r.program.title), r.program.title);
    });
    return Array.from(map.entries());
  }, [rows]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (programFilter && String(r.program?.id || r.program?.title) !== programFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${r.asesi?.name || ''} ${r.asesi?.email || ''} ${r.asesi?.profile?.institution || ''} ${r.program?.title || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, search, programFilter]);

  if (loading) return <LoadingScreen label="Memuat peserta binaan Anda..." />;

  const activeCount = rows.filter((r) => r.status === 'active').length;
  const initialsOf = (name = '') =>
    name
      .split(' ')
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase();

  return (
    <div className="space-y-4 animate-page-in">
      <PageHeader
        eyebrow="Lingkup Penugasan Asesor"
        title="Peserta (Asesi) Binaan"
        description="Daftar peserta yang berada dalam lingkup bimbingan dan penilaian resmi Anda."
        actions={
          <Link
            href="/asesor/assessments"
            className="btn-sheen h-9 px-4 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            Buka Meja Penilaian <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <StatCard label="Total Peserta Binaan" value={rows.length} subtext="Lingkup penugasan Anda" icon={<Users className="w-5 h-5" />} accent="navy" />
        <StatCard label="Status Aktif" value={activeCount} subtext="Sedang mengikuti program" icon={<CheckCircle2 className="w-5 h-5" />} accent="emerald" />
        <StatCard label="Program Diampu" value={programs.length} subtext="Sesuai kebijakan least-privilege" icon={<Layers className="w-5 h-5" />} accent="indigo" />
      </div>

      {/* Search & Program Filter */}
      <Card padding="p-3.5">
        <div className="grid sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-8 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama peserta, email, atau instansi..."
              className="w-full h-9 pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-xs focus:outline-none focus:border-indigo-500"
            />
          </div>
          <select
            value={programFilter}
            onChange={(e) => setProgramFilter(e.target.value)}
            className="sm:col-span-4 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-xs font-medium"
          >
            <option value="">Semua Program Binaan</option>
            {programs.map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<UserCheck className="w-6 h-6" />}
            title="Peserta binaan tidak ditemukan"
            description="Belum ada peserta yang ditugaskan pada filter atau kata kunci ini."
          />
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((r) => (
            <Card key={r.id} className="flex flex-col justify-between gap-3.5 hover:border-indigo-300/80">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0B1F3B] to-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                      {initialsOf(r.asesi?.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#0B1F3B] dark:text-white truncate">{r.asesi?.name}</div>
                      <div className="text-[11px] text-slate-400 truncate">{r.asesi?.email}</div>
                    </div>
                  </div>
                  <StatusBadge status={r.status} />
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-start gap-2">
                    <BookOpen className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                    <strong className="text-[#0B1F3B] dark:text-white leading-snug">{r.program?.title}</strong>
                  </div>
                  <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                    <Building2 className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">{r.asesi?.profile?.institution || 'Instansi Mitra SEAQIL'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <Calendar className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {r.learning_class?.name || 'Kelas Umum'} • Ditugaskan {formatDate(r.assigned_at)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end">
                <Link
                  href="/asesor/assessments"
                  className="text-xs font-semibold text-indigo-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                >
                  Lihat Penilaian <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
