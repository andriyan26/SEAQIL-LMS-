<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Exam extends Model
{
    protected $fillable = [
        'program_id',
        'course_id',
        'class_id',
        'code',
        'title',
        'description',
        'instructions',
        'start_time',
        'end_time',
        'duration_minutes',
        'passing_grade',
        'question_count',
        'max_attempts',
        'randomize_questions',
        'randomize_options',
        'require_token',
        'publish_results',
        'proctoring_policy_json',
        'status',
        'created_by',
    ];

    protected $casts = [
        'start_time' => 'datetime',
        'end_time' => 'datetime',
        'passing_grade' => 'float',
        'randomize_questions' => 'boolean',
        'randomize_options' => 'boolean',
        'require_token' => 'boolean',
        'publish_results' => 'boolean',
        'proctoring_policy_json' => 'array',
    ];

    public function program(): BelongsTo
    {
        return $this->belongsTo(LearningProgram::class, 'program_id');
    }

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    public function learningClass(): BelongsTo
    {
        return $this->belongsTo(LearningClass::class, 'class_id');
    }

    public function questions(): HasMany
    {
        return $this->hasMany(Question::class);
    }

    public function tokens(): HasMany
    {
        return $this->hasMany(ExamToken::class);
    }

    public function sessions(): HasMany
    {
        return $this->hasMany(ExamSession::class);
    }
}
