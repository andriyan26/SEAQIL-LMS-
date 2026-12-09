'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  BookOpen,
  CheckCircle2,
  Circle,
  ExternalLink,
  Download,
  Video,
  FileText,
  Sparkles,
  PlusCircle,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Headphones,
  Presentation,
  Loader2,
  ListChecks,
} from 'lucide-react';
import { apiFetch, getApiDownloadUrl } from '@/lib/api';
import { Card, EmptyState, LoadingScreen, PageHeader, StatusBadge, useToast } from '@/components/ui';
import { ApiError } from '@/types';

const CONTENT_TYPE_LABELS: Record<string, string> = {
  text: 'Teks & Modul',
  video: 'Video Pembelajaran',
  pdf: 'Dokumen PDF',
  audio: 'Audio',
  slide: 'Slide Presentasi',
  external_link: 'Tautan Referensi',
  interactive: 'Latihan Interaktif',
};

function ContentTypeIcon({ type }: { type: string }) {
  if (type === 'video') return <Video className="w-3.5 h-3.5" />;
  if (type === 'audio') return <Headphones className="w-3.5 h-3.5" />;
  if (type === 'slide') return <Presentation className="w-3.5 h-3.5" />;
  if (type === 'external_link') return <ExternalLink className="w-3.5 h-3.5" />;
  if (type === 'interactive') return <Sparkles className="w-3.5 h-3.5" />;
  return <FileText className="w-3.5 h-3.5" />;
}

