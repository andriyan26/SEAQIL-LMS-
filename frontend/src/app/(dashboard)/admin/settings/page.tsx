'use client';

import React, { useEffect, useState } from 'react';
import { Save, Shield, History, Search } from 'lucide-react';
import { apiFetch, formatDateTime } from '@/lib/api';
import { Card, LoadingScreen, PageHeader, useToast } from '@/components/ui';
import { ApiError } from '@/types';

export default function AdminSettingsPage() {
  const toast = useToast();
  const [settings, setSettings] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [logSearch, setLogSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'settings' | 'audit'>('settings');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([apiFetch('/system/settings'), apiFetch('/system/audit-logs?per_page=50')])
      .then(([sRes, aRes]) => {
        setSettings(sRes.data || []);
        setLogs(aRes.data || []);
      })
      .catch((err: any) => toast.push('error', err?.message || 'Gagal memuat pengaturan sistem.'))
      .finally(() => setLoading(false));
  }, [toast]);

  const updateField = (key: string, val: string) => {
    setSettings((prev) => prev.map((s) => (s.key === key ? { ...s, value: val } : s)));
  };

  const saveAll = async () => {
    setSaving(true);
    try {
      const res = await apiFetch('/system/settings', {
        method: 'PUT',
        body: {
          settings: settings.map((s) => ({
            key: s.key,
            value: s.value,
            group: s.group,
            value_type: s.value_type,
            description: s.description,
          })),
        },
      });
      toast.push('success', res.message);
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingScreen />;

  const groups = Array.from(new Set(settings.map((s) => s.group || 'general')));
  const filteredLogs = logs.filter((l) =>
    logSearch.trim()
      ? `${l.user?.name || ''} ${l.action} ${l.description || ''}`.toLowerCase().includes(logSearch.toLowerCase())
      : true
  );

  return (
    <div className="space-y-5 animate-page-in">
      <PageHeader
        eyebrow="Tata Kelola & Keamanan"
        title="Pengaturan Sistem & Audit Logs"
        description="Kelola kebijakan autentikasi (OTP, lockout), kuota SEAQIL AI, dan telusuri jejak audit sistem."
        actions={
          <div className="flex gap-1.5">
            <button type="button" onClick={() => setTab('settings')} className={`h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border ${tab === 'settings' ? 'bg-[#0B1F3B] text-white border-[#0B1F3B]' : 'bg-white dark:bg-[#0C162E] border-slate-200 dark:border-slate-700'}`}>
              <Shield className="w-3.5 h-3.5" /> Kebijakan
            </button>
            <button type="button" onClick={() => setTab('audit')} className={`h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border ${tab === 'audit' ? 'bg-[#0B1F3B] text-white border-[#0B1F3B]' : 'bg-white dark:bg-[#0C162E] border-slate-200 dark:border-slate-700'}`}>
              <History className="w-3.5 h-3.5" /> Audit Logs ({logs.length})
            </button>
          </div>
        }
      />

      {tab === 'settings' ? (
        <div className="space-y-4">
          {groups.map((grp) => (
            <Card key={grp} className="space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-indigo-600 dark:text-sky-400">
                Kategori: {grp}
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {settings
                  .filter((s) => (s.group || 'general') === grp)
                  .map((s) => (
                    <div key={s.key} className="py-3 grid sm:grid-cols-12 gap-3 items-center">
                      <div className="sm:col-span-6">
                        <div className="text-xs font-bold font-mono text-[#0B1F3B] dark:text-white">{s.key}</div>
                        <div className="text-[11.5px] text-slate-400 mt-0.5">{s.description}</div>
                      </div>
                      <div className="sm:col-span-6 flex justify-end">
                        {s.value_type === 'boolean' ? (
                          <button
                            type="button"
                            onClick={() => updateField(s.key, s.value === 'true' ? 'false' : 'true')}
                            className={`w-12 h-6 rounded-full p-0.5 transition-colors ${
                              s.value === 'true' ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                            }`}
                          >
                            <div
                              className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                                s.value === 'true' ? 'translate-x-6' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        ) : (
                          <input
                            value={s.value ?? ''}
                            onChange={(e) => updateField(s.key, e.target.value)}
                            className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-xs font-mono"
                          />
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            </Card>
          ))}

          <div className="flex justify-end">
            <button type="button" disabled={saving} onClick={saveAll} className="btn-sheen h-10 px-5 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-2">
              <Save className="w-4 h-4" /> {saving ? 'Menyimpan...' : 'Simpan Semua Kebijakan'}
            </button>
          </div>
        </div>
      ) : (
        <Card padding="p-0" className="overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800">
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Cari aksi, pengguna, atau deskripsi audit..."
                className="w-full h-9 pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-xs"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#091229] border-b border-slate-200 dark:border-slate-800 text-[10.5px] uppercase text-slate-500">
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">Pengguna</th>
                  <th className="py-3 px-4">Aksi</th>
                  <th className="py-3 px-4">Deskripsi</th>
                  <th className="py-3 px-4">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredLogs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4 tabular-nums whitespace-nowrap text-slate-500">{formatDateTime(l.created_at)}</td>
                    <td className="py-3 px-4 font-semibold">{l.user?.name || 'Sistem'} <span className="text-[10px] text-indigo-600 ml-1">{l.role_name}</span></td>
                    <td className="py-3 px-4 font-mono text-[11px] text-indigo-700 dark:text-sky-300">{l.action}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{l.description}</td>
                    <td className="py-3 px-4 font-mono text-slate-400">{l.ip_address}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
