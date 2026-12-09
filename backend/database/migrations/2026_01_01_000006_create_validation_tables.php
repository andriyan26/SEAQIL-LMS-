<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('validation_requests', function (Blueprint $table) {
            $table->id();
            // learning_progress, module_completion, assignment, exam_result, assessment, document
            $table->string('target_type', 48)->index();
            $table->unsignedBigInteger('target_id')->index();
            $table->foreignId('program_id')->nullable()->constrained('learning_programs')->nullOnDelete();
            $table->foreignId('asesi_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('assessor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('title', 220);
            $table->text('summary')->nullable();
            // pending, in_review, approved, rejected, revision_required
            $table->string('status', 32)->default('pending')->index();
            $table->string('priority', 24)->default('normal'); // low, normal, high
            $table->foreignId('submitted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('validated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('submitted_at')->useCurrent();
            $table->timestamp('validated_at')->nullable();
            $table->text('decision_reason')->nullable();
            $table->text('validator_notes')->nullable();
            $table->json('payload_snapshot_json')->nullable();
            $table->timestamps();

            $table->index(['status', 'program_id']);
            $table->index(['target_type', 'target_id']);
        });

        Schema::create('validation_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('validation_request_id')->constrained('validation_requests')->cascadeOnDelete();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('previous_status', 32)->nullable();
            $table->string('new_status', 32)->index();
            $table->text('notes')->nullable();
            $table->text('decision_reason')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('validation_logs');
        Schema::dropIfExists('validation_requests');
    }
};
