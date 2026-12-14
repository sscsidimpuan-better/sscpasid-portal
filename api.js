// =====================================================================
// PENGHUBUNG KE SERVER APPS SCRIPT
// =====================================================================
// Di Apps Script, halaman memanggil server dengan google.script.run. Di GitHub Pages fasilitas itu tidak ada,
// jadi berkas ini membuat google.script.run versi pengganti yang mengirim permintaan ke doPost di code.gs.
// script.js tidak perlu diubah: tetap menulis google.script.run.withSuccessHandler(...).namaFungsi(...).
//
// Permintaan dikirim sebagai text/plain agar browser tidak mengirim pemeriksaan CORS (OPTIONS) yang tidak
// dilayani Apps Script. Token sesi dikirim di isi permintaan, bukan cookie, sehingga tidak terganggu oleh
// akun Google yang sedang login di browser siswa.
(function () {
  'use strict';

  var cfg = window.KONFIG_WEB || {};
  var SERVER = (cfg.SERVER_API || []).filter(function (x) { return x && String(x).indexOf('/exec') > 0; });
  var BATAS_TUNGGU_MS = cfg.BATAS_TUNGGU_MS || 60000;
  var KUNCI_SERVER = 'ssc_server';

  // Fungsi server yang dipakai halaman siswa (sama dengan daftar izin di doPost code.gs)
  var FUNGSI = ['prosesLogin', 'getDataBeranda', 'getDaftarUjian', 'mulaiUjian', 'simpanJawaban',
                'selesaikanUjian', 'eksekusiKunciAkunCurang', 'getRekapHasilSiswa', 'getDetailJawaban'];

  var cadangan = {};
  function ambil(k) { try { var v = window.sessionStorage.getItem(k); return v === null ? (cadangan[k] || null) : v; } catch (e) { return cadangan[k] || null; } }
  function simpan(k, v) { cadangan[k] = v; try { window.sessionStorage.setItem(k, v); } catch (e) {} }

  function indeksServer() {
    var i = parseInt(ambil(KUNCI_SERVER) || '0', 10);
    return (i >= 0 && i < SERVER.length) ? i : 0;
  }

  function kirim(url, fn, args) {
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, BATAS_TUNGGU_MS) : null;
    var selesai = function () { if (timer) clearTimeout(timer); };
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ fn: fn, args: args }),
      redirect: 'follow',
      cache: 'no-store',
      credentials: 'omit',
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      if (!res.ok) throw new Error('Server membalas kode ' + res.status + '.');
      return res.text();
    }).then(function (teks) {
      selesai();
      try { return JSON.parse(teks); }
      catch (e) { throw new Error('Balasan server tidak terbaca (server sibuk atau sedang diperbarui).'); }
    }, function (err) {
      selesai();
      if (err && err.name === 'AbortError') throw new Error('Server terlalu lama menjawab.');
      throw err;
    });
  }

  function panggil(fn, args) {
    if (!SERVER.length) return Promise.reject(new Error('Alamat server belum diisi di config.js.'));
    if (fn !== 'prosesLogin') return kirim(SERVER[indeksServer()], fn, args);
    // Login: coba server satu per satu sampai bertemu server yang melayani grup siswa ini
    var i = 0;
    var coba = function () {
      return kirim(SERVER[i], fn, args).then(function (res) {
        if (res && res.kode === 'SERVER_LAIN' && i < SERVER.length - 1) { i++; return coba(); }
        if (res && res.status === 'success') simpan(KUNCI_SERVER, String(i));
        return res;
      });
    };
    return coba();
  }

  function buatRunner(saatBerhasil, saatGagal) {
    var r = {
      withSuccessHandler: function (f) { return buatRunner(f, saatGagal); },
      withFailureHandler: function (f) { return buatRunner(saatBerhasil, f); },
      withUserObject: function () { return r; }
    };
    FUNGSI.forEach(function (nama) {
      r[nama] = function () {
        var args = Array.prototype.slice.call(arguments);
        panggil(nama, args).then(
          function (res) { if (saatBerhasil) saatBerhasil(res); },
          function (err) { if (saatGagal) saatGagal(err instanceof Error ? err : new Error(String(err))); }
        );
      };
    });
    return r;
  }

  window.google = window.google || {};
  window.google.script = window.google.script || {};
  Object.defineProperty(window.google.script, 'run', {
    configurable: true,
    get: function () { return buatRunner(null, null); }
  });

  document.addEventListener('DOMContentLoaded', function () {
    var el = document.getElementById('versi-web');
    if (el) el.textContent = cfg.VERSI_WEB || '';
  });
})();
