/* =========================================================================
 *  LAMAN ADMIN CBT SSC Padangsidimpuan (GitHub Pages, folder admin/)
 *  Memanggil server Apps Script admin (SERVER_ADMIN di ../config.js) lewat POST teks JSON,
 *  sama seperti api.js memanggil code.gs. Gaya mengikuti portal siswa (Bootstrap + ../style.css).
 * ========================================================================= */
const VERSI_LAMAN = 'admin-2026.12.15-6';
'use strict';

/* =========================================================================
 *  1. Keadaan & alat bantu
 * ========================================================================= */
const S = {
  data: null, tab: 'jadwal', dimuat: '',
  fJ: { keadaan: 'semua', cari: '', kelas: '' }, batasSelesai: 20,
  token: '', admin: '', peran: 'Admin',
  fP: { cari: '', kelas: '', grup: '', ganda: false }, batasP: 100, pin: false,
  bank: null, fS: { cari: '', kelas: '' }, pk: null, isiPk: null, fSl: 'semua',
  st: { akun: null, aktif: null, data: null, f: 'semua', cari: '', timer: null, dimuat: '' },
  hs: { daftar: null, aktif: null, data: null, cari: '', cariS: '', fKelas: '', fGrup: '' },
};
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const kunci = v => String(v == null ? '' : v).trim().toLowerCase().replace(/\s+/g, ' ');
const urut = (a, b) => String(a).localeCompare(String(b), 'id', { numeric: true, sensitivity: 'base' });
const angkaId = n => (n === '' || n == null) ? '' : String(n).replace('.', ',');
const jamT = hm => hm ? hm.replace(':', '.') : '';
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const BULAN_P = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const HARI_P = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', "Jum'at", 'Sabtu'];

function bagiTgl(ymd) { const p = ymd.split('-').map(Number); return { y: p[0], m: p[1], d: p[2], w: new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay() }; }
function hariIni() { return S.data ? S.data.sekarang.slice(0, 10) : ''; }
function selisihHari(a, b) { const x = bagiTgl(a), y = bagiTgl(b); return Math.round((Date.UTC(y.y, y.m - 1, y.d) - Date.UTC(x.y, x.m - 1, x.d)) / 86400000); }
function tglPendek(ymd) { const t = bagiTgl(ymd); let s = HARI[t.w] + ', ' + t.d + ' ' + BULAN[t.m - 1]; if (String(t.y) !== hariIni().slice(0, 4)) s += ' ' + t.y; return s; }
function tglRel(ymd) { const d = selisihHari(hariIni(), ymd); return d === 0 ? 'Hari ini' : d === 1 ? 'Besok' : d === -1 ? 'Kemarin' : tglPendek(ymd); }
function tglPanjang(ymd) { const t = bagiTgl(ymd); return HARI_P[t.w] + ', ' + t.d + ' ' + BULAN_P[t.m - 1] + ' ' + t.y; }
function menitDari(s) { const m = s.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60000 : NaN; }
function lama(menit) {
  menit = Math.max(0, Math.round(menit));
  if (menit < 60) return menit + ' menit';
  if (menit < 48 * 60) { const j = Math.floor(menit / 60), m = menit % 60; return j + ' jam' + (m ? ' ' + m + ' menit' : ''); }
  return Math.round(menit / 1440) + ' hari';
}
function teksGrup(g) { return (!g || kunci(g) === 'all' || kunci(g) === 'semua') ? 'Semua grup' : g; }
function teksPaket(p) { return /^paket\b/i.test(p) ? p : 'Paket ' + p; }
function jumlahSoal(paket, kelas, subtes) {
  const k = kunci(paket) + '|' + kunci(kelas) + '|' + kunci(subtes);
  const x = S.data.ref.paket.find(s => kunci(s.paket) + '|' + kunci(s.kelas) + '|' + kunci(s.subtes) === k);
  return x ? x.jumlah : 0;
}
function apakahGabung(kategori, formatNilai) {
  const k = kunci(kategori);
  return !!k && kunci(formatNilai) !== 'irt' && S.data.ref.gabungKategori.some(g => k.includes(kunci(g)));
}

/* Ikon: Bootstrap Icons, sama dengan portal */
const IKON = {
  kalender: 'calendar-event', orang: 'people', soal: 'journal-text', denyut: 'activity', grafik: 'bar-chart',
  cari: 'search', muat: 'arrow-clockwise', tambah: 'plus-lg', unggah: 'upload', unduh: 'download', cetak: 'printer',
  salin: 'files', awas: 'exclamation-triangle', tutup: 'x-lg', hapus: 'trash', daya: 'power', cek: 'check2',
  info: 'info-circle', kiri: 'chevron-left',
};
const ik = n => '<i class="bi bi-' + (IKON[n] || n) + '" aria-hidden="true"></i>';

const NAV = [
  { id: 'jadwal', label: 'Jadwal', judul: 'Jadwal ujian', ikon: 'kalender' },
  { id: 'peserta', label: 'Peserta', judul: 'Peserta', ikon: 'orang' },
  { id: 'soal', label: 'Soal', judul: 'Kelola soal', ikon: 'soal' },
  { id: 'status', label: 'Status', judul: 'Status ujian', ikon: 'denyut' },
  { id: 'hasil', label: 'Hasil', judul: 'Hasil ujian', ikon: 'grafik' },
];

/** Menu yang boleh dibuka: pengajar hanya Kelola soal (server juga menolak menu lain). */
const navAktif = () => S.peran === 'Pengajar' ? NAV.filter(n => n.id === 'soal') : NAV;
function pastikanTabBoleh() { if (!navAktif().some(n => n.id === S.tab)) S.tab = navAktif()[0].id; }

/* =========================================================================
 *  2. Server
 * ========================================================================= */
const KONFIG = window.KONFIG_WEB || {};
const KUNCI_SESI = 'ssc_admin_sesi';

function panggil(nama, arg) {
  const kirimArg = arg === undefined ? null : arg;
  if (window.SERVER_TIRUAN) {   // pratinjau dengan data contoh
    return new Promise((ok, gagal) => setTimeout(() => { try { ok(olahBalasan(window.SERVER_TIRUAN(nama, kirimArg, S.token))); } catch (e) { gagal(e); } }, 300));
  }
  const url = KONFIG.SERVER_ADMIN;
  if (!url || String(url).indexOf('/exec') < 0) {
    return Promise.reject(new Error('Alamat server admin belum diisi. Isi SERVER_ADMIN di config.js dengan URL /exec proyek Apps Script admin.'));
  }
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), KONFIG.BATAS_TUNGGU_MS || 60000) : null;
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // tanpa pemeriksaan CORS, sama seperti api.js
    body: JSON.stringify({ fn: nama, args: [kirimArg], token: S.token }),
    redirect: 'follow', cache: 'no-store', credentials: 'omit', signal: ctrl ? ctrl.signal : undefined,
  }).then(res => {
    if (!res.ok) throw new Error('Server membalas kode ' + res.status + '.');
    return res.text();
  }).then(teks => {
    let r;
    try { r = JSON.parse(teks); } catch (e) { throw new Error('Balasan server tidak terbaca. Pastikan deployment admin memakai Who has access: Anyone dan alamat SERVER_ADMIN benar.'); }
    return olahBalasan(r);
  }, err => {
    if (err && err.name === 'AbortError') throw new Error('Server terlalu lama menjawab. Coba lagi.');
    if (err instanceof TypeError) throw new Error('Tidak bisa menghubungi server admin. Periksa internet dan SERVER_ADMIN di config.js.');
    throw err;
  }).finally(() => { if (timer) clearTimeout(timer); });
}

function olahBalasan(r) {
  if (r && r.sesiHabis) { sesiBerakhir(r.galat); throw new Error(r.galat); }
  if (r && r.galat) throw new Error(r.galat);
  return r ? r.hasil : null;
}

function pesanGalat(e) {
  const m = (e && e.message) || String(e || '');
  return m.replace(/^Exception:\s*/, '').replace(/^Error:\s*/, '') || 'Terjadi kesalahan yang tidak diketahui.';
}

/** Mengirim perubahan; menangani peringatan (konfirmasi), baris yang berubah, dan galat. */
async function kirim(nama, arg, o) {
  o = o || {};
  sibuk(o.tombol, true);
  try {
    let r = await panggil(nama, arg);
    if (r && r.perluKonfirmasi) {
      const lanjut = await popup({
        jenis: 'peringatan', judul: o.judulKonfirmasi || 'Periksa dulu sebelum menyimpan',
        daftar: r.warnings,
        tombol: [{ label: 'Kembali' }, { label: o.labelLanjut || 'Tetap simpan', gaya: o.gayaLanjut || 'utama', nilai: true }],
      });
      if (!lanjut) return null;
      r = await panggil(nama, Object.assign({}, arg, { abaikanPeringatan: true }));
    }
    if (r && r.data) { S.data = r.data; S.dimuat = jamSekarang(); }
    terimaSoal(r);
    if (!r || !r.ok) {
      if (r && r.muatUlang) {
        tutupLembar(); render();
        await popup({ jenis: 'peringatan', judul: 'Data sudah berubah', pesan: r.errors[0] });
        return null;
      }
      const daftar = (r && r.errors) || ['Perubahan belum tersimpan.'];
      if (o.galat) tampilGalat(o.galat, daftar);
      else await popup({ jenis: 'bahaya', judul: 'Belum bisa disimpan', daftar: daftar });
      return r || null;
    }
    return r;
  } catch (e) {
    if (o.galat) tampilGalat(o.galat, [pesanGalat(e)]);
    else await popup({ jenis: 'bahaya', judul: 'Terjadi kesalahan', pesan: pesanGalat(e) });
    return null;
  } finally {
    sibuk(o.tombol, false);
  }
}

function jamSekarang() { const d = new Date(); return String(d.getHours()).padStart(2, '0') + '.' + String(d.getMinutes()).padStart(2, '0'); }

async function muat(tenang) {
  const t = $('#tMuat');
  t.classList.add('putar'); t.disabled = true;
  if (!tenang || !S.data) $('#isi').innerHTML = '<div class="memuat"><span class="spinner-border text-teal" aria-hidden="true"></span>Membaca spreadsheet…</div>';
  try {
    S.data = await panggil('ambilData');
    S.dimuat = jamSekarang();
    if (S.data.peran && S.data.peran !== S.peran) { S.peran = S.data.peran; simpanSesi(); renderNav(); }
    isiIdentitas();
    if (tenang && S.tab === 'soal') {
      S.bank = null;
      const pk = S.pk;
      await muatBank(true);
      if (pk) await bukaPaket(pk);
    }
    if (tenang && S.tab === 'status') { S.st.akun = null; if (S.st.aktif) await muatStatusUjian(true); }
    if (tenang && S.tab === 'hasil') { S.hs.daftar = null; if (S.hs.aktif) { S.hs.data = (await panggil('ambilHasil', S.hs.aktif)); } }
    render();
    if (tenang) toast('Data terbaru sudah dimuat.');
  } catch (e) {
    $('#sub').textContent = 'Gagal memuat';
    $('#isi').innerHTML = '<div class="kotak galat" style="margin-top:12px"><b>Data belum bisa dimuat</b>' + esc(pesanGalat(e)) +
      '<div><button class="btn btn-secondary-custom" type="button" id="cobaLagi">Coba lagi</button></div></div>';
    $('#cobaLagi').onclick = () => muat();
  } finally {
    t.classList.remove('putar'); t.disabled = false;
  }
}

/* =========================================================================
 *  3. Komponen: pop-up, lembar, toast, tombol sibuk
 * ========================================================================= */
let tutupPopupAktif = null;
function popup(o) {
  const tombol = o.tombol || [{ label: 'Tutup', gaya: 'utama' }];
  const ikonJenis = { peringatan: 'bi-exclamation-triangle-fill text-warning', bahaya: 'bi-exclamation-octagon-fill text-danger', sukses: 'bi-check-circle-fill text-success', info: 'bi-info-circle-fill text-teal' }[o.jenis || 'info'];
  const kelasTombol = g => g === 'utama' ? 'btn btn-primary-custom' : g === 'bahaya' ? 'btn btn-danger' : 'btn btn-secondary-custom';
  $('#popupKartu').innerHTML =
    '<i class="bi ' + ikonJenis + ' popup-ikon" aria-hidden="true"></i>' +
    '<h5 class="popup-judul" id="popupJudul">' + esc(o.judul || '') + '</h5>' +
    (o.pesan ? '<p class="popup-pesan">' + esc(o.pesan) + '</p>' : '') +
    (o.daftar && o.daftar.length ? '<ul class="popup-catatan">' + o.daftar.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '') +
    '<div class="popup-aksi">' + tombol.map((t, i) => '<button type="button" class="' + kelasTombol(t.gaya) + '" data-i="' + i + '">' + esc(t.label) + '</button>').join('') + '</div>';
  $('#popup').setAttribute('aria-labelledby', 'popupJudul');
  $('#popup').classList.add('buka');
  return new Promise(selesai => {
    const tutup = nilai => { $('#popup').classList.remove('buka'); tutupPopupAktif = null; selesai(nilai); };
    tutupPopupAktif = () => tutup(undefined);
    $$('#popupKartu .popup-aksi button').forEach(b => { b.onclick = () => tutup(tombol[+b.dataset.i].nilai); });
    const utama = $('#popupKartu .popup-aksi button:last-child');
    if (utama) utama.focus();
  });
}

let fokusSebelum = null;
function bukaLembar(judul, isi, kaki) {
  if (!$('#layar').classList.contains('buka')) fokusSebelum = document.activeElement;
  $('#lembarJudul').textContent = judul;
  $('#lembarIsi').innerHTML = isi;
  $('#lembarKaki').innerHTML = kaki || '';
  $('#lembarKaki').style.display = kaki ? '' : 'none';
  $('#layar').classList.add('buka');
  $('#lembarIsi').scrollTop = 0;
  document.body.style.overflow = 'hidden';
  setTimeout(() => { const f = $('#lembarIsi input:not([disabled]), #lembarIsi textarea'); if (f && window.innerWidth >= 700) f.focus(); }, 60);
}
function tutupLembar() {
  $('#layar').classList.remove('buka');
  document.body.style.overflow = '';
  if (fokusSebelum && fokusSebelum.focus && document.body.contains(fokusSebelum)) fokusSebelum.focus();
}

let timerToast = null;
function toast(pesan) {
  const t = $('#toast');
  t.textContent = pesan;
  t.classList.add('tampil');
  clearTimeout(timerToast);
  timerToast = setTimeout(() => t.classList.remove('tampil'), 3200);
}

function sibuk(tombol, ya) {
  if (!tombol) return;
  if (ya) { tombol.dataset.asli = tombol.innerHTML; tombol.disabled = true; tombol.innerHTML = '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Menyimpan…'; }
  else if (tombol.dataset.asli != null) { tombol.disabled = false; tombol.innerHTML = tombol.dataset.asli; delete tombol.dataset.asli; }
}

