<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ValidationLog extends Model
{
    protected $fillable = [
        'validation_request_id',
        'actor_id',
        'previous_status',
        'new_status',
        'notes',
        'decision_reason',
    ];

    public function request(): BelongsTo
    {
        return $this->belongsTo(ValidationRequest::class, 'validation_request_id');
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }
}
