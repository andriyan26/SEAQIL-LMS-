'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Download,
  Upload,
  Trash2,
  FileSpreadsheet,
  CheckCircle2,
  Edit3,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { apiFetch, getApiDownloadUrl } from '@/lib/api';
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

const SAMPLE_IMPORT_JSON = JSON.stringify(
  [
    {
      category: 'Literasi Bahasa',
      question_type: 'multiple_choice',
      difficulty: 'medium',
      weight: 15,
      prompt: 'Strategi pembelajaran yang mendorong peserta membandingkan dua sumber informasi autentik termasuk level kognitif...',
      options: [
        { option_label: 'A', option_text: 'Mengingat (C1)', is_correct: false },
        { option_label: 'B', option_text: 'Menganalisis (C4)', is_correct: true },
        { option_label: 'C', option_text: 'Menyalin (C1)', is_correct: false },
      ],
    },
    {
      category: 'Asesmen Formatif',
      question_type: 'true_false',
      difficulty: 'easy',
      weight: 10,
      prompt: 'Pernyataan: Umpan balik formatif membantu peserta didik memperbaiki kompetensi secara bertahap.',
      options: [
        { option_label: 'A', option_text: 'Benar', is_correct: true },
        { option_label: 'B', option_text: 'Salah', is_correct: false },
      ],
    },
  ],
  null,
  2
);

const Q_TYPES = [
  { key: 'multiple_choice', label: 'Pilihan Ganda' },
  { key: 'true_false', label: 'Benar / Salah' },
  { key: 'short_answer', label: 'Isian Singkat' },
  { key: 'essay', label: 'Esai' },
  { key: 'file_upload', label: 'Unggah Berkas' },
];

