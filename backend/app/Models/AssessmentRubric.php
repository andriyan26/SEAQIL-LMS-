<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AssessmentRubric extends Model
{
    protected $fillable = [
        'program_id',
        'course_id',
        'title',
        'description',
        'criteria_json',
        'max_total_score',
        'created_by',
    ];

    protected $casts = [
        'criteria_json' => 'array',
        'max_total_score' => 'float',
    ];

    public function program(): BelongsTo
    {
        return $this->belongsTo(LearningProgram::class, 'program_id');
    }
}