function tampilGalat(el, daftar) {
  el.innerHTML = '<div class="kotak galat" role="alert"><b>Belum bisa disimpan</b><ul>' + daftar.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>';
  el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function opsiDatalist(id, nilai) {
  return '<datalist id="' + id + '">' + nilai.map(v => '<option value="' + esc(typeof v === 'string' ? v : v.v) + '"' + (v.l ? ' label="' + esc(v.l) + '"' : '') + '>').join('') + '</datalist>';
}

/* =========================================================================
 *  4. Navigasi & kepala
 * ========================================================================= */
function renderNav() {
  pastikanTabBoleh();
  $('#navMenu').innerHTML = navAktif().map((n, i) => '<li class="nav-item' + (i ? ' mt-2' : '') + '"><a class="nav-link' + (S.tab === n.id ? ' active' : '') + '" data-tab="' + n.id + '" role="button" href="#">' +
      ik(n.ikon) + '<span class="ms-2">' + n.judul + '</span></a></li>').join('') +
    '<li class="nav-item mt-auto pt-4 border-top mt-5"><a class="nav-link text-white" id="navKeluar" role="button" href="#" style="background-color: #b10707; font-weight: 600;"><i class="bi bi-box-arrow-right"></i><span class="ms-2">Keluar</span></a></li>';
  $$('#navMenu [data-tab]').forEach(a => a.onclick = e => {
    e.preventDefault();
    tutupMenuHp();
    if (S.tab === a.dataset.tab) { kembaliKeDaftar(); return; }
    S.tab = a.dataset.tab; renderNav(); render(); window.scrollTo(0, 0);
  });
  $('#navKeluar').onclick = e => { e.preventDefault(); tutupMenuHp(); konfirmasiKeluar(); };
}

function tutupMenuHp() {
  const m = $('#sidebarMenu');
  if (m && m.classList.contains('show') && window.bootstrap) bootstrap.Collapse.getOrCreateInstance(m).hide();
}

/** Dari rincian (paket soal, status satu ujian, hasil satu ujian) kembali ke daftarnya. */
function kembaliKeDaftar() {
  if (S.tab === 'soal' && S.pk) { tutupPaket(); return true; }
  if (S.tab === 'status' && S.st.aktif) { tutupStatusUjian(); return true; }
  if (S.tab === 'hasil' && S.hs.aktif) { tutupHasil(); return true; }
  return false;
}

function render() {
  pastikanTabBoleh();
  const n = NAV.find(x => x.id === S.tab);
  $('#judul').textContent = n.judul;
  document.title = n.judul + ' · Admin CBT';
  if (!S.data) return;
  $('#sub').textContent = S.data.lembaga + ', diperbarui ' + S.dimuat;
  const vs = String(S.data.versi || '').replace(/^admin-/, ''), vl = VERSI_LAMAN.replace(/^admin-/, '');
  // Versi server dan laman harus sama. Bila beda, salah satunya belum diperbarui.
  $('#sidebar-kaki').innerHTML = vs === vl ? 'Versi ' + esc(vl)
    : 'Server ' + esc(vs) + '<br>Laman ' + esc(vl) + '<br><b>Versi berbeda</b>';
  if (S.tab !== 'status') hentikanAuto();
  if (S.tab === 'jadwal') tampilJadwal(); else if (S.tab === 'peserta') tampilPeserta(); else if (S.tab === 'soal') tampilSoal(); else if (S.tab === 'status') tampilStatus(); else tampilHasil();
}

/* =========================================================================
 *  5. JADWAL UJIAN
 * ========================================================================= */
const KEADAAN = ['berlangsung', 'akan', 'tanpa_jadwal', 'selesai', 'nonaktif'];
const LABEL_K = { semua: 'Semua', berlangsung: 'Berlangsung', akan: 'Akan datang', tanpa_jadwal: 'Tanpa jadwal', selesai: 'Selesai', nonaktif: 'Nonaktif' };
const JUDUL_K = { berlangsung: 'Sedang berlangsung', akan: 'Akan datang', tanpa_jadwal: 'Tanpa tanggal dan jam', selesai: 'Sudah selesai', nonaktif: 'Nonaktif' };
const URUTAN_K = {
  berlangsung: (a, b) => a.waktuAkhir.localeCompare(b.waktuAkhir),
  akan: (a, b) => a.waktuAwal.localeCompare(b.waktuAwal) || a.baris - b.baris,
  tanpa_jadwal: (a, b) => a.baris - b.baris,
  selesai: (a, b) => b.waktuAkhir.localeCompare(a.waktuAkhir) || a.baris - b.baris,
  nonaktif: (a, b) => a.baris - b.baris,
};
const cariJ = b => S.data.jadwal.find(j => j.baris === b);

function tampilJadwal() {
  const d = S.data;
  $('#isi').innerHTML =
    '<div class="alat">' +
      '<label class="cari">' + ik('cari') + '<span class="sr">Cari ujian</span><input id="jCari" class="form-control" type="search" autocomplete="off" placeholder="Cari ujian, paket, atau grup" value="' + esc(S.fJ.cari) + '"></label>' +
      '<select id="jKelas" class="form-select isian pilih-kecil" aria-label="Saring kelas"><option value="">Semua kelas</option>' +
        d.ref.kelas.map(k => '<option value="' + esc(k) + '"' + (S.fJ.kelas === k ? ' selected' : '') + '>Kelas ' + esc(k) + '</option>').join('') + '</select>' +
      '<button class="btn btn-primary-custom" type="button" id="jTambah">' + ik('tambah') + 'Tambah ujian</button>' +
    '</div>' +
    '<div class="chips" id="jChips" role="group" aria-label="Saring keadaan ujian"></div>' +
    '<div id="jDaftar"></div>';
  $('#jCari').oninput = e => { S.fJ.cari = e.target.value; daftarJadwal(); };
  $('#jKelas').onchange = e => { S.fJ.kelas = e.target.value; daftarJadwal(); };
  $('#jTambah').onclick = () => formJadwal(null, 'baru');
  daftarJadwal();
}

function daftarJadwal() {
  const f = S.fJ, q = kunci(f.cari);
  const dasar = S.data.jadwal.filter(j =>
    (!f.kelas || kunci(j.kelas) === kunci(f.kelas)) &&
    (!q || kunci([j.kategori, j.subtes, j.paket_soal, j.grup, 'kelas ' + j.kelas].join(' ')).includes(q)));
  const n = { semua: dasar.length };
  KEADAAN.forEach(k => { n[k] = dasar.filter(j => j.keadaan === k).length; });
  $('#jChips').innerHTML = ['semua'].concat(KEADAAN).map(k =>
    '<button type="button" class="chip' + (n[k] ? '' : ' nol') + '" data-k="' + k + '" aria-pressed="' + (f.keadaan === k) + '">' +
    LABEL_K[k] + ' <span class="n">' + n[k] + '</span></button>').join('');
  $$('#jChips .chip').forEach(b => b.onclick = () => { S.fJ.keadaan = b.dataset.k; daftarJadwal(); });

  const el = $('#jDaftar');
  if (!S.data.jadwal.length) {
    el.innerHTML = '<div class="kosong"><b>Belum ada ujian</b>Sheet setup_ujian masih kosong. Ujian yang ditambahkan di sini langsung tertulis ke sheet itu.' +
      '<div><button class="btn btn-primary-custom" type="button" id="jKosongTambah">' + ik('tambah') + 'Tambah ujian pertama</button></div></div>';
    $('#jKosongTambah').onclick = () => formJadwal(null, 'baru');
    return;
  }
  const daftarK = f.keadaan === 'semua' ? KEADAAN : [f.keadaan];
  let html = '';
  daftarK.forEach(k => {
    let rows = dasar.filter(j => j.keadaan === k).sort(URUTAN_K[k]);
    if (!rows.length) return;
    const total = rows.length;
    let lagi = '';
    if (k === 'selesai' && rows.length > S.batasSelesai) { rows = rows.slice(0, S.batasSelesai); lagi = '<button type="button" class="btn btn-link lagi" id="jLagi">Tampilkan ' + Math.min(20, total - S.batasSelesai) + ' lagi</button>'; }
    html += '<h2 class="bagian">' + JUDUL_K[k] + ' <span class="n">' + total + '</span></h2>' + rows.map(kartuUjian).join('') + lagi;
  });
  el.innerHTML = html || '<div class="kosong"><b>Tidak ada yang cocok</b>Ubah kata pencarian atau saringan di atas.</div>';
  $$('#jDaftar .uj').forEach(b => b.onclick = () => detailJadwal(+b.dataset.baris));
  if ($('#jLagi')) $('#jLagi').onclick = () => { S.batasSelesai += 20; daftarJadwal(); };
}

function pillKeadaan(j) {
  if (j.keadaan === 'tanpa_jadwal') return j.status === 'Aktif' ? '<span class="pill p-dibuka">Dibuka</span>' : '<span class="pill p-tanpa">Ditutup</span>';
  return '<span class="pill p-' + j.keadaan + '">' + LABEL_K[j.keadaan] + '</span>';
}

function kolomWaktu(j) {
  if (!j.waktuAwal) {
    return '<span class="uj-tgl">Tanpa jadwal</span><span class="uj-jam">' + (j.status === 'Aktif' ? 'Buka' : '–') + '</span>' +
      '<span class="uj-jam2">' + (j.status === 'Aktif' ? 'selama aktif' : 'Status bukan Aktif') + '</span>';
  }
  const ta = j.waktuAwal.slice(0, 10), tb = j.waktuAkhir.slice(0, 10);
  const ja = j.waktuAwal.slice(11), jb = j.waktuAkhir.slice(11);
  if (ta === tb) return '<span class="uj-tgl">' + tglRel(ta) + '</span><span class="uj-jam">' + jamT(ja) + '</span><span class="uj-jam2">s.d. ' + jamT(jb) + '</span>';
  const t = bagiTgl(tb);
  return '<span class="uj-tgl">' + tglRel(ta) + '</span><span class="uj-jam">' + jamT(ja) + '</span><span class="uj-jam2">s.d. ' + t.d + ' ' + BULAN[t.m - 1] + ', ' + jamT(jb) + '</span>';
}

function barisSiswa(j) {
  const a = j.jawaban.dikerjakan, b = j.jawaban.selesai;
  if (j.keadaan === 'berlangsung') {
    const bagian = [];
    if (a) bagian.push(a + ' sedang mengerjakan');
    if (b) bagian.push(b + ' selesai');
    return (bagian.length ? bagian.join(', ') + '. ' : '') + 'Tutup ' + lama(j.sisaMenit) + ' lagi.';
  }
  if (j.keadaan === 'akan' && j.menujuMenit <= 36 * 60) return 'Dimulai ' + lama(j.menujuMenit) + ' lagi.';
  if (a) return a + ' siswa masih mengerjakan' + (b ? ', ' + b + ' selesai.' : '.');
  if (b) return b + ' siswa selesai mengerjakan.';
  return '';
}

function kartuUjian(j) {
  const tags = [];
  if (j.gabung) tags.push('<span class="tag gabung">SKD gabungan ' + j.urutanGabung + '/' + j.totalGabung + '</span>');
  tags.push('<span class="tag">Kelas ' + esc(j.kelas) + '</span>');
  tags.push('<span class="tag">' + esc(teksGrup(j.grup)) + '</span>');
  tags.push('<span class="tag">' + esc(teksPaket(j.paket_soal)) + '</span>');
  tags.push('<span class="tag">' + esc(j.jumlah_soal || '?') + ' soal, ' + esc(angkaId(j.durasi) || '?') + ' menit</span>');
  const siswa = barisSiswa(j);
  return '<button type="button" class="uj k-' + j.keadaan + '" data-baris="' + j.baris + '" style="--p:' + (j.progres || 0) + '">' +
    '<span class="uj-waktu">' + kolomWaktu(j) + '</span>' +
    '<span class="uj-isi">' +
      '<span class="uj-judul"><span>' + esc(j.subtes || '(sub-tes kosong)') + '</span>' + pillKeadaan(j) + '</span>' +
      '<span class="uj-kat" style="display:block">' + esc(j.kategori) + '</span>' +
      '<span class="uj-meta">' + tags.join('') + '</span>' +
      (siswa ? '<span class="uj-siswa" style="display:block">' + esc(siswa) + '</span>' : '') +
      (j.masalah.length ? '<span class="uj-catatan">' + ik('awas') + j.masalah.length + ' catatan perlu dicek</span>' : '') +
    '</span></button>';
}

function waktuPanjang(tgl, jam) { return tgl ? tglPanjang(tgl) + (jam ? ', pukul ' + jamT(jam) : '') : '–'; }

function detailJadwal(baris) {
  const j = cariJ(baris);
  if (!j) return;
  const nSoal = jumlahSoal(j.paket_soal, j.kelas, j.subtes);
  const r = (dt, dd, kecil) => '<dt>' + dt + '</dt><dd>' + dd + (kecil ? '<small>' + kecil + '</small>' : '') + '</dd>';
  const isi =
    '<div class="detail-kepala">' + pillKeadaan(j) + '<span class="detail-kat">' + esc(j.kategori) + '</span></div>' +
    (j.berjalan ? '<div class="kotak info"><b>Ujian sedang berjalan</b>Kategori, paket, sub-tes, dan kelas dikunci sampai ujian selesai. Durasi, jadwal, dan grup masih bisa diubah.</div>' : '') +
    (j.masalah.length ? '<div class="kotak catatan"><b>Perlu dicek</b><ul>' + j.masalah.map(m => '<li>' + esc(m) + '</li>').join('') + '</ul></div>' : '') +
    '<dl class="rincian">' +
      r('Kelas', esc(j.kelas)) +
      r('Grup', esc(teksGrup(j.grup)), hitungSasaran(j.kelas, j.grup) + ' siswa') +
      r('Paket soal', esc(j.paket_soal), nSoal ? nSoal + ' soal tersedia di daftar_soal' : 'Belum ada soal di daftar_soal') +
      r('Jumlah soal', esc(j.jumlah_soal)) +
      r('Durasi', esc(angkaId(j.durasi)) + ' menit') +
      r('Format', esc(j.format_ujian), esc(j.format_nilai)) +
      r('Status', esc(j.status || '(kosong)')) +
      r('Dibuka', j.waktuAwal ? esc(waktuPanjang(j.waktuAwal.slice(0, 10), j.waktuAwal.slice(11))) : (j.status === 'Aktif' ? 'Selama Status Aktif' : '–')) +
      r('Ditutup', j.waktuAkhir ? esc(waktuPanjang(j.waktuAkhir.slice(0, 10), j.waktuAkhir.slice(11))) : '–',
        j.gabung ? 'Jendela gabungan semua sub-tes SKD' : (j.blocking && j.waktuAwal ? 'Blocking Time: mulai + durasi' : '')) +
      r('Jawaban', (j.jawaban.dikerjakan + j.jawaban.selesai) ? j.jawaban.dikerjakan + ' mengerjakan, ' + j.jawaban.selesai + ' selesai' : 'Belum ada') +
      r('Di sheet', 'Baris ' + j.baris) +
    '</dl>' +
    (j.blocking && !j.gabung ? '<div class="kotak info">Blocking Time: ujian ditutup ' + esc(angkaId(j.durasi)) + ' menit setelah dibuka. Bila sub-tes sebelumnya di kategori yang sama juga Blocking Time, sub-tes ini dibuka saat sub-tes itu ditutup, sehingga tanggal dan jam di sheet bisa tidak dipakai.</div>' : '') +
    (j.gabung ? '<div class="kotak info">Sub-tes ke-' + j.urutanGabung + ' dari ' + j.totalGabung + ' dalam ujian gabungan SKD paket ' + esc(j.paket_soal) + '. Siswa mengerjakan semua sub-tesnya sekaligus dalam satu halaman.</div>' : '') +
    '<div class="aksi-lain">' +
      '<button type="button" id="dDuplikat">' + ik('salin') + '<span>Duplikat<small>Salin ujian ini untuk grup atau jadwal lain</small></span></button>' +
      '<button type="button" id="dStatus">' + ik('daya') + '<span>' + (j.status === 'Nonaktif' ? 'Aktifkan' : 'Nonaktifkan') +
        '<small>' + (j.status === 'Nonaktif' ? 'Ujian kembali terlihat oleh siswa' : 'Sembunyikan ujian dari siswa') + '</small></span></button>' +
      '<button type="button" id="dHapus" class="merah"' + (j.grupBerjalan ? ' disabled' : '') + '>' + ik('hapus') + '<span>Hapus baris' +
        '<small>' + (j.grupBerjalan ? 'Tidak bisa dihapus selama ujian berjalan' : 'Menghapus baris ' + j.baris + ' dari setup_ujian') + '</small></span></button>' +
    '</div>';
  bukaLembar(j.subtes || 'Rincian ujian', isi,
    '<button type="button" class="btn btn-secondary-custom" id="dTutup">Tutup</button><button type="button" class="btn btn-primary-custom" id="dUbah">Ubah</button>');
  $('#dTutup').onclick = tutupLembar;
  $('#dUbah').onclick = () => formJadwal(j, 'ubah');
  $('#dDuplikat').onclick = () => formJadwal(j, 'duplikat');
  $('#dStatus').onclick = async () => {
    const status = j.status === 'Nonaktif' ? 'Aktif' : 'Nonaktif';
    const r = await kirim('ubahStatusJadwal', { baris: j.baris, fp: j.fp, status: status },
      { tombol: $('#dStatus'), labelLanjut: 'Tetap nonaktifkan', gayaLanjut: 'bahaya', judulKonfirmasi: 'Ujian sedang berjalan' });
    if (r && r.ok) { tutupLembar(); render(); toast(r.pesan); }
  };
  $('#dHapus').onclick = async () => {
    const yakin = await popup({
      jenis: 'bahaya', judul: 'Hapus baris ' + j.baris + '?',
      pesan: j.subtes + ' (' + j.kategori + ') dihapus dari setup_ujian. Baris di bawahnya naik satu.',
      tombol: [{ label: 'Batal' }, { label: 'Hapus', gaya: 'bahaya', nilai: true }],
    });
    if (!yakin) return;
    const r = await kirim('hapusJadwal', { baris: j.baris, fp: j.fp }, { tombol: $('#dHapus'), labelLanjut: 'Tetap hapus', gayaLanjut: 'bahaya' });
    if (r && r.ok) { tutupLembar(); render(); toast(r.pesan); }
  };
}

/** Banyak siswa di kelas yang tercakup isian grup. */
function hitungSasaran(kelas, grup) {
  const kk = kunci(kelas);
  const tk = String(grup || '').split(',').map(kunci).filter(Boolean);
  const semua = !tk.length || tk.includes('all');
  return S.data.peserta.filter(p => {
    if (kunci(p.kelas) !== kk) return false;
    if (semua) return true;
    const g = kunci(p.grup);
    return tk.some(t => g === t || g.startsWith(t + '-'));
  }).length;
}

function palingSering(kolom, cadangan) {
  const n = {};
  S.data.jadwal.forEach(j => { if (j[kolom]) n[j[kolom]] = (n[j[kolom]] || 0) + 1; });
  const urutan = Object.keys(n).sort((a, b) => n[b] - n[a]);
  return urutan[0] || cadangan;
}

/* ---------- Formulir jadwal ---------- */
let F = null;
const INFO_NILAI = {
  'Non Minus': 'Benar ÷ total × 100. Soal TKP berbobot dihitung benar bila memilih opsi berbobot tertinggi.',
  'Minus': '+4 benar, −1 salah, 0 kosong.',
  'SKD': 'TWK/TIU benar ×5. Soal TKP bernilai bobot opsi yang dipilih (5–1).',
  'IRT': 'Nilai "Menunggu Kalkulasi" sampai dihitung otomatis setelah jadwal tutup.',
};

function formJadwal(j, mode) {
  const d = S.data;
  const asal = j ? Object.assign({}, j) : {
    kategori: '', kelas: S.fJ.kelas || '', grup: 'ALL', subtes: '', durasi: '', jumlah_soal: '', paket_soal: '',
    format_ujian: palingSering('format_ujian', 'Blocking Time'), format_nilai: palingSering('format_nilai', 'Non Minus'),
    status: 'Aktif', tgl_awal: '', mulai: '', tgl_akhir: '', akhir: '',
  };
  F = {
    mode: mode, j: j,
    grupTk: String(asal.grup || '').split(',').map(s => s.trim()).filter(Boolean),
    format_ujian: asal.format_ujian, format_nilai: asal.format_nilai,
    status: mode === 'duplikat' ? 'Aktif' : (asal.status || 'Aktif'),
    pakaiJadwal: mode === 'baru' ? true : !!(asal.tgl_awal || asal.tgl_akhir || asal.mulai || asal.akhir),
    asalAkhir: { tgl: asal.tgl_akhir || '', jam: asal.akhir || '' },
    kunciIdentitas: mode === 'ubah' && j.berjalan,
  };
  if (!F.grupTk.length) F.grupTk = ['ALL'];
  const kunciAttr = F.kunciIdentitas ? ' disabled' : '';
  const segmen = (nama, pilihan, nilai) => '<div class="segmen" data-segmen="' + nama + '" role="group">' +
    pilihan.map(p => '<button type="button" data-v="' + esc(p) + '" aria-pressed="' + (p === nilai) + '">' + esc(p) + '</button>').join('') + '</div>';
  const judul = { baru: 'Tambah ujian', ubah: 'Ubah ujian', duplikat: 'Duplikat ujian' }[mode];

  const isi =
    '<div id="fGalat"></div>' +
    (mode === 'duplikat' ? '<div class="kotak info">Salinan dari baris ' + j.baris + '. Ubah grup atau jadwalnya, lalu simpan sebagai baris baru.</div>' : '') +
    (F.kunciIdentitas ? '<div class="kotak info"><b>Ujian sedang berjalan</b>Kategori, paket, sub-tes, dan kelas dikunci sampai ujian selesai.</div>' : '') +
    '<div class="medan"><label for="fKategori">Kategori</label>' +
      '<input class="form-control isian" id="fKategori" list="dlKategori" autocomplete="off" value="' + esc(asal.kategori) + '" placeholder="mis. Try Out Seleksi Kompetensi Dasar 4"' + kunciAttr + '>' +
      opsiDatalist('dlKategori', d.ref.kategori) + '<div id="fGabung"></div></div>' +
    '<div class="baris2">' +
      '<div class="medan"><label for="fKelas">Kelas</label><input class="form-control isian" id="fKelas" list="dlKelas" autocomplete="off" value="' + esc(asal.kelas) + '"' + kunciAttr + '>' + opsiDatalist('dlKelas', d.ref.kelas) + '</div>' +
      '<div class="medan"><label for="fSubtes">Sub-tes</label><input class="form-control isian" id="fSubtes" list="dlSubtes" autocomplete="off" value="' + esc(asal.subtes) + '"' + kunciAttr + '><datalist id="dlSubtes"></datalist></div>' +
    '</div>' +
    '<div class="medan"><label for="fPaket">Paket soal</label><input class="form-control isian" id="fPaket" list="dlPaket" autocomplete="off" value="' + esc(asal.paket_soal) + '"' + kunciAttr + '><datalist id="dlPaket"></datalist>' +
      '<div class="bantu" id="fInfoSoal"></div></div>' +
    '<div class="medan"><span class="label">Grup</span><div class="grup-pilih" id="fGrup"></div>' +
      '<div class="grup-lain"><input class="form-control isian" id="fGrupLain" placeholder="Grup lain, mis. PTK-G2" autocomplete="off" aria-label="Nama grup lain"><button type="button" class="btn btn-secondary-custom" id="fGrupTambah">Tambah</button></div>' +
      '<div class="bantu" id="fSasaran"></div></div>' +

    '<div class="kelompok"><h3>Aturan pengerjaan</h3>' +
      '<div class="baris2">' +
        '<div class="medan"><label for="fDurasi">Durasi (menit)</label><input class="form-control isian angka" id="fDurasi" inputmode="decimal" autocomplete="off" value="' + esc(angkaId(asal.durasi)) + '"></div>' +
        '<div class="medan"><label for="fJumlah">Jumlah soal</label><input class="form-control isian angka" id="fJumlah" inputmode="numeric" autocomplete="off" value="' + esc(asal.jumlah_soal) + '"></div>' +
      '</div>' +
      '<div class="medan"><span class="label">Format ujian</span>' + segmen('format_ujian', d.konfig.formatUjian, F.format_ujian) + '</div>' +
      '<div class="medan"><span class="label">Format nilai</span>' + segmen('format_nilai', d.konfig.formatNilai, F.format_nilai) + '<div class="bantu" id="fInfoNilai"></div></div>' +
    '</div>' +

    '<div class="kelompok"><h3>Jadwal</h3>' +
      '<div class="saklar-baris"><span class="bantu" style="margin:0">Pakai tanggal dan jam buka-tutup</span>' +
        '<button type="button" class="saklar" id="fPakai" aria-pressed="' + F.pakaiJadwal + '"><i></i><span class="sr">Pakai jadwal</span></button></div>' +
      '<div id="fJadwal">' +
        '<div class="baris2">' +
          '<div class="medan"><label for="fTglAwal">Tanggal mulai</label><input class="form-control isian" type="date" id="fTglAwal" value="' + esc(asal.tgl_awal) + '"></div>' +
          '<div class="medan"><label for="fMulai">Jam mulai</label><input class="form-control isian" type="time" id="fMulai" value="' + esc(asal.mulai) + '"></div>' +
          '<div class="medan bag-akhir"><label for="fTglAkhir">Tanggal selesai</label><input class="form-control isian" type="date" id="fTglAkhir" value="' + esc(asal.tgl_akhir || asal.tgl_awal) + '"></div>' +
          '<div class="medan bag-akhir"><label for="fAkhir">Jam selesai</label><input class="form-control isian" type="time" id="fAkhir" value="' + esc(asal.akhir) + '"></div>' +
        '</div><div class="bantu" id="fInfoJadwal" style="margin-top:-6px"></div>' +
      '</div>' +
      '<div class="bantu" id="fTanpaJadwal">Tanpa jadwal, ujian terbuka selama Status Aktif.</div>' +
    '</div>' +

    '<div class="kelompok"><div class="medan"><span class="label">Status</span>' + segmen('status', ['Aktif', 'Nonaktif'], F.status) +
      '<div class="bantu">Nonaktif menyembunyikan ujian dari siswa.</div></div></div>';

  bukaLembar(judul, isi, '<button type="button" class="btn btn-secondary-custom" id="fBatal">Batal</button><button type="button" class="btn btn-primary-custom" id="fSimpan">' +
    (mode === 'ubah' ? 'Simpan perubahan' : 'Simpan ujian') + '</button>');

  $('#fBatal').onclick = () => (mode === 'baru' ? tutupLembar() : detailJadwal(j.baris));
  $('#fSimpan').onclick = simpanFormJadwal;
  $$('[data-segmen]').forEach(g => $$('button', g).forEach(b => b.onclick = () => {
    F[g.dataset.segmen] = b.dataset.v;
    $$('button', g).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    perbaruiForm();
  }));
  ['#fKategori', '#fKelas', '#fSubtes', '#fPaket', '#fDurasi', '#fJumlah', '#fMulai', '#fAkhir', '#fTglAkhir'].forEach(s => $(s).addEventListener('input', perbaruiForm));
  $('#fKelas').addEventListener('change', () => { chipsGrup(); perbaruiForm(); });
  $('#fKelas').addEventListener('input', chipsGrup);
  $('#fTglAwal').addEventListener('input', () => {
    const akhir = $('#fTglAkhir');
    if (F.format_ujian !== 'Blocking Time' && (!akhir.value || akhir.value < $('#fTglAwal').value)) akhir.value = $('#fTglAwal').value;
    perbaruiForm();
  });
  $('#fPaket').addEventListener('change', () => {
    const n = jumlahSoal($('#fPaket').value, $('#fKelas').value, $('#fSubtes').value);
    if (n && !$('#fJumlah').value.trim()) $('#fJumlah').value = n;
    perbaruiForm();
  });
  $('#fPakai').onclick = () => { F.pakaiJadwal = !F.pakaiJadwal; $('#fPakai').setAttribute('aria-pressed', String(F.pakaiJadwal)); perbaruiForm(); };
  const tambahLain = () => { const v = $('#fGrupLain').value.trim(); if (!v) return; v.split(',').map(s => s.trim()).filter(Boolean).forEach(t => pilihGrup(t, true)); $('#fGrupLain').value = ''; };
  $('#fGrupTambah').onclick = tambahLain;
  $('#fGrupLain').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); tambahLain(); } });
  chipsGrup();
  perbaruiForm();
}

