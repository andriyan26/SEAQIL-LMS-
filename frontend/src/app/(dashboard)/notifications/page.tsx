'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck } from 'lucide-react';
import { apiFetch, formatDateTime } from '@/lib/api';
import { Card, EmptyState, LoadingScreen, PageHeader, useToast } from '@/components/ui';

const CATEGORY_LABELS: Record<string, string> = {
  validation: 'Validasi',
  exam: 'Ujian',
  assessment: 'Asesmen',
  enrollment: 'Pendaftaran',
  certificate: 'Sertifikat',
  assignment: 'Tugas',
  system: 'Sistem',
  security: 'Keamanan',
};

export default function NotificationsPage() {
  const toast = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [onlyUnread, setOnlyUnread] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/notifications');
      setItems(res.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const markAll = async () => {
    try {
      await apiFetch('/notifications/read-all', { method: 'POST' });
      toast.push('success', 'Seluruh notifikasi ditandai sudah dibaca.');
      load();
    } catch (err: any) {
      toast.push('error', err?.message || 'Gagal memperbarui notifikasi.');
    }
  };

  const markOne = async (id: number) => {
    try {
      await apiFetch(`/notifications/${id}/read`, { method: 'POST' });
      setItems((prev) => prev.map((x) => (x.id === id ? { ...x, is_read: true } : x)));
    } catch (err: any) {
      toast.push('error', err?.message || 'Gagal menandai notifikasi.');
    }
  };

  if (loading) return <LoadingScreen />;

  const unreadCount = items.filter((n) => !n.is_read).length;
  const visibleItems = onlyUnread ? items.filter((n) => !n.is_read) : items;

  return (
    <div className="space-y-5 animate-page-in">
      <PageHeader
        eyebrow="Notification Center"
        title="Pusat Notifikasi"
        description={`${unreadCount} belum dibaca dari ${items.length} pemberitahuan terbaru.`}
        actions={
          <div className="flex items-center gap-2">
            <div className="inline-flex p-0.5 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => setOnlyUnread(false)}
                className={`px-3 h-8 rounded-lg text-xs font-semibold transition-all ${
                  !onlyUnread ? 'bg-[#0B1F3B] text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Semua
              </button>
              <button
                type="button"
                onClick={() => setOnlyUnread(true)}
                className={`px-3 h-8 rounded-lg text-xs font-semibold transition-all ${
                  onlyUnread ? 'bg-[#0B1F3B] text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Belum Dibaca ({unreadCount})
              </button>
            </div>
            <button
              type="button"
              disabled={unreadCount === 0}
              onClick={markAll}
              className="btn-sheen h-9 px-4 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
            >
              <CheckCheck className="w-4 h-4" /> Tandai Semua
            </button>
          </div>
        }
      />

      <Card padding="p-0" className="overflow-hidden">
        {visibleItems.length === 0 ? (
          <EmptyState icon={<Bell className="w-6 h-6" />} title={onlyUnread ? 'Semua Notifikasi Sudah Dibaca' : 'Belum Ada Notifikasi'} description="Semua pemberitahuan penting akan muncul di sini secara real-time." />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {visibleItems.map((n) => (
              <div
                key={n.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs transition-colors ${
                  !n.is_read ? 'bg-indigo-50/40 dark:bg-indigo-950/25' : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/25'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {!n.is_read && <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0" />}
                    <span className="font-semibold text-[10.5px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {CATEGORY_LABELS[n.category] || n.category}
                    </span>
                    <span className="font-bold text-[#0B1F3B] dark:text-white">{n.title}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{n.message}</p>
                  <div className="text-[11px] text-slate-400 tabular-nums">{formatDateTime(n.created_at)}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {n.action_url && (
                    <Link href={n.action_url} className="px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-sky-300 font-semibold hover:bg-indigo-100 transition-colors">
                      Buka
                    </Link>
                  )}
                  {!n.is_read && (
                    <button type="button" onClick={() => markOne(n.id)} className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                      Tandai Dibaca
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
