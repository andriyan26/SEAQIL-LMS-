<?php

namespace App\Services;

use App\Models\Exam;
use App\Models\ExamSession;
use App\Models\ExamToken;
use App\Models\TokenUsage;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

class ExamTokenService
{
    private const CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    public function generateCode(): string
    {
        $parts = [];
        for ($g = 0; $g < 3; $g++) {
            $seg = '';
            $bytes = random_bytes(4);
            for ($i = 0; $i < 4; $i++) {
                $seg .= self::CHARSET[ord($bytes[$i]) % strlen(self::CHARSET)];
            }
            $parts[] = $seg;
        }
        return 'SQ-' . implode('-', $parts);
    }

    public function createToken(Exam $exam, User $creator, array $attributes): array
    {
        $plain = $this->generateCode();
        $token = ExamToken::create([
            'exam_id' => $exam->id,
            'token_hash' => hash('sha256', strtoupper($plain)),
            'token_preview' => substr($plain, 0, 7) . '-****-' . substr($plain, -4),
            'token_encrypted' => Crypt::encryptString($plain),
            'label' => $attributes['label'] ?? ('Sesi ' . $exam->code),
            'max_uses' => $attributes['max_uses'] ?? 100,
            'max_participants' => $attributes['max_participants'] ?? 100,
            'expires_at' => $attributes['expires_at'] ?? ($exam->end_time ?? now()->addDays(7)),
            'is_active' => $attributes['is_active'] ?? true,
            'created_by' => $creator->id,
        ]);

        return ['token' => $token, 'plain_code' => $plain];
    }

    /**
     * Atomically validates and reserves an exam token using pessimistic DB locking
     * to prevent concurrent race conditions and duplicate usage.
     */
    public function consumeAndStartSession(
        Exam $exam,
        User $user,
        ?string $rawCode,
        Request $request,
        AuthService $authService
    ): array {
        return DB::transaction(function () use ($exam, $user, $rawCode, $request, $authService) {
            // Check existing active session first (idempotent resume)
            $existingActive = ExamSession::where('exam_id', $exam->id)
                ->where('user_id', $user->id)
                ->where('status', 'in_progress')
                ->lockForUpdate()
                ->first();

            if ($existingActive) {
                if ($existingActive->expires_at->isPast()) {
                    app(ExamGradingService::class)->finalizeSession($existingActive, true);
                } else {
                    return ['session' => $existingActive->fresh(), 'resumed' => true];
                }
            }

            // Verify exam schedule window
            if ($exam->status !== 'published' && $exam->status !== 'ongoing') {
                abort(422, 'Ujian ini belum dibuka atau telah ditutup.');
            }
            if ($exam->start_time && $exam->start_time->isFuture()) {
                abort(422, 'Ujian belum dimulai sesuai jadwal (' . $exam->start_time->format('d M Y H:i') . ').');
            }
            if ($exam->end_time && $exam->end_time->isPast()) {
                abort(422, 'Jadwal pelaksanaan ujian telah berakhir.');
            }

            // Verify attempts limit
            $completedAttempts = ExamSession::where('exam_id', $exam->id)
                ->where('user_id', $user->id)
                ->count();
            if ($completedAttempts >= $exam->max_attempts) {
                abort(422, "Anda telah mencapai batas maksimum percobaan ({$exam->max_attempts} kali) untuk ujian ini.");
            }

            // Lock and verify token if required
            $tokenModel = null;
            if ($exam->require_token) {
                $normalized = strtoupper(trim((string) $rawCode));
                if ($normalized === '') {
                    abort(422, 'Token ujian wajib dimasukkan.');
                }

                $tokenModel = ExamToken::where('exam_id', $exam->id)
                    ->where('token_hash', hash('sha256', $normalized))
                    ->lockForUpdate()
                    ->first();

                if (!$tokenModel) {
                    abort(422, 'Token ujian tidak valid untuk ujian ini.');
                }
                if (!$tokenModel->is_active) {
                    abort(422, 'Token ujian telah dinonaktifkan oleh administrator.');
                }
                if ($tokenModel->expires_at && $tokenModel->expires_at->isPast()) {
                    abort(422, 'Masa berlaku token ujian telah habis.');
                }
                if ($tokenModel->used_count >= $tokenModel->max_uses) {
                    abort(422, 'Kuota penggunaan token ujian telah habis.');
                }

                $uniqueUsers = TokenUsage::where('exam_token_id', $tokenModel->id)
                    ->distinct('user_id')
                    ->count('user_id');
                $alreadyUsedByUser = TokenUsage::where('exam_token_id', $tokenModel->id)
                    ->where('user_id', $user->id)
                    ->exists();

                if (!$alreadyUsedByUser && $uniqueUsers >= $tokenModel->max_participants) {
                    abort(422, 'Batas jumlah peserta untuk token ini telah tercapai.');
                }
            }

            // Prepare question order (randomized if configured)
            $questions = $exam->questions()->with('options')->get();
            if ($questions->isEmpty()) {
                abort(422, 'Bank soal untuk ujian ini belum tersedia.');
            }
            $selectedQuestions = $exam->randomize_questions ? $questions->shuffle() : $questions;
            $selectedQuestions = $selectedQuestions->take(max(1, min($exam->question_count, $questions->count())));

            $orderSpec = $selectedQuestions->map(function ($q) use ($exam) {
                $optIds = $q->options->pluck('id')->all();
                if ($exam->randomize_options && count($optIds) > 1) {
                    shuffle($optIds);
                }
                return ['question_id' => $q->id, 'option_order' => $optIds];
            })->values()->all();

            $parsed = $authService->parseUserAgent($request->userAgent());
            $startedAt = now();
            $computedEnd = $startedAt->copy()->addMinutes($exam->duration_minutes);
            if ($exam->end_time && $exam->end_time->lt($computedEnd)) {
                $computedEnd = $exam->end_time->copy();
            }

            $session = ExamSession::create([
                'exam_id' => $exam->id,
                'user_id' => $user->id,
                'exam_token_id' => $tokenModel?->id,
                'attempt_number' => $completedAttempts + 1,
                'status' => 'in_progress',
                'started_at' => $startedAt,
                'expires_at' => $computedEnd,
                'last_heartbeat_at' => $startedAt,
                'connection_status' => 'online',
                'question_order_json' => $orderSpec,
                'violation_status' => 'normal',
                'ip_address' => $request->ip(),
                'device_info' => $parsed['device'],
                'browser_info' => $parsed['browser'],
            ]);

            if ($tokenModel) {
                $tokenModel->increment('used_count');
                TokenUsage::create([
                    'exam_token_id' => $tokenModel->id,
                    'user_id' => $user->id,
                    'exam_session_id' => $session->id,
                    'ip_address' => $request->ip(),
                    'user_agent' => $request->userAgent(),
                    'used_at' => now(),
                ]);
            }

            return ['session' => $session, 'resumed' => false];
        });
    }
}