function chipsGrup() {
  const kk = kunci($('#fKelas').value);
  const ref = S.data.ref;
  const grups = ref.grupKelas[kk] || [];
  const induk = ref.induk[kk] || [];
  const tambahan = (ref.grupTambahan || []).filter(t => !grups.some(g => kunci(g) === kunci(t)) && !induk.some(i => kunci(i) === kunci(t)));
  const sel = F.grupTk;
  const semua = sel.some(t => kunci(t) === 'all');
  const ada = t => sel.some(x => kunci(x) === kunci(t));
  const indukDipilih = induk.filter(ada);
  const tercakup = g => indukDipilih.some(i => kunci(g).startsWith(kunci(i) + '-'));
  const dikenal = new Set(grups.concat(induk, tambahan).map(kunci));
  const lain = sel.filter(t => kunci(t) !== 'all' && !dikenal.has(kunci(t)));
  let h = '<button type="button" class="chip" data-grup="ALL" aria-pressed="' + semua + '">Semua grup</button>';
  induk.forEach(i => { h += '<button type="button" class="chip" data-grup="' + esc(i) + '" aria-pressed="' + ada(i) + '">' + esc(i) + ' <small>semua ' + esc(i) + '-…</small></button>'; });
  grups.concat(tambahan).forEach(g => {
    const c = tercakup(g);
    h += '<button type="button" class="chip" data-grup="' + esc(g) + '" aria-pressed="' + (ada(g) || c) + '"' + (c ? ' disabled title="Sudah termasuk grup induk"' : '') + '>' + esc(g) + '</button>';
  });
  lain.forEach(t => { h += '<button type="button" class="chip" data-grup="' + esc(t) + '" aria-pressed="true" title="Ketuk untuk menghapus">' + esc(t) + ' <small>×</small></button>'; });
  $('#fGrup').innerHTML = h;
  $$('#fGrup .chip').forEach(b => b.onclick = () => pilihGrup(b.dataset.grup));
  const n = hitungSasaran($('#fKelas').value, serialGrup());
  $('#fSasaran').textContent = !kk ? 'Isi kelas untuk melihat pilihan grup.' :
    (grups.length ? n + ' siswa kelas ' + $('#fKelas').value.trim() + ' mendapat ujian ini.' : 'Belum ada peserta di kelas ini.');
}

function pilihGrup(t, paksaTambah) {
  if (kunci(t) === 'all') { F.grupTk = ['ALL']; chipsGrup(); return; }
  let s = F.grupTk.filter(x => kunci(x) !== 'all');
  const sudah = s.some(x => kunci(x) === kunci(t));
  if (sudah && !paksaTambah) s = s.filter(x => kunci(x) !== kunci(t));
  else if (!sudah) {
    s.push(t);
    // grup induk menggantikan anak-anaknya
    const induk = S.data.ref.induk[kunci($('#fKelas').value)] || [];
    if (induk.some(i => kunci(i) === kunci(t))) s = s.filter(x => !kunci(x).startsWith(kunci(t) + '-'));
  }
  F.grupTk = s.length ? s : ['ALL'];
  chipsGrup();
}

function serialGrup() {
  return F.grupTk.some(t => kunci(t) === 'all') ? 'ALL' : F.grupTk.join(', ');
}

function perbaruiForm() {
  const kelas = $('#fKelas').value, subtes = $('#fSubtes').value, paket = $('#fPaket').value;
  const ref = S.data.ref;
  // pilihan sub-tes & paket mengikuti kelas
  const diKelas = ref.paket.filter(p => !kelas.trim() || kunci(p.kelas) === kunci(kelas));
  const subtesSet = [...new Set(diKelas.map(p => p.subtes).concat(kelas.trim() ? [] : ref.subtes))].sort(urut);
  $('#dlSubtes').innerHTML = subtesSet.map(s => '<option value="' + esc(s) + '">').join('');
  const paketCocok = diKelas.filter(p => !subtes.trim() || kunci(p.subtes) === kunci(subtes));
  $('#dlPaket').innerHTML = paketCocok.map(p => '<option value="' + esc(p.paket) + '" label="' + esc(p.subtes + ', ' + p.jumlah + ' soal') + '">').join('');

  const n = jumlahSoal(paket, kelas, subtes);
  const jml = parseInt($('#fJumlah').value, 10);
  const info = $('#fInfoSoal');
  if (!paket.trim() || !kelas.trim() || !subtes.trim()) info.innerHTML = 'Isi kelas dan sub-tes untuk melihat paket yang tersedia di daftar_soal.';
  else if (!n) info.innerHTML = '<span class="teks-catatan">Belum ada soal untuk paket ini di kelas ' + esc(kelas) + ', sub-tes ' + esc(subtes) + '.</span>';
  else info.innerHTML = n + ' soal tersedia di daftar_soal.' + (jml && n < jml ? ' <span class="teks-catatan">Kurang dari jumlah soal yang diisi (' + jml + ').</span>' : '');

  $('#fGabung').innerHTML = apakahGabung($('#fKategori').value, F.format_nilai)
    ? '<div class="kotak info" style="margin:8px 0 0">Kategori ini termasuk ujian gabungan SKD. Baris dengan kategori dan paket yang sama dikerjakan siswa sekaligus dalam satu halaman, dengan urutan sesuai urutan baris di sheet (baris baru masuk paling bawah).</div>' : '';
  $('#fInfoNilai').textContent = INFO_NILAI[F.format_nilai] || '';

  $('#fJadwal').style.display = F.pakaiJadwal ? '' : 'none';
  $('#fTanpaJadwal').style.display = F.pakaiJadwal ? 'none' : '';
  const blok = F.format_ujian === 'Blocking Time';
  $$('.bag-akhir').forEach(el => { el.style.display = blok ? 'none' : ''; });
  const ta = $('#fTglAwal').value, ma = $('#fMulai').value, tb = $('#fTglAkhir').value, mb = $('#fAkhir').value;
  const infoJ = $('#fInfoJadwal');
  const durB = parseFloat(($('#fDurasi').value || '').replace(',', '.'));
  if (blok) {
    infoJ.innerHTML = 'Blocking Time: ujian ditutup ' + (durB ? angkaId(durB) + ' menit' : 'sesuai durasi') + ' setelah dibuka' +
      (ta && ma && durB ? ', yaitu pukul ' + jamT(menitKeJam(menitDari(ta + ' ' + ma) + durB)) : '') +
      '. Bila sub-tes sebelumnya di kategori yang sama juga Blocking Time, sub-tes ini otomatis dibuka saat sub-tes itu ditutup; tanggal dan jam mulai cukup diisi pada sub-tes pertama.';
  } else if (ta && ma && tb && mb) {
    const rentang = menitDari(tb + ' ' + mb) - menitDari(ta + ' ' + ma);
    const dur = parseFloat(($('#fDurasi').value || '').replace(',', '.'));
    if (rentang <= 0) infoJ.innerHTML = '<span class="teks-catatan">Waktu selesai harus setelah waktu mulai.</span>';
    else infoJ.innerHTML = 'Terbuka ' + lama(rentang) + '.' + (dur && rentang < dur ? ' <span class="teks-catatan">Lebih pendek dari durasi ' + angkaId(dur) + ' menit; waktu siswa terpotong saat jadwal tutup.</span>' : '');
  } else infoJ.textContent = '';
}

function menitKeJam(m) { m = Math.floor(((m % 1440) + 1440) % 1440); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }

async function simpanFormJadwal() {
  const pakai = F.pakaiJadwal;
  const blok = F.format_ujian === 'Blocking Time';
  const data = {
    kategori: $('#fKategori').value, kelas: $('#fKelas').value, grup: serialGrup(), subtes: $('#fSubtes').value,
    durasi: $('#fDurasi').value, jumlah_soal: $('#fJumlah').value, paket_soal: $('#fPaket').value,
    format_ujian: F.format_ujian, format_nilai: F.format_nilai, status: F.status,
    tgl_awal: pakai ? $('#fTglAwal').value : '', mulai: pakai ? $('#fMulai').value : '',
    tgl_akhir: pakai ? (blok ? F.asalAkhir.tgl : $('#fTglAkhir').value) : '', akhir: pakai ? (blok ? F.asalAkhir.jam : $('#fAkhir').value) : '',
  };
  $('#fGalat').innerHTML = '';
  const arg = { data: data };
  if (F.mode === 'ubah') { arg.baris = F.j.baris; arg.fp = F.j.fp; }
  const r = await kirim('simpanJadwal', arg, { tombol: $('#fSimpan'), galat: $('#fGalat') });
  if (r && r.ok) {
    tutupLembar(); render(); toast(r.pesan);
    const baru = r.baris && $('.uj[data-baris="' + r.baris + '"]');
    if (baru) baru.scrollIntoView({ block: 'center' });
  }
}

/* =========================================================================
 *  6. PESERTA
 * ========================================================================= */
const cariP = b => S.data.peserta.find(p => p.baris === b);

function tampilPeserta() {
  const d = S.data;
  $('#isi').innerHTML =
    '<div class="alat">' +
      '<label class="cari">' + ik('cari') + '<span class="sr">Cari peserta</span><input id="pCari" class="form-control" type="search" autocomplete="off" placeholder="Cari nama, username, atau sekolah" value="' + esc(S.fP.cari) + '"></label>' +
      '<select id="pKelas" class="form-select isian pilih-kecil" aria-label="Saring kelas"><option value="">Semua kelas</option>' +
        d.ref.kelas.filter(k => d.peserta.some(p => kunci(p.kelas) === kunci(k))).map(k => '<option value="' + esc(k) + '"' + (S.fP.kelas === k ? ' selected' : '') + '>Kelas ' + esc(k) + '</option>').join('') + '</select>' +
      '<select id="pGrup" class="form-select isian pilih-kecil" aria-label="Saring grup"></select>' +
    '</div>' +
    '<div class="alat">' +
      '<button class="btn btn-primary-custom" type="button" id="pTambah">' + ik('tambah') + 'Tambah peserta</button>' +
      '<button class="btn btn-secondary-custom" type="button" id="pImpor">' + ik('unggah') + 'Impor dari Excel</button>' +
      '<button class="btn btn-secondary-custom" type="button" id="pCetak">' + ik('cetak') + 'Cetak kartu</button>' +
    '</div>' +
    '<div id="pBanner"></div><div class="ringkas" id="pRingkas"></div><div id="pDaftar"></div>';
  $('#pCari').oninput = e => { S.fP.cari = e.target.value; S.batasP = 100; daftarPeserta(); };
  $('#pKelas').onchange = e => { S.fP.kelas = e.target.value; S.fP.grup = ''; S.batasP = 100; isiPilihanGrup(); daftarPeserta(); };
  $('#pGrup').onchange = e => { S.fP.grup = e.target.value; S.batasP = 100; daftarPeserta(); };
  $('#pTambah').onclick = () => formPeserta(null);
  $('#pImpor').onclick = () => imporPeserta();
  $('#pCetak').onclick = () => pilihCetak();
  isiPilihanGrup();
  daftarPeserta();
}

function isiPilihanGrup() {
  const d = S.data;
  const grups = S.fP.kelas ? (d.ref.grupKelas[kunci(S.fP.kelas)] || []) : d.ref.semuaGrup.filter(g => d.peserta.some(p => kunci(p.grup) === kunci(g)));
  $('#pGrup').innerHTML = '<option value="">Semua grup</option>' + grups.map(g => '<option value="' + esc(g) + '"' + (S.fP.grup === g ? ' selected' : '') + '>' + esc(g) + '</option>').join('');
}

function pesertaTersaring() {
  const f = S.fP, q = kunci(f.cari);
  return S.data.peserta.filter(p =>
    (!f.kelas || kunci(p.kelas) === kunci(f.kelas)) && (!f.grup || kunci(p.grup) === kunci(f.grup)) &&
    (!f.ganda || p.ganda) && (!q || kunci([p.nama, p.username, p.asal, p.grup].join(' ')).includes(q))
  ).sort((a, b) => urut(a.kelas, b.kelas) || urut(a.grup, b.grup) || urut(a.nama, b.nama));
}

function daftarPeserta() {
  const d = S.data;
  const ganda = d.peserta.filter(p => p.ganda);
  if (!ganda.length) S.fP.ganda = false;
  $('#pBanner').innerHTML = ganda.length ? '<div class="kotak galat"><b>' + new Set(ganda.map(p => kunci(p.username))).size + ' username tercatat lebih dari sekali</b>' +
    'Peserta dengan username ganda tidak bisa login sampai salah satunya diubah.' +
    '<div><button type="button" class="btn btn-secondary-custom" id="pGanda">' + (S.fP.ganda ? 'Tampilkan semua peserta' : 'Tampilkan yang ganda') + '</button></div></div>' : '';
  if ($('#pGanda')) $('#pGanda').onclick = () => { S.fP.ganda = !S.fP.ganda; daftarPeserta(); };

  const list = pesertaTersaring();
  const nKelas = new Set(list.map(p => kunci(p.kelas))).size;
  $('#pRingkas').innerHTML = '<span>' + list.length + ' peserta' + (nKelas > 1 ? ' di ' + nKelas + ' kelas' : '') + '</span>' +
    '<button type="button" class="saklar" id="pPin" aria-pressed="' + S.pin + '"><i></i>Tampilkan PIN</button>';
  $('#pPin').onclick = () => { S.pin = !S.pin; daftarPeserta(); };

  const el = $('#pDaftar');
  if (!d.peserta.length) {
    el.innerHTML = '<div class="kosong"><b>Belum ada peserta</b>Tambahkan satu per satu, atau tempel banyak sekaligus dari Excel.</div>';
    return;
  }
  if (!list.length) { el.innerHTML = '<div class="kosong"><b>Tidak ada yang cocok</b>Ubah kata pencarian atau saringan kelas dan grup.</div>'; return; }
  const tampil = list.slice(0, S.batasP);
  el.innerHTML = tampil.map(p =>
    '<button type="button" class="ps" data-baris="' + p.baris + '">' +
      '<span class="ps-nama">' + esc(p.nama || '(tanpa nama)') + (p.ganda ? '<span class="ganda">ganda</span>' : '') + '</span>' +
      '<span class="ps-info">Kelas ' + esc(p.kelas) + (p.grup ? ', ' + esc(p.grup) : '') + (p.asal ? ', ' + esc(p.asal) : '') + '</span>' +
      '<span class="ps-akun"><span class="u">' + esc(p.username) + '</span><span class="pin">' + (S.pin ? esc(p.pin) : '•'.repeat(Math.min(8, p.pin.length || 6))) + '</span></span>' +
    '</button>').join('') +
    (list.length > tampil.length ? '<button type="button" class="btn btn-link lagi" id="pLagi">Tampilkan ' + Math.min(100, list.length - tampil.length) + ' lagi</button>' : '');
  $$('#pDaftar .ps').forEach(b => b.onclick = () => formPeserta(cariP(+b.dataset.baris)));
  if ($('#pLagi')) $('#pLagi').onclick = () => { S.batasP += 100; daftarPeserta(); };
}

function pinAcak() {
  const n = S.data.konfig.panjangPin, a = new Uint8Array(n * 2);
  let s = '';
  while (s.length < n) { crypto.getRandomValues(a); for (const b of a) { if (b < 250 && s.length < n) s += b % 10; } }
  return s;
}

/** Username berikutnya mengikuti pola yang paling banyak dipakai (mis. ssc2647 → ssc2648). */
function usernameBerikutnya(kelas) {
  const dasar = S.data.peserta.filter(p => !kelas || kunci(p.kelas) === kunci(kelas));
  const pola = {};
  (dasar.length ? dasar : S.data.peserta).forEach(p => {
    const m = String(p.username).match(/^(.*?)(\d+)$/);
    if (!m) return;
    const k = m[1] + '|' + m[2].length;
    const o = pola[k] || (pola[k] = { awal: m[1], lebar: m[2].length, n: 0, maks: 0 });
    o.n++; o.maks = Math.max(o.maks, +m[2]);
  });
  const terpilih = Object.values(pola).sort((a, b) => b.n - a.n)[0];
  if (!terpilih) return '';
  const dipakai = new Set(S.data.peserta.map(p => kunci(p.username)));
  let i = terpilih.maks + 1, u;
  do { u = terpilih.awal + String(i).padStart(terpilih.lebar, '0'); i++; } while (dipakai.has(kunci(u)));
  return u;
}

