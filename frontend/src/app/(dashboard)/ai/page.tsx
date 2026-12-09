'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Send,
  BookOpen,
  FileText,
  Languages,
  MessageSquare,
  PenTool,
  Compass,
  BarChart3,
  Search,
  HelpCircle,
  ShieldAlert,
  ShieldCheck,
  Upload,
  Trash2,
  Loader2,
  Database,
  Plus,
  Copy,
  Check,
  History,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import {
  Card,
  ConfirmDialog,
  EmptyState,
  FormField,
  LoadingScreen,
  inputClass,
  textareaClass,
  useToast,
} from '@/components/ui';
import { ApiError } from '@/types';

const MODE_META: Record<
  string,
  { shortLabel: string; icon: React.ReactNode; prompts: string[] }
> = {
  tutor: {
    shortLabel: 'Tutor',
    icon: <BookOpen className="w-3.5 h-3.5" />,
    prompts: [
      'Jelaskan perbedaan level C4, C5, dan C6 Taksonomi Bloom Revisi',
      'Bagaimana merancang rubrik asesmen keterampilan berbicara CEFR B1?',
      'Berikan contoh strategi pembelajaran bahasa berbasis proyek (PjBL)',
    ],
  },
  summarizer: {
    shortLabel: 'Ringkas',
    icon: <FileText className="w-3.5 h-3.5" />,
    prompts: [
      'Ringkas poin utama pedoman pembelajaran HOTS SEAQIL dalam 5 butir',
      'Buat ikhtisar kompetensi pengajar BIPA tingkat menengah',
      'Sarikan prinsip asesmen formatif dan sumatif untuk kelas bahasa',
    ],
  },
  quiz_generator: {
    shortLabel: 'Buat Kuis',
    icon: <HelpCircle className="w-3.5 h-3.5" />,
    prompts: [
      'Buat 3 soal latihan pilihan ganda HOTS untuk teks eksposisi Bahasa Indonesia',
      'Susun 2 soal isian singkat tentang tata bahasa Jepang JLPT N4',
      'Buatkan stimulus bacaan singkat beserta pertanyaan evaluasi C5',
    ],
  },
  translator: {
    shortLabel: 'Terjemah',
    icon: <Languages className="w-3.5 h-3.5" />,
    prompts: [
      'Terjemahkan secara akademis: "Penguatan literasi bahasa meningkatkan daya kritis peserta didik."',
      'Terjemahkan rubrik penilaian presentasi berikut ke bahasa sasaran dengan laras formal',
      'Bandingkan nuansa terjemahan kalimat instruksional kelas bahasa',
    ],
  },
  conversation: {
    shortLabel: 'Percakapan',
    icon: <MessageSquare className="w-3.5 h-3.5" />,
    prompts: [
      'Mari berlatih dialog wawancara kerja tingkat B1 dengan koreksi ringan',
      'Simulasikan percakapan di perpustakaan kampus dalam bahasa sasaran',
      'Ajak saya berdiskusi tentang budaya literasi digital di Asia Tenggara',
    ],
  },
  writing_assistant: {
    shortLabel: 'Menulis',
    icon: <PenTool className="w-3.5 h-3.5" />,
    prompts: [
      'Tinjau kohesi, koherensi, dan pilihan diksi paragraf abstrak penelitian saya',
      'Bantu susun kerangka esai argumentatif 4 paragraf bertema literasi multibahasa',
      'Perbaiki tata bahasa dan nada formal surat pengantar akademik berikut',
    ],
  },
  recommendation: {
    shortLabel: 'Rekomendasi',
    icon: <Compass className="w-3.5 h-3.5" />,
    prompts: [
      'Rekomendasi jalur belajar berdasarkan progres program saya saat ini',
      'Modul apa yang sebaiknya diprioritaskan sebelum ujian kompetensi HOTS?',
      'Susun rencana belajar mandiri 7 hari untuk persiapan sertifikasi BIPA',
    ],
  },
  feedback: {
    shortLabel: 'Feedback',
    icon: <Sparkles className="w-3.5 h-3.5" />,
    prompts: [
      'Berikan umpan balik konstruktif terhadap rancangan RPP bahasa berbasis HOTS',
      'Evaluasi kekuatan dan area perbaikan esai peserta berikut sesuai rubrik',
      'Sarankan catatan pembinaan asesor yang jelas dan memotivasi',
    ],
  },
  document_qa: {
    shortLabel: 'RAG Dokumen',
    icon: <Search className="w-3.5 h-3.5" />,
    prompts: [
      'Jelaskan level kognitif HOTS menurut pedoman SEAQIL',
      'Apa syarat kelulusan sertifikasi BIPA tingkat menengah?',
      'Bagaimana alur validasi hasil asesmen di Validation Center SEAQIL?',
    ],
  },
  analytics: {
    shortLabel: 'Analitik',
    icon: <BarChart3 className="w-3.5 h-3.5" />,
    prompts: [
      'Analisis tren ketercapaian pembelajaran dan area yang perlu perhatian',
      'Ringkas indikator utama kesiapan peserta menghadapi ujian kompetensi',
      'Bandingkan efektivitas pola belajar peserta berdasarkan progres modul',
    ],
  },
};

