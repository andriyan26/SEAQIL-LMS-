<?php

namespace Tests\Feature;

use App\Models\Exam;
use App\Models\ExamToken;
use App\Models\Lesson;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LmsAndExamWorkflowTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    private function loginAs(string $email, string $password): string
    {
        return $this->postJson('/api/v1/auth/login', ['login' => $email, 'password' => $password])
            ->assertOk()
            ->json('data.token');
    }

    public function test_lms_lesson_progress_auto_recalculates_enrollment(): void
    {
        $token = $this->loginAs('asesi@seaqil.org', 'Seaqil@2026!User');
        $lesson = Lesson::where('slug', 'latihan-interaktif-kategorisasi-bloom')->firstOrFail();

        $res = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson("/api/v1/lessons/{$lesson->id}/progress", [
                'status' => 'completed',
                'time_spent_seconds' => 300,
            ]);

        $res->assertOk();
        $this->assertGreaterThan(60, $res->json('data.program_progress_percent'));
    }

    public function test_exam_token_enforcement_autosave_proctoring_and_idempotent_submit(): void
    {
        $adminToken = $this->loginAs('admin@seaqil.org', 'Seaqil@2026!Admin');
        $asesiToken = $this->loginAs('asesi@seaqil.org', 'Seaqil@2026!User');
        $exam = Exam::where('code', 'EXM-HOTS-2026')->firstOrFail();

        // Admin generates single-use token (max_uses = 1)
        $gen = $this->withHeader('Authorization', "Bearer {$adminToken}")
            ->postJson('/api/v1/exam-tokens', [
                'exam_id' => $exam->id,
                'label' => 'Token Uji Konkurensi',
                'max_uses' => 1,
                'max_participants' => 1,
            ]);
        $gen->assertCreated();
        $plainCode = $gen->json('data.token_code');

        // Wrong token rejected
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$asesiToken}")
            ->postJson("/api/v1/exams/{$exam->id}/start", ['token' => 'INVALID-CODE'])
            ->assertStatus(422);

        // Valid token starts exam session
        $start = $this->withHeader('Authorization', "Bearer {$asesiToken}")
            ->postJson("/api/v1/exams/{$exam->id}/start", ['token' => $plainCode]);
        $start->assertCreated();
        $sessionId = $start->json('data.id');
        $questions = $start->json('data.questions');
        $this->assertNotEmpty($questions);

        // Second learner cannot reuse exhausted single-use token
        $this->app['auth']->forgetGuards();
        $asesi3Token = $this->loginAs('asesi3@seaqil.org', 'Seaqil@2026!User');
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$asesi3Token}")
            ->postJson("/api/v1/exams/{$exam->id}/start", ['token' => $plainCode])
            ->assertStatus(422);

        // Autosave answers as asesi1
        $this->app['auth']->forgetGuards();
        $firstQ = $questions[0];
        $savePayload = [
            'answers' => [[
                'question_id' => $firstQ['id'],
                'selected_option_id' => $firstQ['options'][0]['id'] ?? null,
                'answer_text' => 'CEFR',
                'is_flagged' => true,
            ]],
        ];
        $this->withHeader('Authorization', "Bearer {$asesiToken}")
            ->postJson("/api/v1/exam-sessions/{$sessionId}/autosave", $savePayload)
            ->assertOk()
            ->assertJsonPath('data.saved_count', 1);

        // Proctoring: single focus loss issues warning_1 and does NOT terminate exam
        $act1 = $this->withHeader('Authorization', "Bearer {$asesiToken}")
            ->postJson("/api/v1/exam-sessions/{$sessionId}/activity", [
                'event_type' => 'visibility_hidden',
            ]);
        $act1->assertOk()
            ->assertJsonPath('data.status', 'in_progress')
            ->assertJsonPath('data.violation_status', 'warning_1');

        // AI Assistant MUST be blocked (403) during active exam session!
        $this->withHeader('Authorization', "Bearer {$asesiToken}")
            ->postJson('/api/v1/ai/chat', [
                'mode' => 'tutor',
                'message' => 'Bantu saya menjawab soal ujian ini',
            ])
            ->assertStatus(403);

        // Submit exam + idempotent second submit
        $sub1 = $this->withHeader('Authorization', "Bearer {$asesiToken}")
            ->postJson("/api/v1/exam-sessions/{$sessionId}/submit");
        $sub1->assertOk();

        $sub2 = $this->withHeader('Authorization', "Bearer {$asesiToken}")
            ->postJson("/api/v1/exam-sessions/{$sessionId}/submit");
        $sub2->assertOk()
            ->assertJsonPath('data.status', $sub1->json('data.status'));

        // Live monitoring accessible to Admin
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$adminToken}")
            ->getJson('/api/v1/monitoring/live')
            ->assertOk()
            ->assertJsonStructure(['data' => ['sessions', 'recent_events', 'summary', 'technical_limitations']]);
    }

    public function test_exam_auto_terminates_and_fails_when_page_switch_violations_exceed_3_times(): void
    {
        $asesiToken = $this->loginAs('asesi3@seaqil.org', 'Seaqil@2026!User');
        $exam = Exam::where('code', 'EXM-HOTS-2026')->firstOrFail();

        $start = $this->withHeader('Authorization', "Bearer {$asesiToken}")
            ->postJson("/api/v1/exams/{$exam->id}/start", ['token' => 'SQ-HOTS-2026-DEMO']);
        $start->assertCreated();
        $sessionId = $start->json('data.id');
        $firstQ = $start->json('data.questions.0');

        // Violation 1 -> warning_1, still in_progress
        $this->withHeader('Authorization', "Bearer {$asesiToken}")
            ->postJson("/api/v1/exam-sessions/{$sessionId}/activity", ['event_type' => 'visibility_hidden'])
            ->assertOk()
            ->assertJsonPath('data.status', 'in_progress')
            ->assertJsonPath('data.warning_count', 1)
            ->assertJsonPath('data.violation_status', 'warning_1')
            ->assertJsonPath('data.remaining_tolerance', 2);

        // Violation 2 -> warning_2, still in_progress
        $this->withHeader('Authorization', "Bearer {$asesiToken}")
            ->postJson("/api/v1/exam-sessions/{$sessionId}/activity", ['event_type' => 'visibility_hidden'])
            ->assertOk()
            ->assertJsonPath('data.status', 'in_progress')
            ->assertJsonPath('data.warning_count', 2)
            ->assertJsonPath('data.violation_status', 'warning_2')
            ->assertJsonPath('data.remaining_tolerance', 1);

        // Violation 3 -> warning_3 (last warning), still in_progress
        $this->withHeader('Authorization', "Bearer {$asesiToken}")
            ->postJson("/api/v1/exam-sessions/{$sessionId}/activity", ['event_type' => 'visibility_hidden'])
            ->assertOk()
            ->assertJsonPath('data.status', 'in_progress')
            ->assertJsonPath('data.warning_count', 3)
            ->assertJsonPath('data.violation_status', 'warning_3')
            ->assertJsonPath('data.remaining_tolerance', 0);

        // Violation 4 (> 3x) -> AUTO TERMINATED & FAILED (passed = false, total_score = 0)
        $this->withHeader('Authorization', "Bearer {$asesiToken}")
            ->postJson("/api/v1/exam-sessions/{$sessionId}/activity", ['event_type' => 'visibility_hidden'])
            ->assertOk()
            ->assertJsonPath('data.status', 'terminated')
            ->assertJsonPath('data.violation_status', 'terminated')
            ->assertJsonPath('data.warning_count', 4)
            ->assertJsonPath('data.passed', false)
            ->assertJsonPath('data.total_score', 0);

        // Session is now locked: further autosave rejected with 409
        $this->withHeader('Authorization', "Bearer {$asesiToken}")
            ->postJson("/api/v1/exam-sessions/{$sessionId}/autosave", [
                'answers' => [['question_id' => $firstQ['id'], 'answer_text' => 'Late attempt']],
            ])
            ->assertStatus(409);
    }
}
