<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('exams', function (Blueprint $table) {
            $table->id();
            $table->foreignId('program_id')->constrained('learning_programs')->cascadeOnDelete();
            $table->foreignId('course_id')->nullable()->constrained('courses')->nullOnDelete();
            $table->foreignId('class_id')->nullable()->constrained('classes')->nullOnDelete();
            $table->string('code', 40)->unique();
            $table->string('title', 220);
            $table->text('description')->nullable();
            $table->longText('instructions')->nullable();
            $table->timestamp('start_time')->nullable()->index();
            $table->timestamp('end_time')->nullable()->index();
            $table->unsignedInteger('duration_minutes')->default(60);
            $table->decimal('passing_grade', 5, 2)->default(75.00);
            $table->unsignedInteger('question_count')->default(10);
            $table->unsignedSmallInteger('max_attempts')->default(1);
            $table->boolean('randomize_questions')->default(true);
            $table->boolean('randomize_options')->default(true);
            $table->boolean('require_token')->default(true);
            $table->boolean('publish_results')->default(true);
            $table->json('proctoring_policy_json')->nullable();
            $table->string('status', 32)->default('published')->index(); // draft, published, ongoing, closed
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('questions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('exam_id')->nullable()->constrained('exams')->cascadeOnDelete();
            $table->foreignId('course_id')->nullable()->constrained('courses')->nullOnDelete();
            $table->string('category', 100)->default('Umum')->index();
            // multiple_choice, true_false, short_answer, essay, file_upload
            $table->string('question_type', 32)->default('multiple_choice')->index();
            $table->string('difficulty', 24)->default('medium')->index(); // easy, medium, hard
            $table->decimal('weight', 6, 2)->default(10.00);
            $table->longText('prompt');
            $table->text('explanation')->nullable();
            $table->text('correct_answer_text')->nullable();
            $table->json('metadata_json')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('question_options', function (Blueprint $table) {
            $table->id();
            $table->foreignId('question_id')->constrained('questions')->cascadeOnDelete();
            $table->string('option_label', 8)->default('A');
            $table->text('option_text');
            $table->boolean('is_correct')->default(false);
            $table->unsignedSmallInteger('order_index')->default(1);
            $table->timestamps();
        });

        Schema::create('exam_tokens', function (Blueprint $table) {
            $table->id();
            $table->foreignId('exam_id')->constrained('exams')->cascadeOnDelete();
            $table->string('token_hash', 128)->unique();
            $table->string('token_preview', 24)->index();
            $table->text('token_encrypted');
            $table->string('label', 120)->nullable();
            $table->unsignedInteger('max_uses')->default(100);
            $table->unsignedInteger('max_participants')->default(100);
            $table->unsignedInteger('used_count')->default(0);
            $table->timestamp('expires_at')->nullable()->index();
            $table->boolean('is_active')->default(true)->index();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('exam_sessions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('exam_id')->constrained('exams')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('exam_token_id')->nullable()->constrained('exam_tokens')->nullOnDelete();
            $table->unsignedSmallInteger('attempt_number')->default(1);
            // in_progress, submitted, auto_submitted, terminated, graded
            $table->string('status', 32)->default('in_progress')->index();
            $table->timestamp('started_at')->useCurrent();
            $table->timestamp('expires_at')->index();
            $table->timestamp('submitted_at')->nullable();
            $table->timestamp('last_autosave_at')->nullable();
            $table->timestamp('last_heartbeat_at')->nullable();
            $table->string('connection_status', 24)->default('online')->index();
            $table->json('question_order_json')->nullable();
            $table->decimal('objective_score', 6, 2)->default(0);
            $table->decimal('manual_score', 6, 2)->default(0);
            $table->decimal('total_score', 6, 2)->default(0);
            $table->boolean('passed')->nullable();
            $table->unsignedSmallInteger('warning_count')->default(0);
            $table->unsignedSmallInteger('tab_switch_count')->default(0);
            $table->unsignedSmallInteger('fullscreen_exit_count')->default(0);
            // normal, warning_1, warning_2, warning_3, escalated, terminated
            $table->string('violation_status', 32)->default('normal')->index();
            $table->string('ip_address', 45)->nullable();
            $table->string('device_info', 120)->nullable();
            $table->string('browser_info', 120)->nullable();
            $table->timestamps();

            $table->index(['exam_id', 'user_id', 'status']);
        });

        Schema::create('token_usages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('exam_token_id')->constrained('exam_tokens')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('exam_session_id')->nullable()->constrained('exam_sessions')->nullOnDelete();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->timestamp('used_at')->useCurrent();
            $table->timestamps();

            $table->index(['exam_token_id', 'user_id']);
        });

        Schema::create('exam_answers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('exam_session_id')->constrained('exam_sessions')->cascadeOnDelete();
            $table->foreignId('question_id')->constrained('questions')->cascadeOnDelete();
            $table->foreignId('selected_option_id')->nullable()->constrained('question_options')->nullOnDelete();
            $table->longText('answer_text')->nullable();
            $table->string('file_path', 500)->nullable();
            $table->boolean('is_flagged')->default(false);
            $table->boolean('is_correct')->nullable();
            $table->decimal('auto_score', 6, 2)->default(0);
            $table->decimal('manual_score', 6, 2)->nullable();
            $table->text('assessor_comment')->nullable();
            $table->timestamp('saved_at')->useCurrent();
            $table->unsignedInteger('version')->default(1);
            $table->timestamps();

            $table->unique(['exam_session_id', 'question_id']);
        });

        Schema::create('exam_activity_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('exam_session_id')->constrained('exam_sessions')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('exam_id')->constrained('exams')->cascadeOnDelete();
            // visibility_hidden, visibility_visible, window_blur, window_focus, fullscreen_exit, fullscreen_enter, offline, online, heartbeat, autosave, session_started, session_submitted, escalated, terminated
            $table->string('event_type', 48)->index();
            $table->string('severity', 24)->default('info')->index(); // info, warning, critical
            $table->string('device_info', 120)->nullable();
            $table->string('browser_info', 120)->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->json('metadata_json')->nullable();
            $table->timestamp('occurred_at')->useCurrent()->index();
            $table->timestamps();

            $table->index(['exam_session_id', 'occurred_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('exam_activity_logs');
        Schema::dropIfExists('exam_answers');
        Schema::dropIfExists('token_usages');
        Schema::dropIfExists('exam_sessions');
        Schema::dropIfExists('exam_tokens');
        Schema::dropIfExists('question_options');
        Schema::dropIfExists('questions');
        Schema::dropIfExists('exams');
    }
};
