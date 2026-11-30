# TaskVault — Tugas Pekan 11 (JWT Auth + Keamanan Dasar)

Aplikasi web CRUD sederhana (**Manajemen Tugas / TaskVault**) menggunakan:
- **Backend**: NestJS + TypeORM
- **Frontend**: React + Vite + TypeScript
- **Database**: PostgreSQL

---

## Fitur yang Diimplementasikan

1. **Registrasi & Login dengan Password Hashing (`bcrypt`)**
   - Password di-hash menggunakan `bcrypt` (`SALT_ROUNDS = 10`) di `backend/src/auth/auth.service.ts` sebelum disimpan ke tabel `users` di PostgreSQL.
2. **JWT Authentication (`accessToken`)**
   - Login berhasil menerbitkan token JWT (`accessToken`).
   - Frontend menyimpan token dan melampirkannya pada header `Authorization: Bearer <token>` di setiap request ke endpoint privat (`frontend/src/api/client.ts`).
3. **Proteksi Endpoint Privat (`JwtAuthGuard`)**
   - Seluruh endpoint `/tasks` dan `/auth/profile` diproteksi oleh `JwtAuthGuard` (`backend/src/auth/jwt-auth.guard.ts` & `backend/src/auth/jwt.strategy.ts`).
   - Request tanpa token atau dengan token tidak valid otomatis ditolak dengan status **401 Unauthorized**.
4. **Keamanan Dasar Tambahan (Helmet & Rate Limiting)**
   - **Security Headers (`helmet`)**: dipasang global di `backend/src/main.ts` (`app.use(helmet())`).
   - **Rate Limiting (`@nestjs/throttler`)**: dipasang pada endpoint `POST /auth/login` di `backend/src/auth/auth.controller.ts` dengan batas maksimal **5 percobaan per 60 detik** (percobaan ke-6 mengembalikan **429 Too Many Requests**).
5. **CRUD Resource (`tasks`)**
   - `GET /tasks` — mengambil semua tugas milik user yang sedang login
   - `GET /tasks/:id` — mengambil detail 1 tugas
   - `POST /tasks` — membuat tugas baru
   - `PATCH /tasks/:id` — mengubah judul, deskripsi, status, atau prioritas tugas
   - `DELETE /tasks/:id` — menghapus tugas

---

## Cara Menjalankan Aplikasi

### 1. Jalankan PostgreSQL
**Opsi A — Menggunakan Docker Compose (Disarankan):**
```bash
docker compose up -d
```

**Opsi B — PostgreSQL Lokal:**
Pastikan PostgreSQL berjalan di port `5432`, lalu buat database bernama `tugas_pekan11_db` dan sesuaikan `backend/.env`.

### 2. Jalankan Backend (NestJS)
```bash
cd backend
npm install
npm run start:dev
```
Backend berjalan di `http://localhost:3000`.

### 3. Jalankan Frontend (React)
Buka terminal baru:
```bash
cd frontend
npm install
npm run dev
```
Frontend berjalan di `http://localhost:5173`.

---

## Panduan Mengambil Screenshot Bukti Tugas

### A. Bukti JWT Auth Berfungsi
1. **Response login yang berisi `accessToken`**:
   - Buka `http://localhost:5173`, daftar akun baru (tab **Register**), lalu login (tab **Login**).
   - Buka **DevTools -> Network**, klik request `POST /auth/login`, lalu buka tab **Response** untuk melihat field `accessToken`.
2. **Header `Authorization: Bearer ...` pada endpoint privat**:
   - Setelah login, di tab **Network**, klik request `GET /tasks` (atau `POST /tasks`), lalu buka **Headers -> Request Headers** untuk melihat `Authorization: Bearer <token>`.
3. **Response `401` saat mengakses endpoint privat tanpa token**:
   - Jalankan perintah berikut di terminal (atau akses `http://localhost:3000/tasks` langsung di browser/Postman tanpa header Authorization):
   ```bash
   curl -i http://localhost:3000/tasks
   ```
   Akan muncul response `HTTP/1.1 401 Unauthorized`.

### B. Bukti Keamanan Dasar
1. **Isi tabel `users` dengan password ter-hash (bukan plaintext)**:
   - Jika pakai Docker:
   ```bash
   docker exec -it tugas_pekan11_postgres psql -U postgres -d tugas_pekan11_db -c "SELECT id, name, email, password FROM users;"
   ```
   - Jika pakai PostgreSQL lokal:
   ```bash
   psql -U postgres -d tugas_pekan11_db -c "SELECT id, name, email, password FROM users;"
   ```
   Kolom `password` akan terlihat berawalan `$2b$10$...` (hasil hash bcrypt).
