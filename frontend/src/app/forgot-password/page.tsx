'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, KeyRound, Loader2, Mail, ShieldCheck, Sun, Moon, AlertCircle } from 'lucide-react';
import { SeaqilLogo } from '@/components/SeaqilLogo';
import { AuthShowcasePanel } from '@/components/AuthShowcasePanel';
import { apiFetch } from '@/lib/api';
import { useTheme } from '@/lib/theme-context';
import { ApiError } from '@/types';

export default function ForgotPasswordPage() {
  const params = useSearchParams();
  const { theme, toggleTheme } = useTheme();

  const initialToken = params.get('token') || '';
  const initialEmail = params.get('email') || '';

  const [email, setEmail] = useState(initialEmail);
  const [token, setToken] = useState(initialToken);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [step, setStep] = useState<'request' | 'reset' | 'done'>(initialToken ? 'reset' : 'request');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [devToken, setDevToken] = useState<string | null>(null);

  const checks = useMemo(
    () => [
      { label: '8+ karakter', ok: password.length >= 8 },
      { label: 'Besar & kecil', ok: /[A-Z]/.test(password) && /[a-z]/.test(password) },
      { label: 'Angka', ok: /\d/.test(password) },
      { label: 'Simbol (!@#)', ok: /[^A-Za-z0-9]/.test(password) },
    ],
    [password]
  );

  const strengthCount = checks.filter((c) => c.ok).length;

  const requestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<any>('/auth/forgot-password', {
        method: 'POST',
        body: { email: email.trim() },
      });
      setMessage(res.message);
      if (res.dev_reset_token) {
        setDevToken(res.dev_reset_token);
        setToken(res.dev_reset_token);
      }
      setStep('reset');
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setLoading(false);
    }
  };

  const submitReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<any>('/auth/reset-password', {
        method: 'POST',
        body: { email: email.trim(), token: token.trim(), password, password_confirmation: confirm },
      });
      setMessage(res.message);
      setStep('done');
    } catch (err) {
      setError((err as ApiError).message);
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
            {step === 'done' ? (
              <div className="text-center py-4 space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h1 className="text-xl font-bold text-[#0B1F3B] dark:text-white">Kata Sandi Diperbarui</h1>
                <p className="text-xs text-slate-500">{message}</p>
                <Link
                  href="/login"
                  className="btn-sheen inline-flex w-full h-12 items-center justify-center rounded-xl bg-gradient-to-r from-[#0B1F3B] to-[#3730A3] text-white text-sm font-semibold"
                >
                  Masuk ke SEAQIL
                </Link>
              </div>
            ) : step === 'request' ? (
              <div className="space-y-5">
                <div>
                  <div className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-sky-400 flex items-center justify-center mb-4">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <h1 className="text-2xl font-bold text-[#0B1F3B] dark:text-white">Reset Kata Sandi</h1>
                  <p className="text-xs text-slate-500 mt-1">
                    Masukkan email akun SEAQIL Anda untuk menerima tautan reset aman.
                  </p>
                </div>

                {error && (
                  <div className="rounded-xl bg-rose-50 text-rose-700 p-3 text-xs border border-rose-200 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" /> {error}
                  </div>
                )}

                <form onSubmit={requestReset} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">Email Terdaftar</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@seaqil.org"
                        className="w-full h-12 pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-sm focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 focus:outline-none"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="btn-sheen w-full h-12 rounded-xl bg-gradient-to-r from-[#0B1F3B] to-[#3730A3] text-white text-sm font-semibold flex items-center justify-center gap-2"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Kirim Tautan Reset'}
                  </button>
                </form>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <h1 className="text-2xl font-bold text-[#0B1F3B] dark:text-white">Kata Sandi Baru</h1>
                  {message && <p className="text-xs text-slate-500 mt-1">{message}</p>}
                </div>

                {devToken && (
                  <div className="rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 px-3.5 py-2.5 text-xs text-blue-800 dark:text-blue-200">
                    <strong>Mode Dev:</strong> Token reset telah terisi otomatis.
                  </div>
                )}

                {error && (
                  <div className="rounded-xl bg-rose-50 text-rose-700 p-3 text-xs border border-rose-200">{error}</div>
                )}

                <form onSubmit={submitReset} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Kata Sandi Baru</label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Buat kata sandi kuat"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-sm"
                    />
                    <div className="flex gap-1 mt-2">
                      {[1, 2, 3, 4].map((n) => (
                        <div
                          key={n}
                          className={`h-1 flex-1 rounded-full transition-colors ${
                            strengthCount >= n
                              ? strengthCount === 4
                                ? 'bg-emerald-500'
                                : 'bg-indigo-500'
                              : 'bg-slate-200 dark:bg-slate-800'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 mt-2">
                      {checks.map((c) => (
                        <div key={c.label} className={`text-[11px] flex items-center gap-1 ${c.ok ? 'text-emerald-600 font-medium' : 'text-slate-400'}`}>
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" /> {c.label}
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Konfirmasi Kata Sandi</label>
                    <input
                      type="password"
                      required
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                      placeholder="Ulangi kata sandi baru"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="btn-sheen w-full h-12 rounded-xl bg-gradient-to-r from-[#0B1F3B] to-[#3730A3] text-white text-sm font-semibold flex items-center justify-center gap-2"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Simpan Kata Sandi Baru'}
                  </button>
                </form>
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
