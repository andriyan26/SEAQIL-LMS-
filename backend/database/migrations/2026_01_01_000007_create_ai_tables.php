<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ai_conversations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('program_id')->nullable()->constrained('learning_programs')->nullOnDelete();
            // tutor, summarizer, quiz_generator, translator, conversation, writing_assistant, recommendation, feedback, document_qa, analytics
            $table->string('mode', 40)->default('tutor')->index();
            $table->string('title', 200)->default('Percakapan Baru');
            $table->string('language', 40)->default('id');
            $table->boolean('is_archived')->default(false);
            $table->timestamp('last_message_at')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'mode']);
        });

        Schema::create('ai_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('conversation_id')->constrained('ai_conversations')->cascadeOnDelete();
            $table->string('role', 24); // user, assistant, system
            $table->longText('content');
            $table->json('sources_json')->nullable();
            $table->unsignedInteger('token_count')->default(0);
            $table->unsignedInteger('latency_ms')->default(0);
            $table->string('provider', 40)->default('seaqil-rag');
            $table->timestamps();
        });

        Schema::create('ai_documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('program_id')->nullable()->constrained('learning_programs')->nullOnDelete();
            $table->foreignId('course_id')->nullable()->constrained('courses')->nullOnDelete();
            $table->string('title', 220);
            $table->string('source_type', 32)->default('text'); // text, pdf, markdown, lesson
            $table->string('file_path', 500)->nullable();
            $table->longText('raw_text');
            $table->unsignedInteger('chunk_count')->default(0);
            $table->string('status', 32)->default('indexed')->index(); // pending, indexed, failed
            $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('document_embeddings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('document_id')->constrained('ai_documents')->cascadeOnDelete();
            $table->unsignedInteger('chunk_index')->default(0);
            $table->longText('chunk_text');
            $table->json('keywords_json')->nullable();
            $table->longText('embedding_json'); // 64-dim normalized float vector (pgvector compatible in PostgreSQL)
            $table->unsignedInteger('token_count')->default(0);
            $table->timestamps();

            $table->index(['document_id', 'chunk_index']);
        });

        Schema::create('ai_usage_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('mode', 40)->index();
            $table->string('provider', 40)->default('seaqil-rag');
            $table->string('model', 80)->default('seaqil-rag-v1');
            $table->unsignedInteger('prompt_tokens')->default(0);
            $table->unsignedInteger('completion_tokens')->default(0);
            $table->unsignedInteger('total_tokens')->default(0);
            $table->decimal('estimated_cost_usd', 10, 6)->default(0);
            $table->unsignedInteger('latency_ms')->default(0);
            $table->string('status', 32)->default('success')->index(); // success, blocked_active_exam, rate_limited, fallback, error
            $table->string('blocked_reason', 255)->nullable();
            $table->timestamps();

            $table->index(['user_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ai_usage_logs');
        Schema::dropIfExists('document_embeddings');
        Schema::dropIfExists('ai_documents');
        Schema::dropIfExists('ai_messages');
        Schema::dropIfExists('ai_conversations');
    }
};
