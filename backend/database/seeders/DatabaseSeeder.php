<?php

namespace Database\Seeders;

use App\Models\AiDocument;
use App\Models\AppNotification;
use App\Models\Assessment;
use App\Models\AssessmentRubric;
use App\Models\AssessmentScore;
use App\Models\AssessorAssignment;
use App\Models\Assignment;
use App\Models\AuditLog;
use App\Models\Certificate;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Exam;
use App\Models\ExamActivityLog;
use App\Models\ExamAnswer;
use App\Models\ExamSession;
use App\Models\ExamToken;
use App\Models\LearningClass;
use App\Models\LearningProgram;
use App\Models\LearningProgress;
use App\Models\LearningResource;
use App\Models\Lesson;
use App\Models\LessonProgress;
use App\Models\LoginLog;
use App\Models\Module;
use App\Models\Permission;
use App\Models\Question;
use App\Models\QuestionOption;
use App\Models\Role;
use App\Models\Submission;
use App\Models\SystemSetting;
use App\Models\TokenUsage;
use App\Models\User;
use App\Models\ValidationLog;
use App\Models\ValidationRequest;
use App\Services\RagAiService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Crypt;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        // 1. Roles & Permissions
        $adminRole = Role::firstOrCreate(['code' => 'ADMIN'], ['name' => 'Administrator', 'description' => 'Pengelola penuh ekosistem SEAQIL']);
        $asesorRole = Role::firstOrCreate(['code' => 'ASESOR'], ['name' => 'Asesor', 'description' => 'Penilai kompetensi peserta pada program yang ditugaskan']);
        $asesiRole = Role::firstOrCreate(['code' => 'ASESI'], ['name' => 'Asesi', 'description' => 'Peserta pembelajaran, ujian digital, dan sertifikasi SEAQIL']);

        $permissionSpecs = [
            ['users.manage', 'Kelola Pengguna', 'users'],
            ['programs.manage', 'Kelola Program & Kursus', 'lms'],
            ['programs.learn', 'Akses Materi Pembelajaran', 'lms'],
            ['exams.manage', 'Kelola Ujian & Bank Soal', 'exams'],
            ['exams.take', 'Mengikuti Ujian Digital', 'exams'],
            ['tokens.manage', 'Kelola Token Ujian', 'exams'],
            ['monitoring.view', 'Pantau Ujian Real-Time', 'monitoring'],
            ['assessments.grade', 'Menilai Asesmen Peserta', 'assessments'],
            ['validations.decide', 'Memvalidasi Hasil di Validation Center', 'validations'],
            ['ai.use', 'Menggunakan SEAQIL AI Assistant', 'ai'],
            ['ai.documents', 'Mengelola Basis Dokumen RAG', 'ai'],
            ['reports.export', 'Membuat & Ekspor Laporan', 'reports'],
            ['certificates.issue', 'Menerbitkan Sertifikat Resmi', 'certificates'],
            ['system.settings', 'Mengatur Kebijakan Sistem & Audit', 'system'],
        ];

        $permIds = [];
        foreach ($permissionSpecs as [$code, $name, $module]) {
            $p = Permission::firstOrCreate(['code' => $code], ['name' => $name, 'module' => $module]);
            $permIds[$code] = $p->id;
        }

        $adminRole->permissions()->sync(array_values($permIds));
        $asesorRole->permissions()->sync([
            $permIds['programs.learn'],
            $permIds['monitoring.view'],
            $permIds['assessments.grade'],
            $permIds['ai.use'],
            $permIds['ai.documents'],
        ]);
        $asesiRole->permissions()->sync([
            $permIds['programs.learn'],
            $permIds['exams.take'],
            $permIds['ai.use'],
        ]);

        // 2. Development Accounts (All 3 Roles + Account Status Samples)
        $admin = $this->seedUser($adminRole->id, 'Dr. Hendra Wijaya', 'admin.seaqil', 'admin@seaqil.org', 'Seaqil@2026!Admin', 'active', 'Tim Pusat SEAQIL', 'SEAMEO QITEP in Language', 'Kebijakan Pendidikan Bahasa', 'SQ-AD-00001');
        $asesor1 = $this->seedUser($asesorRole->id, 'Dr. Nadia Kusuma, M.Hum.', 'asesor.nadia', 'asesor@seaqil.org', 'Seaqil@2026!Asesor', 'active', 'Asesor Senior', 'SEAMEO QITEP in Language', 'Bahasa Inggris & BIPA', 'SQ-AS-00001');
        $asesor2 = $this->seedUser($asesorRole->id, 'Kenji Takahashi, M.Ed.', 'asesor.kenji', 'asesor2@seaqil.org', 'Seaqil@2026!Asesor', 'active', 'Asesor Internasional', 'SEAMEO QITEP in Language', 'Bahasa Jepang', 'SQ-AS-00002');
        $asesi1 = $this->seedUser($asesiRole->id, 'Rani Pratiwi, S.Pd.', 'asesi.rani', 'asesi@seaqil.org', 'Seaqil@2026!User', 'active', 'Angkatan 2026-A', 'SMA Negeri 8 Jakarta', 'Bahasa Inggris', 'SQ-PS-00001');
        $asesi2 = $this->seedUser($asesiRole->id, 'Budi Santoso, S.Pd.', 'asesi.budi', 'asesi2@seaqil.org', 'Seaqil@2026!User', 'active', 'Angkatan 2026-A', 'Balai Bahasa Yogyakarta', 'BIPA / Bahasa Indonesia', 'SQ-PS-00002');
        $asesi3 = $this->seedUser($asesiRole->id, 'Siti Aisyah, S.Pd.', 'asesi.siti', 'asesi3@seaqil.org', 'Seaqil@2026!User', 'active', 'Angkatan 2026-B', 'SMK Negeri 2 Bandung', 'Bahasa Jepang', 'SQ-PS-00003');
        $this->seedUser($asesiRole->id, 'Dimas Pratama (Belum Verifikasi)', 'pending.user', 'pending@seaqil.org', 'Seaqil@2026!User', 'pending_verification', 'Angkatan 2026-B', 'SMA Harapan Surabaya', 'Bahasa Jerman', 'SQ-PS-00004', false);
        $otpUser = $this->seedUser($asesiRole->id, 'Arif Hidayat (Demo OTP)', 'otp.user', 'otp@seaqil.org', 'Seaqil@2026!User', 'active', 'Angkatan 2026-B', 'SMA Negeri 3 Semarang', 'Bahasa Prancis', 'SQ-PS-00006', true);
        $otpUser->update(['otp_enabled' => true]);
        $this->seedUser($asesiRole->id, 'Akun Ditangguhkan Demo', 'suspended.user', 'suspended@seaqil.org', 'Seaqil@2026!User', 'suspended', 'Arsip', 'Mitra Eksternal', 'Bahasa Prancis', 'SQ-PS-00005', true);

        // 3. System Settings
        $settings = [
            ['platform.institution', 'general', 'SEAMEO QITEP in Language (SEAQIL)', 'string', 'Nama lembaga resmi', true],
            ['platform.tagline', 'general', 'Empowering Language Learning Through Technology.', 'string', 'Tagline platform', true],
            ['auth.otp_required_roles', 'security', json_encode([]), 'json', 'Daftar peran yang diwajibkan OTP saat login (ADMIN, ASESOR, ASESI)', false],
            ['auth.max_login_attempts', 'security', '5', 'integer', 'Maksimum percobaan login gagal sebelum akun dikunci sementara', false],
            ['auth.lockout_minutes', 'security', '15', 'integer', 'Durasi penguncian sementara akun (menit)', false],
            ['exam.autosave_interval_sec', 'exam', '15', 'integer', 'Interval autosave jawaban ujian (detik)', true],
            ['ai.daily_token_limit', 'ai', '50000', 'integer', 'Batas token harian SEAQIL AI per pengguna', false],
            ['ai.exam_lock_enabled', 'ai', 'true', 'boolean', 'Nonaktifkan AI secara otomatis saat peserta berada dalam sesi ujian aktif', false],
        ];
        foreach ($settings as [$k, $g, $v, $t, $d, $pub]) {
            SystemSetting::updateOrCreate(['key' => $k], [
                'group' => $g, 'value' => $v, 'value_type' => $t, 'description' => $d, 'is_public' => $pub, 'updated_by' => $admin->id,
            ]);
        }

        // 4. Learning Programs, Courses, Classes, Modules & Lessons (All 7 Content Types)
        $prog1 = LearningProgram::firstOrCreate(['code' => 'HOTS-ENG-26'], [
            'title' => 'Pembelajaran Bahasa Berbasis HOTS & Literasi Digital',
            'slug' => 'pembelajaran-bahasa-berbasis-hots-literasi-digital',
            'description' => 'Program pelatihan unggulan SEAQIL untuk merancang pembelajaran dan asesmen keterampilan berpikir tingkat tinggi (HOTS) bagi pendidik bahasa di Asia Tenggara.',
            'language' => 'Bahasa Inggris',
            'level' => 'Lanjutan',
            'category' => 'Pedagogi & HOTS',
            'status' => 'published',
            'start_date' => now()->subDays(20),
            'end_date' => now()->addDays(60),
            'passing_score' => 75,
            'require_validation' => true,
            'validation_policy_json' => ['require_module_completion' => true, 'require_assessor_review' => true, 'require_admin_approval' => true],
            'created_by' => $admin->id,
        ]);

        $prog2 = LearningProgram::firstOrCreate(['code' => 'BIPA-INT-26'], [
            'title' => 'Sertifikasi Pengajaran BIPA Tingkat Menengah',
            'slug' => 'sertifikasi-pengajaran-bipa-tingkat-menengah',
            'description' => 'Program penguatan metodologi pengajaran Bahasa Indonesia bagi Penutur Asing (BIPA) berbasis standar CEFR dan budaya Nusantara.',
            'language' => 'Bahasa Indonesia',
            'level' => 'Menengah',
            'category' => 'Pengajaran BIPA',
            'status' => 'published',
            'start_date' => now()->subDays(30),
            'end_date' => now()->addDays(45),
            'passing_score' => 78,
            'require_validation' => true,
            'validation_policy_json' => ['require_module_completion' => true, 'require_assessor_review' => true, 'require_admin_approval' => true],
            'created_by' => $admin->id,
        ]);

        $prog3 = LearningProgram::firstOrCreate(['code' => 'JPN-CEFR-26'], [
            'title' => 'Metodologi Pengajaran Bahasa Jepang Komunikatif (A2–B1)',
            'slug' => 'metodologi-pengajaran-bahasa-jepang-komunikatif',
            'description' => 'Pengembangan rancangan pembelajaran interaktif bahasa Jepang berbasis Can-Do Statements dan evaluasi komunikatif.',
            'language' => 'Bahasa Jepang',
            'level' => 'Menengah',
            'category' => 'Bahasa Asing',
            'status' => 'published',
            'start_date' => now()->subDays(10),
            'end_date' => now()->addDays(75),
            'passing_score' => 75,
            'require_validation' => true,
            'created_by' => $admin->id,
        ]);

        // Courses
        $c1 = Course::firstOrCreate(['code' => 'HOTS-101'], [
            'program_id' => $prog1->id, 'title' => 'Kerangka HOTS & Taksonomi Bloom Revisi dalam Kelas Bahasa', 'slug' => 'kerangka-hots-taksonomi-bloom',
            'description' => 'Menerapkan level kognitif C4 (Analisis), C5 (Evaluasi), dan C6 (Kreasi) dalam pembelajaran keterampilan berbahasa.',
            'order_index' => 1, 'estimated_hours' => 8, 'status' => 'published', 'created_by' => $admin->id,
        ]);
        $c2 = Course::firstOrCreate(['code' => 'HOTS-102'], [
            'program_id' => $prog1->id, 'title' => 'Perancangan Instrumen Asesmen Literasi Autentik', 'slug' => 'perancangan-instrumen-asesmen-literasi',
            'description' => 'Menyusun stimulus teks multimodal, rubrik analitik, dan umpan balik formatif berbasis bukti.',
            'order_index' => 2, 'estimated_hours' => 6, 'status' => 'published', 'created_by' => $admin->id,
        ]);
        $c3 = Course::firstOrCreate(['code' => 'BIPA-201'], [
            'program_id' => $prog2->id, 'title' => 'Desain Silabus BIPA Berbasis Standar Kompetensi Lulusan', 'slug' => 'desain-silabus-bipa-skl',
            'description' => 'Pemetaan kompetensi BIPA 1–7, pendekatan lintas budaya, dan penyusunan bahan ajar kontekstual.',
            'order_index' => 1, 'estimated_hours' => 10, 'status' => 'published', 'created_by' => $admin->id,
        ]);
        $c4 = Course::firstOrCreate(['code' => 'JPN-301'], [
            'program_id' => $prog3->id, 'title' => 'Strategi JF Standard & Can-Do Statements di Kelas', 'slug' => 'strategi-jf-standard-can-do',
            'description' => 'Implementasi pengajaran komunikatif bahasa Jepang menggunakan skenario kehidupan nyata.',
            'order_index' => 1, 'estimated_hours' => 8, 'status' => 'published', 'created_by' => $admin->id,
        ]);

        // Classes
        $cls1 = LearningClass::firstOrCreate(['code' => 'CLS-HOTS-A'], [
            'program_id' => $prog1->id, 'course_id' => $c1->id, 'name' => 'Kelas HOTS Angkatan 2026-A (Nasional)',
            'schedule_info' => 'Selasa & Kamis, 14:00–16:00 WIB (Sinkron + Asinkron)', 'start_date' => now()->subDays(15), 'end_date' => now()->addDays(45),
            'capacity' => 40, 'assessor_id' => $asesor1->id, 'status' => 'active',
        ]);
        $cls2 = LearningClass::firstOrCreate(['code' => 'CLS-BIPA-A'], [
            'program_id' => $prog2->id, 'course_id' => $c3->id, 'name' => 'Kelas Sertifikasi BIPA Gelombang I',
            'schedule_info' => 'Senin & Rabu, 09:00–11:00 WIB', 'start_date' => now()->subDays(25), 'end_date' => now()->addDays(35),
            'capacity' => 35, 'assessor_id' => $asesor1->id, 'status' => 'active',
        ]);
        $cls3 = LearningClass::firstOrCreate(['code' => 'CLS-JPN-B'], [
            'program_id' => $prog3->id, 'course_id' => $c4->id, 'name' => 'Kelas Bahasa Jepang Komunikatif 2026',
            'schedule_info' => 'Jumat, 13:30–16:00 WIB', 'start_date' => now()->subDays(10), 'end_date' => now()->addDays(60),
            'capacity' => 30, 'assessor_id' => $asesor2->id, 'status' => 'active',
        ]);

        // Modules & Lessons (Covering text, video, pdf, document, image, external_link, interactive)
        $m1 = Module::firstOrCreate(['course_id' => $c1->id, 'title' => 'Modul 1: Fondasi Pedagogi HOTS dalam Bahasa'], ['description' => 'Konsep inti dan perbedaan LOTS vs HOTS dalam teks kebahasaan.', 'order_index' => 1, 'is_published' => true]);
        $m2 = Module::firstOrCreate(['course_id' => $c1->id, 'title' => 'Modul 2: Stimulus Multimodal & Latihan Interaktif'], ['description' => 'Menyusun pertanyaan pemantik dan analisis wacana kritis.', 'order_index' => 2, 'is_published' => true]);
        $m3 = Module::firstOrCreate(['course_id' => $c3->id, 'title' => 'Modul 1: Prinsip Pengajaran BIPA Komunikatif'], ['description' => 'Adaptasi materi budaya dan struktur bahasa Indonesia untuk penutur asing.', 'order_index' => 1, 'is_published' => true]);

        $l1 = Lesson::firstOrCreate(['module_id' => $m1->id, 'slug' => 'pengantar-hots-seaqil'], [
            'title' => 'Pengantar Konsep HOTS & Taksonomi Bloom Revisi',
            'content_type' => 'text',
            'content_body' => "### Pengantar Pembelajaran Berbasis HOTS (SEAQIL)\n\nHigher-Order Thinking Skills (HOTS) menempatkan peserta didik pada proses kognitif **Menganalisis (C4)**, **Mengevaluasi (C5)**, dan **Mencipta (C6)**. Dalam konteks pembelajaran bahasa, HOTS bukan sekadar membuat soal yang sulit, melainkan merancang stimulus autentik—seperti artikel berita, infografis, atau dialog kontekstual—yang mendorong peserta membandingkan perspektif, menarik inferensi, dan memproduksi teks argumentatif yang koheren.\n\n**Prinsip Utama SEAQIL:**\n1. Gunakan teks otentik yang dekat dengan kehidupan nyata Asia Tenggara.\n2. Dorong kolaborasi analisis wacana lintas budaya.\n3. Sediakan rubrik evaluasi yang transparan dan umpan balik formatif yang spesifik.",
            'duration_minutes' => 20, 'order_index' => 1, 'is_downloadable' => true, 'is_published' => true,
        ]);
        $l2 = Lesson::firstOrCreate(['module_id' => $m1->id, 'slug' => 'video-desain-kelas-bahasa'], [
            'title' => 'Video Kuliah: Transformasi Kelas Bahasa Konvensional ke HOTS',
            'content_type' => 'video',
            'content_body' => 'Simak pemaparan pakar SEAQIL mengenai integrasi pertanyaan terbuka dan strategi scaffolding pada kelas bahasa menengah.',
            'media_url' => 'https://www.youtube.com/embed/dQw4w9WgXcQ',
            'duration_minutes' => 25, 'order_index' => 2, 'is_downloadable' => false, 'is_published' => true,
        ]);
        $l3 = Lesson::firstOrCreate(['module_id' => $m1->id, 'slug' => 'panduan-pdf-stimulus-hots'], [
            'title' => 'Dokumen PDF: Pedoman Penyusunan Stimulus Literasi Membaca',
            'content_type' => 'pdf',
            'content_body' => 'Panduan praktis penyusunan stimulus teks non-fiksi, tabel data, dan teks sastra untuk asesmen HOTS.',
            'media_url' => 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
            'duration_minutes' => 15, 'order_index' => 3, 'is_downloadable' => true, 'is_published' => true,
        ]);
        $l4 = Lesson::firstOrCreate(['module_id' => $m2->id, 'slug' => 'latihan-interaktif-kategorisasi-bloom'], [
            'title' => 'Materi Interaktif: Klasifikasi Kata Kerja Operasional C4–C6',
            'content_type' => 'interactive',
            'content_body' => 'Uji cepat pemahaman Anda dalam membedakan instruksi LOTS dan HOTS sebelum melangkah ke ujian kompetensi.',
            'duration_minutes' => 15, 'order_index' => 1, 'is_downloadable' => false, 'is_published' => true,
            'interactive_config_json' => [
                'check_questions' => [
                    ['q' => 'Manakah kata kerja operasional yang termasuk level C5 (Mengevaluasi)?', 'options' => ['Menyebutkan', 'Mengkritisi & Menilai argumen', 'Menyalin definisi'], 'answer' => 1],
                    ['q' => 'Ciri utama stimulus soal HOTS dalam pembelajaran bahasa adalah...', 'options' => ['Mengandalkan hafalan semata', 'Kontekstual, autentik, dan menuntut penalaran', 'Hanya berupa satu kalimat pendek'], 'answer' => 1],
                ],
            ],
        ]);
        $l5 = Lesson::firstOrCreate(['module_id' => $m2->id, 'slug' => 'referensi-cefr-eksternal'], [
            'title' => 'Tautan Eksternal: Kerangka Referensi CEFR & UNESCO Literacy',
            'content_type' => 'external_link',
            'content_body' => 'Pelajari dokumentasi resmi kerangka CEFR Companion Volume sebagai acuan pemetaan capaian pembelajaran bahasa.',
            'media_url' => 'https://www.coe.int/en/web/common-european-framework-reference-languages',
            'duration_minutes' => 10, 'order_index' => 2, 'is_downloadable' => false, 'is_published' => true,
        ]);
        $l6 = Lesson::firstOrCreate(['module_id' => $m3->id, 'slug' => 'fondasi-bipa-komunikatif'], [
            'title' => 'Prinsip Pengajaran BIPA Lintas Budaya & CEFR',
            'content_type' => 'text',
            'content_body' => "### Metodologi Pengajaran BIPA SEAQIL\n\nPengajaran Bahasa Indonesia bagi Penutur Asing (BIPA) menuntut integrasi harmonis antara ketepatan gramatikal (imbuhan me-N, di-, ber-, ke-an) dan kesantunan pragmatik budaya Indonesia.\n\n**Fokus BIPA Menengah (B1–B2):**\n- Mampu memaparkan opini secara runtut tentang isu pendidikan, lingkungan, dan sosial budaya.\n- Menguasai perbedaan ragam baku tulis dan ragam tutur sehari-hari.",
            'duration_minutes' => 25, 'order_index' => 1, 'is_downloadable' => true, 'is_published' => true,
        ]);

        LearningResource::firstOrCreate(['lesson_id' => $l1->id, 'title' => 'Template RPP Bahasa Berbasis HOTS (DOCX)'], [
            'course_id' => $c1->id, 'resource_type' => 'document', 'external_url' => 'https://seaqil.org/resources/template-rpp-hots', 'is_downloadable' => true, 'uploaded_by' => $admin->id,
        ]);

        // Enrollments & Progress
        Enrollment::firstOrCreate(['user_id' => $asesi1->id, 'program_id' => $prog1->id], ['class_id' => $cls1->id, 'status' => 'active', 'progress_percent' => 60]);
        Enrollment::firstOrCreate(['user_id' => $asesi1->id, 'program_id' => $prog2->id], ['class_id' => $cls2->id, 'status' => 'active', 'progress_percent' => 50]);
        Enrollment::firstOrCreate(['user_id' => $asesi2->id, 'program_id' => $prog1->id], ['class_id' => $cls1->id, 'status' => 'active', 'progress_percent' => 80]);
        Enrollment::firstOrCreate(['user_id' => $asesi3->id, 'program_id' => $prog2->id], ['class_id' => $cls2->id, 'status' => 'completed', 'progress_percent' => 100, 'completed_at' => now()->subDays(3)]);
        Enrollment::firstOrCreate(['user_id' => $asesi3->id, 'program_id' => $prog3->id], ['class_id' => $cls3->id, 'status' => 'active', 'progress_percent' => 45]);

        foreach ([$l1, $l2, $l3] as $lesson) {
            LessonProgress::firstOrCreate(['user_id' => $asesi1->id, 'lesson_id' => $lesson->id], [
                'status' => 'completed', 'progress_percent' => 100, 'time_spent_seconds' => 920, 'completed_at' => now()->subDays(2),
            ]);
        }
        LessonProgress::firstOrCreate(['user_id' => $asesi3->id, 'lesson_id' => $l6->id], [
            'status' => 'completed', 'progress_percent' => 100, 'time_spent_seconds' => 1500, 'completed_at' => now()->subDays(4),
        ]);
        LearningProgress::firstOrCreate(['user_id' => $asesi1->id, 'course_id' => $c1->id], [
            'program_id' => $prog1->id, 'completed_lessons_count' => 3, 'total_lessons_count' => 5, 'progress_percent' => 60, 'last_accessed_at' => now()->subHours(5),
        ]);
        LearningProgress::firstOrCreate(['user_id' => $asesi3->id, 'course_id' => $c3->id], [
            'program_id' => $prog2->id, 'completed_lessons_count' => 1, 'total_lessons_count' => 1, 'progress_percent' => 100, 'last_accessed_at' => now()->subDays(3), 'completed_at' => now()->subDays(3),
        ]);

        // Assignment & Submission
        $asg1 = Assignment::firstOrCreate(['course_id' => $c1->id, 'title' => 'Rancangan Stimulus Teks & 3 Pertanyaan HOTS'], [
            'module_id' => $m1->id,
            'instructions' => 'Susunlah satu teks bacaan autentik (150–250 kata) beserta 3 butir pertanyaan level C4, C5, dan C6 disertai rubrik penskoran singkat.',
            'due_date' => now()->addDays(10), 'max_score' => 100, 'allow_file_upload' => true, 'status' => 'published', 'created_by' => $admin->id,
        ]);
        Submission::firstOrCreate(['assignment_id' => $asg1->id, 'user_id' => $asesi1->id], [
            'content_text' => 'Stimulus: Artikel Dampak AI pada Literasi Remaja Asia Tenggara. Pertanyaan C4: Bandingkan dua sudut pandang penulis mengenai otomatisasi terjemahan...',
            'submitted_at' => now()->subDays(1), 'score' => 88, 'feedback' => 'Stimulus sangat relevan dan pertanyaan C4–C6 sudah terukur dengan baik.', 'graded_by' => $asesor1->id, 'graded_at' => now()->subHours(12), 'status' => 'graded',
        ]);

        // 5. Examinations, Question Bank & Secure Tokens
        $exam1 = Exam::firstOrCreate(['code' => 'EXM-HOTS-2026'], [
            'program_id' => $prog1->id, 'course_id' => $c1->id, 'class_id' => $cls1->id,
            'title' => 'Ujian Kompetensi Pedagogi Bahasa Berbasis HOTS 2026',
            'description' => 'Ujian evaluasi komprehensif mencakup pilihan ganda analitis, benar/salah, jawaban singkat, dan esai perancangan pembelajaran.',
            'instructions' => '1. Pastikan koneksi internet stabil dan gunakan mode layar penuh. 2. Jawaban tersimpan otomatis setiap beberapa detik. 3. Dilarang berpindah tab berulang kali selama ujian berlangsung.',
            'start_time' => now()->subDays(2), 'end_time' => now()->addDays(30),
            'duration_minutes' => 45, 'passing_grade' => 75, 'question_count' => 5, 'max_attempts' => 2,
            'randomize_questions' => true, 'randomize_options' => true, 'require_token' => true, 'publish_results' => true,
            'proctoring_policy_json' => config('seaqil.proctoring_defaults'),
            'status' => 'ongoing', 'created_by' => $admin->id,
        ]);

        $exam2 = Exam::firstOrCreate(['code' => 'EXM-BIPA-2026'], [
            'program_id' => $prog2->id, 'course_id' => $c3->id, 'class_id' => $cls2->id,
            'title' => 'Ujian Sertifikasi Metodologi BIPA Menengah',
            'description' => 'Pengujian penguasaan kaidah BIPA, pemetaan level CEFR, dan perancangan skenario pengajaran komunikatif.',
            'instructions' => 'Kerjakan seluruh soal secara mandiri. Waktu pengerjaan 60 menit dengan autosave aktif.',
            'start_time' => now()->subDays(10), 'end_time' => now()->addDays(25),
            'duration_minutes' => 60, 'passing_grade' => 78, 'question_count' => 4, 'max_attempts' => 2,
            'randomize_questions' => false, 'randomize_options' => true, 'require_token' => true, 'publish_results' => true,
            'proctoring_policy_json' => config('seaqil.proctoring_defaults'),
            'status' => 'published', 'created_by' => $admin->id,
        ]);

        $q1 = $this->seedQuestion($exam1->id, $c1->id, 'Taksonomi Bloom', 'multiple_choice', 'medium', 20,
            'Dalam penyusunan instrumen asesmen bahasa berbasis HOTS, manakah karakteristik stimulus yang paling tepat untuk mengukur kemampuan Evaluasi (C5)?',
            [
                ['A', 'Daftar 20 kosakata terpisah untuk diterjemahkan secara langsung', false],
                ['B', 'Dua teks opini berlawanan mengenai kebijakan literasi digital yang menuntut peserta menilai validitas argumen keduanya', true],
                ['C', 'Paragraf pendek yang meminta peserta menyalin kembali gagasan pokok kalimat pertama', false],
                ['D', 'Tabel perubahan bentuk kata kerja tidak beraturan (irregular verbs)', false],
            ], null, $admin->id);

        $q2 = $this->seedQuestion($exam1->id, $c1->id, 'Literasi Digital', 'multiple_choice', 'easy', 20,
            'Manakah urutan level kognitif HOTS menurut Taksonomi Bloom Revisi (Anderson & Krathwohl)?',
            [
                ['A', 'Mengingat (C1) — Memahami (C2) — Menerapkan (C3)', false],
                ['B', 'Menganalisis (C4) — Mengevaluasi (C5) — Mencipta (C6)', true],
                ['C', 'Memahami (C2) — Menganalisis (C4) — Mengingat (C1)', false],
                ['D', 'Menerapkan (C3) — Menyalin (C1) — Mengevaluasi (C5)', false],
            ], null, $admin->id);

        $q3 = $this->seedQuestion($exam1->id, $c1->id, 'Asesmen Formatif', 'true_false', 'easy', 15,
            'Pernyataan: Asesmen berbasis HOTS selalu identik dengan soal yang sangat sulit meskipun hanya menuntut hafalan fakta langka.',
            [
                ['A', 'Benar', false],
                ['B', 'Salah', true],
            ], null, $admin->id);

        $q4 = $this->seedQuestion($exam1->id, $c1->id, 'Kerangka Bahasa', 'short_answer', 'medium', 15,
            'Sebutkan singkatan standar kerangka acuan internasional yang umum digunakan untuk memetakan tingkat kemahiran bahasa (A1 hingga C2)!',
            [], 'CEFR', $admin->id);

        $q5 = $this->seedQuestion($exam1->id, $c1->id, 'Desain Pembelajaran', 'essay', 'hard', 30,
            'Rancanglah sebuah skenario aktivitas kelas bahasa berdurasi 30 menit yang melatih keterampilan C6 (Mencipta) dengan memanfaatkan media digital secara etis. Sertakan tujuan pembelajaran, langkah inti, dan 2 indikator penilaian rubrik!',
            [], null, $admin->id);

        // Exam 2 questions
        $this->seedQuestion($exam2->id, $c3->id, 'Metodologi BIPA', 'multiple_choice', 'medium', 30,
            'Pada tingkat BIPA Menengah (B1–B2), fokus utama pengembangan kompetensi berbicara peserta adalah...',
            [
                ['A', 'Menghafal alfabet dan angka dasar saja', false],
                ['B', 'Mengungkapkan opini, pengalaman, dan alasan secara runtut dalam diskusi lintas budaya', true],
                ['C', 'Menulis karya sastra klasik tanpa konteks komunikasi', false],
                ['D', 'Menghindari interaksi dengan penutur jati', false],
            ], null, $admin->id);
        $this->seedQuestion($exam2->id, $c3->id, 'Pragmatik BIPA', 'true_false', 'easy', 20,
            'Pernyataan: Pengajaran BIPA yang efektif memadukan struktur kebahasaan dengan konteks sosial-budaya Indonesia.',
            [['A', 'Benar', true], ['B', 'Salah', false]], null, $admin->id);
        $this->seedQuestion($exam2->id, $c3->id, 'Desain BIPA', 'essay', 'hard', 50,
            'Jelaskan strategi Anda dalam menjelaskan perbedaan ragam bahasa Indonesia formal dan informal kepada pemelajar BIPA dewasa!',
            [], null, $admin->id);

        // Exam Tokens (Known easy-to-test dev token for Exam 1 & Exam 2)
        $devCode1 = 'SQ-HOTS-2026-DEMO';
        $token1 = ExamToken::firstOrCreate(['token_hash' => hash('sha256', $devCode1)], [
            'exam_id' => $exam1->id,
            'token_preview' => 'SQ-HOTS-****-DEMO',
            'token_encrypted' => Crypt::encryptString($devCode1),
            'label' => 'Token Sesi Utama Angkatan 2026-A',
            'max_uses' => 100, 'max_participants' => 100, 'used_count' => 1,
            'expires_at' => now()->addDays(30), 'is_active' => true, 'created_by' => $admin->id,
        ]);

        $devCode2 = 'SQ-BIPA-2026-DEMO';
        $token2 = ExamToken::firstOrCreate(['token_hash' => hash('sha256', $devCode2)], [
            'exam_id' => $exam2->id,
            'token_preview' => 'SQ-BIPA-****-DEMO',
            'token_encrypted' => Crypt::encryptString($devCode2),
            'label' => 'Token Sertifikasi BIPA Gelombang I',
            'max_uses' => 100, 'max_participants' => 100, 'used_count' => 1,
            'expires_at' => now()->addDays(25), 'is_active' => true, 'created_by' => $admin->id,
        ]);

        // Seed 1 live active session (asesi2) for Live Monitoring Dashboard & 1 completed session (asesi3) for assessment/validation
        $liveSession = ExamSession::firstOrCreate(['exam_id' => $exam1->id, 'user_id' => $asesi2->id, 'attempt_number' => 1], [
            'exam_token_id' => $token1->id,
            'status' => 'in_progress',
            'started_at' => now()->subMinutes(12),
            'expires_at' => now()->addMinutes(33),
            'last_autosave_at' => now()->subSeconds(18),
            'last_heartbeat_at' => now()->subSeconds(5),
            'connection_status' => 'online',
            'question_order_json' => [
                ['question_id' => $q1->id, 'option_order' => $q1->options->pluck('id')->all()],
                ['question_id' => $q2->id, 'option_order' => $q2->options->pluck('id')->all()],
                ['question_id' => $q3->id, 'option_order' => $q3->options->pluck('id')->all()],
                ['question_id' => $q4->id, 'option_order' => $q4->options->pluck('id')->all()],
                ['question_id' => $q5->id, 'option_order' => $q5->options->pluck('id')->all()],
            ],
            'warning_count' => 2,
            'tab_switch_count' => 2,
            'fullscreen_exit_count' => 1,
            'violation_status' => 'warning_2',
            'ip_address' => '127.0.0.1',
            'device_info' => 'Desktop / Laptop (Windows)',
            'browser_info' => 'Google Chrome',
        ]);

        TokenUsage::firstOrCreate(['exam_token_id' => $token1->id, 'user_id' => $asesi2->id], [
            'exam_session_id' => $liveSession->id, 'ip_address' => '127.0.0.1', 'used_at' => now()->subMinutes(12),
        ]);

        ExamActivityLog::firstOrCreate(['exam_session_id' => $liveSession->id, 'event_type' => 'session_started'], [
            'user_id' => $asesi2->id, 'exam_id' => $exam1->id, 'severity' => 'info', 'device_info' => 'Desktop / Laptop (Windows)', 'browser_info' => 'Google Chrome', 'ip_address' => '127.0.0.1', 'occurred_at' => now()->subMinutes(12),
        ]);
        ExamActivityLog::firstOrCreate(['exam_session_id' => $liveSession->id, 'event_type' => 'visibility_hidden'], [
            'user_id' => $asesi2->id, 'exam_id' => $exam1->id, 'severity' => 'warning', 'device_info' => 'Desktop / Laptop (Windows)', 'browser_info' => 'Google Chrome', 'ip_address' => '127.0.0.1', 'metadata_json' => ['note' => 'Perpindahan tab terdeteksi'], 'occurred_at' => now()->subMinutes(4),
        ]);

        // Completed session for Asesi 3 (BIPA — approved & certified) + Completed session for Asesi 1 (pending assessor review)
        $completedBipa = ExamSession::firstOrCreate(['exam_id' => $exam2->id, 'user_id' => $asesi3->id, 'attempt_number' => 1], [
            'exam_token_id' => $token2->id, 'status' => 'graded', 'started_at' => now()->subDays(4), 'expires_at' => now()->subDays(4)->addHour(),
            'submitted_at' => now()->subDays(4)->addMinutes(42), 'last_autosave_at' => now()->subDays(4)->addMinutes(41),
            'connection_status' => 'online', 'objective_score' => 92, 'manual_score' => 90, 'total_score' => 91, 'passed' => true,
            'violation_status' => 'normal', 'device_info' => 'Desktop / Laptop (macOS)', 'browser_info' => 'Google Chrome',
        ]);

        $pendingEvalSession = ExamSession::firstOrCreate(['exam_id' => $exam2->id, 'user_id' => $asesi1->id, 'attempt_number' => 1], [
            'exam_token_id' => $token2->id, 'status' => 'submitted', 'started_at' => now()->subDays(1), 'expires_at' => now()->subDays(1)->addHour(),
            'submitted_at' => now()->subDays(1)->addMinutes(48), 'last_autosave_at' => now()->subDays(1)->addMinutes(47),
            'connection_status' => 'online', 'objective_score' => 84, 'manual_score' => 0, 'total_score' => 84, 'passed' => null,
            'violation_status' => 'normal', 'device_info' => 'Desktop / Laptop (Windows)', 'browser_info' => 'Microsoft Edge',
        ]);

        // Add essay answer for pendingEvalSession so Assessor can grade it right away!
        $bipaEssayQ = Question::where('exam_id', $exam2->id)->where('question_type', 'essay')->first();
        if ($bipaEssayQ) {
            ExamAnswer::firstOrCreate(['exam_session_id' => $pendingEvalSession->id, 'question_id' => $bipaEssayQ->id], [
                'answer_text' => 'Strategi saya menggunakan pendekatan perbandingan konteks autentik (role-play situasi wawancara kerja vs. percakapan di kafe) sehingga pemelajar BIPA memahami kapan menggunakan ragam baku seperti "Apakah Bapak bersedia?" versus ragam akrab "Mau ikut ngopi bareng?". Selanjutnya peserta membuat dialog berpasangan dengan umpan balik pragmatik.',
                'saved_at' => now()->subDays(1)->addMinutes(45),
            ]);
        }

        // 6. Rubrics, Assessor Assignments & Assessments
        $rubric1 = AssessmentRubric::firstOrCreate(['program_id' => $prog1->id, 'title' => 'Rubrik Penilaian Kompetensi Pedagogi HOTS'], [
            'course_id' => $c1->id,
            'description' => 'Rubrik standar SEAQIL untuk mengevaluasi desain stimulus, ketepatan level kognitif, dan kualitas rubrik peserta.',
            'max_total_score' => 100,
            'criteria_json' => [
                ['key' => 'cognitive_depth', 'label' => 'Kedalaman Kognitif HOTS (C4–C6)', 'max_score' => 30],
                ['key' => 'authentic_context', 'label' => 'Keautentikan & Konteks Stimulus Bahasa', 'max_score' => 25],
                ['key' => 'pedagogical_clarity', 'label' => 'Kejelasan Langkah Pembelajaran & Scaffolding', 'max_score' => 25],
                ['key' => 'language_accuracy', 'label' => 'Ketepatan Bahasa & Etika Akademik', 'max_score' => 20],
            ],
            'created_by' => $admin->id,
        ]);

        $rubric2 = AssessmentRubric::firstOrCreate(['program_id' => $prog2->id, 'title' => 'Rubrik Penilaian Pengajaran BIPA Menengah'], [
            'course_id' => $c3->id,
            'description' => 'Rubrik evaluasi keakuratan kaidah bahasa, kesadaran lintas budaya, dan kejelasan instruksi BIPA.',
            'max_total_score' => 100,
            'criteria_json' => [
                ['key' => 'linguistic_accuracy', 'label' => 'Akurasi Kaidah Bahasa Indonesia', 'max_score' => 30],
                ['key' => 'cultural_integration', 'label' => 'Integrasi Pragmatik & Budaya Nusantara', 'max_score' => 30],
                ['key' => 'communicative_method', 'label' => 'Kreativitas Metode Komunikatif', 'max_score' => 25],
                ['key' => 'rubric_reflection', 'label' => 'Kualitas Refleksi & Evaluasi', 'max_score' => 15],
            ],
            'created_by' => $admin->id,
        ]);

        AssessorAssignment::firstOrCreate(['assessor_id' => $asesor1->id, 'asesi_id' => $asesi1->id, 'program_id' => $prog1->id], ['class_id' => $cls1->id, 'assigned_by' => $admin->id]);
        AssessorAssignment::firstOrCreate(['assessor_id' => $asesor1->id, 'asesi_id' => $asesi1->id, 'program_id' => $prog2->id], ['class_id' => $cls2->id, 'assigned_by' => $admin->id]);
        AssessorAssignment::firstOrCreate(['assessor_id' => $asesor1->id, 'asesi_id' => $asesi2->id, 'program_id' => $prog1->id], ['class_id' => $cls1->id, 'assigned_by' => $admin->id]);
        AssessorAssignment::firstOrCreate(['assessor_id' => $asesor1->id, 'asesi_id' => $asesi3->id, 'program_id' => $prog2->id], ['class_id' => $cls2->id, 'assigned_by' => $admin->id]);
        AssessorAssignment::firstOrCreate(['assessor_id' => $asesor2->id, 'asesi_id' => $asesi3->id, 'program_id' => $prog3->id], ['class_id' => $cls3->id, 'assigned_by' => $admin->id]);

        // Assessment 1: Pending grading for Asesor 1 (Asesi 1 BIPA)
        Assessment::firstOrCreate(['exam_session_id' => $pendingEvalSession->id], [
            'program_id' => $prog2->id, 'exam_id' => $exam2->id, 'rubric_id' => $rubric2->id,
            'asesi_id' => $asesi1->id, 'assessor_id' => $asesor1->id,
            'status' => 'pending', 'objective_score' => 84, 'manual_score' => 0, 'final_score' => 84, 'submitted_at' => now()->subDays(1),
        ]);

        // Assessment 2: Approved (Asesi 3 BIPA)
        $assessApproved = Assessment::firstOrCreate(['exam_session_id' => $completedBipa->id], [
            'program_id' => $prog2->id, 'exam_id' => $exam2->id, 'rubric_id' => $rubric2->id,
            'asesi_id' => $asesi3->id, 'assessor_id' => $asesor1->id,
            'status' => 'approved', 'objective_score' => 92, 'manual_score' => 90, 'final_score' => 91,
            'recommendation' => 'competent',
            'feedback_for_learner' => 'Sangat baik! Pemaparan strategi komunikatif BIPA sangat matang, sensitif terhadap konteks budaya, dan terukur.',
            'assessor_notes' => 'Direkomendasikan lulus dengan predikat Sangat Memuaskan.',
            'submitted_at' => now()->subDays(4), 'graded_at' => now()->subDays(3),
        ]);
        AssessmentScore::firstOrCreate(['assessment_id' => $assessApproved->id, 'criterion_key' => 'linguistic_accuracy'], ['criterion_label' => 'Akurasi Kaidah Bahasa Indonesia', 'max_score' => 30, 'score' => 28]);
        AssessmentScore::firstOrCreate(['assessment_id' => $assessApproved->id, 'criterion_key' => 'cultural_integration'], ['criterion_label' => 'Integrasi Pragmatik & Budaya Nusantara', 'max_score' => 30, 'score' => 27]);
        AssessmentScore::firstOrCreate(['assessment_id' => $assessApproved->id, 'criterion_key' => 'communicative_method'], ['criterion_label' => 'Kreativitas Metode Komunikatif', 'max_score' => 25, 'score' => 23]);
        AssessmentScore::firstOrCreate(['assessment_id' => $assessApproved->id, 'criterion_key' => 'rubric_reflection'], ['criterion_label' => 'Kualitas Refleksi & Evaluasi', 'max_score' => 15, 'score' => 13]);

        // 7. Validation Center Records (Approved, Pending, Revision Required)
        $vrApproved = ValidationRequest::firstOrCreate(['target_type' => 'assessment', 'target_id' => $assessApproved->id], [
            'program_id' => $prog2->id, 'asesi_id' => $asesi3->id, 'assessor_id' => $asesor1->id,
            'title' => 'Validasi Asesmen: Siti Aisyah, S.Pd. — Sertifikasi Pengajaran BIPA Tingkat Menengah',
            'summary' => 'Nilai akhir 91.0 (Kompeten). Seluruh modul (100%) dan ujian BIPA terpenuhi tanpa pelanggaran.',
            'status' => 'approved', 'priority' => 'normal', 'submitted_by' => $asesor1->id, 'validated_by' => $admin->id,
            'submitted_at' => now()->subDays(3), 'validated_at' => now()->subDays(2),
            'decision_reason' => 'Seluruh bukti pembelajaran, skor rubrik asesor, dan log integritas ujian valid.',
            'validator_notes' => 'Disetujui untuk penerbitan sertifikat resmi SEAQIL.',
            'payload_snapshot_json' => ['objective_score' => 92, 'manual_score' => 90, 'final_score' => 91, 'recommendation' => 'competent'],
        ]);
        ValidationLog::firstOrCreate(['validation_request_id' => $vrApproved->id, 'new_status' => 'approved'], [
            'actor_id' => $admin->id, 'previous_status' => 'pending',
            'decision_reason' => 'Seluruh bukti pembelajaran, skor rubrik asesor, dan log integritas ujian valid.',
            'notes' => 'Disetujui untuk penerbitan sertifikat resmi SEAQIL.',
        ]);

        $vrPending = ValidationRequest::firstOrCreate(['target_type' => 'assignment', 'target_id' => $asg1->id, 'asesi_id' => $asesi1->id], [
            'program_id' => $prog1->id, 'assessor_id' => $asesor1->id,
            'title' => 'Validasi Tugas HOTS: Rani Pratiwi, S.Pd. — Rancangan Stimulus Teks',
            'summary' => 'Skor tugas 88/100 telah dinilai oleh Dr. Nadia Kusuma. Menunggu persetujuan akhir Admin.',
            'status' => 'pending', 'priority' => 'normal', 'submitted_by' => $asesor1->id,
            'submitted_at' => now()->subHours(8),
            'payload_snapshot_json' => ['score' => 88, 'assignment' => $asg1->title],
        ]);
        ValidationLog::firstOrCreate(['validation_request_id' => $vrPending->id, 'new_status' => 'pending'], [
            'actor_id' => $asesor1->id, 'previous_status' => null, 'notes' => 'Diajukan untuk validasi modul tugas.',
        ]);

        $vrRevision = ValidationRequest::firstOrCreate(['target_type' => 'document', 'target_id' => 101, 'asesi_id' => $asesi2->id], [
            'program_id' => $prog1->id, 'assessor_id' => $asesor1->id,
            'title' => 'Validasi Portofolio Mengajar: Budi Santoso, S.Pd.',
            'summary' => 'Dokumen RPP HOTS belum melampirkan lembar rubrik penilaian siswa.',
            'status' => 'revision_required', 'priority' => 'high', 'submitted_by' => $asesor1->id, 'validated_by' => $admin->id,
            'submitted_at' => now()->subDays(2), 'validated_at' => now()->subDay(),
            'decision_reason' => 'Mohon lengkapi lampiran rubrik penilaian C4–C6 pada bagian akhir RPP.',
            'validator_notes' => 'Setelah dilengkapi, silakan ajukan ulang melalui Asesor.',
            'payload_snapshot_json' => ['document_name' => 'Portofolio_RPP_HOTS_Budi.pdf'],
        ]);
        ValidationLog::firstOrCreate(['validation_request_id' => $vrRevision->id, 'new_status' => 'revision_required'], [
            'actor_id' => $admin->id, 'previous_status' => 'in_review',
            'decision_reason' => 'Mohon lengkapi lampiran rubrik penilaian C4–C6 pada bagian akhir RPP.',
        ]);

        // 8. Official Issued Certificate (for Asesi 3 — publicly verifiable via SQV-SEAQIL2026)
        Certificate::firstOrCreate(['user_id' => $asesi3->id, 'program_id' => $prog2->id], [
            'certificate_number' => 'SEAQIL/CERT/2026/BIPA-INT-26/0001',
            'verification_code' => 'SQV-SEAQIL2026',
            'validation_request_id' => $vrApproved->id,
            'recipient_name' => $asesi3->name,
            'program_title' => $prog2->title,
            'score' => 91.0,
            'grade' => 'Sangat Memuaskan (A)',
            'issued_by_name' => 'Dr. R. Diana Indriyanti',
            'issued_by_title' => 'Direktur SEAMEO QITEP in Language',
            'issued_at' => now()->subDays(2),
            'status' => 'active',
            'metadata_json' => ['language' => 'Bahasa Indonesia', 'level' => 'Menengah'],
        ]);

        // 9. RAG Knowledge Base Documents (Real Chunking & Vector Embeddings)
        $rag = app(RagAiService::class);
        $docs = [
            [
                'program_id' => $prog1->id,
                'course_id' => $c1->id,
                'title' => 'Pedoman Resmi SEAQIL: Pembelajaran Bahasa Berbasis HOTS',
                'raw_text' => 'SEAMEO QITEP in Language (SEAQIL) mengembangkan model pembelajaran bahasa berbasis Higher-Order Thinking Skills (HOTS) untuk meningkatkan mutu pendidik bahasa di Asia Tenggara. Level kognitif HOTS mengacu pada Taksonomi Bloom Revisi yakni C4 Menganalisis, C5 Mengevaluasi, dan C6 Mencipta. Dalam merancang soal dan kegiatan kelas HOTS, guru bahasa wajib menggunakan stimulus kontekstual dan autentik seperti teks berita, esai opini, atau data multimodal agar peserta didik berlatih penalaran kritis, bukan sekadar menghafal aturan tata bahasa. Penilaian HOTS dilengkapi rubrik analitik dengan kriteria kedalaman analisis, keautentikan konteks, kohesi wacana, dan ketepatan bahasa.',
            ],
            [
                'program_id' => $prog2->id,
                'course_id' => $c3->id,
                'title' => 'Kerangka Kompetensi & Standar Pengajaran BIPA (SEAQIL)',
                'raw_text' => 'Pengajaran Bahasa Indonesia bagi Penutur Asing (BIPA) pada program SEAQIL diselaraskan dengan Common European Framework of Reference for Languages (CEFR) dari tingkat pemula A1 hingga mahir C2. Pada tingkat BIPA Menengah (B1–B2), peserta diarahkan untuk mampu mempresentasikan gagasan secara runtut, memahami perbedaan ragam bahasa Indonesia formal akademik dan ragam tutur informal, serta mengintegrasikan kesantunan budaya Nusantara dalam interaksi sehari-hari. Kelulusan sertifikasi BIPA mensyaratkan penyelesaian modul 100%, ujian minimal nilai 78, penilaian asesor, dan persetujuan akhir di Validation Center SEAQIL.',
            ],
            [
                'program_id' => null,
                'course_id' => null,
                'title' => 'Panduan Integritas Ujian Digital, Token & Validation Center SEAQIL',
                'raw_text' => 'Setiap pelaksanaan ujian digital di SEAQIL dilindungi oleh sistem token ujian terenkripsi dengan masa berlaku dan batas peserta yang dikelola oleh Administrator. Selama ujian berlangsung, fitur SEAQIL AI Assistant dinonaktifkan secara otomatis untuk menjaga kejujuran akademik. Pemantauan ujian berbasis browser mencatat perpindahan tab (visibilitychange), kehilangan fokus jendela, keluar layar penuh, serta status koneksi jaringan dengan kebijakan peringatan bertahap (Warning 1, Warning 2, Warning 3, Eskalasi ke Asesor). Jawaban peserta disimpan otomatis secara berkala dan disubmit otomatis ketika waktu server berakhir. Sertifikat resmi SEAQIL dengan QR Code verifikasi hanya diterbitkan setelah hasil dinyatakan Disetujui (Approved) di Validation Center.',
            ],
        ];

        foreach ($docs as $d) {
            $doc = AiDocument::firstOrCreate(['title' => $d['title']], [
                'program_id' => $d['program_id'],
                'course_id' => $d['course_id'],
                'source_type' => 'text',
                'raw_text' => $d['raw_text'],
                'status' => 'pending',
                'uploaded_by' => $admin->id,
            ]);
            if ($doc->embeddings()->count() === 0) {
                $rag->indexDocument($doc);
            }
        }

        // 10. Notifications, Login Logs & Audit Logs (so charts & timelines are immediately alive)
        AppNotification::firstOrCreate(['user_id' => $admin->id, 'title' => 'Pengajuan Validasi Baru Menunggu'], [
            'category' => 'validation', 'message' => 'Dr. Nadia Kusuma mengajukan validasi tugas HOTS untuk Rani Pratiwi, S.Pd.', 'action_url' => '/admin/validations',
        ]);
        AppNotification::firstOrCreate(['user_id' => $asesor1->id, 'title' => 'Jawaban Esai Ujian BIPA Siap Dinilai'], [
            'category' => 'exam_result', 'message' => 'Rani Pratiwi, S.Pd. telah menyelesaikan Ujian Sertifikasi BIPA Menengah dan menunggu penilaian esai Anda.', 'action_url' => '/asesor',
        ]);
        AppNotification::firstOrCreate(['user_id' => $asesi1->id, 'title' => 'Jadwal Ujian HOTS 2026 Dibuka'], [
            'category' => 'exam_token', 'message' => 'Ujian Kompetensi Pedagogi Bahasa Berbasis HOTS telah dibuka. Gunakan token resmi dari pengawas Anda (Demo: SQ-HOTS-2026-DEMO).', 'action_url' => '/asesi/exams',
        ]);
        AppNotification::firstOrCreate(['user_id' => $asesi3->id, 'title' => 'Sertifikat Resmi SEAQIL Diterbitkan'], [
            'category' => 'certificate', 'message' => 'Sertifikat Sertifikasi Pengajaran BIPA Tingkat Menengah (SEAQIL/CERT/2026/BIPA-INT-26/0001) telah tersedia.', 'action_url' => '/asesi/certificates',
        ]);

        // Historical login logs & audit logs for 7-day activity chart
        if (LoginLog::count() === 0) {
            $sampleUsers = [$admin, $asesor1, $asesi1, $asesi2, $asesi3];
            for ($d = 6; $d >= 0; $d--) {
                $ts = now()->subDays($d);
                foreach ($sampleUsers as $idx => $u) {
                    if (($d + $idx) % 2 === 0 || $d === 0) {
                        LoginLog::create([
                            'user_id' => $u->id,
                            'login_identifier' => $u->email,
                            'status' => 'success',
                            'ip_address' => '127.0.0.1',
                            'device_info' => 'Desktop / Laptop (Windows)',
                            'browser_info' => 'Google Chrome',
                            'logged_in_at' => $ts->copy()->setHour(9 + $idx),
                            'created_at' => $ts,
                            'updated_at' => $ts,
                        ]);
                        AuditLog::create([
                            'user_id' => $u->id,
                            'role_name' => $u->role->code,
                            'action' => $idx === 0 ? 'validation.approved' : ($idx === 1 ? 'assessment.graded' : 'lesson.completed'),
                            'entity_type' => $idx === 0 ? 'ValidationRequest' : ($idx === 1 ? 'Assessment' : 'Lesson'),
                            'description' => $idx === 0 ? 'Meninjau dan menyetujui validasi peserta' : ($idx === 1 ? 'Menilai rubrik asesmen peserta' : 'Menyelesaikan modul pembelajaran SEAQIL'),
                            'ip_address' => '127.0.0.1',
                            'created_at' => $ts,
                            'updated_at' => $ts,
                        ]);
                    }
                }
            }
        }
    }

    private function seedUser(
        int $roleId,
        string $name,
        string $username,
        string $email,
        string $password,
        string $status,
        string $group,
        string $institution,
        string $specialty,
        string $memberCode,
        bool $verified = true
    ): User {
        $user = User::firstOrCreate(['email' => $email], [
            'role_id' => $roleId,
            'name' => $name,
            'username' => $username,
            'password' => $password,
            'status' => $status,
            'user_group' => $group,
            'email_verified_at' => $verified ? now()->subDays(10) : null,
            'last_login_at' => $verified ? now()->subHours(2) : null,
        ]);

        $user->profile()->firstOrCreate(['user_id' => $user->id], [
            'member_code' => $memberCode,
            'institution' => $institution,
            'language_specialty' => $specialty,
            'country' => 'Indonesia',
        ]);

        return $user;
    }

    private function seedQuestion(
        int $examId,
        int $courseId,
        string $category,
        string $type,
        string $difficulty,
        float $weight,
        string $prompt,
        array $options,
        ?string $correctText,
        int $createdBy
    ): Question {
        $q = Question::firstOrCreate(['exam_id' => $examId, 'prompt' => $prompt], [
            'course_id' => $courseId,
            'category' => $category,
            'question_type' => $type,
            'difficulty' => $difficulty,
            'weight' => $weight,
            'correct_answer_text' => $correctText,
            'created_by' => $createdBy,
        ]);

        if (!empty($options) && $q->options()->count() === 0) {
            foreach ($options as $idx => [$label, $text, $isCorrect]) {
                QuestionOption::create([
                    'question_id' => $q->id,
                    'option_label' => $label,
                    'option_text' => $text,
                    'is_correct' => $isCorrect,
                    'order_index' => $idx + 1,
                ]);
            }
        }
        return $q->fresh('options');
    }
}
