<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TokenUsage extends Model
{
    protected $fillable = [
        'exam_token_id',
        'user_id',
        'exam_session_id',
        'ip_address',
        'user_agent',
        'used_at',
    ];

    protected $casts = [
        'used_at' => 'datetime',
    ];

    public function token(): BelongsTo
    {
        return $this->belongsTo(ExamToken::class, 'exam_token_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function session(): BelongsTo
    {
        return $this->belongsTo(ExamSession::class, 'exam_session_id');
    }
}
