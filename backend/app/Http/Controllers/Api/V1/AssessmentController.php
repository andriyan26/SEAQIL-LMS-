<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Assessment;
use App\Models\AssessmentRubric;
use App\Models\AssessmentScore;
use App\Models\AssessorAssignment;
use App\Models\ExamAnswer;
use App\Models\Submission;
use App\Models\ValidationLog;
use App\Models\ValidationRequest;
use App\Services\AuditService;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AssessmentController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Assessment::with([
            'program:id,code,title',
            'exam:id,code,title,passing_grade',
            'examSession:id,status,total_score,objective_score,manual_score,violation_status,warning_count,submitted_at',
            'asesi:id,name,email,username',
            'assessor:id,name,email',
            'rubric',
            'scores',
        ]);

        // Strict ownership enforcement: Assessor ONLY accesses assigned tasks
        if ($user->isAsesor()) {
            $query->where('assessor_id', $user->id);
        } elseif ($user->isAsesi()) {
            $query->where('asesi_id', $user->id);
        }

        if ($status = $request->string('status')->trim()->toString()) {
            $query->where('status', $status);
        }
        if ($programId = $request->integer('program_id')) {
            $query->where('program_id', $programId);
        }

        return response()->json(['data' => $query->orderByDesc('updated_at')->get()]);
    }

    public function assignedParticipants(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = AssessorAssignment::with([
            'asesi.profile',
            'program:id,code,title,language',
            'learningClass:id,code,name',
        ]);

        if ($user->isAsesor()) {
            $query->where('assessor_id', $user->id);
        }

        return response()->json(['data' => $query->orderByDesc('assigned_at')->get()]);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $assessment = Assessment::with([
            'program',
            'exam',
            'examSession.answers.question.options',
            'examSession.activityLogs',
            'submission.assignment',
            'asesi.profile',
            'assessor:id,name,email',
            'rubric',
            'scores',
        ])->findOrFail($id);

        $actor = $request->user();
        if ($actor->isAsesor() && $assessment->assessor_id !== $actor->id) {
            return response()->json(['message' => 'Akses ditolak. Peserta ini bukan bagian dari penugasan Anda.'], 403);
        }
        if ($actor->isAsesi() && $assessment->asesi_id !== $actor->id) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        return response()->json(['data' => $assessment]);
    }

    public function rubrics(Request $request): JsonResponse
    {
        $query = AssessmentRubric::with('program:id,code,title');
        if ($programId = $request->integer('program_id')) {
            $query->where('program_id', $programId);
        }
        return response()->json(['data' => $query->get()]);
    }

    public function grade(Request $request, int $id): JsonResponse
    {
        $assessment = Assessment::with(['examSession.answers.question', 'exam', 'program', 'asesi'])
            ->findOrFail($id);

        $actor = $request->user();
        if ($actor->isAsesor() && $assessment->assessor_id !== $actor->id) {
            return response()->json(['message' => 'Anda hanya dapat menilai peserta yang ditugaskan kepada Anda.'], 403);
        }

        $validated = $request->validate([
            'answer_grades' => ['nullable', 'array'],
            'answer_grades.*.answer_id' => ['required_with:answer_grades', 'integer', 'exists:exam_answers,id'],
            'answer_grades.*.manual_score' => ['required_with:answer_grades', 'numeric', 'min:0', 'max:100'],
            'answer_grades.*.assessor_comment' => ['nullable', 'string', 'max:1000'],
            'rubric_scores' => ['nullable', 'array'],
            'rubric_scores.*.criterion_key' => ['required_with:rubric_scores', 'string', 'max:80'],
            'rubric_scores.*.criterion_label' => ['required_with:rubric_scores', 'string', 'max:180'],
            'rubric_scores.*.max_score' => ['required_with:rubric_scores', 'numeric', 'min:1'],
            'rubric_scores.*.score' => ['required_with:rubric_scores', 'numeric', 'min:0'],
            'rubric_scores.*.notes' => ['nullable', 'string', 'max:500'],
            'manual_score' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'recommendation' => ['required', 'in:competent,not_yet_competent,needs_review'],
            'feedback_for_learner' => ['required', 'string', 'max:3000'],
            'assessor_notes' => ['nullable', 'string', 'max:3000'],
            'submit_for_validation' => ['sometimes', 'boolean'],
        ]);

        $submitForValidation = (bool) ($validated['submit_for_validation'] ?? true);

        $updated = DB::transaction(function () use ($assessment, $validated, $actor, $submitForValidation) {
            // Save manual essay / file answer scores
            $manualPoints = 0.0;
            $manualWeightTotal = 0.0;

            if (!empty($validated['answer_grades'])) {
                foreach ($validated['answer_grades'] as $ag) {
                    $ans = ExamAnswer::with('question')->find($ag['answer_id']);
                    if ($ans && $ans->exam_session_id === $assessment->exam_session_id) {
                        $ans->update([
                            'manual_score' => $ag['manual_score'],
                            'assessor_comment' => $ag['assessor_comment'] ?? null,
                        ]);
                        $manualPoints += (float) $ag['manual_score'];
                        $manualWeightTotal += max(1.0, (float) ($ans->question?->weight ?? 20));
                    }
                }
            }

            // Save rubric criterion scores
            $rubricSum = 0.0;
            $rubricMax = 0.0;
            if (!empty($validated['rubric_scores'])) {
                foreach ($validated['rubric_scores'] as $rs) {
                    AssessmentScore::updateOrCreate(
                        [
                            'assessment_id' => $assessment->id,
                            'criterion_key' => $rs['criterion_key'],
                        ],
                        [
                            'criterion_label' => $rs['criterion_label'],
                            'max_score' => $rs['max_score'],
                            'score' => min($rs['score'], $rs['max_score']),
                            'notes' => $rs['notes'] ?? null,
                        ]
                    );
                    $rubricSum += min((float) $rs['score'], (float) $rs['max_score']);
                    $rubricMax += (float) $rs['max_score'];
                }
            }

            $computedManual = $validated['manual_score'] ?? ($rubricMax > 0
                ? round(($rubricSum / $rubricMax) * 100, 2)
                : ($manualWeightTotal > 0 ? round(($manualPoints / $manualWeightTotal) * 100, 2) : (float) $assessment->manual_score));

            $objScore = (float) $assessment->objective_score;
            $finalScore = $objScore > 0 && $computedManual > 0
                ? round(($objScore * 0.5) + ($computedManual * 0.5), 2)
                : round(max($objScore, $computedManual), 2);

            $newStatus = $submitForValidation ? 'submitted_for_validation' : 'in_progress';

            $assessment->update([
                'manual_score' => $computedManual,
                'final_score' => $finalScore,
                'recommendation' => $validated['recommendation'],
                'feedback_for_learner' => $validated['feedback_for_learner'],
                'assessor_notes' => $validated['assessor_notes'] ?? null,
                'status' => $newStatus,
                'graded_at' => now(),
            ]);

            if ($assessment->examSession) {
                $passing = (float) ($assessment->exam?->passing_grade ?? 75);
                $assessment->examSession->update([
                    'manual_score' => $computedManual,
                    'total_score' => $finalScore,
                    'passed' => $finalScore >= $passing,
                    'status' => 'graded',
                ]);
            }

            if ($submitForValidation) {
                $valReq = ValidationRequest::updateOrCreate(
                    [
                        'target_type' => 'assessment',
                        'target_id' => $assessment->id,
                    ],
                    [
                        'program_id' => $assessment->program_id,
                        'asesi_id' => $assessment->asesi_id,
                        'assessor_id' => $assessment->assessor_id,
                        'title' => "Validasi Asesmen: {$assessment->asesi->name} — {$assessment->program->title}",
                        'summary' => "Nilai akhir {$finalScore} ({$validated['recommendation']}). Dinilai oleh {$actor->name}.",
                        'status' => 'pending',
                        'priority' => $validated['recommendation'] === 'needs_review' ? 'high' : 'normal',
                        'submitted_by' => $actor->id,
                        'submitted_at' => now(),
                        'payload_snapshot_json' => [
                            'objective_score' => $objScore,
                            'manual_score' => $computedManual,
                            'final_score' => $finalScore,
                            'recommendation' => $validated['recommendation'],
                            'feedback_for_learner' => $validated['feedback_for_learner'],
                            'assessor_notes' => $validated['assessor_notes'] ?? null,
                        ],
                    ]
                );

                ValidationLog::create([
                    'validation_request_id' => $valReq->id,
                    'actor_id' => $actor->id,
                    'previous_status' => null,
                    'new_status' => 'pending',
                    'notes' => 'Hasil asesmen diajukan oleh Asesor untuk validasi resmi.',
                ]);
            }

            return $assessment->fresh(['scores', 'examSession']);
        });

        NotificationService::notify(
            $assessment->asesi_id,
            'exam_result',
            'Penilaian Asesor Tersedia',
            "Asesor telah menyelesaikan penilaian Anda pada {$assessment->program->title}. Status saat ini: " . ($submitForValidation ? 'Menunggu Validasi' : 'Dalam Proses') . '.',
            '/asesi/exams'
        );

        AuditService::log($actor, 'assessment.graded', 'Assessment', $assessment->id, "Menilai asesmen #{$assessment->id} (skor akhir: {$updated->final_score}).");

        return response()->json([
            'message' => $submitForValidation
                ? 'Penilaian berhasil disimpan dan diajukan ke Validation Center.'
                : 'Draf penilaian berhasil disimpan.',
            'data' => $updated,
        ]);
    }

    public function gradeSubmission(Request $request, int $submissionId): JsonResponse
    {
        $submission = Submission::with('assignment.course')->findOrFail($submissionId);
        $validated = $request->validate([
            'score' => ['required', 'numeric', 'min:0', 'max:100'],
            'feedback' => ['required', 'string', 'max:2000'],
            'status' => ['sometimes', 'in:graded,revision_required'],
        ]);

        $submission->update([
            'score' => $validated['score'],
            'feedback' => $validated['feedback'],
            'graded_by' => $request->user()->id,
            'graded_at' => now(),
            'status' => $validated['status'] ?? 'graded',
        ]);

        NotificationService::notify(
            $submission->user_id,
            $submission->status === 'revision_required' ? 'revision' : 'assignment',
            'Tugas Telah Dinilai',
            "Tugas \"{$submission->assignment->title}\" memperoleh nilai {$submission->score}.",
            '/asesi/assignments'
        );

        return response()->json(['message' => 'Penilaian tugas disimpan.', 'data' => $submission->fresh()]);
    }
}
