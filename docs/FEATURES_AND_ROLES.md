# SEAQIL — Dokumentasi Fitur & Matriks Kewenangan Peran (RBAC)

Seluruh kewenangan peran ditegakkan secara ketat di **Backend Middleware (`role:ADMIN|ASESOR|ASESI`)** serta pemeriksaan kepemilikan data pada Controller/Service, bukan sekadar penyembunyian menu di frontend.

## Matriks Hak Akses 3 Peran Utama

| Modul / Fitur | ADMIN | ASESOR | ASESI |
| --- | :---: | :---: | :---: |
| Login Aman (HttpOnly Cookie, Lockout, OTP, 2FA TOTP, Forgot/Reset Password) | Ya | Ya | Ya |
| Dashboard Analitik Khusus Peran | Admin Control Tower (13 KPI + 4 Grafik) | Dashboard Tugas Penilaian | Dashboard Progres & Ujian |
| Manajemen Pengguna, Peran, Verifikasi Akun, Impor/Ekspor CSV | Penuh | — | — |
| Kelola Program, Kursus, Kelas, Modul, Materi, Tugas | Penuh | Lihat Program Ditugaskan | Ikuti Program, Baca Materi, Kumpul Tugas |
| Kelola Ujian, Bank Soal (5 Tipe), Impor/Ekspor Soal | Penuh | Lihat Soal/Ujian | — |
| Generate & Kontrol Token Ujian + Riwayat Penggunaan | Penuh | — | Memasukkan Token untuk Memulai Ujian |
| Mengikuti Ujian Digital (Timer Server, Autosave, Proctoring) | — | — | Penuh |
| Live Exam Monitoring & Eskalasi/Terminasi Sesi | Penuh | Lihat Monitoring | — |
| Penilaian Esai Manual, Rubrik & Umpan Balik Peserta | Penuh | Hanya Peserta yang Ditugaskan | Melihat Hasil & Feedback |
| Validation Center (Approve / Reject / Request Revision + Audit Log) | Penuh | Menerima Notifikasi & Revisi | Melihat Status Validasi |
| SEAQIL AI Assistant (10 Mode + RAG Document Q&A) | Penuh + Kelola Dokumen RAG | Penuh + Unggah Dokumen RAG | Penuh (Diblokir 403 saat ujian aktif) |
| Laporan & Analitik (10+ Jenis + Export Excel/CSV & PDF) | Penuh | — | — |
| Sertifikat Resmi + QR Verifikasi Publik | Terbitkan & Kelola | — | Unduh PDF & Verifikasi Publik |
| Pengaturan Kebijakan Sistem & Audit Logs | Penuh | — | — |

## Batasan Teknis Pemantauan Ujian Berbasis Browser (Section 10)
Pemantauan ujian di SEAQIL dirancang secara jujur dan transparan:
1. **Yang Dapat Dideteksi Browser:** `document.visibilitychange` (pindah tab / minimize), `window.blur` & `window.focus` (kehilangan fokus jendela), `Fullscreen API` (keluar layar penuh), `online/offline` & heartbeat koneksi, serta metadata User-Agent.
2. **Yang Tidak Dapat Dideteksi Browser:** Aplikasi latar belakang sistem operasi di luar tab browser, perangkat fisik kedua (ponsel/monitor terpisah), atau lalu lintas jaringan tingkat OS.
3. **Kebijakan Adil:** Satu kali kehilangan fokus tidak pernah langsung menggagalkan ujian; sistem menerapkan peringatan bertahap (*Warning 1 → Warning 2 → Warning 3 → Eskalasi ke Asesor*) serta mempertahankan seluruh jawaban tersimpan apabila koneksi terputus sementara.
