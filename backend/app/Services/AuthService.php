<?php

namespace App\Services;

use App\Models\EmailVerification;
use App\Models\LoginLog;
use App\Models\PasswordResetToken;
use App\Models\SystemSetting;
use App\Models\User;
use App\Models\UserSession;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class AuthService
{
    public function parseUserAgent(?string $ua): array
    {
        $ua = $ua ?? 'Unknown';
        $browser = 'Browser Lainnya';
        if (str_contains($ua, 'Edg/')) $browser = 'Microsoft Edge';
        elseif (str_contains($ua, 'Chrome/')) $browser = 'Google Chrome';
        elseif (str_contains($ua, 'Firefox/')) $browser = 'Mozilla Firefox';
        elseif (str_contains($ua, 'Safari/')) $browser = 'Apple Safari';
        elseif (str_contains($ua, 'k6/')) $browser = 'k6 Load Runner';

        $platform = 'Unknown OS';
        if (str_contains($ua, 'Windows')) $platform = 'Windows';
        elseif (str_contains($ua, 'Mac OS')) $platform = 'macOS';
        elseif (str_contains($ua, 'Android')) $platform = 'Android';
        elseif (str_contains($ua, 'iPhone') || str_contains($ua, 'iPad')) $platform = 'iOS';
        elseif (str_contains($ua, 'Linux')) $platform = 'Linux';

        $device = (str_contains($ua, 'Mobile') || str_contains($ua, 'Android') || str_contains($ua, 'iPhone'))
            ? 'Mobile Device'
            : 'Desktop / Laptop';

        return [
            'browser' => $browser,
            'platform' => $platform,
            'device' => $device . ' (' . $platform . ')',
        ];
    }

    public function recordLoginLog(?User $user, string $identifier, string $status, ?string $reason, Request $request): void
    {
        $parsed = $this->parseUserAgent($request->userAgent());
        LoginLog::create([
            'user_id' => $user?->id,
            'login_identifier' => $identifier,
            'status' => $status,
            'failure_reason' => $reason,
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'device_info' => $parsed['device'],
            'browser_info' => $parsed['browser'],
            'logged_in_at' => now(),
        ]);
    }

    public function issueSession(User $user, bool $remember, Request $request): array
    {
        $ttlMinutes = $remember
            ? (int) config('seaqil.security.remember_ttl_minutes', 10080)
            : (int) config('seaqil.security.session_ttl_minutes', 480);

        $expiresAt = now()->addMinutes($ttlMinutes);
        $tokenResult = $user->createToken('seaqil-web', [$user->role->code], $expiresAt);
        $parsed = $this->parseUserAgent($request->userAgent());

        $session = UserSession::create([
            'user_id' => $user->id,
            'token_id' => $tokenResult->accessToken->id,
            'session_hash' => hash('sha256', $tokenResult->plainTextToken),
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'device_name' => $parsed['device'],
            'browser_name' => $parsed['browser'],
            'platform' => $parsed['platform'],
            'remember_me' => $remember,
            'last_activity_at' => now(),
            'expires_at' => $expiresAt,
        ]);

        $user->forceFill([
            'failed_login_attempts' => 0,
            'locked_until' => null,
            'last_login_at' => now(),
        ])->save();

        return [
            'plain_token' => $tokenResult->plainTextToken,
            'session' => $session,
            'ttl_minutes' => $ttlMinutes,
            'expires_at' => $expiresAt,
        ];
    }

    public function createEmailVerification(User $user, Request $request): string
    {
        $pair = $this->createEmailVerificationWithCode($user, $request);
        return $pair['token'];
    }

    public function createEmailVerificationWithCode(User $user, Request $request): array
    {
        $rawToken = Str::random(64);
        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        $expiresAt = now()->addMinutes((int) config('seaqil.security.email_verification_ttl_minutes', 60));

        // Link token record
        EmailVerification::create([
            'user_id' => $user->id,
            'token_hash' => hash('sha256', $rawToken),
            'expires_at' => $expiresAt,
            'ip_address' => $request->ip(),
        ]);

        // Scoped 6-digit code record (hashed with email + code, never stored plaintext)
        EmailVerification::create([
            'user_id' => $user->id,
            'token_hash' => hash('sha256', strtolower($user->email) . ':code:' . $code),
            'expires_at' => $expiresAt,
            'ip_address' => $request->ip(),
        ]);

        $verifyUrl = rtrim((string) env('FRONTEND_URL', 'http://localhost:3000'), '/') . '/verify-email?token=' . $rawToken;
        Log::info('[SEAQIL Email Verification] ' . $user->email . ' => Code: ' . $code . ' | URL: ' . $verifyUrl);

        return ['token' => $rawToken, 'code' => $code];
    }

    public function createPasswordReset(string $email): string
    {
        PasswordResetToken::where('email', $email)->whereNull('used_at')->delete();
        $rawToken = Str::random(64);

        PasswordResetToken::create([
            'email' => $email,
            'token' => hash('sha256', $rawToken),
            'expires_at' => now()->addMinutes((int) config('seaqil.security.password_reset_ttl_minutes', 30)),
            'created_at' => now(),
        ]);

        $resetUrl = rtrim((string) env('FRONTEND_URL', 'http://localhost:3000'), '/') . '/forgot-password?token=' . $rawToken . '&email=' . urlencode($email);
        Log::info('[SEAQIL Password Reset] ' . $email . ' => ' . $resetUrl);

        return $rawToken;
    }

    public function issueOtp(User $user): string
    {
        $otp = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        $user->forceFill([
            'otp_code_hash' => Hash::make($otp),
            'otp_expires_at' => now()->addMinutes((int) config('seaqil.security.otp_ttl_minutes', 10)),
            'otp_attempts' => 0,
            'otp_last_sent_at' => now(),
        ])->save();

        Log::info('[SEAQIL Email OTP] ' . $user->email . ' => OTP: ' . $otp);
        return $otp;
    }

    public function requiresOtp(User $user): bool
    {
        if ($user->otp_enabled) {
            return true;
        }
        $policy = SystemSetting::getValue('auth.otp_required_roles', []);
        if (is_array($policy) && in_array(strtoupper((string) $user->role?->code), $policy, true)) {
            return true;
        }
        return false;
    }

    public function verifyTwoFactorOrRecovery(User $user, string $code): bool
    {
        if (!$user->two_factor_secret) {
            return false;
        }
        $secret = Crypt::decryptString($user->two_factor_secret);
        if (TotpService::verifyCode($secret, $code)) {
            return true;
        }

        // Check recovery codes (hashed)
        if ($user->two_factor_recovery_codes) {
            $hashes = json_decode(Crypt::decryptString($user->two_factor_recovery_codes), true) ?: [];
            $normalized = strtoupper(trim($code));
            foreach ($hashes as $idx => $hash) {
                if (Hash::check($normalized, $hash)) {
                    unset($hashes[$idx]);
                    $user->forceFill([
                        'two_factor_recovery_codes' => Crypt::encryptString(json_encode(array_values($hashes))),
                    ])->save();
                    return true;
                }
            }
        }
        return false;
    }

    public function redirectPathForRole(?string $roleCode): string
    {
        return match (strtoupper((string) $roleCode)) {
            'ADMIN' => '/admin',
            'ASESOR' => '/asesor',
            default => '/asesi',
        };
    }

    public function formatUserPayload(User $user): array
    {
        $user->loadMissing(['role.permissions', 'profile']);
        return [
            'id' => $user->id,
            'name' => $user->name,
            'username' => $user->username,
            'email' => $user->email,
            'email_verified' => $user->email_verified_at !== null,
            'email_verified_at' => $user->email_verified_at?->toIso8601String(),
            'status' => $user->status,
            'user_group' => $user->user_group,
            'role' => $user->role?->code,
            'role_name' => $user->role?->name,
            'permissions' => $user->role?->permissions?->pluck('code')->values() ?? [],
            'two_factor_enabled' => (bool) $user->two_factor_enabled,
            'otp_enabled' => (bool) $user->otp_enabled,
            'last_login_at' => $user->last_login_at?->toIso8601String(),
            'profile' => $user->profile,
            'redirect_to' => $this->redirectPathForRole($user->role?->code),
        ];
    }
}
