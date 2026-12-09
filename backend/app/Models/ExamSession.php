<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class ExamSession extends Model
{
    protected $fillable = [
        'exam_id',
        'user_id',
        'exam_token_id',
        'attempt_number',
        'status',
        'started_at',
        'expires_at',
        'submitted_at',
        'last_autosave_at',
        'last_heartbeat_at',
        'connection_status',
        'question_order_json',
        'objective_score',
        'manual_score',
        'total_score',
        'passed',
        'warning_count',
        'tab_switch_count',
        'fullscreen_exit_count',
        'violation_status',
        'ip_address',
        'device_info',
        'browser_info',
    ];

    protected $casts = [
        'started_at' => 'datetime',
        'expires_at' => 'datetime',
        'submitted_at' => 'datetime',
        'last_autosave_at' => 'datetime',
        'last_heartbeat_at' => 'datetime',
        'question_order_json' => 'array',
        'objective_score' => 'float',
        'manual_score' => 'float',
        'total_score' => 'float',
        'passed' => 'boolean',
    ];

    public function exam(): BelongsTo
    {
        return $this->belongsTo(Exam::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function token(): BelongsTo
    {
        return $this->belongsTo(ExamToken::class, 'exam_token_id');
    }

    public function answers(): HasMany
    {
        return $this->hasMany(ExamAnswer::class);
    }

    public function activityLogs(): HasMany
    {
        return $this->hasMany(ExamActivityLog::class)->orderByDesc('occurred_at');
    }

    public function assessment(): HasOne
    {
        return $this->hasOne(Assessment::class);
    }
}
