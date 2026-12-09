<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('certificates', function (Blueprint $table) {
            $table->id();
            $table->string('certificate_number', 80)->unique();
            $table->string('verification_code', 64)->unique();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('program_id')->constrained('learning_programs')->cascadeOnDelete();
            $table->foreignId('validation_request_id')->nullable()->constrained('validation_requests')->nullOnDelete();
            $table->string('recipient_name', 160);
            $table->string('program_title', 220);
            $table->decimal('score', 6, 2)->nullable();
            $table->string('grade', 32)->nullable();
            $table->string('issued_by_name', 160)->default('Dr. R. Diana Indriyanti');
            $table->string('issued_by_title', 160)->default('Direktur SEAMEO QITEP in Language');
            $table->timestamp('issued_at')->useCurrent();
            $table->timestamp('expires_at')->nullable();
            $table->string('template_code', 40)->default('seaqil-official-v1');
            $table->string('status', 24)->default('active')->index(); // active, revoked
            $table->json('metadata_json')->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'program_id']);
        });

        Schema::create('notifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            // enrollment, material, schedule, exam_reminder, exam_token, exam_result, assignment, revision, validation, certificate, system
            $table->string('category', 40)->default('system')->index();
            $table->string('title', 200);
            $table->text('message');
            $table->string('action_url', 255)->nullable();
            $table->json('data_json')->nullable();
            $table->boolean('is_read')->default(false)->index();
            $table->timestamp('read_at')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'is_read', 'created_at']);
        });

        Schema::create('audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('role_name', 32)->nullable()->index();
            $table->string('action', 100)->index();
            $table->string('entity_type', 80)->nullable()->index();
            $table->unsignedBigInteger('entity_id')->nullable();
            $table->text('description')->nullable();
            $table->json('old_values_json')->nullable();
            $table->json('new_values_json')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->timestamps();

            $table->index(['entity_type', 'entity_id']);
            $table->index('created_at');
        });

        Schema::create('system_settings', function (Blueprint $table) {
            $table->id();
            $table->string('key', 100)->unique();
            $table->string('group', 60)->default('general')->index();
            $table->text('value')->nullable();
            $table->string('value_type', 24)->default('string'); // string, boolean, integer, json
            $table->string('description', 255)->nullable();
            $table->boolean('is_public')->default(false);
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('jobs', function (Blueprint $table) {
            $table->bigIncrements('id');
            $table->string('queue')->index();
            $table->longText('payload');
            $table->unsignedTinyInteger('attempts');
            $table->unsignedInteger('reserved_at')->nullable();
            $table->unsignedInteger('available_at');
            $table->unsignedInteger('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('jobs');
        Schema::dropIfExists('system_settings');
        Schema::dropIfExists('audit_logs');
        Schema::dropIfExists('notifications');
        Schema::dropIfExists('certificates');
    }
};
