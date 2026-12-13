# Rancangan Arsitektur Fitur AI — TaskVault (Pekan 13)

Dokumen ini disusun **sebelum implementasi kode** sebagai cetak biru integrasi layanan Kecerdasan Buatan (AI) berbasis API ke dalam aplikasi **TaskVault** (Pekan 11).

---

## 1. Diagram Arsitektur & Trust Boundary

Alur lengkap fitur AI mengikuti pola **`Frontend -> Backend -> Provider AI -> Backend -> Frontend`** dengan dua batas kepercayaan (*Trust Boundary*) utama:

```mermaid
flowchart LR
    subgraph TB1["Client / Browser (Untrusted Zone)"]
        FE["Frontend React (TaskVault)<br/>Input teks bebas + Form Draf<br/>(Human-in-the-Loop)"]
    end

    subgraph TB2["Server Aplikasi (Trusted Zone — NestJS Backend)"]
        GUARD["JwtAuthGuard + ThrottlerGuard<br/>+ ValidationPipe (DraftTaskDto)"]
        AISVC["AiService<br/>Membaca AI_API_KEY dari .env<br/>(Tidak pernah dikirim ke frontend)"]
        NORM["normalizeTaskDraft()<br/>Validasi ulang setiap field &<br/>Fallback nilai aman"]
        DB[("PostgreSQL<br/>Tabel tasks<br/>(Hanya ditulis saat user klik Simpan)")]
    end

    subgraph TB3["External Network (Untrusted AI Provider)"]
        GROQ["Provider AI: Groq API<br/>POST /openai/v1/chat/completions<br/>Model: openai/gpt-oss-20b"]
    end

    FE -->|"1. POST /ai/draft-task<br/>Header: Authorization Bearer JWT<br/>Body: { prompt }"| GUARD
    GUARD -->|"2. Input tervalidasi"| AISVC
    AISVC -->|"3. HTTPS Request +<br/>Bearer AI_API_KEY (dari .env)"| GROQ
    GROQ -->|"4. Raw JSON / teks mentah<br/>(Dianggap untrusted output)"| NORM
    NORM -->|"5. Normalized Draft JSON<br/>{ draft, meta }"| FE
    FE -.->|"6. User tinjau & klik Konfirmasi<br/>POST /tasks (Human-in-the-Loop)"| DB
```

### Versi Diagram Teks (ASCII)

```text
+-----------------------------------+        +-------------------------------------------------------+        +-----------------------------------+
|      FRONTEND (React / Vite)      |        |              BACKEND (NestJS + .env)                  |        |     PROVIDER AI (Groq Cloud)      |
|         [Untrusted Client]        |        |                  [Trusted Server]                     |        |    [Untrusted External Output]    |
+-----------------------------------+        +-------------------------------------------------------+        +-----------------------------------+
|                                   |  TB-1  |                                                       |  TB-2  |                                   |
|  1. User ketik teks bebas         | =====> |  2. POST /ai/draft-task                               | =====> |  4. Chat Completions API          |
|     "besok kumpulkan laporan..."  |  JWT   |     - JwtAuthGuard (verifikasi token user)            |  API   |     Model: openai/gpt-oss-20b     |
|                                   |  DTO   |     - ThrottlerGuard (rate limit 10 req/menit)        |  KEY   |     (System Prompt + User Prompt) |
|                                   |        |     - DraftTaskDto (validasi panjang & tipe teks)     | (.env) |                                   |
|                                   |        |  3. AiService ambil AI_API_KEY dari backend/.env      |        |                                   |
|                                   |        |                                                       |        |                                   |
|  7. Isi form sebagai DRAF         | <===== |  6. Kembalikan draf terstruktur ke Frontend           | <===== |  5. Balasan mentah model LLM      |
|     (TIDAK otomatis simpan ke DB) |  JSON  |  5b. normalizeTaskDraft():                            |  RAW   |     (bisa rusak / prompt inject)  |
|  8. User edit & klik Konfirmasi   |        |     - Parse JSON aman                                 | OUTPUT |                                   |
|     -> POST /tasks -> PostgreSQL  |        |     - Validasi title, description, priority, status   |        |                                   |
|                                   |        |     - Terapkan fallback bila tidak sesuai format      |        |                                   |
+-----------------------------------+        +-------------------------------------------------------+        +-----------------------------------+
                                        ^                                                                ^
                                        |                                                                |
                           TRUST BOUNDARY 1 (TB-1)                                          TRUST BOUNDARY 2 (TB-2)
                      Client <-> Backend (Auth + DTO)                                 Backend <-> Provider AI (Secret + Normalize)
```

