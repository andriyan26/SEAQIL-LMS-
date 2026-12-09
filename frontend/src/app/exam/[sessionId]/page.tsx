'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Clock,
  Flag,
  ChevronLeft,
  ChevronRight,
  Send,
  Maximize2,
  Minimize2,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  Cloud,
  WifiOff,
  Loader2,
  CheckCircle2,
  Upload,
  AlertTriangle,
  LayoutGrid,
  Check,
  XCircle,
} from 'lucide-react';
import { SeaqilLogo } from '@/components/SeaqilLogo';
import { apiFetch, formatTimer } from '@/lib/api';
import { LoadingScreen, Modal, useToast } from '@/components/ui';
import { ApiError } from '@/types';

interface AnswerDraft {
  question_id: number;
  selected_option_id?: number | null;
  answer_text?: string | null;
  is_flagged?: boolean;
  file_path?: string | null;
}

interface ViolationAlertState {
  count: number;
  max: number;
  remaining: number;
  status: string;
  eventLabel: string;
  message: string;
  occurredAt: string;
}

const Q_TYPE_LABELS: Record<string, string> = {
  multiple_choice: 'Pilihan Ganda',
  true_false: 'Benar / Salah',
  short_answer: 'Jawaban Singkat',
  essay: 'Esai',
  file_upload: 'Unggah Berkas',
};

const SESSION_STATUS_LABELS: Record<string, string> = {
  submitted: 'Terkumpul',
  auto_submitted: 'Terkumpul Otomatis',
  graded: 'Dinilai',
  terminated: 'Dihentikan Otomatis (Pelanggaran)',
  in_progress: 'Berlangsung',
};

const VIOLATION_EVENT_LABELS: Record<string, string> = {
  visibility_hidden: 'Berpindah tab atau meminimalkan browser',
  window_blur: 'Berpindah jendela atau aplikasi lain',
  fullscreen_exit: 'Keluar dari mode layar penuh',
  pagehide: 'Meninggalkan halaman ujian',
};

