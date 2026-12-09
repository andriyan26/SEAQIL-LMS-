<?php

namespace App\Services;

use App\Events\NotificationCreated;
use App\Models\AppNotification;

class NotificationService
{
    public static function notify(
        int $userId,
        string $category,
        string $title,
        string $message,
        ?string $actionUrl = null,
        ?array $data = null
    ): AppNotification {
        $notification = AppNotification::create([
            'user_id' => $userId,
            'category' => $category,
            'title' => $title,
            'message' => $message,
            'action_url' => $actionUrl,
            'data_json' => $data,
            'is_read' => false,
        ]);

        try {
            event(new NotificationCreated($notification));
        } catch (\Throwable $e) {
            // Broadcast channel optional in offline/local environments
        }

        return $notification;
    }
}
