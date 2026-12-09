'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Award, Printer, ExternalLink, Copy, Check, Sparkles } from 'lucide-react';
import { apiFetch, formatDate, getApiDownloadUrl } from '@/lib/api';
import { Card, EmptyState, LoadingScreen, PageHeader, StatusBadge, useToast } from '@/components/ui';

export default function AsesiCertificatesPage() {
  const toast = useToast();
  const [certs, setCerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    apiFetch('/certificates')
      .then((res) => setCerts(res.data || []))
      .catch((err: any) => toast.push('error', err?.message || 'Gagal memuat sertifikat.'))
      .finally(() => setLoading(false));
  }, [toast]);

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

  if (loading) return <LoadingScreen label="Memuat sertifikat resmi Anda..." />;

  return (
    <div className="space-y-5 animate-page-in">
      <PageHeader
        eyebrow="Sertifikasi Kompetensi"
        title="Sertifikat Resmi Anda"
        description="Sertifikat diterbitkan secara resmi oleh SEAMEO QITEP in Language setelah hasil program disetujui di Validation Center."
      />

      {certs.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Award className="w-6 h-6" />}
            title="Belum Ada Sertifikat Diterbitkan"
            description="Selesaikan seluruh modul pembelajaran, ujian digital, dan tunggu persetujuan akhir Validation Center untuk memperoleh sertifikat resmi Anda."
          />
        </Card>
      ) : (
        <div className="grid xl:grid-cols-2 gap-5">
          {certs.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl overflow-hidden bg-white dark:bg-[#0C162E] border border-slate-200/80 dark:border-slate-800 shadow-[0_4px_20px_-8px_rgba(11,31,59,0.12)] hover:border-indigo-300/80 transition-all duration-200"
            >
              <div className="bg-gradient-to-r from-[#0B1F3B] via-[#153173] to-[#2B3E94] px-5 py-3.5 text-white flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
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

              <div className="p-5 flex flex-col sm:flex-row gap-5 justify-between">
                <div className="space-y-3 flex-1 min-w-0 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <h2 className="text-base font-bold text-[#0B1F3B] dark:text-white leading-snug">{c.program_title}</h2>
                    <div className="flex flex-wrap items-center gap-2 text-xs pt-1">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-sky-300 font-semibold">
                        <Sparkles className="w-3 h-3" /> {c.grade}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#0B1F3B] dark:text-white font-bold tabular-nums">
                        Nilai {c.score}
                      </span>
                      <span className="text-[11px] text-slate-400">Terbit: {formatDate(c.issued_at)}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <a
                      href={getApiDownloadUrl(`/certificates/${c.id}/printable`)}
                      target="_blank"
                      rel="noreferrer"
                      className="h-8 px-3 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Printer className="w-3.5 h-3.5" /> Unduh PDF / Cetak
                    </a>
                    <Link
                      href={`/certificates/verify/${encodeURIComponent(c.verification_code)}`}
                      className="h-8 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-indigo-400 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Verifikasi Publik
                    </Link>
                    <button
                      type="button"
                      onClick={() => copyCode(c.verification_code)}
                      className="h-8 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[#0B1F3B] text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                    >
                      {copiedCode === c.verification_code ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      Salin Kode
                    </button>
                  </div>
                </div>
                <div className="flex sm:flex-col items-center justify-center gap-2 shrink-0 rounded-2xl bg-slate-50 dark:bg-[#091229] p-3.5 border border-slate-200/75 dark:border-slate-800">
                  {c.qr_svg && (
                    <div
                      dangerouslySetInnerHTML={{ __html: c.qr_svg }}
                      className="w-24 h-24 rounded-lg bg-white p-1.5 shadow-sm [&>svg]:w-full [&>svg]:h-full"
                    />
                  )}
                  <span className="font-mono text-[10.5px] font-bold text-[#0B1F3B] dark:text-sky-300">
                    {c.verification_code}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
