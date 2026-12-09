<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\LoginLog;
use App\Models\UserSession;
use App\Services\AuditService;
use App\Services\TotpService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;

class SecurityController extends Controller
{
    public function sessions(Request $request): JsonResponse
    {
        $user = $request->user();
        $currentTokenId = $user->currentAccessToken()?->id;

        $sessions = UserSession::where('user_id', $user->id)
            ->orderByDesc('last_activity_at')
            ->limit(25)
            ->get()
            ->map(function (UserSession $s) use ($currentTokenId) {
                return [
                    'id' => $s->id,
                    'device_name' => $s->device_name,
                    'browser_name' => $s->browser_name,
                    'platform' => $s->platform,
                    'ip_address' => $s->ip_address,
                    'last_activity_at' => $s->last_activity_at?->toIso8601String(),
                    'expires_at' => $s->expires_at?->toIso8601String(),
                    'revoked_at' => $s->revoked_at?->toIso8601String(),
                    'is_active' => $s->revoked_at === null && (!$s->expires_at || $s->expires_at->isFuture()),
                    'is_current' => $currentTokenId && $s->token_id === $currentTokenId,
                ];
            });

        return response()->json(['data' => $sessions]);
    }

    public function revokeSession(Request $request, int $sessionId): JsonResponse
    {
        $user = $request->user();
        $session = UserSession::where('user_id', $user->id)->findOrFail($sessionId);
        $session->update(['revoked_at' => now()]);
        if ($session->token_id) {
            $user->tokens()->where('id', $session->token_id)->delete();
        }
        AuditService::log($user, 'security.session_revoked', 'UserSession', $session->id, 'Sesi perangkat dicabut.');
        return response()->json(['message' => 'Sesi perangkat berhasil diakhiri.']);
    }

    public function loginHistory(Request $request): JsonResponse
    {
        $logs = LoginLog::where('user_id', $request->user()->id)
            ->orderByDesc('logged_in_at')
            ->limit(30)
            ->get();

        return response()->json(['data' => $logs]);
    }

    public function updateProfile(Request $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:150'],
            'institution' => ['nullable', 'string', 'max:180'],
            'department' => ['nullable', 'string', 'max:120'],
            'language_specialty' => ['nullable', 'string', 'max:80'],
            'phone' => ['nullable', 'string', 'max:40'],
            'country' => ['nullable', 'string', 'max:80'],
            'bio' => ['nullable', 'string', 'max:1000'],
        ]);

        if (isset($validated['name'])) {
            $user->update(['name' => $validated['name']]);
        }

        $profileData = collect($validated)->except('name')->toArray();
        $user->profile()->updateOrCreate(['user_id' => $user->id], $profileData);

        AuditService::log($user, 'profile.updated', 'User', $user->id, 'Profil pengguna diperbarui.');
        return response()->json([
            'message' => 'Profil berhasil diperbarui.',
            'data' => $user->fresh(['role', 'profile']),
        ]);
    }

    public function changePassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'confirmed', Password::min(8)->mixedCase()->numbers()->symbols()],
        ]);

        $user = $request->user();
        if (!Hash::check($validated['current_password'], $user->password)) {
            return response()->json(['message' => 'Kata sandi saat ini tidak sesuai.'], 422);
        }

        $user->forceFill(['password' => $validated['password']])->save();
        AuditService::log($user, 'security.password_changed', 'User', $user->id, 'Kata sandi diubah oleh pengguna.');

        return response()->json(['message' => 'Kata sandi berhasil diperbarui.']);
    }

    public function setupTwoFactor(Request $request): JsonResponse
    {
        $user = $request->user();
        $secret = TotpService::generateSecret(32);
        $uri = TotpService::getProvisioningUri($user->email, $secret, 'SEAQIL');

        $user->forceFill([
            'two_factor_secret' => Crypt::encryptString($secret),
            'two_factor_enabled' => false,
        ])->save();

        return response()->json([
            'message' => 'Pindai atau masukkan kunci rahasia di aplikasi Authenticator lalu konfirmasi dengan kode 6 digit.',
            'data' => [
                'secret' => $secret,
                'provisioning_uri' => $uri,
            ],
        ]);
    }

    public function confirmTwoFactor(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'size:6'],
        ]);

        $user = $request->user();
        if (!$user->two_factor_secret) {
            return response()->json(['message' => 'Inisiasi setup 2FA terlebih dahulu.'], 422);
        }

        $secret = Crypt::decryptString($user->two_factor_secret);
        if (!TotpService::verifyCode($secret, $validated['code'])) {
            return response()->json(['message' => 'Kode verifikasi 2FA tidak cocok.'], 422);
        }

        $recoveryCodes = TotpService::generateRecoveryCodes(8);
        $hashedCodes = array_map(fn ($c) => Hash::make($c), $recoveryCodes);

        $user->forceFill([
            'two_factor_enabled' => true,
            'two_factor_recovery_codes' => Crypt::encryptString(json_encode($hashedCodes)),
        ])->save();

        AuditService::log($user, 'security.2fa_enabled', 'User', $user->id, 'Two-Factor Authentication diaktifkan.');

        return response()->json([
            'message' => 'Two-Factor Authentication (2FA) aktif. Simpan kode pemulihan di tempat aman.',
            'data' => [
                'two_factor_enabled' => true,
                'recovery_codes' => $recoveryCodes,
            ],
        ]);
    }

    public function disableTwoFactor(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'password' => ['required', 'string'],
        ]);

        $user = $request->user();
        if (!Hash::check($validated['password'], $user->password)) {
            return response()->json(['message' => 'Kata sandi tidak sesuai.'], 422);
        }

        $user->forceFill([
            'two_factor_enabled' => false,
            'two_factor_secret' => null,
            'two_factor_recovery_codes' => null,
        ])->save();

        AuditService::log($user, 'security.2fa_disabled', 'User', $user->id, 'Two-Factor Authentication dinonaktifkan.');
        return response()->json(['message' => 'Two-Factor Authentication telah dinonaktifkan.']);
    }

    public function toggleOtp(Request $request): JsonResponse
    {
        $validated = $request->validate(['enabled' => ['required', 'boolean']]);
        $user = $request->user();
        $user->update(['otp_enabled' => $validated['enabled']]);
        AuditService::log($user, 'security.otp_toggled', 'User', $user->id, 'Preferensi OTP diubah.');

        return response()->json([
            'message' => $validated['enabled'] ? 'Verifikasi OTP email diaktifkan.' : 'Verifikasi OTP email dinonaktifkan.',
            'otp_enabled' => $user->otp_enabled,
        ]);
    }
}
