<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Assessment;
use App\Models\LearningProgram;
use App\Models\User;
use App\Models\ValidationLog;
use App\Models\ValidationRequest;
use App\Services\AuditService;
use App\Services\CertificateService;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ValidationController extends Controller
{
    public function __construct(private CertificateService $certificateService) {}

    public function index(Request $request): JsonResponse
    {
        $query = ValidationRequest::with([
            'program:id,code,title',
            'asesi:id,name,email',
            'assessor:id,name,email',
            'validator:id,name,email',
            'logs.actor:id,name',
        ]);

        if ($status = $request->string('status')->trim()->toString()) {
            $query->where('status', $status);
        }
        if ($targetType = $request->string('target_type')->trim()->toString()) {
            $query->where('target_type', $targetType);
        }
        if ($programId = $request->integer('program_id')) {
            $query->where('program_id', $programId);
        }

        $items = $query->orderByRaw("CASE WHEN status = 'pending' THEN 0 WHEN status = 'in_review' THEN 1 ELSE 2 END")
            ->orderByDesc('submitted_at')
            ->get();

        $stats = [
            'total' => ValidationRequest::count(),
            'pending' => ValidationRequest::where('status', 'pending')->count(),
            'in_review' => ValidationRequest::where('status', 'in_review')->count(),
            'approved' => ValidationRequest::where('status', 'approved')->count(),
            'rejected' => ValidationRequest::where('status', 'rejected')->count(),
            'revision_required' => ValidationRequest::where('status', 'revision_required')->count(),
        ];

        return response()->json([
            'data' => $items,
            'stats' => $stats,
        ]);
    }

    public function show(int $id): JsonResponse
    {
        $vr = ValidationRequest::with([
            'program',
            'asesi.profile',
            'assessor:id,name,email',
            'submitter:id,name,email',
            'validator:id,name,email',
            'logs.actor:id,name',
        ])->findOrFail($id);

        return response()->json(['data' => $vr]);
    }

    public function decide(Request $request, int $id): JsonResponse
    {
        $vr = ValidationRequest::with(['program', 'asesi', 'assessor'])->findOrFail($id);
        $validated = $request->validate([
            'action' => ['required', 'in:in_review,approve,reject,request_revision'],
            'decision_reason' => ['required', 'string', 'max:1000'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'issue_certificate' => ['sometimes', 'boolean'],
        ]);

        $statusMap = [
            'in_review' => 'in_review',
            'approve' => 'approved',
            'reject' => 'rejected',
            'request_revision' => 'revision_required',
        ];
        $previousStatus = $vr->status;
        $newStatus = $statusMap[$validated['action']];
        $actor = $request->user();

        DB::transaction(function () use ($vr, $actor, $previousStatus, $newStatus, $validated) {
            $vr->update([
                'status' => $newStatus,
                'validated_by' => $actor->id,
                'validated_at' => now(),
                'decision_reason' => $validated['decision_reason'],
                'validator_notes' => $validated['notes'] ?? null,
            ]);

            ValidationLog::create([
                'validation_request_id' => $vr->id,
                'actor_id' => $actor->id,
                'previous_status' => $previousStatus,
                'new_status' => $newStatus,
                'notes' => $validated['notes'] ?? null,
                'decision_reason' => $validated['decision_reason'],
            ]);

            // Sync linked Assessment status
            if ($vr->target_type === 'assessment') {
                $assessment = Assessment::find($vr->target_id);
                if ($assessment) {
                    $assessment->update([
                        'status' => match ($newStatus) {
                            'approved' => 'approved',
                            'revision_required' => 'revision_required',
                            'rejected' => 'revision_required',
                            default => $assessment->status,
                        },
                    ]);
                }
            }
        });

        // Optional immediate certificate issuance upon official approval
        $certificate = null;
        if ($newStatus === 'approved' && $request->boolean('issue_certificate', false) && $vr->program_id) {
            $program = LearningProgram::find($vr->program_id);
            $asesi = User::find($vr->asesi_id);
            if ($program && $asesi) {
                try {
                    $certificate = $this->certificateService->issueCertificate($asesi, $program, $actor);
                } catch (\Throwable $e) {
                    // Certificate can also be issued separately in Certificate Management
                }
            }
        }

        // Notify Asesi & Assessor
        $statusLabel = match ($newStatus) {
            'approved' => 'Disetujui',
            'rejected' => 'Ditolak',
            'revision_required' => 'Perlu Revisi',
            default => 'Sedang Ditinjau',
        };

        NotificationService::notify(
            $vr->asesi_id,
            $newStatus === 'revision_required' ? 'revision' : 'validation',
            "Status Validasi: {$statusLabel}",
            "Pengajuan \"{$vr->title}\" telah diperbarui menjadi {$statusLabel}. Alasan: {$validated['decision_reason']}",
            '/asesi'
        );

        if ($vr->assessor_id) {
            NotificationService::notify(
                $vr->assessor_id,
                $newStatus === 'revision_required' ? 'revision' : 'validation',
                "Hasil Validasi Admin: {$statusLabel}",
                "Penilaian untuk {$vr->asesi->name} ({$vr->title}) berstatus {$statusLabel}. Catatan: {$validated['decision_reason']}",
                '/asesor'
            );
        }

        AuditService::log(
            $actor,
            'validation.' . $newStatus,
            'ValidationRequest',
            $vr->id,
            "Validasi #{$vr->id} berubah dari {$previousStatus} ke {$newStatus}: {$validated['decision_reason']}"
        );

        return response()->json([
            'message' => "Keputusan validasi ({$statusLabel}) berhasil disimpan dan dicatat dalam riwayat audit.",
            'data' => $vr->fresh(['logs.actor:id,name', 'validator:id,name']),
            'certificate' => $certificate,
        ]);
    }
}
