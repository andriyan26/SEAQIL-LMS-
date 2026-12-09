<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Lesson extends Model
{
    protected $fillable = [
        'module_id',
        'title',
        'slug',
        'content_type',
        'content_body',
        'media_url',
        'duration_minutes',
        'order_index',
        'is_downloadable',
        'is_published',
        'interactive_config_json',
    ];

    protected $casts = [
        'is_downloadable' => 'boolean',
        'is_published' => 'boolean',
        'interactive_config_json' => 'array',
    ];

    public function module(): BelongsTo
    {
        return $this->belongsTo(Module::class);
    }

    public function resources(): HasMany
    {
        return $this->hasMany(LearningResource::class);
    }

    public function progressRecords(): HasMany
    {
        return $this->hasMany(LessonProgress::class);
    }
}
