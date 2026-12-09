<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\TotpService;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Tests\TestCase;

class AuthAndSecurityTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_role_based_login_and_httponly_cookie_and_redirection(): void
    {
        $res = $this->postJson('/api/v1/auth/login', [
            'login' => 'admin@seaqil.org',
            'password' => 'Seaqil@2026!Admin',
        ]);

        $res->assertOk()
            ->assertJsonPath('data.user.role', 'ADMIN')
            ->assertJsonPath('data.redirect_to', '/admin')
            ->assertCookie('seaqil_session_token');

        // Login with username for ASESI
        $asesiRes = $this->postJson('/api/v1/auth/login', [
            'login' => 'asesi.rani',
            'password' => 'Seaqil@2026!User',
        ]);
        $asesiRes->assertOk()
            ->assertJsonPath('data.user.role', 'ASESI')
            ->assertJsonPath('data.redirect_to', '/asesi');
    }

    public function test_invalid_credentials_return_generic_error_and_lock_account(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $res = $this->postJson('/api/v1/auth/login', [
                'login' => 'asesi@seaqil.org',
                'password' => 'WrongPass123!',
            ]);
            $res->assertStatus(401)
                ->assertJsonPath('message', 'Email/username atau kata sandi tidak valid.');
        }

        // 6th attempt must be locked (423)
        $locked = $this->postJson('/api/v1/auth/login', [
            'login' => 'asesi@seaqil.org',
            'password' => 'Seaqil@2026!User',
        ]);
        $locked->assertStatus(423)
            ->assertJsonPath('account_status', 'locked');
    }

    public function test_account_status_blocks_pending_and_suspended_users(): void
    {
        $pending = $this->postJson('/api/v1/auth/login', [
            'login' => 'pending@seaqil.org',
            'password' => 'Seaqil@2026!User',
        ]);
        $pending->assertStatus(403)
            ->assertJsonPath('account_status', 'pending_verification')
            ->assertJsonPath('requires_email_verification', true);

        $suspended = $this->postJson('/api/v1/auth/login', [
            'login' => 'suspended@seaqil.org',
            'password' => 'Seaqil@2026!User',
        ]);
        $suspended->assertStatus(403)
            ->assertJsonPath('account_status', 'suspended');
    }

    public function test_email_verification_single_use_flow(): void
    {
        $resend = $this->postJson('/api/v1/auth/resend-verification', [
            'email' => 'pending@seaqil.org',
        ]);
        $resend->assertOk();
        $token = $resend->json('dev_verification_token');
        $this->assertNotEmpty($token);

        $verify = $this->postJson('/api/v1/auth/verify-email', ['token' => $token]);
        $verify->assertOk()->assertJsonPath('email_verified', true);

        // Reuse must fail
        $reuse = $this->postJson('/api/v1/auth/verify-email', ['token' => $token]);
        $reuse->assertStatus(422);

        // Now user can login
        $login = $this->postJson('/api/v1/auth/login', [
            'login' => 'pending@seaqil.org',
            'password' => 'Seaqil@2026!User',
        ]);
        $login->assertOk();
    }

    public function test_forgot_and_reset_password_invalidates_token(): void
    {
        $forgot = $this->postJson('/api/v1/auth/forgot-password', [
            'email' => 'asesi@seaqil.org',
        ]);
        $forgot->assertOk();
        $token = $forgot->json('dev_reset_token');

        $reset = $this->postJson('/api/v1/auth/reset-password', [
            'email' => 'asesi@seaqil.org',
            'token' => $token,
            'password' => 'NewSeaqil@2026!',
            'password_confirmation' => 'NewSeaqil@2026!',
        ]);
        $reset->assertOk();

        // Reuse token must fail
        $this->postJson('/api/v1/auth/reset-password', [
            'email' => 'asesi@seaqil.org',
            'token' => $token,
            'password' => 'Another@2026!',
            'password_confirmation' => 'Another@2026!',
        ])->assertStatus(422);

        // Login with new password succeeds
        $this->postJson('/api/v1/auth/login', [
            'login' => 'asesi@seaqil.org',
            'password' => 'NewSeaqil@2026!',
        ])->assertOk();
    }

    public function test_two_factor_totp_setup_and_login_challenge(): void
    {
        $admin = User::where('email', 'admin@seaqil.org')->firstOrFail();
        $login = $this->postJson('/api/v1/auth/login', [
            'login' => $admin->email,
            'password' => 'Seaqil@2026!Admin',
        ]);
        $bearer = $login->json('data.token');

        $setup = $this->withHeader('Authorization', "Bearer {$bearer}")
            ->postJson('/api/v1/security/2fa/setup');
        $setup->assertOk();
        $secret = $setup->json('data.secret');

        $validCode = TotpService::getCode($secret);
        $confirm = $this->withHeader('Authorization', "Bearer {$bearer}")
            ->postJson('/api/v1/security/2fa/confirm', ['code' => $validCode]);
        $confirm->assertOk()->assertJsonPath('data.two_factor_enabled', true);

        // Next login must require 2FA challenge
        $second = $this->postJson('/api/v1/auth/login', [
            'login' => $admin->email,
            'password' => 'Seaqil@2026!Admin',
        ]);
        $second->assertOk()
            ->assertJsonPath('requires_challenge', true)
            ->assertJsonPath('challenge_type', '2fa');

        $challengeId = $second->json('challenge_id');
        $complete = $this->postJson('/api/v1/auth/verify-challenge', [
            'challenge_id' => $challengeId,
            'code' => TotpService::getCode($secret),
        ]);
        $complete->assertOk()->assertJsonPath('data.user.role', 'ADMIN');
    }

    public function test_backend_rbac_prevents_privilege_escalation(): void
    {
        $asesiLogin = $this->postJson('/api/v1/auth/login', [
            'login' => 'asesi@seaqil.org',
            'password' => 'Seaqil@2026!User',
        ]);
        $asesiToken = $asesiLogin->json('data.token');

        $this->withHeader('Authorization', "Bearer {$asesiToken}")
            ->getJson('/api/v1/dashboard/admin')
            ->assertStatus(403);

        $this->withHeader('Authorization', "Bearer {$asesiToken}")
            ->getJson('/api/v1/users')
            ->assertStatus(403);

        $this->withHeader('Authorization', "Bearer {$asesiToken}")
            ->getJson('/api/v1/validations')
            ->assertStatus(403);

        $asesorLogin = $this->postJson('/api/v1/auth/login', [
            'login' => 'asesor@seaqil.org',
            'password' => 'Seaqil@2026!Asesor',
        ]);
        $asesorToken = $asesorLogin->json('data.token');

        $this->withHeader('Authorization', "Bearer {$asesorToken}")
            ->getJson('/api/v1/dashboard/admin')
            ->assertStatus(403);
    }
}
