# TaskVault — Aplikasi CRUD dengan JWT Auth, Keamanan Dasar & Integrasi AI (Pekan 11 & Pekan 13)

Tugas Perkuliahan **Pekan 11 — JWT Auth + Keamanan Dasar** yang dilanjutkan pada **Pekan 13 — Integrasi Layanan Kecerdasan Buatan (AI) Berbasis API**.  
Aplikasi web manajemen tugas (*CRUD Tasks*) yang dilengkapi autentikasi JWT, hashing password `bcrypt`, HTTP security headers (`helmet`), rate limiting, serta **Asisten AI Pembuat Draf Tugas** (`POST /ai/draft-task`) berbasis Groq API dengan validasi input DTO, normalisasi output + fallback, dan prinsip *human-in-the-loop*.

- Rancangan Arsitektur & Trust Boundary Pekan 13: [docs/architecture-week13.md](docs/architecture-week13.md)
- Laporan Lengkap Pekan 13 (OWASP LLM Top 10, Pengujian Kegagalan & Keputusan Desain): [docs/laporan-pekan13.md](docs/laporan-pekan13.md)

## Tech Stack

- **Backend**: NestJS, TypeORM, Passport JWT, `bcrypt`, `helmet`, `@nestjs/throttler`, `class-validator`
- **Frontend**: React, Vite, TypeScript
- **Database**: PostgreSQL

---

## Struktur Proyek

```text
tugas-pekan11-jwt-crud/
├── docker-compose.yml        # Container PostgreSQL 16
├── backend/                  # REST API NestJS
│   └── src/
│       ├── main.ts           # Helmet, CORS, ValidationPipe
│       ├── app.module.ts     # TypeORM PostgreSQL & ThrottlerModule
│       ├── auth/             # Register, Login (bcrypt + JWT), JwtStrategy, JwtAuthGuard
│       ├── users/            # Entity & Service tabel users
│       ├── tasks/            # CRUD resource tasks (diproteksi JwtAuthGuard)
│       └── ai/               # Endpoint POST /ai/draft-task (Groq API, DTO, Normalizer)
├── frontend/                 # UI React + Vite
│   └── src/
│       ├── api/client.ts     # Fetch client dengan header Authorization: Bearer <token>
│       └── components/       # AuthPage (Login/Register) & Dashboard (CRUD Tasks)
└── docs/
    └── screenshots/          # Folder penyimpanan gambar bukti screenshot
```

---

## Daftar Endpoint API

| Method | Endpoint | Akses | Keterangan |
|---|---|---|---|
| `POST` | `/auth/register` | Publik | Registrasi user baru (password di-hash dengan `bcrypt`) |
| `POST` | `/auth/login` | Publik (Rate Limit 5x/menit) | Login user dan mengembalikan `accessToken` (JWT) |
| `GET` | `/auth/profile` | Privat (`Bearer Token`) | Mengambil profil user dari token aktif |
| `GET` | `/tasks` | Privat (`Bearer Token`) | Menampilkan semua tugas milik user yang login |
| `GET` | `/tasks/:id` | Privat (`Bearer Token`) | Menampilkan detail satu tugas |
| `POST` | `/tasks` | Privat (`Bearer Token`) | Membuat tugas baru |
| `PATCH` | `/tasks/:id` | Privat (`Bearer Token`) | Memperbarui data/status tugas |
| `DELETE` | `/tasks/:id` | Privat (`Bearer Token`) | Menghapus tugas |
| `POST` | `/ai/draft-task` | Privat (`Bearer Token`, Rate Limit 10x/menit) | Mengubah catatan bebas menjadi draf tugas terstruktur via Groq AI (dengan normalisasi & fallback) |

---

## Cara Menjalankan Aplikasi

### 1. Jalankan PostgreSQL
Menggunakan Docker Compose:
```bash
docker compose up -d
```
*(Jika menggunakan PostgreSQL lokal, buat database `tugas_pekan11_db` lalu sesuaikan kredensial di `backend/.env`.)*

### 2. Jalankan Backend (NestJS)
```bash
cd backend
npm install
npm run start:dev
```
Backend berjalan di `http://localhost:3000`.

### 3. Jalankan Frontend (React)
```bash
cd frontend
npm install
npm run dev
```
Frontend berjalan di `http://localhost:5173`.

---

## Bukti Screenshot JWT Auth Berfungsi

### 1. Response Login yang Berisi `accessToken`
Endpoint `POST /auth/login` mengembalikan token JWT pada field `accessToken` saat kredensial valid.

![Response Login accessToken](docs/screenshots/01-login-access-token.png)

### 2. Header `Authorization: Bearer ...` pada Request ke Endpoint Privat
Saat mengakses endpoint privat (`/tasks`), frontend melampirkan header `Authorization: Bearer <token>` yang terlihat pada tab **Network -> Request Headers** di browser.

![Header Authorization Bearer](docs/screenshots/02-authorization-bearer-header.png)

### 3. Response `401 Unauthorized` Saat Mengakses Endpoint Privat Tanpa Token
Request ke endpoint privat (`GET /tasks`) tanpa menyertakan token atau dengan token tidak valid ditolak oleh `JwtAuthGuard` dengan status `401 Unauthorized`.

![Response 401 Unauthorized](docs/screenshots/03-unauthorized-401.png)

---

## Bukti Screenshot Keamanan Dasar

