<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Enforces Role-Based Access Control (RBAC) strictly at backend level.
 */
class EnsureRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();
        if (!$user) {
            return response()->json([
                'message' => 'Autentikasi diperlukan untuk mengakses sumber daya ini.',
            ], 401);
        }

        $userRole = strtoupper((string) ($user->role?->code ?? ''));
        $allowed = array_map('strtoupper', $roles);

        if (!in_array($userRole, $allowed, true)) {
            return response()->json([
                'message' => 'Akses ditolak. Peran Anda tidak memiliki kewenangan untuk fitur ini.',
                'required_roles' => $allowed,
            ], 403);
        }

        return $next($request);
    }
}
