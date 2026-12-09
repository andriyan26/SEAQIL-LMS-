# SEAQIL Database Architecture (42+ Tables)

Database dirancang dengan prinsip **PostgreSQL-first** (PostgreSQL 16 + ekstensi `pgvector` & `pgcrypto` pada `docker-compose.yml`) sekaligus 100% portabel pada MySQL 8 dan SQLite `:memory:` untuk pengujian cepat.

## Ringkasan Kelompok Tabel

### 1. Authentication & Security (9 Tabel)
- `roles` — Definisi peran `ADMIN`, `ASESOR`, `ASESI`
- `permissions` & `role_permission` — Granular RBAC permission matrix
- `users` — Identitas, status akun (`active`, `pending_verification`, `inactive`, `suspended`, `locked`), brute-force lockout (`failed_login_attempts`, `locked_until`), 2FA TOTP terenkripsi, OTP ter-hash, `softDeletes`
- `user_profiles` — Kode anggota, instansi, spesialisasi bahasa, biodata
- `email_verifications` — Token verifikasi email ter-hash SHA-256, masa berlaku, single-use (`used_at`)
- `password_reset_tokens` — Token reset kata sandi berbatas waktu & invalidasi pasca pakai
- `user_sessions` — Pelacakan sesi aktif, device/browser/platform, masa berlaku, dan pencabutan sesi
- `login_logs` — Riwayat percobaan login berhasil, gagal, terkunci, atau terblokir
- `personal_access_tokens` — Token autentikasi Sanctum yang dipasangkan dengan cookie HttpOnly

### 2. Learning Management System (11 Tabel)
- `learning_programs` — Program pembelajaran, bahasa, level, passing score, kebijakan validasi JSON
- `courses` — Kursus berurutan dalam program
- `classes` — Kelas terjadwal lengkap dengan kapasitas dan asesor pembimbing
- `enrollments` — Pendaftaran peserta unik per program (`unique(user_id, program_id)`) + progres otomatis
- `modules` — Modul terstruktur dalam kursus (`unlock_rule`)
- `lessons` — Materi lintas 7 tipe (`text`, `video`, `pdf`, `document`, `image`, `external_link`, `interactive`)
- `learning_resources` — Berkas lampiran & izin unduh (`is_downloadable`)
- `lesson_progress` — Status & durasi penyelesaian per materi (`unique(user_id, lesson_id)`)
- `learning_progress` — Agregasi progres per kursus (`unique(user_id, course_id)`)
- `assignments` & `submissions` — Tugas kursus, pengumpulan teks/berkas, nilai & umpan balik asesor

### 3. Examination & Proctoring (8 Tabel)
- `exams` — Konfigurasi ujian, jadwal, durasi, passing grade, randomisasi, kebijakan token & proctoring JSON
- `questions` & `question_options` — Bank soal 5 tipe (`multiple_choice`, `true_false`, `short_answer`, `essay`, `file_upload`) dengan kategori, kesulitan, bobot
- `exam_tokens` & `token_usages` — Token ujian ter-hash (`unique(token_hash)`) + cadangan terenkripsi, batas pakai & peserta, log penggunaan atomik
- `exam_sessions` — Sesi ujian dengan `expires_at` berbasis server, status koneksi, heartbeat, autosave, jumlah tab switch, status pelanggaran
- `exam_answers` — Jawaban unik per `(exam_session_id, question_id)` dengan versioning & idempotensi
- `exam_activity_logs` — Jejak telemetri pengawasan browser (`visibility_hidden`, `window_blur`, `fullscreen_exit`, `offline`, `online`, `heartbeat`)

### 4. Assessment (4 Tabel)
- `assessment_rubrics` — Kriteria rubrik terstruktur per program
- `assessor_assignments` — Pemetaan penugasan Asesor ↔ Asesi ↔ Program (dasar penegakan least-privilege)
- `assessments` — Skor objektif, skor manual, skor akhir, rekomendasi, feedback peserta & catatan asesor
- `assessment_scores` — Rincian skor per kriteria rubrik

### 5. Validation Center (2 Tabel)
- `validation_requests` — Pengajuan validasi (`learning_progress`, `module_completion`, `assignment`, `exam_result`, `assessment`, `document`) dengan status `pending`, `in_review`, `approved`, `rejected`, `revision_required`
- `validation_logs` — Riwayat audit perubahan status validasi yang permanen

### 6. Generative AI & RAG (5 Tabel)
- `ai_conversations` & `ai_messages` — Riwayat percakapan 10 mode AI beserta referensi sumber (`sources_json`)
- `ai_documents` — Dokumen pembelajaran resmi yang diunggah ke basis pengetahuan RAG
- `document_embeddings` — Potongan teks (`chunk_text`), kata kunci, dan vektor embedding ternormalisasi 64-dimensi (siap diindeks dengan `pgvector` pada PostgreSQL)
- `ai_usage_logs` — Audit pemakaian token, estimasi biaya, latensi, dan pencatatan pemblokiran saat ujian aktif

### 7. System & Governance (4+ Tabel)
- `certificates` — Sertifikat unik per `(user_id, program_id)` dengan nomor seri & kode verifikasi QR
- `notifications` — Notifikasi real-time & riwayat terindeks `(user_id, is_read, created_at)`
- `audit_logs` — Audit trail seluruh aksi penting platform
- `system_settings` — Pengaturan kebijakan keamanan, OTP, lockout, ujian, dan AI
- `jobs` & `failed_jobs` — Antrean background worker

## Indexing & Integrity Highlights
- Seluruh foreign key menggunakan `cascadeOnDelete()` atau `nullOnDelete()` secara tepat untuk menjaga integritas referensial.
- Pessimistic locking (`SELECT ... FOR UPDATE` melalui `lockForUpdate()`) diterapkan pada konsumsi `exam_tokens` dan finalisasi `exam_sessions` guna mencegah *race condition* pada konkurensi tinggi.
