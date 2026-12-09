<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Assignment;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\LearningProgress;
use App\Models\LearningResource;
use App\Models\Lesson;
use App\Models\LessonProgress;
use App\Models\Module;
use App\Models\Submission;
use App\Models\ValidationRequest;
use App\Services\AuditService;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class ModuleLessonController extends Controller
{
    public function storeModule(Request $request, int $courseId): JsonResponse
    {
        $course = Course::findOrFail($courseId);
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'description' => ['nullable', 'string'],
            'order_index' => ['sometimes', 'integer', 'min:1'],
            'is_published' => ['sometimes', 'boolean'],
            'unlock_rule' => ['sometimes', 'in:open,sequential'],
        ]);

        $module = Module::create(array_merge($validated, [
            'course_id' => $course->id,
            'order_index' => $validated['order_index'] ?? ($course->modules()->count() + 1),
        ]));

        AuditService::log($request->user(), 'module.created', 'Module', $module->id, "Menambahkan modul {$module->title}.");
        return response()->json(['message' => 'Modul berhasil dibuat.', 'data' => $module], 201);
    }

    public function storeLesson(Request $request, int $moduleId): JsonResponse
    {
        $module = Module::with('course')->findOrFail($moduleId);
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'content_type' => ['required', 'in:text,video,pdf,document,image,external_link,interactive'],
            'content_body' => ['nullable', 'string'],
            'media_url' => ['nullable', 'string', 'max:500'],
            'duration_minutes' => ['sometimes', 'integer', 'min:1'],
            'order_index' => ['sometimes', 'integer', 'min:1'],
            'is_downloadable' => ['sometimes', 'boolean'],
            'is_published' => ['sometimes', 'boolean'],
            'interactive_config_json' => ['nullable', 'array'],
        ]);

        $lesson = Lesson::create(array_merge($validated, [
            'module_id' => $module->id,
            'slug' => Str::slug($validated['title']) . '-' . Str::lower(Str::random(4)),
            'order_index' => $validated['order_index'] ?? ($module->lessons()->count() + 1),
        ]));

        // Notify enrolled learners about new material
        $enrolledIds = Enrollment::where('program_id', $module->course->program_id)->pluck('user_id');
        foreach ($enrolledIds as $uid) {
            NotificationService::notify(
                $uid,
                'material',
                'Materi Baru Tersedia',
                "Materi \"{$lesson->title}\" telah ditambahkan pada modul {$module->title}.",
                "/asesi/programs/{$module->course->program_id}"
            );
        }

        AuditService::log($request->user(), 'lesson.created', 'Lesson', $lesson->id, "Menambahkan materi {$lesson->title}.");
        return response()->json(['message' => 'Materi pembelajaran berhasil ditambahkan.', 'data' => $lesson], 201);
    }

    public function uploadResource(Request $request, int $lessonId): JsonResponse
    {
        $lesson = Lesson::with('module.course')->findOrFail($lessonId);
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'resource_type' => ['required', 'in:pdf,video,document,image,link'],
            'external_url' => ['nullable', 'url', 'max:500'],
            'is_downloadable' => ['sometimes', 'boolean'],
            'file' => ['nullable', 'file', 'max:20480', 'mimes:pdf,doc,docx,ppt,pptx,xls,xlsx,png,jpg,jpeg,webp,mp4,txt'],
        ]);

        $filePath = null;
        $mime = null;
        $size = 0;

        if ($request->hasFile('file')) {
            $file = $request->file('file');
            $safeName = Str::uuid() . '.' . $file->getClientOriginalExtension();
            $filePath = $file->storeAs('resources/lessons/' . $lesson->id, $safeName, 'public');
            $mime = $file->getMimeType();
            $size = $file->getSize();
        }

        $resource = LearningResource::create([
            'lesson_id' => $lesson->id,
            'course_id' => $lesson->module->course_id,
            'title' => $validated['title'],
            'resource_type' => $validated['resource_type'],
            'file_path' => $filePath,
            'external_url' => $validated['external_url'] ?? null,
            'mime_type' => $mime,
            'file_size' => $size,
            'is_downloadable' => $validated['is_downloadable'] ?? true,
            'uploaded_by' => $request->user()->id,
        ]);

        return response()->json(['message' => 'Lampiran materi berhasil diunggah.', 'data' => $resource], 201);
    }

    public function trackLessonProgress(Request $request, int $lessonId): JsonResponse
    {
        $user = $request->user();
        $lesson = Lesson::with('module.course.program')->findOrFail($lessonId);
        $validated = $request->validate([
            'status' => ['sometimes', 'in:not_started,in_progress,completed'],
            'progress_percent' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'time_spent_seconds' => ['sometimes', 'integer', 'min:0'],
            'last_position_seconds' => ['sometimes', 'integer', 'min:0'],
        ]);

        $status = $validated['status'] ?? 'completed';
        $percent = $status === 'completed' ? 100 : ($validated['progress_percent'] ?? 50);

        $existing = LessonProgress::where('user_id', $user->id)->where('lesson_id', $lesson->id)->first();
        $lp = LessonProgress::updateOrCreate(
            ['user_id' => $user->id, 'lesson_id' => $lesson->id],
            [
                'status' => $status,
                'progress_percent' => $percent,
                'time_spent_seconds' => ($existing?->time_spent_seconds ?? 0) + (int) ($validated['time_spent_seconds'] ?? 0),
                'last_position_seconds' => $validated['last_position_seconds'] ?? ($existing?->last_position_seconds ?? 0),
                'completed_at' => $status === 'completed' ? ($existing?->completed_at ?? now()) : null,
            ]
        );

        // Automatically recalculate Course & Program learning_progress from real DB completions
        $course = $lesson->module->course;
        $program = $course->program;

        $courseLessonIds = Lesson::whereHas('module', fn ($m) => $m->where('course_id', $course->id))
            ->where('is_published', true)
            ->pluck('id');
        $totalCourseLessons = max(1, $courseLessonIds->count());
        $completedCourseLessons = LessonProgress::where('user_id', $user->id)
            ->whereIn('lesson_id', $courseLessonIds)
            ->where('status', 'completed')
            ->count();
        $coursePercent = round(($completedCourseLessons / $totalCourseLessons) * 100, 2);

        $learningProgress = LearningProgress::updateOrCreate(
            ['user_id' => $user->id, 'course_id' => $course->id],
            [
                'program_id' => $program->id,
                'completed_lessons_count' => $completedCourseLessons,
                'total_lessons_count' => $courseLessonIds->count(),
                'progress_percent' => $coursePercent,
                'last_accessed_at' => now(),
                'completed_at' => $coursePercent >= 100 ? now() : null,
            ]
        );

        // Recalculate overall Program enrollment progress
        $programLessonIds = Lesson::whereHas('module.course', fn ($c) => $c->where('program_id', $program->id))
            ->where('is_published', true)
            ->pluck('id');
        $programTotal = max(1, $programLessonIds->count());
        $programDone = LessonProgress::where('user_id', $user->id)
            ->whereIn('lesson_id', $programLessonIds)
            ->where('status', 'completed')
            ->count();
        $programPercent = round(($programDone / $programTotal) * 100, 2);

        Enrollment::updateOrCreate(
            ['user_id' => $user->id, 'program_id' => $program->id],
            [
                'progress_percent' => $programPercent,
                'status' => $programPercent >= 100 ? 'completed' : 'active',
                'completed_at' => $programPercent >= 100 ? now() : null,
            ]
        );

        // Auto-create validation request when 100% module/program learning completed
        if ($programPercent >= 100 && $program->require_validation) {
            ValidationRequest::firstOrCreate(
                [
                    'target_type' => 'learning_progress',
                    'target_id' => $learningProgress->id,
                    'asesi_id' => $user->id,
                ],
                [
                    'program_id' => $program->id,
                    'title' => "Validasi Penyelesaian Modul: {$program->title}",
                    'summary' => "{$user->name} telah menyelesaikan {$programDone}/{$programTotal} materi pembelajaran (100%).",
                    'status' => 'pending',
                    'submitted_by' => $user->id,
                    'submitted_at' => now(),
                    'payload_snapshot_json' => [
                        'completed_lessons' => $programDone,
                        'total_lessons' => $programTotal,
                        'progress_percent' => $programPercent,
                    ],
                ]
            );
        }

        return response()->json([
            'message' => 'Progres pembelajaran diperbarui.',
            'data' => [
                'lesson_progress' => $lp,
                'course_progress' => $learningProgress,
                'program_progress_percent' => $programPercent,
            ],
        ]);
    }

    public function assignments(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Assignment::with(['course.program', 'module']);

        if ($courseId = $request->integer('course_id')) {
            $query->where('course_id', $courseId);
        }

        if ($user->isAsesi()) {
            $programIds = Enrollment::where('user_id', $user->id)->pluck('program_id');
            $query->whereHas('course', fn ($c) => $c->whereIn('program_id', $programIds));
        }

        $assignments = $query->orderByDesc('created_at')->get();

        if ($user->isAsesi()) {
            $subs = Submission::where('user_id', $user->id)->get()->keyBy('assignment_id');
            $assignments->transform(function ($a) use ($subs) {
                $a->setAttribute('my_submission', $subs->get($a->id));
                return $a;
            });
        } else {
            $assignments->loadCount('submissions');
        }

        return response()->json(['data' => $assignments]);
    }

    public function storeAssignment(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'course_id' => ['required', 'exists:courses,id'],
            'module_id' => ['nullable', 'exists:modules,id'],
            'title' => ['required', 'string', 'max:200'],
            'instructions' => ['required', 'string'],
            'due_date' => ['nullable', 'date'],
            'max_score' => ['sometimes', 'numeric', 'min:1', 'max:100'],
            'allow_file_upload' => ['sometimes', 'boolean'],
        ]);

        $assignment = Assignment::create(array_merge($validated, [
            'status' => 'published',
            'created_by' => $request->user()->id,
        ]));

        AuditService::log($request->user(), 'assignment.created', 'Assignment', $assignment->id, "Membuat tugas {$assignment->title}.");
        return response()->json(['message' => 'Tugas berhasil dibuat.', 'data' => $assignment], 201);
    }

    public function submitAssignment(Request $request, int $assignmentId): JsonResponse
    {
        $assignment = Assignment::with('course')->findOrFail($assignmentId);
        $validated = $request->validate([
            'content_text' => ['nullable', 'string'],
            'file' => ['nullable', 'file', 'max:15360', 'mimes:pdf,doc,docx,txt,png,jpg,jpeg,zip'],
        ]);

        if (empty($validated['content_text']) && !$request->hasFile('file')) {
            return response()->json(['message' => 'Isi jawaban teks atau unggah berkas tugas terlebih dahulu.'], 422);
        }

        $filePath = null;
        $fileName = null;
        if ($request->hasFile('file')) {
            $f = $request->file('file');
            $fileName = $f->getClientOriginalName();
            $filePath = $f->storeAs('submissions/' . $assignment->id, Str::uuid() . '.' . $f->getClientOriginalExtension(), 'public');
        }

        $submission = Submission::updateOrCreate(
            ['assignment_id' => $assignment->id, 'user_id' => $request->user()->id],
            [
                'content_text' => $validated['content_text'] ?? null,
                'file_path' => $filePath,
                'file_name' => $fileName,
                'submitted_at' => now(),
                'status' => 'submitted',
            ]
        );

        AuditService::log($request->user(), 'assignment.submitted', 'Submission', $submission->id, "Mengumpulkan tugas {$assignment->title}.");
        return response()->json(['message' => 'Tugas berhasil dikumpulkan.', 'data' => $submission], 201);
    }

    public function downloadResource(int $resourceId)
    {
        $resource = LearningResource::findOrFail($resourceId);
        if (!$resource->is_downloadable) {
            return response()->json(['message' => 'Materi ini tidak diizinkan untuk diunduh.'], 403);
        }
        if ($resource->file_path && Storage::disk('public')->exists($resource->file_path)) {
            return Storage::disk('public')->download($resource->file_path, Str::slug($resource->title));
        }
        return response()->json([
            'message' => 'Tautan materi siap diakses.',
            'url' => $resource->external_url,
        ]);
    }
}
