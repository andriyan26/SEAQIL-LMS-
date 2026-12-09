# SEAQIL — Laporan Pengujian, QA & Status Implementasi

**Tanggal Pengujian:** 2026-12-08  
**Lingkungan Uji Lokal:** Windows 11 (Laragon), PHP 8.1.10, Laravel 10.50.5, Node.js 18.8.0, Next.js 13.5.6, MySQL 8.0.30 (`seaqil_lms`) & SQLite `:memory:` (PHPUnit)

---

## 1. Ringkasan Hasil Pengujian Otomatis

| Suite Pengujian | Perintah | Status | Rincian |
| --- | --- | :---: | --- |
| **Database Migrations (42+ Tabel)** | `php artisan migrate:fresh --seed` | **PASS** | Seluruh 10 file migrasi (42+ tabel, relasi FK, indeks komposit) & seeder selesai tanpa error |
| **Backend Feature & Security Tests** | `php artisan test` | **PASS (13/13)** | **91 assertions** lulus dalam 5,71 detik |
| **Frontend TypeScript Check** | `npm run typecheck` | **PASS** | 0 type errors di seluruh 28 halaman & komponen |
| **Frontend Unit Tests (Jest)** | `npm test` | **PASS (3/3)** | Timer countdown, API helper, dan kontrak keamanan `localStorage` |
| **Next.js Production Build** | `npm run build` | **PASS (28/28)** | Seluruh 28 route terkompilasi bersih (First Load JS 86–98 kB) |
| **Live 3-Role E2E API Smoke Test** | HTTP live (`127.0.0.1:8000`) | **PASS** | Verifikasi login ADMIN/ASESOR/ASESI, HttpOnly cookie, dashboard KPIs, Live Monitoring, RAG AI sources, & Public QR Certificate Verify |
| **Live Next.js 25/25 Routes & Cookie E2E** | HTTP live (`localhost:3000`) | **PASS (25/25)** | Seluruh 25 halaman mengembalikan HTTP 200; alur Login → `/auth/me` → `/validations` → Logout → Post-Logout `401` terverifikasi murni via HttpOnly cookie melalui same-origin proxy Next.js |

---

## 2. Daftar Skenario yang Teruji & Terverifikasi (PASS)

1. **Authentication & Security (`AuthAndSecurityTest`)**:
   - Login dengan email maupun username + penerbitan HttpOnly cookie `seaqil_session_token` + role-based redirect (`/admin`, `/asesor`, `/asesi`).
   - Pesan error generik tanpa membocorkan apakah akun terdaftar + account lockout sementara (HTTP 423) setelah 5 kegagalan berulang.
   - Pemblokiran status akun `pending_verification` (arahkan ke verifikasi email) dan `suspended`.
   - Alur verifikasi email single-use (token tidak dapat digunakan ulang).
   - Alur forgot password & reset password dengan kebijakan sandi kuat + invalidasi token & sesi lama.
   - Setup & login challenge **Two-Factor Authentication (2FA TOTP)** RFC 6238 + recovery codes.
   - Penegakan **Backend RBAC** (ASESI diblokir `403` pada `/dashboard/admin`, `/users`, `/validations`; ASESOR diblokir `403` pada `/dashboard/admin`).
2. **LMS, Exam Token Concurrency, Autosave & Proctoring (`LmsAndExamWorkflowTest`)**:
   - Penyelesaian materi otomatis menghitung ulang `learning_progress` dan `enrollments.progress_percent`.
   - Pembuatan token ujian ter-hash, penolakan token salah, penguncian transaksi (`lockForUpdate()`) mencegah peserta ke-2 memakai token single-use yang sudah habis.
   - Batch autosave jawaban, server-side countdown timer, dan idempotensi submit/auto-submit.
   - Pemantauan browser bertahap: 1 kali perpindahan tab mencatat `warning_1` dan **tidak** langsung menggagalkan ujian.
   - **Guardrail SEAQIL AI Exam-Lock**: panggilan `/api/v1/ai/chat` saat peserta berada dalam sesi ujian aktif diblokir `403 Forbidden`.
3. **Assessment Ownership, Validation Center, RAG AI & Certificates (`AssessmentValidationAiCertificateTest`)**:
   - Kepemilikan ketat Asesor: Asesor yang tidak ditugaskan menerima `403 Forbidden`.
   - Penolakan penerbitan sertifikat (`422`) sebelum hasil disetujui di Validation Center.
   - Penilaian esai + rubrik oleh Asesor → otomatis masuk Validation Center → Admin menyetujui (`approve`) dengan audit log permanen → sertifikat resmi terbit → endpoint publik `/api/v1/certificates/verify/{code}` mengembalikan `valid: true`.
   - RAG Document Q&A mengembalikan potongan dokumen resmi SEAQIL dengan skor relevansi & menolak secara jujur bila topik di luar basis dokumen.

---

## 3. Dokumentasi Transparan: Keterbatasan & Catatan Lingkungan

Sesuai instruksi pengembangan untuk mendokumentasikan secara jujur fitur yang masih memiliki keterbatasan pada lingkungan lokal:

1. **Eksekusi Load Testing k6 (100 – 3.000 Virtual Users) & PostgreSQL + Redis Live Container**:
   - Skrip k6 lengkap (`infrastructure/k6/seaqil-load-test.js` dan `exam-autosave-stress.js`), konfigurasi Docker (`docker-compose.yml` dengan PostgreSQL 16 + `pgvector`, Redis 7, Soketi WebSocket, MinIO, Nginx), dan pipeline CI/CD GitHub Actions telah disiapkan secara lengkap.
   - Namun pada mesin lokal pengujian (Windows Laragon), biner `docker`, `psql`, dan `k6` tidak terpasang sehingga eksekusi benchmark 3.000 VUs harus dijalankan pada lingkungan staging/server yang dilengkapi Docker/PostgreSQL/Redis dan k6 untuk membuktikan metrik p95 < 2 detik & error rate < 1% secara aktual.
2. **WebSocket Real-Time & Live Monitoring Transport**:
   - Event broadcast Laravel (`ExamActivityRecorded`, `NotificationCreated`) dan layanan WebSocket (Soketi/Reverb) telah terkonfigurasi di `docker-compose.yml` dan backend. Pada mode lokal tanpa broker WebSocket aktif, Live Monitoring Dashboard tetap berfungsi real-time melalui polling otomatis 5 detik dan Notifikasi melalui sinkronisasi berkala.
3. **Penyedia External LLM & SMTP Email**:
   - Pada lingkungan development lokal, `MAIL_MAILER=log` mencatat tautan verifikasi/reset ke `backend/storage/logs/laravel.log`, dan `SEAQIL_AI_PROVIDER=fallback` menggunakan mesin pedagogis + RAG vektor lokal. Untuk produksi, cukup mengisi kredensial `SEAQIL_AI_API_KEY` dan `MAIL_*` di environment backend tanpa mengubah kode.
4. **Batasan Teknis Proctoring Berbasis Browser**:
   - Sebagaimana didokumentasikan pada UI Live Monitoring, browser hanya mendeteksi aktivitas tab/jendela (`visibilitychange`, `blur/focus`, `Fullscreen API`, status jaringan) dan tidak dapat menginspeksi proses OS atau perangkat eksternal di luar browser.
