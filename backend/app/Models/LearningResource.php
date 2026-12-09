<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LearningResource extends Model
{
    protected $fillable = [
        'lesson_id',
        'course_id',
        'title',
        'resource_type',
        'file_path',
        'external_url',
        'mime_type',
        'file_size',
        'is_downloadable',
        'uploaded_by',
    ];

    protected $casts = [
        'is_downloadable' => 'boolean',
    ];

    public function lesson(): BelongsTo
    {
        return $this->belongsTo(Lesson::class);
    }

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }
}
