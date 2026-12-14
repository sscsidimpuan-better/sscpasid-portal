// =====================================================================
// TOMBOL KEMBALI (BACK) HP
// =====================================================================
// Portal hanya satu halaman, jadi tanpa berkas ini tombol Back membuat browser KELUAR dari portal dan
// menampilkan halaman kosong. Di sini tombol Back ditangani di dalam portal, seperti aplikasi:
//   pop-up terbuka         -> pop-up ditutup
//   daftar nomor soal / menu samping terbuka -> ditutup
//   sedang ujian           -> konfirmasi "Kembali ke menu?" (waktu tetap berjalan)
//   daftar sub-tes         -> kembali ke daftar kategori ujian
//   tab lain               -> kembali ke Beranda
//   Beranda / login        -> tetap di portal, muncul keterangan singkat
//
// Caranya: beberapa "langkah kembali" (history entry) disiapkan di atas halaman. Setiap Back memakai satu
// langkah dan memicu popstate. Chrome & Safari mengabaikan langkah yang dibuat tanpa sentuhan pengguna,
// jadi langkah hanya diisi ulang saat siswa menyentuh/klik/mengetik (bukan otomatis saat halaman dibuka).
//
// Berkas ini memakai fungsi di script.js, jadi dimuat SETELAH script.js.
(function () {
  'use strict';
  if (window.top !== window || !window.history || typeof history.pushState !== 'function') return;

  var JUMLAH_LANGKAH = 3;   // Back beruntun tanpa menyentuh layar yang masih ditangani portal

  function kedalaman() {
    var s = history.state;
    return (s && typeof s.sscKembali === 'number') ? s.sscKembali : 0;
  }

  function isiLangkah() {
    for (var i = kedalaman() + 1; i <= JUMLAH_LANGKAH; i++) {
      try { history.pushState({ sscKembali: i }, '', location.href); } catch (e) { return; }
    }
  }

  // Hanya peristiwa yang dihitung browser sebagai tindakan pengguna
  ['click', 'touchend', 'pointerup', 'keydown'].forEach(function (jenis) {
    document.addEventListener(jenis, function () {
      if (kedalaman() < JUMLAH_LANGKAH) isiLangkah();
    }, true);
  });

  // ---- keterangan singkat di bawah layar ----
  var gaya = document.createElement('style');
  gaya.textContent =
    '.ssc-toast{position:fixed;left:50%;bottom:calc(1.25rem + env(safe-area-inset-bottom,0px));z-index:2000;' +
    'max-width:calc(100% - 2rem);padding:.55rem 1rem;border-radius:999px;background:#004030;color:#fff;' +
    'font-size:.85rem;font-weight:600;text-align:center;box-shadow:0 4px 14px rgba(0,0,0,.2);pointer-events:none;' +
    'opacity:0;transform:translate(-50%,10px);transition:opacity .2s,transform .2s}' +
    '.ssc-toast.tampil{opacity:1;transform:translate(-50%,0)}';
  document.head.appendChild(gaya);
  var toast = null, timerToast = null;
  function tampilToast(pesan) {
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'ssc-toast';
      toast.setAttribute('role', 'status');
      document.body.appendChild(toast);
    }
    toast.textContent = pesan;
    toast.classList.add('tampil');
    clearTimeout(timerToast);
    timerToast = setTimeout(function () { toast.classList.remove('tampil'); }, 2500);
  }

  function terlihat(id) {
    var el = document.getElementById(id);
    return !!el && !el.classList.contains('d-none');
  }

  function tanganiKembali() {
    // 1. Pop-up (modal) yang paling atas
    var modal = Array.prototype.slice.call(document.querySelectorAll('.modal.show')).pop();
    if (modal) {
      if (modal.id !== 'modalMemuat') tutupModal(modal.id);   // "Memuat..." tidak ditutup: proses sedang berjalan
      return;
    }
    // 2. Daftar nomor soal (panel bawah di HP)
    var panel = document.getElementById('panel-nomor');
    if (panel && panel.classList.contains('show')) { tutupPanelNomor(); return; }
    // 3. Menu samping di HP
    var menu = document.getElementById('sidebarMenu');
    if (menu && menu.classList.contains('show') && window.bootstrap) {
      bootstrap.Collapse.getOrCreateInstance(menu).hide();
      return;
    }
    // 4. Layar ujian
    if (terlihat('exam-screen')) {
      if (terlihat('exam-loading-overlay')) return;                    // soal dimuat / jawaban sedang dikirim
      if (typeof ujianBerjalan === 'function' && ujianBerjalan()) kembaliKeMenuUtamaDariUjian();
      return;
    }
    // 5. Aplikasi
    if (terlihat('main-application')) {
      var aktif = document.querySelector('#main-application .section.active');
      var tab = aktif ? aktif.id : 'dashboard';
      if (tab === 'pilih-ujian' && kategoriAktif) { kembaliKeMenuUjian(); return; }
      if (tab !== 'dashboard') { switchTab('dashboard', document.getElementById('nav-dashboard')); return; }
      tampilToast('Sudah di Beranda. Untuk keluar akun, buka menu lalu pilih Keluar.');
      return;
    }
    // 6. Halaman login
    tampilToast('Sudah di halaman login portal.');
  }

  window.addEventListener('popstate', function () {
    try { tanganiKembali(); } catch (e) { console.warn('Tombol kembali:', e); }
  });
})();
