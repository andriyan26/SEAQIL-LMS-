<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AppNotification;
use App\Models\Assessment;
use App\Models\AssessorAssignment;
use App\Models\AuditLog;
use App\Models\Certificate;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Exam;
use App\Models\ExamSession;
use App\Models\LearningClass;
use App\Models\LearningProgram;
use App\Models\LoginLog;
use App\Models\User;
use App\Models\ValidationRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function admin(Request $request): JsonResponse
    {
        $programId = $request->integer('program_id') ?: null;
        $classId = $request->integer('class_id') ?: null;
        $statusFilter = $request->string('status')->trim()->toString() ?: null;
        $days = max(7, min(90, (int) $request->integer('period_days', 30)));
        $since = now()->subDays($days);

        $enrollQuery = Enrollment::query();
        $examQuery = Exam::query();
        $sessionQuery = ExamSession::query();
        $valQuery = ValidationRequest::query();

        if ($programId) {
            $enrollQuery->where('program_id', $programId);
            $examQuery->where('program_id', $programId);
            $sessionQuery->whereHas('exam', fn ($e) => $e->where('program_id', $programId));
            $valQuery->where('program_id', $programId);
        }
        if ($classId) {
            $enrollQuery->where('class_id', $classId);
            $examQuery->where('class_id', $classId);
        }
        if ($statusFilter) {
            $valQuery->where('status', $statusFilter);
        }

        // All 13 required Admin KPI metrics (Section 5)
        $stats = [
            'total_users' => User::count(),
            'total_assessors' => User::whereHas('role', fn ($r) => $r->where('code', 'ASESOR'))->count(),
            'total_learners' => User::whereHas('role', fn ($r) => $r->where('code', 'ASESI'))->count(),
            'total_programs' => LearningProgram::count(),
            'total_courses' => $programId ? Course::where('program_id', $programId)->count() : Course::count(),
            'total_classes' => $programId ? LearningClass::where('program_id', $programId)->count() : LearningClass::count(),
            'total_exams' => (clone $examQuery)->count(),
            'ongoing_exams' => (clone $sessionQuery)->where('status', 'in_progress')->count(),
            'completed_exam_participants' => (clone $sessionQuery)->whereIn('status', ['submitted', 'auto_submitted', 'graded'])->distinct('user_id')->count('user_id'),
            'total_validations' => (clone $valQuery)->count(),
            'pending_validations' => (clone $valQuery)->whereIn('status', ['pending', 'in_review'])->count(),
            'approved_validations' => (clone $valQuery)->where('status', 'approved')->count(),
            'revision_validations' => (clone $valQuery)->where('status', 'revision_required')->count(),
            'total_certificates' => Certificate::count(),
        ];

        // Chart 1: Perkembangan Pembelajaran per Program
        $learningChart = LearningProgram::withCount('enrollments')
            ->withAvg('enrollments', 'progress_percent')
            ->when($programId, fn ($q) => $q->where('id', $programId))
            ->get()
            ->map(fn ($p) => [
                'label' => $p->code,
                'title' => $p->title,
                'enrollments' => $p->enrollments_count,
                'avg_progress' => round((float) ($p->enrollments_avg_progress_percent ?? 0), 1),
            ]);

        // Chart 2: Hasil Ujian per Ujian
        $examChart = (clone $examQuery)
            ->withCount(['sessions as completed_count' => fn ($q) => $q->whereIn('status', ['submitted', 'auto_submitted', 'graded'])])
            ->withAvg(['sessions as avg_score' => fn ($q) => $q->whereIn('status', ['submitted', 'auto_submitted', 'graded'])], 'total_score')
            ->limit(8)
            ->get()
            ->map(fn ($e) => [
                'label' => $e->code,
                'title' => $e->title,
                'avg_score' => round((float) ($e->avg_score ?? 0), 1),
                'passing_grade' => (float) $e->passing_grade,
                'participants' => $e->completed_count,
            ]);

        // Chart 3: Aktivitas Pengguna (7 hari terakhir)
        $activityChart = [];
        for ($i = 6; $i >= 0; $i--) {
            $day = now()->subDays($i);
            $dateStr = $day->toDateString();
            $activityChart[] = [
                'date' => $day->format('d M'),
                'logins' => LoginLog::whereDate('logged_in_at', $dateStr)->where('status', 'success')->count(),
                'actions' => AuditLog::whereDate('created_at', $dateStr)->count(),
            ];
        }

        // Chart 4: Distribusi Validasi
        $validationChart = [
            ['status' => 'Pending', 'key' => 'pending', 'count' => ValidationRequest::where('status', 'pending')->count()],
            ['status' => 'In Review', 'key' => 'in_review', 'count' => ValidationRequest::where('status', 'in_review')->count()],
            ['status' => 'Approved', 'key' => 'approved', 'count' => ValidationRequest::where('status', 'approved')->count()],
            ['status' => 'Perlu Revisi', 'key' => 'revision_required', 'count' => ValidationRequest::where('status', 'revision_required')->count()],
            ['status' => 'Rejected', 'key' => 'rejected', 'count' => ValidationRequest::where('status', 'rejected')->count()],
        ];

        $recentActivities = AuditLog::with('user:id,name,email')
            ->where('created_at', '>=', $since)
            ->orderByDesc('created_at')
            ->limit(12)
            ->get();

        $liveMonitoring = ExamSession::with(['user:id,name', 'exam:id,code,title'])
            ->where('status', 'in_progress')
            ->orderByDesc('started_at')
            ->limit(8)
            ->get()
            ->map(fn ($s) => [
                'id' => $s->id,
                'participant' => $s->user?->name,
                'exam_title' => $s->exam?->title,
                'remaining_seconds' => max(0, now()->diffInSeconds($s->expires_at, false)),
                'connection_status' => $s->connection_status,
                'tab_switch_count' => $s->tab_switch_count,
                'violation_status' => $s->violation_status,
            ]);

        $notifications = AppNotification::where('user_id', $request->user()->id)
            ->orderByDesc('created_at')
            ->limit(8)
            ->get();

        return response()->json([
            'data' => [
                'stats' => $stats,
                'charts' => [
                    'learning_progress' => $learningChart,
                    'exam_results' => $examChart,
                    'user_activity' => $activityChart,
                    'validation_status' => $validationChart,
                ],
                'recent_activities' => $recentActivities,
                'live_monitoring' => $liveMonitoring,
                'notifications' => $notifications,
                'filters' => [
                    'programs' => LearningProgram::select('id', 'code', 'title')->get(),
                    'classes' => LearningClass::select('id', 'program_id', 'code', 'name')->get(),
                ],
            ],
        ]);
    }

    public function asesor(Request $request): JsonResponse
    {
        $user = $request->user();
        $assignments = AssessorAssignment::with(['asesi.profile', 'program:id,code,title', 'learningClass:id,code,name'])
            ->where('assessor_id', $user->id)
            ->get();

        $assessments = Assessment::with([
            'program:id,code,title',
            'exam:id,code,title',
            'examSession:id,status,total_score,violation_status,warning_count,submitted_at',
            'asesi:id,name,email',
        ])
            ->where('assessor_id', $user->id)
            ->orderByDesc('updated_at')
            ->get();

        return response()->json([
            'data' => [
                'stats' => [
                    'assigned_participants' => $assignments->unique('asesi_id')->count(),
                    'assigned_programs' => $assignments->unique('program_id')->count(),
                    'pending_assessments' => $assessments->whereIn('status', ['pending', 'in_progress'])->count(),
                    'submitted_for_validation' => $assessments->where('status', 'submitted_for_validation')->count(),
                    'approved_assessments' => $assessments->where('status', 'approved')->count(),
                    'revision_required' => $assessments->where('status', 'revision_required')->count(),
                ],
                'tasks' => $assessments,
                'participants' => $assignments,
                'notifications' => AppNotification::where('user_id', $user->id)->orderByDesc('created_at')->limit(8)->get(),
            ],
        ]);
    }

    public function asesi(Request $request): JsonResponse
    {
        $user = $request->user();
        $enrollments = Enrollment::with([
            'program.courses.modules',
            'learningClass.assessor:id,name,email',
        ])
            ->where('user_id', $user->id)
            ->orderByDesc('updated_at')
            ->get();

        $programIds = $enrollments->pluck('program_id');
        $availableExams = Exam::with('program:id,code,title')
            ->whereIn('program_id', $programIds)
            ->whereIn('status', ['published', 'ongoing'])
            ->orderBy('start_time')
            ->get();

        $mySessions = ExamSession::with('exam:id,code,title,passing_grade,publish_results')
            ->where('user_id', $user->id)
            ->orderByDesc('started_at')
            ->get();

        $certificates = Certificate::with('program:id,code,title')
            ->where('user_id', $user->id)
            ->get();

        $validations = ValidationRequest::with('program:id,code,title')
            ->where('asesi_id', $user->id)
            ->orderByDesc('submitted_at')
            ->limit(6)
            ->get();

        $avgProgress = round((float) ($enrollments->avg('progress_percent') ?? 0), 1);
        $avgScore = round((float) ($mySessions->whereIn('status', ['submitted', 'auto_submitted', 'graded'])->avg('total_score') ?? 0), 1);

        return response()->json([
            'data' => [
                'stats' => [
                    'enrolled_programs' => $enrollments->count(),
                    'completed_programs' => $enrollments->where('status', 'completed')->count(),
                    'average_progress' => $avgProgress,
                    'available_exams' => $availableExams->count(),
                    'completed_exams' => $mySessions->whereIn('status', ['submitted', 'auto_submitted', 'graded'])->count(),
                    'average_exam_score' => $avgScore,
                    'certificates_earned' => $certificates->count(),
                    'active_exam_session' => $mySessions->firstWhere('status', 'in_progress'),
                ],
                'enrollments' => $enrollments,
                'available_exams' => $availableExams,
                'recent_sessions' => $mySessions->take(6)->values(),
                'certificates' => $certificates,
                'validations' => $validations,
                'notifications' => AppNotification::where('user_id', $user->id)->orderByDesc('created_at')->limit(8)->get(),
            ],
        ]);
    }
}