function formPeserta(p, bawaan) {
  const d = S.data, baru = !p;
  const asal = p || Object.assign({ username: '', pin: pinAcak(), nama: '', kelas: S.fP.kelas || '', grup: S.fP.grup || '', asal: '' }, bawaan || {});
  const kunciUser = !baru && p.jawaban > 0 && !p.ganda;
  const isi =
    '<div id="gGalat"></div>' +
    (!baru && p.ganda ? '<div class="kotak galat"><b>Username ganda</b>Username ini juga dipakai ' + gandaLain(p) + ', sehingga keduanya tidak bisa login. Ubah username pada baris yang keliru, biasanya baris yang ditambahkan belakangan.' +
      (p.jawaban ? ' Riwayat ' + p.jawaban + ' ujian tetap milik username ' + esc(p.username) + '.' : '') + '</div>' : '') +
    '<div class="medan"><label for="gNama">Nama siswa</label><input class="form-control isian" id="gNama" autocomplete="off" value="' + esc(asal.nama) + '"></div>' +
    '<div class="baris2">' +
      '<div class="medan"><label for="gKelas">Kelas</label><input class="form-control isian" id="gKelas" list="dlKelasP" autocomplete="off" value="' + esc(asal.kelas) + '">' + opsiDatalist('dlKelasP', d.ref.kelas) + '</div>' +
      '<div class="medan"><label for="gGrup">Grup</label><input class="form-control isian" id="gGrup" list="dlGrupP" autocomplete="off" value="' + esc(asal.grup) + '"><datalist id="dlGrupP"></datalist></div>' +
    '</div>' +
    '<div class="medan"><label for="gAsal">Asal sekolah</label><input class="form-control isian" id="gAsal" list="dlAsal" autocomplete="off" value="' + esc(asal.asal) + '">' + opsiDatalist('dlAsal', d.ref.asal) + '</div>' +
    '<div class="kelompok"><h3>Akun login</h3>' +
      '<div class="medan"><label for="gUser">Username (ID peserta)</label><div class="dengan-tombol"><input class="form-control isian" id="gUser" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(asal.username) + '"' + (kunciUser ? ' disabled' : '') + '>' +
        (baru ? '<button type="button" class="btn btn-secondary-custom" id="gUserAuto">Nomor berikutnya</button>' : '') + '</div>' +
        (kunciUser ? '<div class="bantu">Tidak bisa diubah karena sudah tercatat di ' + p.jawaban + ' ujian.</div>' : '<div class="bantu">Harus unik dan tanpa spasi.</div>') + '</div>' +
      '<div class="medan"><label for="gPin">PIN</label><div class="dengan-tombol"><input class="form-control isian angka" id="gPin" inputmode="numeric" autocomplete="off" value="' + esc(asal.pin) + '">' +
        '<button type="button" class="btn btn-secondary-custom" id="gPinAcak">' + ik('muat') + 'Acak</button></div><div class="bantu">Disarankan ' + d.konfig.panjangPin + ' digit acak.</div></div>' +
    '</div>' +
    (!baru ? '<div class="aksi-lain">' +
      '<button type="button" id="gCetak">' + ik('cetak') + '<span>Cetak kartu login<small>Kartu berisi username dan PIN yang tersimpan</small></span></button>' +
      '<button type="button" id="gHapus" class="merah"' + (kunciUser ? ' disabled' : '') + '>' + ik('hapus') + '<span>Hapus peserta<small>' +
        (kunciUser ? 'Sudah punya ' + p.jawaban + ' catatan ujian, tidak bisa dihapus' : 'Menghapus baris ' + p.baris + ' dari sheet peserta') + '</small></span></button>' +
    '</div>' : '');
  bukaLembar(baru ? 'Tambah peserta' : (p.nama || p.username), isi,
    '<button type="button" class="btn btn-secondary-custom" id="gBatal">Batal</button><button type="button" class="btn btn-primary-custom" id="gSimpan">' + (baru ? 'Simpan peserta' : 'Simpan perubahan') + '</button>');

  const isiGrup = () => {
    const kk = kunci($('#gKelas').value);
    const g = kk && d.ref.grupKelas[kk] ? d.ref.grupKelas[kk] : d.ref.semuaGrup;
    $('#dlGrupP').innerHTML = g.map(x => '<option value="' + esc(x) + '">').join('');
  };
  isiGrup();
  $('#gKelas').addEventListener('input', isiGrup);
  $('#gBatal').onclick = tutupLembar;
  $('#gPinAcak').onclick = () => { $('#gPin').value = pinAcak(); };
  if ($('#gUserAuto')) $('#gUserAuto').onclick = () => { const u = usernameBerikutnya($('#gKelas').value); if (u) $('#gUser').value = u; else toast('Belum ada pola username yang bisa diikuti.'); };
  if ($('#gCetak')) $('#gCetak').onclick = () => cetakKartu([p]);
  if ($('#gHapus')) $('#gHapus').onclick = async () => {
    const yakin = await popup({ jenis: 'bahaya', judul: 'Hapus ' + (p.nama || p.username) + '?', pesan: 'Baris ' + p.baris + ' dihapus dari sheet peserta. Akun ' + p.username + ' tidak bisa login lagi.', tombol: [{ label: 'Batal' }, { label: 'Hapus', gaya: 'bahaya', nilai: true }] });
    if (!yakin) return;
    const r = await kirim('hapusPeserta', { baris: p.baris, fp: p.fp }, { tombol: $('#gHapus'), judulKonfirmasi: 'Username ini dipakai dua baris', labelLanjut: 'Tetap hapus', gayaLanjut: 'bahaya' });
    if (r && r.ok) { tutupLembar(); render(); toast(r.pesan); }
  };
  $('#gSimpan').onclick = async () => {
    const data = { username: $('#gUser').value, pin: $('#gPin').value, nama: $('#gNama').value, kelas: $('#gKelas').value, grup: $('#gGrup').value, asal: $('#gAsal').value };
    $('#gGalat').innerHTML = '';
    if (baru) {
      const r = await kirim('tambahPeserta', { daftar: [data] }, { tombol: $('#gSimpan'), galat: $('#gGalat') });
      if (r && r.hasil) { const e = r.hasil[0].errors; if (e.length) tampilGalat($('#gGalat'), e); }
      if (r && r.ok) { render(); suksesPeserta(r.baru[0], r.grupBaru); }
    } else {
      const r = await kirim('ubahPeserta', { baris: p.baris, fp: p.fp, data: data }, { tombol: $('#gSimpan'), galat: $('#gGalat') });
      if (r && r.ok) { tutupLembar(); render(); toast(r.pesan); }
    }
  };
}

function gandaLain(p) {
  const lain = S.data.peserta.filter(x => x.baris !== p.baris && kunci(x.username) === kunci(p.username));
  return lain.map(x => esc(x.nama || 'peserta lain') + ' (baris ' + x.baris + ')').join(', ') || 'peserta lain';
}

function suksesPeserta(p, grupBaru) {
  bukaLembar('Peserta tersimpan',
    '<p style="margin:0 0 4px"><b>' + esc(p.nama) + '</b></p><div class="bantu" style="margin:0">Kelas ' + esc(p.kelas) + (p.grup ? ', ' + esc(p.grup) : '') + '</div>' +
    '<div class="akun-besar"><div><span>Username</span><b>' + esc(p.username) + '</b></div><div><span>PIN</span><b>' + esc(p.pin) + '</b></div></div>' +
    catatanGrupBaru(grupBaru) +
    '<div class="aksi-lain"><button type="button" id="sCetak">' + ik('cetak') + '<span>Cetak kartu login</span></button></div>',
    '<button type="button" class="btn btn-secondary-custom" id="sSelesai">Selesai</button><button type="button" class="btn btn-primary-custom" id="sLagi">' + ik('tambah') + 'Tambah lagi</button>');
  $('#sSelesai').onclick = tutupLembar;
  $('#sCetak').onclick = () => cetakKartu([p]);
  $('#sLagi').onclick = () => formPeserta(null, { kelas: p.kelas, grup: p.grup, asal: p.asal });
}

function catatanGrupBaru(g) {
  if (!g || !g.length) return '';
  return '<div class="kotak catatan"><b>Grup baru: ' + g.map(esc).join(', ') + '</b>Jalankan <code>pasangPilihanGrup()</code> di proyek web app siswa agar grup ini muncul di dropdown kolom grup setup_ujian.</div>';
}

/* ---------- Impor dari Excel ---------- */
let I = { teks: '', rows: [], hasil: null, grupBaru: [] };

function uraiTempel(teks) {
  const baris = teks.replace(/\r/g, '').split('\n').filter(b => b.trim());
  if (!baris.length) return [];
  const pemisah = baris.some(b => b.includes('\t')) ? '\t' : (baris[0].includes(';') ? ';' : ',');
  let rows = baris.map(b => b.split(pemisah).map(s => s.trim().replace(/^"(.*)"$/, '$1')));
  if (/^(username|id|id peserta)$/i.test(rows[0][0] || '')) rows = rows.slice(1);
  return rows.map(r => ({ username: r[0] || '', pin: r[1] || '', nama: r[2] || '', kelas: r[3] || '', grup: r[4] || '', asal: r[5] || '' }));
}

function imporPeserta() {
  bukaLembar('Impor peserta dari Excel',
    '<div id="iGalat"></div>' +
    '<p class="bantu" style="margin-top:0">Salin baris dari Excel atau Google Sheets, lalu tempel di bawah. Urutan kolomnya sama dengan sheet peserta:</p>' +
    '<div class="urutan-kolom"><span>username</span><span>PIN</span><span>nama_siswa</span><span>kelas</span><span>grup</span><span>asal_sekolah</span></div>' +
    '<ul class="bantu" style="padding-left:18px;margin:0 0 12px"><li>PIN boleh dikosongkan; dibuat acak ' + S.data.konfig.panjangPin + ' digit.</li><li>Baris judul yang ikut tertempel dilewati otomatis.</li><li>Belum ada yang disimpan sebelum Anda menekan Simpan di langkah berikutnya.</li></ul>' +
    '<label class="sr" for="iTeks">Data peserta</label><textarea class="form-control isian" id="iTeks" spellcheck="false" placeholder="ssc2650&#9;&#9;Nama Siswa&#9;12&#9;PTK-G1&#9;SMAN 1 Padangsidimpuan">' + esc(I.teks) + '</textarea>',
    '<button type="button" class="btn btn-secondary-custom" id="iBatal">Batal</button><button type="button" class="btn btn-primary-custom" id="iPeriksa">Periksa data</button>');
  $('#iBatal').onclick = tutupLembar;
  $('#iPeriksa').onclick = async () => {
    I.teks = $('#iTeks').value;
    I.rows = uraiTempel(I.teks);
    if (!I.rows.length) { tampilGalat($('#iGalat'), ['Belum ada data yang ditempel.']); return; }
    const t = $('#iPeriksa');
    t.disabled = true; t.innerHTML = '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Memeriksa…';
    try {
      const r = await panggil('periksaPeserta', { daftar: I.rows });
      I.hasil = r.hasil; I.grupBaru = r.grupBaru;
      pratinjauImpor();
    } catch (e) { tampilGalat($('#iGalat'), [pesanGalat(e)]); t.disabled = false; t.textContent = 'Periksa data'; }
  };
}

function pratinjauImpor() {
  const nSalah = I.hasil.filter(h => h.errors.length).length;
  const nCatat = I.hasil.filter(h => !h.errors.length && h.warnings.length).length;
  const siap = I.rows.length - nSalah;
  const ringkas = nSalah
    ? '<div class="kotak galat"><b>' + nSalah + ' dari ' + I.rows.length + ' baris perlu diperbaiki</b>Perbaiki di Excel, salin ulang, lalu tempel lagi. Tidak ada yang disimpan sampai semua baris benar.</div>'
    : '<div class="kotak info"><b>' + siap + ' peserta siap disimpan</b>' + (nCatat ? nCatat + ' baris punya catatan (kuning); tetap bisa disimpan.' : 'Semua baris lolos pemeriksaan.') + '</div>';
  const urutkan = I.rows.map((r, i) => ({ r, h: I.hasil[i], i })).sort((a, b) => (b.h.errors.length - a.h.errors.length) || (b.h.warnings.length - a.h.warnings.length) || (a.i - b.i));
  const tabel = '<div class="tabel-bungkus"><table class="table table-sm table-bordered table-hover align-middle tabel"><thead><tr><th>#</th><th>Catatan</th><th>Username</th><th>PIN</th><th>Nama</th><th>Kelas</th><th>Grup</th><th>Asal sekolah</th></tr></thead><tbody>' +
    urutkan.map(({ r, h, i }) => '<tr class="' + (h.errors.length ? 'salah' : '') + '"><td>' + (i + 1) + '</td><td class="cat">' +
      (h.errors.length || h.warnings.length ? h.errors.map(e => '<div class="e">' + esc(e) + '</div>').join('') + h.warnings.map(w => '<div class="w">' + esc(w) + '</div>').join('') : '<span class="ok">Siap</span>') +
      '</td><td>' + esc(r.username) + '</td><td>' + (h.pinOtomatis ? '<i class="bantu">acak</i>' : esc(r.pin)) + '</td><td>' + esc(r.nama) + '</td><td>' + esc(r.kelas) + '</td><td>' + esc(r.grup) + '</td><td>' + esc(r.asal) + '</td></tr>').join('') +
    '</tbody></table></div>';
  bukaLembar('Periksa ' + I.rows.length + ' peserta', '<div id="iGalat"></div>' + ringkas + catatanGrupBaru(I.grupBaru) + tabel,
    '<button type="button" class="btn btn-secondary-custom" id="iUbah">Ubah tempelan</button><button type="button" class="btn btn-primary-custom" id="iSimpan"' + (nSalah ? ' disabled>Simpan peserta' : '>Simpan ' + siap + ' peserta') + '</button>');
  $('#iUbah').onclick = imporPeserta;
  $('#iSimpan').onclick = async () => {
    const r = await kirim('tambahPeserta', { daftar: I.rows }, { tombol: $('#iSimpan'), galat: $('#iGalat'), judulKonfirmasi: 'Ada catatan pada beberapa baris', labelLanjut: 'Tetap simpan' });
    if (r && r.hasil && !r.ok) { I.hasil = r.hasil; I.grupBaru = r.grupBaru || []; pratinjauImpor(); return; }
    if (r && r.ok) {
      I = { teks: '', rows: [], hasil: null, grupBaru: [] };
      render();
      const baru = r.baru;
      bukaLembar('Impor selesai',
        '<div class="kotak info"><b>' + esc(r.pesan) + '</b>Peserta baru langsung tertulis di sheet peserta.</div>' + catatanGrupBaru(r.grupBaru) +
        '<div class="aksi-lain"><button type="button" id="iCetak">' + ik('cetak') + '<span>Cetak kartu peserta baru<small>' + baru.length + ' kartu, 10 per halaman A4</small></span></button></div>',
        '<button type="button" class="btn btn-primary-custom" id="iSelesai">Selesai</button>');
      $('#iSelesai').onclick = tutupLembar;
      $('#iCetak').onclick = () => cetakKartu(baru);
    }
  };
}

/* ---------- Cetak kartu login ---------- */
function pilihCetak() {
  const tersaring = pesertaTersaring();
  const f = S.fP;
  const ket = [f.kelas ? 'kelas ' + f.kelas : '', f.grup ? 'grup ' + f.grup : '', f.cari ? 'pencarian "' + f.cari + '"' : ''].filter(Boolean).join(', ');
  bukaLembar('Cetak kartu login',
    '<p class="bantu" style="margin-top:0">Kartu berisi nama, kelas, username, dan PIN; 10 kartu per halaman A4 dengan garis potong. Di HP, pilih <b>Simpan sebagai PDF</b> pada jendela cetak.</p>' +
    '<div class="aksi-lain">' +
      '<button type="button" id="cSaring">' + ik('cetak') + '<span>Sesuai saringan (' + tersaring.length + ' kartu)<small>' + esc(ket || 'Tanpa saringan: semua peserta') + '</small></span></button>' +
      (ket ? '<button type="button" id="cSemua">' + ik('cetak') + '<span>Semua peserta (' + S.data.peserta.length + ' kartu)</span></button>' : '') +
    '</div>' + (S.data.link ? '' : '<p class="bantu">Alamat portal siswa bisa ikut dicetak di kartu: isi <code>LINK_UJIAN</code> di Kode.gs.</p>'),
    '<button type="button" class="btn btn-secondary-custom" id="cBatal">Batal</button>');
  $('#cBatal').onclick = tutupLembar;
  $('#cSaring').onclick = () => cetakKartu(tersaring);
  if ($('#cSemua')) $('#cSemua').onclick = () => cetakKartu(S.data.peserta.slice().sort((a, b) => urut(a.kelas, b.kelas) || urut(a.grup, b.grup) || urut(a.nama, b.nama)));
}

function cetakKartu(list) {
  if (!list.length) { toast('Tidak ada kartu untuk dicetak.'); return; }
  const d = S.data;
  $('#cetak').innerHTML = '<div class="kartu-grid">' + list.map(p =>
    '<div class="kartu"><div class="k-atas"><b>Kartu Login CBT</b><span>' + esc(d.lembaga) + '</span></div>' +
    '<div class="k-nama">' + esc(p.nama) + '</div><div class="k-kelas">Kelas ' + esc(p.kelas) + (p.grup ? ', ' + esc(p.grup) : '') + '</div>' +
    '<div class="k-akun"><div><span>ID Peserta</span><b>' + esc(p.username) + '</b></div><div><span>PIN</span><b>' + esc(p.pin) + '</b></div></div>' +
    (d.link ? '<div class="k-link">' + esc(d.link) + '</div>' : '') + '</div>').join('') + '</div>';
  document.body.classList.add('mode-cetak');
  const selesai = () => { document.body.classList.remove('mode-cetak'); window.removeEventListener('afterprint', selesai); };
  window.addEventListener('afterprint', selesai);
  setTimeout(() => window.print(), 80);
}

/* =========================================================================
 *  7. KELOLA SOAL
 * ========================================================================= */
const HURUF = ['A', 'B', 'C', 'D', 'E'];
const kunciPk = x => kunci(x.paket) + '|' + kunci(x.kelas) + '|' + kunci(x.subtes);
const samaPk = (a, b) => !!a && !!b && kunciPk(a) === kunciPk(b);

function terimaSoal(r) {
  if (!r) return;
  if (r.bank) S.bank = r.bank;
  if (r.paket && samaPk(r.paket, S.pk)) S.isiPk = r.paket;
}

async function muatBank(tenang) {
  if (!tenang) $('#isi').innerHTML = '<div class="memuat"><span class="spinner-border text-teal" aria-hidden="true"></span>Membaca daftar_soal…</div>';
  try {
    const r = await panggil('ambilBankSoal');
    S.bank = r.bank;
    if (S.tab === 'soal') render();
  } catch (e) {
    $('#isi').innerHTML = '<div class="kotak galat" style="margin-top:12px"><b>Bank soal belum bisa dimuat</b>' + esc(pesanGalat(e)) +
      '<div><button class="btn btn-secondary-custom" type="button" id="cobaSoal">Coba lagi</button></div></div>';
    $('#cobaSoal').onclick = () => muatBank();
  }
}

async function bukaPaket(pk) {
  S.pk = { paket: pk.paket, kelas: pk.kelas, subtes: pk.subtes };
  S.isiPk = null; S.fSl = 'semua';
  render(); window.scrollTo(0, 0);
  try {
    const r = await panggil('ambilSoal', S.pk);
    if (samaPk(r, S.pk)) { S.isiPk = r; render(); }
  } catch (e) {
    $('#isi').innerHTML = '<div class="kotak galat" style="margin-top:12px"><b>Soal belum bisa dimuat</b>' + esc(pesanGalat(e)) + '</div>';
  }
}

function tampilSoal() {
  if (!S.bank) { muatBank(); return; }
  if (S.pk) tampilIsiPaket(); else tampilBank();
}

/* ---------- daftar paket ---------- */
function statusPaket(daftar) {
  const p = daftar.map(x => x.pakai);
  if (p.some(x => x.berjalan)) return { kelas: 'p-berlangsung', label: 'Ujian berjalan' };
  if (p.some(x => x.kunciDibuka)) return { kelas: 'p-selesai', label: 'Kunci sudah dibuka' };
  if (p.some(x => x.selesai)) return { kelas: 'p-tanpa', label: 'Sudah dikerjakan' };
  if (p.some(x => x.ujian.length)) return { kelas: 'p-akan', label: 'Dijadwalkan' };
  return { kelas: 'p-baru', label: 'Belum dipakai' };
}

function tampilBank() {
  const kelas = [...new Set(S.bank.map(b => b.kelas))].sort(urut);
  $('#isi').innerHTML =
    '<div class="alat">' +
      '<label class="cari">' + ik('cari') + '<span class="sr">Cari paket</span><input id="sCari" class="form-control" type="search" autocomplete="off" placeholder="Cari paket atau sub-tes" value="' + esc(S.fS.cari) + '"></label>' +
      '<select id="sKelas" class="form-select isian pilih-kecil" aria-label="Saring kelas"><option value="">Semua kelas</option>' +
        kelas.map(k => '<option value="' + esc(k) + '"' + (S.fS.kelas === k ? ' selected' : '') + '>Kelas ' + esc(k) + '</option>').join('') + '</select>' +
    '</div>' +
    '<div class="alat">' +
      '<button class="btn btn-primary-custom" type="button" id="sTambah">' + ik('tambah') + 'Tambah soal</button>' +
      '<button class="btn btn-secondary-custom" type="button" id="sImpor">' + ik('unggah') + 'Impor dari Excel</button>' +
    '</div>' +
    (S.peran === 'Pengajar' ? '<div class="kotak info"><b>Soal ' + esc(ringkasAksesTampil()) + '</b>Akun pengajar hanya mengelola soal mapel ini. Soal yang disimpan langsung masuk daftar_soal.</div>' : '') +
    '<div id="sDaftar"></div>';
  $('#sCari').oninput = e => { S.fS.cari = e.target.value; daftarBank(); };
  $('#sKelas').onchange = e => { S.fS.kelas = e.target.value; daftarBank(); };
  $('#sTambah').onclick = () => formSoal(null);
  $('#sImpor').onclick = () => imporSoalForm();
  daftarBank();
}

