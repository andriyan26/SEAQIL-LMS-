<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\EmailVerification;
use App\Models\PasswordResetToken;
use App\Models\User;
use App\Models\UserSession;
use App\Services\AuditService;
use App\Services\AuthService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;

class AuthController extends Controller
{
    public function __construct(private AuthService $authService) {}

    public function login(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'login' => ['required', 'string', 'max:160'],
            'password' => ['required', 'string', 'max:160'],
            'remember' => ['sometimes', 'boolean'],
        ]);

        $identifier = trim($validated['login']);
        $remember = (bool) ($validated['remember'] ?? false);

        $user = User::with(['role.permissions', 'profile'])
            ->where('email', $identifier)
            ->orWhere('username', $identifier)
            ->first();

        if (!$user) {
            $this->authService->recordLoginLog(null, $identifier, 'failed', 'Identitas tidak ditemukan', $request);
            return response()->json([
                'message' => 'Email/username atau kata sandi tidak valid.',
            ], 401);
        }

        // Check temporary lockout
        if ($user->locked_until && $user->locked_until->isFuture()) {
            $mins = max(1, now()->diffInMinutes($user->locked_until, false) + 1);
            $this->authService->recordLoginLog($user, $identifier, 'locked', 'Akun terkunci sementara', $request);
            return response()->json([
                'message' => "Akun terkunci sementara karena percobaan masuk gagal berulang. Coba lagi dalam {$mins} menit.",
                'account_status' => 'locked',
                'locked_until' => $user->locked_until->toIso8601String(),
            ], 423);
        }

        // Verify password first without leaking existence before checking status
        if (!Hash::check($validated['password'], $user->password)) {
            $attempts = $user->failed_login_attempts + 1;
            $maxAttempts = (int) config('seaqil.security.max_login_attempts', 5);
            $updates = ['failed_login_attempts' => $attempts];

            if ($attempts >= $maxAttempts) {
                $updates['locked_until'] = now()->addMinutes((int) config('seaqil.security.lockout_minutes', 15));
                $updates['status'] = $user->status === 'active' ? 'locked' : $user->status;
            }

            $user->forceFill($updates)->save();
            $this->authService->recordLoginLog($user, $identifier, 'failed', 'Kata sandi salah', $request);

            return response()->json([
                'message' => 'Email/username atau kata sandi tidak valid.',
            ], 401);
        }

        // Auto-unlock if temporary lock expired
        if ($user->status === 'locked' && (!$user->locked_until || $user->locked_until->isPast())) {
            $user->forceFill([
                'status' => 'active',
                'failed_login_attempts' => 0,
                'locked_until' => null,
            ])->save();
        }

        // Account status verification (Section 3.4)
        if ($user->status === 'pending_verification') {
            $this->authService->recordLoginLog($user, $identifier, 'blocked', 'Email belum diverifikasi', $request);
            return response()->json([
                'message' => 'Akun Anda belum diverifikasi. Silakan periksa email Anda untuk menyelesaikan verifikasi.',
                'account_status' => 'pending_verification',
                'requires_email_verification' => true,
                'email' => $user->email,
            ], 403);
        }

        if (in_array($user->status, ['inactive', 'suspended', 'locked'], true)) {
            $statusMap = [
                'inactive' => 'nonaktif',
                'suspended' => 'ditangguhkan',
                'locked' => 'terkunci',
            ];
            $label = $statusMap[$user->status] ?? $user->status;
            $this->authService->recordLoginLog($user, $identifier, 'blocked', 'Status akun: ' . $user->status, $request);
            return response()->json([
                'message' => "Akun Anda saat ini berstatus {$label}. Silakan hubungi administrator SEAQIL untuk bantuan akses.",
                'account_status' => $user->status,
            ], 403);
        }

        // Check 2FA or OTP challenge
        $needs2fa = (bool) $user->two_factor_enabled && !empty($user->two_factor_secret);
        $needsOtp = !$needs2fa && $this->authService->requiresOtp($user);

        if ($needs2fa || $needsOtp) {
            $challengeId = (string) Str::uuid();
            Cache::put("auth_challenge:{$challengeId}", [
                'user_id' => $user->id,
                'type' => $needs2fa ? '2fa' : 'otp',
                'remember' => $remember,
            ], now()->addMinutes(10));

            $response = [
                'message' => $needs2fa
                    ? 'Masukkan kode autentikasi 6 digit dari aplikasi authenticator atau kode pemulihan.'
                    : 'Kode verifikasi OTP 6 digit telah dikirim ke email Anda.',
                'requires_challenge' => true,
                'challenge_type' => $needs2fa ? '2fa' : 'otp',
                'challenge_id' => $challengeId,
            ];

            if ($needsOtp) {
                $otpCode = $this->authService->issueOtp($user);
                if (app()->environment('local', 'testing')) {
                    $response['dev_otp_preview'] = $otpCode;
                }
            }

            $this->authService->recordLoginLog($user, $identifier, $needs2fa ? '2fa_required' : 'otp_required', null, $request);
            return response()->json($response, 200);
        }

        return $this->completeLogin($user, $remember, $identifier, $request);
    }

    public function verifyChallenge(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'challenge_id' => ['required', 'string'],
            'code' => ['required', 'string', 'max:32'],
        ]);

        $challenge = Cache::get("auth_challenge:{$validated['challenge_id']}");
        if (!$challenge) {
            return response()->json(['message' => 'Sesi verifikasi telah kedaluwarsa. Silakan login kembali.'], 422);
        }

        $user = User::with(['role.permissions', 'profile'])->find($challenge['user_id']);
        if (!$user) {
            return response()->json(['message' => 'Pengguna tidak ditemukan.'], 404);
        }

        if ($challenge['type'] === '2fa') {
            if (!$this->authService->verifyTwoFactorOrRecovery($user, $validated['code'])) {
                return response()->json(['message' => 'Kode 2FA atau kode pemulihan tidak valid.'], 422);
            }
        } else {
            $maxAttempts = (int) config('seaqil.security.otp_max_attempts', 5);
            if ($user->otp_attempts >= $maxAttempts) {
                return response()->json(['message' => 'Batas percobaan OTP terlampaui. Silakan minta kode baru.'], 429);
            }
            if (!$user->otp_code_hash || !$user->otp_expires_at || $user->otp_expires_at->isPast()) {
                return response()->json(['message' => 'Kode OTP telah kedaluwarsa. Silakan kirim ulang kode OTP.'], 422);
            }
            if (!Hash::check(trim($validated['code']), $user->otp_code_hash)) {
                $user->increment('otp_attempts');
                return response()->json(['message' => 'Kode OTP tidak sesuai.'], 422);
            }
            $user->forceFill([
                'otp_code_hash' => null,
                'otp_expires_at' => null,
                'otp_attempts' => 0,
            ])->save();
        }

        Cache::forget("auth_challenge:{$validated['challenge_id']}");
        return $this->completeLogin($user, (bool) $challenge['remember'], $user->email, $request);
    }

    public function resendOtp(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'challenge_id' => ['required', 'string'],
        ]);

        $challenge = Cache::get("auth_challenge:{$validated['challenge_id']}");
        if (!$challenge || $challenge['type'] !== 'otp') {
            return response()->json(['message' => 'Sesi OTP tidak ditemukan atau sudah berakhir.'], 422);
        }

        $user = User::findOrFail($challenge['user_id']);
        $cooldown = (int) config('seaqil.security.otp_resend_cooldown_seconds', 60);
        if ($user->otp_last_sent_at && $user->otp_last_sent_at->addSeconds($cooldown)->isFuture()) {
            $wait = now()->diffInSeconds($user->otp_last_sent_at->addSeconds($cooldown));
            return response()->json([
                'message' => "Tunggu {$wait} detik sebelum mengirim ulang kode OTP.",
                'retry_after' => $wait,
            ], 429);
        }

        $otpCode = $this->authService->issueOtp($user);
        $payload = ['message' => 'Kode OTP baru telah dikirim ke email Anda.'];
        if (app()->environment('local', 'testing')) {
            $payload['dev_otp_preview'] = $otpCode;
        }
        return response()->json($payload);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user();
        return response()->json([
            'data' => $this->authService->formatUserPayload($user),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();
        $token = $user?->currentAccessToken();

        if ($token && isset($token->id)) {
            UserSession::where('token_id', $token->id)->update(['revoked_at' => now()]);
            $token->delete();
        }

        AuditService::log($user, 'auth.logout', 'User', $user?->id, 'Pengguna keluar dari sesi.');

        $cookieName = config('seaqil.cookie_name', 'seaqil_session_token');
        return response()->json(['message' => 'Berhasil keluar dari SEAQIL.'])
            ->withCookie(cookie()->forget($cookieName));
    }

    public function logoutAll(Request $request): JsonResponse
    {
        $user = $request->user();
        UserSession::where('user_id', $user->id)->whereNull('revoked_at')->update(['revoked_at' => now()]);
        $user->tokens()->delete();

        AuditService::log($user, 'auth.logout_all', 'User', $user->id, 'Pengguna mengeluarkan seluruh perangkat.');

        $cookieName = config('seaqil.cookie_name', 'seaqil_session_token');
        return response()->json(['message' => 'Seluruh sesi perangkat berhasil diakhiri.'])
            ->withCookie(cookie()->forget($cookieName));
    }

    public function verifyEmail(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'token' => ['required_without:code', 'nullable', 'string'],
            'code' => ['required_without:token', 'nullable', 'string', 'size:6'],
            'email' => ['required_with:code', 'nullable', 'email'],
        ]);

        $hash = !empty($validated['code'])
            ? hash('sha256', strtolower(trim((string) $validated['email'])) . ':code:' . trim((string) $validated['code']))
            : hash('sha256', trim((string) $validated['token']));

        $record = EmailVerification::where('token_hash', $hash)->latest('id')->first();
        if (!$record) {
            return response()->json(['message' => 'Kode atau tautan verifikasi email tidak valid.'], 422);
        }
        if ($record->used_at !== null) {
            return response()->json(['message' => 'Kode atau tautan verifikasi ini sudah pernah digunakan.'], 422);
        }
        if ($record->expires_at->isPast()) {
            return response()->json(['message' => 'Kode verifikasi telah kedaluwarsa. Silakan minta kirim ulang.'], 422);
        }

        // Single-use invalidation across all open verification tokens for this user
        EmailVerification::where('user_id', $record->user_id)->whereNull('used_at')->update(['used_at' => now()]);
        $user = $record->user;
        $user->forceFill([
            'email_verified_at' => now(),
            'status' => $user->status === 'pending_verification' ? 'active' : $user->status,
        ])->save();

        AuditService::log($user, 'auth.email_verified', 'User', $user->id, 'Email berhasil diverifikasi.');

        return response()->json([
            'message' => 'Email Anda berhasil diverifikasi. Akun kini aktif dan siap digunakan.',
            'email_verified' => true,
        ]);
    }

    public function resendVerification(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
        ]);

        $user = User::where('email', $validated['email'])->first();
        $payload = [
            'message' => 'Jika alamat email terdaftar dan belum terverifikasi, kode & tautan verifikasi baru telah dikirim.',
        ];

        if ($user && !$user->email_verified_at) {
            $pair = $this->authService->createEmailVerificationWithCode($user, $request);
            if (app()->environment('local', 'testing')) {
                $payload['dev_verification_token'] = $pair['token'];
                $payload['dev_verification_code'] = $pair['code'];
            }
        }

        return response()->json($payload);
    }

    public function forgotPassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
        ]);

        $user = User::where('email', $validated['email'])->first();
        $payload = [
            'message' => 'Jika email terdaftar di sistem SEAQIL, tautan pengaturan ulang kata sandi telah dikirim.',
        ];

        if ($user) {
            $token = $this->authService->createPasswordReset($user->email);
            AuditService::log($user, 'auth.password_reset_requested', 'User', $user->id, 'Permintaan reset password diajukan.');
            if (app()->environment('local', 'testing')) {
                $payload['dev_reset_token'] = $token;
            }
        }

        return response()->json($payload);
    }

    public function resetPassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
            'token' => ['required', 'string'],
            'password' => ['required', 'confirmed', Password::min(8)->mixedCase()->numbers()->symbols()],
        ]);

        $record = PasswordResetToken::where('email', $validated['email'])
            ->where('token', hash('sha256', $validated['token']))
            ->first();

        if (!$record || $record->used_at !== null || $record->expires_at->isPast()) {
            return response()->json([
                'message' => 'Token reset kata sandi tidak valid atau telah kedaluwarsa.',
            ], 422);
        }

        $user = User::where('email', $validated['email'])->firstOrFail();
        $user->forceFill([
            'password' => $validated['password'],
            'failed_login_attempts' => 0,
            'locked_until' => null,
            'status' => $user->status === 'locked' ? 'active' : $user->status,
        ])->save();

        $record->update(['used_at' => now()]);
        // Invalidate existing sessions after password reset
        UserSession::where('user_id', $user->id)->whereNull('revoked_at')->update(['revoked_at' => now()]);
        $user->tokens()->delete();

        AuditService::log($user, 'auth.password_reset_completed', 'User', $user->id, 'Kata sandi berhasil diperbarui.');

        return response()->json([
            'message' => 'Kata sandi Anda berhasil diperbarui. Silakan masuk dengan kata sandi baru.',
        ]);
    }

    private function completeLogin(User $user, bool $remember, string $identifier, Request $request): JsonResponse
    {
        $issued = $this->authService->issueSession($user, $remember, $request);
        $this->authService->recordLoginLog($user, $identifier, 'success', null, $request);
        AuditService::log($user, 'auth.login', 'User', $user->id, 'Login berhasil melalui ' . $issued['session']->browser_name);

        $cookieName = config('seaqil.cookie_name', 'seaqil_session_token');
        $secure = (bool) config('session.secure', false);

        return response()->json([
            'message' => 'Berhasil masuk ke SEAQIL.',
            'data' => [
                'user' => $this->authService->formatUserPayload($user),
                'redirect_to' => $this->authService->redirectPathForRole($user->role?->code),
                'session_expires_at' => $issued['expires_at']->toIso8601String(),
                // Returned for API clients / load testing; browser relies on HttpOnly cookie
                'token' => $issued['plain_token'],
            ],
        ])->withCookie(
            cookie($cookieName, $issued['plain_token'], $issued['ttl_minutes'], '/', null, $secure, true, false, 'lax')
        );
    }
}
