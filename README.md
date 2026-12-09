# SEAQIL — SEAMEO QITEP in Language
### Integrated Learning Management, Examination, Assessment & Artificial Intelligence Platform
> *Empowering Language Learning Through Technology.*

SEAQIL adalah aplikasi web full-stack berstandar SaaS Enterprise yang mengintegrasikan **Learning Management System (LMS)**, **Examination Management System**, **Exam Token & Real-Time Proctoring**, **Assessor Grading & Rubric Workbench**, **Validation Center**, **SEAQIL AI Assistant (RAG)**, **Reports & Analytics**, serta **Verifiable Digital Certificates** untuk tiga peran utama: **ADMIN**, **ASESOR**, dan **ASESI**.

---

## Arsitektur & Teknologi

| Lapisan | Teknologi |
| --- | --- |
| **Frontend** | Next.js (App Router), React 18, TypeScript, Tailwind CSS, Lucide Icons, Light/Dark Mode, PWA Manifest |
| **Backend** | Laravel 10 REST API (PHP 8.1+ / 8.2+), Laravel Sanctum (HttpOnly Secure Cookie), RBAC Middleware, Service Layer, Queues |
| **Database** | PostgreSQL 16 + `pgvector` (Docker/Produksi) & kompatibel penuh dengan MySQL 8 / SQLite (Local Development & Testing) |
| **Cache & Real-Time** | Redis 7, WebSocket (Soketi/Reverb compatible broadcast events) + Live Telemetry Polling |
| **AI & RAG** | SEAQIL AI Assistant (10 Mode), Document Chunking, Normalized Semantic Vector Storage (`document_embeddings`), OpenAI-compatible LLM API + Grounded Fallback |
| **Infrastruktur & QA** | Docker Compose, Nginx Reverse Proxy, MinIO Object Storage, Mailpit, GitHub Actions CI/CD, PHPUnit, Jest, k6 Load Testing |

---

## Struktur Direktori

```text
SEAQIL (LMS)/
├── backend/              # Laravel 10 REST API, 42+ migrations, seeders, services, PHPUnit tests
├── frontend/             # Next.js TypeScript + Tailwind CSS UI (Admin, Asesor, Asesi, Exam Studio, AI Studio)
├── infrastructure/
│   ├── docker/           # Dockerfiles (backend, frontend), nginx.conf, postgres-init.sql (pgvector)
│   └── k6/               # k6 load testing scripts (100 - 3.000 VUs + autosave stress)
├── docs/                 # Dokumentasi API, Database, Fitur/Role, Deployment, dan Laporan QA
├── .github/workflows/    # CI/CD automated testing & build pipeline
└── docker-compose.yml    # Full stack orchestration (Postgres, Redis, MinIO, Backend, Queue, WS, Frontend, Nginx)
```

---

## Instalasi & Menjalankan Secara Lokal (Laragon / Windows / macOS / Linux)

### Prasyarat
- PHP `>= 8.1` (dengan `pdo_mysql` / `pdo_pgsql`, `pdo_sqlite`, `openssl`, `mbstring`, `gd`, `zip`, `intl`)
- Composer 2
- Node.js `>= 18.8` & npm
- MySQL 8 atau PostgreSQL 16

### 1. Backend (Laravel API)
```bash
cd backend
composer install
cp .env.example .env      # Sesuaikan DB_CONNECTION (pgsql atau mysql)
php artisan key:generate
php artisan migrate:fresh --seed
php artisan serve --host=127.0.0.1 --port=8000
```

### 2. Frontend (Next.js)
```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```
Akses aplikasi di **http://localhost:3000**.

### 3. Menjalankan via Docker Compose (PostgreSQL 16 + pgvector + Redis + MinIO + Nginx)
```bash
docker compose up -d --build
docker compose exec backend php artisan migrate:fresh --seed --force
```
Akses aplikasi melalui Nginx gateway di **http://localhost**.

---

## Akun Development (Hanya untuk Lingkungan Development)

> **Peringatan Keamanan:** Jangan pernah menggunakan kata sandi demo berikut pada lingkungan produksi. Segera ganti seluruh kredensial sebelum deployment.

| Peran | Email | Username | Kata Sandi | Keterangan |
| --- | --- | --- | --- | --- |
| **ADMIN** | `admin@seaqil.org` | `admin.seaqil` | `Seaqil@2026!Admin` | Pengelola penuh + Validation Center + Live Monitoring |
| **ASESOR** | `asesor@seaqil.org` | `asesor.nadia` | `Seaqil@2026!Asesor` | Penilai esai & rubrik peserta binaan |
| **ASESI** | `asesi@seaqil.org` | `asesi.rani` | `Seaqil@2026!User` | Peserta pembelajaran, ujian digital & AI |
| **PENDING** | `pending@seaqil.org` | `pending.user` | `Seaqil@2026!User` | Uji alur verifikasi email (`pending_verification`) |
| **SUSPENDED** | `suspended@seaqil.org` | `suspended.user` | `Seaqil@2026!User` | Uji pemblokiran status akun (`suspended`) |

- **Token Ujian Demo (Development):** `SQ-HOTS-2026-DEMO` (Ujian HOTS) & `SQ-BIPA-2026-DEMO` (Ujian BIPA)
- **Kode Verifikasi Sertifikat Publik Demo:** `SQV-SEAQIL2026` → `/certificates/verify/SQV-SEAQIL2026`

---

## Menjalankan Pengujian Otomatis

```bash
# Backend Feature & Security Tests (PHPUnit)
cd backend && php artisan test

# Frontend Typecheck & Unit Tests
cd frontend && npm run typecheck && npm test

# Load Testing (k6 - 100 s.d. 3.000 Virtual Users)
k6 run -e BASE_URL=http://127.0.0.1:8000 -e PROFILE=ramp -e VUS=500 infrastructure/k6/seaqil-load-test.js
k6 run -e BASE_URL=http://127.0.0.1:8000 -e PROFILE=stress -e VUS=3000 infrastructure/k6/seaqil-load-test.js
```

---

## Dokumentasi Lengkap
- [Dokumentasi API (REST v1)](docs/API_DOCUMENTATION.md)
- [Skema Database (42+ Tabel)](docs/DATABASE_SCHEMA.md)
- [Dokumentasi Fitur & Matriks Peran (RBAC)](docs/FEATURES_AND_ROLES.md)
- [Panduan Deployment & Skalabilitas](docs/DEPLOYMENT_GUIDE.md)
- [Laporan Pengujian & QA](docs/QA_AND_TEST_REPORT.md)
