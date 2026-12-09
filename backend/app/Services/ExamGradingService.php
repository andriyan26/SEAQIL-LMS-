<?php

namespace App\Services;

use App\Models\Assessment;
use App\Models\AssessmentRubric;
use App\Models\AssessorAssignment;
use App\Models\ExamActivityLog;
use App\Models\ExamAnswer;
use App\Models\ExamSession;
use App\Models\Question;
use App\Models\Role;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class ExamGradingService
{
    /**
     * Idempotently finalizes an exam session (manual submit, auto-submit on timeout, or terminated).
     * Automatically scores objective items and dispatches assessment task to assigned Assessor.
     */
    public function finalizeSession(ExamSession $session, bool $isAutoSubmit = false, bool $isTerminated = false): ExamSession
    {
        return DB::transaction(function () use ($session, $isAutoSubmit, $isTerminated) {
            $locked = ExamSession::with(['exam.questions.options', 'answers', 'user'])
                ->lockForUpdate()
                ->findOrFail($session->id);

            if (in_array($locked->status, ['submitted', 'auto_submitted', 'terminated', 'graded'], true)) {
                return $locked; // Idempotent safeguard
            }

            $exam = $locked->exam;
            $orderSpec = collect($locked->question_order_json ?? []);
            $qIds = $orderSpec->pluck('question_id')->all();
            $questions = Question::with('options')
                ->whereIn('id', $qIds)
                ->get()
                ->keyBy('id');

            $answersByQuestion = $locked->answers->keyBy('question_id');
            $totalWeight = max(1.0, (float) $questions->sum('weight'));
            $earnedObjective = 0.0;
            $hasSubjective = false;

            foreach ($questions as $qId => $question) {
                /** @var ExamAnswer|null $ans */
                $ans = $answersByQuestion->get($qId);
                if (in_array($question->question_type, ['essay', 'file_upload'], true)) {
                    $hasSubjective = true;
                    continue;
                }

                if (!$ans) {
                    continue;
                }

                $isCorrect = false;
                if (in_array($question->question_type, ['multiple_choice', 'true_false'], true)) {
                    $correctOpt = $question->options->firstWhere('is_correct', true);
                    $isCorrect = $correctOpt && $ans->selected_option_id === $correctOpt->id;
                } elseif ($question->question_type === 'short_answer') {
                    $expected = strtolower(trim((string) $question->correct_answer_text));
                    $given = strtolower(trim((string) $ans->answer_text));
                    $isCorrect = $expected !== '' && $given === $expected;
                }

                $score = $isCorrect ? (float) $question->weight : 0.0;
                $earnedObjective += $score;

                $ans->update([
                    'is_correct' => $isCorrect,
                    'auto_score' => $score,
                ]);
            }

            $objectivePercent = $isTerminated ? 0.0 : round(($earnedObjective / $totalWeight) * 100, 2);
            $finalStatus = $isTerminated
                ? 'terminated'
                : ($isAutoSubmit ? 'auto_submitted' : ($hasSubjective ? 'submitted' : 'graded'));

            $locked->update([
                'status' => $finalStatus,
                'violation_status' => $isTerminated ? 'terminated' : $locked->violation_status,
                'submitted_at' => now(),
                'objective_score' => $objectivePercent,
                'manual_score' => $isTerminated ? 0.0 : $locked->manual_score,
                'total_score' => $objectivePercent,
                'passed' => $isTerminated ? false : (!$hasSubjective ? ($objectivePercent >= (float) $exam->passing_grade) : null),
            ]);

            ExamActivityLog::create([
                'exam_session_id' => $locked->id,
                'user_id' => $locked->user_id,
                'exam_id' => $locked->exam_id,
                'event_type' => $isTerminated ? 'terminated' : ($isAutoSubmit ? 'auto_submitted' : 'session_submitted'),
                'severity' => $isTerminated ? 'critical' : 'info',
                'metadata_json' => [
                    'objective_score' => $objectivePercent,
                    'has_subjective' => $hasSubjective,
                ],
                'occurred_at' => now(),
            ]);

            // Create or update Assessment task for the assigned Assessor
            $assessorId = AssessorAssignment::where('asesi_id', $locked->user_id)
                ->where('program_id', $exam->program_id)
                ->value('assessor_id');

            if (!$assessorId && $exam->class_id) {
                $assessorId = $exam->learningClass?->assessor_id;
            }
            if (!$assessorId) {
                $asesorRoleId = Role::where('code', 'ASESOR')->value('id');
                $assessorId = User::where('role_id', $asesorRoleId)->value('id');
            }

            if ($assessorId) {
                $rubricId = AssessmentRubric::where('program_id', $exam->program_id)->value('id');
                Assessment::updateOrCreate(
                    ['exam_session_id' => $locked->id],
                    [
                        'program_id' => $exam->program_id,
                        'exam_id' => $exam->id,
                        'rubric_id' => $rubricId,
                        'asesi_id' => $locked->user_id,
                        'assessor_id' => $assessorId,
                        'status' => $isTerminated ? 'graded' : ($hasSubjective ? 'pending' : 'in_progress'),
                        'objective_score' => $objectivePercent,
                        'manual_score' => 0,
                        'final_score' => $objectivePercent,
                        'recommendation' => $isTerminated ? 'not_yet_competent' : null,
                        'assessor_notes' => $isTerminated ? 'Sesi ujian dihentikan otomatis dan dinyatakan GAGAL karena melanggar batas maksimal pindah halaman/tab (>3x).' : null,
                        'submitted_at' => now(),
                    ]
                );

                NotificationService::notify(
                    $assessorId,
                    'exam_result',
                    $isTerminated ? 'Sesi Ujian Dihentikan (Pelanggaran)' : 'Tugas Penilaian Ujian Baru',
                    $isTerminated
                        ? "{$locked->user->name} pada {$exam->title} dihentikan otomatis (GAGAL) akibat melanggar batas perpindahan halaman."
                        : "{$locked->user->name} telah menyelesaikan {$exam->title} dan siap dinilai.",
                    '/asesor'
                );
            }

            NotificationService::notify(
                $locked->user_id,
                'exam_result',
                $isTerminated ? 'Ujian Dihentikan Otomatis — GAGAL' : 'Ujian Berhasil Dikumpulkan',
                $isTerminated
                    ? "Sesi ujian {$exam->title} dihentikan otomatis dan dinyatakan GAGAL karena Anda melebihi batas maksimal 3x pelanggaran pindah halaman/tab."
                    : "Jawaban Anda untuk {$exam->title} telah tersimpan. Skor objektif awal: {$objectivePercent}.",
                '/asesi/exams'
            );

            return $locked->fresh(['exam', 'answers']);
        });
    }
}
