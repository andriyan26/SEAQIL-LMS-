'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ClipboardCheck,
  Send,
  Save,
  ShieldAlert,
  Loader2,
  Search,
  Sparkles,
  FileCheck2,
  CheckCircle2,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import {
  Card,
  ConfirmDialog,
  EmptyState,
  FormField,
  LoadingScreen,
  PageHeader,
  StatusBadge,
  inputClass,
  textareaClass,
  useToast,
} from '@/components/ui';
import { ApiError } from '@/types';

const Q_TYPE_LABELS: Record<string, string> = {
  multiple_choice: 'Pilihan Ganda',
  true_false: 'Benar / Salah',
  short_answer: 'Jawaban Singkat',
  essay: 'Esai',
  file_upload: 'Unggah Berkas',
};

const FEEDBACK_PRESETS = [
  'Penguasaan konsep pedagogi bahasa sangat baik, argumen runtut, dan relevan dengan konteks kelas HOTS.',
  'Struktur jawaban sudah memadai; tingkatkan kedalaman analisis stimulus dan ketepatan diksi akademik.',
  'Perlu revisi pada perancangan instrumen asesmen agar selaras dengan indikator evaluasi C5–C6.',
];

export default function AssessorAssessmentsPage() {
  const params = useSearchParams();
  const initialId = Number(params.get('id') || 0);
  const toast = useToast();

  const [list, setList] = useState<any[]>([]);
  const [detail, setDetail] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  const [rubricScores, setRubricScores] = useState<any[]>([]);
  const [answerGrades, setAnswerGrades] = useState<Record<number, { score: number; comment: string }>>({});
  const [recommendation, setRecommendation] = useState('competent');
  const [feedback, setFeedback] = useState('');
  const [notes, setNotes] = useState('');

  const selectAssessment = useCallback(async (id: number) => {
    try {
      const res = await apiFetch(`/assessments/${id}`);
      const d = res.data;
      setDetail(d);
      setRecommendation(d.recommendation || 'competent');
      setFeedback(d.feedback_for_learner || '');
      setNotes(d.assessor_notes || '');

      const criteria = d.rubric?.criteria_json || [
        { key: 'linguistic_accuracy', label: 'Ketepatan Kaidah Bahasa', max_score: 30 },
        { key: 'pedagogical_depth', label: 'Kedalaman Pedagogi & Konteks', max_score: 35 },
        { key: 'communication', label: 'Kejelasan Komunikasi & Refleksi', max_score: 35 },
      ];
      const existingScores = new Map((d.scores || []).map((s: any) => [s.criterion_key, s]));
      setRubricScores(
        criteria.map((c: any) => {
          const prev: any = existingScores.get(c.key);
          return {
            criterion_key: c.key,
            criterion_label: c.label,
            max_score: Number(c.max_score),
            score: prev ? Number(prev.score) : Math.round(Number(c.max_score) * 0.8),
            notes: prev?.notes || '',
          };
        })
      );

      const agMap: Record<number, { score: number; comment: string }> = {};
      for (const ans of d.exam_session?.answers || []) {
        if (['essay', 'file_upload'].includes(ans.question?.question_type)) {
          agMap[ans.id] = { score: Number(ans.manual_score ?? 80), comment: ans.assessor_comment || '' };
        }
      }
      setAnswerGrades(agMap);
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    }
  }, [toast]);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/assessments');
      setList(res.data || []);
      const targetId = initialId || detail?.id || res.data?.[0]?.id;
      if (targetId) await selectAssessment(targetId);
    } finally {
      setLoading(false);
    }
  }, [initialId, selectAssessment]);

  useEffect(() => {
    loadList();
  }, []);

  const submitGrading = async (submitForValidation: boolean) => {
    if (!detail) return;
    if (!feedback.trim()) {
      toast.push('warning', 'Harap tuliskan umpan balik untuk peserta terlebih dahulu.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch(`/assessments/${detail.id}/grade`, {
        method: 'POST',
        body: {
          answer_grades: Object.entries(answerGrades).map(([ansId, g]) => ({
            answer_id: Number(ansId),
            manual_score: Number(g.score),
            assessor_comment: g.comment,
          })),
          rubric_scores: rubricScores,
          recommendation,
          feedback_for_learner: feedback.trim(),
          assessor_notes: notes.trim() || null,
          submit_for_validation: submitForValidation,
        },
      });
      toast.push('success', res.message || 'Penilaian berhasil disimpan.');
      setConfirmSubmitOpen(false);
      await loadList();
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const filteredList = useMemo(() => {
    return list.filter((a) => {
      if (statusFilter && a.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${a.asesi?.name || ''} ${a.program?.title || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [list, statusFilter, search]);

  if (loading && !list.length) return <LoadingScreen label="Memuat meja penilaian Asesor..." />;

  const rubricTotal = rubricScores.reduce((s, r) => s + Number(r.score || 0), 0);
  const rubricMax = rubricScores.reduce((s, r) => s + Number(r.max_score || 0), 0);
  const manualPct = rubricMax > 0 ? Math.round((rubricTotal / rubricMax) * 1000) / 10 : 0;
  const objScore = Number(detail?.objective_score || 0);
  const previewFinal =
    objScore > 0 && manualPct > 0
      ? Math.round(((objScore + manualPct) / 2) * 10) / 10
      : Math.max(objScore, manualPct);

  return (
    <div className="space-y-4 animate-page-in">
      <PageHeader
        eyebrow="Assessor Grading Workbench"
        title="Penilaian & Rubrik Kompetensi"
        description="Periksa jawaban esai secara manual, lengkapi rubrik kriteria, tulis feedback konstruktif, dan ajukan ke Validation Center."
      />

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Left Queue with Search & Status Filter */}
        <div className="lg:col-span-4 space-y-3">
          <Card padding="p-3" className="space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari peserta atau program..."
                className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {[
                ['', 'Semua'],
                ['pending', 'Menunggu'],
                ['revision_required', 'Revisi'],
                ['submitted_for_validation', 'Validasi'],
                ['approved', 'Disetujui'],
              ].map(([k, lbl]) => (
                <button
                  key={k || 'all'}
                  type="button"
                  onClick={() => setStatusFilter(k)}
                  className={`px-2 py-1 rounded-md text-[10.5px] font-semibold transition-all ${
                    statusFilter === k
                      ? 'bg-[#0B1F3B] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </Card>

          <div className="space-y-2 max-h-[640px] overflow-y-auto sidebar-scroll pr-0.5">
            {filteredList.length === 0 ? (
              <Card>
                <EmptyState
                  icon={<FileCheck2 className="w-5 h-5" />}
                  title="Antrean kosong"
                  description="Tidak ada tugas penilaian pada filter ini."
                />
              </Card>
            ) : (
              filteredList.map((a) => {
                const active = detail?.id === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => selectAssessment(a.id)}
                    className={`w-full text-left rounded-2xl border p-4 transition-all duration-200 ${
                      active
                        ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/40 shadow-sm ring-1 ring-indigo-500/20'
                        : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0C162E] hover:border-indigo-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0B1F3B] dark:text-white truncate">{a.asesi?.name}</span>
                      <StatusBadge status={a.status} />
                    </div>
                    <div className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-1">
                      {a.program?.title}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 tabular-nums">
                      <span>Objektif: <strong className="text-slate-700 dark:text-slate-200">{a.objective_score}</strong></span>
                      <span>Akhir: <strong className="text-indigo-600 dark:text-sky-400">{a.final_score}</strong></span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Grading Workbench */}
        <div className="lg:col-span-8">
          {detail ? (
            <Card className="space-y-6">
              {/* Top Score Strip */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <ClipboardCheck className="w-4 h-4 text-indigo-600 dark:text-sky-400" />
                    <StatusBadge status={detail.status} />
                  </div>
                  <h2 className="text-lg font-bold text-[#0B1F3B] dark:text-white mt-1.5">{detail.asesi?.name}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {detail.program?.title} {detail.exam?.title ? `• ${detail.exam.title}` : ''}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2 shrink-0 text-center">
                  <div className="rounded-xl bg-slate-50 dark:bg-[#091229] border border-slate-200/70 dark:border-slate-800 px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Objektif</div>
                    <div className="text-lg font-bold tabular-nums text-[#0B1F3B] dark:text-white">{detail.objective_score}</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-[#091229] border border-slate-200/70 dark:border-slate-800 px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Rubrik</div>
                    <div className="text-lg font-bold tabular-nums text-[#0B1F3B] dark:text-white">{manualPct}</div>
                  </div>
                  <div className="rounded-xl bg-indigo-50/80 dark:bg-indigo-950/60 border border-indigo-200/80 dark:border-indigo-800 px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wider text-indigo-600 dark:text-sky-300 font-semibold">Akhir</div>
                    <div className="text-lg font-bold tabular-nums text-indigo-700 dark:text-sky-300">{previewFinal}</div>
                  </div>
                </div>
              </div>

              {detail.exam_session && detail.exam_session.warning_count > 0 && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600" />
                  <span>
                    <strong>Catatan Proctoring:</strong> {detail.exam_session.warning_count} peringatan fokus tercatat selama ujian.
                  </span>
                </div>
              )}

              {/* Answers Review */}
              {(detail.exam_session?.answers || []).length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Jawaban Ujian Peserta ({detail.exam_session.answers.length} Butir)
                  </h3>
                  {detail.exam_session.answers.map((ans: any, idx: number) => {
                    const isManual = ['essay', 'file_upload'].includes(ans.question?.question_type);
                    return (
                      <div
                        key={ans.id}
                        className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 bg-slate-50/50 dark:bg-[#091229] space-y-2.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-[#0B1F3B] dark:text-white text-[11px]">
                            #{idx + 1} • {Q_TYPE_LABELS[ans.question?.question_type] || ans.question?.question_type} • Bobot {ans.question?.weight}
                          </span>
                          {!isManual ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px]">
                              <CheckCircle2 className="w-3 h-3" /> Skor Otomatis: {ans.auto_score}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-sky-300 font-semibold text-[11px]">
                              Penilaian Manual
                            </span>
                          )}
                        </div>
                        <p className="font-medium text-slate-700 dark:text-slate-200 leading-relaxed">
                          {ans.question?.prompt}
                        </p>
                        <div className="rounded-lg bg-white dark:bg-[#0C162E] border border-slate-200/70 dark:border-slate-800 p-3 text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                          {ans.answer_text ||
                            ans.selected_option?.option_text ||
                            '(Jawaban pilihan objektif tersimpan)'}
                        </div>

                        {isManual && (
                          <div className="space-y-2.5 pt-2 border-t border-slate-200/60 dark:border-slate-800">
                            <div className="grid sm:grid-cols-12 gap-2.5">
                              <div className="sm:col-span-4 space-y-1">
                                <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
                                  Skor Esai (0–100)
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={answerGrades[ans.id]?.score ?? 80}
                                  onChange={(e) =>
                                    setAnswerGrades({
                                      ...answerGrades,
                                      [ans.id]: {
                                        score: Math.min(100, Math.max(0, Number(e.target.value))),
                                        comment: answerGrades[ans.id]?.comment || '',
                                      },
                                    })
                                  }
                                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C162E] font-bold tabular-nums"
                                />
                              </div>
                              <div className="sm:col-span-8 space-y-1">
                                <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
                                  Komentar Asesor pada Butir Ini
                                </label>
                                <input
                                  value={answerGrades[ans.id]?.comment ?? ''}
                                  onChange={(e) =>
                                    setAnswerGrades({
                                      ...answerGrades,
                                      [ans.id]: {
                                        score: answerGrades[ans.id]?.score ?? 80,
                                        comment: e.target.value,
                                      },
                                    })
                                  }
                                  placeholder="Catatan kualitas argumen & kebahasaan..."
                                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C162E]"
                                />
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="text-[10px] text-slate-400 mr-1">Skor cepat:</span>
                              {[65, 75, 80, 85, 90, 95].map((sc) => (
                                <button
                                  key={sc}
                                  type="button"
                                  onClick={() =>
                                    setAnswerGrades({
                                      ...answerGrades,
                                      [ans.id]: { score: sc, comment: answerGrades[ans.id]?.comment || '' },
                                    })
                                  }
                                  className={`px-2 py-0.5 rounded text-[10.5px] font-semibold transition-colors ${
                                    answerGrades[ans.id]?.score === sc
                                      ? 'bg-indigo-600 text-white'
                                      : 'bg-white dark:bg-[#0C162E] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-400'
                                  }`}
                                >
                                  {sc}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Interactive Rubric Matrix with Range Slider */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-sky-400">
                    Rubrik Penilaian ({detail.rubric?.title || 'Standar SEAQIL'})
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-xs font-bold tabular-nums text-indigo-700 dark:text-sky-300">
                    {rubricTotal} / {rubricMax}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {rubricScores.map((rs, idx) => (
                    <div
                      key={rs.criterion_key}
                      className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-[#091229] p-3.5 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-[#0B1F3B] dark:text-white">{rs.criterion_label}</div>
                          <div className="text-[11px] text-slate-400">Bobot maks: {rs.max_score} poin</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0}
                            max={rs.max_score}
                            value={rs.score}
                            onChange={(e) =>
                              setRubricScores((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, score: Number(e.target.value) } : x))
                              )
                            }
                            className="w-24 sm:w-32 accent-indigo-600 cursor-pointer"
                          />
                          <input
                            type="number"
                            min={0}
                            max={rs.max_score}
                            value={rs.score}
                            onChange={(e) =>
                              setRubricScores((prev) =>
                                prev.map((x, i) =>
                                  i === idx
                                    ? { ...x, score: Math.min(rs.max_score, Math.max(0, Number(e.target.value))) }
                                    : x
                                )
                              )
                            }
                            className="w-16 h-8 px-2 text-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C162E] font-bold tabular-nums"
                          />
                        </div>
                      </div>
                      <input
                        placeholder="Catatan indikator kriteria (opsional)..."
                        value={rs.notes}
                        onChange={(e) =>
                          setRubricScores((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, notes: e.target.value } : x))
                          )
                        }
                        className="w-full h-8 px-3 rounded-lg border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-[#0C162E] text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Recommendation & Feedback */}
              <div className="space-y-3.5 pt-4 border-t border-slate-100 dark:border-slate-800">
                <FormField label="Rekomendasi Kompetensi Asesor">
                  <select
                    value={recommendation}
                    onChange={(e) => setRecommendation(e.target.value)}
                    className={`${inputClass} font-semibold`}
                  >
                    <option value="competent">Kompeten (Direkomendasikan Lulus)</option>
                    <option value="needs_review">Perlu Peninjauan Lanjut</option>
                    <option value="not_yet_competent">Belum Kompeten</option>
                  </select>
                </FormField>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-[11.5px] font-semibold text-slate-700 dark:text-slate-300">
                      Feedback untuk Peserta (Asesi) <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex flex-wrap gap-1">
                      {FEEDBACK_PRESETS.map((preset, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setFeedback(preset)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-[10.5px] font-medium text-slate-600 dark:text-slate-300 transition-colors"
                        >
                          <Sparkles className="w-2.5 h-2.5 text-indigo-500" /> Template #{i + 1}
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    rows={3}
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="Berikan umpan balik pedagogis yang membangun bagi peserta..."
                    className={textareaClass}
                  />
                </div>

                <FormField label="Catatan Internal Asesor untuk Validator (Admin)" hint="Opsional">
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Catatan teknis untuk Validation Center..."
                    className={textareaClass}
                  />
                </FormField>

                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => submitGrading(false)}
                    className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" /> Simpan Draf
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      if (!feedback.trim()) {
                        toast.push('warning', 'Harap tuliskan umpan balik untuk peserta terlebih dahulu.');
                        return;
                      }
                      setConfirmSubmitOpen(true);
                    }}
                    className="btn-sheen h-10 px-5 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    Ajukan ke Validation Center
                  </button>
                </div>
              </div>
            </Card>
          ) : (
            <Card>
              <EmptyState
                icon={<ClipboardCheck className="w-6 h-6" />}
                title="Belum ada tugas asesmen dipilih"
                description="Pilih salah satu peserta di daftar sebelah kiri untuk mulai memeriksa jawaban dan rubrik."
              />
            </Card>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmSubmitOpen}
        onClose={() => setConfirmSubmitOpen(false)}
        onConfirm={() => submitGrading(true)}
        title="Ajukan Penilaian ke Validation Center"
        message={`Hasil penilaian untuk ${detail?.asesi?.name || 'peserta'} (Preview Nilai Akhir: ${previewFinal}) akan dikirim ke Admin Validation Center untuk verifikasi akhir. Lanjutkan?`}
        confirmLabel="Ya, Ajukan Sekarang"
        danger={false}
        loading={saving}
      />
    </div>
  );
}