2. **Bukti Security Header (`helmet`) aktif**:
   - Di tab **Network** browser (atau `curl -I http://localhost:3000/tasks`), cek **Response Headers**: akan terlihat header keamanan dari Helmet seperti `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Content-Security-Policy`, dan `Strict-Transport-Security`.
3. **Bukti Rate Limiting aktif (`429 Too Many Requests`)**:
   - Lakukan percobaan login 6 kali berturut-turut dalam 1 menit (baik dari form Login di browser maupun dengan `curl`):
   ```bash
   for i in {1..6}; do
     echo "Percobaan $i:"
     curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:3000/auth/login \
       -H "Content-Type: application/json" \
       -d '{"email":"test@example.com","password":"salah"}'
   done
   ```
   Percobaan ke-1 sampai ke-5 mengembalikan `401`, dan percobaan ke-6 mengembalikan **`429`**.

---

## Ringkasan Penjelasan Teknis (Untuk Laporan Tugas)

### 1. Bagian Kode yang Menangani JWT Auth
- **Hashing & Verifikasi Password (`backend/src/auth/auth.service.ts`)**: Saat registrasi, `bcrypt.hash()` mengenkripsi password dengan 10 *salt rounds* sebelum disimpan ke PostgreSQL. Saat login, `bcrypt.compare()` mencocokkan password input dengan hash di database. Jika cocok, `JwtService.signAsync()` menerbitkan `accessToken` berisi payload `{ sub, email, name }`.
- **Validasi Token & Proteksi Route (`backend/src/auth/jwt.strategy.ts`, `backend/src/auth/jwt-auth.guard.ts`, `backend/src/tasks/tasks.controller.ts`)**: `JwtStrategy` mengekstrak token dari header `Authorization: Bearer <token>` dan memverifikasi tanda tangan serta masa berlakunya. `TasksController` diproteksi dengan `@UseGuards(JwtAuthGuard)` sehingga setiap request tanpa token atau dengan token tidak valid otomatis ditolak dengan status `401 Unauthorized`.
- **Pengiriman Token di Frontend (`frontend/src/api/client.ts`)**: Fungsi `request()` otomatis menyisipkan header `Authorization: Bearer <token>` dari `localStorage` pada setiap pemanggilan endpoint privat.

### 2. Bagian Kode yang Menangani Keamanan Dasar
- **Security Headers (`backend/src/main.ts`)**: Middleware `app.use(helmet())` menambahkan HTTP security headers (`Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Strict-Transport-Security`, dll.) untuk mengurangi risiko klikjacking, MIME sniffing, dan injeksi konten.
- **Rate Limiting (`backend/src/app.module.ts` & `backend/src/auth/auth.controller.ts`)**: `ThrottlerModule` bersama `@UseGuards(ThrottlerGuard)` dan `@Throttle({ default: { limit: 5, ttl: 60000 } })` membatasi endpoint `POST /auth/login` maksimal 5 kali per menit per klien untuk mencegah serangan *brute-force*.
- **Validasi Input (`backend/src/main.ts` & file `*.dto.ts`)**: `ValidationPipe` dengan `whitelist: true` dan `forbidNonWhitelisted: true` menolak properti tak dikenal serta memastikan format data sesuai DTO.

### 3. Mitigasi Ancaman Keamanan (SQL Injection, XSS, CSRF)
- **Mitigasi SQL Injection**: Aplikasi menggunakan **TypeORM** (`UsersService` dan `TasksService`) dengan *repository methods* yang mengeksekusi **parameterized queries** (prepared statements) secara otomatis ke PostgreSQL, bukan penggabungan string SQL manual. Selain itu, parameter ID divalidasi dengan `ParseUUIDPipe` sehingga input berbahaya tidak dapat mengubah struktur query SQL.
- **Mitigasi XSS**: React secara bawaan melakukan *escaping* terhadap seluruh data teks yang dirender dalam JSX (aplikasi tidak menggunakan `dangerouslySetInnerHTML`), diperkuat dengan header `Content-Security-Policy` dan `X-Content-Type-Options: nosniff` dari Helmet.
- **Mitigasi CSRF**: Autentikasi menggunakan JWT yang dikirim secara eksplisit melalui header `Authorization: Bearer <token>` (bukan *session cookie* yang otomatis dikirim oleh browser pada *cross-site request*), ditambah pembatasan `CORS` hanya untuk origin frontend yang diizinkan.
