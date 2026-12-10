# Deployment demo SiTAKAR ke Vercel

Versi ini menyediakan frontend statis dan satu Vercel Function untuk API. Penyimpanan demo menggunakan **Upstash Redis REST**, bukan filesystem Vercel yang sementara. Google SSO tetap tersedia pada instalasi lokal/institusi; deployment Vercel ini khusus akun demo dosen dan mahasiswa.

## 1. Siapkan database cloud

Buat database Redis di [Upstash Console](https://console.upstash.com/), atau melalui integrasi Upstash di Vercel Marketplace. Pilih lokasi dekat region Vercel dan salin REST URL serta REST Token (token baca/tulis, bukan readonly). Aktifkan penyimpanan persisten sesuai konfigurasi layanan; jangan gunakan database sementara yang akan kedaluwarsa.

## 2. Import repositori

1. Buka [New Project Vercel](https://vercel.com/new), hubungkan GitHub, dan import `HotIcedTea-QQ/Takar-Dev`.
2. Root Directory: akar repositori. Framework Preset: **Other**. Node.js: **24.x**.
3. `vercel.json` sudah menetapkan Install Command `npm ci`, Build Command `npm run check`, dan Output Directory `public`. Jangan menggantinya dengan `npm start`.
4. Tambahkan environment variables berikut sebelum Deploy.

| Variable | Isi |
| --- | --- |
| `UPSTASH_REDIS_REST_URL` | HTTPS REST URL database Upstash |
| `UPSTASH_REDIS_REST_TOKEN` | REST token baca/tulis database tersebut |
| `SITAKAR_CLOUD_SECRET` | Rahasia acak 32 byte dalam 64 karakter hex |
| `SITAKAR_CLOUD_NAMESPACE` | `sitakar-demo-production` untuk Production; gunakan nama berbeda untuk Preview |
| `SITAKAR_ALLOWED_HOSTS` | Opsional: domain tambahan tanpa `https://`, dipisahkan koma. Domain deployment dan production Vercel dikenali otomatis |

Buat secret di terminal lokal:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Simpan output hanya di environment variable Vercel dan cadangan privat. Gunakan secret yang sama pada redeploy untuk membaca data lama. Mengganti secret tanpa migrasi membuat snapshot lama tidak dapat didekripsi. Jangan commit `.env`, token, atau secret. Tidak perlu memasukkan API key Gemini/OpenAI sebagai environment variable.

5. Klik **Deploy**. Jika sebelumnya sudah deploy, tambahkan variables melalui Project Settings → Environment Variables, lalu **Redeploy**.
6. Buka URL HTTPS hasil deployment dan pilih **Demo dosen**.

Integrasi GitHub dapat menerbitkan commit berikutnya secara otomatis. [Panduan resmi Vercel](https://vercel.com/docs/git/vercel-for-github).

## 3. Aktifkan AI sekali untuk semua pengunjung

Pada **Pengaturan**, pilih penyedia → masukkan API key → ambil daftar model → pilih model → tes koneksi dan simpan. Pengaturan tersimpan terenkripsi pada akun demo dosen bersama. Pengunjung berikutnya dapat langsung menjalankan analisis dengan konfigurasi tersebut tanpa memasukkan key lagi. Key tidak dikirim kembali ke browser.

Pengunjung demo dosen juga memiliki hak mengubah/menghapus pengaturan dan data demo. Semua pemakaian analisis menggunakan kuota key bersama. Gunakan batas kuota pada akun penyedia AI sesuai kebutuhan demo. Pengaturan dari database lokal tidak diunggah otomatis; lakukan pengaturan awal ini pada URL Vercel.

## 4. Verifikasi deployment

- Demo dosen → kelas uji coba → analisis → pilih rekomendasi → simpan tindak lanjut.
- Buka browser/incognito lain: konfigurasi AI dan data demo yang tersimpan harus tersedia.
- Demo mahasiswa hanya menerima data miliknya; tidak dapat membuka API pengaturan AI.
- Refresh dan logout/login tidak menghapus data; redeploy dengan database, namespace, dan secret yang sama juga mempertahankannya.
- Uji PDF kecil, cadangan, dan evaluasi pertemuan berikutnya.

## Arsitektur demo dan batasnya

```mermaid
flowchart LR
    B[Browser] --> S[Frontend statis Vercel]
    B --> F[Vercel Function]
    F --> R[Snapshot terenkripsi di Upstash Redis]
    F --> T[SQLite sementara untuk satu request]
    F --> AI[Gemini atau OpenAI]
```

Adapter mengambil snapshot cloud, memproses request dengan model SQLite yang sudah diuji, menutup database untuk checkpoint, lalu menyimpan snapshot kembali **sebelum** mengirim respons sukses. Snapshot mencakup data demo, sesi login dan pengaturan AI; terenkripsi AES-256-GCM dan dikompresi. File sementara dihapus setelah request. Snapshot tidak diberi TTL; sesi login tetap kedaluwarsa delapan jam.

Lock Redis menserialisasi akses ruang demo bersama. Commit memeriksa pemilik lock secara atomik sehingga request lama tidak dapat menimpa state terbaru. Jika demo sedang sibuk (misalnya analisis AI), request lain dapat menerima pesan coba lagi. Ini adapter untuk uji coba kecil, bukan arsitektur trafik kampus berskala besar.

- PDF cloud maksimal **1 MB**, payload request maksimal **3 MB**, respons maksimal **4 MB**. Snapshot terenkripsi maksimal 4 juta karakter. Batas lokal tetap lebih besar.
- Penyimpanan mengikuti kapasitas/kuota Upstash; kegagalan simpan ditampilkan sebagai gagal, tanpa berpura-pura sukses atau beralih ke penyimpanan sementara.
- API berjalan maksimum 120 detik. Analisis memakai timeout penyedia yang sudah ada.
- Deployment hanya mengaktifkan login demo; menambahkan Google credentials tidak membuka SSO pada adapter ini. Untuk pengguna institusi, gunakan migrasi PostgreSQL, sesi bersama, dan object storage yang direkomendasikan di README.
- Gunakan namespace/database berbeda untuk Preview dan Production agar preview tidak mengubah data demo utama.

Referensi: [Node.js runtime Vercel](https://vercel.com/docs/functions/runtimes/node-js), [batas Functions](https://vercel.com/docs/functions/limitations), [Upstash Redis REST API](https://upstash.com/docs/redis/features/restapi).

## Mengatasi masalah

| Gejala | Pemeriksaan |
| --- | --- |
| Penyimpanan demo belum siap | Pastikan ketiga variable wajib terisi pada environment deployment yang benar, kemudian redeploy |
| Gagal setelah mengganti secret | Pulihkan secret asli; snapshot lama menggunakan secret tersebut |
| Host tidak diizinkan | Tambahkan custom domain pada `SITAKAR_ALLOWED_HOSTS` tanpa protokol/path, lalu redeploy |
| Demo sedang memproses permintaan lain | Tunggu proses sebelumnya selesai dan ulangi; lock dari proses terputus habis otomatis setelah 180 detik |
| Pengaturan AI kosong | Pastikan membuka deployment/database/namespace yang sama; konfigurasi lokal tidak ikut deployment |
| PDF/ekspor terlalu besar | Gunakan berkas lebih kecil; adapter demo tidak memakai object storage |
