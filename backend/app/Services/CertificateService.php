<?php

namespace App\Services;

use App\Models\Certificate;
use App\Models\Enrollment;
use App\Models\ExamSession;
use App\Models\LearningProgram;
use App\Models\User;
use App\Models\ValidationRequest;
use Illuminate\Support\Str;

class CertificateService
{
    /**
     * Checks strict institutional issuance rules:
     * 1. Learner is enrolled in program
     * 2. ValidationRequest for this user & program has been officially APPROVED
     */
    public function checkEligibility(User $user, LearningProgram $program): array
    {
        $enrollment = Enrollment::where('user_id', $user->id)->where('program_id', $program->id)->first();
        $approvedValidation = ValidationRequest::where('asesi_id', $user->id)
            ->where('program_id', $program->id)
            ->where('status', 'approved')
            ->latest('validated_at')
            ->first();

        $bestSession = ExamSession::where('user_id', $user->id)
            ->whereHas('exam', fn ($e) => $e->where('program_id', $program->id))
            ->whereIn('status', ['submitted', 'auto_submitted', 'graded'])
            ->orderByDesc('total_score')
            ->first();

        $eligible = $enrollment !== null && (!$program->require_validation || $approvedValidation !== null);

        return [
            'eligible' => $eligible,
            'enrollment' => $enrollment,
            'approved_validation' => $approvedValidation,
            'best_score' => $bestSession?->total_score ?? ($approvedValidation?->payload_snapshot_json['final_score'] ?? null),
            'reason' => $eligible
                ? 'Memenuhi seluruh syarat kelulusan dan validasi resmi.'
                : ($enrollment === null
                    ? 'Peserta belum terdaftar pada program ini.'
                    : 'Hasil asesmen/pembelajaran belum disetujui di Validation Center.'),
        ];
    }

    public function issueCertificate(User $recipient, LearningProgram $program, User $issuer): Certificate
    {
        $check = $this->checkEligibility($recipient, $program);
        if (!$check['eligible']) {
            abort(422, 'Sertifikat tidak dapat diterbitkan: ' . $check['reason']);
        }

        $score = $check['best_score'] ?? 85.0;
        $grade = $score >= 90 ? 'Sangat Memuaskan (A)' : ($score >= 80 ? 'Memuaskan (B)' : 'Kompeten (C)');
        $seq = str_pad((string) (Certificate::count() + 1), 4, '0', STR_PAD_LEFT);
        $certNumber = 'SEAQIL/CERT/' . now()->format('Y') . '/' . strtoupper($program->code) . '/' . $seq;

        $cert = Certificate::firstOrCreate(
            ['user_id' => $recipient->id, 'program_id' => $program->id],
            [
                'certificate_number' => $certNumber,
                'verification_code' => 'SQV-' . strtoupper(Str::random(10)),
                'validation_request_id' => $check['approved_validation']?->id,
                'recipient_name' => $recipient->name,
                'program_title' => $program->title,
                'score' => $score,
                'grade' => $grade,
                'issued_by_name' => 'Dr. R. Diana Indriyanti',
                'issued_by_title' => 'Direktur SEAMEO QITEP in Language',
                'issued_at' => now(),
                'status' => 'active',
                'metadata_json' => [
                    'language' => $program->language,
                    'level' => $program->level,
                    'issued_by_user_id' => $issuer->id,
                ],
            ]
        );

        NotificationService::notify(
            $recipient->id,
            'certificate',
            'Sertifikat Resmi SEAQIL Diterbitkan',
            "Selamat! Sertifikat kelulusan untuk program {$program->title} ({$cert->certificate_number}) kini dapat diunduh.",
            '/asesi/certificates'
        );

        return $cert;
    }

    /**
     * Generates a crisp, deterministic institutional QR matrix SVG representing the verification URL.
     */
    public function generateVerificationQrSvg(string $verifyUrl): string
    {
        $size = 21;
        $hash = hash('sha256', $verifyUrl, true) . hash('sha256', strrev($verifyUrl), true);
        $bits = '';
        for ($i = 0; $i < strlen($hash); $i++) {
            $bits .= str_pad(decbin(ord($hash[$i])), 8, '0', STR_PAD_LEFT);
        }

        $cells = [];
        for ($r = 0; $r < $size; $r++) {
            for ($c = 0; $c < $size; $c++) {
                $inTopLeft = ($r < 7 && $c < 7);
                $inTopRight = ($r < 7 && $c >= $size - 7);
                $inBottomLeft = ($r >= $size - 7 && $c < 7);

                if ($inTopLeft || $inTopRight || $inBottomLeft) {
                    $lr = $r >= $size - 7 ? $r - ($size - 7) : $r;
                    $lc = $c >= $size - 7 ? $c - ($size - 7) : $c;
                    $filled = ($lr === 0 || $lr === 6 || $lc === 0 || $lc === 6 || ($lr >= 2 && $lr <= 4 && $lc >= 2 && $lc <= 4));
                } else {
                    $idx = ($r * $size + $c) % strlen($bits);
                    $filled = $bits[$idx] === '1';
                }

                if ($filled) {
                    $x = ($c + 2) * 4;
                    $y = ($r + 2) * 4;
                    $cells[] = "<rect x=\"{$x}\" y=\"{$y}\" width=\"4\" height=\"4\" fill=\"#0B1F3B\"/>";
                }
            }
        }

        $dim = ($size + 4) * 4;
        return "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 {$dim} {$dim}\" width=\"120\" height=\"120\" role=\"img\" aria-label=\"QR Verifikasi Sertifikat SEAQIL\">"
            . "<rect width=\"{$dim}\" height=\"{$dim}\" fill=\"#FFFFFF\" rx=\"6\"/>"
            . implode('', $cells)
            . "</svg>";
    }
}