function FormattedAiMessage({ text }: { text: string }) {
  const renderInline = (line: string) => {
    const parts = line.split(/(\*\*[^*]+\*\*|_[^_]+_|\*[^*]+\*)/g);
    return parts.map((p, idx) => {
      if (p.startsWith('**') && p.endsWith('**')) {
        return (
          <strong key={idx} className="font-bold text-[#0B1F3B] dark:text-white">
            {p.slice(2, -2)}
          </strong>
        );
      }
      if ((p.startsWith('_') && p.endsWith('_')) || (p.startsWith('*') && p.endsWith('*'))) {
        return (
          <em key={idx} className="italic opacity-90">
            {p.slice(1, -1)}
          </em>
        );
      }
      return <React.Fragment key={idx}>{p}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-1.5">
      {text.split('\n').map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;
        if (line.startsWith('### ')) {
          return (
            <h4 key={idx} className="text-[13px] font-bold text-[#0B1F3B] dark:text-sky-300 pt-1">
              {line.slice(4)}
            </h4>
          );
        }
        if (line.startsWith('> ')) {
          return (
            <blockquote
              key={idx}
              className="border-l-2 border-indigo-400 pl-3 py-1 my-1 bg-white/70 dark:bg-[#0D1730] rounded-r-lg text-slate-600 dark:text-slate-300"
            >
              {renderInline(line.slice(2))}
            </blockquote>
          );
        }
        if (line.startsWith('- ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="text-indigo-500 font-bold mt-0.5">•</span>
              <span>{renderInline(line.slice(2))}</span>
            </div>
          );
        }
        return (
          <p key={idx} className="leading-relaxed">
            {renderInline(line)}
          </p>
        );
      })}
    </div>
  );
}

