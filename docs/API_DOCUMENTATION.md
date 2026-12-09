# SEAQIL REST API Documentation (v1)

**Base URL:** `/api/v1`  
**Autentikasi Browser:** HttpOnly SameSite=Lax Cookie `seaqil_session_token` (diterjemahkan oleh middleware `AttachCookieBearerToken` ke Sanctum).  
**Autentikasi API Client / k6:** `Authorization: Bearer <token>`  
**Format Respons:** `application/json`

---

## 1. Public & Health Endpoints
| Method | Endpoint | Deskripsi |
| --- | --- | --- |
| `GET` | `/api/v1/health` | Status kesehatan layanan API SEAQIL |
| `GET` | `/api/v1/system/public` | Konfigurasi publik identitas lembaga |
| `GET` | `/api/v1/certificates/verify/{code}` | Verifikasi publik keaslian sertifikat berdasarkan kode verifikasi atau nomor sertifikat |

## 2. Authentication & Identity Verification (`throttle:auth`)
| Method | Endpoint | Deskripsi |
| --- | --- | --- |
| `POST` | `/api/v1/auth/login` | Login dengan `login` (email/username), `password`, `remember`. Memeriksa status akun, brute-force lockout, OTP/2FA, dan menerbitkan HttpOnly cookie |
| `POST` | `/api/v1/auth/verify-challenge` | Verifikasi langkah ke-2 untuk kode OTP email atau 2FA TOTP / recovery code |
| `POST` | `/api/v1/auth/resend-otp` | Kirim ulang kode OTP dengan cooldown 60 detik |
| `POST` | `/api/v1/auth/verify-email` | Verifikasi tautan/token email sekali pakai berbatas waktu |
| `POST` | `/api/v1/auth/resend-verification` | Kirim ulang tautan verifikasi email |
| `POST` | `/api/v1/auth/forgot-password` | Meminta token reset kata sandi |
| `POST` | `/api/v1/auth/reset-password` | Mengatur kata sandi baru (kebijakan sandi kuat) & mencabut seluruh sesi lama |
| `GET` | `/api/v1/auth/me` | Profil & peran pengguna terautentikasi |
| `POST` | `/api/v1/auth/logout` | Mengakhiri sesi & menghapus cookie HttpOnly |
| `POST` | `/api/v1/auth/logout-all` | Mengakhiri seluruh sesi pada semua perangkat |

## 3. Profile & Account Security
| Method | Endpoint | Deskripsi |
| --- | --- | --- |
| `GET` | `/api/v1/security/sessions` | Daftar sesi aktif & perangkat |
| `DELETE` | `/api/v1/security/sessions/{sessionId}` | Mencabut sesi perangkat tertentu |
| `GET` | `/api/v1/security/login-history` | Riwayat login & informasi browser/perangkat |
| `PUT` | `/api/v1/security/profile` | Memperbarui profil pengguna |
| `PUT` | `/api/v1/security/password` | Mengubah kata sandi dengan verifikasi sandi lama |
| `POST` | `/api/v1/security/2fa/setup` | Menghasilkan kunci Base32 TOTP & provisioning URI |
| `POST` | `/api/v1/security/2fa/confirm` | Mengaktifkan 2FA & menghasilkan 8 recovery codes |
| `POST` | `/api/v1/security/2fa/disable` | Menonaktifkan 2FA |
| `POST` | `/api/v1/security/otp/toggle` | Mengaktifkan/menonaktifkan OTP email opsional |

## 4. Role Dashboards (RBAC Enforced)
| Method | Endpoint | Role |
| --- | --- | --- |
| `GET` | `/api/v1/dashboard/admin` | `ADMIN` — 13+ KPI, 4 grafik analitik, filter periode/program/kelas/status, live monitoring |
| `GET` | `/api/v1/dashboard/asesor` | `ASESOR`, `ADMIN` — daftar tugas penilaian & peserta ditugaskan |
| `GET` | `/api/v1/dashboard/asesi` | `ASESI`, `ADMIN` — progres program, ujian tersedia, hasil, validasi, sertifikat |