function daftarBank() {
  const q = kunci(S.fS.cari);
  const cocok = S.bank.filter(b => (!S.fS.kelas || kunci(b.kelas) === kunci(S.fS.kelas)) &&
    (!q || kunci(b.paket + ' ' + b.subtes + ' kelas ' + b.kelas).includes(q)));
  const kelompok = [];
  cocok.forEach(b => {
    const k = kunci(b.paket) + '|' + kunci(b.kelas);
    let g = kelompok.find(x => x.k === k);
    if (!g) { g = { k: k, paket: b.paket, kelas: b.kelas, daftar: [] }; kelompok.push(g); }
    g.daftar.push(b);
  });
  // paket yang sedang/akan dipakai di atas
  const bobot = g => { const s = statusPaket(g.daftar).label; return s === 'Ujian berjalan' ? 0 : s === 'Dijadwalkan' ? 1 : s === 'Belum dipakai' ? 2 : 3; };
  kelompok.sort((a, b) => bobot(a) - bobot(b) || urut(a.paket, b.paket) || urut(a.kelas, b.kelas));
  const el = $('#sDaftar');
  if (!S.bank.length) {
    el.innerHTML = S.peran === 'Pengajar'
      ? '<div class="kosong"><b>Belum ada soal untuk mapel Anda</b>Tambah soal satu per satu, atau tempel banyak soal sekaligus dari Excel.</div>'
      : '<div class="kosong"><b>daftar_soal masih kosong</b>Tambah soal satu per satu, atau tempel banyak soal sekaligus dari Excel.</div>';
    return;
  }
  if (!kelompok.length) { el.innerHTML = '<div class="kosong"><b>Tidak ada yang cocok</b>Ubah kata pencarian atau saringan kelas.</div>'; return; }
  const idx = new Map(S.bank.map((b, i) => [b, i]));
  el.innerHTML = kelompok.map(g => {
    const st = statusPaket(g.daftar);
    const ujian = [];
    g.daftar.forEach(b => b.pakai.ujian.forEach(u => { if (!ujian.some(x => x.kategori === u.kategori)) ujian.push(u); }));
    return '<section class="pk"><div class="pk-kepala"><div><b class="pk-nama">' + esc(g.paket) + '</b><span class="pk-kelas">Kelas ' + esc(g.kelas) + '</span></div>' +
      '<span class="pill ' + st.kelas + '">' + st.label + '</span></div>' +
      g.daftar.map(b => {
        const info = [b.jumlah + ' soal', b.nomorAwal ? 'nomor ' + b.nomorAwal + (b.nomorAkhir !== b.nomorAwal ? '–' + b.nomorAkhir : '') : ''];
        if (b.jenis.tkp) info.push(b.jenis.tkp + ' TKP berbobot');
        if (b.jenis.isian) info.push(b.jenis.isian + ' isian');
        const tanda = [];
        if (b.nSalah) tanda.push('<span class="t-salah">' + b.nSalah + ' perlu diperbaiki</span>');
        if (b.nCatatan) tanda.push('<span class="t-catatan">' + b.nCatatan + ' catatan</span>');
        if (b.nomorHilang.length) tanda.push('<span class="t-catatan">nomor ' + b.nomorHilang.slice(0, 3).join(', ') + (b.nomorHilang.length > 3 ? '…' : '') + ' tidak ada</span>');
        if (!tanda.length) tanda.push('<span class="t-ok">' + ik('cek') + '</span>');
        return '<button type="button" class="pk-sub" data-i="' + idx.get(b) + '"><span class="pk-sub-nama">' + esc(b.subtes) + '</span>' +
          '<span class="pk-sub-info">' + esc(info.filter(Boolean).join(', ')) + '</span><span class="pk-sub-tanda">' + tanda.join('') + '</span></button>';
      }).join('') +
      '<div class="pk-kaki"><span>' + (ujian.length ? 'Dipakai: ' + ujian.slice(0, 2).map(u => esc(u.kategori) + ' (' + LABEL_K[u.keadaan].toLowerCase() + ')').join(', ') + (ujian.length > 2 ? ', +' + (ujian.length - 2) : '') : 'Belum dipakai di setup_ujian') + '</span>' +
      '<button type="button" class="btn btn-secondary-custom" data-salin="' + idx.get(g.daftar[0]) + '">' + ik('salin') + 'Salin ke paket baru</button></div></section>';
  }).join('');
  $$('#sDaftar .pk-sub').forEach(b => b.onclick = () => bukaPaket(S.bank[+b.dataset.i]));
  $$('#sDaftar [data-salin]').forEach(b => b.onclick = () => salinPaketForm(S.bank[+b.dataset.salin]));
}

/* ---------- soal dalam satu paket ---------- */
function teksPolos(html) {
  const doc = new DOMParser().parseFromString('<div>' + String(html || '') + '</div>', 'text/html');
  doc.querySelectorAll('img').forEach(i => i.replaceWith('[gambar] '));
  doc.querySelectorAll('br,p,div,li,tr').forEach(x => x.append(' '));
  return doc.body.textContent.replace(/\\\(|\\\)|\\\[|\\\]|\$\$/g, '').replace(/\s+/g, ' ').trim();
}

function tagKunci(s) {
  if (s.jenis === 'isian' && s.opsi.slice(1).some(o => o.trim())) return '<span class="tag">Opsi A kosong</span>';
  if (s.jenis === 'isian') return '<span class="tag kunci">Isian: ' + esc(s.kunci_isian.split('|').join(' | ') || '?') + '</span>';
  if (s.jenis === 'tkp') return '<span class="tag kunci">TKP ' + esc(s.bobot_tkp.replace(/[,;]\s*/g, ' ')) + '</span>';
  return '<span class="tag kunci">Kunci ' + esc(s.kunci || '?') + '</span>';
}

function kotakPemakaian(p) {
  let h = '';
  if (p.berjalan) h += '<div class="kotak info"><b>Ujian yang memakai paket ini sedang berjalan</b>Soal tidak bisa ditambah, dihapus, atau diganti nomornya. Perbaikan teks dan kunci terlihat siswa paling lambat 5 menit.</div>';
  else if (p.jawaban) h += '<div class="kotak catatan"><b>Sudah dikerjakan ' + p.jawaban + ' kali</b>Jawaban siswa disimpan per nomor soal, jadi menambah, menghapus, atau mengganti nomor membuat rekap ujian lama ikut berubah. Untuk ujian baru, salin ke paket baru.</div>';
  if (p.kunciDibuka) h += '<div class="kotak catatan"><b>Kunci sudah dibuka ke siswa</b>Sejak ' + esc(waktuSingkat(p.kunciDibuka)) + '. Jangan dipakai ulang untuk ujian baru.</div>';
  if (p.ujian.length) h += '<div class="bantu" style="margin:-4px 0 12px">Dipakai di setup_ujian:<ul class="dipakai">' + p.ujian.map(u =>
    '<li>' + esc(u.kategori) + ', ' + esc(teksGrup(u.grup)) + ' (' + LABEL_K[u.keadaan].toLowerCase() + (u.waktuAwal ? ', ' + esc(waktuSingkat(u.waktuAwal)) : '') + ')</li>').join('') + '</ul></div>';
  return h;
}

function waktuSingkat(s) { const t = bagiTgl(s.slice(0, 10)); return t.d + ' ' + BULAN[t.m - 1] + ' ' + t.y + ', ' + jamT(s.slice(11)); }

function tampilIsiPaket() {
  const x = S.isiPk;
  const pk = S.pk;
  let h = '<button type="button" class="kembali" id="sKembali">' + ik('kiri') + 'Semua paket</button>' +
    '<h2 class="pk-judul">' + esc(pk.subtes) + '</h2>' +
    '<div class="pk-subjudul">' + esc(teksPaket(pk.paket)) + ', kelas ' + esc(pk.kelas) + (x ? ', ' + x.soal.length + ' soal' : '') + '</div>';
  if (!x) { $('#isi').innerHTML = h + '<div class="memuat"><span class="spinner-border text-teal" aria-hidden="true"></span>Memuat soal…</div>'; $('#sKembali').onclick = tutupPaket; return; }
  const nSalah = x.soal.filter(s => s.errors.length).length, nCat = x.soal.filter(s => !s.errors.length && s.warnings.length).length;
  h += kotakPemakaian(x.pakai) +
    (x.nomorHilang.length ? '<div class="kotak catatan">Nomor ' + x.nomorHilang.join(', ') + ' tidak ada di antara nomor ' + (x.soal[0] || {}).nomor + ' sampai ' + (x.nomorBerikutnya - 1) + '.</div>' : '') +
    '<div class="alat">' +
      '<button class="btn btn-primary-custom" type="button" id="sTambahDi"' + (x.pakai.berjalan ? ' disabled' : '') + '>' + ik('tambah') + 'Tambah soal</button>' +
      '<button class="btn btn-secondary-custom" type="button" id="sSalinDi">' + ik('salin') + 'Salin paket</button>' +
    '</div>' +
    '<div class="chips" id="slChips">' + [['semua', 'Semua', x.soal.length], ['salah', 'Perlu diperbaiki', nSalah], ['catatan', 'Ada catatan', nCat]].map(c =>
      '<button type="button" class="chip' + (c[2] ? '' : ' nol') + '" data-f="' + c[0] + '" aria-pressed="' + (S.fSl === c[0]) + '">' + c[1] + ' <span class="n">' + c[2] + '</span></button>').join('') + '</div>' +
    '<div id="slDaftar"></div>';
  $('#isi').innerHTML = h;
  $('#sKembali').onclick = tutupPaket;
  $('#sTambahDi').onclick = () => formSoal(null, x);
  $('#sSalinDi').onclick = () => salinPaketForm(S.bank.find(b => samaPk(b, pk)) || pk);
  $$('#slChips .chip').forEach(b => b.onclick = () => { S.fSl = b.dataset.f; tampilIsiPaket(); });
  const list = x.soal.filter(s => S.fSl === 'salah' ? s.errors.length : S.fSl === 'catatan' ? (!s.errors.length && s.warnings.length) : true);
  $('#slDaftar').innerHTML = list.length ? list.map(s =>
    '<button type="button" class="sl' + (s.errors.length ? ' salah' : '') + '" data-baris="' + s.baris + '"><span class="sl-no">' + esc(s.nomor) + '</span>' +
    '<span class="sl-isi"><span class="sl-teks">' + esc(teksPolos(s.pertanyaan) || '(pertanyaan kosong)') + '</span>' +
    '<span class="sl-meta">' + tagKunci(s) + (s.rumus ? '<span class="tag">berumus</span>' : '') +
      (s.errors.length ? '<span class="t-salah">' + s.errors.length + ' perlu diperbaiki</span>' : s.warnings.length ? '<span class="t-catatan">' + s.warnings.length + ' catatan</span>' : '') +
    '</span></span></button>').join('') : '<div class="kosong"><b>Tidak ada soal di saringan ini</b></div>';
  $$('#slDaftar .sl').forEach(b => b.onclick = () => formSoal(x.soal.find(s => s.baris === +b.dataset.baris), x));
}

function tutupPaket() { S.pk = null; S.isiPk = null; render(); window.scrollTo(0, 0); }

/* ---------- editor soal ---------- */
let G = null;   // keadaan editor soal

function formSoal(s, x) {
  const baru = !s;
  const tkpSubtes = x ? x.pakai.tkp : false;
  const asal = s ? JSON.parse(JSON.stringify(s)) : {
    paket: x ? x.paket : '', kelas: x ? x.kelas : '', subtes: x ? x.subtes : '', nomor: x ? x.nomorBerikutnya : '',
    pertanyaan: '', opsi: ['', '', '', '', ''], kunci: '', kunci_isian: '', bobot_tkp: '', jenis: tkpSubtes ? 'tkp' : 'pg',
  };
  const b = bacaBobot(asal.bobot_tkp);
  // soal rusak (opsi A kosong tetapi opsi lain terisi) dibuka sebagai pilihan ganda agar opsinya terlihat
  if (asal.jenis === 'isian' && asal.opsi.slice(1).some(o => String(o).trim())) asal.jenis = b ? 'tkp' : 'pg';
  G = {
    s: s, x: x, jenis: asal.jenis || 'pg', kunci: asal.kunci, bobot: b || {}, fokus: null,
    terkunci: !!(s && x && x.pakai.berjalan), timer: null,
  };
  if (!b && G.jenis === 'tkp') HURUF.forEach((h, i) => { G.bobot[h] = 5 - i; });
  const letakTampil = !x;
  const d = S.data;
  const opsiBobot = h => '<select class="form-select isian" data-bobot="' + h + '" aria-label="Bobot opsi ' + h + '">' +
    ['', 5, 4, 3, 2, 1].map(v => '<option value="' + v + '"' + (String(G.bobot[h] == null ? '' : G.bobot[h]) === String(v) ? ' selected' : '') + '>' + (v === '' ? '–' : v) + '</option>').join('') + '</select>';
  const isi =
    '<div id="sGalat"></div>' +
    (s && s.rumus ? '<div class="kotak galat"><b>Baris berumus</b>Soal ini berisi rumus spreadsheet, jadi hanya bisa diubah langsung di sheet daftar_soal.</div>' : '') +
    (s && (s.errors.length || s.warnings.length) ? '<div class="kotak ' + (s.errors.length ? 'galat' : 'catatan') + '"><b>' + (s.errors.length ? 'Perlu diperbaiki' : 'Catatan') + '</b><ul>' +
      s.errors.concat(s.warnings).map(m => '<li>' + esc(m) + '</li>').join('') + '</ul></div>' : '') +
    (G.terkunci ? '<div class="kotak info">Ujian yang memakai paket ini sedang berjalan. Nomor dan letak soal dikunci; perbaikan teks dan kunci terlihat siswa paling lambat 5 menit.</div>' : '') +
    (letakTampil ? '' : '<div class="letak"><span><b>' + esc(teksPaket(asal.paket)) + ', kelas ' + esc(asal.kelas) + '</b>' + esc(asal.subtes) + '</span>' +
      (G.terkunci ? '' : '<button type="button" class="btn btn-secondary-custom" id="gLetak">Pindahkan</button>') + '</div>') +
    '<div id="gLetakIsi"' + (letakTampil ? '' : ' hidden') + '>' +
      '<div class="medan"><label for="gPaket">Paket soal</label><input class="form-control isian" id="gPaket" list="dlPaketS" autocomplete="off" value="' + esc(asal.paket) + '">' +
        opsiDatalist('dlPaketS', [...new Set((S.bank || []).map(b => b.paket))]) + '</div>' +
      '<div class="baris2">' +
        '<div class="medan"><label for="gKelasS">Kelas</label><input class="form-control isian" id="gKelasS" list="dlKelasS" autocomplete="off" value="' + esc(asal.kelas) + '">' + opsiDatalist('dlKelasS', d.ref.kelas) + '</div>' +
        '<div class="medan"><label for="gSubtes">Sub-tes</label><input class="form-control isian" id="gSubtes" list="dlSubtesS" autocomplete="off" value="' + esc(asal.subtes) + '">' + opsiDatalist('dlSubtesS', d.ref.subtes) + '</div>' +
      '</div></div>' +
    '<div class="baris2">' +
      '<div class="medan"><label for="gNomor">Nomor soal</label><input class="form-control isian angka" id="gNomor" inputmode="numeric" autocomplete="off" value="' + esc(asal.nomor) + '"' + (G.terkunci ? ' disabled' : '') + '></div>' +
      '<div class="medan"><span class="label">Baris di sheet</span><div style="padding-top:11px">' + (s ? s.baris : 'Ditambah di bawah') + '</div></div>' +
    '</div><div class="bantu" id="gInfoNomor" style="margin:-8px 0 12px"></div>' +
    '<div class="medan"><span class="label">Jenis soal</span><div class="segmen" data-jenis role="group">' +
      [['pg', 'Pilihan ganda'], ['isian', 'Isian'], ['tkp', 'TKP berbobot']].map(j => '<button type="button" data-v="' + j[0] + '" aria-pressed="' + (G.jenis === j[0]) + '">' + j[1] + '</button>').join('') +
    '</div></div>' +
    '<div class="medan"><label for="gTanya">Pertanyaan</label>' +
      '<div class="alat-teks" role="toolbar" aria-label="Sisipkan format">' +
        '<button type="button" data-sisip="br">Baris baru</button><button type="button" data-sisip="b">Tebal</button><button type="button" data-sisip="i">Miring</button>' +
        '<button type="button" data-sisip="img">Gambar</button><button type="button" data-sisip="rumus">Rumus</button></div>' +
      '<textarea class="form-control isian soal" id="gTanya" spellcheck="false">' + esc(asal.pertanyaan) + '</textarea>' +
      '<div class="bantu">Teks berupa HTML seperti di laman siswa: baris baru perlu &lt;br&gt;, rumus ditulis di antara \\( dan \\). Untuk gambar, tempel alamat gambar di antara tanda kutip src="…"; link Google Drive (dibagikan ke siapa saja yang punya link) diubah otomatis seperti di laman siswa.</div></div>' +
    '<div id="gBagOpsi" class="medan"><span class="label">Opsi jawaban</span>' +
      HURUF.map((h, i) => '<div class="opsi-edit" data-h="' + h + '"><span class="huruf">' + h + '</span>' +
        '<textarea class="form-control isian" data-opsi="' + i + '" spellcheck="false" aria-label="Opsi ' + h + '">' + esc(asal.opsi[i]) + '</textarea>' +
        '<span class="kol-bobot">' + opsiBobot(h) + '</span></div>').join('') +
      '<div class="bantu">Kosongkan opsi E bila hanya ada empat pilihan. Opsi A tidak boleh kosong; laman siswa menganggap soal tanpa opsi A sebagai isian.</div></div>' +
    '<div id="gBagKunci" class="medan"><span class="label">Kunci jawaban</span><div class="segmen huruf" id="gKunci" role="group"></div></div>' +
    '<div id="gBagTkp" class="bantu" style="margin:-6px 0 14px">Pilih bobot 1–5 di samping setiap opsi. Kunci otomatis mengikuti opsi berbobot tertinggi.</div>' +
    '<div id="gBagIsian" class="medan"><label for="gIsian">Kunci isian</label><input class="form-control isian" id="gIsian" autocomplete="off" value="' + esc(asal.kunci_isian || (asal.jenis === 'isian' ? asal.kunci : '')) + '">' +
      '<div class="bantu">Beberapa jawaban benar dipisah tanda |, misalnya 0,5|1/2. Saat dinilai, huruf besar/kecil, spasi, serta koma dan titik desimal tidak dibedakan.</div></div>' +
    '<div class="medan"><div class="pv-judul"><span class="label">Pratinjau di laman siswa</span><span class="bantu" style="margin:0">Kunci ditandai hijau</span></div>' +
      '<div class="pv-bingkai"><iframe id="pvFrame" title="Pratinjau soal" sandbox="allow-scripts"></iframe></div></div>' +
    (s ? '<div class="aksi-lain"><button type="button" id="gHapusSoal" class="merah"' + (G.terkunci ? ' disabled' : '') + '>' + ik('hapus') +
      '<span>Hapus soal<small>' + (G.terkunci ? 'Tidak bisa dihapus selama ujian berjalan' : 'Menghapus baris ' + s.baris + ' dari daftar_soal') + '</small></span></button></div>' : '');

  bukaLembar(baru ? 'Tambah soal' : 'Soal nomor ' + asal.nomor, isi,
    '<button type="button" class="btn btn-secondary-custom" id="gBatalSoal">Batal</button><button type="button" class="btn btn-primary-custom" id="gSimpanSoal"' + (s && s.rumus ? ' disabled' : '') + '>Simpan soal</button>');

  $('#gBatalSoal').onclick = tutupLembar;
  $('#gSimpanSoal').onclick = simpanFormSoal;
  if ($('#gLetak')) $('#gLetak').onclick = () => { $('#gLetakIsi').hidden = false; $('#gLetak').parentNode.remove(); };
  $$('[data-jenis] button').forEach(btn => btn.onclick = () => {
    G.jenis = btn.dataset.v;
    if (G.jenis === 'tkp' && !Object.keys(G.bobot).some(h => G.bobot[h])) HURUF.forEach((h, i) => { G.bobot[h] = 5 - i; $('[data-bobot="' + h + '"]').value = 5 - i; });
    $$('[data-jenis] button').forEach(x => x.setAttribute('aria-pressed', String(x === btn)));
    perbaruiSoal();
  });
  $$('#lembarIsi textarea').forEach(t => t.addEventListener('focus', () => { G.fokus = t; }));
  $$('.alat-teks button').forEach(btn => {
    btn.addEventListener('pointerdown', e => e.preventDefault());
    btn.onclick = () => sisipFormat(btn.dataset.sisip);
  });
  $$('[data-bobot]').forEach(sel => sel.onchange = () => { G.bobot[sel.dataset.bobot] = sel.value === '' ? null : +sel.value; perbaruiSoal(); });
  $$('#lembarIsi textarea, #lembarIsi input').forEach(el => el.addEventListener('input', () => perbaruiSoal()));
  if ($('#gHapusSoal')) $('#gHapusSoal').onclick = hapusFormSoal;
  perbaruiSoal(true);
}