export default function ExamStudioPage() {
  const params = useParams();
  const router = useRouter();
  const toast = useToast();
  const sessionId = Number(params?.sessionId);

  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, AnswerDraft>>({});
  const [remainingSec, setRemainingSec] = useState<number>(0);

  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'offline'>('saved');
  const [lastSavedText, setLastSavedText] = useState<string>('Baru saja');
  const [online, setOnline] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Violation tracking (Max 3x, >3x auto-stop & fail)
  const [warningCount, setWarningCount] = useState(0);
  const [maxViolations, setMaxViolations] = useState(3);
  const [violationAlert, setViolationAlert] = useState<ViolationAlertState | null>(null);
  const [lastBannerNotice, setLastBannerNotice] = useState<string | null>(null);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [completedSummary, setCompletedSummary] = useState<any>(null);

  const dirtyRef = useRef<Set<number>>(new Set());
  const answersRef = useRef<Record<number, AnswerDraft>>({});
  const autoSubmittingRef = useRef(false);
  const lastViolationClientTsRef = useRef<number>(0);
  const terminatedRef = useRef<boolean>(false);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  // Load Exam Session
  useEffect(() => {
    if (!sessionId) return;
    apiFetch(`/exam-sessions/${sessionId}`)
      .then((res) => {
        const d = res.data;
        setSession(d);
        setRemainingSec(d.remaining_seconds ?? 0);
        setWarningCount(d.warning_count ?? 0);
        setMaxViolations(d.max_violations ?? d.exam?.proctoring_policy?.max_violations ?? 3);

        const initial: Record<number, AnswerDraft> = {};
        for (const q of d.questions || []) {
          initial[q.id] = {
            question_id: q.id,
            selected_option_id: q.saved_answer?.selected_option_id ?? null,
            answer_text: q.saved_answer?.answer_text ?? '',
            is_flagged: Boolean(q.saved_answer?.is_flagged),
            file_path: q.saved_answer?.file_path ?? null,
          };
        }
        setAnswers(initial);
        if (d.status !== 'in_progress') {
          terminatedRef.current = d.status === 'terminated';
          setCompletedSummary(d);
        }
      })
      .catch((err) => {
        toast.push('error', (err as ApiError).message);
        router.replace('/asesi/exams');
      })
      .finally(() => setLoading(false));
  }, [sessionId, router, toast]);

  // Flush dirty answers reliably (with offline recovery)
  const flushAutosave = useCallback(async () => {
    if (!session || session.status !== 'in_progress' || terminatedRef.current || dirtyRef.current.size === 0) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSaveState('offline');
      return;
    }

    const qIds = Array.from(dirtyRef.current);
    const batch = qIds.map((id) => answersRef.current[id]).filter(Boolean);
    if (batch.length === 0) return;

    setSaveState('saving');
    try {
      const res = await apiFetch(`/exam-sessions/${sessionId}/autosave`, {
        method: 'POST',
        body: { answers: batch },
      });
      if (res.auto_submitted) {
        setCompletedSummary(res.session);
        return;
      }
      qIds.forEach((id) => dirtyRef.current.delete(id));
      if (typeof res.data?.remaining_seconds === 'number') {
        setRemainingSec(res.data.remaining_seconds);
      }
      setSaveState('saved');
      setLastSavedText(
        new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr?.status === 409) {
        terminatedRef.current = true;
        setCompletedSummary({
          status: 'terminated',
          passed: false,
          total_score: 0,
          warning_count: warningCount,
        });
        return;
      }
      setSaveState('offline');
    }
  }, [session, sessionId, warningCount]);

  const submitExam = useCallback(
    async (isAuto = false) => {
      if (submitting || autoSubmittingRef.current || terminatedRef.current) return;
      autoSubmittingRef.current = true;
      setSubmitting(true);
      try {
        await flushAutosave();
        const res = await apiFetch(`/exam-sessions/${sessionId}/submit`, {
          method: 'POST',
          body: { auto_submit: isAuto },
        });
        setCompletedSummary(res.data);
        setConfirmSubmit(false);
        toast.push('success', res.message || 'Ujian berhasil dikumpulkan.');
      } catch (err) {
        toast.push('error', (err as ApiError).message);
        autoSubmittingRef.current = false;
      } finally {
        setSubmitting(false);
      }
    },
    [flushAutosave, sessionId, submitting, toast]
  );

  // Server-synchronized countdown timer + idempotent auto-submit at 0
  useEffect(() => {
    if (!session || session.status !== 'in_progress' || completedSummary) return;
    const t = setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          submitExam(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [session, completedSummary, submitExam]);

  // Periodic Autosave every 10 seconds
  useEffect(() => {
    if (!session || session.status !== 'in_progress' || completedSummary) return;
    const t = setInterval(() => {
      flushAutosave();
    }, 10000);
    return () => clearInterval(t);
  }, [session, completedSummary, flushAutosave]);

  // Keyboard shortcuts (Alt + ArrowLeft / ArrowRight)
  useEffect(() => {
    if (!session || completedSummary) return;
    const total = (session.questions || []).length;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        flushAutosave();
        setCurrentIdx((i) => Math.min(total - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        flushAutosave();
        setCurrentIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [session, completedSummary, flushAutosave]);

  // Real-Time Proctoring Telemetry with Anti-Double-Count Coalescing & Instant >3x Auto-Stop/Fail
  const logActivity = useCallback(
    async (eventType: string, metadata: Record<string, unknown> = {}) => {
      if (!session || session.status !== 'in_progress' || completedSummary || terminatedRef.current) return;

      const isFocusLoss = ['visibility_hidden', 'window_blur', 'fullscreen_exit', 'pagehide'].includes(eventType);
      if (isFocusLoss) {
        const now = Date.now();
        // Coalesce simultaneous browser blur + visibility_hidden into 1 exact violation
        if (now - lastViolationClientTsRef.current < 1500) {
          return;
        }
        lastViolationClientTsRef.current = now;
      }

      try {
        const res = await apiFetch(`/exam-sessions/${sessionId}/activity`, {
          method: 'POST',
          body: { event_type: eventType, metadata },
        });
        const d = res.data;
        if (!d) return;

        const nextCount = d.warning_count ?? 0;
        const limit = d.max_violations ?? maxViolations;
        setWarningCount(nextCount);
        setMaxViolations(limit);

        if (d.status === 'terminated') {
          terminatedRef.current = true;
          setViolationAlert(null);
          setConfirmSubmit(false);
          setCompletedSummary({
            status: 'terminated',
            violation_status: 'terminated',
            passed: false,
            total_score: d.total_score ?? 0,
            objective_score: d.objective_score ?? 0,
            warning_count: nextCount,
            max_violations: limit,
            reason:
              d.action_notice ||
              `Anda melanggar batas maksimal ${limit}x pindah halaman/tab. Sesi ujian dihentikan otomatis dan dinyatakan GAGAL.`,
          });
          toast.push('error', 'Ujian dihentikan otomatis & dinyatakan GAGAL (>3x pindah halaman).');
          return;
        }

        if (isFocusLoss && d.counted_violation && d.action_notice) {
          setLastBannerNotice(d.action_notice);
          setViolationAlert({
            count: nextCount,
            max: limit,
            remaining: d.remaining_tolerance ?? Math.max(0, limit - nextCount),
            status: d.violation_status,
            eventLabel: VIOLATION_EVENT_LABELS[eventType] || 'Meninggalkan halaman ujian',
            message: d.action_notice,
            occurredAt: new Date().toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            }),
          });
        }
      } catch {
        // Offline handled via reconnect sync
      }
    },
    [session, sessionId, completedSummary, maxViolations, toast]
  );

  useEffect(() => {
    if (!session || session.status !== 'in_progress' || completedSummary) return;

    const onVisibility = () => {
      logActivity(document.hidden ? 'visibility_hidden' : 'visibility_visible', { hidden: document.hidden });
    };
    const onBlur = () => logActivity('window_blur');
    const onFocus = () => logActivity('window_focus');
    const onFullscreen = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      logActivity(active ? 'fullscreen_enter' : 'fullscreen_exit');
    };
    const onPageHide = () => {
      logActivity('pagehide');
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!terminatedRef.current) {
        e.preventDefault();
        e.returnValue = 'Ujian SEAQIL sedang berlangsung. Meninggalkan halaman dihitung sebagai pelanggaran.';
      }
    };
    const onOffline = () => {
      setOnline(false);
      setSaveState('offline');
    };
    const onOnline = () => {
      setOnline(true);
      logActivity('online', { recovered: true });
      flushAutosave();
      toast.push('info', 'Koneksi pulih. Jawaban lokal sedang disinkronkan.');
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    document.addEventListener('fullscreenchange', onFullscreen);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);

    const hb = setInterval(() => logActivity('heartbeat', { online: navigator.onLine }), 25000);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('fullscreenchange', onFullscreen);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      clearInterval(hb);
    };
  }, [session, completedSummary, logActivity, flushAutosave, toast]);

  const updateAnswer = (qId: number, patch: Partial<AnswerDraft>) => {
    setAnswers((prev) => ({
      ...prev,
      [qId]: { ...(prev[qId] || { question_id: qId }), ...patch },
    }));
    dirtyRef.current.add(qId);
  };

  const handleFileAnswer = async (qId: number, file: File | null) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('question_id', String(qId));
    fd.append('file', file);
    try {
      const res = await apiFetch(`/exam-sessions/${sessionId}/upload`, {
        method: 'POST',
        body: fd,
        isFormData: true,
      });
      updateAnswer(qId, { answer_text: file.name, file_path: res.data.file_path });
      toast.push('success', 'Berkas jawaban berhasil diunggah.');
    } catch (err) {
      toast.push('error', (err as ApiError).message);
    }
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6FB] dark:bg-[#050B1A]">
        <LoadingScreen label="Mempersiapkan lembar ujian aman SEAQIL..." />
      </div>
    );
  }

  /* ==================== COMPLETED / TERMINATED (FAIL) SCREEN ==================== */
  if (completedSummary) {
    const isTerminated = completedSummary.status === 'terminated';
    const finalViolations = completedSummary.warning_count ?? warningCount;
    const limit = completedSummary.max_violations ?? maxViolations;

    if (isTerminated) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-rose-50 via-[#F4F6FB] to-slate-100 dark:from-[#1A0710] dark:via-[#050B1A] dark:to-[#081024] p-4 sm:p-6">
          <div className="max-w-lg w-full rounded-3xl bg-white dark:bg-[#0C162E] border-2 border-rose-300/80 dark:border-rose-800 shadow-[0_24px_64px_-20px_rgba(225,29,72,0.35)] overflow-hidden animate-page-in">
            <div className="bg-gradient-to-r from-rose-600 via-red-600 to-rose-700 px-6 py-5 text-white text-center space-y-2">
              <div className="w-14 h-14 rounded-2xl bg-white/15 backdrop-blur-sm mx-auto flex items-center justify-center">
                <ShieldX className="w-8 h-8 text-white" />
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-black/20 text-[11px] font-bold uppercase tracking-wider">
                <XCircle className="w-3.5 h-3.5" /> Status Ujian: GAGAL
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Ujian Dihentikan Otomatis</h1>
            </div>

            <div className="p-6 sm:p-7 space-y-5 text-center">
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {completedSummary.reason ||
                  `Anda terdeteksi berpindah halaman/tab ujian sebanyak ${finalViolations} kali (melebihi batas maksimal ${limit} kali). Sesuai aturan integritas SEAQIL, sesi ujian langsung dihentikan dan dinyatakan GAGAL.`}
              </p>

              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900 p-3">
                  <div className="text-[10px] uppercase text-rose-600 dark:text-rose-300 font-semibold">Pelanggaran</div>
                  <div className="text-lg font-bold tabular-nums text-rose-700 dark:text-rose-300 mt-0.5">
                    {finalViolations} / {limit}
                  </div>
                </div>
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900 p-3">
                  <div className="text-[10px] uppercase text-rose-600 dark:text-rose-300 font-semibold">Hasil</div>
                  <div className="text-lg font-bold text-rose-700 dark:text-rose-300 mt-0.5">GAGAL</div>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-[#091229] border border-slate-200 dark:border-slate-800 p-3">
                  <div className="text-[10px] uppercase text-slate-400 font-semibold">Nilai Akhir</div>
                  <div className="text-lg font-bold tabular-nums text-[#0B1F3B] dark:text-white mt-0.5">0</div>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-[#091229] border border-slate-200/80 dark:border-slate-800 p-3 text-[11.5px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Kejadian ini tercatat otomatis dalam <strong>Audit Log &amp; Live Monitoring SEAQIL</strong>. Hubungi Administrator atau Asesor apabila terjadi kendala teknis.
              </div>

              <button
                type="button"
                onClick={() => router.replace('/asesi/exams')}
                className="btn-sheen w-full h-11 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-sm font-semibold"
              >
                Kembali ke Ruang Ujian Asesi
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6FB] dark:bg-[#050B1A] p-4 sm:p-6">
        <div className="max-w-lg w-full rounded-3xl bg-white dark:bg-[#0C162E] border border-slate-200 dark:border-slate-800 shadow-elevated p-6 sm:p-8 text-center space-y-5 animate-page-in">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0B1F3B] dark:text-white">Ujian Berhasil Dikumpulkan</h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
              Seluruh jawaban Anda untuk <strong className="text-[#0B1F3B] dark:text-white">{session?.exam?.title}</strong> telah tersimpan aman di server SEAQIL.
            </p>
          </div>
          {completedSummary.objective_score !== null && completedSummary.objective_score !== undefined && (
            <div className="rounded-2xl bg-slate-50 dark:bg-[#091229] border border-slate-200/70 dark:border-slate-800 p-4 grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-slate-400">Skor Objektif Awal</div>
                <div className="text-2xl font-bold tabular-nums text-indigo-600 dark:text-sky-400 mt-0.5">
                  {completedSummary.objective_score}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Status Sesi</div>
                <div className="text-sm font-bold text-[#0B1F3B] dark:text-white mt-2">
                  {SESSION_STATUS_LABELS[completedSummary.status] || completedSummary.status}
                </div>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => router.replace('/asesi/exams')}
            className="btn-sheen w-full h-11 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-sm font-semibold"
          >
            Kembali ke Ruang Ujian Asesi
          </button>
        </div>
      </div>
    );
  }

  const questions = session?.questions || [];
  const currentQ = questions[currentIdx];
  const currentAns = currentQ ? answers[currentQ.id] : null;
  const answeredCount = questions.filter((q: any) => {
    const a = answers[q.id];
    return Boolean(a?.selected_option_id || (a?.answer_text && a.answer_text.trim() !== '') || a?.file_path);
  }).length;
  const flaggedCount = questions.filter((q: any) => answers[q.id]?.is_flagged).length;
  const progressPct = questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;
  const timerUrgent = remainingSec < 300;

  const QuestionGrid = ({ onPick }: { onPick?: () => void }) => (
    <div className="grid grid-cols-5 gap-2">
      {questions.map((q: any, idx: number) => {
        const a = answers[q.id];
        const isAnswered = Boolean(a?.selected_option_id || (a?.answer_text && a.answer_text.trim() !== '') || a?.file_path);
        const isFlagged = Boolean(a?.is_flagged);
        const isCur = idx === currentIdx;

        return (
          <button
            key={q.id}
            type="button"
            onClick={() => {
              flushAutosave();
              setCurrentIdx(idx);
              onPick?.();
            }}
            className={`h-10 rounded-xl text-xs font-bold tabular-nums border transition-all relative ${
              isCur
                ? 'bg-[#0B1F3B] dark:bg-indigo-600 text-white border-transparent ring-2 ring-indigo-500/30 scale-[1.03]'
                : isFlagged
                ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                : isAnswered
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                : 'bg-slate-50 dark:bg-[#091229] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-300'
            }`}
          >
            {idx + 1}
            {isFlagged && !isCur && (
              <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-500" />
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6FB] dark:bg-[#050B1A]">
      {/* Focus-First Glass Exam Command Header */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#091227]/95 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-[1380px] mx-auto px-3.5 sm:px-6 py-2.5 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <SeaqilLogo variant="compact" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-[#0B1F3B] dark:text-white truncate max-w-[165px] sm:max-w-md">
                {session?.exam?.title}
              </div>
              <div className="text-[10.5px] sm:text-[11px] text-slate-400 truncate">
                <strong className="text-slate-600 dark:text-slate-300">{session?.participant?.name}</strong> • Percobaan #{session?.attempt_number}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Live 3-Slot Integrity Shield Meter */}
            <div
              title={`Batas pelanggaran pindah halaman/tab: maksimal ${maxViolations}x (> ${maxViolations}x ujian otomatis berhenti & GAGAL)`}
              className={`hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl border text-[11px] font-semibold transition-colors ${
                warningCount >= maxViolations
                  ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 animate-pulse'
                  : warningCount > 0
                  ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                  : 'bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-200/80 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {warningCount > 0 ? <ShieldAlert className="w-3.5 h-3.5 shrink-0" /> : <ShieldCheck className="w-3.5 h-3.5 shrink-0" />}
              <span className="tabular-nums">Pelanggaran {warningCount}/{maxViolations}</span>
              <span className="flex items-center gap-1">
                {Array.from({ length: maxViolations }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`w-2 h-2 rounded-full ${
                      idx < warningCount
                        ? warningCount >= maxViolations
                          ? 'bg-rose-600'
                          : 'bg-amber-500'
                        : 'bg-slate-300/80 dark:bg-slate-700'
                    }`}
                  />
                ))}
              </span>
            </div>

            {/* Autosave & Connection Pill */}
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300">
              {!online || saveState === 'offline' ? (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-rose-500" />
                  <span className="hidden md:inline">Offline</span>
                </>
              ) : saveState === 'saving' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500" />
                  <span className="hidden md:inline">Menyimpan...</span>
                </>
              ) : (
                <>
                  <Cloud className="w-3.5 h-3.5 text-emerald-500" />
                  <span className="hidden md:inline">Tersimpan {lastSavedText}</span>
                </>
              )}
            </div>

            {/* Fullscreen Button */}
            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Keluar Layar Penuh' : 'Masuk Layar Penuh'}
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {/* Server Countdown Timer */}
            <div
              className={`h-9 px-3 sm:px-3.5 rounded-xl font-mono text-xs sm:text-sm font-bold tabular-nums flex items-center gap-1.5 border shadow-sm ${
                timerUrgent
                  ? 'bg-rose-600 border-rose-600 text-white animate-pulse'
                  : 'bg-[#0B1F3B] border-[#0B1F3B] text-white'
              }`}
            >
              <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-300" />
              {formatTimer(remainingSec)}
            </div>
          </div>
        </div>

        {/* Sleek Live Progress Bar */}
        <div className="h-[3px] w-full bg-slate-100 dark:bg-slate-800/80">
          <div
            className="h-full bg-gradient-to-r from-[#0B1F3B] via-indigo-600 to-sky-400 transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Persistent Compact Warning Strip after any violation */}
      {warningCount > 0 && lastBannerNotice && (
        <div
          className={`border-b px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs ${
            warningCount >= maxViolations
              ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
              : 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
          }`}
        >
          <div className="max-w-[1380px] w-full mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="truncate">
                <strong>Pelanggaran {warningCount}/{maxViolations}:</strong> {lastBannerNotice}
              </span>
            </div>
            <span className="shrink-0 font-bold text-[11px] px-2 py-0.5 rounded-md bg-white/70 dark:bg-black/25 tabular-nums">
              Sisa toleransi: {Math.max(0, maxViolations - warningCount)}x
            </span>
          </div>
        </div>
      )}

      {/* Main Responsive Split Exam Workspace */}
      <div className="flex-1 max-w-[1380px] w-full mx-auto p-3.5 sm:p-6 pb-24 lg:pb-8 grid lg:grid-cols-12 gap-5 items-start">
        {/* Question Canvas */}
        <div
          key={currentQ?.id || currentIdx}
          className="lg:col-span-8 xl:col-span-9 rounded-2xl bg-white dark:bg-[#0C162E] border border-slate-200/80 dark:border-slate-800 shadow-[0_4px_24px_-12px_rgba(11,31,59,0.1)] p-5 sm:p-8 space-y-6 animate-step-in"
        >
          {currentQ && (
            <>
              {/* Question Header */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-3 py-1 rounded-lg bg-[#0B1F3B] text-white text-xs font-bold tabular-nums">
                    Soal {currentIdx + 1} / {questions.length}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-sky-300 text-[11px] font-semibold">
                    {Q_TYPE_LABELS[currentQ.question_type] || currentQ.question_type}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    {currentQ.category} • Bobot {currentQ.weight}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => updateAnswer(currentQ.id, { is_flagged: !currentAns?.is_flagged })}
                  className={`h-8 px-3 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 transition-all ${
                    currentAns?.is_flagged
                      ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:border-amber-300 hover:text-amber-700'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  {currentAns?.is_flagged ? 'Ditandai Ragu-ragu' : 'Tandai Ragu-ragu'}
                </button>
              </div>

              {/* Readable Question Prompt */}
              <div className="text-[15px] sm:text-[16px] leading-[1.7] font-medium text-[#0B1F3B] dark:text-slate-100 whitespace-pre-wrap">
                {currentQ.prompt}
              </div>

              {/* Answer Controls by Question Type */}
              {(currentQ.question_type === 'multiple_choice' || currentQ.question_type === 'true_false') && (
                <div className={currentQ.question_type === 'true_false' ? 'grid sm:grid-cols-2 gap-3 pt-1' : 'space-y-2.5 pt-1'}>
                  {(currentQ.options || []).map((opt: any) => {
                    const selected = currentAns?.selected_option_id === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          updateAnswer(currentQ.id, { selected_option_id: opt.id });
                          setTimeout(flushAutosave, 250);
                        }}
                        className={`group w-full text-left rounded-2xl border p-4 flex items-start gap-3.5 transition-all duration-150 ${
                          selected
                            ? 'border-indigo-600 bg-indigo-50/75 dark:bg-indigo-950/55 ring-2 ring-indigo-500/20 shadow-sm'
                            : 'border-slate-200/90 dark:border-slate-700/90 hover:border-indigo-300 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 bg-white dark:bg-[#091229]'
                        }`}
                      >
                        <span
                          className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${
                            selected
                              ? 'bg-indigo-600 text-white shadow-sm'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:bg-indigo-50 group-hover:text-indigo-700'
                          }`}
                        >
                          {selected ? <Check className="w-4 h-4" /> : opt.option_label}
                        </span>
                        <span className="text-sm text-slate-800 dark:text-slate-100 pt-1 leading-relaxed flex-1">
                          {opt.option_text}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {currentQ.question_type === 'short_answer' && (
                <div className="pt-1 space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Jawaban Singkat Anda
                  </label>
                  <input
                    type="text"
                    value={currentAns?.answer_text || ''}
                    onChange={(e) => updateAnswer(currentQ.id, { answer_text: e.target.value })}
                    onBlur={flushAutosave}
                    placeholder="Ketik jawaban singkat dengan tepat..."
                    className="w-full h-12 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-sm focus:outline-none focus:bg-white dark:focus:bg-[#0E1A36] focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 transition-all"
                  />
                </div>
              )}

              {currentQ.question_type === 'essay' && (
                <div className="pt-1 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label className="font-semibold text-slate-600 dark:text-slate-300">
                      Jawaban Esai (Tersimpan otomatis setiap 10 detik)
                    </label>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {(currentAns?.answer_text || '').trim()
                        ? `${(currentAns?.answer_text || '').trim().split(/\s+/).length} kata`
                        : '0 kata'}
                    </span>
                  </div>
                  <textarea
                    rows={8}
                    value={currentAns?.answer_text || ''}
                    onChange={(e) => updateAnswer(currentQ.id, { answer_text: e.target.value })}
                    onBlur={flushAutosave}
                    placeholder="Uraikan argumen dan rancangan jawaban Anda secara terstruktur..."
                    className="w-full p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091229] text-sm leading-relaxed focus:outline-none focus:bg-white dark:focus:bg-[#0E1A36] focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 transition-all"
                  />
                </div>
              )}

              {currentQ.question_type === 'file_upload' && (
                <div className="pt-1">
                  <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-[#091229] p-8 cursor-pointer hover:border-indigo-400 transition-colors">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 flex items-center justify-center mb-2.5">
                      <Upload className="w-6 h-6" />
                    </div>
                    <span className="text-xs sm:text-sm font-semibold text-[#0B1F3B] dark:text-white">
                      Unggah Berkas Jawaban (PDF, DOCX, Gambar, Audio)
                    </span>
                    <span className="text-[11px] text-slate-400 mt-0.5">Maksimal 15 MB</span>
                    {currentAns?.answer_text && (
                      <span className="mt-3 px-3 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
                        ✓ Terunggah: {currentAns.answer_text}
                      </span>
                    )}
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => handleFileAnswer(currentQ.id, e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
              )}

              {/* Desktop Prev / Next Navigation Footer */}
              <div className="hidden lg:flex items-center justify-between pt-5 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => {
                    flushAutosave();
                    setCurrentIdx((i) => Math.max(0, i - 1));
                  }}
                  className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-indigo-400 disabled:opacity-40 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" /> Sebelumnya
                </button>

                <span className="text-[11px] text-slate-400">
                  Pintasan: <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px]">Alt + ←/→</kbd>
                </span>

                {currentIdx < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      flushAutosave();
                      setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
                    }}
                    className="btn-sheen h-10 px-5 rounded-xl bg-[#0B1F3B] hover:bg-[#153173] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    Berikutnya <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmSubmit(true)}
                    className="btn-sheen h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Send className="w-4 h-4" /> Selesai &amp; Submit Ujian
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Desktop Question Navigator + Integrity Policy Rail */}
        <aside className="hidden lg:block lg:col-span-4 xl:col-span-3 space-y-4 sticky top-20">
          <div className="rounded-2xl bg-white dark:bg-[#0C162E] border border-slate-200/80 dark:border-slate-800 shadow-[0_4px_20px_-10px_rgba(11,31,59,0.08)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Navigasi Soal</h2>
              <span className="text-xs font-bold tabular-nums text-indigo-600 dark:text-sky-400">{progressPct}%</span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
              <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40 p-2">
                <div className="font-bold text-sm tabular-nums text-emerald-700 dark:text-emerald-300">{answeredCount}</div>
                <div className="text-[10px] text-emerald-700/80 dark:text-emerald-300/80">Terjawab</div>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-[#091229] p-2">
                <div className="font-bold text-sm tabular-nums text-[#0B1F3B] dark:text-white">
                  {Math.max(0, questions.length - answeredCount)}
                </div>
                <div className="text-[10px] text-slate-400">Belum</div>
              </div>
              <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/40 p-2">
                <div className="font-bold text-sm tabular-nums text-amber-700 dark:text-amber-300">{flaggedCount}</div>
                <div className="text-[10px] text-amber-700/80 dark:text-amber-300/80">Ragu</div>
              </div>
            </div>

            <QuestionGrid />

            <div className="grid grid-cols-3 gap-1 text-[10px] text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-emerald-400" /> Dijawab</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-amber-400" /> Ragu</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-slate-200 dark:bg-slate-700" /> Kosong</span>
            </div>

            <button
              type="button"
              onClick={() => setConfirmSubmit(true)}
              className="btn-sheen w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm"
            >
              <Send className="w-4 h-4" /> Kumpulkan Ujian
            </button>
          </div>

          {/* Clear Integrity Policy Card */}
          <div className="rounded-2xl bg-white dark:bg-[#0C162E] border border-slate-200/80 dark:border-slate-800 p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#0B1F3B] dark:text-white inline-flex items-center gap-1.5">
                <ShieldAlert className={`w-4 h-4 ${warningCount > 0 ? 'text-amber-500' : 'text-emerald-500'}`} />
                Pengawasan Fokus
              </span>
              <span className="font-mono text-[11px] font-bold tabular-nums text-slate-500">
                {warningCount} / {maxViolations}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {Array.from({ length: maxViolations }).map((_, idx) => (
                <div
                  key={idx}
                  className={`h-1.5 rounded-full transition-all ${
                    idx < warningCount
                      ? warningCount >= maxViolations
                        ? 'bg-rose-500'
                        : 'bg-amber-500'
                      : 'bg-slate-200 dark:bg-slate-800'
                  }`}
                />
              ))}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Dilarang berpindah tab/halaman. Maksimal toleransi <strong className="text-[#0B1F3B] dark:text-white">{maxViolations}x</strong> — lebih dari {maxViolations}x ujian otomatis berhenti dan dinyatakan <strong className="text-rose-600 dark:text-rose-400">GAGAL</strong>.
            </p>
          </div>
        </aside>
      </div>

      {/* Mobile Sticky Bottom Exam Bar (< lg) */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#091227]/95 backdrop-blur-xl border-t border-slate-200/80 dark:border-slate-800 px-3 py-2.5 flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={currentIdx === 0}
          onClick={() => {
            flushAutosave();
            setCurrentIdx((i) => Math.max(0, i - 1));
          }}
          className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40"
        >
          <ChevronLeft className="w-4 h-4" /> Prev
        </button>

        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          className="flex-1 h-10 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#0B1F3B] dark:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
        >
          <LayoutGrid className="w-4 h-4 text-indigo-600 dark:text-sky-400" />
          Soal ({answeredCount}/{questions.length})
          {warningCount > 0 && (
            <span className="ml-1 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
              !{warningCount}/{maxViolations}
            </span>
          )}
        </button>

        {currentIdx < questions.length - 1 ? (
          <button
            type="button"
            onClick={() => {
              flushAutosave();
              setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
            }}
            className="h-10 px-3.5 rounded-xl bg-[#0B1F3B] text-white text-xs font-semibold inline-flex items-center gap-1"
          >
            Next <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmSubmit(true)}
            className="h-10 px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1"
          >
            <Send className="w-3.5 h-3.5" /> Submit
          </button>
        )}
      </div>

      {/* Mobile Question Matrix Modal */}
      <Modal
        open={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        title="Navigasi & Status Soal"
        subtitle={`Terjawab ${answeredCount}/${questions.length} • Pelanggaran ${warningCount}/${maxViolations}`}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <QuestionGrid onPick={() => setMobileNavOpen(false)} />
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">
              Pindah halaman: <strong className={warningCount > 0 ? 'text-rose-600' : 'text-emerald-600'}>{warningCount}/{maxViolations}x</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                setConfirmSubmit(true);
              }}
              className="h-9 px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" /> Kumpulkan Ujian
            </button>
          </div>
        </div>
      </Modal>

      {/* REAL-TIME PAGE-SWITCH VIOLATION WARNING MODAL (1/3, 2/3, 3/3) */}
      <Modal
        open={Boolean(violationAlert)}
        onClose={() => setViolationAlert(null)}
        title={
          violationAlert && violationAlert.count >= violationAlert.max
            ? `PERINGATAN TERAKHIR (${violationAlert.count}/${violationAlert.max})`
            : `Peringatan Pindah Halaman (${violationAlert?.count ?? 1}/${violationAlert?.max ?? 3})`
        }
        subtitle={`Terdeteksi pukul ${violationAlert?.occurredAt || ''} • ${violationAlert?.eventLabel || ''}`}
        maxWidth="max-w-md"
      >
        {violationAlert && (
          <div className="space-y-4">
            {/* Visual 3-Step Violation Tracker */}
            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: violationAlert.max }).map((_, i) => {
                const hit = i < violationAlert.count;
                const isLast = violationAlert.count >= violationAlert.max;
                return (
                  <div
                    key={i}
                    className={`rounded-xl border p-2.5 text-center text-xs font-bold transition-all ${
                      hit
                        ? isLast
                          ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-400 text-rose-700 dark:text-rose-300'
                          : 'bg-amber-50 dark:bg-amber-950/60 border-amber-400 text-amber-800 dark:text-amber-300'
                        : 'bg-slate-50 dark:bg-[#091229] border-slate-200 dark:border-slate-800 text-slate-400'
                    }`}
                  >
                    {hit ? `Pelanggaran #${i + 1}` : `Slot #${i + 1}`}
                  </div>
                );
              })}
            </div>

            <div
              className={`rounded-xl p-4 border text-xs leading-relaxed flex items-start gap-3 ${
                violationAlert.count >= violationAlert.max
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                  : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
              }`}
            >
              <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">{violationAlert.message}</p>
                <p className="opacity-85">
                  {violationAlert.remaining > 0
                    ? `Sisa toleransi Anda: ${violationAlert.remaining} kali lagi. Jawaban yang sudah diisi tetap tersimpan aman.`
                    : 'Toleransi habis! Jika Anda berpindah tab/halaman 1 kali lagi, sistem akan LANGSUNG menghentikan ujian dan menyatakan Anda GAGAL.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setViolationAlert(null)}
              className={`w-full h-10 rounded-xl text-white text-xs font-bold transition-colors ${
                violationAlert.count >= violationAlert.max
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-[#0B1F3B] hover:bg-[#153173]'
              }`}
            >
              Saya Mengerti &amp; Lanjutkan Ujian
            </button>
          </div>
        )}
      </Modal>

      {/* Confirm Submit Modal */}
      <Modal
        open={confirmSubmit}
        onClose={() => setConfirmSubmit(false)}
        title="Konfirmasi Pengumpulan Ujian"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800 p-3">
              <div className="text-[10px] uppercase text-emerald-700 dark:text-emerald-300 font-semibold">Terjawab</div>
              <div className="text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300 mt-0.5">
                {answeredCount}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-[#091229] border border-slate-200 dark:border-slate-800 p-3">
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Belum</div>
              <div className="text-xl font-bold tabular-nums text-[#0B1F3B] dark:text-white mt-0.5">
                {Math.max(0, questions.length - answeredCount)}
              </div>
            </div>
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800 p-3">
              <div className="text-[10px] uppercase text-amber-700 dark:text-amber-300 font-semibold">Ragu-ragu</div>
              <div className="text-xl font-bold tabular-nums text-amber-700 dark:text-amber-300 mt-0.5">
                {flaggedCount}
              </div>
            </div>
          </div>
          <p className="text-slate-600 dark:text-slate-300 text-xs leading-relaxed">
            Setelah dikumpulkan, seluruh jawaban Anda akan dikunci untuk penilaian dan tidak dapat diubah kembali.
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setConfirmSubmit(false)}
              className="px-4 h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Periksa Lagi
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => submitExam(false)}
              className="btn-sheen px-5 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Ya, Kumpulkan Sekarang
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
