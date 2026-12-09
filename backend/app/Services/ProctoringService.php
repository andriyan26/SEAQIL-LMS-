<?php

namespace App\Services;

use App\Events\ExamActivityRecorded;
use App\Models\AssessorAssignment;
use App\Models\ExamActivityLog;
use App\Models\ExamSession;
use App\Models\Role;
use App\Models\User;
use Illuminate\Http\Request;

class ProctoringService
{
    public function recordActivity(
        ExamSession $session,
        string $eventType,
        array $metadata,
        Request $request,
        AuthService $authService
    ): array {
        $exam = $session->exam;
        $policy = array_merge(
            config('seaqil.proctoring_defaults', []),
            $exam->proctoring_policy_json ?? []
        );

        $maxViolations = max(1, (int) ($policy['max_violations'] ?? 3));
        $terminateThreshold = (int) ($policy['terminate_threshold'] ?? ($maxViolations + 1));
        $autoTerminate = array_key_exists('auto_terminate_enabled', $policy)
            ? (bool) $policy['auto_terminate_enabled']
            : true;

        $parsed = $authService->parseUserAgent($request->userAgent());
        $focusLossEvents = ['visibility_hidden', 'window_blur', 'fullscreen_exit', 'pagehide'];
        $isViolationEvent = in_array($eventType, $focusLossEvents, true);

        // Coalesce simultaneous browser blur + visibility_hidden events (< 2s apart, different event types)
        // so a single tab switch is ALWAYS counted as exactly 1 violation, never double-counted.
        $isDuplicatePair = false;
        if ($isViolationEvent && $session->status === 'in_progress') {
            $recentDifferent = ExamActivityLog::where('exam_session_id', $session->id)
                ->whereIn('event_type', $focusLossEvents)
                ->where('event_type', '!=', $eventType)
                ->where('severity', 'warning')
                ->where('occurred_at', '>=', now()->subSeconds(2))
                ->exists();
            if ($recentDifferent) {
                $isDuplicatePair = true;
            }
        }

        $severity = ($isViolationEvent && !$isDuplicatePair) ? 'warning' : 'info';

        $log = ExamActivityLog::create([
            'exam_session_id' => $session->id,
            'user_id' => $session->user_id,
            'exam_id' => $session->exam_id,
            'event_type' => $eventType,
            'severity' => $severity,
            'device_info' => $parsed['device'],
            'browser_info' => $parsed['browser'],
            'ip_address' => $request->ip(),
            'metadata_json' => array_merge($metadata, $isDuplicatePair ? ['coalesced_duplicate' => true] : []),
            'occurred_at' => now(),
        ]);

        // Connection tracking
        if ($eventType === 'offline') {
            $session->connection_status = 'disconnected';
        } elseif (in_array($eventType, ['online', 'heartbeat', 'autosave', 'visibility_visible', 'window_focus'], true)) {
            $session->connection_status = $session->connection_status === 'disconnected' ? 'reconnected' : 'online';
            $session->last_heartbeat_at = now();
        }

        $actionNotice = null;
        if ($isViolationEvent && !$isDuplicatePair && $session->status === 'in_progress') {
            if (in_array($eventType, ['visibility_hidden', 'window_blur', 'pagehide'], true)) {
                $session->tab_switch_count += 1;
            }
            if ($eventType === 'fullscreen_exit') {
                $session->fullscreen_exit_count += 1;
            }
            $session->warning_count += 1;

            $w = $session->warning_count;
            $remaining = max(0, $maxViolations - $w);

            if ($autoTerminate && $w >= $terminateThreshold) {
                $session->violation_status = 'terminated';
                $actionNotice = "Pelanggaran ke-{$w} (melebihi batas maksimal {$maxViolations}x pindah halaman/tab). Ujian dihentikan otomatis dan Anda dinyatakan GAGAL.";
                $session->save();
                app(ExamGradingService::class)->finalizeSession($session, false, true);
                $this->notifyViolationAlert($session, true, $maxViolations);
            } elseif ($w >= (int) ($policy['warning_3_threshold'] ?? $maxViolations)) {
                $session->violation_status = 'warning_3';
                $actionNotice = "PERINGATAN TERAKHIR ({$w}/{$maxViolations}): Anda telah mencapai batas maksimal {$maxViolations} kali berpindah halaman/tab. Pelanggaran berikutnya akan langsung menghentikan ujian secara otomatis dan menyatakan Anda GAGAL!";
                $this->notifyViolationAlert($session, false, $maxViolations);
            } elseif ($w >= (int) ($policy['warning_2_threshold'] ?? 2)) {
                $session->violation_status = 'warning_2';
                $actionNotice = "Peringatan {$w} dari {$maxViolations}: Anda terdeteksi kembali meninggalkan halaman ujian. Sisa toleransi: {$remaining} kali lagi sebelum ujian dihentikan dan dinyatakan GAGAL.";
            } elseif ($w >= (int) ($policy['warning_1_threshold'] ?? 1)) {
                $session->violation_status = 'warning_1';
                $actionNotice = "Peringatan {$w} dari {$maxViolations}: Sistem mendeteksi Anda berpindah dari halaman ujian. Mohon tetap fokus — sisa toleransi {$remaining} kali lagi (maksimal {$maxViolations}x).";
            }
        }

        $session->save();
        $fresh = $session->fresh();

        try {
            event(new ExamActivityRecorded($fresh, $log));
        } catch (\Throwable $e) {
            // Optional broadcast transport
        }

        return [
            'session' => $fresh,
            'log' => $log,
            'action_notice' => $actionNotice,
            'max_violations' => $maxViolations,
            'remaining_tolerance' => max(0, $maxViolations - $fresh->warning_count),
            'counted_violation' => $isViolationEvent && !$isDuplicatePair,
            'policy' => $policy,
        ];
    }

    private function notifyViolationAlert(ExamSession $session, bool $terminated, int $maxViolations): void
    {
        $session->loadMissing(['user', 'exam']);
        $assessorIds = AssessorAssignment::where('asesi_id', $session->user_id)
            ->where('program_id', $session->exam->program_id)
            ->pluck('assessor_id')
            ->all();

        $adminRoleId = Role::where('code', 'ADMIN')->value('id');
        $adminIds = User::where('role_id', $adminRoleId)->pluck('id')->all();

        $title = $terminated ? 'Ujian Dihentikan Otomatis (Gagal)' : 'Peringatan Terakhir Pengawasan Ujian';
        $message = $terminated
            ? "Peserta {$session->user->name} pada ujian {$session->exam->title} melanggar batas maksimal {$maxViolations}x pindah halaman ({$session->warning_count}x). Sesi otomatis dihentikan dan dinyatakan GAGAL."
            : "Peserta {$session->user->name} pada ujian {$session->exam->title} mencapai {$session->warning_count}/{$maxViolations} pelanggaran pindah halaman/fokus dan memerlukan pantauan.";

        foreach (array_unique(array_merge($assessorIds, $adminIds)) as $uid) {
            NotificationService::notify($uid, 'exam', $title, $message, '/admin/monitoring');
        }
    }
}
