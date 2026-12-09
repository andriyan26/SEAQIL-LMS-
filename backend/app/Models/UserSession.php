<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UserSession extends Model
{
    protected $fillable = [
        'user_id',
        'token_id',
        'session_hash',
        'ip_address',
        'user_agent',
        'device_name',
        'browser_name',
        'platform',
        'remember_me',
        'last_activity_at',
        'expires_at',
        'revoked_at',
    ];

    protected $casts = [
        'remember_me' => 'boolean',
        'last_activity_at' => 'datetime',
        'expires_at' => 'datetime',
        'revoked_at' => 'datetime',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