export default function SeaqilAiAssistantPage() {
  const { user } = useAuth();
  const toast = useToast();
  const canManageDocs = user?.role === 'ADMIN' || user?.role === 'ASESOR';

  const [status, setStatus] = useState<any>(null);
  const [conversations, setConversations] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [mode, setMode] = useState('document_qa');
  const [targetLang, setTargetLang] = useState('Bahasa Inggris');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [tab, setTab] = useState<'chat' | 'rag'>('chat');
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | number | null>(null);
  const [showMobileHistory, setShowMobileHistory] = useState(false);

  // RAG document form & delete confirmation
  const [docTitle, setDocTitle] = useState('');
  const [docText, setDocText] = useState('');
  const [docSearch, setDocSearch] = useState('');
  const [indexing, setIndexing] = useState(false);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<{ id: number; title: string } | null>(null);
  const [deletingDoc, setDeletingDoc] = useState(false);

  const scrollEndRef = useRef<HTMLDivElement>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [stRes, cRes, dRes] = await Promise.all([
        apiFetch('/ai/status'),
        apiFetch('/ai/conversations'),
        apiFetch('/ai/documents'),
      ]);
      setStatus(stRes.data);
      setConversations(cRes.data || []);
      setDocuments(dRes.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const sendMessage = async (e?: React.FormEvent, overrideText?: string) => {
    e?.preventDefault();
    const text = (overrideText ?? input).trim();
    if (!text || sending || status?.blocked_by_active_exam) return;
    setInput('');
    setSending(true);
    setMessages((prev) => [...prev, { id: Date.now(), role: 'user', content: text }]);

    try {
      const res = await apiFetch('/ai/chat', {
        method: 'POST',
        body: { conversation_id: activeConvId, mode, message: text, target_language: targetLang },
      });
      setActiveConvId(res.data.conversation_id);
      setMessages((prev) => [...prev, res.data.assistant_message]);
      const [cRes, stRes] = await Promise.all([apiFetch('/ai/conversations'), apiFetch('/ai/status')]);
      setConversations(cRes.data || []);
      setStatus(stRes.data);
    } catch (err) {
      toast.push('error', (err as ApiError).message);
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setSending(false);
    }
  };

  const uploadRagDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    setIndexing(true);
    try {
      const res = await apiFetch('/ai/documents', {
        method: 'POST',
        body: { title: docTitle, raw_text: docText },
      });
      toast.push('success', res.message || 'Dokumen berhasil di-chunk dan diindeks ke RAG.');
      setDocTitle('');
      setDocText('');
      const dRes = await apiFetch('/ai/documents');
      setDocuments(dRes.data || []);
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setIndexing(false);
    }
  };

  const deleteDoc = async () => {
    if (!confirmDeleteDoc) return;
    setDeletingDoc(true);
    try {
      await apiFetch(`/ai/documents/${confirmDeleteDoc.id}`, { method: 'DELETE' });
      toast.push('success', `Dokumen "${confirmDeleteDoc.title}" dihapus dari RAG.`);
      setDocuments((prev) => prev.filter((d) => d.id !== confirmDeleteDoc.id));
      setConfirmDeleteDoc(null);
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setDeletingDoc(false);
    }
  };

  const copyMessage = async (id: string | number, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      toast.push('info', 'Salin manual dari kotak pesan.');
    }
  };

  if (loading) return <LoadingScreen label="Menyiapkan SEAQIL AI Studio..." />;

  const quotaPct = status
    ? Math.min(100, Math.round((status.tokens_used_today / Math.max(1, status.daily_token_limit)) * 100))
    : 0;

  const activeModeObj = (status?.modes || []).find((m: any) => m.code === mode);
  const activeModeMeta = MODE_META[mode] || MODE_META.document_qa;
  const filteredDocs = documents.filter((d) => {
    if (!docSearch.trim()) return true;
    const q = docSearch.toLowerCase();
    return `${d.title || ''} ${d.raw_text || ''}`.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-3.5 animate-page-in">
      {/* Compact Executive AI Studio Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3.5 border-b border-slate-200/75 dark:border-slate-800/90">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-indigo-600 dark:text-sky-400">
            <Sparkles className="w-3 h-3" /> Generative AI &amp; RAG
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0B1F3B] dark:text-white leading-tight">
            SEAQIL AI Assistant
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Compact Inline Quota Pill */}
          <div
            className="hidden sm:flex items-center gap-2.5 h-9 px-3 rounded-xl bg-white dark:bg-[#0C162E] border border-slate-200/80 dark:border-slate-800 text-xs"
            title={`Kuota harian terpakai: ${quotaPct}%`}
          >
            <span className="text-[11px] font-medium text-slate-500">Kuota</span>
            <div className="w-16 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${Math.max(4, quotaPct)}%` }} />
            </div>
            <span className="font-mono text-[11px] font-bold text-[#0B1F3B] dark:text-white tabular-nums">{quotaPct}%</span>
          </div>

          {/* Segmented Tab Switcher */}
          <div className="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => setTab('chat')}
              className={`h-7 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                tab === 'chat'
                  ? 'bg-[#0B1F3B] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#0B1F3B]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" /> Workspace AI
            </button>
            <button
              type="button"
              onClick={() => setTab('rag')}
              className={`h-7 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                tab === 'rag'
                  ? 'bg-[#0B1F3B] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#0B1F3B]'
              }`}
            >
              <Database className="w-3.5 h-3.5" /> Dokumen RAG ({documents.length})
            </button>
          </div>
        </div>
      </div>

      {status?.blocked_by_active_exam && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/50 dark:border-rose-900 px-4 py-2.5 flex items-center gap-2.5 text-xs text-rose-800 dark:text-rose-200">
          <ShieldAlert className="w-4 h-4 shrink-0 text-rose-600" />
          <span>
            <strong>Ujian Aktif Terdeteksi:</strong> SEAQIL AI dinonaktifkan otomatis hingga sesi ujian Anda selesai.
          </span>
        </div>
      )}

      {tab === 'chat' ? (
        <div className="space-y-3">
          {/* Sleek Single-Row Scrollable 10-Mode Bar (Zero awkward 2-row wrap!) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sidebar-scroll">
            {(status?.modes || []).map((m: any) => {
              const active = mode === m.code;
              const meta = MODE_META[m.code];
              return (
                <button
                  key={m.code}
                  type="button"
                  onClick={() => setMode(m.code)}
                  title={`${m.label} — ${m.desc}`}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all duration-150 ${
                    active
                      ? 'bg-[#0B1F3B] dark:bg-indigo-600 text-white border-transparent shadow-sm'
                      : 'bg-white dark:bg-[#0C162E] border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-indigo-400'
                  }`}
                >
                  <span className={active ? 'text-sky-300 dark:text-white' : 'text-indigo-500'}>
                    {meta?.icon || <Sparkles className="w-3.5 h-3.5" />}
                  </span>
                  {meta?.shortLabel || m.label}
                </button>
              );
            })}
          </div>

          {/* Viewport-Fitted AI Studio Grid — Prompt Composer ALWAYS Above the Fold! */}
          <div className="grid lg:grid-cols-12 gap-4 items-stretch">
            {/* Desktop History Rail */}
            <Card
              padding="p-3.5"
              className="hidden lg:flex lg:col-span-3 flex-col justify-between h-[calc(100vh-15rem)] min-h-[430px] max-h-[600px]"
            >
              <div className="flex flex-col min-h-0 flex-1">
                <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5" /> Riwayat ({conversations.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveConvId(null);
                      setMessages([]);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-[11px] font-semibold text-indigo-700 dark:text-sky-300 hover:bg-indigo-100 transition-colors"
                  >
                    <Plus className="w-3 h-3" /> Baru
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto sidebar-scroll py-2 space-y-1">
                  {conversations.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center px-2 py-6">
                      <MessageSquare className="w-5 h-5 text-slate-300 dark:text-slate-600 mb-1.5" />
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        Percakapan baru Anda akan tersimpan otomatis di sini.
                      </p>
                    </div>
                  ) : (
                    conversations.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setActiveConvId(c.id);
                          setMode(c.mode || 'document_qa');
                          setMessages(c.messages || []);
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-xl text-xs transition-colors ${
                          activeConvId === c.id
                            ? 'bg-indigo-50 dark:bg-indigo-950/60 font-semibold text-[#0B1F3B] dark:text-white'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="truncate">{c.title}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {MODE_META[c.mode]?.shortLabel || c.mode}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>

              <div className="pt-2.5 mt-2 border-t border-slate-100 dark:border-slate-800 flex items-start gap-2 text-[10.5px] text-slate-400 leading-snug">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>Guardrail aktif: aman dari kebocoran kunci ujian &amp; keputusan asesor.</span>
              </div>
            </Card>

            {/* Main Chat Canvas */}
            <Card
              padding="p-0"
              className="lg:col-span-9 flex flex-col h-[calc(100vh-15rem)] min-h-[430px] max-h-[600px] overflow-hidden"
            >
              {/* Active Mode Bar */}
              <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-[#091229]">
                <div className="flex items-center gap-2 text-xs min-w-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <strong className="text-[#0B1F3B] dark:text-white truncate">
                    {activeModeObj?.label || 'SEAQIL AI'}
                  </strong>
                  <span className="hidden md:inline text-slate-400 truncate">— {activeModeObj?.desc}</span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {(mode === 'translator' || mode === 'conversation') && (
                    <select
                      value={targetLang}
                      onChange={(e) => setTargetLang(e.target.value)}
                      className="h-7 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C162E] text-xs font-medium"
                    >
                      <option>Bahasa Inggris</option>
                      <option>Bahasa Jepang</option>
                      <option>Bahasa Jerman</option>
                      <option>Bahasa Prancis</option>
                      <option>Bahasa Arab</option>
                      <option>Bahasa Indonesia</option>
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowMobileHistory((v) => !v)}
                    className="lg:hidden h-7 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C162E] text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <History className="w-3 h-3" /> Riwayat ({conversations.length})
                  </button>
                </div>
              </div>

              {/* Mobile Collapsible History Drawer */}
              {showMobileHistory && (
                <div className="lg:hidden px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-[#091229] flex items-center gap-1.5 overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveConvId(null);
                      setMessages([]);
                      setShowMobileHistory(false);
                    }}
                    className="shrink-0 px-2.5 py-1 rounded-lg bg-[#0B1F3B] text-white text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Baru
                  </button>
                  {conversations.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setActiveConvId(c.id);
                        setMode(c.mode || 'document_qa');
                        setMessages(c.messages || []);
                        setShowMobileHistory(false);
                      }}
                      className="shrink-0 max-w-[180px] truncate px-2.5 py-1 rounded-lg bg-white dark:bg-[#0C162E] border border-slate-200 dark:border-slate-700 text-[11px]"
                    >
                      {c.title}
                    </button>
                  ))}
                </div>
              )}

              {/* Messages Viewport */}
              <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center max-w-xl mx-auto space-y-3 py-2">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-50 to-sky-50 dark:from-indigo-950/80 dark:to-sky-950/60 border border-indigo-100 dark:border-indigo-900 text-indigo-600 dark:text-sky-300 flex items-center justify-center">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-[#0B1F3B] dark:text-white">
                        {activeModeObj?.label || 'SEAQIL AI Assistant'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-md mx-auto">
                        {activeModeObj?.desc || 'Tanyakan materi bahasa, pedoman SEAQIL, atau praktik latihan interaktif.'}
                      </p>
                    </div>

                    <div className="grid sm:grid-cols-3 gap-2 w-full pt-1">
                      {activeModeMeta.prompts.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => sendMessage(undefined, prompt)}
                          className="text-left p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#091229] hover:border-indigo-400 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/40 text-[11.5px] text-slate-700 dark:text-slate-200 leading-snug transition-all duration-150"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((msg, i) => (
                    <div key={msg.id || i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[88%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-xs ${
                          msg.role === 'user'
                            ? 'bg-[#0B1F3B] text-white leading-relaxed shadow-sm'
                            : 'bg-slate-50 dark:bg-[#091229] border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {msg.role === 'user' ? (
                          msg.content
                        ) : (
                          <>
                            <FormattedAiMessage text={msg.content} />
                            <div className="mt-2 pt-2 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-end">
                              <button
                                type="button"
                                onClick={() => copyMessage(msg.id || i, msg.content)}
                                className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-slate-400 hover:text-indigo-600 dark:hover:text-sky-300 transition-colors"
                              >
                                {copiedId === (msg.id || i) ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-500" /> Disalin
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" /> Salin
                                  </>
                                )}
                              </button>
                            </div>
                          </>
                        )}

                        {msg.sources_json?.length > 0 && (
                          <div className="mt-2.5 pt-2.5 border-t border-slate-200 dark:border-slate-700 space-y-1.5">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-sky-400">
                              Sumber Dokumen RAG
                            </div>
                            <div className="grid sm:grid-cols-2 gap-1.5">
                              {msg.sources_json.map((src: any, si: number) => (
                                <div
                                  key={si}
                                  className="rounded-lg bg-white dark:bg-[#0C162E] border border-slate-200/70 dark:border-slate-800 p-2 text-[11px]"
                                >
                                  <div className="font-semibold text-[#0B1F3B] dark:text-white truncate">
                                    {src.document_title}{' '}
                                    <span className="text-emerald-600 font-bold ml-1">({Math.round(src.score * 100)}%)</span>
                                  </div>
                                  <div className="text-slate-500 line-clamp-2 mt-0.5">{src.snippet}...</div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
                {sending && (
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin text-indigo-600" /> Menelusuri dokumen SEAQIL &amp; menyusun jawaban...
                  </div>
                )}
                <div ref={scrollEndRef} />
              </div>

              {/* Sticky Composer Always Visible Above the Fold */}
              <form
                onSubmit={sendMessage}
                className="p-3 border-t border-slate-100 dark:border-slate-800 flex gap-2 bg-white dark:bg-[#0C162E]"
              >
                <input
                  disabled={sending || status?.blocked_by_active_exam}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={`Ketik pertanyaan untuk mode ${activeModeMeta.shortLabel}...`}
                  className="flex-1 h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-xs sm:text-sm focus:outline-none focus:bg-white dark:focus:bg-[#0E1A36] focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 transition-all"
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim() || status?.blocked_by_active_exam}
                  className="btn-sheen h-10 px-4 sm:px-5 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0"
                >
                  <Send className="w-3.5 h-3.5" /> Kirim
                </button>
              </form>
            </Card>
          </div>
        </div>
      ) : (
        /* Upgraded RAG Knowledge Base Workspace */
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          {canManageDocs && (
            <Card className="lg:col-span-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-sky-300 flex items-center justify-center">
                    <Upload className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-[#0B1F3B] dark:text-white">Indeks Dokumen RAG</h2>
                    <p className="text-[11px] text-slate-400">Otomatis dipecah menjadi chunk &amp; vektor</p>
                  </div>
                </div>
                <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-indigo-600 dark:text-sky-400 hover:border-indigo-400">
                  <Upload className="w-3 h-3" /> .txt/.md
                  <input
                    type="file"
                    accept=".txt,.md,text/plain,text/markdown"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        if (!docTitle) setDocTitle(file.name.replace(/\.(txt|md)$/i, ''));
                        setDocText(await file.text());
                        toast.push('info', `Berkas "${file.name}" dimuat.`);
                      }
                    }}
                  />
                </label>
              </div>

              <form onSubmit={uploadRagDocument} className="space-y-3.5">
                <FormField label="Judul Dokumen Pembelajaran" required>
                  <input
                    required
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="cth. Pedoman Penyusunan Soal HOTS Bahasa 2026"
                    className={inputClass}
                  />
                </FormField>
                <FormField label="Konten Teks / Pedoman" required hint={`${docText.length} karakter`}>
                  <textarea
                    required
                    rows={7}
                    value={docText}
                    onChange={(e) => setDocText(e.target.value)}
                    placeholder="Tempelkan materi, silabus, atau pedoman resmi SEAQIL untuk diindeks ke basis pengetahuan AI..."
                    className={textareaClass}
                  />
                </FormField>
                <button
                  type="submit"
                  disabled={indexing}
                  className="btn-sheen w-full h-10 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {indexing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
                  Indeks ke Vector Storage
                </button>
              </form>
            </Card>
          )}

          <Card className={`${canManageDocs ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-4`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h2 className="text-sm font-bold text-[#0B1F3B] dark:text-white">
                  Dokumen Terindeks ({filteredDocs.length})
                </h2>
                <p className="text-[11px] text-slate-400">Sumber referensi utama mode RAG &amp; Tutor SEAQIL AI</p>
              </div>
              <div className="relative sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={docSearch}
                  onChange={(e) => setDocSearch(e.target.value)}
                  placeholder="Cari dokumen RAG..."
                  className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            {filteredDocs.length === 0 ? (
              <EmptyState
                icon={<Database className="w-5 h-5" />}
                title="Belum ada dokumen terindeks"
                description="Unggah atau tempelkan pedoman SEAQIL agar AI dapat menjawab berbasis referensi resmi."
              />
            ) : (
              <div className="space-y-2.5">
                {filteredDocs.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-[#091229] p-4 flex items-start justify-between gap-3 text-xs hover:border-indigo-300/80 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-[#0B1F3B] dark:text-white">{d.title}</div>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-sky-300 font-semibold text-[10.5px] tabular-nums">
                          {d.chunk_count} chunk vektor
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold text-[10.5px]">
                          {d.status === 'indexed' ? 'Terindeks' : d.status}
                        </span>
                      </div>
                      <p className="text-slate-500 dark:text-slate-400 mt-2 line-clamp-2 leading-relaxed">{d.raw_text}</p>
                    </div>
                    {user?.role === 'ADMIN' && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteDoc({ id: d.id, title: d.title })}
                        title="Hapus dokumen"
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 shrink-0 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDeleteDoc)}
        onClose={() => setConfirmDeleteDoc(null)}
        onConfirm={deleteDoc}
        title="Hapus Dokumen RAG"
        message={`Dokumen "${confirmDeleteDoc?.title || ''}" beserta seluruh chunk embedding-nya akan dihapus dari basis pengetahuan SEAQIL AI.`}
        confirmLabel="Ya, Hapus Dokumen"
        loading={deletingDoc}
      />
    </div>
  );
}
