# Portal Siswa SSC Padangsidimpuan (GitHub Pages)

Halaman siswa dibuka langsung dari GitHub Pages, tanpa iframe Google. Apps Script tetap menjadi server data:
spreadsheet, penilaian, pemicu otomatis, dan semua fungsi admin tidak berubah.

Yang didapat dibanding link `script.google.com/.../exec`:

- Tidak ada lagi tampilan terpotong karena iframe, dan tidak ada bingkai atau tulisan dari Google di halaman.
- Alamat lebih rapi (`namaanda.github.io/portal-ssc`, atau domain sendiri) dengan ikon dan judul sendiri.
  Saat dibagikan di WhatsApp, pratinjau link menampilkan judul dan keterangan portal.
- Penahan layar HP (Wake Lock) bisa bekerja di browser yang mendukungnya, karena halaman tidak lagi berada di dalam iframe.
- Satu alamat untuk semua grup, walaupun memakai server tambahan.

## Isi folder

| File | Fungsi |
|---|---|
| `index.html` | Kerangka halaman (index.html Apps Script, ditambah logo, ikon, dan pemanggilan file di bawah) |
| `logo-ssc.png` | Figur manusia logo SSC, tampil di kotak login dan bilah atas |
| `style.css` | Gaya tampilan (isi style.html) |
| `script.js` | Logika halaman (isi script.html, tidak diubah) |
| `api.js` | Penghubung ke server Apps Script, pengganti `google.script.run` |
| `navigasi.js` | Tombol Back HP ditangani di dalam portal (menutup pop-up, kembali ke menu), tidak keluar ke layar kosong |
| `config.js` | Alamat server dan nomor versi, **satu-satunya file yang perlu diubah** |
| `manifest.webmanifest`, `*.png` | Ikon portal (figur manusia logo SSC) di tab browser dan saat portal ditambahkan ke layar utama HP |

`code.gs` **tidak** ikut diunggah ke GitHub; file itu tetap di Apps Script.

## Langkah pemasangan

### 1. Perbarui Apps Script
1. Ganti isi `code.gs` dengan versi 2026.12.14-2 (sudah berisi `doPost` untuk halaman GitHub).
2. **Deploy > Kelola deployment >** ikon pensil **> Versi: Versi baru > Deploy.**
   Dengan cara ini alamat `/exec` tetap sama. Jangan membuat deployment baru, karena alamatnya akan berubah.
3. Pastikan pengaturan deployment tetap **Execute as: Me** dan **Who has access: Anyone**.

### 2. Buat repositori GitHub
1. Masuk ke github.com, lalu **New repository**. Beri nama, misalnya `portal-ssc`, pilih **Public**.
   (GitHub Pages gratis hanya untuk repositori Public. Tidak ada data siswa di file-file ini.)
2. Di repositori itu: **Add file > Upload files**, seret semua file di folder ini, lalu **Commit changes**.
3. **Settings > Pages > Build and deployment**: Source **Deploy from a branch**, Branch **main**, folder **/ (root)**, lalu **Save**.
4. Tunggu 1–2 menit. Alamat portal tampil di halaman yang sama, misalnya `https://namaanda.github.io/portal-ssc/`.

### 3. Uji sebelum dibagikan
1. Buka alamat portal di HP, login dengan akun uji, buka Menu Ujian, kerjakan ujian uji sampai selesai.
2. Periksa baris baru di `simpan_jawaban` dan `nilai_peserta`.
3. Di layar ujian, tanda di kepala ujian seharusnya **"Layar terjaga"** (bukan "mode cadangan").

### 4. Alihkan link lama (opsional)
Di `code.gs` isi `KONFIG.ALAMAT_WEB` dengan alamat portal GitHub, lalu deploy versi baru seperti langkah 1.
Siswa yang membuka link lama akan melihat tombol **Buka Portal** ke alamat baru.

## Memperbarui halaman
1. Ubah file di GitHub (ikon pensil pada file, atau unggah ulang).
2. Naikkan angka versi di `config.js` (`VERSI_WEB`) **dan** di semua `?v=` pada `index.html`, supaya HP siswa
   tidak memakai file lama dari cache. GitHub Pages menyimpan cache sekitar 10 menit.
3. Perubahan `script.html`/`style.html`/`index.html` di Apps Script tidak otomatis ikut ke GitHub; salin
   perubahannya ke `script.js`/`style.css`/`index.html` di sini.

## Server tambahan
1. Siapkan server tambahan seperti panduan sebelumnya (salinan `code.gs` di akun lain, `ID_SPREADSHEET` diisi).
2. Isi `HANYA_GRUP` di **setiap** server, termasuk server utama, sehingga setiap grup hanya dilayani satu server.
3. Tulis semua alamat `/exec` di `config.js`:
   ```js
   SERVER_API: [
     'https://script.google.com/macros/s/AKfy...utama.../exec',
     'https://script.google.com/macros/s/AKfy...tambahan.../exec'
   ],
   ```
Siswa cukup memakai satu alamat portal; saat login, halaman mencoba server pertama dan pindah otomatis ke
server berikutnya jika grup siswa itu dilayani server lain.

## Domain sendiri (opsional)
Di **Settings > Pages > Custom domain** isi misalnya `portal.namasekolah.sch.id`, lalu tambahkan data DNS
sesuai petunjuk GitHub di pengelola domain. Centang **Enforce HTTPS** setelah aktif.
Domain sendiri juga memisahkan portal dari proyek GitHub Pages lain milik akun yang sama.
