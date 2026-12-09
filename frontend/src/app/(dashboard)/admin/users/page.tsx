'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Search,
  UserPlus,
  Download,
  Upload,
  CheckCircle2,
  Eye,
  Edit3,
  Trash2,
  MailCheck,
  Loader2,
} from 'lucide-react';
import { apiFetch, formatDateTime, getApiDownloadUrl } from '@/lib/api';
import {
  Card,
  ConfirmDialog,
  FormField,
  LoadingScreen,
  Modal,
  PageHeader,
  StatusBadge,
  ToggleSwitch,
  inputClass,
  textareaClass,
  useToast,
} from '@/components/ui';
import { ApiError } from '@/types';

const ROLE_AVATAR: Record<string, string> = {
  ADMIN: 'bg-[#0B1F3B] text-white',
  ASESOR: 'bg-indigo-600 text-white',
  ASESI: 'bg-blue-600 text-white',
};

const ROLE_PILL: Record<string, string> = {
  ADMIN: 'bg-[#0B1F3B]/10 text-[#0B1F3B] dark:bg-sky-500/20 dark:text-sky-300',
  ASESOR: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300',
  ASESI: 'bg-blue-50 text-blue-700 dark:bg-blue-950/80 dark:text-blue-300',
};

export default function AdminUsersPage() {
  const toast = useToast();
  const [users, setUsers] = useState<any[]>([]);
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [editUser, setEditUser] = useState<any>(null);
  const [detailData, setDetailData] = useState<any>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState<{ id: number; name: string } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState(
    'name,username,email,role,user_group,institution\nAhmad Fauzi,ahmad.fauzi,ahmad.fauzi@seaqil.org,ASESI,Angkatan 2026-C,SMA Negeri 1 Bogor'
  );
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    username: '',
    email: '',
    password: '',
    role: 'ASESI',
    status: 'active',
    user_group: 'Angkatan 2026-A',
    institution: '',
    language_specialty: 'Bahasa Inggris',
    send_invitation: false,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), per_page: '12' });
      if (search.trim()) qs.set('search', search.trim());
      if (roleFilter) qs.set('role', roleFilter);
      if (statusFilter) qs.set('status', statusFilter);
      const res = await apiFetch(`/users?${qs.toString()}`);
      setUsers(res.data || []);
      setMeta(res.meta || { current_page: 1, last_page: 1, total: 0 });
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setLoading(false);
    }
  }, [page, search, roleFilter, statusFilter, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editUser) {
        await apiFetch(`/users/${editUser.id}`, { method: 'PUT', body: form });
        toast.push('success', 'Data pengguna berhasil diperbarui.');
        setEditUser(null);
        setCreateOpen(false);
      } else {
        const res = await apiFetch('/users', { method: 'POST', body: form });
        toast.push('success', res.message || 'Pengguna baru berhasil ditambahkan.');
        setCreateOpen(false);
      }
      load();
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const openDetail = async (id: number) => {
    try {
      const res = await apiFetch(`/users/${id}`);
      setDetailData(res.data);
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    }
  };

  const verifyUser = async (id: number) => {
    try {
      await apiFetch(`/users/${id}/verify`, { method: 'POST' });
      toast.push('success', 'Akun diverifikasi & diaktifkan.');
      load();
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    }
  };

  const deactivateUser = async () => {
    if (!confirmDeactivate) return;
    setSaving(true);
    try {
      await apiFetch(`/users/${confirmDeactivate.id}`, { method: 'DELETE' });
      toast.push('success', `Akun "${confirmDeactivate.name}" dinonaktifkan.`);
      setConfirmDeactivate(null);
      load();
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch('/users/import/csv', { method: 'POST', body: { csv_content: csvText } });
      toast.push('success', res.message);
      setImportOpen(false);
      load();
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const openCreate = () => {
    setEditUser(null);
    setForm({
      name: '',
      username: '',
      email: '',
      password: '',
      role: 'ASESI',
      status: 'active',
      user_group: 'Angkatan 2026-A',
      institution: 'SEAMEO QITEP in Language',
      language_specialty: 'Bahasa Inggris',
      send_invitation: false,
    });
    setCreateOpen(true);
  };

  const openEdit = (u: any) => {
    setEditUser(u);
    setForm({
      name: u.name,
      username: u.username,
      email: u.email,
      password: '',
      role: u.role?.code || 'ASESI',
      status: u.status,
      user_group: u.user_group || '',
      institution: u.profile?.institution || '',
      language_specialty: u.profile?.language_specialty || '',
      send_invitation: false,
    });
    setCreateOpen(true);
  };

  const initialsOf = (name: string) =>
    name
      .split(' ')
      .slice(0, 2)
      .map((x) => x[0])
      .join('')
      .toUpperCase();

  return (
    <div className="space-y-5 animate-page-in">
      <PageHeader
        eyebrow="Manajemen Identitas"
        title="Pengguna & Peran"
        description={`${meta.total} pengguna terdaftar • Kelola akun, verifikasi, peran, dan impor/ekspor CSV.`}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C162E] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-indigo-400 transition-colors"
            >
              <Upload className="w-3.5 h-3.5" /> Impor
            </button>
            <a
              href={getApiDownloadUrl('/users/export/csv')}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C162E] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-indigo-400 transition-colors"
            >
              <Download className="w-3.5 h-3.5" /> Ekspor
            </a>
            <button
              type="button"
              onClick={openCreate}
              className="btn-sheen h-9 px-3.5 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" /> Tambah Pengguna
            </button>
          </div>
        }
      />

      {/* Sleek Filter Bar */}
      <Card padding="p-3.5">
        <div className="grid sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-6 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama, email, username, atau kelompok..."
              className="w-full h-9 pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-xs focus:outline-none focus:border-indigo-500"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className="sm:col-span-3 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] px-3 text-xs font-medium"
          >
            <option value="">Semua Peran</option>
            <option value="ADMIN">ADMIN</option>
            <option value="ASESOR">ASESOR</option>
            <option value="ASESI">ASESI</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="sm:col-span-3 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] px-3 text-xs font-medium"
          >
            <option value="">Semua Status</option>
            <option value="active">Aktif</option>
            <option value="pending_verification">Belum Verifikasi</option>
            <option value="inactive">Nonaktif</option>
            <option value="suspended">Ditangguhkan</option>
            <option value="locked">Terkunci</option>
          </select>
        </div>
      </Card>

      {/* Desktop Table + Mobile Card List */}
      <Card padding="p-0" className="overflow-hidden">
        {loading ? (
          <LoadingScreen label="Memuat data pengguna..." />
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/90 dark:bg-[#091229] text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-5">Pengguna</th>
                    <th className="py-3 px-4">Peran</th>
                    <th className="py-3 px-4">Kelompok &amp; Instansi</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Login Terakhir</th>
                    <th className="py-3 px-5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {users.map((u) => {
                    const roleCode = u.role?.code || 'ASESI';
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors">
                        <td className="py-3 px-5">
                          <div className="flex items-center gap-3">
                            <div className={`w-8 h-8 rounded-lg font-bold text-[11px] flex items-center justify-center shrink-0 ${ROLE_AVATAR[roleCode] || 'bg-slate-600 text-white'}`}>
                              {initialsOf(u.name)}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-[#0B1F3B] dark:text-white truncate">{u.name}</div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {u.email} • <span className="font-mono">@{u.username}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md font-bold text-[10.5px] ${ROLE_PILL[roleCode] || ''}`}>
                            {roleCode}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-700 dark:text-slate-200 font-medium">{u.user_group || '—'}</div>
                          <div className="text-[11px] text-slate-400">{u.profile?.institution || '—'}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col items-start gap-0.5">
                            <StatusBadge status={u.status} />
                            <span className={`text-[10.5px] ${u.email_verified_at ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600'}`}>
                              {u.email_verified_at ? '✓ Terverifikasi' : '• Belum verifikasi'}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-500 tabular-nums whitespace-nowrap">{formatDateTime(u.last_login_at)}</td>
                        <td className="py-3 px-5">
                          <div className="flex items-center justify-end gap-1">
                            {u.status === 'pending_verification' && (
                              <button type="button" onClick={() => verifyUser(u.id)} title="Verifikasi & Aktifkan" className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50">
                                <MailCheck className="w-4 h-4" />
                              </button>
                            )}
                            <button type="button" onClick={() => openDetail(u.id)} title="Detail & Riwayat Login" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                              <Eye className="w-4 h-4" />
                            </button>
                            <button type="button" onClick={() => openEdit(u)} title="Edit" className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50">
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button type="button" onClick={() => setConfirmDeactivate({ id: u.id, name: u.name })} title="Nonaktifkan" className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {users.map((u) => {
                const roleCode = u.role?.code || 'ASESI';
                return (
                  <div key={u.id} className="p-4 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-9 h-9 rounded-lg font-bold text-xs flex items-center justify-center shrink-0 ${ROLE_AVATAR[roleCode]}`}>
                          {initialsOf(u.name)}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-[#0B1F3B] dark:text-white truncate">{u.name}</div>
                          <div className="text-[11px] text-slate-400 truncate">{u.email}</div>
                        </div>
                      </div>
                      <StatusBadge status={u.status} />
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className={`px-2 py-0.5 rounded font-bold text-[10.5px] ${ROLE_PILL[roleCode]}`}>{roleCode}</span>
                      <div className="flex items-center gap-1.5">
                        {u.status === 'pending_verification' && (
                          <button type="button" onClick={() => verifyUser(u.id)} className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-semibold">Verifikasi</button>
                        )}
                        <button type="button" onClick={() => openDetail(u.id)} className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800"><Eye className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => openEdit(u)} className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600"><Edit3 className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span>Hal. {meta.current_page} / {meta.last_page} ({meta.total} pengguna)</span>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 font-medium">
              Sebelumnya
            </button>
            <button type="button" disabled={page >= meta.last_page} onClick={() => setPage((p) => p + 1)} className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 font-medium">
              Berikutnya
            </button>
          </div>
        </div>
      </Card>

      {/* Modals */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={editUser ? 'Edit Pengguna SEAQIL' : 'Tambah Pengguna Baru'}
        subtitle="Atur identitas, peran, status akun, dan kelompok pembelajaran."
      >
        <form onSubmit={handleSaveUser} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3.5">
            <FormField label="Nama Lengkap" required>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="cth. Dr. Rina Sari, M.Pd."
                className={inputClass}
              />
            </FormField>
            <FormField label="Username" required>
              <input
                required
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                placeholder="cth. rina.sari"
                className={`${inputClass} font-mono`}
              />
            </FormField>
          </div>
          <div className="grid sm:grid-cols-2 gap-3.5">
            <FormField label="Email" required>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="nama@seaqil.org"
                className={inputClass}
              />
            </FormField>
            <FormField label="Kata Sandi" hint={editUser ? 'Opsional' : 'Auto jika kosong'}>
              <input
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Min 8 kar, besar/kecil, angka, simbol"
                className={inputClass}
              />
            </FormField>
          </div>
          <div className="grid sm:grid-cols-3 gap-3.5">
            <FormField label="Peran">
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className={inputClass}>
                <option value="ASESI">ASESI</option>
                <option value="ASESOR">ASESOR</option>
                <option value="ADMIN">ADMIN</option>
              </select>
            </FormField>
            <FormField label="Status Akun">
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className={inputClass}>
                <option value="active">Aktif</option>
                <option value="pending_verification">Belum Verifikasi</option>
                <option value="inactive">Nonaktif</option>
                <option value="suspended">Ditangguhkan</option>
                <option value="locked">Terkunci</option>
              </select>
            </FormField>
            <FormField label="Kelompok">
              <input
                value={form.user_group}
                onChange={(e) => setForm({ ...form, user_group: e.target.value })}
                placeholder="Angkatan 2026-A"
                className={inputClass}
              />
            </FormField>
          </div>
          <div className="grid sm:grid-cols-2 gap-3.5">
            <FormField label="Instansi / Sekolah">
              <input
                value={form.institution}
                onChange={(e) => setForm({ ...form, institution: e.target.value })}
                placeholder="Nama institusi"
                className={inputClass}
              />
            </FormField>
            <FormField label="Bidang Bahasa">
              <input
                value={form.language_specialty}
                onChange={(e) => setForm({ ...form, language_specialty: e.target.value })}
                placeholder="Bahasa Inggris / BIPA / Jepang"
                className={inputClass}
              />
            </FormField>
          </div>
          {!editUser && (
            <ToggleSwitch
              checked={form.send_invitation}
              onChange={(v) => setForm({ ...form, send_invitation: v })}
              label="Kirim undangan & wajibkan verifikasi email"
              description="Akun berstatus pending hingga pemilik akun memverifikasi email."
            />
          )}
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 h-10 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {editUser ? 'Simpan Perubahan' : 'Buat Pengguna'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(detailData)} onClose={() => setDetailData(null)} title={detailData?.user?.name || 'Detail'} subtitle={`${detailData?.user?.email || ''} • ${detailData?.user?.role?.name || ''}`} maxWidth="max-w-2xl">
        {detailData && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl bg-slate-50 dark:bg-[#091229] p-3 border border-slate-200/70 dark:border-slate-800">
                <div className="text-slate-400">Kode Anggota</div>
                <div className="font-mono font-bold mt-0.5 text-[#0B1F3B] dark:text-white">{detailData.user.profile?.member_code || '—'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-[#091229] p-3 border border-slate-200/70 dark:border-slate-800">
                <div className="text-slate-400">Status</div>
                <div className="mt-1"><StatusBadge status={detailData.user.status} /></div>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-[#091229] p-3 border border-slate-200/70 dark:border-slate-800">
                <div className="text-slate-400">Program Terdaftar</div>
                <div className="font-bold mt-0.5 text-[#0B1F3B] dark:text-white">{detailData.user.enrollments?.length || 0} Program</div>
              </div>
            </div>
            <div>
              <h3 className="font-bold text-[#0B1F3B] dark:text-white mb-2">Riwayat Login Terbaru</h3>
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 dark:bg-[#091229] text-[10.5px] uppercase text-slate-500">
                    <tr><th className="p-2.5">Waktu</th><th className="p-2.5">Status</th><th className="p-2.5">Perangkat</th><th className="p-2.5">IP</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(detailData.login_history || []).length === 0 ? (
                      <tr><td colSpan={4} className="p-4 text-center text-slate-400">Belum ada riwayat login.</td></tr>
                    ) : (
                      detailData.login_history.map((l: any) => (
                        <tr key={l.id}>
                          <td className="p-2.5 tabular-nums whitespace-nowrap">{formatDateTime(l.logged_in_at)}</td>
                          <td className="p-2.5"><StatusBadge status={l.status === 'success' ? 'active' : 'rejected'} /></td>
                          <td className="p-2.5">{l.browser_info} • {l.device_info}</td>
                          <td className="p-2.5 font-mono">{l.ip_address}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={importOpen} onClose={() => setImportOpen(false)} title="Impor Pengguna Massal (CSV)" subtitle="Unggah berkas .csv atau tempel langsung sesuai format kolom.">
        <form onSubmit={handleImportCsv} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-[#091229] border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 text-xs">
            <span className="text-slate-500">Format: <span className="font-mono text-[11px] text-[#0B1F3B] dark:text-slate-200">name,username,email,role,user_group,institution</span></span>
            <label className="cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-[#0C162E] border border-slate-200 dark:border-slate-700 font-semibold text-indigo-600 dark:text-sky-400 hover:border-indigo-400">
              <Upload className="w-3.5 h-3.5" /> Pilih Berkas .csv
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    setCsvText(await file.text());
                    toast.push('info', `Berkas "${file.name}" dimuat.`);
                  }
                }}
              />
            </label>
          </div>
          <FormField label="Isi CSV" required>
            <textarea rows={6} value={csvText} onChange={(e) => setCsvText(e.target.value)} className={`${textareaClass} font-mono text-xs`} />
          </FormField>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={() => setImportOpen(false)} className="px-4 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="px-4 h-9 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60">
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              Jalankan Impor
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDeactivate)}
        onClose={() => setConfirmDeactivate(null)}
        onConfirm={deactivateUser}
        title="Nonaktifkan Akun Pengguna"
        message={`Akun "${confirmDeactivate?.name || ''}" akan dinonaktifkan sesuai kebijakan retensi data SEAQIL dan tidak dapat login sampai diaktifkan kembali oleh Admin.`}
        confirmLabel="Ya, Nonaktifkan"
        loading={saving}
      />
    </div>
  );
}
