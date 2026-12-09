<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Assessment extends Model
{
    protected $fillable = [
        'program_id',
        'exam_id',
        'exam_session_id',
        'submission_id',
        'rubric_id',
        'asesi_id',
        'assessor_id',
        'status',
        'objective_score',
        'manual_score',
        'final_score',
        'recommendation',
        'feedback_for_learner',
        'assessor_notes',
        'submitted_at',
        'graded_at',
    ];

    protected $casts = [
        'objective_score' => 'float',
        'manual_score' => 'float',
        'final_score' => 'float',
        'submitted_at' => 'datetime',
        'graded_at' => 'datetime',
    ];

    public function program(): BelongsTo
    {
        return $this->belongsTo(LearningProgram::class, 'program_id');
    }

    public function exam(): BelongsTo
    {
        return $this->belongsTo(Exam::class);
    }

    public function examSession(): BelongsTo
    {
        return $this->belongsTo(ExamSession::class);
    }

    public function submission(): BelongsTo
    {
        return $this->belongsTo(Submission::class);
    }

    public function rubric(): BelongsTo
    {
        return $this->belongsTo(AssessmentRubric::class, 'rubric_id');
    }

    public function asesi(): BelongsTo
    {
        return $this->belongsTo(User::class, 'asesi_id');
    }

    public function assessor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assessor_id');
    }

    public function scores(): HasMany
    {
        return $this->hasMany(AssessmentScore::class);
    }
}
