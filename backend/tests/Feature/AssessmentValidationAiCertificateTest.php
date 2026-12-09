<?php

namespace Tests\Feature;

use App\Models\Assessment;
use App\Models\LearningProgram;
use App\Models\User;
use App\Models\ValidationRequest;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AssessmentValidationAiCertificateTest extends TestCase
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

    public function test_assessor_ownership_grading_validation_and_certificate_issuance(): void
    {
        $asesor1Token = $this->loginAs('asesor@seaqil.org', 'Seaqil@2026!Asesor');
        $asesor2Token = $this->loginAs('asesor2@seaqil.org', 'Seaqil@2026!Asesor');
        $adminToken = $this->loginAs('admin@seaqil.org', 'Seaqil@2026!Admin');

        $pendingAssess = Assessment::where('status', 'pending')->firstOrFail();

        // Unassigned Assessor (asesor2) MUST be blocked (403)
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$asesor2Token}")
            ->getJson("/api/v1/assessments/{$pendingAssess->id}")
            ->assertStatus(403);

        // Certificate cannot be issued BEFORE Validation Center approval
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$adminToken}")
            ->postJson('/api/v1/certificates/issue', [
                'user_id' => $pendingAssess->asesi_id,
                'program_id' => $pendingAssess->program_id,
            ])
            ->assertStatus(422);

        // Assigned Assessor (asesor1) grades & submits for validation
        $this->app['auth']->forgetGuards();
        $gradeRes = $this->withHeader('Authorization', "Bearer {$asesor1Token}")
            ->postJson("/api/v1/assessments/{$pendingAssess->id}/grade", [
                'rubric_scores' => [
                    ['criterion_key' => 'linguistic_accuracy', 'criterion_label' => 'Akurasi Kaidah', 'max_score' => 50, 'score' => 45],
                    ['criterion_key' => 'cultural_integration', 'criterion_label' => 'Integrasi Budaya', 'max_score' => 50, 'score' => 44],
                ],
                'recommendation' => 'competent',
                'feedback_for_learner' => 'Strategi role-play BIPA sangat efektif dan kontekstual.',
                'assessor_notes' => 'Layak lulus.',
                'submit_for_validation' => true,
            ]);
        $gradeRes->assertOk()->assertJsonPath('data.status', 'submitted_for_validation');

        // Admin approves in Validation Center
        $vr = ValidationRequest::where('target_type', 'assessment')
            ->where('target_id', $pendingAssess->id)
            ->firstOrFail();

        $this->app['auth']->forgetGuards();
        $decideRes = $this->withHeader('Authorization', "Bearer {$adminToken}")
            ->postJson("/api/v1/validations/{$vr->id}/decide", [
                'action' => 'approve',
                'decision_reason' => 'Penilaian asesor dan rubrik telah terverifikasi lengkap.',
                'notes' => 'Disetujui untuk sertifikasi.',
                'issue_certificate' => true,
            ]);
        $decideRes->assertOk()
            ->assertJsonPath('data.status', 'approved');
        $certCode = $decideRes->json('certificate.verification_code');
        $this->assertNotEmpty($certCode);

        // Public QR verification endpoint returns valid=true without auth
        $this->getJson("/api/v1/certificates/verify/{$certCode}")
            ->assertOk()
            ->assertJsonPath('valid', true);
    }

    public function test_rag_document_qa_returns_sources_and_admits_missing_knowledge(): void
    {
        $asesiToken = $this->loginAs('asesi@seaqil.org', 'Seaqil@2026!User');

        // Grounded query against seeded SEAQIL HOTS document
        $hit = $this->withHeader('Authorization', "Bearer {$asesiToken}")
            ->postJson('/api/v1/ai/chat', [
                'mode' => 'document_qa',
                'message' => 'Jelaskan level kognitif HOTS Taksonomi Bloom Revisi menurut pedoman SEAQIL',
            ]);
        $hit->assertOk();
        $this->assertNotEmpty($hit->json('data.sources'));

        // Out-of-scope query must honestly state no document covers it
        $miss = $this->withHeader('Authorization', "Bearer {$asesiToken}")
            ->postJson('/api/v1/ai/chat', [
                'mode' => 'document_qa',
                'message' => 'quantum superconducting tokamak plasma fusion temperature',
            ]);
        $miss->assertOk();
        $this->assertStringContainsString('tidak ditemukan sumber dokumen', strtolower($miss->json('data.assistant_message.content')));
    }
}
