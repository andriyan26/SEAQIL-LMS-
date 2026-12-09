<?php

namespace App\Http\Middleware;

use App\Models\UserSession;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Verifies account status and session expiration on every authenticated request.
 */
class EnsureAccountActive
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if (!$user) {
            return response()->json(['message' => 'Sesi tidak valid.'], 401);
        }

        if ($user->status === 'pending_verification') {
            return response()->json([
                'message' => 'Akun Anda memerlukan verifikasi email sebelum melanjutkan.',
                'account_status' => 'pending_verification',
            ], 403);
        }

        if (in_array($user->status, ['inactive', 'suspended', 'locked'], true)) {
            return response()->json([
                'message' => 'Akun Anda sedang ' . $user->status . '. Silakan hubungi administrator SEAQIL.',
                'account_status' => $user->status,
            ], 403);
        }

        $accessToken = $user->currentAccessToken();
        if ($accessToken && isset($accessToken->id)) {
            $session = UserSession::where('token_id', $accessToken->id)->first();
            if ($session) {
                if ($session->revoked_at !== null || ($session->expires_at && $session->expires_at->isPast())) {
                    $accessToken->delete();
                    return response()->json([
                        'message' => 'Sesi Anda telah berakhir. Silakan masuk kembali.',
                    ], 401);
                }
                $session->forceFill(['last_activity_at' => now()])->save();
            }
        }

        return $next($request);
    }
}
