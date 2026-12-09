# Login demo dan Google SSO UNESA

## Demo sekarang

Halaman masuk menyediakan **Demo dosen** dan **Demo mahasiswa**, tanpa kata sandi. Kedua akun mengakses kelas contoh yang sama. Mahasiswa demo sudah menjadi peserta; nilai, refleksi, dan catatan awal disediakan untuk mencoba alur.

Data berada di `.local/demo.sqlite`, terpisah dari `.local/sitakar.sqlite`. Demo tidak mengambil kepemilikan kelas lama dan tidak mengakses akun asli. Perubahan demo dapat dilihat pengunjung demo lain. Jangan gunakan data pribadi di mode ini. Pengaturan AI disimpan terenkripsi per akun dosen pada server, termasuk di mode demo. Semua pengunjung yang memakai akun demo dosen yang sama berbagi pengaturan tersebut; jangan gunakan kredensial bersama tanpa pembatasan pada deployment publik.

## Aktivasi Google

1. Pengelola Google Workspace/Google Cloud UNESA menyiapkan OAuth Client bertipe **Web application** dengan scope `openid email profile` dan kebijakan akses organisasi yang sesuai.
2. Daftarkan redirect URI persis `http://127.0.0.1:4173/api/auth/google/callback` untuk instalasi lokal ini.
3. Salin `.env.example` menjadi `.env`. Isi `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET`. Jangan memasukkan secret ke JavaScript frontend atau repositori.
4. Jalankan ulang `npm start`. Tombol **Masuk dengan Google** menjadi aktif. Tidak ada pilihan peran atau formulir kata sandi; login/pendaftaran lokal selalu dinonaktifkan pada aplikasi utama. Demo tetap tersedia sampai `SITAKAR_DEMO_ENABLED=false`.
5. Gunakan alamat `127.0.0.1` yang sama saat mulai login agar cookie callback cocok. Deployment publik memerlukan alamat HTTPS, redirect URI dan konfigurasi host/cookie/deployment yang sesuai; server saat ini khusus lokal.

Kerja sama UNESA dengan Google tidak otomatis memberi aplikasi ini OAuth Client ID/Secret. Kredensial harus dibuat/disediakan pengelola proyek untuk SiTAKAR. Integrasi telah disiapkan, tetapi login nyata baru dapat diuji setelah konfigurasi tersebut tersedia.

## Aturan identitas

- Email terverifikasi `NIM@mhs.unesa.ac.id`: mahasiswa; bagian NIM harus angka, disimpan sebagai string agar nol awal tetap ada.
- Email terverifikasi `nama@unesa.ac.id`: dosen.
- Domain lain, akun Gmail pribadi, email belum terverifikasi, atau akun tanpa klaim Google Workspace UNESA ditolak.
- Role tidak diterima dari pilihan pengguna. Token diperiksa memakai pustaka resmi `google-auth-library` (tanda tangan, issuer, audience, masa berlaku), ditambah validasi nonce, email, serta domain Workspace di server.
- Alur authorization code memakai state sekali pakai, nonce, dan PKCE. Cookie SameSite=Lax memungkinkan callback Google; mutasi tetap memerlukan header aplikasi dan pemeriksaan origin. State kedaluwarsa setelah 10 menit.
- Identitas Google dihubungkan memakai `sub` Google pada tabel `google_identities`, dengan user ID internal tetap. Email bukan primary key.
- Akun lokal yang memakai email/NIM sama tidak otomatis ditautkan. Pengelola perlu memverifikasi migrasi akun agar akun yang dibuat tanpa verifikasi email tidak mengambil identitas SSO.
- Dosen Google pertama mengambil kelas lama yang belum memiliki pemilik jika belum ada dosen asli. Akun demo tidak dihitung karena berada di database lain.

Referensi: [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect).

