<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ValidationRequest extends Model
{
    protected $fillable = [
        'target_type',
        'target_id',
        'program_id',
        'asesi_id',
        'assessor_id',
        'title',
        'summary',
        'status',
        'priority',
        'submitted_by',
        'validated_by',
        'submitted_at',
        'validated_at',
        'decision_reason',
        'validator_notes',
        'payload_snapshot_json',
    ];

    protected $casts = [
        'submitted_at' => 'datetime',
        'validated_at' => 'datetime',
        'payload_snapshot_json' => 'array',
    ];

    public function program(): BelongsTo
    {
        return $this->belongsTo(LearningProgram::class, 'program_id');
    }

    public function asesi(): BelongsTo
    {
        return $this->belongsTo(User::class, 'asesi_id');
    }

    public function assessor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assessor_id');
    }

    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by');
    }

    public function validator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'validated_by');
    }

    public function logs(): HasMany
    {
        return $this->hasMany(ValidationLog::class)->orderByDesc('created_at');
    }
}
