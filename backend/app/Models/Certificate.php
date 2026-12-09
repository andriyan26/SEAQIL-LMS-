<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Certificate extends Model
{
    protected $fillable = [
        'certificate_number',
        'verification_code',
        'user_id',
        'program_id',
        'validation_request_id',
        'recipient_name',
        'program_title',
        'score',
        'grade',
        'issued_by_name',
        'issued_by_title',
        'issued_at',
        'expires_at',
        'template_code',
        'status',
        'metadata_json',
    ];

    protected $casts = [
        'score' => 'float',
        'issued_at' => 'datetime',
        'expires_at' => 'datetime',
        'metadata_json' => 'array',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function program(): BelongsTo
    {
        return $this->belongsTo(LearningProgram::class, 'program_id');
    }

    public function validationRequest(): BelongsTo
    {
        return $this->belongsTo(ValidationRequest::class);
    }
}
