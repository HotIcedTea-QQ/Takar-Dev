# Persiapan deployment Vercel

## Status repositori

Versi ini berjalan lokal dengan `npm start`. Belum ada adapter Vercel Functions atau migrasi database cloud. Mengimpor repo saja belum membuat login, kelas, PDF, dan AI berfungsi secara online. Mengunggah folder `public` saja hanya menerbitkan frontend yang tetap membutuhkan `/api`.

SQLite dalam `.local`, file kunci enkripsi, dan sesi dalam memori tidak dapat diasumsikan persisten/bersama pada Vercel Functions. Filesystem Functions bersifat read-only dengan ruang sementara; ruang sementara bukan database tahan lama. [Referensi runtime Vercel](https://vercel.com/docs/functions/runtimes).

## Pekerjaan sebelum deployment penuh

1. Pilih database relasional cloud dan object storage privat; migrasikan skema dan akses data. Rekomendasi target ada di README, belum berupa migrasi siap jalan.
2. Adaptasikan routing HTTP menjadi handler Functions, sambil mempertahankan pemeriksaan sesi, kepemilikan kelas, dan validasi input.
3. Pindahkan sesi dan state OAuth/PKCE dari memori ke penyimpanan bersama dengan masa berlaku.
4. Pindahkan PDF ke object storage dan sesuaikan alur upload dengan batas request platform. Batas PDF lokal 8 MB tidak menjamin request upload yang sama dapat dipakai di cloud.
5. Pindahkan kunci enkripsi utama ke secret server; konfigurasi origin HTTPS, cookie Secure, dan redirect Google sesuai domain deployment.
6. Isolasi demo per pengunjung atau batasi demo bersama dengan jelas. Terapkan batas biaya/permintaan AI sebelum menyediakan kredensial bersama.
7. Tambahkan konfigurasi runtime/routing/build Vercel yang sesuai adapter. Jalankan pengujian pada database cloud terpisah.

Variabel sekarang: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `SITAKAR_DEMO_ENABLED`. Variabel database cloud, storage, dan kunci enkripsi perlu ditambahkan pada implementasi migrasi; sekadar menambahkan `DATABASE_URL` sekarang tidak mengubah SQLite menjadi cloud.

## Panduan menghubungkan GitHub ke Vercel

Langkah berikut digunakan **setelah penyesuaian di atas selesai**:

1. Masuk ke [Vercel](https://vercel.com/new) dengan akun yang memiliki akses GitHub.
2. Buat project baru, hubungkan GitHub, lalu import `HotIcedTea-QQ/Takar-Dev`. Jika repo tidak terlihat, berikan integrasi Vercel akses ke repo tersebut.
3. Gunakan root repositori. Pilih konfigurasi framework/build/output berdasarkan adapter yang sudah dibuat; `npm start` adalah perintah server lokal, bukan build command.
4. Tambahkan environment variables server sesuai implementasi cloud untuk Preview/Production yang diperlukan. Jangan masukkan secret ke variable frontend atau commit Git.
5. Deploy. Setelah domain HTTPS tersedia, daftarkan callback `https://DOMAIN/api/auth/google/callback` pada OAuth Google, perbarui konfigurasi redirect/origin, dan redeploy.
6. Uji demo dosen dan mahasiswa, refresh halaman, simpan kelas, unggah RPS, konfigurasi AI, analisis, tindak lanjut, evaluasi, logout/login, serta akses dari perangkat lain. Periksa data tetap ada setelah redeploy dan akses antar akun tetap terpisah.

Integrasi GitHub dapat membuat deployment dari commit dan preview perubahan. Lihat [panduan resmi Vercel untuk GitHub](https://vercel.com/docs/git/vercel-for-github).

Tidak ada database lokal, PDF pengguna, `.env`, atau API key yang perlu diunggah ke GitHub. Source seed demo menghasilkan data fiktif pada lingkungan baru.
