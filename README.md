# SiTAKAR

<p align="center"><img src="public/assets/unesa.png" alt="Logo UNESA" width="90"></p>
<p align="center"><strong>Refleksi hari ini, inspirasi esok hari.</strong><br>Universitas Negeri Surabaya · #satulangkahdidepan</p>

SiTAKAR membantu dosen memahami proses belajar mahasiswa, menganalisis refleksi dengan AI, dan menyiapkan tindak lanjut untuk pertemuan berikutnya. Antarmuka menggunakan glassmorphism yang playful, ikon khusus, dan navigasi mobile melayang.

**Status:** demo lokal Node.js/SQLite dan adapter demo Vercel dengan penyimpanan Upstash Redis persisten. Untuk Vercel, isi tiga environment variables wajib sesuai [panduan deployment](docs/deployment.md). Login demo dan konfigurasi AI dosen dipakai bersama semua pengunjung; Google SSO institusi tetap menggunakan instalasi lokal.

## Fitur

- Login demo dosen/mahasiswa; integrasi Google SSO dengan deteksi peran berdasarkan email UNESA terverifikasi.
- Kelas, kode bergabung, persetujuan mahasiswa, dan pembatasan akses berdasarkan akun.
- Unggah RPS PDF, pembacaan awal otomatis, pengisian tambahan dengan AI, dan verifikasi dosen sebelum penyimpanan.
- Nilai melalui CSV, refleksi mahasiswa, catatan dosen, serta riwayat pembelajaran.
- Analisis Gemini/OpenAI, pilihan rekomendasi, rencana tindak lanjut, dan evaluasi pada pertemuan selanjutnya.
- Pengaturan AI per dosen: penyedia → API key → daftar model akun → pilih model → tes koneksi dan simpan.
- Ukuran huruf kecil/sedang/besar, indikator proses AI, dan halaman tetap dipertahankan saat refresh.
- Penyimpanan SQLite, pemeriksaan konflik versi, ekspor dan impor cadangan kelas.

## Menjalankan lokal

Gunakan **Node.js 24.14 atau lebih baru** dan npm.

```powershell
git clone https://github.com/HotIcedTea-QQ/Takar-Dev.git
cd Takar-Dev
npm ci
npm start
```

