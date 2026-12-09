<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AssessorAssignment;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\LearningClass;
use App\Models\LearningProgram;
use App\Models\LearningProgress;
use App\Models\LessonProgress;
use App\Services\AuditService;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class ProgramController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = LearningProgram::withCount(['courses', 'classes', 'enrollments', 'exams'])
            ->with(['courses' => fn ($q) => $q->withCount('modules')]);

        if ($user->isAsesi()) {
            $enrolledIds = Enrollment::where('user_id', $user->id)->pluck('program_id');
            if ($request->boolean('my_only', false)) {
                $query->whereIn('id', $enrolledIds);
            } else {
                $query->where(function ($q) use ($enrolledIds) {
                    $q->where('status', 'published')->orWhereIn('id', $enrolledIds);
                });
            }
        } elseif ($user->isAsesor()) {
            $assignedProgramIds = AssessorAssignment::where('assessor_id', $user->id)
                ->pluck('program_id')
                ->merge(LearningClass::where('assessor_id', $user->id)->pluck('program_id'))
                ->unique();
            $query->whereIn('id', $assignedProgramIds);
        }

        if ($search = $request->string('search')->trim()->toString()) {
            $query->where(function ($q) use ($search) {
                $q->where('title', 'like', "%{$search}%")
                    ->orWhere('code', 'like', "%{$search}%")
                    ->orWhere('language', 'like', "%{$search}%");
            });
        }

        if ($status = $request->string('status')->trim()->toString()) {
            $query->where('status', $status);
        }

        $programs = $query->orderByDesc('created_at')->get();

        // Attach learner enrollment progress when Asesi
        if ($user->isAsesi()) {
            $enrollMap = Enrollment::where('user_id', $user->id)->get()->keyBy('program_id');
            $programs->transform(function ($p) use ($enrollMap) {
                $en = $enrollMap->get($p->id);
                $p->setAttribute('is_enrolled', (bool) $en);
                $p->setAttribute('my_progress_percent', $en ? (float) $en->progress_percent : 0);
                $p->setAttribute('enrollment_status', $en?->status);
                return $p;
            });
        }

        return response()->json(['data' => $programs]);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $program = LearningProgram::with([
            'courses.modules.lessons.resources',
            'courses.assignments',
            'classes.assessor',
            'exams',
        ])->findOrFail($id);

        if ($user->isAsesi()) {
            $lessonIds = $program->courses
                ->flatMap(fn ($c) => $c->modules)
                ->flatMap(fn ($m) => $m->lessons)
                ->pluck('id');
            $lessonProgress = LessonProgress::where('user_id', $user->id)
                ->whereIn('lesson_id', $lessonIds)
                ->get()
                ->keyBy('lesson_id');

            foreach ($program->courses as $course) {
                foreach ($course->modules as $module) {
                    foreach ($module->lessons as $lesson) {
                        $lp = $lessonProgress->get($lesson->id);
                        $lesson->setAttribute('my_status', $lp?->status ?? 'not_started');
                        $lesson->setAttribute('my_progress_percent', $lp ? (float) $lp->progress_percent : 0);
                    }
                }
            }

            $enrollment = Enrollment::where('user_id', $user->id)->where('program_id', $program->id)->first();
            $program->setAttribute('my_enrollment', $enrollment);
        }

        return response()->json(['data' => $program]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:40', 'unique:learning_programs,code'],
            'title' => ['required', 'string', 'max:200'],
            'description' => ['nullable', 'string'],
            'language' => ['required', 'string', 'max:60'],
            'level' => ['required', 'string', 'max:40'],
            'category' => ['nullable', 'string', 'max:80'],
            'status' => ['sometimes', 'in:draft,published,archived'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date'],
            'passing_score' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'require_validation' => ['sometimes', 'boolean'],
            'validation_policy_json' => ['nullable', 'array'],
        ]);

        $program = LearningProgram::create(array_merge($validated, [
            'slug' => Str::slug($validated['title']) . '-' . strtolower($validated['code']),
            'created_by' => $request->user()->id,
        ]));

        AuditService::log($request->user(), 'program.created', 'LearningProgram', $program->id, "Membuat program {$program->title}.");

        return response()->json(['message' => 'Program pembelajaran berhasil dibuat.', 'data' => $program], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $program = LearningProgram::findOrFail($id);
        $validated = $request->validate([
            'title' => ['sometimes', 'string', 'max:200'],
            'description' => ['nullable', 'string'],
            'language' => ['sometimes', 'string', 'max:60'],
            'level' => ['sometimes', 'string', 'max:40'],
            'category' => ['sometimes', 'string', 'max:80'],
            'status' => ['sometimes', 'in:draft,published,archived'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date'],
            'passing_score' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'require_validation' => ['sometimes', 'boolean'],
            'validation_policy_json' => ['nullable', 'array'],
        ]);

        $program->update($validated);
        AuditService::log($request->user(), 'program.updated', 'LearningProgram', $program->id, "Memperbarui program {$program->title}.");

        return response()->json(['message' => 'Program berhasil diperbarui.', 'data' => $program->fresh()]);
    }

    public function storeCourse(Request $request, int $programId): JsonResponse
    {
        $program = LearningProgram::findOrFail($programId);
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:40', 'unique:courses,code'],
            'title' => ['required', 'string', 'max:200'],
            'description' => ['nullable', 'string'],
            'order_index' => ['sometimes', 'integer', 'min:1'],
            'estimated_hours' => ['sometimes', 'integer', 'min:1'],
            'status' => ['sometimes', 'in:draft,published,archived'],
        ]);

        $course = Course::create(array_merge($validated, [
            'program_id' => $program->id,
            'slug' => Str::slug($validated['title']) . '-' . strtolower($validated['code']),
            'created_by' => $request->user()->id,
        ]));

        AuditService::log($request->user(), 'course.created', 'Course', $course->id, "Menambahkan kursus {$course->title}.");
        return response()->json(['message' => 'Kursus berhasil ditambahkan.', 'data' => $course], 201);
    }

    public function storeClass(Request $request, int $programId): JsonResponse
    {
        $program = LearningProgram::findOrFail($programId);
        $validated = $request->validate([
            'course_id' => ['nullable', 'exists:courses,id'],
            'code' => ['required', 'string', 'max:40', 'unique:classes,code'],
            'name' => ['required', 'string', 'max:180'],
            'schedule_info' => ['nullable', 'string', 'max:255'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date'],
            'capacity' => ['sometimes', 'integer', 'min:1'],
            'assessor_id' => ['nullable', 'exists:users,id'],
        ]);

        $class = LearningClass::create(array_merge($validated, [
            'program_id' => $program->id,
            'status' => 'active',
        ]));

        AuditService::log($request->user(), 'class.created', 'LearningClass', $class->id, "Membuat kelas {$class->name}.");
        return response()->json(['message' => 'Kelas berhasil dibuat.', 'data' => $class->load('assessor')], 201);
    }

    public function enroll(Request $request, int $programId): JsonResponse
    {
        $program = LearningProgram::findOrFail($programId);
        $actor = $request->user();

        $validated = $request->validate([
            'user_id' => ['nullable', 'exists:users,id'],
            'class_id' => ['nullable', 'exists:classes,id'],
            'assessor_id' => ['nullable', 'exists:users,id'],
        ]);

        $targetUserId = $actor->isAdmin() && !empty($validated['user_id'])
            ? (int) $validated['user_id']
            : $actor->id;

        $enrollment = Enrollment::updateOrCreate(
            ['user_id' => $targetUserId, 'program_id' => $program->id],
            [
                'class_id' => $validated['class_id'] ?? null,
                'status' => 'active',
                'enrolled_at' => now(),
            ]
        );

        // Assign assessor if provided or via class
        $assessorId = $validated['assessor_id'] ?? null;
        if (!$assessorId && !empty($validated['class_id'])) {
            $assessorId = LearningClass::where('id', $validated['class_id'])->value('assessor_id');
        }
        if ($assessorId) {
            AssessorAssignment::updateOrCreate(
                ['assessor_id' => $assessorId, 'asesi_id' => $targetUserId, 'program_id' => $program->id],
                ['class_id' => $validated['class_id'] ?? null, 'assigned_by' => $actor->id, 'status' => 'active']
            );
        }

        NotificationService::notify(
            $targetUserId,
            'enrollment',
            'Pendaftaran Program Berhasil',
            "Anda telah terdaftar pada program {$program->title}.",
            "/asesi/programs/{$program->id}"
        );

        AuditService::log($actor, 'enrollment.created', 'Enrollment', $enrollment->id, "Mendaftarkan user #{$targetUserId} ke program {$program->code}.");

        return response()->json(['message' => 'Pendaftaran peserta berhasil.', 'data' => $enrollment], 201);
    }

    public function learnerProgressOverview(int $programId): JsonResponse
    {
        $enrollments = Enrollment::with(['user.profile', 'learningClass'])
            ->where('program_id', $programId)
            ->orderByDesc('progress_percent')
            ->get();

        $courseProgress = LearningProgress::where('program_id', $programId)
            ->get()
            ->groupBy('user_id');

        return response()->json([
            'data' => $enrollments->map(fn ($e) => [
                'enrollment' => $e,
                'courses' => $courseProgress->get($e->user_id, collect())->values(),
            ]),
        ]);
    }
}
