<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class AiDocument extends Model
{
    protected $fillable = [
        'program_id',
        'course_id',
        'title',
        'source_type',
        'file_path',
        'raw_text',
        'chunk_count',
        'status',
        'uploaded_by',
    ];

    public function program(): BelongsTo
    {
        return $this->belongsTo(LearningProgram::class, 'program_id');
    }

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }

    public function embeddings(): HasMany
    {
        return $this->hasMany(DocumentEmbedding::class, 'document_id');
    }
}
