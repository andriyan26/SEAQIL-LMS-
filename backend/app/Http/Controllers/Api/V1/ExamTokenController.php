<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Exam;
use App\Models\ExamToken;
use App\Services\AuditService;
use App\Services\ExamTokenService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;

class ExamTokenController extends Controller
{
    public function __construct(private ExamTokenService $tokenService) {}

    public function index(Request $request): JsonResponse
    {
        $query = ExamToken::with(['exam:id,code,title', 'creator:id,name'])
            ->withCount('usages');

        if ($examId = $request->integer('exam_id')) {
            $query->where('exam_id', $examId);
        }

        $tokens = $query->orderByDesc('created_at')->get()->map(function (ExamToken $t) {
            $plain = null;
            try {
                $plain = Crypt::decryptString($t->token_encrypted);
            } catch (\Throwable $e) {
                $plain = $t->token_preview;
            }
            $isExpired = $t->expires_at && $t->expires_at->isPast();
            $status = !$t->is_active ? 'inactive' : ($isExpired ? 'expired' : ($t->used_count >= $t->max_uses ? 'exhausted' : 'active'));

            return [
                'id' => $t->id,
                'exam_id' => $t->exam_id,
                'exam' => $t->exam,
                'label' => $t->label,
                'token_code' => $plain,
                'token_preview' => $t->token_preview,
                'max_uses' => $t->max_uses,
                'max_participants' => $t->max_participants,
                'used_count' => $t->used_count,
                'usages_count' => $t->usages_count,
                'expires_at' => $t->expires_at?->toIso8601String(),
                'is_active' => $t->is_active,
                'status' => $status,
                'creator' => $t->creator,
                'created_at' => $t->created_at?->toIso8601String(),
            ];
        });

        return response()->json(['data' => $tokens]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'exam_id' => ['required', 'exists:exams,id'],
            'label' => ['nullable', 'string', 'max:120'],
            'max_uses' => ['required', 'integer', 'min:1', 'max:10000'],
            'max_participants' => ['required', 'integer', 'min:1', 'max:10000'],
            'expires_at' => ['nullable', 'date', 'after:now'],
        ]);

        $exam = Exam::findOrFail($validated['exam_id']);
        $created = $this->tokenService->createToken($exam, $request->user(), $validated);

        AuditService::log($request->user(), 'exam_token.generated', 'ExamToken', $created['token']->id, "Menghasilkan token ujian untuk {$exam->code}.");

        return response()->json([
            'message' => 'Token ujian aman berhasil dibuat.',
            'data' => [
                'id' => $created['token']->id,
                'exam_id' => $exam->id,
                'label' => $created['token']->label,
                'token_code' => $created['plain_code'],
                'token_preview' => $created['token']->token_preview,
                'max_uses' => $created['token']->max_uses,
                'max_participants' => $created['token']->max_participants,
                'expires_at' => $created['token']->expires_at?->toIso8601String(),
                'is_active' => true,
                'status' => 'active',
            ],
        ], 201);
    }

    public function toggle(Request $request, int $tokenId): JsonResponse
    {
        $token = ExamToken::findOrFail($tokenId);
        $token->update(['is_active' => !$token->is_active]);

        AuditService::log(
            $request->user(),
            $token->is_active ? 'exam_token.activated' : 'exam_token.deactivated',
            'ExamToken',
            $token->id,
            "Status token {$token->token_preview} diubah menjadi " . ($token->is_active ? 'aktif' : 'nonaktif')
        );

        return response()->json([
            'message' => $token->is_active ? 'Token ujian diaktifkan.' : 'Token ujian dinonaktifkan.',
            'is_active' => $token->is_active,
        ]);
    }

    public function usages(int $tokenId): JsonResponse
    {
        $token = ExamToken::with(['usages.user:id,name,email', 'usages.session:id,status,started_at,total_score'])
            ->findOrFail($tokenId);

        return response()->json(['data' => $token->usages]);
    }
}
