<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Exam;
use App\Models\ExamActivityLog;
use App\Models\ExamAnswer;
use App\Models\ExamSession;
use App\Models\Question;
use App\Services\AuditService;
use App\Services\AuthService;
use App\Services\ExamGradingService;
use App\Services\ExamTokenService;
use App\Services\ProctoringService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ExamSessionController extends Controller
{
    public function __construct(
        private ExamTokenService $tokenService,
        private ExamGradingService $gradingService,
        private ProctoringService $proctoringService,
        private AuthService $authService
    ) {}

    public function mySessions(Request $request): JsonResponse
    {
        $sessions = ExamSession::with(['exam.program:id,code,title'])
            ->where('user_id', $request->user()->id)
            ->orderByDesc('started_at')
            ->get()
            ->map(fn ($s) => [
                'id' => $s->id,
                'exam_id' => $s->exam_id,
                'exam' => $s->exam,
                'attempt_number' => $s->attempt_number,
                'status' => $s->status,
                'started_at' => $s->started_at?->toIso8601String(),
                'expires_at' => $s->expires_at?->toIso8601String(),
                'submitted_at' => $s->submitted_at?->toIso8601String(),
                'remaining_seconds' => $s->status === 'in_progress' ? max(0, now()->diffInSeconds($s->expires_at, false)) : 0,
                'objective_score' => $s->exam?->publish_results ? $s->objective_score : null,
                'manual_score' => $s->exam?->publish_results ? $s->manual_score : null,
                'total_score' => $s->exam?->publish_results ? $s->total_score : null,
                'passed' => $s->exam?->publish_results ? $s->passed : null,
                'violation_status' => $s->violation_status,
                'warning_count' => $s->warning_count,
            ]);

        return response()->json(['data' => $sessions]);
    }

    public function start(Request $request, int $examId): JsonResponse
    {
        $exam = Exam::findOrFail($examId);
        $validated = $request->validate([
            'token' => ['nullable', 'string', 'max:64'],
        ]);

        $result = $this->tokenService->consumeAndStartSession(
            $exam,
            $request->user(),
            $validated['token'] ?? null,
            $request,
            $this->authService
        );

        /** @var ExamSession $session */
        $session = $result['session'];

        if (!$result['resumed']) {
            ExamActivityLog::create([
                'exam_session_id' => $session->id,
                'user_id' => $request->user()->id,
                'exam_id' => $exam->id,
                'event_type' => 'session_started',
                'severity' => 'info',
                'device_info' => $session->device_info,
                'browser_info' => $session->browser_info,
                'ip_address' => $request->ip(),
                'occurred_at' => now(),
            ]);
            AuditService::log($request->user(), 'exam.started', 'ExamSession', $session->id, "Memulai sesi ujian {$exam->code}.");
        }

        return response()->json([
            'message' => $result['resumed'] ? 'Melanjutkan sesi ujian yang sedang berlangsung.' : 'Sesi ujian berhasil dimulai.',
            'data' => $this->buildSessionPayload($session),
        ], $result['resumed'] ? 200 : 201);
    }

    public function show(Request $request, int $sessionId): JsonResponse
    {
        $session = ExamSession::with(['exam', 'user:id,name,email,username', 'answers'])
            ->findOrFail($sessionId);

        $actor = $request->user();
        if ($actor->isAsesi() && $session->user_id !== $actor->id) {
            return response()->json(['message' => 'Akses ditolak ke sesi ujian peserta lain.'], 403);
        }

        // Server-side timer auto-submit safeguard
        if ($session->status === 'in_progress' && $session->expires_at->isPast()) {
            $session = $this->gradingService->finalizeSession($session, true);
        }

        return response()->json([
            'data' => $this->buildSessionPayload($session),
        ]);
    }

    public function autosave(Request $request, int $sessionId): JsonResponse
    {
        $session = ExamSession::with('exam')->findOrFail($sessionId);
        if ($session->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        // Check server-side expiration first
        if ($session->status !== 'in_progress') {
            return response()->json([
                'message' => 'Sesi ujian sudah ditutup.',
                'status' => $session->status,
            ], 409);
        }

        if ($session->expires_at->isPast()) {
            $finalized = $this->gradingService->finalizeSession($session, true);
            return response()->json([
                'message' => 'Waktu ujian telah habis. Jawaban terakhir telah disubmit otomatis.',
                'auto_submitted' => true,
                'session' => $finalized,
            ], 200);
        }

        $validated = $request->validate([
            'answers' => ['required', 'array', 'min:1'],
            'answers.*.question_id' => ['required', 'integer', 'exists:questions,id'],
            'answers.*.selected_option_id' => ['nullable', 'integer', 'exists:question_options,id'],
            'answers.*.answer_text' => ['nullable', 'string', 'max:20000'],
            'answers.*.is_flagged' => ['sometimes', 'boolean'],
        ]);

        $allowedQuestionIds = collect($session->question_order_json ?? [])->pluck('question_id')->all();

        $savedCount = 0;
        DB::transaction(function () use ($session, $validated, $allowedQuestionIds, &$savedCount) {
            foreach ($validated['answers'] as $item) {
                if (!empty($allowedQuestionIds) && !in_array((int) $item['question_id'], $allowedQuestionIds, true)) {
                    continue;
                }

                $existing = ExamAnswer::where('exam_session_id', $session->id)
                    ->where('question_id', $item['question_id'])
                    ->first();

                ExamAnswer::updateOrCreate(
                    [
                        'exam_session_id' => $session->id,
                        'question_id' => $item['question_id'],
                    ],
                    [
                        'selected_option_id' => $item['selected_option_id'] ?? null,
                        'answer_text' => $item['answer_text'] ?? null,
                        'is_flagged' => (bool) ($item['is_flagged'] ?? ($existing?->is_flagged ?? false)),
                        'saved_at' => now(),
                        'version' => ($existing?->version ?? 0) + 1,
                    ]
                );
                $savedCount++;
            }

            $session->forceFill([
                'last_autosave_at' => now(),
                'last_heartbeat_at' => now(),
                'connection_status' => 'online',
            ])->save();
        });

        return response()->json([
            'message' => 'Jawaban tersimpan otomatis.',
            'data' => [
                'saved_count' => $savedCount,
                'last_autosave_at' => $session->last_autosave_at?->toIso8601String(),
                'remaining_seconds' => max(0, now()->diffInSeconds($session->expires_at, false)),
                'server_time' => now()->toIso8601String(),
            ],
        ]);
    }

    public function uploadAnswerFile(Request $request, int $sessionId): JsonResponse
    {
        $session = ExamSession::findOrFail($sessionId);
        if ($session->user_id !== $request->user()->id || $session->status !== 'in_progress') {
            return response()->json(['message' => 'Sesi tidak valid atau telah berakhir.'], 403);
        }

        $validated = $request->validate([
            'question_id' => ['required', 'integer', 'exists:questions,id'],
            'file' => ['required', 'file', 'max:15360', 'mimes:pdf,doc,docx,png,jpg,jpeg,txt,mp3,wav'],
        ]);

        $file = $request->file('file');
        $path = $file->storeAs('exam_uploads/' . $session->id, Str::uuid() . '.' . $file->getClientOriginalExtension(), 'public');

        $answer = ExamAnswer::updateOrCreate(
            ['exam_session_id' => $session->id, 'question_id' => $validated['question_id']],
            [
                'file_path' => $path,
                'answer_text' => $file->getClientOriginalName(),
                'saved_at' => now(),
            ]
        );

        return response()->json(['message' => 'Berkas jawaban berhasil diunggah.', 'data' => $answer]);
    }

    public function submit(Request $request, int $sessionId): JsonResponse
    {
        $session = ExamSession::findOrFail($sessionId);
        if ($session->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $isAuto = (bool) $request->boolean('auto_submit', false) || $session->expires_at->isPast();
        $finalized = $this->gradingService->finalizeSession($session, $isAuto, false);

        AuditService::log($request->user(), 'exam.submitted', 'ExamSession', $finalized->id, $isAuto ? 'Auto-submit sesi ujian.' : 'Submit manual sesi ujian.');

        return response()->json([
            'message' => $isAuto ? 'Waktu ujian habis. Jawaban berhasil dikirim otomatis.' : 'Ujian berhasil dikumpulkan.',
            'data' => [
                'id' => $finalized->id,
                'status' => $finalized->status,
                'submitted_at' => $finalized->submitted_at?->toIso8601String(),
                'objective_score' => $finalized->exam?->publish_results ? $finalized->objective_score : null,
                'total_score' => $finalized->exam?->publish_results ? $finalized->total_score : null,
                'passed' => $finalized->exam?->publish_results ? $finalized->passed : null,
            ],
        ]);
    }

    public function recordActivity(Request $request, int $sessionId): JsonResponse
    {
        $session = ExamSession::with('exam')->findOrFail($sessionId);
        if ($session->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $validated = $request->validate([
            'event_type' => [
                'required',
                'in:visibility_hidden,visibility_visible,window_blur,window_focus,fullscreen_exit,fullscreen_enter,offline,online,heartbeat,pagehide',
            ],
            'metadata' => ['nullable', 'array'],
        ]);

        $res = $this->proctoringService->recordActivity(
            $session,
            $validated['event_type'],
            $validated['metadata'] ?? [],
            $request,
            $this->authService
        );

        return response()->json([
            'data' => [
                'status' => $res['session']->status,
                'warning_count' => $res['session']->warning_count,
                'max_violations' => $res['max_violations'],
                'remaining_tolerance' => $res['remaining_tolerance'],
                'counted_violation' => $res['counted_violation'],
                'tab_switch_count' => $res['session']->tab_switch_count,
                'fullscreen_exit_count' => $res['session']->fullscreen_exit_count,
                'violation_status' => $res['session']->violation_status,
                'connection_status' => $res['session']->connection_status,
                'action_notice' => $res['action_notice'],
                'passed' => $res['session']->passed,
                'total_score' => $res['session']->total_score,
                'objective_score' => $res['session']->objective_score,
                'remaining_seconds' => $res['session']->status === 'in_progress'
                    ? max(0, now()->diffInSeconds($res['session']->expires_at, false))
                    : 0,
            ],
        ]);
    }

    /**
     * Admin / Assessor Live Exam Monitoring Dashboard (Section 10)
     */
    public function liveMonitoring(Request $request): JsonResponse
    {
        $query = ExamSession::with([
            'user:id,name,email,username',
            'exam:id,code,title,duration_minutes,proctoring_policy_json',
        ])->withCount('answers');

        if ($examId = $request->integer('exam_id')) {
            $query->where('exam_id', $examId);
        }
        if ($status = $request->string('status')->trim()->toString()) {
            $query->where('status', $status);
        }

        $sessions = $query->orderByRaw("CASE WHEN status = 'in_progress' THEN 0 ELSE 1 END")
            ->orderByDesc('updated_at')
            ->limit(100)
            ->get()
            ->map(function (ExamSession $s) {
                $staleHeartbeat = $s->status === 'in_progress'
                    && $s->last_heartbeat_at
                    && $s->last_heartbeat_at->diffInSeconds(now()) > 90;

                $conn = $staleHeartbeat ? 'disconnected' : $s->connection_status;
                $needsReview = in_array($s->violation_status, ['warning_2', 'warning_3', 'escalated', 'terminated'], true)
                    || $s->tab_switch_count >= 3;

                return [
                    'id' => $s->id,
                    'user' => $s->user,
                    'exam' => $s->exam,
                    'status' => $s->status,
                    'started_at' => $s->started_at?->toIso8601String(),
                    'expires_at' => $s->expires_at?->toIso8601String(),
                    'remaining_seconds' => $s->status === 'in_progress' ? max(0, now()->diffInSeconds($s->expires_at, false)) : 0,
                    'connection_status' => $conn,
                    'tab_switch_count' => $s->tab_switch_count,
                    'fullscreen_exit_count' => $s->fullscreen_exit_count,
                    'warning_count' => $s->warning_count,
                    'violation_status' => $s->violation_status,
                    'last_autosave_at' => $s->last_autosave_at?->toIso8601String(),
                    'last_heartbeat_at' => $s->last_heartbeat_at?->toIso8601String(),
                    'answers_count' => $s->answers_count,
                    'device_info' => $s->device_info,
                    'browser_info' => $s->browser_info,
                    'needs_review' => $needsReview,
                ];
            });

        $recentEvents = ExamActivityLog::with(['user:id,name', 'exam:id,code,title'])
            ->where('event_type', '!=', 'heartbeat')
            ->orderByDesc('occurred_at')
            ->limit(30)
            ->get();

        return response()->json([
            'data' => [
                'sessions' => $sessions,
                'recent_events' => $recentEvents,
                'summary' => [
                    'active_count' => $sessions->where('status', 'in_progress')->count(),
                    'flagged_count' => $sessions->where('needs_review', true)->count(),
                    'disconnected_count' => $sessions->where('connection_status', 'disconnected')->count(),
                    'submitted_count' => $sessions->whereIn('status', ['submitted', 'auto_submitted', 'graded'])->count(),
                ],
                'technical_limitations' => config('seaqil.proctoring_defaults.technical_limitations'),
            ],
        ]);
    }

    public function adminAction(Request $request, int $sessionId): JsonResponse
    {
        $session = ExamSession::findOrFail($sessionId);
        $validated = $request->validate([
            'action' => ['required', 'in:escalate,terminate,clear_flag'],
            'reason' => ['nullable', 'string', 'max:500'],
        ]);

        if ($validated['action'] === 'terminate') {
            $session->update(['violation_status' => 'terminated']);
            $this->gradingService->finalizeSession($session, false, true);
        } elseif ($validated['action'] === 'escalate') {
            $session->update(['violation_status' => 'escalated']);
        } else {
            $session->update(['violation_status' => 'normal']);
        }

        ExamActivityLog::create([
            'exam_session_id' => $session->id,
            'user_id' => $session->user_id,
            'exam_id' => $session->exam_id,
            'event_type' => 'admin_' . $validated['action'],
            'severity' => $validated['action'] === 'terminate' ? 'critical' : 'warning',
            'metadata_json' => ['actor_id' => $request->user()->id, 'reason' => $validated['reason'] ?? null],
            'occurred_at' => now(),
        ]);

        AuditService::log($request->user(), 'monitoring.' . $validated['action'], 'ExamSession', $session->id, $validated['reason'] ?? 'Tindakan pengawasan ujian.');

        return response()->json(['message' => 'Tindakan pengawasan berhasil diterapkan.', 'data' => $session->fresh()]);
    }

    private function buildSessionPayload(ExamSession $session): array
    {
        $session->loadMissing(['exam.program', 'user:id,name,email,username', 'answers']);
        $orderSpec = collect($session->question_order_json ?? []);
        $qIds = $orderSpec->pluck('question_id')->all();

        $questionsMap = Question::with('options')->whereIn('id', $qIds)->get()->keyBy('id');
        $answersMap = $session->answers->keyBy('question_id');

        $orderedQuestions = $orderSpec->map(function ($spec, $index) use ($questionsMap, $answersMap) {
            $q = $questionsMap->get($spec['question_id']);
            if (!$q) return null;

            $optMap = $q->options->keyBy('id');
            $orderedOptions = collect($spec['option_order'] ?? [])
                ->map(fn ($id) => $optMap->get($id))
                ->filter()
                ->values();
            if ($orderedOptions->isEmpty()) {
                $orderedOptions = $q->options;
            }

            $ans = $answersMap->get($q->id);
            return [
                'number' => $index + 1,
                'id' => $q->id,
                'category' => $q->category,
                'question_type' => $q->question_type,
                'difficulty' => $q->difficulty,
                'weight' => $q->weight,
                'prompt' => $q->prompt,
                // Never leak is_correct or correct_answer_text to active examinee!
                'options' => $orderedOptions->map(fn ($o) => [
                    'id' => $o->id,
                    'option_label' => $o->option_label,
                    'option_text' => $o->option_text,
                ]),
                'saved_answer' => $ans ? [
                    'selected_option_id' => $ans->selected_option_id,
                    'answer_text' => $ans->answer_text,
                    'file_path' => $ans->file_path,
                    'is_flagged' => (bool) $ans->is_flagged,
                    'saved_at' => $ans->saved_at?->toIso8601String(),
                ] : null,
            ];
        })->filter()->values();

        return [
            'id' => $session->id,
            'exam_id' => $session->exam_id,
            'exam' => [
                'id' => $session->exam->id,
                'code' => $session->exam->code,
                'title' => $session->exam->title,
                'instructions' => $session->exam->instructions,
                'duration_minutes' => $session->exam->duration_minutes,
                'passing_grade' => $session->exam->passing_grade,
                'proctoring_policy' => array_merge(
                    config('seaqil.proctoring_defaults', []),
                    $session->exam->proctoring_policy_json ?? []
                ),
            ],
            'participant' => $session->user,
            'attempt_number' => $session->attempt_number,
            'status' => $session->status,
            'started_at' => $session->started_at?->toIso8601String(),
            'expires_at' => $session->expires_at?->toIso8601String(),
            'server_time' => now()->toIso8601String(),
            'remaining_seconds' => $session->status === 'in_progress'
                ? max(0, now()->diffInSeconds($session->expires_at, false))
                : 0,
            'last_autosave_at' => $session->last_autosave_at?->toIso8601String(),
            'warning_count' => $session->warning_count,
            'max_violations' => (int) ($session->exam->proctoring_policy_json['max_violations'] ?? config('seaqil.proctoring_defaults.max_violations', 3)),
            'tab_switch_count' => $session->tab_switch_count,
            'fullscreen_exit_count' => $session->fullscreen_exit_count,
            'violation_status' => $session->violation_status,
            'objective_score' => $session->objective_score,
            'total_score' => $session->total_score,
            'passed' => $session->passed,
            'questions' => $orderedQuestions,
        ];
    }
}
