# Panduan Deployment & Skalabilitas Produksi SEAQIL

## 1. Deployment Container (Direkomendasikan)
Stack produksi dikemas dalam [`docker-compose.yml`](../docker-compose.yml):
- **Nginx Reverse Proxy (`infrastructure/docker/nginx.conf`)**: Menyatukan frontend (`/`) dan backend (`/api`, `/sanctum`, `/app` WebSocket) pada satu origin sehingga HttpOnly cookie bekerja tanpa isu lintas domain, dilengkapi header keamanan (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`) dan zona rate limiting (`auth_limit` 10 req/m & `api_limit` 120 req/m).
- **PostgreSQL 16 + `pgvector`**: Diinisialisasi otomatis melalui `infrastructure/docker/postgres-init.sql`.
- **Redis 7**: Menangani cache, session store, queue driver, dan rate limiter secara terpusat.
- **Laravel Queue Worker**: Memproses antrean background (`php artisan queue:work redis`).
- **WebSocket Server (Soketi / Reverb)**: Mengirim event real-time `exam.activity` dan `notification.created`.
- **MinIO / S3 Object Storage**: Menyimpan berkas materi, unggahan tugas, dan jawaban file ujian secara terpisah dari kontainer aplikasi.

## 2. Daftar Periksa Keamanan Produksi
1. Set `APP_ENV=production`, `APP_DEBUG=false`, `SESSION_SECURE_COOKIE=true`, dan aktifkan TLS/HTTPS pada Nginx (Let's Encrypt / reverse proxy TLS).
2. Jalankan `php artisan key:generate` dengan kunci acak unik; jangan menggunakan kredensial akun demo development di produksi.
3. Simpan `SEAQIL_AI_API_KEY` hanya pada environment secret backend — jangan pernah mengeksposnya ke `NEXT_PUBLIC_*`.
4. Aktifkan 2FA TOTP bagi seluruh akun `ADMIN` dan konfigurasikan kebijakan OTP melalui menu **Audit & Pengaturan**.
5. Jadwalkan backup PostgreSQL harian terenkripsi (`pg_dump`) dan uji pemulihan berkala.

## 3. Strategi Load Testing & Optimasi (k6)
Skrip k6 tersedia di `infrastructure/k6/`:
- `seaqil-load-test.js`: Mendukung profil `ramp`, `sustained`, `spike`, `stress` (hingga 3.000 VUs), dan `recovery`.
- `exam-autosave-stress.js`: Khusus menguji beban konkurensi autosave & heartbeat ujian agar tidak membebani database.

Target SLO staging:
- **p95 response time < 2.000 ms**
- **Error rate < 1%**

Optimasi kunci yang telah diterapkan:
- Batch upsert `exam_answers` per 10–15 detik hanya untuk soal yang berubah (*dirty-tracking*), bukan setiap penekanan tombol.
- Indeks komposit pada `(exam_id, user_id, status)`, `(user_id, is_read, created_at)`, `(status, program_id)`, dan `(exam_session_id, occurred_at)`.
- Pessimistic locking terisolasi (`lockForUpdate()`) pada konsumsi token dan finalisasi ujian untuk menghindari duplikasi tanpa menahan kunci terlalu lama.