## 5. User Management (`ADMIN`)
- `GET /users`, `GET /users/roles`, `POST /users`, `GET /users/{id}`, `PUT /users/{id}`, `DELETE /users/{id}` (soft delete)
- `POST /users/{id}/verify`, `POST /users/import/csv`, `GET /users/export/csv`

## 6. Learning Management System (LMS)
- `GET /programs`, `GET /programs/{id}`, `POST /programs/{id}/enroll`
- `POST /lessons/{lessonId}/progress` — otomatis menghitung ulang `learning_progress` & `enrollments.progress_percent`
- `GET /resources/{resourceId}/download`, `GET /assignments`, `POST /assignments/{assignmentId}/submit`
- Admin LMS: `POST /programs`, `PUT /programs/{id}`, `GET /programs/{id}/progress-overview`, `POST /programs/{id}/courses`, `POST /programs/{id}/classes`, `POST /courses/{id}/modules`, `POST /modules/{id}/lessons`, `POST /lessons/{id}/resources`, `POST /assignments`

## 7. Examination, Question Bank, Exam Tokens & Real-Time Proctoring
- `GET /exams`, `GET /exam-sessions/my`
- `POST /exams/{examId}/start` — validasi token dengan `lockForUpdate()`, jadwal, batas percobaan, randomisasi soal & opsi
- `GET /exam-sessions/{sessionId}` — soal aktif + server-side `remaining_seconds` (tanpa membocorkan kunci jawaban!)
- `POST /exam-sessions/{sessionId}/autosave` (`throttle:autosave`) — batch upsert jawaban idempoten
- `POST /exam-sessions/{sessionId}/upload` — unggah berkas jawaban soal `file_upload`
- `POST /exam-sessions/{sessionId}/submit` — submit / auto-submit idempoten + auto-grading objektif + penugasan Asesor
- `POST /exam-sessions/{sessionId}/activity` — telemetri browser (`visibility_hidden`, `window_blur`, `fullscreen_exit`, `offline`, `online`, `heartbeat`) dengan eskalasi bertahap
- Admin: `POST /exams`, `PUT /exams/{id}`, `GET/POST /questions`, `DELETE /questions/{id}`, `POST /exams/{id}/questions/import`, `GET /exams/{id}/questions/export`, `GET/POST /exam-tokens`, `POST /exam-tokens/{id}/toggle`, `GET /exam-tokens/{id}/usages`, `GET /monitoring/live`, `POST /monitoring/sessions/{id}/action`

## 8. Assessment & Validation Center
- Asesor/Admin: `GET /assessments`, `GET /assessments/participants`, `GET /assessments/rubrics`, `GET /assessments/{id}`, `POST /assessments/{id}/grade`, `POST /submissions/{id}/grade`
- Admin Validation Center: `GET /validations`, `GET /validations/{id}`, `POST /validations/{id}/decide` (`in_review`, `approve`, `reject`, `request_revision`)

## 9. SEAQIL AI Assistant & RAG
- `GET /ai/status`, `GET /ai/conversations`, `POST /ai/chat` (`throttle:ai` + Exam-Lock 403 Guardrail + Daily Token Budget Guardrail)
- `GET /ai/documents`, `POST /ai/documents` (`ADMIN`/`ASESOR`), `DELETE /ai/documents/{id}` (`ADMIN`), `GET /ai/usage-logs` (`ADMIN`)

## 10. Reports, Notifications, Certificates & System Settings
- `GET /reports?type=...`, `GET /reports/export?type=...&format=csv|pdf` (`ADMIN`)
- `GET /notifications`, `POST /notifications/{id}/read`, `POST /notifications/read-all`
- `GET /certificates`, `GET /certificates/{id}/printable`, `POST /certificates/check-eligibility`, `POST /certificates/issue` (`ADMIN`)
- `GET /system/settings`, `PUT /system/settings`, `GET /system/audit-logs` (`ADMIN`)
