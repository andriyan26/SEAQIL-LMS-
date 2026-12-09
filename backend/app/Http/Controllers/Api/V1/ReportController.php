<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Assessment;
use App\Models\AuditLog;
use App\Models\Enrollment;
use App\Models\ExamSession;
use App\Models\LearningProgram;
use App\Models\LearningProgress;
use App\Models\Submission;
use App\Models\User;
use App\Models\ValidationRequest;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class ReportController extends Controller
{
    public function generate(Request $request): JsonResponse
    {
        $type = $request->string('type', 'enrollments')->toString();
        $data = $this->buildReportRows($type, $request);

        return response()->json([
            'data' => $data,
        ]);
    }

    public function export(Request $request): Response
    {
        $type = $request->string('type', 'enrollments')->toString();
        $format = strtolower($request->string('format', 'csv')->toString());
        $report = $this->buildReportRows($type, $request);

        AuditService::log($request->user(), 'report.exported', 'Report', null, "Mengekspor laporan {$type} dalam format {$format}.");

        if ($format === 'pdf' || $format === 'html') {
            $html = $this->renderPrintableReportHtml($report);
            return response($html, 200, [
                'Content-Type' => 'text/html; charset=UTF-8',
            ]);
        }

        // Excel-compatible UTF-8 BOM CSV
        $lines = [];
        $lines[] = implode(',', array_map(fn ($h) => '"' . str_replace('"', '""', $h) . '"', $report['columns']));
        foreach ($report['rows'] as $row) {
            $lines[] = implode(',', array_map(fn ($v) => '"' . str_replace('"', '""', (string) $v) . '"', array_values($row)));
        }

        $csv = "\xEF\xBB\xBF" . implode("\n", $lines);
        return response($csv, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="seaqil-laporan-' . $type . '-' . now()->format('Ymd') . '.csv"',
        ]);
    }

    private function buildReportRows(string $type, Request $request): array
    {
        $dateFrom = $request->string('date_from')->trim()->toString();
        $dateTo = $request->string('date_to')->trim()->toString();
        $programId = $request->integer('program_id') ?: null;
        $classId = $request->integer('class_id') ?: null;
        $userId = $request->integer('user_id') ?: null;

        return match ($type) {
            'users' => [
                'type' => 'users',
                'title' => 'Laporan Pengguna SEAQIL',
                'columns' => ['ID', 'Nama', 'Email', 'Peran', 'Status', 'Kelompok', 'Instansi', 'Terdaftar'],
                'rows' => User::with(['role', 'profile'])
                    ->when($userId, fn ($q) => $q->where('id', $userId))
                    ->when($dateFrom, fn ($q) => $q->whereDate('created_at', '>=', $dateFrom))
                    ->when($dateTo, fn ($q) => $q->whereDate('created_at', '<=', $dateTo))
                    ->get()
                    ->map(fn ($u) => [
                        $u->id, $u->name, $u->email, $u->role?->code, $u->status,
                        $u->user_group ?? '-', $u->profile?->institution ?? '-', $u->created_at?->format('Y-m-d'),
                    ])->all(),
            ],
            'programs' => [
                'type' => 'programs',
                'title' => 'Laporan Program Pembelajaran',
                'columns' => ['Kode', 'Nama Program', 'Bahasa', 'Tingkat', 'Status', 'Kursus', 'Peserta', 'Ujian'],
                'rows' => LearningProgram::withCount(['courses', 'enrollments', 'exams'])
                    ->when($programId, fn ($q) => $q->where('id', $programId))
                    ->get()
                    ->map(fn ($p) => [
                        $p->code, $p->title, $p->language, $p->level, $p->status,
                        $p->courses_count, $p->enrollments_count, $p->exams_count,
                    ])->all(),
            ],
            'module_progress', 'learning' => [
                'type' => $type,
                'title' => 'Laporan Progres Modul & Pembelajaran',
                'columns' => ['Peserta', 'Program', 'Kursus', 'Materi Selesai', 'Total Materi', 'Progres (%)', 'Akses Terakhir'],
                'rows' => LearningProgress::with(['user:id,name', 'program:id,title', 'course:id,title'])
                    ->when($programId, fn ($q) => $q->where('program_id', $programId))
                    ->when($userId, fn ($q) => $q->where('user_id', $userId))
                    ->get()
                    ->map(fn ($lp) => [
                        $lp->user?->name, $lp->program?->title, $lp->course?->title,
                        $lp->completed_lessons_count, $lp->total_lessons_count,
                        $lp->progress_percent . '%', $lp->last_accessed_at?->format('Y-m-d H:i') ?? '-',
                    ])->all(),
            ],
            'quizzes' => [
                'type' => 'quizzes',
                'title' => 'Laporan Pengumpulan Tugas & Latihan',
                'columns' => ['Peserta', 'Tugas', 'Status', 'Nilai', 'Dikumpulkan'],
                'rows' => Submission::with(['user:id,name', 'assignment:id,title'])
                    ->when($userId, fn ($q) => $q->where('user_id', $userId))
                    ->get()
                    ->map(fn ($s) => [
                        $s->user?->name, $s->assignment?->title, $s->status,
                        $s->score ?? '-', $s->submitted_at?->format('Y-m-d H:i') ?? '-',
                    ])->all(),
            ],
            'exams' => [
                'type' => 'exams',
                'title' => 'Laporan Hasil Ujian Digital',
                'columns' => ['Peserta', 'Ujian', 'Status', 'Skor Objektif', 'Skor Manual', 'Nilai Akhir', 'Lulus', 'Pelanggaran', 'Tanggal'],
                'rows' => ExamSession::with(['user:id,name', 'exam:id,code,title,program_id'])
                    ->when($programId, fn ($q) => $q->whereHas('exam', fn ($e) => $e->where('program_id', $programId)))
                    ->when($userId, fn ($q) => $q->where('user_id', $userId))
                    ->when($dateFrom, fn ($q) => $q->whereDate('started_at', '>=', $dateFrom))
                    ->when($dateTo, fn ($q) => $q->whereDate('started_at', '<=', $dateTo))
                    ->get()
                    ->map(fn ($s) => [
                        $s->user?->name, $s->exam?->title, $s->status,
                        $s->objective_score, $s->manual_score, $s->total_score,
                        $s->passed === null ? 'Menunggu' : ($s->passed ? 'Lulus' : 'Belum Lulus'),
                        $s->violation_status, $s->started_at?->format('Y-m-d H:i'),
                    ])->all(),
            ],
            'assessments', 'assessor_activity' => [
                'type' => $type,
                'title' => $type === 'assessor_activity' ? 'Laporan Aktivitas Asesor' : 'Laporan Hasil Asesmen Kompetensi',
                'columns' => ['Asesor', 'Asesi', 'Program', 'Status', 'Nilai Akhir', 'Rekomendasi', 'Tanggal Penilaian'],
                'rows' => Assessment::with(['assessor:id,name', 'asesi:id,name', 'program:id,title'])
                    ->when($programId, fn ($q) => $q->where('program_id', $programId))
                    ->when($userId, fn ($q) => $q->where('asesi_id', $userId)->orWhere('assessor_id', $userId))
                    ->get()
                    ->map(fn ($a) => [
                        $a->assessor?->name, $a->asesi?->name, $a->program?->title,
                        $a->status, $a->final_score, $a->recommendation ?? '-',
                        $a->graded_at?->format('Y-m-d H:i') ?? '-',
                    ])->all(),
            ],
            'validations' => [
                'type' => 'validations',
                'title' => 'Laporan Validation Center',
                'columns' => ['ID', 'Judul', 'Jenis', 'Asesi', 'Status', 'Validator', 'Alasan Keputusan', 'Tanggal'],
                'rows' => ValidationRequest::with(['asesi:id,name', 'validator:id,name'])
                    ->when($programId, fn ($q) => $q->where('program_id', $programId))
                    ->when($userId, fn ($q) => $q->where('asesi_id', $userId))
                    ->get()
                    ->map(fn ($v) => [
                        $v->id, $v->title, $v->target_type, $v->asesi?->name, $v->status,
                        $v->validator?->name ?? '-', $v->decision_reason ?? '-',
                        $v->validated_at?->format('Y-m-d H:i') ?? $v->submitted_at?->format('Y-m-d H:i'),
                    ])->all(),
            ],
            'system_activity' => [
                'type' => 'system_activity',
                'title' => 'Laporan Aktivitas Sistem & Audit Trail',
                'columns' => ['Waktu', 'Pengguna', 'Peran', 'Aksi', 'Entitas', 'Deskripsi', 'IP'],
                'rows' => AuditLog::with('user:id,name')
                    ->when($userId, fn ($q) => $q->where('user_id', $userId))
                    ->when($dateFrom, fn ($q) => $q->whereDate('created_at', '>=', $dateFrom))
                    ->when($dateTo, fn ($q) => $q->whereDate('created_at', '<=', $dateTo))
                    ->orderByDesc('created_at')
                    ->limit(200)
                    ->get()
                    ->map(fn ($l) => [
                        $l->created_at?->format('Y-m-d H:i:s'), $l->user?->name ?? 'Sistem',
                        $l->role_name ?? '-', $l->action, $l->entity_type ?? '-',
                        $l->description ?? '-', $l->ip_address ?? '-',
                    ])->all(),
            ],
            default => [
                'type' => 'enrollments',
                'title' => 'Laporan Pendaftaran Program',
                'columns' => ['Peserta', 'Email', 'Program', 'Kelas', 'Status', 'Progres (%)', 'Tanggal Daftar'],
                'rows' => Enrollment::with(['user:id,name,email', 'program:id,title', 'learningClass:id,name'])
                    ->when($programId, fn ($q) => $q->where('program_id', $programId))
                    ->when($classId, fn ($q) => $q->where('class_id', $classId))
                    ->when($userId, fn ($q) => $q->where('user_id', $userId))
                    ->get()
                    ->map(fn ($e) => [
                        $e->user?->name, $e->user?->email, $e->program?->title,
                        $e->learningClass?->name ?? '-', $e->status,
                        $e->progress_percent . '%', $e->enrolled_at?->format('Y-m-d'),
                    ])->all(),
            ],
        };
    }

    private function renderPrintableReportHtml(array $report): string
    {
        $title = htmlspecialchars($report['title']);
        $ths = collect($report['columns'])->map(fn ($c) => '<th>' . htmlspecialchars($c) . '</th>')->implode('');
        $trs = collect($report['rows'])->map(function ($row) {
            $tds = collect($row)->map(fn ($v) => '<td>' . htmlspecialchars((string) $v) . '</td>')->implode('');
            return "<tr>{$tds}</tr>";
        })->implode('');
        $generatedAt = now()->format('d F Y, H:i') . ' WIB';

        return <<<HTML
<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>{$title} — SEAQIL</title>
<style>
  body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; color: #0B1F3B; margin: 32px; }
  .header { display:flex; justify-content:space-between; align-items:flex-end; border-bottom: 2px solid #0B1F3B; padding-bottom: 14px; margin-bottom: 22px; }
  h1 { margin: 0; font-size: 20px; color: #0B1F3B; }
  .sub { font-size: 12px; color: #475569; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th { background: #0B1F3B; color: #FFF; text-align: left; padding: 9px 10px; }
  td { border-bottom: 1px solid #E2E8F0; padding: 8px 10px; }
  tr:nth-child(even) td { background: #F8FAFC; }
  .btn { background:#1D4ED8; color:#fff; border:none; padding:8px 16px; border-radius:6px; cursor:pointer; font-size:13px; }
  @media print { .no-print { display: none; } body { margin: 12px; } }
</style>
</head>
<body>
  <div class="header">
    <div>
      <h1>SEAQIL — {$title}</h1>
      <div class="sub">SEAMEO QITEP in Language • Dicetak pada {$generatedAt}</div>
    </div>
    <button class="btn no-print" onclick="window.print()">Simpan sebagai PDF / Cetak</button>
  </div>
  <table>
    <thead><tr>{$ths}</tr></thead>
    <tbody>{$trs}</tbody>
  </table>
</body>
</html>
HTML;
    }
}
