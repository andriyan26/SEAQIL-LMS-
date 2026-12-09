'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Download,
  FileText,
  RefreshCw,
  Search,
  RotateCcw,
  ClipboardCheck,
  Users,
  BookOpen,
  UserCheck,
  ShieldCheck,
  GraduationCap,
  Layers,
  ListChecks,
  Activity,
  Award,
  Table2,
} from 'lucide-react';
import { apiFetch, getApiDownloadUrl } from '@/lib/api';
import { Card, EmptyState, LoadingScreen, PageHeader, StatusBadge } from '@/components/ui';

const REPORT_TYPES = [
  { key: 'exams', label: 'Hasil Ujian', icon: <ClipboardCheck className="w-3.5 h-3.5" /> },
  { key: 'enrollments', label: 'Pendaftaran', icon: <GraduationCap className="w-3.5 h-3.5" /> },
  { key: 'learning', label: 'Progres Modul', icon: <BookOpen className="w-3.5 h-3.5" /> },
  { key: 'assessments', label: 'Asesmen', icon: <Award className="w-3.5 h-3.5" /> },
  { key: 'assessor_activity', label: 'Asesor', icon: <UserCheck className="w-3.5 h-3.5" /> },
  { key: 'validations', label: 'Validasi', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
  { key: 'users', label: 'Pengguna', icon: <Users className="w-3.5 h-3.5" /> },
  { key: 'programs', label: 'Program', icon: <Layers className="w-3.5 h-3.5" /> },
  { key: 'quizzes', label: 'Tugas', icon: <ListChecks className="w-3.5 h-3.5" /> },
  { key: 'system_activity', label: 'Audit Sistem', icon: <Activity className="w-3.5 h-3.5" /> },
];

const KNOWN_BADGE_VALUES = new Set([
  'active',
  'inactive',
  'pending',
  'pending_verification',
  'suspended',
  'locked',
  'published',
  'draft',
  'ongoing',
  'in_progress',
  'in_review',
  'completed',
  'submitted',
  'auto_submitted',
  'submitted_for_validation',
  'graded',
  'approved',
  'rejected',
  'revision_required',
  'competent',
  'not_yet_competent',
  'needs_review',
  'normal',
  'warning_1',
  'warning_2',
  'warning_3',
  'escalated',
  'terminated',
  'online',
  'disconnected',
  'expired',
  'closed',
]);

function renderCellValue(col: string, rawVal: any) {
  if (rawVal === null || rawVal === undefined || rawVal === '') {
    return <span className="text-slate-400">—</span>;
  }
  const str = String(rawVal).trim();
  const lower = str.toLowerCase();
  const colLower = col.toLowerCase();

  // Render known backend enum strings cleanly with StatusBadge
  if (KNOWN_BADGE_VALUES.has(lower)) {
    return <StatusBadge status={lower} />;
  }

  // Render pass/result words nicely
  if (lower === 'lulus' || lower === 'kompeten' || lower === 'ya' || lower === 'berhasil') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
        {str}
      </span>
    );
  }
  if (lower === 'tidak lulus' || lower === 'belum kompeten' || lower === 'gagal') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800">
        {str}
      </span>
    );
  }
  if (lower === 'menunggu') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800">
        {str}
      </span>
    );
  }

  // Numeric score/percentage columns get crisp tabular styling
  if (
    colLower.includes('skor') ||
    colLower.includes('nilai') ||
    colLower.includes('progres') ||
    colLower.includes('total') ||
    colLower.includes('jumlah')
  ) {
    return <span className="font-semibold tabular-nums text-[#0B1F3B] dark:text-white">{str}</span>;
  }

  return <span>{str}</span>;
}