export default function AsesiProgramsPage() {
  const params = useSearchParams();
  const initialProgramId = Number(params.get('id') || 0);
  const toast = useToast();

  const [programs, setPrograms] = useState<any[]>([]);
  const [selectedProgram, setSelectedProgram] = useState<any>(null);
  const [activeLesson, setActiveLesson] = useState<any>(null);
  const [quizSelection, setQuizSelection] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(true);
  const [marking, setMarking] = useState(false);
  const [enrollingId, setEnrollingId] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const openProgram = useCallback(async (id: number) => {
    try {
      const res = await apiFetch(`/programs/${id}`);
      setSelectedProgram(res.data);
      const firstLesson = res.data?.courses?.[0]?.modules?.[0]?.lessons?.[0] || null;
      setActiveLesson((prev: any) => {
        if (prev) {
          for (const c of res.data?.courses || []) {
            for (const m of c.modules || []) {
              const match = (m.lessons || []).find((l: any) => l.id === prev.id);
              if (match) return match;
            }
          }
        }
        return firstLesson;
      });
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    }
  }, [toast]);

  const loadPrograms = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/programs');
      setPrograms(res.data || []);
      const target = initialProgramId || res.data?.find((p: any) => p.is_enrolled)?.id || res.data?.[0]?.id;
      if (target) await openProgram(target);
    } finally {
      setLoading(false);
    }
  }, [initialProgramId, openProgram]);

  useEffect(() => {
    loadPrograms();
  }, []);

  const enrollSelf = async (programId: number) => {
    setEnrollingId(programId);
    try {
      const res = await apiFetch(`/programs/${programId}/enroll`, { method: 'POST', body: {} });
      toast.push('success', res.message || 'Berhasil mendaftar ke program.');
      await loadPrograms();
      await openProgram(programId);
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setEnrollingId(null);
    }
  };

  const markLessonComplete = async (lessonId: number, goNextLesson?: any) => {
    setMarking(true);
    try {
      const res = await apiFetch(`/lessons/${lessonId}/progress`, {
        method: 'POST',
        body: { status: 'completed', time_spent_seconds: 180 },
      });
      toast.push('success', `Materi selesai! Progres program: ${res.data.program_progress_percent}%`);
      if (selectedProgram) {
        await openProgram(selectedProgram.id);
        const listRes = await apiFetch('/programs');
        setPrograms(listRes.data || []);
      }
      if (goNextLesson) {
        setActiveLesson(goNextLesson);
        setQuizSelection({});
      }
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    } finally {
      setMarking(false);
    }
  };

  if (loading && !programs.length) return <LoadingScreen label="Memuat kurikulum & materi SEAQIL..." />;

  const flatLessons: any[] = [];
  for (const c of selectedProgram?.courses || []) {
    for (const m of c.modules || []) {
      for (const l of m.lessons || []) {
        flatLessons.push(l);
      }
    }
  }
  const completedLessonsCount = flatLessons.filter((l) => l.my_status === 'completed').length;
  const activeIdx = activeLesson ? flatLessons.findIndex((l) => l.id === activeLesson.id) : -1;
  const prevLesson = activeIdx > 0 ? flatLessons[activeIdx - 1] : null;
  const nextLesson = activeIdx >= 0 && activeIdx < flatLessons.length - 1 ? flatLessons[activeIdx + 1] : null;

  const checkQuestions = activeLesson?.interactive_config_json?.check_questions || [];
  const correctPracticeCount = checkQuestions.filter(
    (cq: any, idx: number) => quizSelection[idx] === cq.answer
  ).length;

  const CurriculumList = () => (
    <div className="space-y-4">
      {(selectedProgram?.courses || []).map((course: any) => (
        <div key={course.id} className="space-y-2.5">
          <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">{course.title}</div>
          {(course.modules || []).map((mod: any) => {
            const modDone = (mod.lessons || []).filter((l: any) => l.my_status === 'completed').length;
            return (
              <div key={mod.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-[#0B1F3B] dark:text-slate-200 px-1">
                  <span className="truncate">{mod.title}</span>
                  <span className="text-[10.5px] text-slate-400 font-mono shrink-0 ml-2">
                    {modDone}/{(mod.lessons || []).length}
                  </span>
                </div>
                {(mod.lessons || []).map((les: any) => {
                  const isDone = les.my_status === 'completed';
                  const isCur = activeLesson?.id === les.id;
                  return (
                    <button
                      key={les.id}
                      type="button"
                      onClick={() => {
                        setActiveLesson(les);
                        setQuizSelection({});
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full text-left flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs transition-all ${
                        isCur
                          ? 'bg-[#0B1F3B] dark:bg-indigo-600 text-white font-semibold shadow-sm'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {isDone ? (
                        <CheckCircle2 className={`w-4 h-4 shrink-0 ${isCur ? 'text-emerald-300' : 'text-emerald-500'}`} />
                      ) : (
                        <Circle className="w-4 h-4 shrink-0 opacity-45" />
                      )}
                      <span className="truncate flex-1">{les.title}</span>
                      <span className="text-[10px] opacity-70 shrink-0 tabular-nums">{les.duration_minutes}m</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );

  return (
    <div className="space-y-5 animate-page-in">
      <PageHeader
        eyebrow="Learning Management System"
        title="Program & Materi Pembelajaran"
        description="Pelajari modul multimedia, kerjakan latihan interaktif, dan pantau progres kelulusan secara otomatis."
      />

      {/* Program Selector Strip */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {programs.map((p) => {
          const active = selectedProgram?.id === p.id;
          return (
            <div
              key={p.id}
              onClick={() => openProgram(p.id)}
              className={`cursor-pointer rounded-2xl border p-4 transition-all duration-200 ${
                active
                  ? 'bg-[#0B1F3B] text-white border-[#0B1F3B] shadow-[0_12px_28px_-12px_rgba(11,31,59,0.5)]'
                  : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0C162E] hover:border-indigo-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-md ${
                    active ? 'bg-white/15 text-sky-200' : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-sky-300'
                  }`}
                >
                  {p.code}
                </span>
                {p.is_enrolled ? (
                  <span className={`text-xs font-bold tabular-nums ${active ? 'text-emerald-300' : 'text-emerald-600'}`}>
                    {p.my_progress_percent}%
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={enrollingId === p.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      enrollSelf(p.id);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                      active ? 'bg-white text-[#0B1F3B] hover:bg-blue-50' : 'bg-[#0B1F3B] text-white hover:bg-[#153173]'
                    }`}
                  >
                    {enrollingId === p.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <PlusCircle className="w-3 h-3" />}
                    Daftar
                  </button>
                )}
              </div>
              <div className={`text-sm font-bold mt-2 line-clamp-2 leading-snug ${active ? 'text-white' : 'text-[#0B1F3B] dark:text-white'}`}>
                {p.title}
              </div>
              <div className={`text-[11px] mt-1 ${active ? 'text-blue-200/80' : 'text-slate-400'}`}>
                {p.language} • {p.level}
              </div>
              {p.is_enrolled && (
                <div className={`mt-3 h-1.5 rounded-full overflow-hidden ${active ? 'bg-white/15' : 'bg-slate-100 dark:bg-slate-800'}`}>
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${active ? 'bg-sky-400' : 'bg-indigo-600'}`}
                    style={{ width: `${Math.min(100, p.my_progress_percent || 0)}%` }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Curriculum + Interactive Lesson Player */}
      {selectedProgram && (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          {/* Mobile Collapsible Curriculum Drawer */}
          <div className="lg:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-3 rounded-2xl bg-white dark:bg-[#0C162E] border border-slate-200/80 dark:border-slate-800 text-xs font-bold text-[#0B1F3B] dark:text-white shadow-sm"
            >
              <span className="inline-flex items-center gap-2">
                <ListChecks className="w-4 h-4 text-indigo-600" />
                Daftar Modul &amp; Materi ({completedLessonsCount}/{flatLessons.length} selesai)
              </span>
              {mobileMenuOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {mobileMenuOpen && (
              <Card className="mt-2 max-h-[360px] overflow-y-auto sidebar-scroll">
                <CurriculumList />
              </Card>
            )}
          </div>

          {/* Desktop Curriculum Tree */}
          <Card className="hidden lg:block lg:col-span-4 space-y-4 max-h-[680px] overflow-y-auto sidebar-scroll sticky top-20">
            <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-indigo-600 dark:text-sky-400">
                  Kurikulum • {completedLessonsCount}/{flatLessons.length} selesai
                </span>
                {selectedProgram.my_enrollment && <StatusBadge status={selectedProgram.my_enrollment.status} />}
              </div>
              <h2 className="text-sm font-bold text-[#0B1F3B] dark:text-white mt-1 leading-snug">
                {selectedProgram.title}
              </h2>
            </div>
            <CurriculumList />
          </Card>

          {/* Lesson Player */}
          <Card className="lg:col-span-8 space-y-5">
            {activeLesson ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-sky-300">
                      <ContentTypeIcon type={activeLesson.content_type} />
                      {CONTENT_TYPE_LABELS[activeLesson.content_type] || activeLesson.content_type} • {activeLesson.duration_minutes} menit
                    </span>
                    <h2 className="text-lg sm:text-xl font-bold text-[#0B1F3B] dark:text-white mt-2 leading-snug">
                      {activeLesson.title}
                    </h2>
                  </div>

                  {selectedProgram.my_enrollment ? (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={marking || activeLesson.my_status === 'completed'}
                        onClick={() => markLessonComplete(activeLesson.id)}
                        className={`h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                          activeLesson.my_status === 'completed'
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 cursor-default'
                            : 'btn-sheen bg-[#0B1F3B] hover:bg-[#153173] text-white'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {activeLesson.my_status === 'completed'
                          ? 'Materi Selesai'
                          : marking
                          ? 'Menyimpan...'
                          : 'Tandai Selesai'}
                      </button>
                      {activeLesson.my_status !== 'completed' && nextLesson && (
                        <button
                          type="button"
                          disabled={marking}
                          onClick={() => markLessonComplete(activeLesson.id, nextLesson)}
                          className="h-9 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                        >
                          Selesai &amp; Lanjut <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={enrollingId === selectedProgram.id}
                      onClick={() => enrollSelf(selectedProgram.id)}
                      className="btn-sheen h-9 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <PlusCircle className="w-3.5 h-3.5" /> Daftar Program untuk Simpan Progres
                    </button>
                  )}
                </div>

                {/* Video / Media / PDF Preview */}
                {activeLesson.content_type === 'video' && activeLesson.media_url && (
                  <div className="aspect-video w-full rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <iframe
                      src={activeLesson.media_url}
                      title={activeLesson.title}
                      className="w-full h-full"
                      allowFullScreen
                    />
                  </div>
                )}

                {activeLesson.content_type === 'pdf' && activeLesson.media_url && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/60 dark:bg-blue-950/40 dark:border-blue-800 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <span className="font-medium text-blue-900 dark:text-blue-200">
                      Dokumen PDF siap dibaca atau diunduh sesuai izin materi.
                    </span>
                    <a
                      href={activeLesson.media_url}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3.5 py-2 rounded-xl bg-[#0B1F3B] text-white font-semibold inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Buka PDF
                    </a>
                  </div>
                )}

                {activeLesson.content_type === 'external_link' && activeLesson.media_url && (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 dark:bg-indigo-950/40 dark:border-indigo-800 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <span className="truncate font-mono text-indigo-800 dark:text-sky-300">{activeLesson.media_url}</span>
                    <a
                      href={activeLesson.media_url}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Kunjungi Referensi
                    </a>
                  </div>
                )}

                {/* Text Content */}
                {activeLesson.content_body && (
                  <div className="prose prose-sm dark:prose-invert max-w-none whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-200 bg-slate-50/60 dark:bg-[#091229] p-5 rounded-2xl border border-slate-200/70 dark:border-slate-800">
                    {activeLesson.content_body}
                  </div>
                )}

                {/* Interactive Practice Check with Live Score */}
                {checkQuestions.length > 0 && (
                  <div className="space-y-3 rounded-2xl border border-indigo-200/80 dark:border-indigo-800 bg-indigo-50/30 dark:bg-indigo-950/25 p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-indigo-700 dark:text-sky-300">
                        <Sparkles className="w-4 h-4" /> Latihan Pemahaman Interaktif
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[#0C162E] border border-indigo-200/70 dark:border-indigo-800 text-[11px] font-bold text-indigo-700 dark:text-sky-300 tabular-nums">
                        Benar: {correctPracticeCount}/{checkQuestions.length}
                      </span>
                    </div>
                    {checkQuestions.map((cq: any, idx: number) => {
                      const picked = quizSelection[idx];
                      return (
                        <div
                          key={idx}
                          className="rounded-xl bg-white dark:bg-[#0C162E] border border-slate-200/80 dark:border-slate-800 p-4 space-y-2 text-xs"
                        >
                          <div className="font-semibold text-[#0B1F3B] dark:text-white">
                            {idx + 1}. {cq.q}
                          </div>
                          <div className="space-y-1.5">
                            {cq.options.map((opt: string, oi: number) => {
                              const isPicked = picked === oi;
                              const isCorrect = oi === cq.answer;
                              return (
                                <button
                                  key={oi}
                                  type="button"
                                  onClick={() => setQuizSelection((prev) => ({ ...prev, [idx]: oi }))}
                                  className={`w-full text-left px-3 py-2 rounded-lg border transition-all ${
                                    isPicked
                                      ? isCorrect
                                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 font-semibold'
                                        : 'border-rose-400 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200'
                                      : 'border-slate-200 dark:border-slate-700 hover:border-indigo-300'
                                  }`}
                                >
                                  {opt} {isPicked ? (isCorrect ? ' — ✓ Tepat!' : ' — Belum tepat, coba lagi') : ''}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Downloadable Resources */}
                {activeLesson.resources?.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="text-xs font-bold text-[#0B1F3B] dark:text-white">Lampiran &amp; Sumber Unduhan</div>
                    {activeLesson.resources.map((r: any) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-[#091229] px-3.5 py-2.5 text-xs"
                      >
                        <span className="font-medium text-[#0B1F3B] dark:text-white truncate">{r.title}</span>
                        {r.is_downloadable ? (
                          <a
                            href={r.external_url || getApiDownloadUrl(`/resources/${r.id}/download`)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-sky-400 hover:underline shrink-0 ml-2"
                          >
                            <Download className="w-3.5 h-3.5" /> Unduh
                          </a>
                        ) : (
                          <span className="text-slate-400 shrink-0 ml-2">Hanya baca</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Smooth Prev / Next Lesson Bar */}
                {(prevLesson || nextLesson) && (
                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                    {prevLesson ? (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveLesson(prevLesson);
                          setQuizSelection({});
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-indigo-400 transition-colors max-w-[46%]"
                      >
                        <ChevronLeft className="w-4 h-4 shrink-0" />
                        <span className="truncate">{prevLesson.title}</span>
                      </button>
                    ) : (
                      <span />
                    )}
                    {nextLesson && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveLesson(nextLesson);
                          setQuizSelection({});
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-sky-300 hover:bg-indigo-100 text-xs font-semibold transition-colors max-w-[46%]"
                      >
                        <span className="truncate">{nextLesson.title}</span>
                        <ChevronRight className="w-4 h-4 shrink-0" />
                      </button>
                    )}
                  </div>
                )}
              </>
            ) : (
              <EmptyState
                icon={<BookOpen className="w-6 h-6" />}
                title="Pilih materi pembelajaran"
                description="Klik salah satu materi pada daftar modul untuk mulai belajar."
              />
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
