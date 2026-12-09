<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AiConversation;
use App\Models\AiDocument;
use App\Models\AiMessage;
use App\Models\AiUsageLog;
use App\Models\ExamSession;
use App\Services\AuditService;
use App\Services\RagAiService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class AiAssistantController extends Controller
{
    public function __construct(private RagAiService $ragService) {}

    public function status(Request $request): JsonResponse
    {
        $user = $request->user();
        $activeExam = ExamSession::where('user_id', $user->id)
            ->where('status', 'in_progress')
            ->where('expires_at', '>', now())
            ->exists();

        $dailyLimit = (int) config('seaqil.ai.daily_token_limit', 50000);
        $usedToday = (int) AiUsageLog::where('user_id', $user->id)
            ->whereDate('created_at', today())
            ->sum('total_tokens');

        return response()->json([
            'data' => [
                'blocked_by_active_exam' => $activeExam,
                'provider' => config('seaqil.ai.provider', 'fallback'),
                'daily_token_limit' => $dailyLimit,
                'tokens_used_today' => $usedToday,
                'indexed_documents_count' => AiDocument::where('status', 'indexed')->count(),
                'modes' => [
                    ['code' => 'tutor', 'label' => 'AI Tutor', 'desc' => 'Bimbingan konsep dan tata bahasa terstruktur'],
                    ['code' => 'summarizer', 'label' => 'AI Summarizer', 'desc' => 'Ringkasan cepat materi pembelajaran'],
                    ['code' => 'quiz_generator', 'label' => 'AI Quiz Generator', 'desc' => 'Latihan kuis mandiri berbasis topik'],
                    ['code' => 'translator', 'label' => 'AI Translator', 'desc' => 'Terjemahan multibahasa SEAQIL + catatan register'],
                    ['code' => 'conversation', 'label' => 'AI Conversation', 'desc' => 'Simulasi dialog percakapan bahasa'],
                    ['code' => 'writing_assistant', 'label' => 'AI Writing Assistant', 'desc' => 'Telaah tulisan akademik & perbaikan struktur'],
                    ['code' => 'recommendation', 'label' => 'AI Learning Recommendation', 'desc' => 'Rekomendasi jalur belajar berbasis progres Anda'],
                    ['code' => 'feedback', 'label' => 'AI Feedback', 'desc' => 'Umpan balik draf asistif (non-resmi)'],
                    ['code' => 'document_qa', 'label' => 'AI Document Q&A (RAG)', 'desc' => 'Tanya jawab langsung dari dokumen resmi SEAQIL'],
                    ['code' => 'analytics', 'label' => 'AI Learning Analytics', 'desc' => 'Ringkasan insight data pembelajaran real-time'],
                ],
            ],
        ]);
    }

    public function conversations(Request $request): JsonResponse
    {
        $items = AiConversation::with(['messages' => fn ($q) => $q->orderBy('id')])
            ->where('user_id', $request->user()->id)
            ->where('is_archived', false)
            ->orderByDesc('last_message_at')
            ->limit(25)
            ->get();

        return response()->json(['data' => $items]);
    }

    public function chat(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'conversation_id' => ['nullable', 'integer', 'exists:ai_conversations,id'],
            'mode' => ['required', 'in:tutor,summarizer,quiz_generator,translator,conversation,writing_assistant,recommendation,feedback,document_qa,analytics'],
            'message' => ['required', 'string', 'max:6000'],
            'program_id' => ['nullable', 'integer', 'exists:learning_programs,id'],
            'target_language' => ['nullable', 'string', 'max:40'],
        ]);

        $user = $request->user();
        $conversation = null;
        if (!empty($validated['conversation_id'])) {
            $conversation = AiConversation::where('user_id', $user->id)
                ->findOrFail($validated['conversation_id']);
        } else {
            $conversation = AiConversation::create([
                'user_id' => $user->id,
                'program_id' => $validated['program_id'] ?? null,
                'mode' => $validated['mode'],
                'title' => Str::limit($validated['message'], 60),
                'language' => $validated['target_language'] ?? 'id',
                'last_message_at' => now(),
            ]);
        }

        $userMsg = AiMessage::create([
            'conversation_id' => $conversation->id,
            'role' => 'user',
            'content' => $validated['message'],
            'token_count' => max(1, (int) ceil(str_word_count($validated['message']) * 1.3)),
            'provider' => 'user',
        ]);

        $generated = $this->ragService->generateResponse(
            $user,
            $validated['mode'],
            $validated['message'],
            $validated['program_id'] ?? $conversation->program_id,
            ['target_language' => $validated['target_language'] ?? 'Bahasa Inggris']
        );

        $assistantMsg = AiMessage::create([
            'conversation_id' => $conversation->id,
            'role' => 'assistant',
            'content' => $generated['content'],
            'sources_json' => $generated['sources'],
            'token_count' => $generated['completion_tokens'],
            'latency_ms' => $generated['latency_ms'],
            'provider' => $generated['provider'],
        ]);

        $conversation->update(['last_message_at' => now(), 'mode' => $validated['mode']]);

        return response()->json([
            'data' => [
                'conversation_id' => $conversation->id,
                'user_message' => $userMsg,
                'assistant_message' => $assistantMsg,
                'sources' => $generated['sources'],
                'meta' => [
                    'provider' => $generated['provider'],
                    'model' => $generated['model'],
                    'latency_ms' => $generated['latency_ms'],
                ],
            ],
        ]);
    }

    public function documents(Request $request): JsonResponse
    {
        $docs = AiDocument::with(['program:id,code,title', 'uploader:id,name'])
            ->orderByDesc('created_at')
            ->get();

        return response()->json(['data' => $docs]);
    }

    public function storeDocument(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:220'],
            'program_id' => ['nullable', 'exists:learning_programs,id'],
            'course_id' => ['nullable', 'exists:courses,id'],
            'raw_text' => ['required_without:file', 'nullable', 'string'],
            'file' => ['required_without:raw_text', 'nullable', 'file', 'max:10240', 'mimes:txt,md,csv,json'],
        ]);

        $rawText = (string) ($validated['raw_text'] ?? '');
        $filePath = null;
        $sourceType = 'text';

        if ($request->hasFile('file')) {
            $f = $request->file('file');
            $filePath = $f->storeAs('ai_documents', Str::uuid() . '.' . $f->getClientOriginalExtension(), 'public');
            $rawText = file_get_contents($f->getRealPath()) ?: '';
            $sourceType = strtolower($f->getClientOriginalExtension());
        }

        $doc = AiDocument::create([
            'program_id' => $validated['program_id'] ?? null,
            'course_id' => $validated['course_id'] ?? null,
            'title' => $validated['title'],
            'source_type' => $sourceType,
            'file_path' => $filePath,
            'raw_text' => $rawText,
            'status' => 'pending',
            'uploaded_by' => $request->user()->id,
        ]);

        $chunkCount = $this->ragService->indexDocument($doc);
        AuditService::log($request->user(), 'ai.document_indexed', 'AiDocument', $doc->id, "Mengindeks dokumen RAG \"{$doc->title}\" ({$chunkCount} chunk).");

        return response()->json([
            'message' => "Dokumen berhasil diindeks ke vector storage ({$chunkCount} potongan teks).",
            'data' => $doc->fresh(['program:id,code,title']),
        ], 201);
    }

    public function deleteDocument(Request $request, int $id): JsonResponse
    {
        $doc = AiDocument::findOrFail($id);
        $doc->delete();
        AuditService::log($request->user(), 'ai.document_deleted', 'AiDocument', $id, 'Menghapus dokumen dari basis RAG.');
        return response()->json(['message' => 'Dokumen RAG berhasil dihapus.']);
    }

    public function usageLogs(Request $request): JsonResponse
    {
        $logs = AiUsageLog::with('user:id,name,email')
            ->orderByDesc('created_at')
            ->limit(50)
            ->get();

        return response()->json(['data' => $logs]);
    }
}
