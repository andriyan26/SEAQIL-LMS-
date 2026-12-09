<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Reads the HttpOnly session token cookie and translates it to a Bearer header
 * for Sanctum authentication so sensitive tokens never touch localStorage.
 */
class AttachCookieBearerToken
{
    public function handle(Request $request, Closure $next): Response
    {
        if (!$request->bearerToken()) {
            $cookieName = config('seaqil.cookie_name', 'seaqil_session_token');
            $token = $request->cookie($cookieName);
            if (is_string($token) && $token !== '') {
                $request->headers->set('Authorization', 'Bearer ' . $token);
            }
        }

        return $next($request);
    }
}
