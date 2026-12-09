'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Award,
  Plus,
  Printer,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
  Search,
  Copy,
  Check,
  GraduationCap,
  CheckCircle2,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { apiFetch, formatDate, getApiDownloadUrl } from '@/lib/api';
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

export default function AdminCertificatesPage() {
  const toast = useToast();
  const [certs, setCerts] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [programs, setPrograms] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [programFilter, setProgramFilter] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [issueOpen, setIssueOpen] = useState(false);
  const [userId, setUserId] = useState('');
  const [programId, setProgramId] = useState('');
  const [eligibility, setEligibility] = useState<any>(null);
  const [checking, setChecking] = useState(false);
  const [issuing, setIssuing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, uRes, pRes] = await Promise.all([
        apiFetch('/certificates'),
        apiFetch('/users?role=ASESI&per_page=100'),
        apiFetch('/programs'),
      ]);
      setCerts(cRes.data || []);
      setUsers(uRes.data || []);
      setPrograms(pRes.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const checkEligibility = useCallback(async (uid: string, pid: string) => {
    if (!uid || !pid) return;
    setChecking(true);
    try {
      const res = await apiFetch('/certificates/check-eligibility', {
        method: 'POST',
        body: { user_id: Number(uid), program_id: Number(pid) },
      });
      setEligibility(res.data);
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setChecking(false);
    }
  }, [toast]);

  // Auto-check eligibility smoothly as soon as both fields are chosen
  useEffect(() => {
    if (issueOpen && userId && programId) {
      checkEligibility(userId, programId);
    } else {
      setEligibility(null);
    }
  }, [issueOpen, userId, programId, checkEligibility]);

  const issue = async () => {
    setIssuing(true);
    try {
      const res = await apiFetch('/certificates/issue', {
        method: 'POST',
        body: { user_id: Number(userId), program_id: Number(programId) },
      });
      toast.push('success', res.message || 'Sertifikat resmi SEAQIL berhasil diterbitkan.');
      setIssueOpen(false);
      setUserId('');
      setProgramId('');
      setEligibility(null);
      load();
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setIssuing(false);
    }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      toast.push('success', `Kode verifikasi ${code} disalin.`);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      toast.push('info', `Kode verifikasi: ${code}`);
    }
  };

  const filteredCerts = useMemo(() => {
    return certs.filter((c) => {
      if (programFilter && String(c.program_id) !== programFilter && c.program_title !== programFilter) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${c.recipient_name || ''} ${c.certificate_number || ''} ${c.verification_code || ''} ${c.program_title || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [certs, search, programFilter]);

  const activeCount = certs.filter((c) => c.status === 'active').length;
  const uniquePrograms = new Set(certs.map((c) => c.program_title)).size;

  return (
    <div className="space-y-4 animate-page-in">
      <PageHeader
        eyebrow="Certificate Management"
        title="Sertifikat Resmi SEAQIL"
        description="Penerbitan sertifikat digital ber-QR verifikasi publik pasca persetujuan Validation Center."
        actions={
          <button
            type="button"
            onClick={() => {
              setUserId('');
              setProgramId('');
              setEligibility(null);
              setIssueOpen(true);
            }}
            className="btn-sheen h-9 px-4 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Terbitkan Sertifikat
          </button>
        }
      />

      {/* Compact Executive Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <StatCard label="Total Sertifikat Terbit" value={certs.length} subtext="Kredensial digital resmi" icon={<Award className="w-5 h-5" />} accent="navy" />
        <StatCard label="Status Aktif & Valid" value={activeCount} subtext="Terverifikasi QR publik" icon={<CheckCircle2 className="w-5 h-5" />} accent="emerald" />
        <StatCard label="Program Tersertifikasi" value={uniquePrograms} subtext={`Dari ${programs.length} program SEAQIL`} icon={<GraduationCap className="w-5 h-5" />} accent="indigo" />
      </div>

      {/* Search & Filter Bar */}
      <Card padding="p-3.5">
        <div className="grid sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-8 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama penerima, nomor sertifikat, atau kode verifikasi..."
              className="w-full h-9 pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-xs focus:outline-none focus:border-indigo-500"
            />
          </div>
          <select
            value={programFilter}
            onChange={(e) => setProgramFilter(e.target.value)}
            className="sm:col-span-4 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-xs font-medium"
          >
            <option value="">Semua Program</option>
            {programs.map((p) => (
              <option key={p.id} value={p.title}>
                {p.code} — {p.title}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {/* Certificates Grid */}
      {loading ? (
        <LoadingScreen label="Memuat arsip sertifikat SEAQIL..." />
      ) : filteredCerts.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Award className="w-6 h-6" />}
            title={certs.length === 0 ? 'Belum ada sertifikat diterbitkan' : 'Sertifikat tidak ditemukan'}
            description={
              certs.length === 0
                ? 'Terbitkan sertifikat digital pertama untuk peserta yang telah disetujui di Validation Center.'
                : 'Coba ubah kata kunci pencarian atau filter program.'
            }
            action={
              certs.length === 0 ? (
                <button
                  type="button"
                  onClick={() => setIssueOpen(true)}
                  className="h-9 px-4 rounded-xl bg-[#0B1F3B] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" /> Terbitkan Sertifikat
                </button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="grid xl:grid-cols-2 gap-5">
          {filteredCerts.map((c) => (
            <div
              key={c.id}
              className="group rounded-2xl overflow-hidden bg-white dark:bg-[#0C162E] border border-slate-200/80 dark:border-slate-800 shadow-[0_4px_20px_-8px_rgba(11,31,59,0.12)] hover:shadow-[0_14px_34px_-14px_rgba(11,31,59,0.2)] hover:border-indigo-300/80 dark:hover:border-indigo-700 transition-all duration-200"
            >
              {/* Institutional Navy-Indigo Ribbon */}
              <div className="relative bg-gradient-to-r from-[#0B1F3B] via-[#153173] to-[#2B3E94] px-5 py-3.5 text-white flex items-center justify-between gap-2 overflow-hidden">
                <div className="pointer-events-none absolute -right-6 -top-6 w-24 h-24 rounded-full bg-sky-400/15 blur-xl" />
                <div className="flex items-center gap-2.5 min-w-0 relative">
                  <div className="w-7 h-7 rounded-lg bg-white/15 backdrop-blur-sm flex items-center justify-center shrink-0">
                    <Award className="w-4 h-4 text-sky-300" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[9.5px] uppercase tracking-[0.14em] text-sky-200/80 font-semibold">
                      SEAMEO QITEP in Language
                    </div>
                    <div className="font-mono text-xs font-bold truncate">{c.certificate_number}</div>
                  </div>
                </div>
                <StatusBadge status={c.status} />
              </div>

              {/* Card Body */}
              <div className="p-5 flex flex-col sm:flex-row gap-5 justify-between items-stretch">
                <div className="flex flex-col justify-between flex-1 min-w-0 space-y-3">
                  <div className="space-y-1.5">
                    <div className="text-[10.5px] uppercase tracking-wider text-slate-400 font-semibold">Diberikan Kepada</div>
                    <h3 className="text-lg font-bold text-[#0B1F3B] dark:text-white leading-tight truncate">
                      {c.recipient_name}
                    </h3>
                    <p className="text-xs text-indigo-700 dark:text-sky-300 font-semibold leading-snug">
                      {c.program_title}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-sky-300 font-semibold">
                      <Sparkles className="w-3 h-3" /> {c.grade}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#0B1F3B] dark:text-white font-bold tabular-nums">
                      Nilai {c.score}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Terbit: <strong className="text-slate-600 dark:text-slate-300">{formatDate(c.issued_at)}</strong>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <a
                      href={getApiDownloadUrl(`/certificates/${c.id}/printable`)}
                      target="_blank"
                      rel="noreferrer"
                      className="h-8 px-3 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Printer className="w-3.5 h-3.5" /> PDF / Cetak
                    </a>
                    <Link
                      href={`/certificates/verify/${encodeURIComponent(c.verification_code)}`}
                      className="h-8 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-indigo-400 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Verifikasi
                    </Link>
                    <button
                      type="button"
                      onClick={() => copyCode(c.verification_code)}
                      className="h-8 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[#0B1F3B] dark:hover:text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                      title="Salin kode verifikasi"
                    >
                      {copiedCode === c.verification_code ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      Salin Kode
                    </button>
                  </div>
                </div>

                {/* Framed QR Verification Box */}
                <div className="flex sm:flex-col items-center justify-center gap-2 shrink-0 rounded-2xl bg-slate-50 dark:bg-[#091229] p-3.5 border border-slate-200/75 dark:border-slate-800">
                  {c.qr_svg && (
                    <div
                      dangerouslySetInnerHTML={{ __html: c.qr_svg }}
                      className="w-24 h-24 rounded-lg bg-white p-1.5 shadow-sm [&>svg]:w-full [&>svg]:h-full"
                    />
                  )}
                  <div className="text-center">
                    <div className="text-[9.5px] uppercase tracking-wider text-slate-400 font-semibold">Kode Verifikasi</div>
                    <span className="font-mono text-[10.5px] font-bold text-[#0B1F3B] dark:text-sky-300">
                      {c.verification_code}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Upgraded Issue Certificate Modal */}
      <Modal
        open={issueOpen}
        onClose={() => setIssueOpen(false)}
        title="Terbitkan Sertifikat Resmi SEAQIL"
        subtitle="Sistem memverifikasi kelulusan dan persetujuan Validation Center sebelum nomor & QR sertifikat dibuat."
      >
        <div className="space-y-4">
          <FormField label="Peserta (Asesi)" required>
            <select value={userId} onChange={(e) => setUserId(e.target.value)} className={inputClass}>
              <option value="">— Pilih Asesi —</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email})
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Program Pelatihan" required>
            <select value={programId} onChange={(e) => setProgramId(e.target.value)} className={inputClass}>
              <option value="">— Pilih Program —</option>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.title}
                </option>
              ))}
            </select>
          </FormField>

          {/* Auto Eligibility Panel */}
          {checking && (
            <div className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 dark:bg-indigo-950/30 p-3.5 text-xs text-indigo-700 dark:text-sky-300 flex items-center gap-2.5">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              Memeriksa kelayakan peserta dan status persetujuan Validation Center...
            </div>
          )}

          {!checking && eligibility && (
            <div
              className={`rounded-xl p-4 text-xs border flex items-start gap-3 ${
                eligibility.eligible
                  ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                  : 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
              }`}
            >
              {eligibility.eligible ? (
                <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <div className="font-bold text-[13px]">
                  {eligibility.eligible ? 'Memenuhi Syarat Penerbitan' : 'Belum Memenuhi Syarat'}
                </div>
                <p className="leading-relaxed opacity-90">{eligibility.reason}</p>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              disabled={!userId || !programId || checking}
              onClick={() => checkEligibility(userId, programId)}
              className="text-xs font-semibold text-indigo-600 dark:text-sky-400 hover:underline disabled:opacity-40"
            >
              Cek Ulang Kelayakan
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIssueOpen(false)}
                className="px-4 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!eligibility?.eligible || issuing}
                onClick={issue}
                className="btn-sheen px-5 h-9 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
              >
                {issuing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Terbitkan Sertifikat
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
