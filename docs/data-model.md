# Model data SiTAKAR

Schema SQLite versi 2. Migrasi dijalankan dalam satu transaksi oleh `src/server/schema.cjs`. Foreign key aktif di setiap koneksi; migrasi tidak dijalankan ulang setelah versi tersimpan.

| Entitas | Primary key | Relasi dan keunikan |
|---|---|---|
| users | UUID `id` | Email unik tanpa membedakan huruf besar/kecil; NIM mahasiswa unik pada instalasi ini |
| google_identities | Google `subject` (`sub`) | `user_id` → users, unik; identitas SSO tidak bergantung pada email |
| classes | UUID `id` | `owner_id` → users; kode kelas + semester unik per dosen; `join_code` acak unik |
| meetings | UUID `id` | `class_id` → classes; nomor minggu unik per kelas |
| roster | UUID `id` | `class_id` → classes; NIM dan user ID unik per kelas; user ID boleh kosong sebelum diverifikasi |
| enrollments | UUID `id` | `class_id` → classes, `user_id` → users; satu pengajuan per mahasiswa per kelas |
| grades | UUID `id` | `meeting_id` → meetings, `student_id` → roster; satu nilai per peserta per pertemuan |
| reflections | UUID `id` | `meeting_id` → meetings, `user_id` → users; satu refleksi per akun per pertemuan |
| learning | gabungan `class_id, week` | Catatan dosen, analisis, tindak lanjut, dan nomor versi pertemuan |

Kode MK, nama, NIM, email, dan indeks tampilan bukan primary key. Nomor pertemuan hanya unik dalam kelasnya. IDs lama seperti `demo-0` dipertahankan agar referensi dan cadangan tetap valid; data baru memakai UUID dari server.

Identitas kelas dan rencana RPS tetap disimpan sebagai dokumen JSON tervalidasi; identitas pertemuan dan data peserta/nilai/refleksi mempunyai tabel relasional tersendiri. Catatan dan analisis adalah dokumen per pertemuan. Nilai dan refleksi JSON lama tetap tersedia dalam snapshot pra-migrasi; API membaca tabel relasional setelah migrasi.

## Kepemilikan dan akses

- Akun dosen pertama mengklaim kelas lama yang belum memiliki pemilik. Akun dosen berikutnya mulai tanpa kelas. Aplikasi hanya mendengar pada loopback lokal.
- Mahasiswa masuk melalui Google dengan email NIM UNESA, meminta akses dengan kode kelas, lalu menunggu persetujuan dosen. Persetujuan menghubungkan user ID dengan peserta berdasarkan NIM. Mengetahui NIM saja tidak memberi akses ke nilai.
- Server memperoleh user dari sesi, bukan dari role atau user ID kiriman browser. Semua endpoint kelas, PDF, nilai, refleksi, cadangan, RPS, dan AI memeriksa akses.
- Dosen hanya mengelola kelas miliknya. Mahasiswa yang disetujui membaca RPS serta nilai/refleksinya sendiri. Catatan dosen, analisis, nilai dan refleksi mahasiswa lain tidak dikirim ke browser mahasiswa.
- Dosen tidak dapat mengganti refleksi mahasiswa melalui penyimpanan state. Pengiriman refleksi mahasiswa menetapkan ID penulis dan waktu di server. Pembaruan mempertahankan ID refleksi.
- Impor ulang CSV dengan NIM yang sama mempertahankan ID peserta dan ID nilai yang masih ada. Menghapus baris nilai lalu menambahkannya lagi membuat rekaman nilai baru.
- Versi pertemuan mencegah penyimpanan dari tab lama menimpa pembaruan yang lebih baru. Muat ulang jika muncul konflik versi.

## Validasi

Validasi server mencakup email, panjang kata sandi/nama/NIM, peran, ID, keanggotaan, jumlah mahasiswa 1–200, SKS 1–20, 1–32 nomor pertemuan unik, batas panjang teks, nilai numerik 0–100, NIM duplikat, skala refleksi 1–5, ukuran/penanda PDF, batas halaman PDF, struktur cadangan, ukuran request, provider/model AI, origin, dan header mutasi. HTML formulir membantu pengguna, tetapi bukan batas kepercayaan.

Kata sandi lokal disimpan sebagai hash scrypt dengan salt acak per akun. Sesi acak di memori server berlaku delapan jam, memakai cookie HttpOnly/SameSite Lax agar callback Google dapat diterima, diputar saat login/pendaftaran, dan dihapus saat logout. Mutasi tetap memerlukan header aplikasi serta origin yang diizinkan. Percobaan login gagal dibatasi per alamat jaringan. API key AI tersimpan terenkripsi AES-256-GCM per akun dosen dalam .local/ai-settings.sqlite; kunci enkripsi berada pada .local/ai-settings.sqlite.key. Pengaturan dimuat kembali setelah login dan tidak disertakan dalam cadangan kelas atau respons browser. Akun demo dosen berbagi pengaturan AI yang sama. Sesi login tetap berada di memori server.

Mode demo memakai database `.local/demo.sqlite` terpisah. Login demo tidak mengklaim kelas asli yang belum dimiliki. Lihat [Google SSO dan demo](google-sso.md) untuk konfigurasi OAuth dan pemetaan domain UNESA.

## Migrasi dan cadangan

Snapshot sebelum perubahan ini: `.local/before-multiuser-20261204.sqlite`. Migrasi mempertahankan ID kelas, PDF, metadata, catatan, analisis, tindak lanjut, dan versi pertemuan. Data lama mendapatkan ID baru untuk entitas yang sebelumnya tidak memiliki ID.

Refleksi lama tanpa penulis tetap disimpan dengan `user_id = NULL` dan label “Refleksi lama (belum terhubung)”. Tidak ada pencocokan nama tebakan ke akun baru.

Ekspor JSON hanya mengambil kelas milik dosen aktif. Pemulihan bersifat transaksional. Kelas milik sendiri dengan ID yang sama dilewati; konflik ID dengan pemilik lain menggunakan ID kelas baru. Kode/semester yang duplikat pada pemilik yang sama tetap ditolak. Akun, kata sandi, keanggotaan, dan identitas penulis dari cadangan tidak diimpor sebagai otorisasi; refleksi dipulihkan sebagai arsip tanpa akun.

Untuk pemulihan seluruh instalasi (termasuk akun/keanggotaan), gunakan snapshot SQLite yang konsisten ketika server dihentikan, atau SQLite backup/VACUUM INTO. Jangan menyalin hanya file utama ketika WAL aktif.

