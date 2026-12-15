// =====================================================================
// PENGATURAN HALAMAN PORTAL (GitHub Pages)
// =====================================================================
window.KONFIG_WEB = {
  // Alamat web app Apps Script: Deploy > Kelola deployment > URL web app (berakhiran /exec).
  // Jika memakai server tambahan, tulis semua alamatnya. Saat login, siswa otomatis diarahkan
  // ke server yang melayani grupnya (diatur dengan HANYA_GRUP di code.gs masing-masing server).
  SERVER_API: [
    'https://script.google.com/macros/s/AKfycbyBjpnBF8GX6A1vfpWe1FFUSZSOHuaIxs1auDDAkqZD3Z8tNh2c61ingzCazXm1k6VMOA/exec'
  ],

  // Alamat web app Apps Script LAMAN ADMIN (proyek terpisah berisi Kode.gs admin), berakhiran /exec.
  // Dipakai laman admin di folder admin/. Bukan alamat code.gs siswa di atas.
  SERVER_ADMIN: 'https://script.google.com/macros/s/AKfycbwZ5i8S1y4tKgIwPndZohMWHlSkMhPy_RII7ucyuGNPEtgx94d4YYDvfbfA_uJSQHBe/exec',

  // Tampil di bawah halaman login. Samakan dengan angka ?v= di index.html setiap kali file diperbarui.
  VERSI_WEB: '2026.12.14-4',

  // Batas tunggu satu permintaan ke server (milidetik). Setelah itu dianggap gagal dan dicoba ulang.
  BATAS_TUNGGU_MS: 60000
};
