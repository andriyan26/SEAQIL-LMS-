'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  User as UserIcon,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  Loader2,
  AlertCircle,
  KeyRound,
  Award,
  RefreshCw,
  CheckCircle2,
  MailCheck,
  Sun,
  Moon,
  Sparkles,
  ChevronDown,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { SeaqilLogo } from '@/components/SeaqilLogo';
import { AuthShowcasePanel, OrbitRingsMini } from '@/components/AuthShowcasePanel';
import { OtpCodeInput } from '@/components/OtpCodeInput';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme-context';
import { ApiError, AuthUser } from '@/types';

type AuthStage = 'credentials' | 'challenge' | 'email_verify' | 'account_blocked' | 'success';

const DEMO_ACCOUNTS = [
  { role: 'ADMIN', name: 'Dr. Hendra', login: 'admin@seaqil.org', pass: 'Seaqil@2026!Admin', dot: 'bg-[#0B1F3B] dark:bg-sky-400' },
  { role: 'ASESOR', name: 'Dr. Nadia', login: 'asesor@seaqil.org', pass: 'Seaqil@2026!Asesor', dot: 'bg-indigo-600' },
  { role: 'ASESI', name: 'Rani Pratiwi', login: 'asesi@seaqil.org', pass: 'Seaqil@2026!User', dot: 'bg-blue-500' },
  { role: 'OTP', name: 'Uji 6-Digit OTP', login: 'otp@seaqil.org', pass: 'Seaqil@2026!User', dot: 'bg-emerald-500' },
  { role: 'VERIFY', name: 'Uji Verif Email', login: 'pending@seaqil.org', pass: 'Seaqil@2026!User', dot: 'bg-amber-500' },
];

