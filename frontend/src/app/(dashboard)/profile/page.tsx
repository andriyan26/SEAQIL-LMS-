'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, KeyRound, Monitor, LogOut, Save, Smartphone, CheckCircle2, Loader2, ShieldOff } from 'lucide-react';
import { apiFetch, formatDateTime } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import {
  Card,
  ConfirmDialog,
  FormField,
  LoadingScreen,
  Modal,
  PageHeader,
  StatusBadge,
  inputClass,
  textareaClass,
  useToast,
} from '@/components/ui';
import { OtpCodeInput } from '@/components/OtpCodeInput';
import { ApiError } from '@/types';

export default function ProfileSecurityPage() {
  const { user, refreshUser, setUser } = useAuth();
  const router = useRouter();
  const toast = useToast();

  const [sessions, setSessions] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    institution: user?.profile?.institution || '',
    language_specialty: user?.profile?.language_specialty || '',
    phone: user?.profile?.phone || '',
    bio: user?.profile?.bio || '',
  });
  const [pwForm, setPwForm] = useState({ current_password: '', password: '', password_confirmation: '' });
  const [setup2fa, setSetup2fa] = useState<{ secret: string; provisioning_uri: string } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [disable2faOpen, setDisable2faOpen] = useState(false);
  const [disable2faPassword, setDisable2faPassword] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmLogoutAll, setConfirmLogoutAll] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  useEffect(() => {
    if (user) {
      setProfileForm({
        name: user.name || '',
        institution: user.profile?.institution || '',
        language_specialty: user.profile?.language_specialty || '',
        phone: user.profile?.phone || '',
        bio: user.profile?.bio || '',
      });
    }
  }, [user]);

  const loadSecurity = async () => {
    setLoading(true);
    try {
      const [sRes, hRes] = await Promise.all([apiFetch('/security/sessions'), apiFetch('/security/login-history')]);
      setSessions(sRes.data || []);
      setHistory(hRes.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSecurity();
  }, []);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/security/profile', { method: 'PUT', body: profileForm });
      toast.push('success', res.message);
      refreshUser();
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/security/password', { method: 'PUT', body: pwForm });
      toast.push('success', res.message);
      setPwForm({ current_password: '', password: '', password_confirmation: '' });
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    }
  };

  const begin2fa = async () => {
    setBusyAction('2fa-setup');
    try {
      const res = await apiFetch('/security/2fa/setup', { method: 'POST' });
      setSetup2fa(res.data);
      setTotpCode('');
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setBusyAction(null);
    }
  };

  const confirm2fa = async (codeOverride?: string) => {
    const code = (codeOverride ?? totpCode).trim();
    if (code.length < 6) return;
    setBusyAction('2fa-confirm');
    try {
      const res = await apiFetch('/security/2fa/confirm', { method: 'POST', body: { code } });
      setRecoveryCodes(res.data.recovery_codes);
      setSetup2fa(null);
      setTotpCode('');
      toast.push('success', res.message);
      refreshUser();
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setBusyAction(null);
    }
  };

  const disable2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('2fa-disable');
    try {
      const res = await apiFetch('/security/2fa/disable', {
        method: 'POST',
        body: { password: disable2faPassword },
      });
      toast.push('success', res.message || '2FA dinonaktifkan.');
      setDisable2faOpen(false);
      setDisable2faPassword('');
      refreshUser();
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setBusyAction(null);
    }
  };

  const toggleOtp = async () => {
    setBusyAction('otp-toggle');
    try {
      const next = !user?.otp_enabled;
      const res = await apiFetch('/security/otp/toggle', { method: 'POST', body: { enabled: next } });
      toast.push('info', res.message);
      refreshUser();
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setBusyAction(null);
    }
  };

  const revokeSession = async (id: number) => {
    setBusyAction(`revoke-${id}`);
    try {
      await apiFetch(`/security/sessions/${id}`, { method: 'DELETE' });
      toast.push('success', 'Sesi perangkat diakhiri.');
      loadSecurity();
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setBusyAction(null);
    }
  };

  const logoutAllDevices = async () => {
    setLoggingOutAll(true);
    try {
      await apiFetch('/auth/logout-all', { method: 'POST' });
      setConfirmLogoutAll(false);
      setUser(null);
      router.replace('/login');
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setLoggingOutAll(false);
    }
  };

  if (loading) return <LoadingScreen />;

  return (
    <div className="space-y-5 animate-page-in">
      <PageHeader
        eyebrow="Akun & Keamanan"
        title="Profil, 2FA, Sesi & Riwayat Login"
        description="Perbarui biodata, aktifkan 2FA TOTP / OTP Email, dan pantau sesi perangkat aktif Anda."
        actions={
          <button type="button" onClick={() => setConfirmLogoutAll(true)} className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors">
            <LogOut className="w-3.5 h-3.5" /> Logout Semua Perangkat
          </button>
        }
      />

      <div className="grid lg:grid-cols-2 gap-5">
        <Card>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-[#0B1F3B] dark:text-white">Informasi Profil</h2>
            <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${user?.email_verified ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
              Email: {user?.email_verified ? 'Terverifikasi' : 'Belum Verifikasi'}
            </span>
          </div>
          <form onSubmit={saveProfile} className="space-y-3.5">
            <FormField label="Nama Lengkap" required>
              <input required value={profileForm.name} onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })} className={inputClass} />
            </FormField>
            <div className="grid sm:grid-cols-2 gap-3">
              <FormField label="Instansi / Sekolah">
                <input value={profileForm.institution} onChange={(e) => setProfileForm({ ...profileForm, institution: e.target.value })} className={inputClass} />
              </FormField>
              <FormField label="Bidang Bahasa">
                <input value={profileForm.language_specialty} onChange={(e) => setProfileForm({ ...profileForm, language_specialty: e.target.value })} className={inputClass} />
              </FormField>
            </div>
            <FormField label="Bio Singkat" hint="Opsional">
              <textarea rows={2} value={profileForm.bio} onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })} className={textareaClass} />
            </FormField>
            <button type="submit" className="btn-sheen h-9 px-4 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1.5">
              <Save className="w-3.5 h-3.5" /> Simpan Profil
            </button>
          </form>
        </Card>

        <div className="space-y-5">
          <Card>
            <h2 className="text-sm font-bold text-[#0B1F3B] dark:text-white flex items-center gap-2 mb-3">
              <KeyRound className="w-4 h-4 text-indigo-600" /> Ubah Kata Sandi
            </h2>
            <form onSubmit={changePassword} className="space-y-2.5 text-xs">
              <input type="password" required placeholder="Kata sandi saat ini" value={pwForm.current_password} onChange={(e) => setPwForm({ ...pwForm, current_password: e.target.value })} className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229]" />
              <input type="password" required placeholder="Kata sandi baru (min 8 kar, besar/kecil, angka, simbol)" value={pwForm.password} onChange={(e) => setPwForm({ ...pwForm, password: e.target.value })} className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229]" />
              <input type="password" required placeholder="Konfirmasi kata sandi baru" value={pwForm.password_confirmation} onChange={(e) => setPwForm({ ...pwForm, password_confirmation: e.target.value })} className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229]" />
              <button type="submit" className="h-9 px-4 rounded-xl bg-indigo-600 text-white font-semibold">Perbarui Sandi</button>
            </form>
          </Card>

          <Card className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-indigo-600" />
                <span className="font-bold text-sm text-[#0B1F3B] dark:text-white">Verifikasi 2FA &amp; OTP</span>
              </div>
              <StatusBadge status={user?.two_factor_enabled ? 'active' : 'inactive'} />
            </div>

            <div className="flex flex-wrap gap-2">
              {!user?.two_factor_enabled ? (
                <button
                  type="button"
                  disabled={busyAction === '2fa-setup'}
                  onClick={begin2fa}
                  className="px-3.5 py-2 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 transition-colors"
                >
                  {busyAction === '2fa-setup' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Smartphone className="w-3.5 h-3.5" />}
                  Aktifkan 2FA Authenticator
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setDisable2faPassword('');
                    setDisable2faOpen(true);
                  }}
                  className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold inline-flex items-center gap-1.5 hover:bg-rose-100 transition-colors"
                >
                  <ShieldOff className="w-3.5 h-3.5" /> Nonaktifkan 2FA
                </button>
              )}
              <button
                type="button"
                disabled={busyAction === 'otp-toggle'}
                onClick={toggleOtp}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold hover:border-indigo-400 inline-flex items-center gap-1.5 disabled:opacity-60 transition-colors"
              >
                {busyAction === 'otp-toggle' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {user?.otp_enabled ? 'Nonaktifkan OTP Email' : 'Aktifkan OTP Email'}
              </button>
            </div>

            {setup2fa && (
              <div className="rounded-xl bg-indigo-50/60 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 p-4 space-y-3 animate-step-in">
                <div className="font-semibold">Kunci Rahasia Authenticator (Base32):</div>
                <code className="block font-mono text-xs bg-white dark:bg-[#0C162E] p-2.5 rounded-lg break-all border">{setup2fa.secret}</code>
                <div className="space-y-2">
                  <div className="font-semibold">Masukkan 6 Digit Kode Konfirmasi:</div>
                  <OtpCodeInput value={totpCode} onChange={setTotpCode} onComplete={(c) => confirm2fa(c)} />
                </div>
                <button type="button" onClick={() => confirm2fa()} className="w-full h-10 rounded-xl bg-indigo-600 text-white font-semibold">
                  Aktifkan 2FA
                </button>
              </div>
            )}

            {recoveryCodes && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 space-y-2 text-emerald-900">
                <div className="font-bold flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> Kode Pemulihan 2FA (Simpan Aman)</div>
                <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                  {recoveryCodes.map((c) => <span key={c} className="bg-white px-2 py-1 rounded border">{c}</span>)}
                </div>
              </div>
            )}
          </Card>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <Card className="space-y-3">
          <h2 className="text-sm font-bold text-[#0B1F3B] dark:text-white flex items-center gap-2">
            <Monitor className="w-4 h-4 text-indigo-600" /> Sesi Perangkat Aktif
          </h2>
          <div className="space-y-2 text-xs">
            {sessions.map((s) => (
              <div key={s.id} className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-[#0B1F3B] dark:text-white">
                    {s.browser_name} • {s.device_name}{' '}
                    {s.is_current && <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 ml-1">Sesi Ini</span>}
                  </div>
                  <div className="text-[11px] text-slate-400">IP {s.ip_address} • {formatDateTime(s.last_activity_at)}</div>
                </div>
                {s.is_active && !s.is_current && (
                  <button type="button" onClick={() => revokeSession(s.id)} className="text-rose-600 font-semibold hover:underline">Cabut</button>
                )}
              </div>
            ))}
          </div>
        </Card>

        <Card className="space-y-3">
          <h2 className="text-sm font-bold text-[#0B1F3B] dark:text-white">Riwayat Login Anda</h2>
          <div className="space-y-2 text-xs max-h-72 overflow-y-auto sidebar-scroll">
            {history.map((h) => (
              <div key={h.id} className="rounded-xl bg-slate-50 dark:bg-[#091229] p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold">{h.browser_info} • {h.device_info}</div>
                  <div className="text-[11px] text-slate-400">IP {h.ip_address} • {formatDateTime(h.logged_in_at)}</div>
                </div>
                <StatusBadge status={h.status === 'success' ? 'active' : 'rejected'} />
              </div>
            ))}
          </div>
        </Card>
      </div>
      <Modal
        open={disable2faOpen}
        onClose={() => setDisable2faOpen(false)}
        title="Nonaktifkan 2FA Authenticator"
        subtitle="Masukkan kata sandi akun Anda untuk mengonfirmasi penonaktifan lapisan keamanan 2FA."
        maxWidth="max-w-md"
      >
        <form onSubmit={disable2fa} className="space-y-4">
          <FormField label="Kata Sandi Akun" required>
            <input
              type="password"
              required
              value={disable2faPassword}
              onChange={(e) => setDisable2faPassword(e.target.value)}
              placeholder="Masukkan kata sandi saat ini"
              className={inputClass}
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={() => setDisable2faOpen(false)} className="h-9 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">
              Batal
            </button>
            <button type="submit" disabled={busyAction === '2fa-disable'} className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60">
              {busyAction === '2fa-disable' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Ya, Nonaktifkan 2FA
            </button>
          </div>
        </form>
      </Modal>
      <ConfirmDialog
        open={confirmLogoutAll}
        onClose={() => setConfirmLogoutAll(false)}
        onConfirm={logoutAllDevices}
        title="Logout Semua Perangkat"
        message="Seluruh sesi login Anda di semua browser dan perangkat (termasuk perangkat ini) akan diakhiri sekarang. Lanjutkan?"
        confirmLabel="Ya, Akhiri Semua Sesi"
        loading={loggingOutAll}
      />
    </div>
  );
}
