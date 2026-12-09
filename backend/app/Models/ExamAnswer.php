<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ExamAnswer extends Model
{
    protected $fillable = [
        'exam_session_id',
        'question_id',
        'selected_option_id',
        'answer_text',
        'file_path',
        'is_flagged',
        'is_correct',
        'auto_score',
        'manual_score',
        'assessor_comment',
        'saved_at',
        'version',
    ];

    protected $casts = [
        'is_flagged' => 'boolean',
        'is_correct' => 'boolean',
        'auto_score' => 'float',
        'manual_score' => 'float',
        'saved_at' => 'datetime',
    ];

    public function session(): BelongsTo
    {
        return $this->belongsTo(ExamSession::class, 'exam_session_id');
    }

    public function question(): BelongsTo
    {
        return $this->belongsTo(Question::class);
    }

    public function selectedOption(): BelongsTo
    {
        return $this->belongsTo(QuestionOption::class, 'selected_option_id');
    }
}