export default function AdminReportsPage() {
  const [type, setType] = useState('exams');
  const [programId, setProgramId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [tableSearch, setTableSearch] = useState('');
  const [programs, setPrograms] = useState<any[]>([]);
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const buildQuery = useCallback(() => {
    const qs = new URLSearchParams({ type });
    if (programId) qs.set('program_id', programId);
    if (dateFrom) qs.set('date_from', dateFrom);
    if (dateTo) qs.set('date_to', dateTo);
    return qs.toString();
  }, [type, programId, dateFrom, dateTo]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`/reports?${buildQuery()}`);
      setReport(res.data);
    } finally {
      setLoading(false);
    }
  }, [buildQuery]);

  useEffect(() => {
    apiFetch('/programs')
      .then((r) => setPrograms(r.data || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const columns: string[] = report?.columns || [];
  const allRows: any[][] = report?.rows || [];

  const filteredRows = useMemo(() => {
    if (!tableSearch.trim()) return allRows;
    const q = tableSearch.toLowerCase();
    return allRows.filter((row) => row.some((cell) => String(cell ?? '').toLowerCase().includes(q)));
  }, [allRows, tableSearch]);

  const hasFilters = Boolean(programId || dateFrom || dateTo || tableSearch);

  const resetFilters = () => {
    setProgramId('');
    setDateFrom('');
    setDateTo('');
    setTableSearch('');
  };

  return (
    <div className="space-y-4 animate-page-in">
      <PageHeader
        eyebrow="Reports & Analytics"
        title="Laporan Terpadu"
        description="Pilih kategori laporan, saring program atau rentang tanggal, lalu ekspor ke Excel (CSV UTF-8) atau PDF."
        actions={
          <div className="flex items-center gap-2">
            <a
              href={getApiDownloadUrl(`/reports/export?${buildQuery()}&format=csv`)}
              className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" /> Excel (CSV)
            </a>
            <a
              href={getApiDownloadUrl(`/reports/export?${buildQuery()}&format=pdf`)}
              target="_blank"
              rel="noreferrer"
              className="btn-sheen h-9 px-3.5 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5" /> PDF / Cetak
            </a>
          </div>
        }
      />

      {/* Sleek Single-Row Scrollable Category Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sidebar-scroll">
        {REPORT_TYPES.map((r) => {
          const active = type === r.key;
          return (
            <button
              key={r.key}
              type="button"
              onClick={() => {
                setType(r.key);
                setTableSearch('');
              }}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all duration-150 ${
                active
                  ? 'bg-[#0B1F3B] dark:bg-indigo-600 text-white border-transparent shadow-sm'
                  : 'bg-white dark:bg-[#0C162E] border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-indigo-300'
              }`}
            >
              <span className={active ? 'text-sky-300 dark:text-white' : 'text-indigo-500'}>{r.icon}</span>
              {r.label}
            </button>
          );
        })}
      </div>

      {/* Structured Labeled Filter Bar */}
      <Card padding="p-4">
        <div className="grid sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-3 space-y-1">
            <label className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Program</label>
            <select
              value={programId}
              onChange={(e) => setProgramId(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-xs font-medium text-[#0B1F3B] dark:text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="">Semua Program</option>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.title}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2 space-y-1">
            <label className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Dari Tanggal</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-xs text-[#0B1F3B] dark:text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="lg:col-span-2 space-y-1">
            <label className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Sampai Tanggal</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-xs text-[#0B1F3B] dark:text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="lg:col-span-3 space-y-1">
            <label className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Cari di Tabel</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="Nama peserta, ujian, status..."
                className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-xs text-[#0B1F3B] dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="lg:col-span-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={load}
              className="flex-1 h-9 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Terapkan
            </button>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                title="Reset semua filter"
                className="h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[#0B1F3B] hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </Card>

      {/* Report Data Table (Desktop) + Responsive Cards (Mobile) */}
      <Card padding="p-0" className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#0B1F3B] dark:text-white">{report?.title || 'Laporan'}</h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Menampilkan <strong className="text-slate-600 dark:text-slate-300 tabular-nums">{filteredRows.length}</strong> dari{' '}
              <span className="tabular-nums">{allRows.length}</span> baris data
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            {columns.length} kolom
          </span>
        </div>

        {loading ? (
          <LoadingScreen label="Menyusun laporan..." />
        ) : filteredRows.length === 0 ? (
          <EmptyState
            icon={<Table2 className="w-5 h-5" />}
            title="Tidak ada data pada filter ini"
            description="Coba longgarkan rentang tanggal, pilih semua program, atau hapus kata kunci pencarian."
            action={
              hasFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-3.5 h-8 rounded-lg bg-[#0B1F3B] text-white text-xs font-semibold"
                >
                  Reset Filter
                </button>
              ) : undefined
            }
          />
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/90 dark:bg-[#091229] border-b border-slate-200/80 dark:border-slate-800 text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                    {columns.map((col) => (
                      <th key={col} className="py-3 px-4 whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRows.map((row, i) => (
                    <tr key={i} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors">
                      {row.map((val, j) => (
                        <td
                          key={j}
                          className={`py-3 px-4 whitespace-nowrap ${
                            j === 0 ? 'font-semibold text-[#0B1F3B] dark:text-white' : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {renderCellValue(columns[j] || '', val)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRows.map((row, i) => (
                <div key={i} className="p-4 space-y-2 text-xs">
                  <div className="font-bold text-sm text-[#0B1F3B] dark:text-white">{String(row[0] ?? '—')}</div>
                  <div className="grid grid-cols-2 gap-2">
                    {row.slice(1).map((val, j) => (
                      <div key={j} className="rounded-lg bg-slate-50 dark:bg-[#091229] px-2.5 py-1.5">
                        <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                          {columns[j + 1]}
                        </div>
                        <div className="mt-0.5 text-slate-700 dark:text-slate-200">
                          {renderCellValue(columns[j + 1] || '', val)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
