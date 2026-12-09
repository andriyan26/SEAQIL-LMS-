<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Certificate;
use App\Models\LearningProgram;
use App\Models\User;
use App\Services\AuditService;
use App\Services\CertificateService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class CertificateController extends Controller
{
    public function __construct(private CertificateService $certificateService) {}

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Certificate::with(['user:id,name,email', 'program:id,code,title,language,level', 'validationRequest:id,status,validated_at']);

        if ($user->isAsesi()) {
            $query->where('user_id', $user->id);
        }

        $certs = $query->orderByDesc('issued_at')->get()->map(function (Certificate $c) {
            $verifyUrl = rtrim((string) env('FRONTEND_URL', 'http://localhost:3000'), '/') . '/certificates/verify/' . urlencode($c->verification_code);
            return array_merge($c->toArray(), [
                'verify_url' => $verifyUrl,
                'qr_svg' => $this->certificateService->generateVerificationQrSvg($verifyUrl),
            ]);
        });

        return response()->json(['data' => $certs]);
    }

    public function checkEligibility(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'user_id' => ['required', 'exists:users,id'],
            'program_id' => ['required', 'exists:learning_programs,id'],
        ]);

        $user = User::findOrFail($validated['user_id']);
        $program = LearningProgram::findOrFail($validated['program_id']);

        return response()->json([
            'data' => $this->certificateService->checkEligibility($user, $program),
        ]);
    }

    public function issue(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'user_id' => ['required', 'exists:users,id'],
            'program_id' => ['required', 'exists:learning_programs,id'],
        ]);

        $recipient = User::findOrFail($validated['user_id']);
        $program = LearningProgram::findOrFail($validated['program_id']);
        $cert = $this->certificateService->issueCertificate($recipient, $program, $request->user());

        AuditService::log($request->user(), 'certificate.issued', 'Certificate', $cert->id, "Menerbitkan sertifikat {$cert->certificate_number} untuk {$recipient->name}.");

        $verifyUrl = rtrim((string) env('FRONTEND_URL', 'http://localhost:3000'), '/') . '/certificates/verify/' . urlencode($cert->verification_code);

        return response()->json([
            'message' => 'Sertifikat resmi SEAQIL berhasil diterbitkan.',
            'data' => array_merge($cert->toArray(), [
                'verify_url' => $verifyUrl,
                'qr_svg' => $this->certificateService->generateVerificationQrSvg($verifyUrl),
            ]),
        ], 201);
    }

    /**
     * Public Verification Endpoint (No authentication required so QR scans work publicly)
     */
    public function verifyPublic(string $code): JsonResponse
    {
        $decoded = urldecode($code);
        $cert = Certificate::with(['program:id,code,title,language,level', 'validationRequest:id,status,validated_at'])
            ->where('verification_code', $decoded)
            ->orWhere('certificate_number', $decoded)
            ->first();

        if (!$cert) {
            return response()->json([
                'valid' => false,
                'message' => 'Sertifikat dengan kode atau nomor tersebut tidak ditemukan pada basis data SEAQIL.',
            ], 404);
        }

        $verifyUrl = rtrim((string) env('FRONTEND_URL', 'http://localhost:3000'), '/') . '/certificates/verify/' . urlencode($cert->verification_code);

        return response()->json([
            'valid' => $cert->status === 'active',
            'data' => [
                'certificate_number' => $cert->certificate_number,
                'verification_code' => $cert->verification_code,
                'recipient_name' => $cert->recipient_name,
                'program_title' => $cert->program_title,
                'score' => $cert->score,
                'grade' => $cert->grade,
                'issued_by_name' => $cert->issued_by_name,
                'issued_by_title' => $cert->issued_by_title,
                'issued_at' => $cert->issued_at?->toIso8601String(),
                'status' => $cert->status,
                'organization' => 'SEAMEO QITEP in Language (SEAQIL)',
                'qr_svg' => $this->certificateService->generateVerificationQrSvg($verifyUrl),
            ],
        ]);
    }

    public function downloadPrintable(Request $request, int $id): Response
    {
        $cert = Certificate::with('program')->findOrFail($id);
        $user = $request->user();
        if ($user->isAsesi() && $cert->user_id !== $user->id) {
            abort(403, 'Akses ditolak.');
        }

        $verifyUrl = rtrim((string) env('FRONTEND_URL', 'http://localhost:3000'), '/') . '/certificates/verify/' . urlencode($cert->verification_code);
        $qrSvg = $this->certificateService->generateVerificationQrSvg($verifyUrl);
        $issuedDate = $cert->issued_at?->format('d F Y') ?? now()->format('d F Y');
        $recipient = htmlspecialchars($cert->recipient_name);
        $programTitle = htmlspecialchars($cert->program_title);
        $certNo = htmlspecialchars($cert->certificate_number);
        $verCode = htmlspecialchars($cert->verification_code);
        $grade = htmlspecialchars((string) ($cert->grade ?? 'Kompeten'));
        $issuerName = htmlspecialchars($cert->issued_by_name);
        $issuerTitle = htmlspecialchars($cert->issued_by_title);

        $html = <<<HTML
<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>Sertifikat SEAQIL — {$recipient}</title>
<style>
  @page { size: landscape; margin: 0; }
  body { margin:0; padding:32px; background:#F1F5F9; font-family:'Inter',system-ui,sans-serif; display:flex; flex-direction:column; align-items:center; }
  .toolbar { margin-bottom:18px; }
  .btn { background:#0B1F3B; color:#fff; border:none; padding:10px 20px; border-radius:8px; cursor:pointer; font-weight:600; }
  .sheet { width:1040px; min-height:700px; background:#fff; border:12px solid #0B1F3B; box-shadow:0 24px 60px rgba(11,31,59,0.16); position:relative; padding:56px 68px; box-sizing:border-box; }
  .inner-frame { border:2px solid #C7D2FE; padding:42px 48px; height:100%; box-sizing:border-box; display:flex; flex-direction:column; justify-content:space-between; }
  .top { display:flex; justify-content:space-between; align-items:center; }
  .brand { font-size:24px; font-weight:800; color:#0B1F3B; letter-spacing:0.06em; }
  .brand-sub { font-size:12px; color:#3730A3; letter-spacing:0.12em; text-transform:uppercase; margin-top:2px; }
  .serial { text-align:right; font-size:12px; color:#475569; }
  .center { text-align:center; margin:34px 0; }
  .kicker { font-size:13px; letter-spacing:0.25em; text-transform:uppercase; color:#2563EB; font-weight:600; }
  .title { font-size:40px; font-weight:800; color:#0B1F3B; margin:8px 0 22px; }
  .given { font-size:14px; color:#64748B; }
  .recipient { font-size:34px; font-weight:700; color:#1E3A8A; margin:12px 0; border-bottom:2px solid #E2E8F0; display:inline-block; padding:0 36px 8px; }
  .desc { font-size:15px; color:#334155; max-width:720px; margin:14px auto 0; line-height:1.6; }
  .badge { display:inline-block; margin-top:16px; padding:6px 16px; border-radius:999px; background:#EFF6FF; color:#1D4ED8; font-weight:600; font-size:13px; border:1px solid #BFDBFE; }
  .bottom { display:flex; justify-content:space-between; align-items:flex-end; margin-top:28px; }
  .sig { border-top:1.5px solid #0B1F3B; padding-top:10px; min-width:260px; }
  .sig-name { font-weight:700; color:#0B1F3B; font-size:15px; }
  .sig-title { font-size:12px; color:#475569; }
  .qr-box { display:flex; align-items:center; gap:14px; text-align:left; }
  .qr-meta { font-size:11px; color:#475569; max-width:200px; line-height:1.5; }
  @media print { body { background:#fff; padding:0; } .toolbar { display:none; } .sheet { box-shadow:none; width:100%; } }
</style>
</head>
<body>
  <div class="toolbar"><button class="btn" onclick="window.print()">Unduh PDF / Cetak Sertifikat</button></div>
  <div class="sheet">
    <div class="inner-frame">
      <div class="top">
        <div>
          <div class="brand">SEAQIL</div>
          <div class="brand-sub">SEAMEO QITEP in Language</div>
        </div>
        <div class="serial">
          <div>Nomor Sertifikat: <strong>{$certNo}</strong></div>
          <div>Kode Verifikasi: <strong>{$verCode}</strong></div>
        </div>
      </div>
      <div class="center">
        <div class="kicker">Sertifikat Kompetensi Resmi</div>
        <div class="title">CERTIFICATE OF ACHIEVEMENT</div>
        <div class="given">Dengan bangga diberikan kepada</div>
        <div class="recipient">{$recipient}</div>
        <div class="desc">Atas keberhasilan menyelesaikan seluruh rangkaian pembelajaran, ujian digital, asesmen kompetensi, serta validasi resmi pada program:<br/><strong>{$programTitle}</strong></div>
        <div class="badge">Predikat: {$grade} • Nilai Akhir: {$cert->score}</div>
      </div>
      <div class="bottom">
        <div>
          <div style="font-size:12px;color:#475569;margin-bottom:44px;">Jakarta, {$issuedDate}</div>
          <div class="sig">
            <div class="sig-name">{$issuerName}</div>
            <div class="sig-title">{$issuerTitle}</div>
          </div>
        </div>
        <div class="qr-box">
          {$qrSvg}
          <div class="qr-meta">
            <strong>Verifikasi Keaslian</strong><br/>
            Pindai QR atau kunjungi halaman verifikasi sertifikat SEAQIL dengan kode <strong>{$verCode}</strong>.
          </div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>
HTML;

        return response($html, 200, ['Content-Type' => 'text/html; charset=UTF-8']);
    }
}
