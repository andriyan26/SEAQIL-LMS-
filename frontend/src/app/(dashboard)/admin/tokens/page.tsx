'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, Plus, Copy, Power, History, Check, Clock, Users, Loader2 } from 'lucide-react';
import { apiFetch, formatDateTime } from '@/lib/api';
import {
  Card,
  FormField,
  LoadingScreen,
  Modal,
  PageHeader,
  StatusBadge,
  inputClass,
  useToast,
} from '@/components/ui';
import { ApiError } from '@/types';

function toLocalInputDate(hoursFromNow: number): string {
  const d = new Date(Date.now() + hoursFromNow * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AdminTokensPage() {
  const toast = useToast();
  const [tokens, setTokens] = useState<any[]>([]);
  const [exams, setExams] = useState<any[]>([]);
  const [examFilter, setExamFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [usagesModal, setUsagesModal] = useState<{ open: boolean; label: string; rows: any[] }>({ open: false, label: '', rows: [] });
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const [form, setForm] = useState({
    exam_id: '',
    label: 'Sesi Ujian Utama',
    max_uses: 50,
    max_participants: 50,
    expires_at: toLocalInputDate(24 * 7),
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, eRes] = await Promise.all([apiFetch('/exam-tokens'), apiFetch('/exams')]);
      setTokens(tRes.data || []);
      setExams(eRes.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setForm({
      exam_id: exams[0]?.id ? String(exams[0].id) : '',
      label: 'Sesi Ujian Utama',
      max_uses: 50,
      max_participants: 50,
      expires_at: toLocalInputDate(24 * 7),
    });
    setCreateOpen(true);
  };

  const generateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch('/exam-tokens', {
        method: 'POST',
        body: {
          exam_id: Number(form.exam_id),
          label: form.label,
          max_uses: Number(form.max_uses),
          max_participants: Number(form.max_participants),
          expires_at: form.expires_at || undefined,
        },
      });
      toast.push('success', `Token ${res.data.token_code} berhasil dibuat.`);
      setCreateOpen(false);
      load();
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const toggleToken = async (id: number) => {
    try {
      const res = await apiFetch(`/exam-tokens/${id}/toggle`, { method: 'POST' });
      toast.push('info', res.message);
      load();
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    }
  };

  const openUsages = async (t: any) => {
    try {
      const res = await apiFetch(`/exam-tokens/${t.id}/usages`);
      setUsagesModal({ open: true, label: t.token_code, rows: res.data || [] });
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    }
  };

  const copyCode = (id: number, code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedId(id);
    toast.push('success', `Token ${code} disalin ke clipboard.`);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const filtered = tokens.filter((t) => (examFilter ? String(t.exam_id) === examFilter : true));

  return (
    <div className="space-y-5 animate-page-in">
      <PageHeader
        eyebrow="Exam Security"
        title="Token Ujian"
        description="Token kriptografis berbatas kuota & masa berlaku dengan penguncian transaksi database anti-duplikasi."
        actions={
          <div className="flex items-center gap-2">
            <select
              value={examFilter}
              onChange={(e) => setExamFilter(e.target.value)}
              className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C162E] px-3 text-xs font-medium"
            >
              <option value="">Semua Ujian</option>
              {exams.map((ex) => <option key={ex.id} value={ex.id}>{ex.code}</option>)}
            </select>
            <button
              type="button"
              onClick={openCreate}
              className="btn-sheen h-9 px-4 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" /> Generate Token
            </button>
          </div>
        }
      />

      {loading ? (
        <LoadingScreen />
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((t) => {
            const pct = Math.min(100, Math.round((t.used_count / Math.max(1, t.max_uses)) * 100));
            return (
              <Card key={t.id} className="flex flex-col justify-between gap-4 hover:border-indigo-300 transition-all">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
                        <KeyRound className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="inline-block font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-sky-300">
                          {t.exam?.code}
                        </span>
                        <div className="text-xs font-bold text-[#0B1F3B] dark:text-white mt-1 leading-snug">{t.label || 'Token Ujian'}</div>
                        <div className="text-[11px] text-slate-400 line-clamp-1">{t.exam?.title}</div>
                      </div>
                    </div>
                    <StatusBadge status={t.status} />
                  </div>

                  <div className="mt-4 rounded-xl bg-[#0B1F3B]/[0.04] dark:bg-[#091229] border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <code className="font-mono text-sm font-bold tracking-wider text-[#0B1F3B] dark:text-sky-300 select-all">
                      {t.token_code}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyCode(t.id, t.token_code)}
                      className="px-2 py-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 text-[11px] font-semibold"
                    >
                      {copiedId === t.id ? (
                        <><Check className="w-3.5 h-3.5 text-emerald-600" /> Disalin</>
                      ) : (
                        <><Copy className="w-3.5 h-3.5" /> Salin</>
                      )}
                    </button>
                  </div>

                  <div className="mt-3.5 space-y-2 text-[11.5px]">
                    <div className="flex items-center justify-between text-slate-500">
                      <span className="inline-flex items-center gap-1"><Users className="w-3.5 h-3.5" /> Kuota Terpakai</span>
                      <strong className="text-[#0B1F3B] dark:text-white tabular-nums">{t.used_count} / {t.max_uses}</strong>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full rounded-full bg-gradient-to-r from-[#0B1F3B] to-indigo-500" style={{ width: `${Math.max(4, pct)}%` }} />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
                      <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> {formatDateTime(t.expires_at)}</span>
                      <span>Maks {t.max_participants} peserta</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <button type="button" onClick={() => openUsages(t)} className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-sky-400 hover:underline">
                    <History className="w-3.5 h-3.5" /> Riwayat ({t.usages_count})
                  </button>
                  <button type="button" onClick={() => toggleToken(t.id)} className={`inline-flex items-center gap-1 font-semibold ${t.is_active ? 'text-rose-600' : 'text-emerald-600'}`}>
                    <Power className="w-3.5 h-3.5" /> {t.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* ================= MODAL: GENERATE TOKEN ================= */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Generate Token Ujian Aman"
        subtitle="Kode acak kriptografis dibuat otomatis di server dan disimpan dalam bentuk hash SHA-256."
      >
        <form onSubmit={generateToken} className="space-y-4">
          <FormField label="Pilih Ujian" required>
            <select required value={form.exam_id} onChange={(e) => setForm({ ...form, exam_id: e.target.value })} className={inputClass}>
              <option value="">-- Pilih Ujian --</option>
              {exams.map((ex) => <option key={ex.id} value={ex.id}>{ex.code} — {ex.title}</option>)}
            </select>
          </FormField>

          <FormField label="Label Sesi / Gelombang" required>
            <input required value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="Contoh: Sesi Pagi Ruang A" className={inputClass} />
          </FormField>

          <div className="grid grid-cols-2 gap-3.5">
            <FormField label="Batas Penggunaan" required hint="Total klaim">
              <input type="number" min={1} max={10000} required value={form.max_uses} onChange={(e) => setForm({ ...form, max_uses: Number(e.target.value) })} className={`${inputClass} tabular-nums font-semibold`} />
            </FormField>
            <FormField label="Batas Peserta Unik" required hint="Per akun asesi">
              <input type="number" min={1} max={10000} required value={form.max_participants} onChange={(e) => setForm({ ...form, max_participants: Number(e.target.value) })} className={`${inputClass} tabular-nums font-semibold`} />
            </FormField>
          </div>

          <FormField label="Masa Berlaku Token" hint="Atau pilih preset cepat">
            <div className="flex flex-wrap gap-1.5 mb-2">
              {[
                { label: '2 Jam', hrs: 2 },
                { label: '24 Jam', hrs: 24 },
                { label: '7 Hari', hrs: 24 * 7 },
                { label: '30 Hari', hrs: 24 * 30 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setForm({ ...form, expires_at: toLocalInputDate(preset.hrs) })}
                  className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-sky-300 text-[11px] font-semibold hover:bg-indigo-100 transition-colors"
                >
                  +{preset.label}
                </button>
              ))}
            </div>
            <input type="datetime-local" value={form.expires_at} onChange={(e) => setForm({ ...form, expires_at: e.target.value })} className={inputClass} />
          </FormField>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={() => setCreateOpen(false)} className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="btn-sheen h-10 px-5 rounded-xl bg-[#0B1F3B] text-white text-xs font-semibold inline-flex items-center gap-2">
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Generate Token
            </button>
          </div>
        </form>
      </Modal>

      {/* ================= MODAL: RIWAYAT PENGGUNAAN TOKEN ================= */}
      <Modal
        open={usagesModal.open}
        onClose={() => setUsagesModal({ open: false, label: '', rows: [] })}
        title={`Riwayat Penggunaan Token`}
        subtitle={`Kode: ${usagesModal.label}`}
        maxWidth="max-w-2xl"
      >
        {usagesModal.rows.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-8">Token ini belum digunakan oleh peserta mana pun.</p>
        ) : (
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#091229] text-[10.5px] uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-3.5">Peserta</th>
                  <th className="py-2.5 px-3">Status Sesi</th>
                  <th className="py-2.5 px-3">IP</th>
                  <th className="py-2.5 px-3.5 text-right">Waktu Klaim</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {usagesModal.rows.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 px-3.5">
                      <div className="font-semibold text-[#0B1F3B] dark:text-white">{u.user?.name}</div>
                      <div className="text-[11px] text-slate-400">{u.user?.email}</div>
                    </td>
                    <td className="py-2.5 px-3"><StatusBadge status={u.session?.status || 'active'} /></td>
                    <td className="py-2.5 px-3 font-mono text-slate-500">{u.ip_address}</td>
                    <td className="py-2.5 px-3.5 text-right text-slate-500 tabular-nums">{formatDateTime(u.used_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </div>
  );
}
