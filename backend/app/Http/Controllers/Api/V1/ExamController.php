<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Enrollment;
use App\Models\Exam;
use App\Models\ExamSession;
use App\Models\Question;
use App\Models\QuestionOption;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class ExamController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Exam::with(['program:id,code,title', 'course:id,code,title', 'learningClass:id,code,name'])
            ->withCount(['questions', 'sessions', 'tokens']);

        if ($user->isAsesi()) {
            $programIds = Enrollment::where('user_id', $user->id)->pluck('program_id');
            $query->whereIn('program_id', $programIds)->whereIn('status', ['published', 'ongoing']);
        }

        if ($programId = $request->integer('program_id')) {
            $query->where('program_id', $programId);
        }
        if ($status = $request->string('status')->trim()->toString()) {
            $query->where('status', $status);
        }

        $exams = $query->orderByDesc('created_at')->get();

        if ($user->isAsesi()) {
            $mySessions = ExamSession::where('user_id', $user->id)
                ->orderByDesc('created_at')
                ->get()
                ->groupBy('exam_id');

            $exams->transform(function ($exam) use ($mySessions) {
                $list = $mySessions->get($exam->id, collect());
                $exam->setAttribute('my_attempts_count', $list->count());
                $exam->setAttribute('active_session', $list->firstWhere('status', 'in_progress'));
                $exam->setAttribute('latest_session', $list->first());
                return $exam;
            });
        }

        return response()->json(['data' => $exams]);
    }

    public function show(int $id): JsonResponse
    {
        $exam = Exam::with(['program', 'course', 'learningClass', 'questions.options'])
            ->withCount(['sessions', 'tokens'])
            ->findOrFail($id);

        return response()->json(['data' => $exam]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'program_id' => ['required', 'exists:learning_programs,id'],
            'course_id' => ['nullable', 'exists:courses,id'],
            'class_id' => ['nullable', 'exists:classes,id'],
            'code' => ['required', 'string', 'max:40', 'unique:exams,code'],
            'title' => ['required', 'string', 'max:220'],
            'description' => ['nullable', 'string'],
            'instructions' => ['nullable', 'string'],
            'start_time' => ['nullable', 'date'],
            'end_time' => ['nullable', 'date', 'after_or_equal:start_time'],
            'duration_minutes' => ['required', 'integer', 'min:5', 'max:360'],
            'passing_grade' => ['required', 'numeric', 'min:0', 'max:100'],
            'question_count' => ['required', 'integer', 'min:1', 'max:200'],
            'max_attempts' => ['sometimes', 'integer', 'min:1', 'max:10'],
            'randomize_questions' => ['sometimes', 'boolean'],
            'randomize_options' => ['sometimes', 'boolean'],
            'require_token' => ['sometimes', 'boolean'],
            'publish_results' => ['sometimes', 'boolean'],
            'proctoring_policy_json' => ['nullable', 'array'],
            'status' => ['sometimes', 'in:draft,published,ongoing,closed'],
        ]);

        $exam = Exam::create(array_merge($validated, [
            'proctoring_policy_json' => $validated['proctoring_policy_json'] ?? config('seaqil.proctoring_defaults'),
            'created_by' => $request->user()->id,
        ]));

        AuditService::log($request->user(), 'exam.created', 'Exam', $exam->id, "Membuat ujian {$exam->title}.");
        return response()->json(['message' => 'Ujian berhasil dibuat.', 'data' => $exam], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $exam = Exam::findOrFail($id);
        $validated = $request->validate([
            'title' => ['sometimes', 'string', 'max:220'],
            'description' => ['nullable', 'string'],
            'instructions' => ['nullable', 'string'],
            'start_time' => ['nullable', 'date'],
            'end_time' => ['nullable', 'date'],
            'duration_minutes' => ['sometimes', 'integer', 'min:5', 'max:360'],
            'passing_grade' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'question_count' => ['sometimes', 'integer', 'min:1', 'max:200'],
            'max_attempts' => ['sometimes', 'integer', 'min:1', 'max:10'],
            'randomize_questions' => ['sometimes', 'boolean'],
            'randomize_options' => ['sometimes', 'boolean'],
            'require_token' => ['sometimes', 'boolean'],
            'publish_results' => ['sometimes', 'boolean'],
            'proctoring_policy_json' => ['nullable', 'array'],
            'status' => ['sometimes', 'in:draft,published,ongoing,closed'],
        ]);

        $exam->update($validated);
        AuditService::log($request->user(), 'exam.updated', 'Exam', $exam->id, "Memperbarui ujian {$exam->title}.");
        return response()->json(['message' => 'Pengaturan ujian diperbarui.', 'data' => $exam->fresh()]);
    }

    public function questions(Request $request): JsonResponse
    {
        $query = Question::with(['options', 'exam:id,code,title']);
        if ($examId = $request->integer('exam_id')) {
            $query->where('exam_id', $examId);
        }
        if ($type = $request->string('question_type')->trim()->toString()) {
            $query->where('question_type', $type);
        }
        if ($difficulty = $request->string('difficulty')->trim()->toString()) {
            $query->where('difficulty', $difficulty);
        }
        if ($category = $request->string('category')->trim()->toString()) {
            $query->where('category', 'like', "%{$category}%");
        }

        return response()->json(['data' => $query->orderByDesc('id')->get()]);
    }

    public function storeQuestion(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'exam_id' => ['required', 'exists:exams,id'],
            'course_id' => ['nullable', 'exists:courses,id'],
            'category' => ['required', 'string', 'max:100'],
            'question_type' => ['required', 'in:multiple_choice,true_false,short_answer,essay,file_upload'],
            'difficulty' => ['required', 'in:easy,medium,hard'],
            'weight' => ['required', 'numeric', 'min:1', 'max:100'],
            'prompt' => ['required', 'string'],
            'explanation' => ['nullable', 'string'],
            'correct_answer_text' => ['nullable', 'string'],
            'options' => ['nullable', 'array'],
            'options.*.option_label' => ['required_with:options', 'string', 'max:8'],
            'options.*.option_text' => ['required_with:options', 'string'],
            'options.*.is_correct' => ['required_with:options', 'boolean'],
        ]);

        $question = DB::transaction(function () use ($validated, $request) {
            $q = Question::create([
                'exam_id' => $validated['exam_id'],
                'course_id' => $validated['course_id'] ?? null,
                'category' => $validated['category'],
                'question_type' => $validated['question_type'],
                'difficulty' => $validated['difficulty'],
                'weight' => $validated['weight'],
                'prompt' => $validated['prompt'],
                'explanation' => $validated['explanation'] ?? null,
                'correct_answer_text' => $validated['correct_answer_text'] ?? null,
                'created_by' => $request->user()->id,
            ]);

            if (!empty($validated['options'])) {
                foreach ($validated['options'] as $idx => $opt) {
                    QuestionOption::create([
                        'question_id' => $q->id,
                        'option_label' => $opt['option_label'],
                        'option_text' => $opt['option_text'],
                        'is_correct' => (bool) $opt['is_correct'],
                        'order_index' => $idx + 1,
                    ]);
                }
            }
            return $q;
        });

        AuditService::log($request->user(), 'question.created', 'Question', $question->id, "Menambahkan soal ke bank soal ujian #{$question->exam_id}.");
        return response()->json(['message' => 'Soal berhasil ditambahkan ke Bank Soal.', 'data' => $question->load('options')], 201);
    }

    public function deleteQuestion(Request $request, int $questionId): JsonResponse
    {
        $q = Question::findOrFail($questionId);
        $q->delete();
        AuditService::log($request->user(), 'question.deleted', 'Question', $questionId, 'Menghapus soal dari bank soal.');
        return response()->json(['message' => 'Soal berhasil dihapus.']);
    }

    public function importQuestions(Request $request, int $examId): JsonResponse
    {
        $exam = Exam::findOrFail($examId);
        $validated = $request->validate([
            'questions' => ['required', 'array', 'min:1'],
            'questions.*.prompt' => ['required', 'string'],
            'questions.*.question_type' => ['required', 'in:multiple_choice,true_false,short_answer,essay,file_upload'],
            'questions.*.category' => ['nullable', 'string'],
            'questions.*.difficulty' => ['nullable', 'in:easy,medium,hard'],
            'questions.*.weight' => ['nullable', 'numeric'],
            'questions.*.correct_answer_text' => ['nullable', 'string'],
            'questions.*.options' => ['nullable', 'array'],
        ]);

        $count = 0;
        DB::transaction(function () use ($validated, $exam, $request, &$count) {
            foreach ($validated['questions'] as $item) {
                $q = Question::create([
                    'exam_id' => $exam->id,
                    'course_id' => $exam->course_id,
                    'category' => $item['category'] ?? 'Impor Bank Soal',
                    'question_type' => $item['question_type'],
                    'difficulty' => $item['difficulty'] ?? 'medium',
                    'weight' => $item['weight'] ?? 10,
                    'prompt' => $item['prompt'],
                    'correct_answer_text' => $item['correct_answer_text'] ?? null,
                    'created_by' => $request->user()->id,
                ]);
                if (!empty($item['options'])) {
                    foreach ($item['options'] as $idx => $opt) {
                        QuestionOption::create([
                            'question_id' => $q->id,
                            'option_label' => $opt['option_label'] ?? chr(65 + $idx),
                            'option_text' => $opt['option_text'],
                            'is_correct' => (bool) ($opt['is_correct'] ?? false),
                            'order_index' => $idx + 1,
                        ]);
                    }
                }
                $count++;
            }
        });

        AuditService::log($request->user(), 'question.imported', 'Exam', $exam->id, "Mengimpor {$count} soal ke ujian {$exam->code}.");
        return response()->json(['message' => "{$count} soal berhasil diimpor.", 'imported_count' => $count], 201);
    }

    public function exportQuestions(int $examId): Response
    {
        $exam = Exam::with('questions.options')->findOrFail($examId);
        $rows = ['ID,Kategori,Jenis,Kesulitan,Bobot,Pertanyaan,Opsi,Kunci'];

        foreach ($exam->questions as $q) {
            $opts = $q->options->map(fn ($o) => "{$o->option_label}: {$o->option_text}")->implode(' | ');
            $key = $q->options->firstWhere('is_correct', true)?->option_label ?? ($q->correct_answer_text ?? '-');
            $rows[] = implode(',', array_map(fn ($v) => '"' . str_replace('"', '""', (string) $v) . '"', [
                $q->id,
                $q->category,
                $q->question_type,
                $q->difficulty,
                $q->weight,
                $q->prompt,
                $opts,
                $key,
            ]));
        }

        return response(implode("\n", $rows), 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="bank-soal-' . $exam->code . '.csv"',
        ]);
    }
}
