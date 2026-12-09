<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AppNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = AppNotification::where('user_id', $user->id);

        if ($category = $request->string('category')->trim()->toString()) {
            $query->where('category', $category);
        }
        if ($request->boolean('unread_only', false)) {
            $query->where('is_read', false);
        }

        $items = $query->orderByDesc('created_at')->limit(50)->get();
        $unreadCount = AppNotification::where('user_id', $user->id)->where('is_read', false)->count();

        return response()->json([
            'data' => $items,
            'unread_count' => $unreadCount,
        ]);
    }

    public function markRead(Request $request, int $id): JsonResponse
    {
        $n = AppNotification::where('user_id', $request->user()->id)->findOrFail($id);
        $n->update(['is_read' => true, 'read_at' => now()]);
        return response()->json(['message' => 'Notifikasi ditandai sudah dibaca.']);
    }

    public function markAllRead(Request $request): JsonResponse
    {
        AppNotification::where('user_id', $request->user()->id)
            ->where('is_read', false)
            ->update(['is_read' => true, 'read_at' => now()]);

        return response()->json(['message' => 'Seluruh notifikasi ditandai sudah dibaca.']);
    }
}
