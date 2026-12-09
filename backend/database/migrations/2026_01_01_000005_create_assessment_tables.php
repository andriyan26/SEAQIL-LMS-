<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('assessment_rubrics', function (Blueprint $table) {
            $table->id();
            $table->foreignId('program_id')->constrained('learning_programs')->cascadeOnDelete();
            $table->foreignId('course_id')->nullable()->constrained('courses')->nullOnDelete();
            $table->string('title', 200);
            $table->text('description')->nullable();
            $table->json('criteria_json');
            $table->decimal('max_total_score', 6, 2)->default(100);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('assessor_assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('assessor_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('asesi_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('program_id')->constrained('learning_programs')->cascadeOnDelete();
            $table->foreignId('class_id')->nullable()->constrained('classes')->nullOnDelete();
            $table->foreignId('exam_id')->nullable()->constrained('exams')->nullOnDelete();
            $table->string('status', 32)->default('active')->index();
            $table->foreignId('assigned_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('assigned_at')->useCurrent();
            $table->timestamps();

            $table->index(['assessor_id', 'program_id']);
            $table->unique(['assessor_id', 'asesi_id', 'program_id']);
        });

        Schema::create('assessments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('program_id')->constrained('learning_programs')->cascadeOnDelete();
            $table->foreignId('exam_id')->nullable()->constrained('exams')->nullOnDelete();
            $table->foreignId('exam_session_id')->nullable()->constrained('exam_sessions')->nullOnDelete();
            $table->foreignId('submission_id')->nullable()->constrained('submissions')->nullOnDelete();
            $table->foreignId('rubric_id')->nullable()->constrained('assessment_rubrics')->nullOnDelete();
            $table->foreignId('asesi_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('assessor_id')->constrained('users')->cascadeOnDelete();
            // pending, in_progress, submitted_for_validation, approved, revision_required
            $table->string('status', 32)->default('pending')->index();
            $table->decimal('objective_score', 6, 2)->default(0);
            $table->decimal('manual_score', 6, 2)->default(0);
            $table->decimal('final_score', 6, 2)->default(0);
            $table->string('recommendation', 32)->nullable(); // competent, not_yet_competent, needs_review
            $table->longText('feedback_for_learner')->nullable();
            $table->longText('assessor_notes')->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->timestamp('graded_at')->nullable();
            $table->timestamps();

            $table->index(['assessor_id', 'status']);
            $table->index(['asesi_id', 'program_id']);
        });

        Schema::create('assessment_scores', function (Blueprint $table) {
            $table->id();
            $table->foreignId('assessment_id')->constrained('assessments')->cascadeOnDelete();
            $table->string('criterion_key', 80);
            $table->string('criterion_label', 180);
            $table->decimal('max_score', 6, 2)->default(25);
            $table->decimal('score', 6, 2)->default(0);
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->unique(['assessment_id', 'criterion_key']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('assessment_scores');
        Schema::dropIfExists('assessments');
        Schema::dropIfExists('assessor_assignments');
        Schema::dropIfExists('assessment_rubrics');
    }
};
