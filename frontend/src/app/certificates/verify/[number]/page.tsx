'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Award, CheckCircle2, Search, ShieldAlert, ArrowLeft, Calendar, Building2, Copy, Check } from 'lucide-react';
import { SeaqilLogo } from '@/components/SeaqilLogo';
import { apiFetch, formatDate } from '@/lib/api';
import { LoadingScreen } from '@/components/ui';

export default function CertificateVerifyPage() {
  const params = useParams();
  const router = useRouter();
  const rawCode = String(params?.number || '');
  const [searchCode, setSearchCode] = useState(decodeURIComponent(rawCode));
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<any>(null);
  const [notFound, setNotFound] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!rawCode) return;
    setLoading(true);
    setNotFound(false);
    apiFetch(`/certificates/verify/${encodeURIComponent(rawCode)}`)
      .then((res) => setResult(res))
      .catch(() => {
        setResult(null);
        setNotFound(true);
      })
      .finally(() => setLoading(false));
  }, [rawCode]);

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchCode.trim()) {
      router.push(`/certificates/verify/${encodeURIComponent(searchCode.trim())}`);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6FB] dark:bg-[#050B1A] seaqil-subtle-dots py-8 sm:py-10 px-4">
      <div className="max-w-2xl mx-auto animate-page-in">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <SeaqilLogo />
          <Link href="/login" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#0C162E] border border-slate-200 dark:border-slate-800 text-xs font-semibold text-indigo-600 dark:text-sky-400 hover:border-indigo-400 transition-colors">
            <ArrowLeft className="w-3.5 h-3.5" /> Portal Login SEAQIL
          </Link>
        </div>

        <form onSubmit={handleLookup} className="mb-3 flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchCode}
              onChange={(e) => setSearchCode(e.target.value)}
              placeholder="Masukkan Nomor Sertifikat atau Kode Verifikasi..."
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C162E] text-sm focus:outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 transition-all"
            />
          </div>
          <button type="submit" className="btn-sheen px-5 h-11 rounded-xl bg-[#0B1F3B] text-white text-sm font-semibold hover:bg-[#153173] shrink-0">
            Periksa
          </button>
        </form>
        <div className="mb-5 flex items-center gap-2 text-[11px] text-slate-400">
          <span>Contoh verifikasi:</span>
          <button
            type="button"
            onClick={() => {
              setSearchCode('SQV-SEAQIL2026');
              router.push('/certificates/verify/SQV-SEAQIL2026');
            }}
            className="font-mono font-semibold text-indigo-600 dark:text-sky-400 hover:underline"
          >
            SQV-SEAQIL2026
          </button>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#0C162E] border border-slate-200/80 dark:border-slate-800 shadow-elevated overflow-hidden">
          {loading ? (
            <LoadingScreen label="Memverifikasi keaslian sertifikat pada basis data SEAQIL..." />
          ) : notFound || !result?.data ? (
            <div className="p-10 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 mx-auto flex items-center justify-center">
                <ShieldAlert className="w-7 h-7" />
              </div>
              <h1 className="text-xl font-bold text-[#0B1F3B] dark:text-white">Sertifikat Tidak Ditemukan</h1>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Kode atau nomor sertifikat <strong>{decodeURIComponent(rawCode)}</strong> tidak terdaftar di sistem resmi SEAQIL.
              </p>
            </div>
          ) : (
            <div>
              <div className="bg-gradient-to-r from-[#0B1F3B] via-[#153173] to-[#3730A3] px-7 py-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-400/20 border border-emerald-300/40 flex items-center justify-center">
                    <CheckCircle2 className="w-7 h-7 text-emerald-300" />
                  </div>
                  <div>
                    <div className="text-[11px] uppercase tracking-[0.16em] text-emerald-300 font-semibold">
                      Sertifikat Resmi Terverifikasi
                    </div>
                    <h1 className="text-lg font-bold">{result.data.certificate_number}</h1>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-300/40 px-3 py-1 text-xs font-semibold text-emerald-200 self-start sm:self-center">
                  <Award className="w-3.5 h-3.5" /> Status: {result.valid ? 'Sah & Aktif' : 'Dicabut'}
                </span>
              </div>

              <div className="p-7 grid sm:grid-cols-3 gap-6">
                <div className="sm:col-span-2 space-y-4">
                  <div>
                    <div className="text-xs text-slate-400">Nama Penerima</div>
                    <div className="text-xl font-bold text-[#0B1F3B] dark:text-white mt-0.5">{result.data.recipient_name}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Program Kompetensi</div>
                    <div className="text-sm font-semibold text-indigo-700 dark:text-indigo-300 mt-0.5">{result.data.program_title}</div>
                  </div>
                  <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <div className="text-xs text-slate-400">Predikat &amp; Nilai</div>
                      <div className="text-sm font-semibold text-[#0B1F3B] dark:text-white mt-0.5">
                        {result.data.grade} ({result.data.score})
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-400 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" /> Tanggal Terbit
                      </div>
                      <div className="text-sm font-semibold text-[#0B1F3B] dark:text-white mt-0.5">
                        {formatDate(result.data.issued_at)}
                      </div>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-start gap-2 text-xs text-slate-500">
                    <Building2 className="w-4 h-4 shrink-0 mt-0.5 text-indigo-500" />
                    <div>
                      Diterbitkan oleh <strong>{result.data.issued_by_name}</strong> ({result.data.issued_by_title}) — {result.data.organization}.
                    </div>
                  </div>
                </div>

                <div className="flex flex-col items-center justify-center rounded-2xl bg-slate-50 dark:bg-[#091229] border border-slate-200/80 dark:border-slate-800 p-4">
                  {result.data.qr_svg && (
                    <div dangerouslySetInnerHTML={{ __html: result.data.qr_svg }} className="w-28 h-28 rounded-xl bg-white p-2 shadow-sm [&>svg]:w-full [&>svg]:h-full" />
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard?.writeText(result.data.verification_code);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1800);
                    }}
                    className="mt-2.5 inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#0B1F3B] dark:text-sky-300 hover:underline"
                  >
                    {result.data.verification_code}
                    {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3 opacity-60" />}
                  </button>
                  <div className="text-[10px] text-slate-400 text-center mt-0.5">QR Code Keaslian Digital</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
