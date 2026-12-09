<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\SystemSetting;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SystemController extends Controller
{
    public function publicConfig(): JsonResponse
    {
        $publicSettings = SystemSetting::where('is_public', true)->get()->pluck('value', 'key');
        return response()->json([
            'data' => [
                'platform_name' => 'SEAQIL',
                'organization' => 'SEAMEO QITEP in Language',
                'tagline' => 'Empowering Language Learning Through Technology.',
                'environment' => app()->environment(),
                'settings' => $publicSettings,
            ],
        ]);
    }

    public function settings(): JsonResponse
    {
        return response()->json([
            'data' => SystemSetting::orderBy('group')->orderBy('key')->get(),
        ]);
    }

    public function updateSettings(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'settings' => ['required', 'array', 'min:1'],
            'settings.*.key' => ['required', 'string', 'max:100'],
            'settings.*.value' => ['nullable'],
            'settings.*.group' => ['sometimes', 'string', 'max:60'],
            'settings.*.value_type' => ['sometimes', 'in:string,boolean,integer,json'],
            'settings.*.description' => ['nullable', 'string', 'max:255'],
        ]);

        foreach ($validated['settings'] as $item) {
            $type = $item['value_type'] ?? 'string';
            $val = $type === 'json' && is_array($item['value'])
                ? json_encode($item['value'])
                : (is_bool($item['value']) ? ($item['value'] ? 'true' : 'false') : (string) $item['value']);

            SystemSetting::updateOrCreate(
                ['key' => $item['key']],
                [
                    'group' => $item['group'] ?? 'general',
                    'value' => $val,
                    'value_type' => $type,
                    'description' => $item['description'] ?? null,
                    'updated_by' => $request->user()->id,
                ]
            );
        }

        AuditService::log($request->user(), 'system.settings_updated', 'SystemSetting', null, 'Memperbarui konfigurasi kebijakan sistem SEAQIL.');

        return response()->json([
            'message' => 'Pengaturan sistem berhasil disimpan.',
            'data' => SystemSetting::orderBy('group')->orderBy('key')->get(),
        ]);
    }

    public function auditLogs(Request $request): JsonResponse
    {
        $query = AuditLog::with('user:id,name,email');

        if ($action = $request->string('action')->trim()->toString()) {
            $query->where('action', 'like', "%{$action}%");
        }
        if ($role = $request->string('role')->trim()->toString()) {
            $query->where('role_name', strtoupper($role));
        }
        if ($entity = $request->string('entity_type')->trim()->toString()) {
            $query->where('entity_type', $entity);
        }

        $perPage = min(100, max(10, (int) $request->integer('per_page', 25)));
        $logs = $query->orderByDesc('created_at')->paginate($perPage);

        return response()->json([
            'data' => $logs->items(),
            'meta' => [
                'current_page' => $logs->currentPage(),
                'last_page' => $logs->lastPage(),
                'per_page' => $logs->perPage(),
                'total' => $logs->total(),
            ],
        ]);
    }
}