export default function LoginPage() {
  const router = useRouter();
  const { user, setUser, loading: authLoading } = useAuth();
  const { theme, toggleTheme } = useTheme();

  // Stage & Credentials
  const [stage, setStage] = useState<AuthStage>('credentials');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showDemo, setShowDemo] = useState(false);

  // Smooth Loading & Error Feedback
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shakeForm, setShakeForm] = useState(false);

  // OTP / 2FA Challenge State
  const [challenge, setChallenge] = useState<{
    id: string;
    type: 'otp' | '2fa';
    message: string;
    devOtp?: string;
  } | null>(null);
  const [otpDigits, setOtpDigits] = useState('');
  const [useRecoveryMode, setUseRecoveryMode] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  // Inline Email Verification State (pending_verification)
  const [pendingEmail, setPendingEmail] = useState('');
  const [emailVerifyCode, setEmailVerifyCode] = useState('');
  const [emailDevCode, setEmailDevCode] = useState<string | null>(null);
  const [emailSentNotice, setEmailSentNotice] = useState<string | null>(null);
  const [emailVerifiedDone, setEmailVerifiedDone] = useState(false);

  // Blocked / Locked Account State
  const [blockedInfo, setBlockedInfo] = useState<{ status: string; message: string } | null>(null);

  // Success Transition State
  const [welcomeUser, setWelcomeUser] = useState<{ name: string; role: string } | null>(null);

  useEffect(() => {
    if (!authLoading && user && stage !== 'success') {
      router.replace(user.redirect_to || '/asesi');
    }
  }, [user, authLoading, router, stage]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  const inputTypeHint = useMemo(() => {
    const trimmed = login.trim();
    if (!trimmed) return null;
    return trimmed.includes('@') ? 'Email' : 'Username';
  }, [login]);

  const triggerError = (msg: string) => {
    setErrorMsg(msg);
    setShakeForm(true);
    setTimeout(() => setShakeForm(false), 420);
  };

  const finishLoginSmoothly = (loggedUser: AuthUser, redirectTo?: string) => {
    setWelcomeUser({ name: loggedUser.name, role: loggedUser.role });
    setStage('success');
    setUser(loggedUser);
    setTimeout(() => {
      router.replace(redirectTo || loggedUser.redirect_to || '/asesi');
    }, 550);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const res = await apiFetch<any>('/auth/login', {
        method: 'POST',
        body: { login: login.trim(), password, remember },
      });

      if (res.requires_challenge) {
        setChallenge({
          id: res.challenge_id,
          type: res.challenge_type,
          message: res.message,
          devOtp: res.dev_otp_preview,
        });
        setOtpDigits('');
        setRecoveryCode('');
        setUseRecoveryMode(false);
        if (res.challenge_type === 'otp') setResendCooldown(60);
        setStage('challenge');
        return;
      }

      if (res.data?.user) {
        finishLoginSmoothly(res.data.user, res.data.redirect_to);
      }
    } catch (err) {
      const apiErr = err as ApiError;
      const acctStatus = String(apiErr.data?.account_status || '');

      if (apiErr.data?.requires_email_verification && typeof apiErr.data.email === 'string') {
        const targetEmail = apiErr.data.email;
        setPendingEmail(targetEmail);
        setEmailVerifyCode('');
        setEmailVerifiedDone(false);
        setEmailDevCode(null);
        setEmailSentNotice(null);
        setStage('email_verify');
        // Automatically send fresh 6-digit verification code so user can verify immediately
        sendInlineVerificationCode(targetEmail);
        return;
      }

      if (['suspended', 'inactive', 'locked'].includes(acctStatus)) {
        setBlockedInfo({
          status: acctStatus,
          message: apiErr.message,
        });
        setStage('account_blocked');
        return;
      }

      triggerError(apiErr.message || 'Email/username atau kata sandi tidak valid.');
    } finally {
      setSubmitting(false);
    }
  };

  const sendInlineVerificationCode = async (targetEmail: string) => {
    setErrorMsg(null);
    try {
      const res = await apiFetch<any>('/auth/resend-verification', {
        method: 'POST',
        body: { email: targetEmail },
      });
      setEmailSentNotice('Kode verifikasi 6 digit telah dikirim ke email Anda.');
      setResendCooldown(60);
      if (res.dev_verification_code) {
        setEmailDevCode(res.dev_verification_code);
      }
    } catch (err) {
      triggerError((err as ApiError).message);
    }
  };

  const submitEmailVerifyCode = async (codeStr?: string) => {
    const finalCode = (codeStr ?? emailVerifyCode).trim();
    if (finalCode.length < 6 || submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await apiFetch('/auth/verify-email', {
        method: 'POST',
        body: { email: pendingEmail, code: finalCode },
      });
      setEmailVerifiedDone(true);
      setEmailSentNotice('Email berhasil diverifikasi! Akun Anda kini aktif.');
    } catch (err) {
      triggerError((err as ApiError).message || 'Kode verifikasi tidak valid.');
    } finally {
      setSubmitting(false);
    }
  };

  const submitChallenge = async (codeOverride?: string) => {
    if (!challenge || submitting) return;
    const code = (codeOverride ?? (useRecoveryMode ? recoveryCode : otpDigits)).trim();
    if (!code) return;

    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<any>('/auth/verify-challenge', {
        method: 'POST',
        body: { challenge_id: challenge.id, code },
      });
      if (res.data?.user) {
        finishLoginSmoothly(res.data.user, res.data.redirect_to);
      }
    } catch (err) {
      triggerError((err as ApiError).message || 'Kode verifikasi tidak sesuai.');
      if (!useRecoveryMode) setOtpDigits('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (!challenge || resendCooldown > 0) return;
    setErrorMsg(null);
    try {
      const res = await apiFetch<any>('/auth/resend-otp', {
        method: 'POST',
        body: { challenge_id: challenge.id },
      });
      setResendCooldown(60);
      setOtpDigits('');
      setChallenge((prev) =>
        prev ? { ...prev, devOtp: res.dev_otp_preview, message: res.message } : null
      );
    } catch (err) {
      triggerError((err as ApiError).message);
    }
  };

  const resetToCredentials = () => {
    setStage('credentials');
    setChallenge(null);
    setBlockedInfo(null);
    setErrorMsg(null);
    setOtpDigits('');
    setEmailVerifyCode('');
  };

  const stepIndex = stage === 'credentials' ? 1 : stage === 'success' ? 3 : 2;

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-[#F4F6FB] dark:bg-[#050B1A] flex flex-col lg:grid lg:grid-cols-12 transition-colors duration-300">
      {/* LEFT FRAMED SHOWCASE PANEL (Desktop — Fits 100% cleanly on 1366x768+) */}
      <div className="hidden lg:block lg:col-span-6 xl:col-span-7 p-3.5 xl:p-4 h-full">
        <AuthShowcasePanel />
      </div>

      {/* RIGHT AUTHENTICATION WORKSPACE (Desktop & Single-Column Mobile) */}
      <div className="flex-1 lg:col-span-6 xl:col-span-5 flex flex-col justify-between px-4 py-4 sm:px-8 sm:py-6 lg:px-10 xl:px-14 lg:h-full lg:overflow-y-auto">
        {/* TOP UTILITY BAR */}
        <div className="flex items-center justify-between gap-2">
          <div className="hidden lg:inline-flex items-center gap-2 text-[11.5px] font-medium text-slate-500 dark:text-slate-400">
            <span className="w-2 h-2 rounded-full bg-indigo-600 dark:bg-sky-400" />
            SEAMEO QITEP in Language
          </div>
          <div className="lg:hidden">
            <SeaqilLogo />
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/certificates/verify/SQV-SEAQIL2026"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-[#0D1730] border border-slate-200/90 dark:border-slate-800 text-[11.5px] font-semibold text-[#0B1F3B] dark:text-slate-200 hover:border-indigo-400 transition-all shadow-sm"
            >
              <Award className="w-3.5 h-3.5 text-indigo-600 dark:text-sky-400" />
              <span className="hidden sm:inline">Verifikasi Sertifikat</span>
              <span className="sm:hidden">Sertifikat</span>
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Ubah tema terang atau gelap"
              className="w-8 h-8 rounded-full bg-white dark:bg-[#0D1730] border border-slate-200/90 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:border-indigo-400 transition-all shadow-sm"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* MOBILE COMPACT HERO STRIP (Only < lg) */}
        <div className="lg:hidden mt-4 rounded-2xl bg-gradient-to-r from-[#071530] via-[#102759] to-[#27388C] text-white p-4 relative overflow-hidden shadow-card">
          <div className="absolute inset-0 seaqil-grid-bg opacity-60 pointer-events-none" />
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-sky-300">
                Empowering Language Learning
              </p>
              <p className="text-sm font-bold mt-0.5 leading-snug">
                LMS, Ujian, Asesmen &amp; AI Bahasa
              </p>
            </div>
            <OrbitRingsMini />
          </div>
        </div>

        {/* CENTER ELEVATED FORM CARD */}
        <div className="w-full max-w-[430px] mx-auto my-auto py-5 sm:py-6">
          <div
            className={`rounded-[24px] bg-white dark:bg-[#0C162E] border border-slate-200/80 dark:border-slate-800/90 shadow-[0_20px_50px_-24px_rgba(11,31,59,0.16)] p-6 sm:p-8 transition-all duration-300 ${
              shakeForm ? 'animate-shake' : ''
            }`}
          >
            {/* Sleek 3-Step Verification Progress Bar (hidden on pure circular loading transition) */}
            {stage !== 'success' && (
              <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-100 dark:border-slate-800/80">
                {[
                  { n: 1, label: 'Masuk' },
                  { n: 2, label: 'Verifikasi' },
                  { n: 3, label: 'Akses' },
                ].map((s, idx) => {
                  const done = stepIndex > s.n;
                  const active = stepIndex === s.n;
                  return (
                    <React.Fragment key={s.n}>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center transition-all duration-300 ${
                            done
                              ? 'bg-emerald-500 text-white'
                              : active
                                ? 'bg-[#0B1F3B] dark:bg-indigo-500 text-white ring-4 ring-indigo-500/15'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                          }`}
                        >
                          {done ? '✓' : s.n}
                        </span>
                        <span
                          className={`text-[11px] font-semibold transition-colors ${
                            active || done ? 'text-[#0B1F3B] dark:text-white' : 'text-slate-400'
                          }`}
                        >
                          {s.label}
                        </span>
                      </div>
                      {idx < 2 && (
                        <div className="flex-1 h-[2px] mx-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[#0B1F3B] to-indigo-500 transition-all duration-500"
                            style={{ width: stepIndex > s.n ? '100%' : '0%' }}
                          />
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            )}

            {/* ================= STAGE 1: CREDENTIALS ================= */}
            {stage === 'credentials' && (
              <div className="animate-step-in">
                <div className="mb-6">
                  <h2 className="text-[26px] font-bold tracking-tight text-[#0B1F3B] dark:text-white leading-tight">
                    Selamat Datang
                  </h2>
                  <p className="mt-1 text-[13.5px] text-slate-500 dark:text-slate-400">
                    Masuk untuk melanjutkan aktivitas pembelajaran Anda.
                  </p>
                </div>

                {errorMsg && (
                  <div className="mb-4 rounded-xl border border-rose-200/90 dark:border-rose-900 bg-rose-50/90 dark:bg-rose-950/50 px-3.5 py-3 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2.5 animate-step-in">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{errorMsg}</span>
                  </div>
                )}

                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  {/* Email / Username Field */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="seaqil-login" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Email atau Username
                      </label>
                      {inputTypeHint && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-sky-300 transition-all">
                          {inputTypeHint}
                        </span>
                      )}
                    </div>
                    <div className="relative group">
                      {inputTypeHint === 'Username' ? (
                        <UserIcon className="w-4 h-4 text-slate-400 group-focus-within:text-indigo-600 dark:group-focus-within:text-sky-400 absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors pointer-events-none" />
                      ) : (
                        <Mail className="w-4 h-4 text-slate-400 group-focus-within:text-indigo-600 dark:group-focus-within:text-sky-400 absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors pointer-events-none" />
                      )}
                      <input
                        id="seaqil-login"
                        type="text"
                        required
                        autoComplete="username"
                        value={login}
                        onChange={(e) => setLogin(e.target.value)}
                        placeholder="nama@seaqil.org atau username"
                        className="w-full h-12 pl-10 pr-4 rounded-xl border border-slate-200/90 dark:border-slate-700/90 bg-slate-50/70 dark:bg-[#091229] text-sm text-[#0B1F3B] dark:text-white placeholder:text-slate-400 focus:outline-none focus:bg-white dark:focus:bg-[#0E1A36] focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 transition-all duration-200"
                      />
                    </div>
                  </div>

                  {/* Password Field */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="seaqil-password" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Kata Sandi
                      </label>
                      <Link
                        href="/forgot-password"
                        className="text-xs font-semibold text-blue-600 dark:text-sky-400 hover:text-indigo-700 transition-colors"
                      >
                        Lupa password?
                      </Link>
                    </div>
                    <div className="relative group">
                      <Lock className="w-4 h-4 text-slate-400 group-focus-within:text-indigo-600 dark:group-focus-within:text-sky-400 absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors pointer-events-none" />
                      <input
                        id="seaqil-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Masukkan kata sandi Anda"
                        className="w-full h-12 pl-10 pr-11 rounded-xl border border-slate-200/90 dark:border-slate-700/90 bg-slate-50/70 dark:bg-[#091229] text-sm text-[#0B1F3B] dark:text-white placeholder:text-slate-400 focus:outline-none focus:bg-white dark:focus:bg-[#0E1A36] focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 transition-all duration-200"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-[#0B1F3B] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Remember Session */}
                  <div className="flex items-center justify-between pt-0.5">
                    <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={remember}
                        onChange={(e) => setRemember(e.target.checked)}
                        className="w-4 h-4 rounded-md border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500 transition-colors"
                      />
                      <span className="text-xs text-slate-600 dark:text-slate-400">
                        Ingat sesi di perangkat ini
                      </span>
                    </label>
                    <Link
                      href="/verify-email"
                      className="text-[11.5px] font-medium text-slate-400 hover:text-indigo-600 dark:hover:text-sky-400 transition-colors"
                    >
                      Verifikasi email
                    </Link>
                  </div>

                  {/* Primary Submit Button with Sheen & Smooth Verification State */}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-sheen w-full h-12 rounded-xl bg-gradient-to-r from-[#0B1F3B] via-[#16347A] to-[#3730A3] hover:shadow-[0_12px_28px_-8px_rgba(37,99,235,0.55)] active:scale-[0.99] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all duration-200 disabled:opacity-70 cursor-pointer"
                  >
                    {submitting ? (
                      <span className="inline-flex items-center justify-center" aria-label="Memuat">
                        <span className="w-5 h-5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                      </span>
                    ) : (
                      <>
                        <span>Masuk ke SEAQIL</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>

                {/* Sleek Collapsible Development Quick-Access Chips */}
                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => setShowDemo((v) => !v)}
                    className="w-full flex items-center justify-between text-[11.5px] font-medium text-slate-400 hover:text-[#0B1F3B] dark:hover:text-white transition-colors"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                      Akses Cepat Demo (Dev)
                    </span>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${showDemo ? 'rotate-180' : ''}`} />
                  </button>

                  {showDemo && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5 animate-step-in">
                      {DEMO_ACCOUNTS.map((acc) => (
                        <button
                          key={acc.login}
                          type="button"
                          onClick={() => {
                            setLogin(acc.login);
                            setPassword(acc.pass);
                            setErrorMsg(null);
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200/90 dark:border-slate-800 bg-slate-50/80 dark:bg-[#091229] hover:border-indigo-400 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/40 text-[11px] font-semibold text-[#0B1F3B] dark:text-slate-200 transition-all cursor-pointer"
                          title={`${acc.name} (${acc.login})`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${acc.dot}`} />
                          {acc.role}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ================= STAGE 2A: OTP / 2FA CHALLENGE ================= */}
            {stage === 'challenge' && challenge && (
              <div className="animate-step-in space-y-5">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-[#0B1F3B] dark:text-white">
                      {challenge.type === '2fa' ? 'Verifikasi 2FA' : 'Verifikasi Kode OTP'}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      {challenge.message}
                    </p>
                  </div>
                </div>

                {challenge.devOtp && (
                  <div className="rounded-xl bg-blue-50/90 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-800 px-3.5 py-2.5 flex items-center justify-between text-xs text-blue-900 dark:text-blue-200">
                    <span>Kode OTP (Dev): <strong className="font-mono text-sm tracking-widest ml-1">{challenge.devOtp}</strong></span>
                    <button
                      type="button"
                      onClick={() => {
                        setOtpDigits(challenge.devOtp || '');
                        submitChallenge(challenge.devOtp);
                      }}
                      className="font-semibold text-indigo-700 dark:text-sky-300 hover:underline"
                    >
                      Isi Otomatis
                    </button>
                  </div>
                )}

                {errorMsg && (
                  <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitChallenge();
                  }}
                  className="space-y-4"
                >
                  {!useRecoveryMode ? (
                    <div className="space-y-2">
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Masukkan 6 Digit Kode Keamanan
                      </label>
                      <OtpCodeInput
                        value={otpDigits}
                        onChange={setOtpDigits}
                        onComplete={(code) => submitChallenge(code)}
                        disabled={submitting}
                        hasError={Boolean(errorMsg)}
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                        Kode Pemulihan (Recovery Code)
                      </label>
                      <input
                        type="text"
                        required
                        value={recoveryCode}
                        onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                        placeholder="XXXX-XXXX"
                        className="w-full h-12 px-4 text-center font-mono text-base font-bold tracking-widest rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229]"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || (!useRecoveryMode && otpDigits.length < 6)}
                    className="btn-sheen w-full h-12 rounded-xl bg-gradient-to-r from-[#0B1F3B] to-[#3730A3] text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Verifikasi & Masuk'}
                  </button>
                </form>

                <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={resetToCredentials}
                    className="inline-flex items-center gap-1 text-slate-500 hover:text-[#0B1F3B] dark:hover:text-white font-medium"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Kembali
                  </button>

                  {challenge.type === 'otp' ? (
                    <button
                      type="button"
                      disabled={resendCooldown > 0}
                      onClick={handleResendOtp}
                      className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-sky-400 disabled:text-slate-400"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      {resendCooldown > 0 ? `Kirim ulang (${resendCooldown}d)` : 'Kirim ulang OTP'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setUseRecoveryMode((v) => !v);
                        setErrorMsg(null);
                      }}
                      className="font-semibold text-indigo-600 dark:text-sky-400 hover:underline"
                    >
                      {useRecoveryMode ? 'Gunakan 6-Digit Authenticator' : 'Pakai Kode Pemulihan'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* ================= STAGE 2B: INLINE EMAIL VERIFICATION ================= */}
            {stage === 'email_verify' && (
              <div className="animate-step-in space-y-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-3">
                    <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${emailVerifiedDone ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 dark:bg-amber-950/60 text-amber-600'}`}>
                      {emailVerifiedDone ? <CheckCircle2 className="w-6 h-6" /> : <MailCheck className="w-6 h-6" />}
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-[#0B1F3B] dark:text-white">
                        {emailVerifiedDone ? 'Email Terverifikasi!' : 'Verifikasi Email Diperlukan'}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{pendingEmail}</p>
                    </div>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold shrink-0 ${emailVerifiedDone ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
                    {emailVerifiedDone ? 'Terverifikasi' : 'Belum Verifikasi'}
                  </span>
                </div>

                {emailSentNotice && (
                  <div className="rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800 px-3.5 py-2.5 text-xs text-blue-900 dark:text-blue-200">
                    {emailSentNotice}
                  </div>
                )}

                {!emailVerifiedDone ? (
                  <>
                    {emailDevCode && (
                      <div className="rounded-xl bg-indigo-50/80 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 px-3.5 py-2.5 flex items-center justify-between text-xs text-indigo-900 dark:text-indigo-200">
                        <span>Kode Verifikasi (Dev): <strong className="font-mono text-sm tracking-widest ml-1">{emailDevCode}</strong></span>
                        <button
                          type="button"
                          onClick={() => {
                            setEmailVerifyCode(emailDevCode);
                            submitEmailVerifyCode(emailDevCode);
                          }}
                          className="font-semibold text-indigo-700 dark:text-sky-300 hover:underline"
                        >
                          Verifikasi Instan
                        </button>
                      </div>
                    )}

                    {errorMsg && (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{errorMsg}</span>
                      </div>
                    )}

                    <div className="space-y-2">
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Masukkan 6 Digit Kode Verifikasi Email
                      </label>
                      <OtpCodeInput
                        value={emailVerifyCode}
                        onChange={setEmailVerifyCode}
                        onComplete={(code) => submitEmailVerifyCode(code)}
                        disabled={submitting}
                        hasError={Boolean(errorMsg)}
                      />
                    </div>

                    <button
                      type="button"
                      disabled={submitting || emailVerifyCode.length < 6}
                      onClick={() => submitEmailVerifyCode()}
                      className="btn-sheen w-full h-11 rounded-xl bg-gradient-to-r from-[#0B1F3B] to-[#3730A3] text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Konfirmasi Verifikasi Email'}
                    </button>

                    <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button type="button" onClick={resetToCredentials} className="inline-flex items-center gap-1 text-slate-500 hover:text-[#0B1F3B]">
                        <ArrowLeft className="w-3.5 h-3.5" /> Kembali
                      </button>
                      <button
                        type="button"
                        disabled={resendCooldown > 0}
                        onClick={() => sendInlineVerificationCode(pendingEmail)}
                        className="inline-flex items-center gap-1 font-semibold text-indigo-600 disabled:text-slate-400"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {resendCooldown > 0 ? `Kirim ulang (${resendCooldown}d)` : 'Kirim ulang kode'}
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setStage('credentials');
                      setErrorMsg(null);
                    }}
                    className="btn-sheen w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2"
                  >
                    Lanjut Masuk Sekarang <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {/* ================= STAGE 2C: ACCOUNT BLOCKED / LOCKED ================= */}
            {stage === 'account_blocked' && blockedInfo && (
              <div className="animate-step-in text-center py-2 space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 mx-auto flex items-center justify-center">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[10.5px] font-bold uppercase bg-rose-100 text-rose-700 mb-2">
                    Status Akun: {blockedInfo.status}
                  </span>
                  <h2 className="text-lg font-bold text-[#0B1F3B] dark:text-white">Akses Akun Dibatasi</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                    {blockedInfo.message}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-[#091229] border border-slate-200/80 dark:border-slate-800 p-3 text-xs text-slate-600 dark:text-slate-300">
                  Bantuan Administrator SEAQIL: <strong>helpdesk@seaqil.org</strong>
                </div>
                <button
                  type="button"
                  onClick={resetToCredentials}
                  className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Gunakan Akun Lain
                </button>
              </div>
            )}

            {/* ================= STAGE 3: PURE CIRCULAR SMOOTH LOADER ================= */}
            {stage === 'success' && welcomeUser && (
              <div
                role="status"
                aria-label="Memuat ruang kerja SEAQIL"
                className="animate-step-in py-16 sm:py-20 flex items-center justify-center"
              >
                <div className="relative w-[76px] h-[76px] sm:w-[84px] sm:h-[84px] flex items-center justify-center">
                  {/* Soft ambient glow */}
                  <div className="absolute -inset-3 rounded-full bg-gradient-to-tr from-indigo-500/15 via-sky-400/15 to-emerald-400/10 blur-xl animate-ring-pulse" />

                  {/* Outer smooth gradient spinning arc */}
                  <svg
                    viewBox="0 0 80 80"
                    className="absolute inset-0 w-full h-full animate-[orbitSpin_1s_linear_infinite]"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="loginLoaderOuter" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#0B1F3B" stopOpacity="0.1" />
                        <stop offset="55%" stopColor="#4F46E5" stopOpacity="0.9" />
                        <stop offset="100%" stopColor="#38BDF8" stopOpacity="1" />
                      </linearGradient>
                    </defs>
                    <circle
                      cx="40"
                      cy="40"
                      r="34"
                      fill="none"
                      stroke="currentColor"
                      className="text-slate-200/70 dark:text-slate-800"
                      strokeWidth="3.5"
                    />
                    <circle
                      cx="40"
                      cy="40"
                      r="34"
                      fill="none"
                      stroke="url(#loginLoaderOuter)"
                      strokeWidth="3.8"
                      strokeLinecap="round"
                      strokeDasharray="92 214"
                    />
                  </svg>

                  {/* Inner counter-rotating accent arc */}
                  <svg
                    viewBox="0 0 80 80"
                    className="absolute inset-0 w-full h-full animate-[orbitSpinReverse_1.55s_linear_infinite]"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="loginLoaderInner" x1="100%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stopColor="#34D399" stopOpacity="0.1" />
                        <stop offset="100%" stopColor="#34D399" stopOpacity="0.95" />
                      </linearGradient>
                    </defs>
                    <circle
                      cx="40"
                      cy="40"
                      r="22"
                      fill="none"
                      stroke="url(#loginLoaderInner)"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      strokeDasharray="48 138"
                    />
                  </svg>

                  {/* Center pulsing core dot */}
                  <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#0B1F3B] via-indigo-600 to-sky-400 dark:from-sky-300 dark:to-indigo-400 shadow-[0_0_12px_rgba(56,189,248,0.6)] animate-pulse" />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* MINIMAL FOOTER */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>© 2026 SEAQIL • SEAMEO QITEP in Language</span>
          <span className="inline-flex items-center gap-1.5">
            <KeyRound className="w-3 h-3 text-indigo-500" />
            Bantuan: helpdesk@seaqil.org
          </span>
        </div>
      </div>
    </div>
  );
}
