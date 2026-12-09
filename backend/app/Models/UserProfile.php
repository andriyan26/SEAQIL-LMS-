<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UserProfile extends Model
{
    protected $fillable = [
        'user_id',
        'member_code',
        'institution',
        'department',
        'language_specialty',
        'phone',
        'country',
        'bio',
        'avatar_url',
        'preferences_json',
    ];

    protected $casts = [
        'preferences_json' => 'array',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
