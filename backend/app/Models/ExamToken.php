<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ExamToken extends Model
{
    protected $fillable = [
        'exam_id',
        'token_hash',
        'token_preview',
        'token_encrypted',
        'label',
        'max_uses',
        'max_participants',
        'used_count',
        'expires_at',
        'is_active',
        'created_by',
    ];

    protected $hidden = ['token_hash', 'token_encrypted'];

    protected $casts = [
        'expires_at' => 'datetime',
        'is_active' => 'boolean',
    ];

    public function exam(): BelongsTo
    {
        return $this->belongsTo(Exam::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function usages(): HasMany
    {
        return $this->hasMany(TokenUsage::class);
    }
}
