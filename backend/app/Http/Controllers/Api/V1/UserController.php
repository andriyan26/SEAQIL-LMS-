<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\LoginLog;
use App\Models\Role;
use App\Models\User;
use App\Services\AuditService;
use App\Services\AuthService;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class UserController extends Controller
{
    public function __construct(private AuthService $authService) {}

    public function index(Request $request): JsonResponse
    {
        $query = User::with(['role', 'profile']);

        if ($search = $request->string('search')->trim()->toString()) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('username', 'like', "%{$search}%")
                    ->orWhere('user_group', 'like', "%{$search}%");
            });
        }

        if ($role = $request->string('role')->trim()->toString()) {
            $query->whereHas('role', fn ($r) => $r->where('code', strtoupper($role)));
        }

        if ($status = $request->string('status')->trim()->toString()) {
            $query->where('status', $status);
        }

        if ($group = $request->string('group')->trim()->toString()) {
            $query->where('user_group', $group);
        }

        $perPage = min(100, max(5, (int) $request->integer('per_page', 15)));
        $users = $query->orderByDesc('created_at')->paginate($perPage);

        return response()->json([
            'data' => $users->items(),
            'meta' => [
                'current_page' => $users->currentPage(),
                'last_page' => $users->lastPage(),
                'per_page' => $users->perPage(),
                'total' => $users->total(),
            ],
        ]);
    }

    public function roles(): JsonResponse
    {
        return response()->json([
            'data' => Role::with('permissions')->get(),
        ]);
    }

    public function show(int $id): JsonResponse
    {
        $user = User::with(['role.permissions', 'profile', 'enrollments.program', 'certificates'])
            ->findOrFail($id);

        $loginLogs = LoginLog::where('user_id', $user->id)
            ->orderByDesc('logged_in_at')
            ->limit(20)
            ->get();

        return response()->json([
            'data' => [
                'user' => $user,
                'login_history' => $loginLogs,
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'username' => ['required', 'string', 'max:80', 'alpha_dash', 'unique:users,username'],
            'email' => ['required', 'email', 'max:160', 'unique:users,email'],
            'password' => ['nullable', Password::min(8)->mixedCase()->numbers()->symbols()],
            'role' => ['required', 'string', Rule::in(['ADMIN', 'ASESOR', 'ASESI'])],
            'status' => ['sometimes', Rule::in(['active', 'pending_verification', 'inactive', 'suspended', 'locked'])],
            'user_group' => ['nullable', 'string', 'max:100'],
            'send_invitation' => ['sometimes', 'boolean'],
            'institution' => ['nullable', 'string', 'max:180'],
            'language_specialty' => ['nullable', 'string', 'max:80'],
            'phone' => ['nullable', 'string', 'max:40'],
        ]);

        $role = Role::where('code', strtoupper($validated['role']))->firstOrFail();
        $sendInvite = (bool) ($validated['send_invitation'] ?? false);
        $rawPassword = $validated['password'] ?? ('Seaqil@' . random_int(1000, 9999) . '!');
        $status = $validated['status'] ?? ($sendInvite ? 'pending_verification' : 'active');

        $user = DB::transaction(function () use ($validated, $role, $rawPassword, $status) {
            $u = User::create([
                'role_id' => $role->id,
                'name' => $validated['name'],
                'username' => $validated['username'],
                'email' => $validated['email'],
                'password' => $rawPassword,
                'status' => $status,
                'email_verified_at' => $status === 'active' ? now() : null,
                'user_group' => $validated['user_group'] ?? null,
            ]);

            $u->profile()->create([
                'member_code' => 'SQ-' . strtoupper($role->code[0] . $role->code[1]) . '-' . str_pad((string) $u->id, 5, '0', STR_PAD_LEFT),
                'institution' => $validated['institution'] ?? 'SEAMEO QITEP in Language',
                'language_specialty' => $validated['language_specialty'] ?? 'Bahasa Indonesia',
                'phone' => $validated['phone'] ?? null,
            ]);

            return $u;
        });

        $verifyToken = null;
        if ($sendInvite || $status === 'pending_verification') {
            $verifyToken = $this->authService->createEmailVerification($user, $request);
        }

        NotificationService::notify(
            $user->id,
            'system',
            'Selamat Datang di SEAQIL',
            'Akun Anda telah dibuat oleh Administrator SEAQIL dengan peran ' . $role->name . '.',
            '/profile'
        );

        AuditService::log($request->user(), 'user.created', 'User', $user->id, "Membuat pengguna {$user->email} ({$role->code}).");

        $resp = [
            'message' => 'Pengguna berhasil dibuat.',
            'data' => $user->load(['role', 'profile']),
        ];
        if ($verifyToken && app()->environment('local', 'testing')) {
            $resp['dev_verification_token'] = $verifyToken;
        }
        return response()->json($resp, 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $user = User::findOrFail($id);
        $old = $user->only(['name', 'email', 'role_id', 'status', 'user_group', 'otp_enabled']);

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:150'],
            'username' => ['sometimes', 'string', 'max:80', 'alpha_dash', Rule::unique('users', 'username')->ignore($user->id)],
            'email' => ['sometimes', 'email', 'max:160', Rule::unique('users', 'email')->ignore($user->id)],
            'password' => ['nullable', Password::min(8)->mixedCase()->numbers()->symbols()],
            'role' => ['sometimes', Rule::in(['ADMIN', 'ASESOR', 'ASESI'])],
            'status' => ['sometimes', Rule::in(['active', 'pending_verification', 'inactive', 'suspended', 'locked'])],
            'user_group' => ['nullable', 'string', 'max:100'],
            'otp_enabled' => ['sometimes', 'boolean'],
            'institution' => ['nullable', 'string', 'max:180'],
            'language_specialty' => ['nullable', 'string', 'max:80'],
            'phone' => ['nullable', 'string', 'max:40'],
        ]);

        if (isset($validated['role'])) {
            $role = Role::where('code', strtoupper($validated['role']))->firstOrFail();
            $user->role_id = $role->id;
        }

        foreach (['name', 'username', 'email', 'status', 'user_group', 'otp_enabled'] as $field) {
            if (array_key_exists($field, $validated)) {
                $user->{$field} = $validated[$field];
            }
        }

        if (!empty($validated['password'])) {
            $user->password = $validated['password'];
        }

        if (($validated['status'] ?? null) === 'active') {
            $user->failed_login_attempts = 0;
            $user->locked_until = null;
        }

        $user->save();

        $profileUpdates = collect($validated)->only(['institution', 'language_specialty', 'phone'])->toArray();
        if (!empty($profileUpdates)) {
            $user->profile()->updateOrCreate(['user_id' => $user->id], $profileUpdates);
        }

        AuditService::log($request->user(), 'user.updated', 'User', $user->id, "Memperbarui pengguna {$user->email}.", $old, $user->only(array_keys($old)));

        return response()->json([
            'message' => 'Data pengguna berhasil diperbarui.',
            'data' => $user->fresh(['role', 'profile']),
        ]);
    }

    public function verifyAccount(Request $request, int $id): JsonResponse
    {
        $user = User::findOrFail($id);
        $user->forceFill([
            'email_verified_at' => now(),
            'status' => 'active',
        ])->save();

        AuditService::log($request->user(), 'user.verified_by_admin', 'User', $user->id, "Akun {$user->email} diverifikasi oleh Admin.");
        NotificationService::notify($user->id, 'system', 'Akun Terverifikasi', 'Akun SEAQIL Anda telah diverifikasi dan diaktifkan oleh Administrator.');

        return response()->json([
            'message' => 'Akun pengguna berhasil diverifikasi dan diaktifkan.',
            'data' => $user->fresh(['role', 'profile']),
        ]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $user = User::findOrFail($id);
        if ($user->id === $request->user()->id) {
            return response()->json(['message' => 'Anda tidak dapat menonaktifkan akun Anda sendiri.'], 422);
        }

        $user->update(['status' => 'inactive']);
        $user->tokens()->delete();
        $user->delete(); // Soft delete per retention policy

        AuditService::log($request->user(), 'user.deactivated', 'User', $user->id, "Akun {$user->email} dinonaktifkan (soft delete sesuai kebijakan retensi).");

        return response()->json(['message' => 'Pengguna berhasil dinonaktifkan sesuai kebijakan retensi data.']);
    }

    public function importCsv(Request $request): JsonResponse
    {
        $request->validate([
            'csv_content' => ['required_without:file', 'string'],
            'file' => ['required_without:csv_content', 'file', 'mimes:csv,txt', 'max:5120'],
        ]);

        $content = $request->hasFile('file')
            ? file_get_contents($request->file('file')->getRealPath())
            : $request->input('csv_content');

        $lines = preg_split('/\r\n|\r|\n/', trim((string) $content));
        if (count($lines) < 2) {
            return response()->json(['message' => 'File CSV harus memiliki header dan minimal 1 baris data.'], 422);
        }

        $header = array_map(fn ($h) => strtolower(trim($h)), str_getcsv(array_shift($lines)));
        $roles = Role::pluck('id', 'code');
        $created = 0;
        $skipped = [];

        foreach ($lines as $idx => $line) {
            if (trim($line) === '') continue;
            $cols = str_getcsv($line);
            $row = array_combine($header, array_pad($cols, count($header), null));

            $email = trim((string) ($row['email'] ?? ''));
            $name = trim((string) ($row['name'] ?? $row['nama'] ?? ''));
            $roleCode = strtoupper(trim((string) ($row['role'] ?? 'ASESI')));

            if (!$email || !$name || !isset($roles[$roleCode]) || User::where('email', $email)->exists()) {
                $skipped[] = ['line' => $idx + 2, 'email' => $email, 'reason' => 'Email kosong/duplikat atau role tidak valid'];
                continue;
            }

            $username = trim((string) ($row['username'] ?? Str::slug(explode('@', $email)[0], '_')));
            if (User::where('username', $username)->exists()) {
                $username .= '_' . random_int(100, 999);
            }

            $u = User::create([
                'role_id' => $roles[$roleCode],
                'name' => $name,
                'username' => $username,
                'email' => $email,
                'password' => $row['password'] ?: 'Seaqil@2026!Import',
                'status' => 'active',
                'email_verified_at' => now(),
                'user_group' => $row['user_group'] ?? $row['kelompok'] ?? 'Angkatan Impor',
            ]);

            $u->profile()->create([
                'member_code' => 'SQ-IMP-' . str_pad((string) $u->id, 5, '0', STR_PAD_LEFT),
                'institution' => $row['institution'] ?? $row['instansi'] ?? 'Mitra SEAQIL',
                'language_specialty' => $row['language'] ?? 'Bahasa Indonesia',
            ]);
            $created++;
        }

        AuditService::log($request->user(), 'user.csv_imported', 'User', null, "Mengimpor {$created} pengguna dari CSV.");

        return response()->json([
            'message' => "Impor selesai: {$created} pengguna ditambahkan.",
            'data' => [
                'created_count' => $created,
                'skipped_count' => count($skipped),
                'skipped' => $skipped,
            ],
        ]);
    }

    public function exportCsv(Request $request): Response
    {
        $users = User::with(['role', 'profile'])->orderBy('id')->get();
        $rows = ["ID,Nama,Username,Email,Peran,Status,Kelompok,Instansi,Email Terverifikasi,Login Terakhir"];

        foreach ($users as $u) {
            $rows[] = implode(',', array_map(fn ($v) => '"' . str_replace('"', '""', (string) $v) . '"', [
                $u->id,
                $u->name,
                $u->username,
                $u->email,
                $u->role?->code,
                $u->status,
                $u->user_group ?? '',
                $u->profile?->institution ?? '',
                $u->email_verified_at ? 'Terverifikasi' : 'Belum',
                $u->last_login_at?->toDateTimeString() ?? '-',
            ]));
        }

        AuditService::log($request->user(), 'user.csv_exported', 'User', null, 'Mengekspor data pengguna ke CSV.');

        return response(implode("\n", $rows), 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="seaqil-users-' . now()->format('Ymd-His') . '.csv"',
        ]);
    }
}
