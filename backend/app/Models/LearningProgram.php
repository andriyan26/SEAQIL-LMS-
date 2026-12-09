<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class LearningProgram extends Model
{
    protected $fillable = [
        'code',
        'title',
        'slug',
        'description',
        'language',
        'level',
        'category',
        'status',
        'thumbnail_url',
        'start_date',
        'end_date',
        'passing_score',
        'require_validation',
        'validation_policy_json',
        'created_by',
    ];

    protected $casts = [
        'start_date' => 'date',
        'end_date' => 'date',
        'passing_score' => 'float',
        'require_validation' => 'boolean',
        'validation_policy_json' => 'array',
    ];

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function courses(): HasMany
    {
        return $this->hasMany(Course::class, 'program_id')->orderBy('order_index');
    }

    public function classes(): HasMany
    {
        return $this->hasMany(LearningClass::class, 'program_id');
    }

    public function enrollments(): HasMany
    {
        return $this->hasMany(Enrollment::class, 'program_id');
    }

    public function exams(): HasMany
    {
        return $this->hasMany(Exam::class, 'program_id');
    }

    public function rubrics(): HasMany
    {
        return $this->hasMany(AssessmentRubric::class, 'program_id');
    }

    public function certificates(): HasMany
    {
        return $this->hasMany(Certificate::class, 'program_id');
    }
}