export default function AdminExamsPage() {
  const toast = useToast();
  const [exams, setExams] = useState<any[]>([]);
  const [programs, setPrograms] = useState<any[]>([]);
  const [selectedExam, setSelectedExam] = useState<any>(null);
  const [qTypeFilter, setQTypeFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [examModal, setExamModal] = useState<{ open: boolean; editing: any | null }>({ open: false, editing: null });
  const [qModal, setQModal] = useState(false);
  const [importModal, setImportModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [importJson, setImportJson] = useState(SAMPLE_IMPORT_JSON);

  const [examForm, setExamForm] = useState({
    program_id: '',
    code: '',
    title: '',
    description: '',
    instructions: 'Pastikan koneksi stabil. Jawaban tersimpan otomatis setiap beberapa detik dan waktu dikendalikan server.',
    start_time: '',
    end_time: '',
    duration_minutes: 45,
    passing_grade: 75,
    question_count: 10,
    max_attempts: 2,
    randomize_questions: true,
    randomize_options: true,
    require_token: true,
    publish_results: true,
    status: 'published',
  });

  const [qForm, setQForm] = useState({
    category: 'Pemahaman Bahasa',
    question_type: 'multiple_choice',
    difficulty: 'medium',
    weight: 20,
    prompt: '',
    explanation: '',
    correct_answer_text: '',
    true_false_answer: true,
    options: [
      { option_label: 'A', option_text: '', is_correct: true },
      { option_label: 'B', option_text: '', is_correct: false },
      { option_label: 'C', option_text: '', is_correct: false },
      { option_label: 'D', option_text: '', is_correct: false },
    ],
  });

  const selectExam = useCallback(async (id: number) => {
    try {
      const res = await apiFetch(`/exams/${id}`);
      setSelectedExam(res.data);
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    }
  }, [toast]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [eRes, pRes] = await Promise.all([apiFetch('/exams'), apiFetch('/programs')]);
      setExams(eRes.data || []);
      setPrograms(pRes.data || []);
      if (eRes.data?.length) {
        await selectExam(eRes.data[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [selectExam]);

  useEffect(() => {
    load();
  }, []);

  const openCreateExam = () => {
    setExamForm({
      program_id: programs[0]?.id ? String(programs[0].id) : '',
      code: '',
      title: '',
      description: '',
      instructions: 'Pastikan koneksi stabil. Jawaban tersimpan otomatis dan waktu dikendalikan server.',
      start_time: '',
      end_time: '',
      duration_minutes: 45,
      passing_grade: 75,
      question_count: 10,
      max_attempts: 2,
      randomize_questions: true,
      randomize_options: true,
      require_token: true,
      publish_results: true,
      status: 'published',
    });
    setExamModal({ open: true, editing: null });
  };

  const openEditExam = (ex: any) => {
    setExamForm({
      program_id: String(ex.program_id || ''),
      code: ex.code || '',
      title: ex.title || '',
      description: ex.description || '',
      instructions: ex.instructions || '',
      start_time: ex.start_time ? String(ex.start_time).slice(0, 16) : '',
      end_time: ex.end_time ? String(ex.end_time).slice(0, 16) : '',
      duration_minutes: Number(ex.duration_minutes ?? 45),
      passing_grade: Number(ex.passing_grade ?? 75),
      question_count: Number(ex.question_count ?? 10),
      max_attempts: Number(ex.max_attempts ?? 2),
      randomize_questions: Boolean(ex.randomize_questions),
      randomize_options: Boolean(ex.randomize_options),
      require_token: Boolean(ex.require_token),
      publish_results: Boolean(ex.publish_results),
      status: ex.status || 'published',
    });
    setExamModal({ open: true, editing: ex });
  };

  const saveExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...examForm,
        program_id: Number(examForm.program_id),
        start_time: examForm.start_time || null,
        end_time: examForm.end_time || null,
        duration_minutes: Number(examForm.duration_minutes),
        passing_grade: Number(examForm.passing_grade),
        question_count: Number(examForm.question_count),
        max_attempts: Number(examForm.max_attempts),
      };
      let targetId: number;
      if (examModal.editing) {
        const res = await apiFetch(`/exams/${examModal.editing.id}`, { method: 'PUT', body: payload });
        toast.push('success', res.message);
        targetId = examModal.editing.id;
      } else {
        const res = await apiFetch('/exams', { method: 'POST', body: payload });
        toast.push('success', res.message);
        targetId = res.data.id;
      }
      setExamModal({ open: false, editing: null });
      const eRes = await apiFetch('/exams');
      setExams(eRes.data || []);
      await selectExam(targetId);
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const createQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExam) return;
    setSaving(true);
    try {
      const payload: any = {
        exam_id: selectedExam.id,
        category: qForm.category,
        question_type: qForm.question_type,
        difficulty: qForm.difficulty,
        weight: Number(qForm.weight),
        prompt: qForm.prompt,
        explanation: qForm.explanation || null,
        correct_answer_text: qForm.correct_answer_text || null,
      };
      if (qForm.question_type === 'multiple_choice') {
        payload.options = qForm.options.filter((o) => o.option_text.trim() !== '');
      } else if (qForm.question_type === 'true_false') {
        payload.options = [
          { option_label: 'A', option_text: 'Benar', is_correct: qForm.true_false_answer },
          { option_label: 'B', option_text: 'Salah', is_correct: !qForm.true_false_answer },
        ];
      }

      await apiFetch('/questions', { method: 'POST', body: payload });
      toast.push('success', 'Soal ditambahkan ke Bank Soal.');
      setQModal(false);
      setQForm({
        ...qForm,
        prompt: '',
        explanation: '',
        correct_answer_text: '',
        options: [
          { option_label: 'A', option_text: '', is_correct: true },
          { option_label: 'B', option_text: '', is_correct: false },
          { option_label: 'C', option_text: '', is_correct: false },
          { option_label: 'D', option_text: '', is_correct: false },
        ],
      });
      await selectExam(selectedExam.id);
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const importPreview = useMemo(() => {
    try {
      const parsed = JSON.parse(importJson);
      if (Array.isArray(parsed)) return { valid: true, count: parsed.length };
      return { valid: false, count: 0 };
    } catch {
      return { valid: false, count: 0 };
    }
  }, [importJson]);

  const handleImportQuestions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExam || !importPreview.valid) return;
    setSaving(true);
    try {
      const parsed = JSON.parse(importJson);
      const res = await apiFetch(`/exams/${selectedExam.id}/questions/import`, {
        method: 'POST',
        body: { questions: parsed },
      });
      toast.push('success', res.message);
      setImportModal(false);
      await selectExam(selectedExam.id);
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const handleJsonFileUpload = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImportJson(reader.result);
    };
    reader.readAsText(file);
  };

  const confirmDeleteQuestion = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await apiFetch(`/questions/${deleteTarget.id}`, { method: 'DELETE' });
      toast.push('success', 'Butir soal berhasil dihapus.');
      setDeleteTarget(null);
      if (selectedExam) await selectExam(selectedExam.id);
    } finally {
      setSaving(false);
    }
  };

  const filteredQuestions = (selectedExam?.questions || []).filter((q: any) =>
    qTypeFilter ? q.question_type === qTypeFilter : true
  );

  return (
    <div className="space-y-5 animate-page-in">
      <PageHeader
        eyebrow="Examination Management"
        title="Ujian & Bank Soal"
        description="Konfigurasi jadwal, durasi, randomisasi, kebijakan token, serta pengelolaan 5 jenis soal."
        actions={
          <button
            type="button"
            onClick={openCreateExam}
            className="btn-sheen h-9 px-4 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" /> Buat Ujian
          </button>
        }
      />

      {loading && !exams.length ? (
        <LoadingScreen />
      ) : (
        <div className="grid lg:grid-cols-12 gap-5">
          {/* Exam List */}
          <div className="lg:col-span-4 space-y-2.5">
            {exams.map((ex) => {
              const active = selectedExam?.id === ex.id;
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => selectExam(ex.id)}
                  className={`w-full text-left rounded-2xl border p-4 transition-all duration-200 ${
                    active
                      ? 'bg-gradient-to-br from-[#0B1F3B] to-[#1D3580] text-white border-[#0B1F3B] shadow-[0_12px_28px_-12px_rgba(11,31,59,0.45)]'
                      : 'bg-white dark:bg-[#0C162E] border-slate-200/80 dark:border-slate-800 hover:border-indigo-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-md ${active ? 'bg-white/15 text-sky-200' : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-sky-300'}`}>
                      {ex.code}
                    </span>
                    <StatusBadge status={ex.status} />
                  </div>
                  <div className="text-sm font-bold mt-2 leading-snug">{ex.title}</div>
                  <div className={`text-[11px] mt-2.5 pt-2 border-t ${active ? 'border-white/10 text-blue-200' : 'border-slate-100 dark:border-slate-800 text-slate-400'}`}>
                    {ex.duration_minutes} menit • KKM {ex.passing_grade} • {ex.questions_count} soal
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Exam & Question Bank */}
          <div className="lg:col-span-8 space-y-4">
            {selectedExam && (
              <>
                <Card>
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
                        <span className="font-mono text-xs font-bold text-indigo-600 dark:text-sky-400">{selectedExam.code}</span>
                        <StatusBadge status={selectedExam.status} />
                      </div>
                      <h2 className="text-lg font-bold text-[#0B1F3B] dark:text-white mt-1">{selectedExam.title}</h2>
                      <p className="text-xs text-slate-500 mt-1">{selectedExam.description}</p>
                      <div className="flex flex-wrap gap-1.5 mt-3 text-[11px]">
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-medium">Durasi {selectedExam.duration_minutes}m</span>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-medium">KKM {selectedExam.passing_grade}</span>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-medium">Maks {selectedExam.max_attempts}x</span>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-medium">Token: {selectedExam.require_token ? 'Wajib' : 'Bebas'}</span>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-medium">Acak: {selectedExam.randomize_questions ? 'Aktif' : 'Urut'}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button type="button" onClick={() => openEditExam(selectedExam)} className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-indigo-400">
                        <Edit3 className="w-3.5 h-3.5" /> Edit
                      </button>
                      <button type="button" onClick={() => setImportModal(true)} className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-indigo-400">
                        <Upload className="w-3.5 h-3.5" /> Impor
                      </button>
                      <a href={getApiDownloadUrl(`/exams/${selectedExam.id}/questions/export`)} className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-indigo-400">
                        <Download className="w-3.5 h-3.5" /> CSV
                      </a>
                      <button type="button" onClick={() => setQModal(true)} className="btn-sheen h-9 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm">
                        <Plus className="w-3.5 h-3.5" /> Tambah Soal
                      </button>
                    </div>
                  </div>
                </Card>

                <Card>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <h3 className="text-sm font-bold text-[#0B1F3B] dark:text-white">
                      Bank Soal ({filteredQuestions.length})
                    </h3>
                    <div className="flex flex-wrap gap-1">
                      {[
                        ['', 'Semua'],
                        ['multiple_choice', 'PG'],
                        ['true_false', 'B/S'],
                        ['short_answer', 'Isian'],
                        ['essay', 'Esai'],
                        ['file_upload', 'File'],
                      ].map(([k, lbl]) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setQTypeFilter(k)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                            qTypeFilter === k ? 'bg-[#0B1F3B] text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3">
                    {filteredQuestions.map((q: any, idx: number) => (
                      <div key={q.id} className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/40 dark:bg-[#091229]">
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1.5 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                              <span className="font-bold text-[#0B1F3B] dark:text-white">#{idx + 1}</span>
                              <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-sky-300 font-bold uppercase">{q.question_type}</span>
                              <span className="px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">{q.category} • {q.difficulty}</span>
                              <span className="font-bold text-blue-600 dark:text-sky-400">Bobot {q.weight}</span>
                            </div>
                            <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">{q.prompt}</p>
                            {q.options?.length > 0 && (
                              <div className="grid sm:grid-cols-2 gap-1.5 pt-1.5">
                                {q.options.map((opt: any) => (
                                  <div
                                    key={opt.id}
                                    className={`text-[11.5px] px-2.5 py-1.5 rounded-lg border flex items-center gap-1.5 ${
                                      opt.is_correct
                                        ? 'border-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 font-semibold'
                                        : 'border-slate-200/70 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                                    }`}
                                  >
                                    {opt.is_correct && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                                    <span><strong>{opt.option_label}.</strong> {opt.option_text}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                            {q.correct_answer_text && (
                              <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                                Kunci: <strong>{q.correct_answer_text}</strong>
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(q)}
                            title="Hapus soal"
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              </>
            )}
          </div>
        </div>
      )}

      {/* ================= MODAL 1: BUAT / EDIT UJIAN ================= */}
      <Modal
        open={examModal.open}
        onClose={() => setExamModal({ open: false, editing: null })}
        title={examModal.editing ? 'Edit Pengaturan Ujian' : 'Buat Ujian Digital Baru'}
        subtitle="Konfigurasikan jadwal, durasi, randomisasi, token, dan publikasi nilai."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={saveExam} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3.5">
            <FormField label="Program Pembelajaran" required>
              <select required disabled={Boolean(examModal.editing)} value={examForm.program_id} onChange={(e) => setExamForm({ ...examForm, program_id: e.target.value })} className={`${inputClass} disabled:opacity-60`}>
                <option value="">-- Pilih Program --</option>
                {programs.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.title}</option>)}
              </select>
            </FormField>
            <FormField label="Kode Ujian" required hint="Unik, mis. EXM-JPN-26">
              <input required disabled={Boolean(examModal.editing)} value={examForm.code} onChange={(e) => setExamForm({ ...examForm, code: e.target.value.toUpperCase() })} placeholder="EXM-JPN-26" className={`${inputClass} font-mono uppercase disabled:opacity-60`} />
            </FormField>
          </div>

          <FormField label="Judul Ujian" required>
            <input required value={examForm.title} onChange={(e) => setExamForm({ ...examForm, title: e.target.value })} placeholder="Contoh: Ujian Kompetensi Bahasa Jepang Komunikatif" className={inputClass} />
          </FormField>

          <FormField label="Deskripsi & Instruksi Peserta">
            <textarea rows={2} value={examForm.instructions} onChange={(e) => setExamForm({ ...examForm, instructions: e.target.value })} placeholder="Aturan pengerjaan dan ketentuan pengawasan..." className={textareaClass} />
          </FormField>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <FormField label="Durasi (Menit)" required>
              <input type="number" min={5} max={360} required value={examForm.duration_minutes} onChange={(e) => setExamForm({ ...examForm, duration_minutes: Number(e.target.value) })} className={`${inputClass} tabular-nums font-semibold`} />
            </FormField>
            <FormField label="KKM (0–100)" required>
              <input type="number" min={0} max={100} required value={examForm.passing_grade} onChange={(e) => setExamForm({ ...examForm, passing_grade: Number(e.target.value) })} className={`${inputClass} tabular-nums font-semibold`} />
            </FormField>
            <FormField label="Jumlah Soal" required>
              <input type="number" min={1} max={200} required value={examForm.question_count} onChange={(e) => setExamForm({ ...examForm, question_count: Number(e.target.value) })} className={`${inputClass} tabular-nums`} />
            </FormField>
            <FormField label="Status Ujian">
              <select value={examForm.status} onChange={(e) => setExamForm({ ...examForm, status: e.target.value })} className={inputClass}>
                <option value="published">Dipublikasi</option>
                <option value="ongoing">Berlangsung</option>
                <option value="draft">Draf</option>
                <option value="closed">Ditutup</option>
              </select>
            </FormField>
          </div>

          <div className="grid sm:grid-cols-2 gap-3.5">
            <FormField label="Jadwal Buka" hint="Opsional">
              <input type="datetime-local" value={examForm.start_time} onChange={(e) => setExamForm({ ...examForm, start_time: e.target.value })} className={inputClass} />
            </FormField>
            <FormField label="Jadwal Tutup" hint="Opsional">
              <input type="datetime-local" value={examForm.end_time} onChange={(e) => setExamForm({ ...examForm, end_time: e.target.value })} className={inputClass} />
            </FormField>
          </div>

          <div className="grid sm:grid-cols-2 gap-2.5">
            <ToggleSwitch checked={examForm.require_token} onChange={(v) => setExamForm({ ...examForm, require_token: v })} label="Wajib Token Ujian" description="Peserta memasukkan token dari pengawas." />
            <ToggleSwitch checked={examForm.randomize_questions} onChange={(v) => setExamForm({ ...examForm, randomize_questions: v })} label="Acak Urutan Soal" description="Setiap peserta mendapat urutan berbeda." />
            <ToggleSwitch checked={examForm.randomize_options} onChange={(v) => setExamForm({ ...examForm, randomize_options: v })} label="Acak Opsi Jawaban" description="Mengacak posisi A–D pada pilihan ganda." />
            <ToggleSwitch checked={examForm.publish_results} onChange={(v) => setExamForm({ ...examForm, publish_results: v })} label="Publikasikan Hasil" description="Peserta dapat melihat nilai akhir." />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={() => setExamModal({ open: false, editing: null })} className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="btn-sheen h-10 px-5 rounded-xl bg-[#0B1F3B] text-white text-xs font-semibold inline-flex items-center gap-2">
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {examModal.editing ? 'Simpan Perubahan' : 'Buat Ujian'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ================= MODAL 2: TAMBAH SOAL (5-Type Interactive Builder) ================= */}
      <Modal
        open={qModal}
        onClose={() => setQModal(false)}
        title="Tambah Butir Soal"
        subtitle={selectedExam?.title}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={createQuestion} className="space-y-4">
          <FormField label="Jenis Soal" required>
            <div className="flex flex-wrap gap-1.5">
              {Q_TYPES.map((t) => {
                const active = qForm.question_type === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setQForm({ ...qForm, question_type: t.key })}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                      active
                        ? 'bg-[#0B1F3B] text-white border-[#0B1F3B] shadow-sm'
                        : 'bg-slate-50 dark:bg-[#091229] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-400'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </FormField>

          <div className="grid sm:grid-cols-3 gap-3">
            <FormField label="Kategori Soal" required>
              <input required value={qForm.category} onChange={(e) => setQForm({ ...qForm, category: e.target.value })} placeholder="Taksonomi Bloom / BIPA" className={inputClass} />
            </FormField>
            <FormField label="Tingkat Kesulitan">
              <select value={qForm.difficulty} onChange={(e) => setQForm({ ...qForm, difficulty: e.target.value })} className={inputClass}>
                <option value="easy">Mudah</option>
                <option value="medium">Menengah</option>
                <option value="hard">Sulit</option>
              </select>
            </FormField>
            <FormField label="Bobot Nilai" required>
              <input type="number" min={1} max={100} required value={qForm.weight} onChange={(e) => setQForm({ ...qForm, weight: Number(e.target.value) })} className={`${inputClass} tabular-nums font-semibold`} />
            </FormField>
          </div>

          <FormField label="Pertanyaan / Stimulus Soal" required>
            <textarea required rows={3} value={qForm.prompt} onChange={(e) => setQForm({ ...qForm, prompt: e.target.value })} placeholder="Tulis pertanyaan atau teks stimulus dengan jelas..." className={textareaClass} />
          </FormField>

          {qForm.question_type === 'multiple_choice' && (
            <FormField label="Pilihan Jawaban" required hint="Klik huruf untuk memilih kunci benar">
              <div className="space-y-2">
                {qForm.options.map((o, i) => (
                  <div key={o.option_label} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setQForm({ ...qForm, options: qForm.options.map((x, idx) => ({ ...x, is_correct: idx === i })) })}
                      className={`w-9 h-10 rounded-xl font-bold text-xs shrink-0 transition-all border ${
                        o.is_correct
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                      title="Tandai sebagai jawaban benar"
                    >
                      {o.option_label}
                    </button>
                    <input
                      required
                      value={o.option_text}
                      onChange={(e) =>
                        setQForm({
                          ...qForm,
                          options: qForm.options.map((x, idx) => (idx === i ? { ...x, option_text: e.target.value } : x)),
                        })
                      }
                      placeholder={`Isi opsi jawaban ${o.option_label}...`}
                      className={inputClass}
                    />
                  </div>
                ))}
              </div>
            </FormField>
          )}

          {qForm.question_type === 'true_false' && (
            <FormField label="Kunci Jawaban Benar / Salah" required>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { val: true, label: 'Benar (True)' },
                  { val: false, label: 'Salah (False)' },
                ].map((opt) => (
                  <button
                    key={String(opt.val)}
                    type="button"
                    onClick={() => setQForm({ ...qForm, true_false_answer: opt.val })}
                    className={`h-11 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                      qForm.true_false_answer === opt.val
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 ring-2 ring-emerald-500/20'
                        : 'bg-slate-50 dark:bg-[#091229] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {qForm.true_false_answer === opt.val && <CheckCircle2 className="w-4 h-4" />}
                    {opt.label}
                  </button>
                ))}
              </div>
            </FormField>
          )}

          {qForm.question_type === 'short_answer' && (
            <FormField label="Kunci Jawaban Singkat" required hint="Case-insensitive auto-grading">
              <input required value={qForm.correct_answer_text} onChange={(e) => setQForm({ ...qForm, correct_answer_text: e.target.value })} placeholder="Contoh: CEFR" className={inputClass} />
            </FormField>
          )}

          {(qForm.question_type === 'essay' || qForm.question_type === 'file_upload') && (
            <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800 px-3.5 py-2.5 text-xs text-indigo-800 dark:text-indigo-200">
              Soal tipe <strong>{qForm.question_type === 'essay' ? 'Esai' : 'Unggah Berkas'}</strong> akan dinilai secara manual oleh Asesor melalui Meja Penilaian &amp; Rubrik.
            </div>
          )}

          <FormField label="Catatan / Pembahasan" hint="Opsional">
            <input value={qForm.explanation} onChange={(e) => setQForm({ ...qForm, explanation: e.target.value })} placeholder="Penjelasan singkat atau pedoman penskoran asesor..." className={inputClass} />
          </FormField>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={() => setQModal(false)} className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="btn-sheen h-10 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-2">
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Simpan ke Bank Soal
            </button>
          </div>
        </form>
      </Modal>

      {/* ================= MODAL 3: IMPOR SOAL ================= */}
      <Modal
        open={importModal}
        onClose={() => setImportModal(false)}
        title="Impor Bank Soal (JSON)"
        subtitle={selectedExam?.title}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleImportQuestions} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="file"
              accept=".json"
              onChange={(e) => handleJsonFileUpload(e.target.files?.[0] || null)}
              className="text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setImportJson(SAMPLE_IMPORT_JSON)}
                className="text-xs font-semibold text-indigo-600 hover:underline inline-flex items-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5" /> Muat Template
              </button>
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${importPreview.valid ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                {importPreview.valid ? `✓ Valid (${importPreview.count} soal)` : 'Format JSON salah'}
              </span>
            </div>
          </div>

          <textarea rows={10} value={importJson} onChange={(e) => setImportJson(e.target.value)} className={`${textareaClass} font-mono text-xs`} />

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={() => setImportModal(false)} className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">Batal</button>
            <button type="submit" disabled={saving || !importPreview.valid} className="btn-sheen h-10 px-5 rounded-xl bg-[#0B1F3B] text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-40">
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Impor {importPreview.count} Soal
            </button>
          </div>
        </form>
      </Modal>

      {/* Smooth Confirm Dialog replacing window.confirm */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDeleteQuestion}
        title="Hapus Butir Soal?"
        message={`Soal "${deleteTarget?.prompt?.slice(0, 90) || ''}..." akan dihapus permanen dari bank soal ujian ini.`}
        confirmLabel="Ya, Hapus Soal"
        loading={saving}
      />
    </div>
  );
}