/** Sama dengan parseBobotTKP_ di code.gs. */
function bacaBobot(str) {
  const s = String(str || '').trim();
  if (!s) return null;
  const b = {}, re = /([A-Ea-e])\s*[:=\-]?\s*(\d+(?:[.,]\d+)?)/g;
  let m, ada = false;
  while ((m = re.exec(s)) !== null) { b[m[1].toUpperCase()] = parseFloat(m[2].replace(',', '.')); ada = true; }
  if (!ada) {
    const parts = s.split(/[\s,;\/|]+/).filter(Boolean);
    if (parts.length >= 2 && parts.every(p => /^\d+(\.\d+)?$/.test(p))) { parts.slice(0, 5).forEach((p, i) => { b[HURUF[i]] = parseFloat(p); }); ada = true; }
  }
  return ada ? b : null;
}

/** Sama dengan linkGambar_ di code.gs: link Google Drive diubah menjadi alamat gambar langsung. */
function linkGambar(teks) {
  if (!teks || teks.indexOf('drive.google.com') === -1) return teks || '';
  return teks.replace(/https?:\/\/drive\.google\.com\/(?:file\/d\/|uc\?.*?id=|open\?id=)([-\w]{25,})[^\s"'<]*/g, (m, id) => 'https://lh3.googleusercontent.com/d/' + id);
}

function sisipFormat(jenis) {
  const el = G.fokus && document.body.contains(G.fokus) ? G.fokus : $('#gTanya');
  const pola = { br: ['<br>\n', ''], b: ['<b>', '</b>'], i: ['<i>', '</i>'], img: ['<img src="', '" alt="">'], rumus: ['\\(', '\\)'] }[jenis];
  const a = el.selectionStart, z = el.selectionEnd, v = el.value, pilih = v.slice(a, z);
  el.value = v.slice(0, a) + pola[0] + pilih + pola[1] + v.slice(z);
  const pos = a + pola[0].length + (pola[1] ? 0 : pilih.length);
  el.focus();
  el.setSelectionRange(pos, pos + (pola[1] ? pilih.length : 0));
  perbaruiSoal();
}

function kumpulkanSoal() {
  const jenis = G.jenis;
  const opsi = $$('[data-opsi]').map(t => jenis === 'isian' ? '' : t.value);
  let kunciJ = '', bobot = '';
  const terisi = HURUF.filter((h, i) => opsi[i].trim());
  if (jenis === 'pg') kunciJ = G.kunci && terisi.includes(G.kunci) ? G.kunci : '';
  if (jenis === 'tkp') {
    bobot = terisi.map(h => h + (G.bobot[h] == null ? '' : G.bobot[h])).join(',');
    let maks = -Infinity;
    terisi.forEach(h => { if (G.bobot[h] != null && G.bobot[h] > maks) { maks = G.bobot[h]; kunciJ = h; } });
  }
  return {
    paket: $('#gPaket').value, kelas: $('#gKelasS').value, subtes: $('#gSubtes').value, nomor: $('#gNomor').value,
    pertanyaan: $('#gTanya').value, opsi: opsi, kunci: kunciJ,
    kunci_isian: jenis === 'isian' ? $('#gIsian').value : '', bobot_tkp: bobot,
  };
}

function perbaruiSoal(segera) {
  const j = G.jenis;
  $('#gBagOpsi').hidden = j === 'isian';
  $('#gBagKunci').hidden = j !== 'pg';
  $('#gBagTkp').hidden = j !== 'tkp';
  $('#gBagIsian').hidden = j !== 'isian';
  $$('.kol-bobot').forEach(x => { x.hidden = j !== 'tkp'; });
  const d = kumpulkanSoal();
  // tombol kunci mengikuti opsi yang terisi
  $('#gKunci').innerHTML = HURUF.map((h, i) => '<button type="button" data-k="' + h + '" aria-pressed="' + (G.kunci === h) + '"' + (d.opsi[i].trim() ? '' : ' disabled') + '>' + h + '</button>').join('');
  $$('#gKunci button').forEach(b => b.onclick = () => { G.kunci = b.dataset.k; perbaruiSoal(); });
  $$('.opsi-edit').forEach(o => o.classList.toggle('kunci-ini', o.dataset.h === d.kunci && j !== 'isian'));
  // nomor
  const info = $('#gInfoNomor');
  const nomor = parseInt(d.nomor, 10);
  const x = G.x;
  if (x && nomor && x.nomorLain && x.nomorLain[nomor]) info.textContent = 'Nomor ' + nomor + ' juga dipakai ' + x.nomorLain[nomor] + ' di paket yang sama. Di ujian gabungan SKD, soal akan dinomori ulang 1 sampai N.';
  else if (x && !G.s) info.textContent = 'Nomor berikutnya di sub-tes ini: ' + x.nomorBerikutnya + '.';
  else info.textContent = '';
  clearTimeout(G.timer);
  G.timer = setTimeout(() => pratinjauSoal(d, j), segera ? 0 : 450);
}

/** Pratinjau memakai Bootstrap + style.css portal dan susunan HTML yang sama dengan laman ujian siswa. */
function gayaPortal() {
  return '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css">' +
    (window.GAYA_PORTAL_INLINE ? '<style>' + window.GAYA_PORTAL_INLINE + '</style>' : '<link rel="stylesheet" href="' + esc(new URL('../style.css', location.href).href) + '">');
}

function pratinjauSoal(d, jenis) {
  const f = $('#pvFrame');
  if (!f) return;
  let opsi;
  if (jenis === 'isian') {
    opsi = '<div><label class="form-label text-muted fw-bold small">Jawaban Isian Singkat:</label>' +
      '<input type="text" class="form-control" disabled placeholder="Ketik jawaban Anda di sini..." style="border: 2px solid var(--teal); border-radius: 8px;">' +
      '<div class="form-text">Kunci: ' + esc(d.kunci_isian.split('|').map(s => s.trim()).filter(Boolean).join(' atau ') || '(belum diisi)') + '</div></div>';
  } else {
    opsi = HURUF.map((h, i) => d.opsi[i].trim() ? '<div class="opsi-wrapper"><label class="opsi-label' + (d.kunci === h ? ' dipilih' : '') + '">' +
      '<span class="opsi-huruf">' + h + '</span><span class="opsi-teks">' + linkGambar(d.opsi[i]) + '</span>' +
      (jenis === 'tkp' ? '<span class="badge rounded-pill text-bg-light border align-self-center">' + (G.bobot[h] == null ? '?' : G.bobot[h]) + '</span>' : '') + '</label></div>' : '').join('');
  }
  const mj = 'window.MathJax=' + JSON.stringify({ tex: { inlineMath: [['\\(', '\\)']], displayMath: [['$$', '$$'], ['\\[', '\\]']] } }) + ';';
  const ukur = 'function t(){parent.postMessage({pvTinggi:document.documentElement.scrollHeight},"*")}' +
    'addEventListener("load",t);new ResizeObserver(t).observe(document.body);document.querySelectorAll("img").forEach(function(i){i.addEventListener("load",t);i.addEventListener("error",t)});';
  f.srcdoc = '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base target="_blank">' +
    gayaPortal() + '<style>body{background:#f4f6f9;padding:.5rem;min-height:0}</style>' +
    '<script>' + mj + '<\/script><script defer src="https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js"><\/script></head><body>' +
    '<div class="ujian-kartu-soal" style="padding-bottom:var(--pad-kartu)"><div class="ujian-kepala-soal"><span class="fw-bold text-dark-green">Soal No. <span id="nomor-soal-aktif">' + esc(d.nomor || '?') + '</span></span>' +
    (G.x && G.x.pakai && G.x.pakai.gabung ? '<span class="label-bagian">' + esc(d.subtes) + '</span>' : '') + '</div>' +
    '<div id="teks-soal"><div class="soal-isi">' + (d.pertanyaan.trim() ? linkGambar(d.pertanyaan) : '<span class="text-muted fst-italic">Pertanyaan belum diisi</span>') + '</div></div>' +
    '<div id="wadah-opsi" class="opsi-daftar">' + opsi + '</div></div><script>' + ukur + '<\/script></body></html>';
}

window.addEventListener('message', e => {
  const f = $('#pvFrame');
  if (f && e.source === f.contentWindow && e.data && e.data.pvTinggi) f.style.height = Math.min(1600, e.data.pvTinggi + 2) + 'px';
});

async function simpanFormSoal() {
  const d = kumpulkanSoal();
  $('#sGalat').innerHTML = '';
  const arg = { data: d };
  if (G.s) { arg.baris = G.s.baris; arg.fp = G.s.fp; }
  const r = await kirim('simpanSoal', arg, { tombol: $('#gSimpanSoal'), galat: $('#sGalat') });
  terimaSoal(r);
  if (r && r.ok) {
    if (r.paket && !samaPk(r.paket, S.pk)) { S.pk = { paket: r.paket.paket, kelas: r.paket.kelas, subtes: r.paket.subtes }; S.isiPk = r.paket; }
    render();
    if (G.s) { tutupLembar(); toast(r.pesan); return; }
    bukaLembar('Soal tersimpan', '<div class="kotak info"><b>' + esc(r.pesan) + '</b></div>',
      '<button type="button" class="btn btn-secondary-custom" id="gSelesai">Selesai</button><button type="button" class="btn btn-primary-custom" id="gLagi">' + ik('tambah') + 'Soal berikutnya</button>');
    $('#gSelesai').onclick = tutupLembar;
    $('#gLagi').onclick = () => formSoal(null, S.isiPk);
  }
}

async function hapusFormSoal() {
  const s = G.s;
  const yakin = await popup({ jenis: 'bahaya', judul: 'Hapus soal nomor ' + s.nomor + '?', pesan: 'Baris ' + s.baris + ' dihapus dari daftar_soal. Baris di bawahnya naik satu.', tombol: [{ label: 'Batal' }, { label: 'Hapus', gaya: 'bahaya', nilai: true }] });
  if (!yakin) return;
  const r = await kirim('hapusSoal', { baris: s.baris, fp: s.fp }, { tombol: $('#gHapusSoal'), labelLanjut: 'Tetap hapus', gayaLanjut: 'bahaya', judulKonfirmasi: 'Paket ini sudah dipakai' });
  terimaSoal(r);
  if (r && r.ok) { tutupLembar(); render(); toast(r.pesan); }
}

/* ---------- salin paket ---------- */
function usulNamaPaket(p) {
  const ada = new Set((S.bank || []).map(b => kunci(b.paket) + '|' + kunci(b.kelas)));
  const m = String(p.paket).match(/^(.*?)(\d+)(\D*)$/);
  for (let i = 1; i < 100; i++) {
    const usul = m ? m[1] + String(+m[2] + i).padStart(m[2].length, '0') + m[3] : p.paket + '-' + (i + 1);
    if (!ada.has(kunci(usul) + '|' + kunci(p.kelas))) return usul;
  }
  return '';
}

function salinPaketForm(p) {
  const sub = (S.bank || []).filter(b => kunci(b.paket) === kunci(p.paket) && kunci(b.kelas) === kunci(p.kelas));
  let pilih = sub.length === 1 ? sub[0].subtes : '';
  const isi =
    '<div id="cpGalat"></div>' +
    '<p class="bantu" style="margin-top:0">Salinan dipakai untuk ujian baru, sehingga rekap dan kunci ujian lama tidak ikut berubah. Soal ditambahkan di bawah daftar_soal dengan nama paket baru.</p>' +
    '<div class="medan"><span class="label">Dari paket ' + esc(p.paket) + ', kelas ' + esc(p.kelas) + '</span><div class="segmen" id="cpSub" role="group">' +
      (sub.length > 1 ? '<button type="button" data-v="" aria-pressed="true">Semua sub-tes (' + sub.reduce((n, b) => n + b.jumlah, 0) + ' soal)</button>' : '') +
      sub.map(b => '<button type="button" data-v="' + esc(b.subtes) + '" aria-pressed="' + (sub.length === 1) + '">' + esc(b.subtes) + ' (' + b.jumlah + ')</button>').join('') + '</div></div>' +
    '<div class="baris2">' +
      '<div class="medan"><label for="cpNama">Nama paket baru</label><input class="form-control isian" id="cpNama" autocomplete="off" value="' + esc(usulNamaPaket(p)) + '"></div>' +
      '<div class="medan"><label for="cpKelas">Kelas</label><input class="form-control isian" id="cpKelas" list="dlKelasCp" autocomplete="off" value="' + esc(p.kelas) + '">' + opsiDatalist('dlKelasCp', S.data.ref.kelas) + '</div>' +
    '</div>';
  bukaLembar('Salin ke paket baru', isi, '<button type="button" class="btn btn-secondary-custom" id="cpBatal">Batal</button><button type="button" class="btn btn-primary-custom" id="cpSalin">Salin soal</button>');
  $$('#cpSub button').forEach(b => b.onclick = () => { pilih = b.dataset.v; $$('#cpSub button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
  $('#cpBatal').onclick = tutupLembar;
  $('#cpSalin').onclick = async () => {
    const r = await kirim('salinPaket', { paket: p.paket, kelas: p.kelas, subtes: pilih, paketBaru: $('#cpNama').value, kelasBaru: $('#cpKelas').value },
      { tombol: $('#cpSalin'), galat: $('#cpGalat'), labelLanjut: 'Tetap salin' });
    terimaSoal(r);
    if (r && r.ok) { S.pk = null; S.isiPk = null; S.fS.cari = $('#cpNama') ? $('#cpNama').value : ''; tutupLembar(); render(); toast(r.pesan); }
  };
}

/* ---------- impor soal ---------- */
let IS = { teks: '', rows: [], hasil: null, umum: [], ringkas: [] };

/** Tab-separated dengan tanda kutip (sel berisi baris baru dari Excel/Sheets dibungkus "…"). */
function uraiTsv(teks) {
  const rows = [];
  let row = [], sel = '', kutip = false;
  for (let i = 0; i < teks.length; i++) {
    const c = teks[i];
    if (kutip) {
      if (c === '"') { if (teks[i + 1] === '"') { sel += '"'; i++; } else kutip = false; }
      else sel += c;
    } else if (c === '"' && sel === '') kutip = true;
    else if (c === '\t') { row.push(sel); sel = ''; }
    else if (c === '\n') { row.push(sel); rows.push(row); row = []; sel = ''; }
    else if (c !== '\r') sel += c;
  }
  if (sel !== '' || row.length) { row.push(sel); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}

function imporSoalForm() {
  const kolom = ['paket_soal', 'kelas', 'subtes', 'nomor_soal', 'pertanyaan', 'opsiA', 'opsiB', 'opsiC', 'opsiD', 'opsiE', 'kunci_jawaban', 'kunci_isian', 'bobot_tkp'];
  bukaLembar('Impor soal dari Excel',
    '<div id="isGalat"></div>' +
    '<p class="bantu" style="margin-top:0">Salin baris dari Excel atau Google Sheets (13 kolom, urutannya sama dengan daftar_soal), lalu tempel di bawah. Sel yang berisi beberapa baris tetap terbaca.</p>' +
    '<div class="urutan-kolom">' + kolom.map(k => '<span>' + k + '</span>').join('') + '</div>' +
    '<ul class="bantu" style="padding-left:18px;margin:0 0 12px"><li>Baris judul yang ikut tertempel dilewati otomatis.</li><li>Soal ditambahkan di bawah daftar_soal; nomor yang sudah ada di paket yang sama ditolak.</li><li>Belum ada yang disimpan sebelum Anda menekan Simpan di langkah berikutnya.</li></ul>' +
    '<label class="sr" for="isTeks">Data soal</label><textarea class="form-control isian" id="isTeks" spellcheck="false" placeholder="UH-BIO-1&#9;11&#9;Biologi&#9;1&#9;Organel tempat respirasi adalah …&#9;Ribosom&#9;Mitokondria&#9;…">' + esc(IS.teks) + '</textarea>',
    '<button type="button" class="btn btn-secondary-custom" id="isBatal">Batal</button><button type="button" class="btn btn-primary-custom" id="isPeriksa">Periksa soal</button>');
  $('#isBatal').onclick = tutupLembar;
  $('#isPeriksa').onclick = async () => {
    IS.teks = $('#isTeks').value;
    let rows = uraiTsv(IS.teks);
    if (rows.length && /^paket/i.test((rows[0][0] || '').trim())) rows = rows.slice(1);
    IS.rows = rows.map(r => ({ paket: r[0] || '', kelas: r[1] || '', subtes: r[2] || '', nomor: r[3] || '', pertanyaan: r[4] || '', opsi: [r[5], r[6], r[7], r[8], r[9]].map(x => x || ''), kunci: r[10] || '', kunci_isian: r[11] || '', bobot_tkp: r[12] || '' }));
    if (!IS.rows.length) { tampilGalat($('#isGalat'), ['Belum ada soal yang ditempel.']); return; }
    const t = $('#isPeriksa');
    t.disabled = true; t.innerHTML = '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Memeriksa…';
    try {
      const r = await panggil('periksaImporSoal', { daftar: IS.rows });
      IS.hasil = r.hasil; IS.umum = r.umum; IS.ringkas = r.ringkas;
      pratinjauImporSoal();
    } catch (e) { tampilGalat($('#isGalat'), [pesanGalat(e)]); t.disabled = false; t.textContent = 'Periksa soal'; }
  };
}

function pratinjauImporSoal(galatUmum) {
  const nSalah = IS.hasil.filter(h => h.errors.length).length;
  const siap = IS.rows.length - nSalah;
  const ringkas = '<ul class="ringkas-impor">' + IS.ringkas.map(r => '<li><b>' + esc(r.paket) + '</b>, kelas ' + esc(r.kelas) + ', ' + esc(r.subtes) + ': ' + r.jumlah + ' soal' + (r.baru ? ' (paket baru)' : ' (ditambahkan ke paket yang ada)') + '</li>').join('') + '</ul>';
  const kotak = (galatUmum && galatUmum.length ? '<div class="kotak galat"><b>Belum bisa disimpan</b><ul>' + galatUmum.map(e => '<li>' + esc(e) + '</li>').join('') + '</ul></div>' : '') +
    (nSalah ? '<div class="kotak galat"><b>' + nSalah + ' dari ' + IS.rows.length + ' soal perlu diperbaiki</b>Perbaiki di Excel, salin ulang, lalu tempel lagi. Tidak ada yang disimpan sampai semua baris benar.</div>'
      : '<div class="kotak info"><b>' + siap + ' soal siap disimpan</b>' + (IS.hasil.some(h => h.warnings.length) ? 'Beberapa baris punya catatan (kuning); tetap bisa disimpan.' : 'Semua baris lolos pemeriksaan.') + '</div>') +
    (IS.umum.length ? '<div class="kotak catatan"><ul>' + IS.umum.map(w => '<li>' + esc(w) + '</li>').join('') + '</ul></div>' : '');
  const urutan = IS.rows.map((r, i) => ({ r, h: IS.hasil[i], i })).sort((a, b) => (b.h.errors.length - a.h.errors.length) || (b.h.warnings.length - a.h.warnings.length) || a.i - b.i);
  const label = { pg: 'PG', isian: 'Isian', tkp: 'TKP' };
  const tabel = '<div class="tabel-bungkus"><table class="table table-sm table-bordered table-hover align-middle tabel"><thead><tr><th>#</th><th>Catatan</th><th>No.</th><th>Jenis</th><th>Pertanyaan</th><th>Kunci</th><th>Paket / sub-tes</th></tr></thead><tbody>' +
    urutan.map(({ r, h, i }) => '<tr class="' + (h.errors.length ? 'salah' : '') + '"><td>' + (i + 1) + '</td><td class="cat">' +
      (h.errors.length || h.warnings.length ? h.errors.map(e => '<div class="e">' + esc(e) + '</div>').join('') + h.warnings.map(w => '<div class="w">' + esc(w) + '</div>').join('') : '<span class="ok">Siap</span>') +
      '</td><td>' + esc(r.nomor) + '</td><td>' + label[h.jenis] + '</td><td class="potong">' + esc(teksPolos(r.pertanyaan).slice(0, 120)) + '</td><td>' +
      esc(h.jenis === 'isian' ? r.kunci_isian : h.jenis === 'tkp' ? r.bobot_tkp : r.kunci) + '</td><td>' + esc(r.paket + ' / ' + r.subtes) + '</td></tr>').join('') + '</tbody></table></div>';
  bukaLembar('Periksa ' + IS.rows.length + ' soal', '<div id="isGalat"></div>' + kotak + ringkas + tabel,
    '<button type="button" class="btn btn-secondary-custom" id="isUbah">Ubah tempelan</button><button type="button" class="btn btn-primary-custom" id="isSimpan"' + (nSalah ? ' disabled>Simpan soal' : '>Simpan ' + siap + ' soal') + '</button>');
  $('#isUbah').onclick = imporSoalForm;
  $('#isSimpan').onclick = async () => {
    const r = await kirim('imporSoal', { daftar: IS.rows }, { tombol: $('#isSimpan'), galat: $('#isGalat'), judulKonfirmasi: 'Ada catatan pada beberapa soal', labelLanjut: 'Tetap simpan' });
    terimaSoal(r);
    if (r && r.hasil && !r.ok) { IS.hasil = r.hasil; IS.umum = r.umum || []; IS.ringkas = r.ringkas || IS.ringkas; pratinjauImporSoal(r.errors); return; }
    if (r && r.ok) {
      IS = { teks: '', rows: [], hasil: null, umum: [], ringkas: [] };
      S.pk = null; S.isiPk = null;
      tutupLembar(); render(); toast(r.pesan);
    }
  };
}

/* =========================================================================
 *  8. STATUS UJIAN
 * ========================================================================= */
function singkatan(nama) {
  const kata = String(nama || '').trim().split(/\s+/).filter(Boolean);
  return kata.length >= 2 ? kata.map(w => w.charAt(0).toUpperCase()).join('') : String(nama || '');
}
function judulGabung(kategori) {
  const k = kunci(kategori);
  return S.data.ref.gabungKategori.find(g => k.includes(kunci(g))) || kategori;
}
function angka2(n) { return n === null || n === undefined || n === '' ? '–' : (typeof n === 'number' ? angkaId(Math.round(n * 100) / 100) : String(n)); }
function waktuJam(s) { return s ? tglRel(s.slice(0, 10)) + ' ' + jamT(s.slice(11)) : ''; }

/** Satu "ujian" seperti yang dilihat siswa: sub-tes SKD gabungan dijadikan satu. */
function unitUjian() {
  const unit = [], peta = {};
  S.data.jadwal.forEach(j => {
    if (j.keadaan === 'nonaktif' || !j.subtes) return;
    const k = j.gabung ? 'g|' + kunci(j.kategori) + '|' + kunci(j.paket_soal) + '|' + kunci(j.kelas) : 'b|' + j.baris;
    let u = peta[k];
    if (!u) {
      u = peta[k] = { baris: j.baris, kategori: j.kategori, paket: j.paket_soal, kelas: j.kelas, grup: [], subtes: [], gabung: j.gabung,
        keadaan: j.keadaan, status: j.status, waktuAwal: j.waktuAwal, waktuAkhir: j.waktuAkhir, sisaMenit: j.sisaMenit, menujuMenit: j.menujuMenit, dikerjakan: 0, selesai: 0 };
      unit.push(u);
    }
    if (!u.subtes.includes(j.subtes)) u.subtes.push(j.subtes);
    if (!u.grup.includes(teksGrup(j.grup))) u.grup.push(teksGrup(j.grup));
    u.dikerjakan = Math.max(u.dikerjakan, j.jawaban.dikerjakan);
    u.selesai = Math.max(u.selesai, j.jawaban.selesai);
  });
  return unit;
}

function judulUnit(u) { return u.gabung ? judulGabung(u.kategori) : u.subtes[0]; }

function tampilStatus() {
  if (S.st.aktif) { tampilStatusUjian(); return; }
  hentikanAuto();
  const unit = unitUjian();
  const bagian = [
    ['berlangsung', 'Sedang berlangsung', (a, b) => a.waktuAkhir.localeCompare(b.waktuAkhir), 50],
    ['tanpa_jadwal', 'Dibuka tanpa jadwal', (a, b) => a.baris - b.baris, 50],
    ['akan', 'Akan datang', (a, b) => a.waktuAwal.localeCompare(b.waktuAwal), 10],
    ['selesai', 'Sudah selesai', (a, b) => b.waktuAkhir.localeCompare(a.waktuAkhir), 15],
  ];
  let h = '<div id="stAkun"><div class="memuat" style="padding:16px 0"><i></i>Memeriksa akun terkunci…</div></div>';
  bagian.forEach(([k, judul, urutan, batas]) => {
    const list = unit.filter(u => u.keadaan === k && (k !== 'tanpa_jadwal' || u.status === 'Aktif')).sort(urutan);
    if (!list.length) return;
    h += '<h2 class="bagian">' + judul + ' <span class="n">' + list.length + '</span></h2><section class="pk">' + list.slice(0, batas).map(u => {
      const info = ['Kelas ' + u.kelas, u.grup.join(', ')];
      if (u.gabung) info.unshift(u.subtes.map(singkatan).join(' + '));
      if (k === 'berlangsung') info.push('tutup ' + jamT(u.waktuAkhir.slice(11)));
      else if (k === 'akan') info.push(waktuJam(u.waktuAwal));
      else if (k === 'selesai') info.push(waktuJam(u.waktuAkhir));
      const tanda = [];
      if (u.dikerjakan) tanda.push('<span class="t-ok">' + u.dikerjakan + ' mengerjakan</span>');
      if (u.selesai) tanda.push('<span>' + u.selesai + ' selesai</span>');
      if (!tanda.length) tanda.push('<span class="t-redup">' + (k === 'akan' && u.menujuMenit <= 2880 ? 'mulai ' + lama(u.menujuMenit) + ' lagi' : 'belum ada jawaban') + '</span>');
      return '<button type="button" class="pk-sub" data-baris="' + u.baris + '"><span class="pk-sub-nama">' + esc(judulUnit(u)) + '</span>' +
        '<span class="pk-sub-info">' + esc(u.kategori) + '<br>' + esc(info.join(', ')) + '</span><span class="pk-sub-tanda">' + tanda.join('') + '</span></button>';
    }).join('') + '</section>';
  });
  if (!unit.length) h += '<div class="kosong"><b>Belum ada ujian aktif</b>Ujian yang dibuat di menu Jadwal muncul di sini.</div>';
  $('#isi').innerHTML = h;
  $$('#isi .pk-sub').forEach(b => b.onclick = () => bukaStatusUjian(+b.dataset.baris));
  tampilAkunTerkunci();
}

async function tampilAkunTerkunci() {
  if (!S.st.akun) {
    try { S.st.akun = (await panggil('ambilAkunTerkunci')).akun; }
    catch (e) { if ($('#stAkun')) $('#stAkun').innerHTML = '<div class="kotak galat"><b>Akun terkunci belum bisa dibaca</b>' + esc(pesanGalat(e)) + '</div>'; return; }
  }
  const el = $('#stAkun');
  if (!el || S.tab !== 'status' || S.st.aktif) return;
  const a = S.st.akun;
  el.innerHTML = a.length
    ? '<div class="kotak galat"><b>' + a.length + ' akun terkunci</b>Siswa ini tidak bisa login sampai kuncinya dibuka.<ul class="daftar-kunci">' + a.map((x, i) =>
        '<li><span><b>' + esc(x.nama) + '</b> ' + esc(x.username) + ', kelas ' + esc(x.kelas) + (x.grup ? ', ' + esc(x.grup) : '') +
        '<small>' + x.baris.map(b => esc(b.subtes) + ' (' + esc(b.status || '-') + ')').join('; ') + '</small></span>' +
        '<button type="button" class="btn btn-secondary-custom" data-buka="' + i + '">Buka kunci</button></li>').join('') + '</ul></div>'
    : '<div class="kotak info">Tidak ada akun yang terkunci.</div>';
  $$('#stAkun [data-buka]').forEach(b => b.onclick = () => bukaKunci(a[+b.dataset.buka], b));
}

async function bukaKunci(x, tombol) {
  const yakin = await popup({ jenis: 'peringatan', judul: 'Buka kunci ' + (x.nama || x.username) + '?',
    pesan: 'Kolom status_kunci diisi Aktif. Siswa bisa login lagi dan melanjutkan ujian bila waktunya masih ada.',
    tombol: [{ label: 'Batal' }, { label: 'Buka kunci', gaya: 'utama', nilai: true }] });
  if (!yakin) return;
  const r = await kirim('ubahKunciAkun', { username: x.username, aksi: 'buka' }, { tombol: tombol });
  if (r && r.ok) { toast(r.pesan); S.st.akun = null; tutupLembar(); if (S.st.aktif) muatStatusUjian(true); else tampilAkunTerkunci(); }
}

async function bukaStatusUjian(baris) {
  S.st.aktif = baris; S.st.data = null; S.st.f = 'semua'; S.st.cari = '';
  render(); window.scrollTo(0, 0);
  await muatStatusUjian();
}

async function muatStatusUjian(tenang) {
  const baris = S.st.aktif;
  try {
    const r = await panggil('ambilStatusUjian', { baris: baris });
    if (S.st.aktif !== baris) return;
    const pertama = !S.st.data;
    S.st.data = r; S.st.dimuat = jamSekarang();
    if (S.tab === 'status') { if (pertama || !$('#stDaftar')) tampilStatusUjian(); else daftarStatusSiswa(); }
  } catch (e) {
    if (!tenang && S.tab === 'status') $('#isi').innerHTML = '<button type="button" class="kembali" id="stKembali">' + ik('kiri') + 'Semua ujian</button><div class="kotak galat"><b>Status belum bisa dimuat</b>' + esc(pesanGalat(e)) + '</div>';
    if ($('#stKembali')) $('#stKembali').onclick = tutupStatusUjian;
  }
  jadwalkanAuto();
}

function jadwalkanAuto() {
  hentikanAuto();
  const d = S.st.data;
  if (S.tab === 'status' && S.st.aktif && d && (d.ujian.keadaan === 'berlangsung' || d.siswa.some(s => s.status === 'mengerjakan'))) {
    S.st.timer = setTimeout(() => { if (document.hidden) jadwalkanAuto(); else muatStatusUjian(true); }, 60000);
  }
}
function hentikanAuto() { clearTimeout(S.st.timer); S.st.timer = null; }
function tutupStatusUjian() { hentikanAuto(); S.st.aktif = null; S.st.data = null; render(); window.scrollTo(0, 0); }

const LABEL_SISWA = { semua: 'Semua', mengerjakan: 'Mengerjakan', selesai: 'Selesai', belum: 'Belum mulai', terkunci: 'Terkunci' };
function cocokSaring(s, f) {
  if (f === 'semua') return true;
  if (f === 'terkunci') return s.terkunci || s.akunTerkunci;
  if (f === 'mengerjakan') return s.status === 'mengerjakan' || s.status === 'waktu_habis';
  return s.status === f;
}

function tampilStatusUjian() {
  const x = S.st.data;
  let h = '<button type="button" class="kembali" id="stKembali">' + ik('kiri') + 'Semua ujian</button>';
  if (!x) { $('#isi').innerHTML = h + '<div class="memuat"><span class="spinner-border text-teal" aria-hidden="true"></span>Membaca simpan_jawaban…</div>'; $('#stKembali').onclick = tutupStatusUjian; return; }
  const u = x.ujian;
  const jendela = u.waktuAwal ? jamT(u.waktuAwal.slice(11)) + ' s.d. ' + jamT(u.waktuAkhir.slice(11)) + ', ' + tglRel(u.waktuAwal.slice(0, 10)) : (u.status === 'Aktif' ? 'Tanpa jadwal, dibuka selama Status Aktif' : 'Tanpa jadwal');
  h += '<h2 class="pk-judul">' + esc(u.gabung ? judulGabung(u.kategori) : u.subtes[0]) + '</h2>' +
    '<div class="pk-subjudul">' + esc(u.kategori) + '<br>' + esc(teksPaket(u.paket)) + ', kelas ' + esc(u.kelas) + ', ' + esc(u.grup.split('; ').map(teksGrup).join(', ')) + '<br>' +
      esc(jendela) + '. Durasi ' + esc(angkaId(u.durasi)) + ' menit, ' + u.jumlahSoal + ' soal' + (u.gabung ? ' (' + esc(u.subtes.map(singkatan).join(' + ')) + ')' : '') + '.</div>' +
    (x.adaBarisLama ? '<div class="kotak catatan">Ada ' + x.adaBarisLama + ' baris simpan_jawaban lama tanpa kolom kategori/paket yang tidak ikut dihitung. Jalankan lengkapiDataLama() di code.gs untuk mengisinya.</div>' : '') +
    '<div class="chips" id="stChips"></div>' +
    '<div class="alat"><label class="cari">' + ik('cari') + '<span class="sr">Cari siswa</span><input id="stCari" class="form-control" type="search" autocomplete="off" placeholder="Cari nama, username, atau grup" value="' + esc(S.st.cari) + '"></label></div>' +
    '<div class="ringkas" id="stRingkas"></div><div id="stDaftar"></div>';
  $('#isi').innerHTML = h;
  $('#stKembali').onclick = tutupStatusUjian;
  $('#stCari').oninput = e => { S.st.cari = e.target.value; daftarStatusSiswa(); };
  daftarStatusSiswa();
}

function daftarStatusSiswa() {
  const x = S.st.data;
  const n = {};
  Object.keys(LABEL_SISWA).forEach(k => { n[k] = x.siswa.filter(s => cocokSaring(s, k)).length; });
  $('#stChips').innerHTML = Object.keys(LABEL_SISWA).map(k => '<button type="button" class="chip' + (n[k] ? '' : ' nol') + '" data-f="' + k + '" aria-pressed="' + (S.st.f === k) + '">' +
    LABEL_SISWA[k] + ' <span class="n">' + n[k] + '</span></button>').join('');
  $$('#stChips .chip').forEach(b => b.onclick = () => { S.st.f = b.dataset.f; daftarStatusSiswa(); });
  const q = kunci(S.st.cari);
  const list = x.siswa.filter(s => cocokSaring(s, S.st.f) && (!q || kunci(s.nama + ' ' + s.username + ' ' + s.grup).includes(q)));
  const otomatis = x.ujian.keadaan === 'berlangsung' || x.siswa.some(s => s.status === 'mengerjakan');
  $('#stRingkas').innerHTML = '<span>' + list.length + ' siswa</span><span>Diperbarui ' + S.st.dimuat + (otomatis ? ', otomatis tiap menit' : '') + '</span>';
  $('#stDaftar').innerHTML = list.length ? list.map((s, i) => '<button type="button" class="ps" data-i="' + x.siswa.indexOf(s) + '">' +
    '<span class="ps-nama">' + esc(s.nama || '(tanpa nama)') + (s.akunTerkunci ? '<span class="ganda">terkunci</span>' : '') + (s.ganda ? '<span class="ganda">' + (s.ganda + 1) + ' baris</span>' : '') + '</span>' +
    '<span class="ps-info">' + esc(s.username) + (s.grup ? ', ' + esc(s.grup) : '') + (s.diLuar ? ', di luar daftar kelas/grup' : '') + '</span>' +
    '<span class="ps-akun">' + ringkasSiswa(s, x.ujian) + '</span></button>').join('')
    : '<div class="kosong"><b>Tidak ada siswa di saringan ini</b></div>';
  $$('#stDaftar .ps').forEach(b => b.onclick = () => rincianSiswa(x.siswa[+b.dataset.i]));
}

function nilaiSiswa(s, u) {
  const v = u.subtes.map(t => s.nilai[t]).filter(x => x !== undefined);
  if (!v.length) return '';
  if (v.every(x => typeof x === 'number')) return 'Nilai ' + angka2(v.reduce((a, b) => a + b, 0));
  return v.find(x => typeof x !== 'number');
}

function ringkasSiswa(s, u) {
  if (s.terkunci) return '<span class="pill p-kunci">Terkunci</span><span class="kecil">' + s.dijawab + '/' + u.jumlahSoal + ' dijawab</span>';
  if (s.status === 'belum') return '<span class="pill p-tanpa">Belum mulai</span>';
  if (s.status === 'selesai') return '<span class="pill p-selesai">Selesai</span><span class="kecil">' + esc(nilaiSiswa(s, u) || s.dijawab + '/' + u.jumlahSoal + ' dijawab') + '</span>';
  if (s.status === 'waktu_habis') return '<span class="pill p-catatan">Waktu habis</span><span class="kecil">menunggu dinilai</span>';
  return '<span class="pill p-berlangsung">Mengerjakan</span><span class="kecil">' + s.dijawab + '/' + u.jumlahSoal + ', sisa ' + lama(Math.max(0, s.sisaDetik) / 60) + '</span>';
}

function rincianSiswa(s) {
  const u = S.st.data.ujian;
  const r = (dt, dd) => '<dt>' + dt + '</dt><dd>' + dd + '</dd>';
  const nilai = u.subtes.filter(t => s.nilai[t] !== undefined).map(t => esc(singkatan(t)) + ': ' + esc(angka2(s.nilai[t]))).join('<br>');
  const isi =
    (s.akunTerkunci && !s.terkunci ? '<div class="kotak galat"><b>Akun terkunci di ujian lain</b>Siswa ini tidak bisa login sampai kuncinya dibuka.</div>' : '') +
    (s.terkunci ? '<div class="kotak galat"><b>Terkunci</b>Siswa ini tidak bisa login atau melanjutkan ujian sampai kuncinya dibuka.</div>' : '') +
    (s.status === 'waktu_habis' ? '<div class="kotak catatan">Waktu siswa sudah habis. Pemicu otomatis code.gs menilai jawaban terakhir yang tersimpan paling lambat 15 menit lagi.</div>' : '') +
    (s.ganda ? '<div class="kotak catatan">Ada ' + (s.ganda + 1) + ' baris jawaban untuk ujian ini. Yang dipakai baris pertama; baris lain ditandai Duplikat oleh pemicu otomatis.</div>' : '') +
    (s.diLuar ? '<div class="kotak catatan">Siswa ini punya jawaban, tetapi kelas/grupnya di sheet peserta tidak lagi cocok dengan setup_ujian.</div>' : '') +
    '<dl class="rincian">' +
      r('Username', esc(s.username)) + r('Kelas', esc(s.kelas) + (s.grup ? ', ' + esc(s.grup) : '')) +
      r('Keadaan', LABEL_SISWA[s.status === 'waktu_habis' ? 'mengerjakan' : s.status] || s.status) +
      (s.mulai ? r('Mulai', esc(waktuJam(s.mulai))) : '') +
      (s.terakhir ? r('Terakhir tersimpan', esc(waktuJam(s.terakhir))) : '') +
      (s.baris ? r('Dijawab', s.dijawab + ' dari ' + u.jumlahSoal + ' soal') : '') +
      (s.status === 'mengerjakan' ? r('Sisa waktu', lama(Math.max(0, s.sisaDetik) / 60)) : '') +
      (nilai ? r('Nilai', nilai) : '') +
      (s.baris ? r('Di sheet', 'simpan_jawaban baris ' + s.baris) : '') +
    '</dl>' +
    '<div class="aksi-lain">' +
      (s.akunTerkunci ? '<button type="button" id="sbBuka">' + ik('daya') + '<span>Buka kunci akun<small>Mengisi status_kunci dengan Aktif di semua baris yang terkunci</small></span></button>' : '') +
      (!s.terkunci && s.baris && s.status !== 'selesai' ? '<button type="button" id="sbKunci" class="merah">' + ik('daya') + '<span>Kunci siswa ini<small>Siswa tidak bisa login atau melanjutkan ujian sampai dibuka</small></span></button>' : '') +
    '</div>';
  bukaLembar(s.nama || s.username, isi, '<button type="button" class="btn btn-secondary-custom" id="sbTutup">Tutup</button>');
  $('#sbTutup').onclick = tutupLembar;
  if ($('#sbBuka')) $('#sbBuka').onclick = () => bukaKunci(s, $('#sbBuka'));
  if ($('#sbKunci')) $('#sbKunci').onclick = async () => {
    const yakin = await popup({ jenis: 'bahaya', judul: 'Kunci ' + (s.nama || s.username) + '?', pesan: 'Kolom status_kunci baris ' + s.baris + ' diisi Terkunci. Siswa langsung tidak bisa menyimpan jawaban dan tidak bisa login.', tombol: [{ label: 'Batal' }, { label: 'Kunci', gaya: 'bahaya', nilai: true }] });
    if (!yakin) return;
    const r = await kirim('ubahKunciAkun', { username: s.username, aksi: 'kunci', baris: s.baris }, { tombol: $('#sbKunci') });
    if (r && r.ok) { toast(r.pesan); S.st.akun = null; tutupLembar(); muatStatusUjian(true); }
    else if (r && r.muatUlang) muatStatusUjian(true);
  };
}

/* =========================================================================
 *  9. HASIL UJIAN
 * ========================================================================= */
async function tampilHasil() {
  if (S.hs.aktif) { tampilHasilUjian(); return; }
  if (!S.hs.daftar) {
    $('#isi').innerHTML = '<div class="memuat"><span class="spinner-border text-teal" aria-hidden="true"></span>Membaca nilai_peserta…</div>';
    try { S.hs.daftar = (await panggil('ambilDaftarHasil')).hasil; }
    catch (e) { $('#isi').innerHTML = '<div class="kotak galat" style="margin-top:12px"><b>Hasil belum bisa dimuat</b>' + esc(pesanGalat(e)) + '</div>'; return; }
    if (S.tab !== 'hasil' || S.hs.aktif) return;
  }
  $('#isi').innerHTML = '<div class="alat"><label class="cari">' + ik('cari') + '<span class="sr">Cari ujian</span><input id="hsCari" class="form-control" type="search" autocomplete="off" placeholder="Cari kategori atau paket" value="' + esc(S.hs.cari) + '"></label></div><div id="hsDaftar"></div>';
  $('#hsCari').oninput = e => { S.hs.cari = e.target.value; daftarHasil(); };
  daftarHasil();
}

function daftarHasil() {
  const q = kunci(S.hs.cari);
  const list = S.hs.daftar.filter(h => !q || kunci(h.kategori + ' ' + h.paket).includes(q));
  $('#hsDaftar').innerHTML = !S.hs.daftar.length ? '<div class="kosong"><b>Belum ada nilai</b>Nilai muncul setelah siswa menyelesaikan ujian.</div>'
    : !list.length ? '<div class="kosong"><b>Tidak ada yang cocok</b></div>'
    : list.map((h, i) => '<button type="button" class="pk hs" data-i="' + S.hs.daftar.indexOf(h) + '"><span class="pk-kepala"><span><b class="pk-nama">' + esc(h.kategori) + '</b>' +
      '<span class="pk-kelas">' + esc(teksPaket(h.paket)) + ', kelas ' + esc(h.kelas.join(', ') || '-') + ', ' + h.peserta + ' peserta</span></span>' +
      '<span class="pill p-selesai">' + esc(h.terakhir ? tglRel(h.terakhir.slice(0, 10)) : '-') + '</span></span>' +
      '<span class="uj-meta" style="padding:0 14px 12px">' + h.subtes.map(s => '<span class="tag">' + esc(singkatan(s.subtes)) + ': ' +
        (s.rata !== null ? 'rata-rata ' + angka2(s.rata) : '') + (s.menunggu ? (s.rata !== null ? ', ' : '') + s.menunggu + ' menunggu kalkulasi' : '') + '</span>').join('') + '</span></button>').join('');
  $$('#hsDaftar .hs').forEach(b => b.onclick = () => bukaHasil(S.hs.daftar[+b.dataset.i]));
}

async function bukaHasil(h) {
  S.hs.aktif = { kategori: h.kategori, paket: h.paket }; S.hs.data = null; S.hs.fKelas = ''; S.hs.fGrup = ''; S.hs.cariS = '';
  render(); window.scrollTo(0, 0);
  try {
    const r = await panggil('ambilHasil', S.hs.aktif);
    if (!S.hs.aktif || S.hs.aktif.paket !== h.paket || S.hs.aktif.kategori !== h.kategori) return;
    S.hs.data = r;
    if (S.tab === 'hasil') tampilHasilUjian();
  } catch (e) { $('#isi').innerHTML = '<div class="kotak galat" style="margin-top:12px"><b>Hasil belum bisa dimuat</b>' + esc(pesanGalat(e)) + '</div>'; }
}

function tutupHasil() { S.hs.aktif = null; S.hs.data = null; render(); window.scrollTo(0, 0); }

function tampilHasilUjian() {
  const x = S.hs.data;
  let h = '<button type="button" class="kembali" id="hsKembali">' + ik('kiri') + 'Semua hasil</button>';
  if (!x) { $('#isi').innerHTML = h + '<div class="memuat"><span class="spinner-border text-teal" aria-hidden="true"></span>Menyusun peringkat…</div>'; $('#hsKembali').onclick = tutupHasil; return; }
  const menunggu = x.statistik.reduce((a, s) => a + s.menunggu, 0);
  const ganda = x.siswa.filter(s => s.ganda.length).length;
  const kelas = [...new Set(x.siswa.map(s => s.kelas))].sort(urut);
  h += '<h2 class="pk-judul">' + esc(x.kategori) + '</h2><div class="pk-subjudul">' + esc(teksPaket(x.paket)) + ', ' + x.siswa.length + ' peserta' + (x.format_nilai ? ', format nilai ' + esc(x.format_nilai) : '') + '</div>' +
    '<div class="tabel-bungkus" style="max-height:none;margin-bottom:12px"><table class="table table-sm table-bordered table-hover align-middle tabel"><thead><tr><th>Sub-tes</th><th>Peserta</th><th>Rata-rata</th><th>Tertinggi</th><th>Terendah</th></tr></thead><tbody>' +
      x.statistik.map(s => '<tr><td>' + esc(s.subtes) + '</td><td>' + s.n + '</td><td>' + angka2(s.rata) + '</td><td>' + angka2(s.maks) + '</td><td>' + angka2(s.min) + '</td></tr>').join('') + '</tbody></table></div>' +
    (menunggu ? '<div class="kotak catatan">' + menunggu + ' nilai masih "Menunggu Kalkulasi" (IRT). code.gs menghitungnya otomatis setelah jadwal tutup, atau jalankan hitungNilaiIRT() dari editor.</div>' : '') +
    (ganda ? '<div class="kotak catatan">' + ganda + ' siswa punya nilai ganda di nilai_peserta; yang ditampilkan baris terakhir. periksaData() di code.gs mencantumkan baris-barisnya.</div>' : '') +
    '<div class="alat"><label class="cari">' + ik('cari') + '<span class="sr">Cari siswa</span><input id="hsCariS" class="form-control" type="search" autocomplete="off" placeholder="Cari nama atau sekolah" value="' + esc(S.hs.cariS) + '"></label>' +
      (kelas.length > 1 ? '<select id="hsKelas" class="form-select isian pilih-kecil" aria-label="Saring kelas"><option value="">Semua kelas</option>' + kelas.map(k => '<option value="' + esc(k) + '">Kelas ' + esc(k) + '</option>').join('') + '</select>' : '') +
      '<select id="hsGrup" class="form-select isian pilih-kecil" aria-label="Saring grup"></select></div>' +
    '<div class="alat"><button type="button" class="btn btn-secondary-custom" id="hsUnduh">' + ik('unggah') + 'Unduh CSV</button><button type="button" class="btn btn-secondary-custom" id="hsUlang">' + ik('muat') + 'Hitung ulang nilai</button></div>' +
    '<div class="ringkas" id="hsRingkas"></div><div id="hsDaftarS"></div>';
  $('#isi').innerHTML = h;
  $('#hsKembali').onclick = tutupHasil;
  $('#hsCariS').oninput = e => { S.hs.cariS = e.target.value; daftarPeringkat(); };
  if ($('#hsKelas')) { $('#hsKelas').value = S.hs.fKelas; $('#hsKelas').onchange = e => { S.hs.fKelas = e.target.value; S.hs.fGrup = ''; isiGrupHasil(); daftarPeringkat(); }; }
  $('#hsGrup').onchange = e => { S.hs.fGrup = e.target.value; daftarPeringkat(); };
  $('#hsUnduh').onclick = unduhCsv;
  $('#hsUlang').onclick = petunjukHitungUlang;
  isiGrupHasil();
  daftarPeringkat();
}

function isiGrupHasil() {
  const g = [...new Set(S.hs.data.siswa.filter(s => !S.hs.fKelas || s.kelas === S.hs.fKelas).map(s => s.grup).filter(Boolean))].sort(urut);
  $('#hsGrup').innerHTML = '<option value="">Semua grup</option>' + g.map(x => '<option value="' + esc(x) + '"' + (S.hs.fGrup === x ? ' selected' : '') + '>' + esc(x) + '</option>').join('');
}

function siswaHasil() {
  const q = kunci(S.hs.cariS);
  return S.hs.data.siswa.filter(s => (!S.hs.fKelas || s.kelas === S.hs.fKelas) && (!S.hs.fGrup || s.grup === S.hs.fGrup) && (!q || kunci(s.nama + ' ' + s.username + ' ' + s.asal).includes(q)));
}

function daftarPeringkat() {
  const x = S.hs.data, list = siswaHasil();
  const satu = x.subtes.length === 1;
  $('#hsRingkas').innerHTML = '<span>' + list.length + ' siswa' + (S.hs.fKelas || S.hs.fGrup || S.hs.cariS ? ' (peringkat tetap dari semua peserta)' : '') + '</span>';
  $('#hsDaftarS').innerHTML = list.length ? list.map(s => '<div class="sl hasil"><span class="sl-no">' + (s.peringkat || '–') + '</span><span class="sl-isi">' +
    '<span class="ps-nama">' + esc(s.nama || s.username) + (s.ganda.length ? '<span class="ganda">nilai ganda</span>' : '') + '</span>' +
    '<span class="ps-info" style="display:block">' + esc(s.username) + ', kelas ' + esc(s.kelas) + (s.grup ? ', ' + esc(s.grup) : '') + (s.asal ? ', ' + esc(s.asal) : '') + '</span>' +
    (satu ? '' : '<span class="sl-meta">' + x.subtes.map((t, i) => '<span class="tag">' + esc(singkatan(t)) + ' ' + esc(angka2(s.nilai[i])) + '</span>').join('') + '</span>') +
    '</span><span class="total' + (s.total === null ? ' teks' : '') + '">' + esc(s.total !== null ? angka2(s.total) : angka2(s.nilai.find(v => v !== null && typeof v !== 'number') || null)) + '</span></div>').join('')
    : '<div class="kosong"><b>Tidak ada siswa di saringan ini</b></div>';
}

function unduhCsv() {
  const x = S.hs.data, list = siswaHasil();
  const sel = v => { const t = v === null || v === undefined ? '' : (typeof v === 'number' ? String(v).replace('.', ',') : String(v)); return /[;"\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const baris = [['Peringkat', 'Username', 'Nama', 'Kelas', 'Grup', 'Asal sekolah'].concat(x.subtes, x.subtes.length > 1 ? ['Total'] : [])]
    .concat(list.map(s => [s.peringkat, s.username, s.nama, s.kelas, s.grup, s.asal].concat(s.nilai, x.subtes.length > 1 ? [s.total] : [])));
  const csv = '﻿' + baris.map(r => r.map(sel).join(';')).join('\r\n');
  const nama = ('hasil ' + x.kategori + ' ' + x.paket).replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-').toLowerCase() + '.csv';
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = nama;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Unduhan dimulai: ' + nama);
  } catch (e) { popup({ jenis: 'bahaya', judul: 'Unduhan gagal', pesan: pesanGalat(e) }); }
}

function petunjukHitungUlang() {
  const x = S.hs.data;
  const kode = "var HITUNG_ULANG_UJIAN = '" + x.hitungUlang.replace(/'/g, "\\'") + "';";
  bukaLembar('Hitung ulang nilai',
    '<p class="bantu" style="margin-top:0">Pakai setelah kunci jawaban atau bobot TKP diperbaiki. Penghitungan dijalankan oleh code.gs, agar tidak bentrok dengan nilai yang sedang dicatat saat siswa selesai ujian.</p>' +
    '<ol class="langkah"><li>Buka proyek Apps Script web app siswa, file code.gs.</li><li>Ganti baris <code>var HITUNG_ULANG_UJIAN</code> di bagian atas dengan:</li></ol>' +
    '<div class="dengan-tombol"><input class="form-control isian" id="huKode" readonly value="' + esc(kode) + '"><button type="button" class="btn btn-secondary-custom" id="huSalin">' + ik('salin') + 'Salin</button></div>' +
    '<ol class="langkah" start="3"><li>Pilih fungsi <b>hitungUlangNilai</b>, lalu tekan Jalankan. Hasilnya tercatat di Log eksekusi.</li><li>Kembali ke laman ini dan tekan tombol muat ulang di kanan atas.</li></ol>' +
    '<p class="bantu">Untuk satu sub-tes saja, tambahkan <code>| nama sub-tes</code> di akhir teks. Ujian IRT dihitung ulang dengan hitungNilaiIRT().</p>',
    '<button type="button" class="btn btn-primary-custom" id="huTutup">Selesai</button>');
  $('#huTutup').onclick = tutupLembar;
  $('#huSalin').onclick = async () => {
    const el = $('#huKode');
    try { await navigator.clipboard.writeText(el.value); toast('Teks disalin.'); }
    catch (e) { el.focus(); el.select(); toast('Teks sudah dipilih; tekan lama lalu Salin.'); }
  };
}

/* =========================================================================
 *  10. Masuk, sesi, dan mulai
 * ========================================================================= */
function tampilLogin(pesan) {
  hentikanAuto();
  $('#main-application').classList.add('d-none'); $('#main-application').classList.remove('d-flex');
  $('#login-screen').classList.remove('d-none'); $('#login-screen').classList.add('d-flex');
  const al = $('#login-alert');
  al.textContent = pesan || ''; al.style.display = pesan ? '' : 'none';
  // Di HP tidak difokuskan (sama dengan portal), supaya papan ketik tidak langsung menutupi kartu login.
  setTimeout(() => { const f = $('#login-nama').value ? $('#login-sandi') : $('#login-nama'); if (f && window.innerWidth >= 700) f.focus(); }, 50);
}

function tampilAplikasi() {
  $('#login-screen').classList.add('d-none'); $('#login-screen').classList.remove('d-flex');
  $('#main-application').classList.remove('d-none'); $('#main-application').classList.add('d-flex');
  isiIdentitas();
  renderNav();
  muat();
}

/** Nama dan peran di navbar & menu samping. */
function isiIdentitas() {
  const nama = (S.data && S.data.namaTampil) || S.namaTampil || S.admin;
  $('#nama-admin').textContent = 'Halo, ' + nama;
  $('#mobile-nama-admin').textContent = nama;
  $('#peran-admin').textContent = S.peran === 'Pengajar' ? 'Pengajar · ' + (S.data ? ringkasAksesTampil() : 'Kelola soal') : 'Admin';
}

function ringkasAksesTampil() {
  const a = String(S.data && S.data.akses || '');
  const m = a.match(/^sub-tes (.*); kelas (.*)$/);
  return m ? m[1] + (m[2] === 'semua' ? '' : ', kelas ' + m[2]) : 'Kelola soal';
}

function simpanSesi() {
  try { sessionStorage.setItem(KUNCI_SESI, JSON.stringify({ token: S.token, nama: S.admin, namaTampil: S.namaTampil, peran: S.peran, berlaku: S.berlaku })); } catch (e) { /* abaikan */ }
}

function sesiBerakhir(pesan) {
  S.token = ''; S.data = null; S.bank = null; S.pk = null; S.isiPk = null;
  try { sessionStorage.removeItem(KUNCI_SESI); } catch (e) { /* abaikan */ }
  tutupLembar();
  if (tutupPopupAktif) tutupPopupAktif();
  tampilLogin(pesan || 'Sesi admin berakhir. Silakan masuk lagi.');
}

async function masuk(e) {
  e.preventDefault();
  const tombol = $('#btn-login'), spin = $('#login-spinner'), al = $('#login-alert');
  al.style.display = 'none';
  tombol.disabled = true; spin.style.display = '';
  try {
    const r = await panggil('masukAdmin', { nama: $('#login-nama').value, sandi: $('#login-sandi').value });
    if (!r || !r.ok) { al.textContent = (r && r.galat) || 'Gagal masuk.'; al.style.display = ''; return; }
    S.token = r.token; S.admin = r.nama; S.namaTampil = r.namaTampil || r.nama; S.peran = r.peran || 'Admin'; S.berlaku = r.berlakuSampai;
    simpanSesi();
    $('#login-sandi').value = '';
    tampilAplikasi();
  } catch (err) {
    al.textContent = pesanGalat(err); al.style.display = '';
  } finally {
    tombol.disabled = false; spin.style.display = 'none';
  }
}

async function konfirmasiKeluar() {
  const ya = await popup({ jenis: 'info', judul: 'Keluar dari laman admin?', pesan: 'Sesi di perangkat ini diakhiri.',
    tombol: [{ label: 'Batal' }, { label: 'Keluar', gaya: 'bahaya', nilai: true }] });
  if (ya) sesiBerakhir(' ');
}

// Tombol Back HP: menutup pop-up/lembar/menu, lalu kembali dari rincian ke daftar (seperti navigasi.js portal)
(function () {
  if (window.top !== window || !window.history || typeof history.pushState !== 'function') return;
  const isi = () => { if (!(history.state && history.state.sscAdmin)) { try { history.pushState({ sscAdmin: 1 }, '', location.href); } catch (e) { /* abaikan */ } } };
  ['click', 'touchend', 'keydown'].forEach(j => document.addEventListener(j, isi, true));
  window.addEventListener('popstate', () => {
    const menu = $('#sidebarMenu');
    if (tutupPopupAktif) tutupPopupAktif();
    else if ($('#layar').classList.contains('buka')) tutupLembar();
    else if (menu && menu.classList.contains('show')) tutupMenuHp();
    else if ($('#main-application').classList.contains('d-none')) toast('Sudah di halaman masuk admin.');
    else if (kembaliKeDaftar()) { /* kembali ke daftar */ }
    else if (S.tab !== navAktif()[0].id) { S.tab = navAktif()[0].id; renderNav(); render(); }
    else toast('Sudah di halaman utama admin. Untuk keluar, buka menu lalu pilih Keluar.');
  });
})();

$('#versi-admin').textContent = VERSI_LAMAN;
$('#form-login').addEventListener('submit', masuk);
$('#tMuat').onclick = () => muat(true);
$('#lembarTutup').onclick = tutupLembar;
$('#layar').addEventListener('click', e => { if (e.target === $('#layar')) tutupLembar(); });
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (tutupPopupAktif) tutupPopupAktif();
  else if ($('#layar').classList.contains('buka')) tutupLembar();
});
(function () {
  let sesi = null;
  try { sesi = JSON.parse(sessionStorage.getItem(KUNCI_SESI) || 'null'); } catch (e) { sesi = null; }
  if (sesi && sesi.token && sesi.berlaku > Date.now()) {
    S.token = sesi.token; S.admin = sesi.nama; S.namaTampil = sesi.namaTampil || sesi.nama; S.peran = sesi.peran || 'Admin'; S.berlaku = sesi.berlaku;
    tampilAplikasi();
  }
  else tampilLogin('');
})();