Buka [http://127.0.0.1:4173](http://127.0.0.1:4173). Jangan membuka `public/index.html` langsung: autentikasi, PDF, penyimpanan, dan AI memerlukan server. Server saat ini hanya mendengar di loopback komputer lokal.

Untuk SSO, salin `.env.example` ke `.env`, isi kredensial OAuth Google, lalu jalankan ulang server. Lihat [konfigurasi Google SSO](docs/google-sso.md). Login utama tidak menyediakan kata sandi atau pilihan peran:

| Email terverifikasi | Peran |
| --- | --- |
| `NIM@mhs.unesa.ac.id` dengan NIM numerik | Mahasiswa |
| `nama@unesa.ac.id` | Dosen |
| Domain lain | Ditolak |

Identitas tetap memakai user ID internal dan Google `sub`; email bukan primary key. Domain dan token diverifikasi oleh server, bukan sekadar memeriksa teks email pada browser.

## Mencoba skenario demo

1. Pilih **Demo dosen**. Buka **Kelas**, lalu kelas **Teori Belajar · Uji Coba Refleksi** yang ditandai untuk demo.
2. Pilih pertemuan pertama. Skenario awal menyediakan enam mahasiswa fiktif, nilai, refleksi mahasiswa, dan catatan dosen. Rencana kelas memuat tiga pertemuan.
3. Buka **Pengaturan**. Pilih penyedia AI, isi API key, ambil daftar model, pilih model yang tersedia, lalu tes koneksi dan simpan.
4. Kembali ke pertemuan pertama dan jalankan analisis. AI memakai data pertemuan; hasil baru memerlukan koneksi dan kuota penyedia.
5. Pilih alternatif rekomendasi, sesuaikan rencana, lalu klik **Simpan tindak lanjut** setelah mengedit teks.
6. Buka pertemuan berikutnya untuk melihat tindak lanjut sebelumnya dan mencatat evaluasi pelaksanaannya. Buka **Riwayat Pembelajaran** untuk meninjau pertemuan yang sudah memiliki data.
7. Keluar dan pilih **Demo mahasiswa** untuk melihat pengalaman mahasiswa. Data nilai/refleksi mahasiswa lain dan analisis dosen tidak ditampilkan.

Seed juga dapat dijalankan dengan `node scripts/seed-demo.cjs`. Seed bersifat idempoten: data yang telah diisi tidak direset. Database demo dibuat lokal, tidak diunggah ke GitHub. Hasil analisis nyata dan API key dari komputer pengembang tidak ikut disertakan.

**Akun demo dipakai bersama**, termasuk pengaturan AI dosen demo. Gunakan data fiktif. Pengaturan AI tersimpan terenkripsi per akun dan tetap ada setelah logout/restart; tes koneksi menggunakan kuota penyedia. Tidak ada hasil AI simulasi yang diam-diam menggantikan kegagalan API.

## Use case

| Aktor | Use case | Hasil |
| --- | --- | --- |
| Dosen | Membuat kelas dari RPS | Metadata dan jadwal ditinjau, lalu kelas tersimpan dengan ID permanen |
| Mahasiswa | Bergabung melalui kode kelas | Pengajuan menunggu persetujuan dosen |
| Dosen | Memverifikasi peserta dan mengimpor nilai | Data terhubung ke peserta pada kelas yang dimiliki |
| Mahasiswa | Mengisi atau memperbarui refleksi | Satu refleksi milik akun tersebut per pertemuan |
| Dosen | Mengatur penyedia/model AI | Kredensial tersimpan untuk akun dosen setelah tes berhasil |
| Dosen | Menganalisis pembelajaran | Ringkasan dan alternatif rekomendasi tersedia untuk ditinjau |
| Dosen | Memilih dan menyimpan tindak lanjut | Rencana dapat ditinjau dan dievaluasi pada pertemuan berikutnya |
| Dosen | Mengekspor/memulihkan kelas | Cadangan kelas tanpa kredensial AI dan otorisasi akun |

```mermaid
flowchart LR
    D[Dosen] --> K([Kelola kelas dan RPS])
    D --> P([Setujui peserta dan isi nilai])
    D --> A([Analisis refleksi dengan AI])
    D --> T([Pilih tindak lanjut dan evaluasi])
    D --> S([Atur penyedia AI dan aksesibilitas])
    M[Mahasiswa] --> J([Ajukan bergabung kelas])
    M --> R([Isi refleksi dan lihat nilai sendiri])
    G[Google SSO] --> L([Login dan identifikasi peran])
    D --> L
    M --> L
    AI[Penyedia AI] --> A
```

## Diagram alur pembelajaran

```mermaid
flowchart LR
    A[RPS terverifikasi] --> B[Kelas dan jadwal pertemuan]
    B --> C[Nilai dan refleksi mahasiswa]
    B --> D[Catatan dosen]
    C --> E[Analisis AI]
    D --> E
    E --> F[Dosen meninjau rekomendasi]
    F --> G[Simpan rencana tindak lanjut]
    G --> H[Terapkan pada pertemuan berikutnya]
    H --> I[Catat evaluasi pelaksanaan]
    I --> C
```

## Flowchart pembuatan kelas dari RPS

```mermaid
flowchart TD
    A[Dosen membuka Tambah kelas] --> B[Unggah PDF RPS]
    B --> C{PDF valid dan teks terbaca?}
    C -- Tidak --> D[Perbaiki PDF atau gunakan isian manual]
    D --> G[Tinjau dan lengkapi formulir]
    C -- Ya --> E[Ekstraksi isian awal lokal]
    E --> F{Perlu bantuan AI?}
    F -- Tidak --> G
    F -- Ya --> H{Koneksi AI sudah disiapkan?}
    H -- Tidak --> I[Atur penyedia, key, model dan tes]
    I --> J[Isi dengan AI]
    H -- Ya --> J
    J --> K{Analisis berhasil?}
    K -- Tidak --> G
    K -- Ya --> G
    G --> L{Dosen memverifikasi dan input valid?}
    L -- Tidak --> G
    L -- Ya --> M[Simpan kelas, RPS dan pertemuan]
```

PDF maksimal 8 MB dan 60 halaman. PDF hasil scan belum didukung OCR. AI tidak menimpa isian yang telah diedit manual; semester pelaksanaan dan jumlah peserta diisi dosen. Isi dokumen merupakan data untuk diekstrak, bukan otoritas untuk mengubah hak akses aplikasi.

## Alur teknis analisis

```mermaid
sequenceDiagram
    actor D as Dosen
    participant UI as Browser
    participant API as Server Node.js
    participant DB as SQLite
    participant AI as Gemini / OpenAI
    D->>UI: Jalankan analisis pertemuan
    UI->>UI: Tampilkan modal proses
    UI->>API: Permintaan analisis
    API->>API: Validasi sesi dan kepemilikan kelas
    API->>DB: Ambil input pertemuan dan konfigurasi akun
    API->>AI: Kirim konteks pembelajaran
    alt Penyedia berhasil
        AI-->>API: Hasil analisis
        API-->>UI: Hasil untuk ditampilkan dan disimpan
        UI->>API: Simpan state analisis dengan versi pertemuan
        API->>DB: Validasi versi dan simpan
        UI-->>D: Tampilkan rekomendasi
    else Penyedia gagal
        API-->>UI: Pesan kesalahan
        UI-->>D: Tutup modal dan tampilkan kesalahan
    end
    D->>UI: Pilih rekomendasi dan edit rencana
    UI->>API: Simpan tindak lanjut
    API->>DB: Simpan pilihan, teks dan versi
```

## Penyimpanan dan struktur database

Implementasi sekarang menggunakan SQLite: `.local/sitakar.sqlite` untuk data utama, `.local/demo.sqlite` untuk demo, dan `.local/ai-settings.sqlite` untuk pengaturan AI terenkripsi. Pada mode lokal, sesi login berada di memori server. Adapter Vercel menyimpan snapshot terenkripsi beserta sesi dan database di Upstash Redis; SQLite sementara hanya digunakan selama request. Detail dan batas demo cloud dijelaskan di panduan deployment. Database tidak disajikan sebagai file publik.

| Entitas saat ini | Primary key | Aturan penting |
| --- | --- | --- |
| `users` | `id` | Email unik, NIM mahasiswa unik |
| `google_identities` | `subject` | Google `sub` terhubung ke satu user |
| `classes` | `id` | Pemilik dosen, kode bergabung unik |
| `meetings` | `id` | Nomor minggu unik dalam kelas |
| `roster` | `id` | NIM dan user unik dalam kelas |
| `enrollments` | `id` | Satu pengajuan per user per kelas |
| `grades` | `id` | Satu nilai per peserta per pertemuan |
| `reflections` | `id` | Satu refleksi per user per pertemuan |
| `learning` | `class_id, week` | Catatan, analisis, pilihan, rencana, evaluasi dan versi dalam state |
| `ai_settings` (DB terpisah) | `account` | Namespace akun utama/demo; payload terenkripsi |

Data baru memakai UUID untuk identitas entitas; ID lama/demo tetap dipertahankan. Detail implementasi dan batas akses: [model data saat ini](docs/data-model.md).

### Rekomendasi untuk versi cloud — belum diimplementasikan

Gunakan database PostgreSQL terkelola untuk data relasional, object storage privat untuk PDF RPS, dan penyimpanan sesi bersama. Pecah `learning.state` menjadi entitas terpisah supaya perubahan analisis dan tindak lanjut tetap dapat diaudit. Simpan identitas mahasiswa terpisah dari konten refleksi; jangan memakai email, NIM, atau nomor minggu sebagai identitas global.

```mermaid
erDiagram
    USERS ||--o{ AUTH_IDENTITIES : authenticates
    USERS ||--o{ SESSIONS : owns
    USERS ||--o{ CLASSES : teaches
    USERS ||--o{ CLASS_MEMBERS : joins
    CLASSES ||--o{ CLASS_MEMBERS : contains
    CLASSES ||--o{ RPS_DOCUMENTS : versions
    CLASSES ||--o{ MEETINGS : schedules
    CLASS_MEMBERS ||--o{ GRADES : receives
    MEETINGS ||--o{ GRADES : records
    CLASS_MEMBERS ||--o{ REFLECTIONS : writes
    MEETINGS ||--o{ REFLECTIONS : collects
    MEETINGS ||--o| TEACHER_NOTES : has
    USERS ||--o{ AI_SETTINGS : configures
    MEETINGS ||--o{ ANALYSES : generates
    ANALYSES ||--o{ RECOMMENDATIONS : proposes
    RECOMMENDATIONS |o--o{ ACTION_PLANS : selected_for
    MEETINGS ||--o{ ACTION_PLANS : source
    MEETINGS ||--o{ ACTION_PLANS : target
    ACTION_PLANS ||--o{ PLAN_EVALUATIONS : evaluated
    MEETINGS ||--o{ PLAN_EVALUATIONS : evaluation_context
```

| Tabel rekomendasi | Kolom utama dan constraint |
| --- | --- |
| `users` | `id UUID PK`, `email UNIQUE`, `nim UNIQUE NULL`, `name`, `role`, waktu pembuatan/perubahan |
| `auth_identities` | `id UUID PK`, `user_id FK`, `provider`, `subject`; UNIQUE(provider, subject) |
| `sessions` | `id UUID PK`, `user_id FK`, hash token unik, kedaluwarsa, waktu pencabutan |
| `classes` | `id UUID PK`, `owner_id FK`, kode MK, nama, semester, kode bergabung unik; UNIQUE(owner_id, code, semester) |
| `class_members` | `id UUID PK`, `class_id FK`, `user_id FK NULL`, NIM, status; UNIQUE(class_id, user_id), UNIQUE(class_id, nim) |
| `rps_documents` | `id UUID PK`, `class_id FK`, versi, object key privat, checksum, metadata ekstraksi, waktu/verifikator; UNIQUE(class_id, version) |
| `meetings` | `id UUID PK`, `class_id FK`, minggu, topik, tujuan; UNIQUE(class_id, week) |
| `grades` | `id UUID PK`, `meeting_id FK`, `member_id FK`, nilai CHECK 0–100; UNIQUE(meeting_id, member_id) |
| `reflections` | `id UUID PK`, `meeting_id FK`, `member_id FK`, isi, skala CHECK 1–5, versi; UNIQUE(meeting_id, member_id) |
| `teacher_notes` | `id UUID PK`, `meeting_id FK UNIQUE`, `author_id FK`, isi, versi |
| `ai_settings` | `id UUID PK`, `user_id FK`, provider, model, ciphertext, versi kunci; UNIQUE(user_id, provider) |
| `analyses` | `id UUID PK`, `meeting_id FK`, `requested_by FK`, provider/model, status, input snapshot/hash, hasil, versi prompt, waktu |
| `recommendations` | `id UUID PK`, `analysis_id FK`, urutan, judul, isi; UNIQUE(analysis_id, position) |
| `action_plans` | `id UUID PK`, `source_meeting_id FK`, `target_meeting_id FK`, `recommendation_id FK NULL`, teks final, status, versi, pembuat |
| `plan_evaluations` | `id UUID PK`, `action_plan_id FK`, `meeting_id FK`, evaluator, hasil, catatan, waktu |

Aturan implementasi yang direkomendasikan:

- Validasi relasi peserta/pertemuan berada dalam kelas yang sama melalui composite foreign key atau constraint trigger; foreign key sederhana saja belum cukup.
- Pastikan sumber dan target tindak lanjut berasal dari kelas yang sama, dan target sesudah sumber. Rekomendasi terpilih harus berasal dari analisis pertemuan sumber. Rencana manual boleh tanpa rekomendasi.
- Simpan analisis baru sebagai rekaman baru. Pertahankan teks rencana yang disetujui, versi perubahan, dan evaluasinya; jangan hanya menunjuk teks rekomendasi yang bisa ditimpa.
- Gunakan transaksi, optimistic locking, indeks pada foreign key dan query pemilik/kelas/waktu, serta waktu UTC. Tambahkan audit perubahan penting dan kebijakan retensi/cadangan.
- Otorisasi wajib di server: dosen pemilik kelas, mahasiswa berstatus disetujui, dan data mahasiswa sendiri. UUID tidak menggantikan pemeriksaan izin.
- Enkripsi API key dengan kunci yang dikelola terpisah dari database dan mendukung rotasi. Jangan simpan token sesi mentah atau key AI di log, Git, maupun respons frontend.
- Demo publik sebaiknya memiliki ruang data per pengunjung, batas penggunaan AI, dan jadwal pembersihan; akun demo bersama saat ini bukan isolasi antar pengunjung.

## Struktur proyek

```text
public/
  index.html                 HTML dan urutan pemuatan script
  assets/                    Logo UNESA dan ikon SVG SiTAKAR
  css/style.css              Desain responsif dan aksesibilitas
  js/
    app.js                   State, layout, navigasi
    auth.js                  Login dan sesi
    classes.js, members.js   Kelas, RPS dan keanggotaan
    views.js, events.js      Tampilan dan interaksi pembelajaran
    ai.js, rps-ai.js         Pengaturan/analisis AI dan bantuan RPS
    csv.js, bootstrap.js     Impor nilai dan inisialisasi
src/server/
  index.cjs, server.cjs       Entry point, HTTP, sesi dan routing
  auth.cjs, google-auth.cjs   Identitas dan Google SSO
  schema.cjs, storage.cjs     Migrasi, SQLite dan akses data
  ai.cjs, ai-settings.cjs     Adaptor AI dan enkripsi kredensial
  rps.cjs, rps-ai.cjs         Ekstraksi dan pengisian RPS
  demo.cjs, demo-scenario.cjs Akun dan skenario demo
  validation.cjs             Validasi input
scripts/                     Pemeriksaan sintaks dan seed demo
tests/                       Pengujian perilaku/integrasi
docs/                        Model data, SSO, deployment
.env.example                 Contoh konfigurasi tanpa secret
.local/                      Data runtime privat; diabaikan Git
```

Frontend menggunakan JavaScript tanpa bundler. Script `defer` dimuat berurutan, dengan bootstrap terakhir. Backend memakai HTTP Node.js, `node:sqlite`, `pdf-parse`, dan `google-auth-library`.

Adapter cloud: `api/index.js`, `src/server/cloud-handler.cjs`, `src/server/cloud-store.cjs`, dan `vercel.json`. Penyimpanan snapshot ini khusus demo kecil; rekomendasi PostgreSQL di atas tetap merupakan target versi institusi.

## Pemeriksaan

```powershell
npm run check
npm test
```

Pengujian menggunakan database terisolasi dan penyedia AI tiruan. Cakupan meliputi identitas, otorisasi lintas akun, privasi mahasiswa, keanggotaan, konflik versi, cadangan, PDF, SSO/demo, dan pengaturan AI. Pengujian ini tidak membuktikan kredensial Google atau model AI nyata tersedia pada akun tertentu.

## Batas penggunaan dan cadangan

- Pada mode lokal, restart server menghapus sesi login memori; data SQLite dan pengaturan AI tetap tersimpan.
- API key terenkripsi AES-256-GCM, dengan kunci lokal `.local/ai-settings.sqlite.key`. Cadangkan database pengaturan beserta kuncinya secara privat. Enkripsi tidak melindungi dari pihak yang dapat membaca keduanya.
- Ekspor kelas tidak mencakup akun, kredensial, atau hak akses. Refleksi hasil impor menjadi arsip tanpa akun; impor tidak memberikan otorisasi berdasarkan identitas dalam berkas. Batas impor JSON 64 MB.
- Untuk cadangan instalasi penuh, gunakan snapshot SQLite konsisten; jangan menyalin hanya file utama saat WAL aktif.
- Teks refleksi bebas dapat memuat informasi pribadi walau nama/NIM terstruktur tidak dikirim dalam analisis. Dosen tetap meninjau data dan hasil AI. Ambang nilai 75 merupakan contoh, bukan kebijakan UNESA.
- Pengaturan ukuran huruf tersimpan pada browser/perangkat. Data aplikasi lokal belum disinkronkan ke cloud. Demo Vercel memiliki database cloud terpisah.

Dokumentasi lanjutan: [model data](docs/data-model.md) · [Google SSO](docs/google-sso.md) · [persiapan Vercel](docs/deployment.md).
