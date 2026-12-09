<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DocumentEmbedding extends Model
{
    protected $fillable = [
        'document_id',
        'chunk_index',
        'chunk_text',
        'keywords_json',
        'embedding_json',
        'token_count',
    ];

    protected $casts = [
        'keywords_json' => 'array',
        'embedding_json' => 'array',
    ];

    public function document(): BelongsTo
    {
        return $this->belongsTo(AiDocument::class, 'document_id');
    }
}