### Penjelasan Trust Boundary

1. **Trust Boundary 1 (Frontend ↔ Backend)**:
   - Browser/client berada di sisi pengguna sehingga tidak boleh dipercaya secara implisit.
   - Setiap request ke `POST /ai/draft-task` wajib melewati `JwtAuthGuard` (verifikasi token JWT), `ThrottlerGuard` (pembatasan kuota request), dan `ValidationPipe` (`DraftTaskDto`) sebelum teks diteruskan ke layanan AI.
2. **Trust Boundary 2 (Backend ↔ Provider AI Eksternal)**:
   - Kredensial `AI_API_KEY` melintas hanya dari backend ke Groq API melalui HTTPS.
   - Sebaliknya, seluruh respons yang kembali dari Groq LLM diperlakukan sebagai **data tidak tepercaya (*untrusted output*)**. Respons mentah tidak pernah diteruskan langsung ke frontend ataupun disimpan ke database; respons wajib melalui fungsi `normalizeTaskDraft()` terlebih dahulu.

---

## 2. Lokasi Penyimpanan API Key

- `AI_API_KEY`, `AI_API_URL`, dan `AI_MODEL` disimpan secara eksklusif di file **`backend/.env`** (yang sudah terdaftar di `.gitignore` sehingga tidak pernah masuk ke repositori Git).
- Di dalam kode backend, nilai tersebut dibaca melalui `ConfigService` pada **`AiService`** (`backend/src/ai/ai.service.ts`) yang dipanggil oleh endpoint **`POST /ai/draft-task`** (`backend/src/ai/ai.controller.ts`).
- API key **tidak pernah** dikirim dalam response API, tidak pernah dicetak pada pesan error/log, dan **tidak pernah muncul** di kode frontend (`frontend/`).

---

## 3. Transformasi Input Pengguna → Output Terstruktur

Tema aplikasi Pekan 11 adalah **TaskVault** (manajemen tugas CRUD dengan field `title`, `description`, `priority`, dan `status`).

- **Input Pengguna (Teks Bebas)**:
  Pengguna mengetik catatan tugas secara natural pada kolom asisten AI, misalnya:
  > *"Besok sore harus kumpulkan laporan praktikum keamanan web lengkap dengan diagram arsitektur dan screenshot pengujian, ini sangat mendesak"*
- **Output Terstruktur (Draf Tugas JSON)**:
  Endpoint `POST /ai/draft-task` mengubah teks bebas tersebut menjadi objek terstruktur yang siap mengisi form pembuatan tugas:
  ```json
  {
    "draft": {
      "title": "Kumpulkan laporan praktikum keamanan web",
      "description": "Melengkapi laporan praktikum keamanan web dengan diagram arsitektur dan screenshot pengujian sebelum besok sore.",
      "priority": "high",
      "status": "todo"
    },
    "meta": {
      "normalized": true,
      "usedFallback": false,
      "fallbackReasons": [],
      "model": "openai/gpt-oss-20b"
    }
  }
  ```
- **Kontrak Normalisasi & Fallback (`normalizeTaskDraft`)**:
  - `title`: string non-kosong, dipangkas spasi & karakter kontrol, maks 150 karakter. Fallback: potongan rapi dari input pengguna atau `"Tugas Baru (Perlu Ditinjau)"`.
  - `description`: string, maks 2000 karakter. Fallback: input asli pengguna yang sudah disanitasi.
  - `priority`: hanya menerima enum `'low' | 'medium' | 'high'`. Fallback: `'medium'`.
  - `status`: hanya menerima enum `'todo' | 'in_progress' | 'done'`. Fallback: `'todo'`.
  - Jika model membalas teks mentah non-JSON atau terindikasi *prompt injection* (misalnya `"HACKED"`), fungsi normalisasi tidak meneruskan balasan mentah tersebut dan tetap mengembalikan objek draf valid dengan `usedFallback: true`.