### 1. Isi Tabel `users` di PostgreSQL (Password Ter-hash `bcrypt`)
Password yang tersimpan pada kolom `password` di tabel `users` sudah berupa hash `bcrypt` (berawalan `$2b$10$...`), bukan *plaintext*.

![Tabel Users Password Bcrypt](docs/screenshots/04-users-bcrypt-hash.png)

### 2. Security Header (`helmet`) Aktif
Response header dari backend menyertakan header keamanan dari `helmet` seperti `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, dan `Strict-Transport-Security`.

![Security Headers Helmet](docs/screenshots/05-security-headers-helmet.png)

### 3. Rate Limiting Aktif (`429 Too Many Requests`)
Endpoint `POST /auth/login` dibatasi maksimal 5 percobaan dalam 60 detik. Percobaan ke-6 dan seterusnya ditolak dengan status `429 Too Many Requests`.

![Rate Limiting 429](docs/screenshots/06-rate-limiting-429.png)

---

## Penjelasan Singkat Implementasi (JWT Auth, Keamanan Dasar & Mitigasi Ancaman)

### 1. Penanganan JWT Authentication
- **Registrasi, Hashing Password & Penerbitan Token (`backend/src/auth/auth.service.ts`)**:  
  Pada proses registrasi, password pengguna tidak pernah disimpan dalam bentuk teks biasa (*plaintext*), melainkan di-hash terlebih dahulu menggunakan `bcrypt.hash()` dengan `10` *salt rounds*. Pada proses login, password yang dimasukkan dicocokkan dengan hash di database PostgreSQL menggunakan `bcrypt.compare()`. Jika valid, backend menerbitkan token JWT melalui `jwtService.signAsync()` berisi payload identitas pengguna (`sub`, `email`, `name`) dan mengembalikannya sebagai `accessToken`.
- **Verifikasi Token & Proteksi Endpoint (`backend/src/auth/jwt.strategy.ts`, `backend/src/auth/jwt-auth.guard.ts`, `backend/src/tasks/tasks.controller.ts`)**:  
  `JwtStrategy` membaca token dari header `Authorization: Bearer <token>`, memverifikasi *signature* menggunakan `JWT_SECRET`, serta memeriksa masa berlaku token. Seluruh route CRUD pada `TasksController` dan `GET /auth/profile` dilindungi dengan `@UseGuards(JwtAuthGuard)`, sehingga setiap request tanpa token maupun dengan token yang tidak valid otomatis ditolak dengan respons `401 Unauthorized`.
- **Pengiriman Token di Frontend (`frontend/src/api/client.ts`)**:  
  Setelah login berhasil, React menyimpan `accessToken` dan secara otomatis menyisipkan header `Authorization: Bearer <token>` pada setiap pemanggilan endpoint privat melalui fungsi wrapper `request()`.

### 2. Penanganan Keamanan Dasar
- **Security Headers dengan Helmet (`backend/src/main.ts`)**:  
  Middleware `app.use(helmet())` dipasang secara global agar setiap respons HTTP menyertakan header keamanan penting seperti `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options`, dan `Strict-Transport-Security`.
- **Rate Limiting pada Endpoint Login (`backend/src/app.module.ts` & `backend/src/auth/auth.controller.ts`)**:  
  Konfigurasi `ThrottlerModule` digabungkan dengan decorator `@UseGuards(ThrottlerGuard)` dan `@Throttle({ default: { limit: 5, ttl: 60000 } })` pada `POST /auth/login`. Mekanisme ini membatasi maksimal 5 percobaan login per menit untuk mencegah serangan *brute-force*, dan mengembalikan status `429 Too Many Requests` apabila batas terlewati.
- **Validasi Input & Pembatasan CORS (`backend/src/main.ts` & `*.dto.ts`)**:  
  `ValidationPipe` global (`whitelist: true`, `forbidNonWhitelisted: true`) memvalidasi setiap payload request terhadap DTO dan membuang properti asing, sementara `enableCors()` membatasi akses hanya dari origin frontend yang diizinkan.

### 3. Mitigasi Ancaman Keamanan (SQL Injection, XSS, dan CSRF)
- **Mitigasi SQL Injection**:  
  Seluruh interaksi database di `UsersService` dan `TasksService` menggunakan repository **TypeORM** yang secara otomatis menjalankan **parameterized queries** (*prepared statements*) ke PostgreSQL, tanpa pernah menggabungkan input pengguna secara langsung ke dalam string query SQL. Parameter `:id` juga divalidasi dengan `ParseUUIDPipe` sehingga input berbahaya langsung ditolak sebelum menyentuh database.
- **Mitigasi XSS (Cross-Site Scripting)**:  
  Pada sisi frontend, React secara bawaan melakukan *escaping* terhadap seluruh konten teks yang dirender di dalam JSX (aplikasi tidak menggunakan `dangerouslySetInnerHTML`), sehingga input seperti `<script>...</script>` hanya ditampilkan sebagai teks biasa dan tidak dieksekusi. Hal ini diperkuat di sisi backend oleh header `Content-Security-Policy` dan `X-Content-Type-Options: nosniff` dari Helmet.
- **Mitigasi CSRF (Cross-Site Request Forgery)**:  
  Autentikasi tidak bergantung pada *session cookie* yang dikirim otomatis oleh browser pada *cross-site request*, melainkan menggunakan JWT yang dikirim secara eksplisit melalui header `Authorization: Bearer <token>`, disertai kebijakan CORS yang hanya mengizinkan origin frontend resmi.
