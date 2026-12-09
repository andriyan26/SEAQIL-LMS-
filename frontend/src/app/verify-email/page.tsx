'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Loader2, MailCheck, Send, AlertCircle, Sun, Moon } from 'lucide-react';
import { SeaqilLogo } from '@/components/SeaqilLogo';
import { AuthShowcasePanel } from '@/components/AuthShowcasePanel';
import { OtpCodeInput } from '@/components/OtpCodeInput';
import { apiFetch } from '@/lib/api';
import { useTheme } from '@/lib/theme-context';
import { ApiError } from '@/types';

export default function VerifyEmailPage() {
  const params = useSearchParams();
  const { theme, toggleTheme } = useTheme();

  const [email, setEmail] = useState(params.get('email') || '');
  const [code, setCode] = useState('');
  const [token, setToken] = useState(params.get('token') || '');
  const [mode, setMode] = useState<'code' | 'token'>(params.get('token') ? 'token' : 'code');
  const [status, setStatus] = useState<'idle' | 'verified' | 'error'>('idle');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const verifyByPayload = async (payload: { token?: string; email?: string; code?: string }) => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await apiFetch<any>('/auth/verify-email', { method: 'POST', body: payload });
      setStatus('verified');
      setFeedback(res.message);
    } catch (err) {
      setStatus('error');
      setFeedback((err as ApiError).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = params.get('token');
    if (t) {
      verifyByPayload({ token: t });
    }
  }, [params]);

  const sendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);
    setStatus('idle');
    try {
      const res = await apiFetch<any>('/auth/resend-verification', {
        method: 'POST',
        body: { email: email.trim() },
      });
      setFeedback(res.message);
      if (res.dev_verification_code) setDevCode(res.dev_verification_code);
      if (res.dev_verification_token) setToken(res.dev_verification_token);
    } catch (err) {
      setStatus('error');
      setFeedback((err as ApiError).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-[#F4F6FB] dark:bg-[#050B1A] flex flex-col lg:grid lg:grid-cols-12">
      <div className="hidden lg:block lg:col-span-6 xl:col-span-7 p-3.5 xl:p-4 h-full">
        <AuthShowcasePanel />
      </div>

      <div className="flex-1 lg:col-span-6 xl:col-span-5 flex flex-col justify-between px-4 py-4 sm:px-8 sm:py-6 lg:px-10 xl:px-14 lg:h-full lg:overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="lg:hidden"><SeaqilLogo /></div>
          <Link href="/login" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0B1F3B] dark:hover:text-white">
            <ArrowLeft className="w-4 h-4" /> Kembali ke Login
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="w-8 h-8 rounded-full bg-white dark:bg-[#0D1730] border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className="w-full max-w-[430px] mx-auto my-auto py-6">
          <div className="rounded-[24px] bg-white dark:bg-[#0C162E] border border-slate-200/80 dark:border-slate-800 shadow-[0_20px_50px_-24px_rgba(11,31,59,0.16)] p-6 sm:p-8 animate-step-in">
            <div className="flex items-center justify-between mb-5">
              <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${status === 'verified' ? 'bg-emerald-50 text-emerald-600' : 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-sky-400'}`}>
                {status === 'verified' ? <CheckCircle2 className="w-6 h-6" /> : <MailCheck className="w-6 h-6" />}
              </div>
              <span className={`px-3 py-1 rounded-full text-[11px] font-bold ${status === 'verified' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
                {status === 'verified' ? 'Terverifikasi' : 'Belum Terverifikasi'}
              </span>
            </div>

            {status === 'verified' ? (
              <div className="space-y-4">
                <h1 className="text-2xl font-bold text-[#0B1F3B] dark:text-white">Email Terverifikasi</h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">{feedback}</p>
                <Link
                  href="/login"
                  className="btn-sheen inline-flex w-full h-12 items-center justify-center rounded-xl bg-gradient-to-r from-[#0B1F3B] to-[#3730A3] text-white text-sm font-semibold"
                >
                  Masuk ke SEAQIL
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <h1 className="text-2xl font-bold text-[#0B1F3B] dark:text-white">Verifikasi Email</h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Kirim kode 6 digit ke email akun Anda lalu konfirmasi di bawah ini.
                  </p>
                </div>

                {feedback && (
                  <div className={`rounded-xl px-3.5 py-2.5 text-xs border flex items-start gap-2 ${status === 'error' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-blue-50 text-blue-800 border-blue-200'}`}>
                    {status === 'error' && <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />}
                    <span>{feedback}</span>
                  </div>
                )}

                {devCode && (
                  <div className="rounded-xl bg-indigo-50/80 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 px-3.5 py-2.5 flex items-center justify-between text-xs text-indigo-900 dark:text-indigo-200">
                    <span>Kode (Dev): <strong className="font-mono text-sm tracking-widest ml-1">{devCode}</strong></span>
                    <button
                      type="button"
                      onClick={() => {
                        setCode(devCode);
                        verifyByPayload({ email: email.trim(), code: devCode });
                      }}
                      className="font-semibold text-indigo-700 dark:text-sky-300 hover:underline"
                    >
                      Isi &amp; Verifikasi
                    </button>
                  </div>
                )}

                <form onSubmit={sendCode} className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Alamat Email Akun</label>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="pending@seaqil.org"
                      className="flex-1 h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-sm"
                    />
                    <button
                      type="submit"
                      disabled={loading}
                      className="px-4 h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" /> Kirim
                    </button>
                  </div>
                </form>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {mode === 'code' ? 'Kode Verifikasi 6 Digit' : 'Token Tautan Verifikasi'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setMode((m) => (m === 'code' ? 'token' : 'code'))}
                      className="text-indigo-600 dark:text-sky-400 font-semibold hover:underline"
                    >
                      {mode === 'code' ? 'Pakai Token Tautan' : 'Pakai 6 Digit Kode'}
                    </button>
                  </div>

                  {mode === 'code' ? (
                    <OtpCodeInput
                      value={code}
                      onChange={setCode}
                      onComplete={(c) => email.trim() && verifyByPayload({ email: email.trim(), code: c })}
                      disabled={loading}
                      hasError={status === 'error'}
                      autoFocus={false}
                    />
                  ) : (
                    <input
                      type="text"
                      value={token}
                      onChange={(e) => setToken(e.target.value)}
                      placeholder="Tempel token tautan verifikasi..."
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-xs font-mono"
                    />
                  )}

                  <button
                    type="button"
                    disabled={loading || (mode === 'code' ? code.length < 6 || !email.trim() : !token.trim())}
                    onClick={() =>
                      mode === 'code'
                        ? verifyByPayload({ email: email.trim(), code })
                        : verifyByPayload({ token: token.trim() })
                    }
                    className="btn-sheen w-full h-12 rounded-xl bg-gradient-to-r from-[#0B1F3B] to-[#3730A3] text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Verifikasi Sekarang'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="text-[11px] text-slate-400 text-center lg:text-left">
          © 2026 SEAQIL • SEAMEO QITEP in Language
        </div>
      </div>
    </div>
  );
}
