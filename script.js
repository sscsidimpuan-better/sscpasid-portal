// ==========================================
    // 0. PENGATURAN
    // ==========================================
    // Keluar dari halaman ujian (pindah aplikasi/tab, layar padam) selalu memunculkan PERINGATAN.
    // 0 = akun tidak pernah dikunci otomatis. Isi angka (mis. 3) jika ingin akun dikunci pada pelanggaran ke-N.
    const BATAS_PELANGGARAN = 0;
    // Pengaturan beban server (Google membatasi ±30 proses bersamaan per akun pemilik):
    const JEDA_SIMPAN_MS = 2000;          // jawaban dikirim paling sering 1x tiap 2 detik (klik beruntun digabung jadi satu kiriman)
    const JEDA_ACAK_KIRIM_AKHIR_MS = 15000; // saat waktu habis, pengiriman akhir disebar acak 0–15 detik (layar sudah terkunci)
    const JEDA_SEGARKAN_SETELAH_SELESAI_MS = [20000, 60000]; // daftar ujian disegarkan diam-diam 20–60 detik setelah ujian selesai
    // Tes Buta Warna: kesimpulan "Normal" jika jawaban benar minimal sekian bagian dari total soal (0.9 = 90%).
    const AMBANG_NORMAL_BUTA_WARNA = 0.9;

    let tokenSesi = null;
    let currentUser = null;
    let dataSemuaUjian = [];
    let kategoriUnikTampil = [];
    let subtesTampil = [];
    let kategoriAktif = null;
    let ujianDipilih = null;
    let sedangMembukaUjian = false;
    let offsetWaktuServer = 0;
    let intervalHitungMundur = null;
    let globalDataHasilUjian = [];
    let dataHasilTampil = [];

    // Status ujian yang sedang dikerjakan
    let ujianAktif = null;
    let daftarSoalAktif = [];
    let indeksSoalAktif = 0;
    let jawabanSiswa = {};
    let intervalTimer = null;
    let waktuAkhirUjian = 0;
    let sedangMengakhiri = false;
    let wakeLock = null;
    let jumlahPelanggaran = 0;
    let peringatanTertunda = false;

    // Antrean simpan otomatis
    let timerSimpan = null;
    let simpanBerjalan = false;
    let simpanTertunda = false;
    let percobaanSimpan = 0;

    // ==========================================
    // 1. UTILITAS
    // ==========================================
    // Penyimpanan sesi yang tidak membuat aplikasi macet jika browser menolak sessionStorage
    // (mis. mode privat Safari lama / pengaturan cookie pihak ketiga yang ketat).
    const penyimpanan = (function() {
        const cadangan = {};
        function aman(fn, bawaan) { try { return fn(); } catch (e) { return bawaan; } }
        return {
            getItem: function(k) {
                const ada = Object.prototype.hasOwnProperty.call(cadangan, k) ? cadangan[k] : null;
                const v = aman(function() { return window.sessionStorage.getItem(k); }, ada);
                return v === null ? ada : v;
            },
            setItem: function(k, v) { cadangan[k] = String(v); aman(function() { window.sessionStorage.setItem(k, String(v)); }); },
            removeItem: function(k) { delete cadangan[k]; aman(function() { window.sessionStorage.removeItem(k); }); }
        };
    })();

    function esc(s) {
        return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function(c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function sekarangServer() { return Date.now() + offsetWaktuServer; }

    function formatTanggalJam(ms) {
        if (!ms) return '';
        return new Date(ms).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    }

    function formatDurasi(ms) {
        const total = Math.max(0, Math.floor(ms / 1000));
        const hari = Math.floor(total / 86400);
        const jam = Math.floor((total % 86400) / 3600);
        const menit = Math.floor((total % 3600) / 60);
        const detik = total % 60;
        const p = function(n) { return n < 10 ? '0' + n : String(n); };
        return (hari > 0 ? hari + ' hari ' : '') + p(jam) + ':' + p(menit) + ':' + p(detik);
    }

    // Jeda sebelum mencoba ulang: 1, 2, 4, 8 detik (+ acak) agar siswa yang gagal bersamaan tidak mencoba ulang bersamaan.
    function jedaUlang(percobaan) {
        return Math.min(8000, 1000 * Math.pow(2, percobaan - 1)) + Math.random() * 1000;
    }

    // Memanggil fungsi server. opsi.ulang = jumlah percobaan ulang jika jaringan gagal / server sibuk.
    function panggilServer(namaFungsi, args, opsi) {
        opsi = opsi || {};
        const maks = opsi.ulang || 0;
        return new Promise(function(resolve, reject) {
            let percobaan = 0;
            function jalan() {
                const runner = google.script.run
                    .withSuccessHandler(function(res) {
                        if (res && res.status === 'sibuk' && percobaan < maks) {
                            percobaan++;
                            setTimeout(jalan, jedaUlang(percobaan));
                            return;
                        }
                        if (res && res.status === 'sesi_habis') {
                            sesiHabis(res.message);
                            reject(new Error(res.message));
                            return;
                        }
                        resolve(res || { status: 'error', message: 'Tidak ada balasan dari server.' });
                    })
                    .withFailureHandler(function(err) {
                        if (percobaan < maks) {
                            percobaan++;
                            setTimeout(jalan, jedaUlang(percobaan));
                        } else {
                            reject(err || new Error('Gagal terhubung ke server.'));
                        }
                    });
                runner[namaFungsi].apply(runner, args || []);
            }
            jalan();
        });
    }

    function tampilkanLayar(nama) {
        const layar = { login: 'login-screen', app: 'main-application', exam: 'exam-screen' };
        Object.keys(layar).forEach(function(k) {
            const el = document.getElementById(layar[k]);
            if (!el) return;
            el.classList.toggle('d-none', k !== nama);
            el.classList.toggle('d-flex', k === nama);
        });
    }

    // Lapisan penutup layar ujian (memuat soal / mengirim jawaban). Tampilannya sama dengan pop-up lain.
    function tampilOverlay(judul, keterangan, tombolHtml) {
        const ov = document.getElementById('exam-loading-overlay');
        if (!ov) return;
        ov.innerHTML = `
            <div class="popup-kartu">
                ${tombolHtml ? '<i class="bi bi-exclamation-triangle-fill text-danger popup-ikon"></i>'
                             : '<div class="spinner-border text-teal popup-spinner" role="status"></div>'}
                <h5 class="popup-judul">${esc(judul)}</h5>
                <p class="popup-pesan${tombolHtml ? '' : ' mb-0'}">${esc(keterangan || '')}</p>
                ${tombolHtml || ''}
            </div>`;
        ov.classList.remove('d-none');
        ov.classList.add('d-flex');
    }

    function tutupOverlay() {
        const ov = document.getElementById('exam-loading-overlay');
        if (ov) { ov.classList.remove('d-flex'); ov.classList.add('d-none'); }
    }

    function tampilModal(modalId) {
        const el = document.getElementById(modalId);
        if (el) bootstrap.Modal.getOrCreateInstance(el).show();
    }

    function tutupModal(modalId) {
        const el = document.getElementById(modalId);
        if (!el || typeof bootstrap === 'undefined') return;
        const m = bootstrap.Modal.getInstance(el);
        if (m) m.hide();
    }

    function tampilModalExamInfo() { tampilModal('modalExamInfo'); }

    function tampilkanPesanCustom(judul, pesan, iconClass = "bi-check-circle-fill", textClass = "text-success") {
        document.getElementById('custom-alert-title').textContent = judul;
        document.getElementById('custom-alert-message').textContent = pesan;
        document.getElementById('custom-alert-icon').className = `bi ${iconClass} ${textClass} popup-ikon`;
        tampilModal('modalCustomAlert');
    }

    // Pengganti confirm() bawaan browser, dengan tampilan yang sama seperti pop-up lain.
    function tampilkanKonfirmasi(opsi) {
        document.getElementById('konfirmasi-judul').textContent = opsi.judul || 'Konfirmasi';
        document.getElementById('konfirmasi-pesan').textContent = opsi.pesan || '';
        document.getElementById('konfirmasi-ikon').className = 'bi ' + (opsi.ikon || 'bi-question-circle-fill') + ' ' + (opsi.warna || 'text-warning') + ' popup-ikon';
        document.getElementById('konfirmasi-batal').textContent = opsi.teksBatal || 'Batal';
        const tombolYa = document.getElementById('konfirmasi-ya');
        tombolYa.textContent = opsi.teksYa || 'Ya';
        tombolYa.className = 'btn ' + (opsi.kelasYa || 'btn-primary-custom');
        tombolYa.onclick = function() {
            tutupModal('modalKonfirmasi');
            if (opsi.saatYa) opsi.saatYa();
        };
        tampilModal('modalKonfirmasi');
    }

    function tampilMemuat(judul, pesan) {
        document.getElementById('memuat-judul').textContent = judul || 'Memuat...';
        document.getElementById('memuat-pesan').textContent = pesan || 'Harap tunggu.';
        tampilModal('modalMemuat');
    }

    function tutupMemuat() {
        const el = document.getElementById('modalMemuat');
        if (!el) return;
        // Jika modal masih dalam animasi muncul, tutup setelah animasinya selesai
        if (el.classList.contains('show')) tutupModal('modalMemuat');
        else el.addEventListener('shown.bs.modal', function() { tutupModal('modalMemuat'); }, { once: true });
    }

    // ==========================================
    // 2. PENCEGAHAN REFRESH, SALIN & PINDAH HALAMAN
    // ==========================================
    window.addEventListener('keydown', function(e) {
        if (e.key === 'F5' || (e.ctrlKey && e.key === 'r') || (e.metaKey && e.key === 'r')) {
            e.preventDefault();
        }
    });

    function ujianBerjalan() {
        return !!(ujianAktif && daftarSoalAktif.length && !sedangMengakhiri);
    }

    function bukanIsian(target) {
        return !(target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA'));
    }

    ['copy', 'cut', 'contextmenu', 'dragstart', 'selectstart'].forEach(function(jenis) {
        document.addEventListener(jenis, function(e) {
            if (ujianBerjalan() && bukanIsian(e.target)) e.preventDefault();
        });
    });

    function aktifkanKeamanan() { document.body.classList.add('exam-active-security'); }
    function nonaktifkanKeamanan() { document.body.classList.remove('exam-active-security'); }

    function kunciPelanggaran() {
        return 'pelanggaran_' + (currentUser ? currentUser.username : '') + '_' + (ujianAktif ? ujianAktif.id_ujian : '');
    }

    document.addEventListener('visibilitychange', function() {
        if (document.visibilityState === 'hidden') {
            if (ujianBerjalan() && simpanTertunda) kirimSimpanan();
            if (ujianBerjalan()) catatPelanggaran();
            return;
        }
        if (ujianBerjalan()) jagaLayar();
        if (peringatanTertunda && ujianBerjalan()) {
            peringatanTertunda = false;
            const sisa = BATAS_PELANGGARAN > 0 ? BATAS_PELANGGARAN - jumlahPelanggaran : 0;
            tampilkanPesanCustom(
                'Peringatan (ke-' + jumlahPelanggaran + ')',
                'Anda terdeteksi meninggalkan halaman ujian. Tetap berada di halaman ini sampai ujian selesai.' +
                    (sisa > 0 ? ' Jika terjadi ' + sisa + ' kali lagi, akun Anda akan dikunci.' : ''),
                'bi-exclamation-octagon-fill', 'text-danger');
        }
    });

    function catatPelanggaran() {
        jumlahPelanggaran++;
        penyimpanan.setItem(kunciPelanggaran(), String(jumlahPelanggaran));
        if (BATAS_PELANGGARAN > 0 && jumlahPelanggaran >= BATAS_PELANGGARAN) {
            kunciAkunKarenaPelanggaran();
        } else {
            peringatanTertunda = true;
        }
    }

    function kunciAkunKarenaPelanggaran() {
        const id = ujianAktif.id_ujian;
        sedangMengakhiri = true;
        const lanjut = function() {
            kunciTerdeteksi('Akun Anda TERKUNCI karena terdeteksi meninggalkan halaman ujian sebanyak ' + jumlahPelanggaran + ' kali. Silakan lapor ke Admin untuk membuka akses.');
        };
        panggilServer('eksekusiKunciAkunCurang', [tokenSesi, id], { ulang: 3 }).then(lanjut, lanjut);
    }

    function kunciTerdeteksi(pesan) {
        akhiriSesiLokal(true);
        prosesLogout();
        tampilkanPesanCustom('Akses Terkunci', pesan || 'Akun Anda terkunci. Silakan lapor ke Admin.', 'bi-lock-fill', 'text-danger');
    }

    // Deteksi Pull-to-Refresh (usap layar ke bawah) di HP
    let touchStartY = 0;
    document.addEventListener('touchstart', function(e) {
        if (window.scrollY === 0) touchStartY = e.touches[0].clientY;
    }, { passive: true });

    document.addEventListener('touchend', function(e) {
        if (window.scrollY === 0 && touchStartY > 0) {
            const touchEndY = e.changedTouches[0].clientY;
            if (touchEndY - touchStartY > 120 && !ujianAktif) {
                if (currentUser) {
                    const activeTab = penyimpanan.getItem('active_tab_id') || 'dashboard';
                    switchTab(activeTab, document.getElementById('nav-' + activeTab));
                } else {
                    window.location.reload();
                }
            }
        }
        touchStartY = 0;
    }, { passive: true });

    document.addEventListener("DOMContentLoaded", function() {
        const savedToken = penyimpanan.getItem('ssc_token');
        const savedData = penyimpanan.getItem('ssc_siswa_data');
        if (!savedToken || !savedData) {
            penyimpanan.removeItem('ssc_siswa_data');
            return;
        }
        tokenSesi = savedToken;
        currentUser = JSON.parse(savedData);
        updateDataUI();

        const activeExam = penyimpanan.getItem('active_exam_id');
        if (activeExam) {
            bukaUjian(activeExam);
        } else {
            bukaAplikasiLengkap();
        }
    });

    // ==========================================
    // 3. LOGIN & LOGOUT
    // ==========================================
    function handleLogin(event) {
        event.preventDefault();
        siapkanPenjagaLayar();
        const btn = document.getElementById('btn-login');
        const spinner = document.getElementById('login-spinner');
        const alertBox = document.getElementById('login-alert');
        btn.disabled = true;
        spinner.style.display = 'inline-block';
        alertBox.style.display = 'none';

        panggilServer('prosesLogin', [
            document.getElementById('login-username').value,
            document.getElementById('login-password').value
        ], { ulang: 2 }).then(onLoginSuccess, onLoginFailure);
    }

    function onLoginSuccess(res) {
        const btn = document.getElementById('btn-login');
        const spinner = document.getElementById('login-spinner');
        const alertBox = document.getElementById('login-alert');
        btn.disabled = false;
        spinner.style.display = 'none';

        if (res.status === 'success') {
            tokenSesi = res.token;
            currentUser = res.data;
            penyimpanan.setItem('ssc_token', tokenSesi);
            penyimpanan.setItem('ssc_siswa_data', JSON.stringify(currentUser));
            updateDataUI();
            if (res.resume_id) {
                bukaUjian(res.resume_id);
            } else {
                bukaAplikasiLengkap();
            }
        } else {
            alertBox.textContent = res.message;
            alertBox.style.display = 'block';
        }
    }

    function onLoginFailure() {
        document.getElementById('btn-login').disabled = false;
        document.getElementById('login-spinner').style.display = 'none';
        const alertBox = document.getElementById('login-alert');
        alertBox.textContent = "Gagal terhubung ke server. Periksa koneksi internet Anda.";
        alertBox.style.display = 'block';
    }

    function prosesLogout() {
        if (ujianAktif) akhiriSesiLokal(false);
        hentikanTimer();
        tokenSesi = null;
        currentUser = null;
        ['ssc_token', 'ssc_siswa_data', 'active_exam_id', 'active_tab_id', 'filter_hasil_state'].forEach(function(k) {
            penyimpanan.removeItem(k);
        });
        tutupModal('modalLogout');
        tutupModal('modalExamInfo');
        document.getElementById('form-login').reset();
        document.getElementById('login-alert').style.display = 'none';
        tutupOverlay();
        tampilkanLayar('login');
    }

    function sesiHabis(pesan) {
        if (!tokenSesi) return;
        prosesLogout();
        tampilkanPesanCustom('Sesi Berakhir', pesan || 'Sesi Anda telah berakhir. Silakan login kembali.', 'bi-clock-history', 'text-warning');
    }

    // ==========================================
    // 4. TAMPILAN UMUM & NAVIGASI
    // ==========================================
    function updateDataUI() {
        if (!currentUser) return;
        document.getElementById('display-student-name').textContent = "Halo, " + currentUser.nama_siswa;
        document.getElementById('mobile-student-name').textContent = currentUser.nama_siswa;
        document.getElementById('mobile-student-id').textContent = currentUser.username;
        document.getElementById('welcome-title').textContent = "Hai, " + currentUser.nama_siswa + "!";
        document.getElementById('info-exam-nama').textContent = currentUser.nama_siswa;
        document.getElementById('info-exam-kelas').textContent = currentUser.kelas;
        document.getElementById('info-exam-grup').textContent = currentUser.grup;
    }

    function bukaAplikasiLengkap() {
        tampilkanLayar('app');
        const activeTab = penyimpanan.getItem('active_tab_id') || 'dashboard';
        switchTab(activeTab, document.getElementById('nav-' + activeTab));
    }

    function switchTab(tabId, element) {
        penyimpanan.setItem('active_tab_id', tabId);
        document.querySelectorAll('.sidebar .nav-link').forEach(function(link) { link.classList.remove('active'); });
        if (element) element.classList.add('active');
        document.querySelectorAll('.section').forEach(function(sec) { sec.classList.remove('active'); });
        const targetSec = document.getElementById(tabId);
        if (targetSec) targetSec.classList.add('active');

        const sidebarCollapse = document.getElementById('sidebarMenu');
        if (sidebarCollapse && sidebarCollapse.classList.contains('show')) {
            const bsCollapse = bootstrap.Collapse.getInstance(sidebarCollapse);
            if (bsCollapse) bsCollapse.hide();
        }

        if (tabId !== 'pilih-ujian') hentikanTimer();
        if (tabId === 'dashboard') muatBeranda();
        if (tabId === 'pilih-ujian') tarikDaftarUjian();
        if (tabId === 'hasil-ujian') muatHasilUjianSiswa();
    }

    // ==========================================
    // 5. BERANDA: JADWAL KBM & UPDATE INFORMASI
    // ==========================================
    function muatBeranda() {
        if (!tokenSesi) return;
        const bodyJadwal = document.getElementById('body-jadwal-kbm');
        const bodyInfo = document.getElementById('body-update-info');
        panggilServer('getDataBeranda', [tokenSesi], { ulang: 1 }).then(function(res) {
            if (res.status !== 'success') {
                bodyJadwal.innerHTML = `<tr><td colspan="4" class="text-danger py-3">${esc(res.message)}</td></tr>`;
                bodyInfo.innerHTML = '';
                return;
            }
            bodyJadwal.innerHTML = res.jadwal.length
                ? res.jadwal.map(function(j) {
                    return `<tr><td>${esc(j.tanggal)}</td><td class="text-start">${esc(j.materi)}</td><td>${esc(j.waktu)}</td><td>${esc(j.ruangan)}</td></tr>`;
                  }).join('')
                : '<tr><td colspan="4" class="text-muted py-4">Belum ada jadwal KBM untuk minggu ini.</td></tr>';

            bodyInfo.innerHTML = res.info.length
                ? res.info.map(function(i) {
                    return `<div class="border rounded-3 p-3 bg-light">
                        <div class="fw-semibold text-dark-green mb-1">${esc(i.judul)}</div>
                        ${i.link ? `<a href="${esc(i.link)}" target="_blank" rel="noopener" class="small text-teal fw-bold">Baca selengkapnya <i class="bi bi-box-arrow-up-right"></i></a>` : ''}
                    </div>`;
                  }).join('')
                : '<div class="text-center text-muted py-4">Belum ada informasi terbaru.</div>';
        }, function() {
            bodyJadwal.innerHTML = '<tr><td colspan="4" class="text-danger py-3">Gagal memuat jadwal. Periksa koneksi internet.</td></tr>';
            bodyInfo.innerHTML = '';
        });
    }

    // ==========================================
    // 6. MENU UJIAN: KATEGORI & SUB-TES
    // ==========================================
    function hentikanTimer() {
        if (intervalHitungMundur) {
            clearInterval(intervalHitungMundur);
            intervalHitungMundur = null;
        }
    }

    const HTML_MEMUAT_DAFTAR_UJIAN = `
        <div class="col-12 text-center mt-5">
            <div class="spinner-border text-teal mb-3"></div>
            <h6 class="text-muted">Sinkronisasi data penjadwalan dari server...</h6>
        </div>`;

    // diam = true: disegarkan di latar belakang tanpa memperlihatkan pemuat; jika gagal, daftar yang ada dibiarkan.
    function tarikDaftarUjian(bukaKategori, diam) {
        if (!tokenSesi) return;
        if (!diam) {
            const wadahMenu = document.getElementById('wadah-menu-ujian');
            wadahMenu.innerHTML = HTML_MEMUAT_DAFTAR_UJIAN;   // pesan gagal sebelumnya tidak tertinggal
            wadahMenu.classList.remove('d-none');
            document.getElementById('wadah-daftar-ujian-container').classList.add('d-none');
        }
        panggilServer('getDaftarUjian', [tokenSesi], { ulang: 2 }).then(function(res) {
            if (res.status !== 'success') {
                if (diam) return;
                document.getElementById('wadah-menu-ujian').innerHTML = `<div class="col-12 text-center mt-5"><p class="text-danger">${esc(res.message)}</p></div>`;
                return;
            }
            dataSemuaUjian = res.data || [];
            offsetWaktuServer = res.waktu_server - Date.now();
            document.getElementById('wadah-menu-ujian').classList.add('d-none');
            document.getElementById('wadah-daftar-ujian-container').classList.remove('d-none');
            const kat = bukaKategori || null;
            if (kat && dataSemuaUjian.some(function(u) { return u.kategori === kat; })) {
                bukaSubtesKategori(kat);
            } else {
                tampilkanDaftarKategori();
            }
        }, function() {
            if (diam) return;
            document.getElementById('wadah-menu-ujian').innerHTML = '<div class="col-12 text-center mt-5"><p class="text-danger">Gagal memuat daftar ujian. Periksa koneksi internet lalu usap layar ke bawah untuk memuat ulang.</p></div>';
        });
    }

    function aktifkanTabMenuUjian() {
        tampilkanLayar('app');
        penyimpanan.setItem('active_tab_id', 'pilih-ujian');
        document.querySelectorAll('.sidebar .nav-link').forEach(function(l) { l.classList.remove('active'); });
        const nav = document.getElementById('nav-pilih-ujian');
        if (nav) nav.classList.add('active');
        document.querySelectorAll('.section').forEach(function(sec) { sec.classList.remove('active'); });
        document.getElementById('pilih-ujian').classList.add('active');
    }

    function keMenuUjian(kategori) {
        aktifkanTabMenuUjian();
        tarikDaftarUjian(kategori || kategoriAktif);
    }

    // Setelah ujian berhasil diakhiri: status kartu ujian diperbarui di perangkat ini saja, tanpa bertanya ke server.
    // Saat waktu habis ratusan siswa selesai hampir bersamaan; memuat ulang daftar dari server di detik yang sama
    // menambah beban tepat ketika server paling sibuk. Daftar disegarkan diam-diam 20–60 detik kemudian.
    function keMenuUjianSetelahSelesai(ujian) {
        const item = dataSemuaUjian.find(function(x) { return x.id_ujian === ujian.id_ujian; });
        if (!item) { keMenuUjian(ujian.kategori); return; }   // daftar belum pernah dimuat (mis. ujian dilanjutkan dari login)
        item.user_status_ujian = 'Tes Selesai';
        aktifkanTabMenuUjian();
        bukaSubtesKategori(ujian.kategori);
        const jeda = JEDA_SEGARKAN_SETELAH_SELESAI_MS[0] + Math.random() * (JEDA_SEGARKAN_SETELAH_SELESAI_MS[1] - JEDA_SEGARKAN_SETELAH_SELESAI_MS[0]);
        setTimeout(function() {
            if (tokenSesi && !ujianAktif && penyimpanan.getItem('active_tab_id') === 'pilih-ujian') tarikDaftarUjian(kategoriAktif, true);
        }, jeda);
    }

    function tampilkanDaftarKategori() {
        hentikanTimer();
        kategoriAktif = null;
        document.getElementById('pilih-ujian-title').textContent = "Daftar Ujian Tersedia";
        const btnKembali = document.getElementById('btn-kembali-ujian');
        if (btnKembali) btnKembali.classList.add('d-none');

        const wadahGrid = document.getElementById('wadah-daftar-ujian');
        if (dataSemuaUjian.length === 0) {
            wadahGrid.innerHTML = `<div class="col-12 text-center mt-5"><p class="text-muted">Tidak ada ujian yang tersedia untuk kelas Anda saat ini.</p></div>`;
            return;
        }
        kategoriUnikTampil = [...new Set(dataSemuaUjian.map(function(item) { return item.kategori; }))];
        wadahGrid.innerHTML = kategoriUnikTampil.map(function(kategori, i) {
            return `
                <div class="col-md-6 col-lg-4">
                    <div class="card card-custom p-5 h-100 border-0 shadow-sm card-click text-center d-flex flex-column justify-content-center align-items-center" onclick="bukaSubtesKategoriIdx(${i})">
                        <i class="bi bi-journal-richtext text-teal mb-3" style="font-size: 3rem;"></i>
                        <h4 class="fw-bold text-dark-green mb-2 text-uppercase">${esc(kategori)}</h4>
                        <p class="text-muted small mb-0">Klik untuk melihat sub-tes ujian.</p>
                    </div>
                </div>`;
        }).join('');
    }

    function bukaSubtesKategoriIdx(i) {
        if (kategoriUnikTampil[i] !== undefined) bukaSubtesKategori(kategoriUnikTampil[i]);
    }

    function bukaSubtesKategori(namaKategori) {
        hentikanTimer();
        kategoriAktif = namaKategori;
        document.getElementById('pilih-ujian-title').textContent = String(namaKategori).toUpperCase();
        const btnKembali = document.getElementById('btn-kembali-ujian');
        if (btnKembali) btnKembali.classList.remove('d-none');
        document.getElementById('wadah-menu-ujian').classList.add('d-none');
        document.getElementById('wadah-daftar-ujian-container').classList.remove('d-none');

        const wadahGrid = document.getElementById('wadah-daftar-ujian');
        subtesTampil = dataSemuaUjian.filter(function(item) { return item.kategori === namaKategori; });
        const daftarCountdown = [];

        wadahGrid.innerHTML = subtesTampil.map(function(ujian, index) {
            let badgeStatus, teksStatus, tombolAksi;
            const idStatus = `status_teks_${index}`;
            const idTombol = `tombol_aksi_${index}`;
            const sedangDiTabIni = ujianAktif && ujianAktif.id_ujian === ujian.id_ujian;

            if (ujian.user_status_kunci === "Terkunci") {
                badgeStatus = "text-danger fw-bold";
                teksStatus = "Terkunci (Pelanggaran)";
                tombolAksi = `<button class="btn btn-danger w-100 py-2 fw-bold text-white border-0 shadow-sm" disabled>Terkunci Akses</button>`;
            } else if (ujian.user_status_ujian === "Tes Selesai") {
                badgeStatus = "text-teal fw-bold";
                teksStatus = "Telah Dikerjakan";
                tombolAksi = `<button class="btn btn-secondary w-100 py-2 fw-bold text-white border-0" disabled style="background-color: #9ca3af;">Selesai Dikerjakan</button>`;
            } else if (sedangDiTabIni || ujian.user_status_ujian === "Tes Dikerjakan") {
                badgeStatus = "text-warning fw-bold";
                teksStatus = "Sedang Dikerjakan";
                tombolAksi = `<button class="btn btn-warning w-100 py-2 fw-bold text-dark border-0 shadow-sm" onclick="konfirmasiMulaiUjianIdx(${index})">Lanjutkan Ujian</button>`;
            } else if (ujian.is_locked) {
                badgeStatus = "text-danger fw-bold";
                if (ujian.waktu_buka && ujian.waktu_buka > sekarangServer()) {
                    teksStatus = `<span id="${idStatus}">Menghitung waktu...</span>`;
                    daftarCountdown.push({ idStatus: idStatus, idTombol: idTombol, index: index, waktuBuka: ujian.waktu_buka });
                } else {
                    teksStatus = `Terkunci (selesaikan sub-tes sebelumnya)`;
                }
                tombolAksi = `<button id="${idTombol}" class="btn btn-light border w-100 py-2 fw-bold text-muted" disabled><i class="bi bi-lock-fill"></i> Belum Tersedia</button>`;
            } else if (ujian.status_jadwal === "Aktif") {
                badgeStatus = "text-success fw-bold";
                teksStatus = "Sedang Berlangsung";
                tombolAksi = `<button class="btn btn-primary-custom w-100 shadow-sm py-2 fw-bold" onclick="konfirmasiMulaiUjianIdx(${index})">Mulai Kerjakan</button>`;
            } else if (ujian.status_jadwal === "Selesai") {
                badgeStatus = "text-teal fw-bold";
                teksStatus = "Tuntas / Selesai";
                tombolAksi = `<button class="btn btn-secondary w-100 py-2 fw-bold text-white border-0" disabled style="background-color: #9ca3af;">Tes Selesai</button>`;
            } else {
                badgeStatus = "text-warning fw-bold";
                if (ujian.waktu_buka) {
                    teksStatus = `<span id="${idStatus}">Menghitung waktu...</span>`;
                    daftarCountdown.push({ idStatus: idStatus, idTombol: idTombol, index: index, waktuBuka: ujian.waktu_buka });
                } else {
                    teksStatus = `Belum Dimulai`;
                }
                tombolAksi = `<button id="${idTombol}" class="btn btn-light border w-100 py-2 fw-bold text-muted" disabled>Belum Tersedia</button>`;
            }

            const infoTutup = (ujian.waktu_tutup && ujian.status_jadwal !== 'Selesai')
                ? `<span class="d-block small text-muted mt-1">Ditutup: ${esc(formatTanggalJam(ujian.waktu_tutup))}</span>` : '';

            return `
                <div class="col-md-6 col-lg-4">
                    <div class="card h-100 border-0 shadow-sm overflow-hidden" style="border-radius: 12px;">
                        <div class="bg-teal text-white text-center py-2 fw-bold small text-uppercase">${esc(ujian.kategori)}</div>
                        <div class="card-body p-4 text-center d-flex flex-column">
                            <i class="bi bi-file-earmark-text text-teal mb-3" style="font-size: 2.5rem;"></i>
                            <h5 class="fw-bold text-dark-green mb-2">${esc(ujian.judul || ujian.subtes)}</h5>
                            ${ujian.bagian ? `<p class="small text-dark mb-2">${ujian.bagian.map(esc).join(' &middot; ')}<span class="d-block text-muted">dikerjakan sekaligus dalam satu halaman</span></p>` : ''}
                            <p class="text-muted small mb-4">${esc(ujian.jumlah_soal)} Soal | ${esc(ujian.durasi)} Menit | Paket: ${esc(ujian.paket_soal)}</p>
                            <div class="mt-auto">
                                <div class="bg-light rounded-3 p-2 mb-3 border">
                                    <span class="d-block small text-muted mb-1"><i class="bi bi-clock me-1"></i>Status Jadwal:</span>
                                    <span class="${badgeStatus}">${teksStatus}</span>
                                    ${infoTutup}
                                </div>
                                ${tombolAksi}
                            </div>
                        </div>
                    </div>
                </div>`;
        }).join('');

        if (daftarCountdown.length > 0) jalankanCountdown(daftarCountdown);
    }

    // Saat waktu buka tiba, tombol "Mulai" diaktifkan langsung di perangkat siswa tanpa bertanya ke server,
    // supaya ratusan siswa tidak memuat ulang daftar ujian pada detik yang sama. Server tetap memeriksa
    // ulang semua syarat (jadwal & urutan Blocking Time) saat tombol Mulai ditekan.
    function jalankanCountdown(daftarCountdown) {
        hentikanTimer();
        const tick = function() {
            const sekarang = sekarangServer();
            daftarCountdown.forEach(function(item) {
                if (item.terbuka) return;
                const el = document.getElementById(item.idStatus);
                const sisa = item.waktuBuka - sekarang;
                if (sisa > 0) {
                    if (el) el.textContent = 'Dibuka dalam ' + formatDurasi(sisa);
                    return;
                }
                item.terbuka = true;
                if (el) { el.textContent = 'Sedang Berlangsung'; el.parentElement.className = 'text-success fw-bold'; }
                const tombol = document.getElementById(item.idTombol);
                if (tombol) {
                    tombol.disabled = false;
                    tombol.className = 'btn btn-primary-custom w-100 shadow-sm py-2 fw-bold';
                    tombol.textContent = 'Mulai Kerjakan';
                    tombol.onclick = function() { konfirmasiMulaiUjianIdx(item.index); };
                }
            });
            if (daftarCountdown.every(function(item) { return item.terbuka; })) hentikanTimer();
        };
        tick();
        intervalHitungMundur = setInterval(tick, 1000);
    }

    function kembaliKeMenuUjian() {
        hentikanTimer();
        tampilkanDaftarKategori();
    }

    // ==========================================
    // 7. MULAI / LANJUTKAN UJIAN
    // ==========================================
    function konfirmasiMulaiUjianIdx(index) {
        const ujian = subtesTampil[index];
        if (!ujian) return;
        if (ujianAktif && ujianAktif.id_ujian !== ujian.id_ujian) {
            tampilkanPesanCustom('Ujian Lain Masih Berjalan', 'Selesaikan dulu "' + (ujianAktif.judul || ujianAktif.subtes) + '" sebelum memulai sub-tes lain.', 'bi-exclamation-triangle-fill', 'text-warning');
            return;
        }
        if (ujianAktif && daftarSoalAktif.length) {
            kembaliKeLayarUjian();
            return;
        }
        ujianDipilih = ujian;
        document.getElementById('modal-subtes-title').textContent = ujian.judul || ujian.subtes;
        document.getElementById('modal-subtes-waktu').textContent = ujian.durasi;
        document.getElementById('modal-subtes-jumlah').textContent = ujian.jumlah_soal;
        tampilModal('modalMulaiUjian');
    }

    function eksekusiMulaiUjian() {
        siapkanPenjagaLayar();
        tutupModal('modalMulaiUjian');
        if (ujianDipilih && !sedangMembukaUjian) bukaUjian(ujianDipilih.id_ujian);
    }

    function kembaliKeLayarUjian() {
        tampilkanLayar('exam');
        tutupOverlay();
    }

    function bukaUjian(idUjian) {
        if (sedangMembukaUjian) return;
        sedangMembukaUjian = true;
        hentikanTimer();
        tampilkanLayar('exam');
        document.getElementById('exam-title').innerText = '';
        tampilOverlay('Menyiapkan soal...', 'Harap tunggu, soal sedang dimuat dari server.');

        panggilServer('mulaiUjian', [tokenSesi, idUjian], { ulang: 3 }).then(function(res) {
            sedangMembukaUjian = false;
            if (res.status === 'success') {
                mulaiSesiUjian(res);
                return;
            }
            penyimpanan.removeItem('active_exam_id');
            tutupOverlay();
            if (res.status === 'terkunci') {
                kunciTerdeteksi(res.message);
                return;
            }
            const kategori = ujianDipilih ? ujianDipilih.kategori : kategoriAktif;
            keMenuUjian(kategori);
            if (res.status === 'waktu_habis') {
                tampilkanPesanCustom('Waktu Habis', res.message, 'bi-alarm-fill', 'text-warning');
            } else if (res.status === 'selesai') {
                tampilkanPesanCustom('Sudah Dikerjakan', res.message, 'bi-check-circle-fill', 'text-success');
            } else {
                tampilkanPesanCustom('Pemberitahuan', res.message, 'bi-info-circle-fill', 'text-info');
            }
        }, function(err) {
            sedangMembukaUjian = false;
            tutupOverlay();
            tampilkanLayar(tokenSesi ? 'app' : 'login');
            if (tokenSesi) {
                tampilkanPesanCustom('Gagal Terhubung', 'Soal gagal dimuat karena gangguan jaringan. Silakan coba lagi.', 'bi-wifi-off', 'text-danger');
                keMenuUjian(kategoriAktif);
            }
        });
    }

    // ---- Cadangan jawaban di perangkat ini ----
    // Server adalah sumber utama. Perangkat hanya menyimpan perubahan yang BELUM sempat terkirim, lengkap
    // dengan waktunya. Saat siswa pindah perangkat lalu kembali ke perangkat ini, perubahan lama yang tersisa
    // di sini tidak akan menimpa jawaban yang lebih baru dari perangkat lain.
    let perubahanTertunda = {};   // { nomor: { v: 'B' atau null (dihapus), t: waktu server (ms) } }

    function kunciJawabanLokal(id) { return 'jawaban_tertunda_' + (currentUser ? currentUser.username : '') + '_' + id; }

    function simpanCadangan() {
        if (!ujianAktif) return;
        penyimpanan.setItem(kunciJawabanLokal(ujianAktif.id_ujian), JSON.stringify(perubahanTertunda));
    }

    function catatPerubahan(nomor, nilai) {
        perubahanTertunda[nomor] = { v: nilai || null, t: sekarangServer() };
        simpanCadangan();
    }

    // Soal pertama yang belum dijawab (dipakai saat melanjutkan ujian, termasuk dari perangkat lain).
    function indeksLanjut() {
        const adaJawaban = daftarSoalAktif.some(function(s, i) { return sudahDijawab(i); });
        if (!adaJawaban) return 0;
        const kosong = daftarSoalAktif.findIndex(function(s, i) { return !sudahDijawab(i); });
        return kosong >= 0 ? kosong : daftarSoalAktif.length - 1;
    }

    function mulaiSesiUjian(res) {
        if (res.token_baru) {
            tokenSesi = res.token_baru;
            penyimpanan.setItem('ssc_token', tokenSesi);
        }
        ujianAktif = res.ujian;
        daftarSoalAktif = res.soal || [];
        offsetWaktuServer = res.waktu_server - Date.now();
        sedangMengakhiri = false;
        percobaanSimpan = 0;
        penyimpanan.setItem('active_exam_id', ujianAktif.id_ujian);

        // Jawaban dari server, lalu ditambah perubahan di perangkat ini yang belum terkirim
        // HANYA jika perubahan itu lebih baru daripada simpanan terakhir di server.
        jawabanSiswa = Object.assign({}, res.jawaban || {});
        let tertunda = {};
        try { tertunda = JSON.parse(penyimpanan.getItem(kunciJawabanLokal(ujianAktif.id_ujian)) || '{}') || {}; } catch (e) {}
        const waktuServerTerakhir = Number(res.jawaban_diperbarui) || 0;
        perubahanTertunda = {};
        Object.keys(tertunda).forEach(function(nomor) {
            const p = tertunda[nomor];
            if (!p || typeof p !== 'object' || !(Number(p.t) > waktuServerTerakhir)) return;
            if (p.v === null || p.v === '') delete jawabanSiswa[nomor];
            else jawabanSiswa[nomor] = p.v;
            perubahanTertunda[nomor] = p;
        });
        simpanCadangan();
        const adaTertunda = Object.keys(perubahanTertunda).length > 0;

        jumlahPelanggaran = parseInt(penyimpanan.getItem(kunciPelanggaran()) || '0', 10);
        peringatanTertunda = false;
        waktuAkhirUjian = Date.now() + res.sisa_detik * 1000;

        document.getElementById('exam-title').innerText = ujianAktif.judul || ujianAktif.subtes;
        tutupOverlay();
        renderGridNomor();
        renderSoalKeUI(indeksLanjut());
        mulaiTimerUjian();
        peringatanLayarDitutup = false;
        jagaLayar();
        aktifkanKeamanan();
        setStatusSimpan('');
        if (adaTertunda) jadwalkanSimpan(true);
    }

    // ==========================================
    // 8. RENDER SOAL & GRID NAVIGASI
    // ==========================================
    function sudahDijawab(index) {
        const soal = daftarSoalAktif[index];
        return !!(soal && jawabanSiswa[soal.nomor]);
    }

    function renderGridNomor() {
        const grid = document.getElementById('grid-nomor');
        grid.innerHTML = '';
        daftarSoalAktif.forEach(function(soal, index) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn-nomor';
            btn.id = 'btn-nav-' + index;
            btn.innerText = soal.nomor;
            btn.onclick = function() { tutupPanelNomor(); renderSoalKeUI(index); };
            grid.appendChild(btn);
            tandaiGrid(index, true);
        });
        perbaruiJumlahTerjawab();
    }

    function tandaiGrid(index, tanpaHitung) {
        const btn = document.getElementById('btn-nav-' + index);
        if (!btn) return;
        const ada = sudahDijawab(index);
        btn.classList.toggle('terjawab', ada);
        btn.classList.toggle('bg-teal', ada);
        if (!tanpaHitung) perbaruiJumlahTerjawab();
    }

    function perbaruiJumlahTerjawab() {
        let n = 0;
        daftarSoalAktif.forEach(function(_, i) { if (sudahDijawab(i)) n++; });
        const teks = n + '/' + daftarSoalAktif.length;
        document.querySelectorAll('.teks-terjawab').forEach(function(el) { el.textContent = teks; });
    }

    // Panel daftar nomor (di HP/tablet berupa panel geser dari bawah)
    function tutupPanelNomor() {
        const el = document.getElementById('panel-nomor');
        if (!el || !el.classList.contains('show') || typeof bootstrap === 'undefined') return;
        bootstrap.Offcanvas.getOrCreateInstance(el).hide();
    }

    function renderSoalKeUI(indexTarget) {
        indeksSoalAktif = indexTarget;
        const dataSoal = daftarSoalAktif[indeksSoalAktif];
        if (!dataSoal) return;

        document.getElementById('nomor-soal-aktif').textContent = dataSoal.nomor;
        // Ujian gabungan (SKD): nama sub-tes soal ini ditampilkan kecil, soal tetap bersambung dalam satu halaman
        const elBagian = document.getElementById('bagian-soal-aktif');
        if (elBagian) {
            elBagian.textContent = dataSoal.bagian || '';
            elBagian.classList.toggle('d-none', !dataSoal.bagian);
        }
        const wadahOpsi = document.getElementById('wadah-opsi');
        // Rumus soal sebelumnya dilepas dari MathJax sebelum isinya diganti, agar memori tidak terus bertambah.
        if (typeof MathJax !== 'undefined' && MathJax.typesetClear) {
            MathJax.typesetClear([document.getElementById('teks-soal'), wadahOpsi]);
        }
        // Pertanyaan & opsi berisi HTML dari bank soal (gambar, tabel, rumus) sehingga ditampilkan apa adanya.
        document.getElementById('teks-soal').innerHTML = `<div class="soal-isi">${dataSoal.pertanyaan}</div>`;

        const opsi = dataSoal.opsi || {};
        wadahOpsi.className = 'opsi-daftar';

        if (!opsi.A || String(opsi.A).trim() === "") {
            const nilaiTersimpan = jawabanSiswa[dataSoal.nomor] || "";
            wadahOpsi.innerHTML = `
                <div>
                    <label class="form-label text-muted fw-bold small" for="input-isian">Jawaban Isian Singkat:</label>
                    <input type="text" class="form-control" id="input-isian" autocomplete="off"
                           placeholder="Ketik jawaban Anda di sini..."
                           value="${esc(nilaiTersimpan)}"
                           oninput="ubahJawabanIsian(${indexTarget}, this.value)"
                           onblur="ubahJawabanIsian(${indexTarget}, this.value, true)"
                           style="border: 2px solid var(--teal); border-radius: 8px;">
                    <div class="form-text">Jawaban tersimpan otomatis saat Anda mengetik.</div>
                </div>`;
        } else {
            const hurufAda = ['A', 'B', 'C', 'D', 'E'].filter(function(h) { return opsi[h] && String(opsi[h]).trim() !== ""; });
            wadahOpsi.innerHTML = hurufAda.map(function(huruf) {
                const dipilih = jawabanSiswa[dataSoal.nomor] === huruf;
                return `
                    <div class="opsi-wrapper">
                        <input type="radio" name="radioOpsi" class="opsi-radio" id="opsi-${huruf}" value="${huruf}" ${dipilih ? 'checked' : ''} onchange="simpanJawabanPG(${indexTarget}, '${huruf}')">
                        <label id="label-opsi-${huruf}" for="opsi-${huruf}" class="opsi-label${dipilih ? ' dipilih' : ''}">
                            <span id="circle-opsi-${huruf}" class="opsi-huruf">${huruf}</span>
                            <span class="opsi-teks">${opsi[huruf]}</span>
                        </label>
                    </div>`;
            }).join('');
        }

        if (typeof MathJax !== 'undefined' && MathJax.typesetPromise) {
            MathJax.typesetPromise([document.getElementById('teks-soal'), wadahOpsi]).catch(function(err) {
                console.warn('Gagal merender MathJax di soal:', err.message);
            });
        }

        document.querySelectorAll('.btn-nomor').forEach(function(btn) { btn.classList.remove('aktif'); });
        const btnAktif = document.getElementById('btn-nav-' + indexTarget);
        if (btnAktif) btnAktif.classList.add('aktif');

        const btnNext = document.getElementById('btn-next-soal');
        const btnSelesai = document.getElementById('btn-selesai-soal');
        const terakhir = indeksSoalAktif === daftarSoalAktif.length - 1;
        btnNext.classList.toggle('d-none', terakhir);
        btnSelesai.classList.toggle('d-none', !terakhir);
        document.getElementById('btn-prev-soal').disabled = indeksSoalAktif === 0;
        // Soal baru selalu dibuka dari atas (kepala ujian menempel, jadi nomor & teks soal langsung terlihat)
        window.scrollTo(0, 0);
    }

    function navigasiSoal(step) {
        const targetIndex = indeksSoalAktif + step;
        if (targetIndex >= 0 && targetIndex < daftarSoalAktif.length) renderSoalKeUI(targetIndex);
    }

    function simpanJawabanPG(index, hurufJawaban) {
        if (!ujianBerjalan()) return;
        const soal = daftarSoalAktif[index];
        jawabanSiswa[soal.nomor] = hurufJawaban;

        ['A', 'B', 'C', 'D', 'E'].forEach(function(huruf) {
            const labelEl = document.getElementById('label-opsi-' + huruf);
            if (labelEl) labelEl.classList.toggle('dipilih', huruf === hurufJawaban);
        });

        tandaiGrid(index);
        catatPerubahan(soal.nomor, hurufJawaban);
        jadwalkanSimpan();
    }

    function ubahJawabanIsian(index, teks, segera) {
        if (!ujianBerjalan()) return;
        const soal = daftarSoalAktif[index];
        const bersih = String(teks || '').trim();
        const sebelum = jawabanSiswa[soal.nomor] || '';
        if (bersih) jawabanSiswa[soal.nomor] = bersih;
        else delete jawabanSiswa[soal.nomor];
        tandaiGrid(index);
        if (sebelum !== bersih) {
            catatPerubahan(soal.nomor, bersih);
            jadwalkanSimpan(!!segera);
        } else if (segera && simpanTertunda) {
            jadwalkanSimpan(true);
        }
    }

    // ==========================================
    // 9. SIMPAN OTOMATIS (ANTREAN SATU PER SATU)
    // ==========================================
    // Pemberitahuan mengambang di bawah kepala ujian.
    // 'menyimpan' & 'gagal' tetap tampil sampai keadaan berubah; 'tersimpan' hilang sendiri; '' = sembunyikan.
    let timerNotifSimpan = null;
    function setStatusSimpan(keadaan) {
        const el = document.getElementById('status-simpan');
        if (!el) return;
        clearTimeout(timerNotifSimpan);
        el.dataset.keadaan = keadaan || '';
        if (keadaan === 'menyimpan') el.innerHTML = '<span class="spinner-border text-secondary" aria-hidden="true"></span>Menyimpan jawaban…';
        else if (keadaan === 'gagal') el.innerHTML = '<i class="bi bi-wifi-off"></i>Belum tersimpan, mencoba lagi…';
        else if (keadaan === 'tersimpan') el.innerHTML = '<i class="bi bi-check-circle-fill"></i>Jawaban tersimpan';
        else { el.classList.remove('tampil'); return; }
        el.classList.add('tampil');
        if (keadaan === 'tersimpan') timerNotifSimpan = setTimeout(function() { el.classList.remove('tampil'); }, 1800);
    }

    // segera = true -> kirim sekarang (mis. saat keluar kolom isian / halaman disembunyikan).
    // Selain itu kiriman dibatasi 1x per JEDA_SIMPAN_MS; perubahan di antaranya ikut terkirim bersama.
    function jadwalkanSimpan(segera) {
        if (!ujianAktif) return;
        simpanTertunda = true;
        setStatusSimpan('menyimpan');
        if (segera) {
            clearTimeout(timerSimpan);
            timerSimpan = null;
            kirimSimpanan();
            return;
        }
        if (timerSimpan) return;
        timerSimpan = setTimeout(kirimSimpanan, JEDA_SIMPAN_MS);
    }

    function kirimSimpanan() {
        clearTimeout(timerSimpan);
        timerSimpan = null;
        if (!ujianBerjalan() || simpanBerjalan || !simpanTertunda) return;
        simpanTertunda = false;
        simpanBerjalan = true;
        const id = ujianAktif.id_ujian;
        // Catat perubahan mana yang ikut terkirim, supaya hanya itu yang dihapus dari cadangan setelah berhasil
        const ikutTerkirim = {};
        Object.keys(perubahanTertunda).forEach(function(k) { ikutTerkirim[k] = perubahanTertunda[k].t; });

        const gagalKirim = function(pesan) {
            simpanBerjalan = false;
            simpanTertunda = true;
            percobaanSimpan++;
            setStatusSimpan('gagal');
            clearTimeout(timerSimpan);
            timerSimpan = setTimeout(kirimSimpanan, Math.min(30000, jedaUlang(percobaanSimpan) * 2));
        };

        google.script.run
            .withSuccessHandler(function(res) {
                if (!ujianAktif || ujianAktif.id_ujian !== id) { simpanBerjalan = false; return; }
                if (res && res.status === 'success') {
                    simpanBerjalan = false;
                    percobaanSimpan = 0;
                    Object.keys(ikutTerkirim).forEach(function(k) {
                        if (perubahanTertunda[k] && perubahanTertunda[k].t === ikutTerkirim[k]) delete perubahanTertunda[k];
                    });
                    simpanCadangan();
                    sinkronkanTimer(res.sisa_detik);
                    if (simpanTertunda) jadwalkanSimpan();
                    else setStatusSimpan('tersimpan');
                } else if (res && (res.status === 'sibuk' || res.status === 'error')) {
                    gagalKirim(res.message);
                } else {
                    simpanBerjalan = false;
                    tanganiAkhirDariServer(res || {});
                }
            })
            .withFailureHandler(function(err) { gagalKirim(err && err.message); })
            .simpanJawaban(tokenSesi, id, JSON.stringify(jawabanSiswa));
    }

    // Server memberi tahu bahwa ujian sudah tidak bisa diubah (terkunci / selesai / waktu habis / sesi habis).
    function tanganiAkhirDariServer(res) {
        if (res.status === 'sesi_habis') { sesiHabis(res.message); return; }
        if (res.status === 'terkunci') { kunciTerdeteksi(res.message); return; }
        const kategori = ujianAktif ? ujianAktif.kategori : kategoriAktif;
        akhiriSesiLokal(true);
        keMenuUjian(kategori);
        tampilkanPesanCustom(res.status === 'waktu_habis' ? 'Waktu Habis' : 'Ujian Berakhir', res.message || 'Ujian ini sudah berakhir.', 'bi-alarm-fill', 'text-warning');
    }

    function sinkronkanTimer(sisaDetik) {
        if (typeof sisaDetik !== 'number') return;
        const baru = Date.now() + sisaDetik * 1000;
        if (Math.abs(baru - waktuAkhirUjian) > 3000) waktuAkhirUjian = baru;
    }

    // ==========================================
    // 10. TIMER & SELESAI UJIAN
    // ==========================================
    function mulaiTimerUjian() {
        if (intervalTimer) clearInterval(intervalTimer);
        const elSisaWaktu = document.getElementById('exam-timer');
        const boxSisaWaktu = elSisaWaktu.parentElement;
        boxSisaWaktu.classList.remove('bg-danger', 'text-white');
        boxSisaWaktu.classList.add('bg-white', 'text-danger', 'border-danger');

        const tick = function() {
            const sisa = Math.max(0, Math.round((waktuAkhirUjian - Date.now()) / 1000));
            const jam = Math.floor(sisa / 3600);
            const menit = Math.floor((sisa % 3600) / 60);
            const detik = sisa % 60;
            const p = function(n) { return n < 10 ? '0' + n : String(n); };
            elSisaWaktu.textContent = (jam > 0 ? p(jam) + ':' : '') + p(menit) + ':' + p(detik);
            if (sisa <= 300) {
                boxSisaWaktu.classList.remove('bg-white', 'text-danger', 'border-danger');
                boxSisaWaktu.classList.add('bg-danger', 'text-white');
            }
            if (sisa <= 0) {
                clearInterval(intervalTimer);
                intervalTimer = null;
                eksekusiSelesaiUjian(true, Math.random() * JEDA_ACAK_KIRIM_AKHIR_MS);
            }
        };
        tick();
        intervalTimer = setInterval(tick, 1000);
    }

    function kembaliKeMenuUtamaDariUjian() {
        tutupModal('modalExamInfo');
        tampilkanKonfirmasi({
            judul: 'Kembali ke menu?',
            pesan: 'Waktu ujian tetap berjalan di latar belakang. Anda bisa kembali lewat tombol "Lanjutkan Ujian".',
            ikon: 'bi-box-arrow-left', warna: 'text-warning',
            teksBatal: 'Tetap di Soal', teksYa: 'Ke Menu',
            saatYa: function() { keMenuUjian(ujianAktif ? ujianAktif.kategori : kategoriAktif); }
        });
    }

    // Membuka konfirmasi "Akhiri Ujian?" beserta ringkasan jumlah soal yang sudah dijawab.
    function bukaKonfirmasiSelesai() {
        const total = daftarSoalAktif.length;
        const terjawab = daftarSoalAktif.filter(function(s, i) { return sudahDijawab(i); }).length;
        const kosong = total - terjawab;
        document.getElementById('selesai-ringkasan').textContent =
            'Anda sudah menjawab ' + terjawab + ' dari ' + total + ' soal' +
            (kosong > 0 ? ' (' + kosong + ' soal belum dijawab).' : '.') + ' Aksi ini tidak dapat dibatalkan.';
        tampilModal('modalSelesaiUjian');
    }

    // tundaMs: jeda sebelum mengirim. Dipakai saat waktu habis agar ratusan siswa yang waktunya habis
    // pada detik yang sama tidak menyerbu server bersamaan. Jawaban sudah dikunci di layar selama menunggu.
    function eksekusiSelesaiUjian(otomatisHabisWaktu = false, tundaMs = 0) {
        if (!ujianAktif || sedangMengakhiri) return;
        sedangMengakhiri = true;
        tutupModal('modalSelesaiUjian');
        clearTimeout(timerSimpan);
        timerSimpan = null;
        if (intervalTimer) { clearInterval(intervalTimer); intervalTimer = null; }

        const ujian = ujianAktif;
        const jawabanAkhir = JSON.stringify(jawabanSiswa);
        tampilkanLayar('exam');
        tampilOverlay(
            otomatisHabisWaktu ? 'Waktu habis! Mengirim jawaban...' : 'Mengirim jawaban...',
            otomatisHabisWaktu ? 'Jawaban Anda sudah dikunci. Mohon tunggu, jangan tutup halaman ini.' : 'Sedang mengunci sub-tes dan merekap nilai, harap tunggu.'
        );
        setTimeout(function() { kirimJawabanAkhir(ujian, jawabanAkhir); }, Math.max(0, tundaMs || 0));
    }

    function kirimJawabanAkhir(ujian, jawabanAkhir) {
        if (!ujianAktif || ujianAktif.id_ujian !== ujian.id_ujian) return;
        panggilServer('selesaikanUjian', [tokenSesi, ujian.id_ujian, jawabanAkhir], { ulang: 3 }).then(function(res) {
            if (res.status === 'success') {
                akhiriSesiLokal(true);
                tutupOverlay();
                keMenuUjianSetelahSelesai(ujian);
                tampilkanPesanCustom("Ujian Berhasil Diakhiri",
                    res.terlambat
                        ? "Jawaban dikirim setelah waktu habis, sehingga yang dinilai adalah jawaban terakhir yang sempat tersimpan."
                        : "Jawaban Anda telah diamankan dan nilai Anda berhasil direkam ke sistem.",
                    "bi-check-circle-fill", "text-success");
            } else if (res.status === 'terkunci') {
                kunciTerdeteksi(res.message);
            } else {
                gagalMengakhiri(res.message);
            }
        }, function(err) {
            if (tokenSesi) gagalMengakhiri('Terjadi gangguan jaringan: ' + (err && err.message ? err.message : ''));
        });
    }

    function gagalMengakhiri(pesan) {
        sedangMengakhiri = false;
        const masihAdaWaktu = waktuAkhirUjian - Date.now() > 0;
        tampilOverlay('Jawaban belum terkirim', pesan || 'Periksa koneksi internet Anda lalu coba lagi.', `
            <div class="popup-aksi">
                ${masihAdaWaktu ? '<button class="btn btn-secondary-custom" onclick="tutupOverlay(); mulaiTimerUjian();">Kembali</button>' : ''}
                <button class="btn btn-primary-custom" onclick="eksekusiSelesaiUjian(${masihAdaWaktu ? 'false' : 'true'})"><i class="bi bi-arrow-repeat me-1"></i> Kirim Lagi</button>
            </div>`);
    }

    // Membersihkan status ujian di perangkat ini.
    function akhiriSesiLokal(hapusCadangan) {
        if (ujianAktif) {
            if (hapusCadangan) penyimpanan.removeItem(kunciJawabanLokal(ujianAktif.id_ujian));
            penyimpanan.removeItem(kunciPelanggaran());
        }
        penyimpanan.removeItem('active_exam_id');
        clearTimeout(timerSimpan);
        if (intervalTimer) { clearInterval(intervalTimer); intervalTimer = null; }
        ujianAktif = null;
        daftarSoalAktif = [];
        jawabanSiswa = {};
        perubahanTertunda = {};
        sedangMengakhiri = false;
        simpanTertunda = false;
        simpanBerjalan = false;
        peringatanTertunda = false;
        setStatusSimpan('');
        tutupPanelNomor();
        lepasLayar();
        nonaktifkanKeamanan();
    }

    // ==========================================
    // 10b. PENJAGA LAYAR (agar layar HP tidak padam selama ujian)
    // ==========================================
    // Cara utama : Screen Wake Lock API. Di web app Apps Script cara ini sering ditolak browser
    //              karena halaman siswa berjalan di dalam iframe milik Google.
    // Cara cadangan: video senyap 2 detik (titik hijau kecil di pojok kiri bawah) yang diputar berulang.
    //              Video yang sedang diputar umumnya membuat HP tidak mematikan layar, tetapi tidak dijamin
    //              di semua HP, sehingga siswa tetap diberi peringatan untuk mengatur layar HP-nya.
    const VIDEO_PENJAGA_MP4 = 'data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAZGbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAB9AAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAAAmd0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAB9AAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAABAAAAAQAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAfQAAAAAAABAAAAAAHfbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAABAAAAAgABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABim1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAUpzdGJsAAAAtnN0c2QAAAAAAAAAAQAAAKZhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAABAAEABIAAAASAAAAAAAAAABFUxhdmM2MC4zMS4xMDIgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAALGF2Y0MBQsAe/+EAFWdCwB7aewEQAAADABAAAAMAQPFi6gEABGjOPIAAAAAQcGFzcAAAAAEAAAABAAAAFGJ0cnQAAAAAAAAKqAAACqgAAAAYc3R0cwAAAAAAAAABAAAABAAAIAAAAAAUc3RzcwAAAAAAAAABAAAAAQAAABxzdHNjAAAAAAAAAAEAAAABAAAAAQAAAAEAAAAkc3RzegAAAAAAAAAAAAAABAAAAo8AAAAJAAAACQAAAAkAAAAgc3RjbwAAAAAAAAAEAAAGiwAACUYAAAl7AAAJsAAAAwl0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAACAAAAAAAAB9AAAAAAAAAAAAAAAAEBAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAfQAAAEAAABAAAAAAKBbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAABWIgAAsERVxAAAAAAALWhkbHIAAAAAAAAAAHNvdW4AAAAAAAAAAAAAAABTb3VuZEhhbmRsZXIAAAACLG1pbmYAAAAQc21oZAAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAAB8HN0YmwAAAB+c3RzZAAAAAAAAAABAAAAbm1wNGEAAAAAAAAAAQAAAAAAAAAAAAEAEAAAAABWIgAAAAAANmVzZHMAAAAAA4CAgCUAAgAEgICAF0AVAAAAAAAfQAAAAwIFgICABROIVuUABoCAgAECAAAAFGJ0cnQAAAAAAAAfQAAAAwIAAAAgc3R0cwAAAAAAAAACAAAALAAABAAAAAABAAAARAAAAChzdHNjAAAAAAAAAAIAAAABAAAAAQAAAAEAAAACAAAACwAAAAEAAADIc3RzegAAAAAAAAAAAAAALQAAABUAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAACRzdGNvAAAAAAAAAAUAAAZ2AAAJGgAACU8AAAmEAAAJuQAAABpzZ3BkAQAAAHJvbGwAAAACAAAAAf//AAAAHHNiZ3AAAAAAcm9sbAAAAAEAAAAtAAAAAQAAAGJ1ZHRhAAAAWm1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAG1kaXJhcHBsAAAAAAAAAAAAAAAALWlsc3QAAAAlqXRvbwAAAB1kYXRhAAAAAQAAAABMYXZmNjAuMTYuMTAwAAAACGZyZWUAAAN3bWRhdN4CAExhdmM2MC4zMS4xMDIAAjBADgAAAnoGBf//dtxF6b3m2Ui3lizYINkj7u94MjY0IC0gY29yZSAxNjQgcjMxMDggMzFlMTlmOSAtIEguMjY0L01QRUctNCBBVkMgY29kZWMgLSBDb3B5bGVmdCAyMDAzLTIwMjMgLSBodHRwOi8vd3d3LnZpZGVvbGFuLm9yZy94MjY0Lmh0bWwgLSBvcHRpb25zOiBjYWJhYz0wIHJlZj0xIGRlYmxvY2s9MTowOjAgYW5hbHlzZT0weDE6MHgxIG1lPWhleCBzdWJtZT0yIHBzeT0xIHBzeV9yZD0xLjAwOjAuMDAgbWl4ZWRfcmVmPTAgbWVfcmFuZ2U9MTYgY2hyb21hX21lPTEgdHJlbGxpcz0wIDh4OGRjdD0wIGNxbT0wIGRlYWR6b25lPTIxLDExIGZhc3RfcHNraXA9MSBjaHJvbWFfcXBfb2Zmc2V0PTAgdGhyZWFkcz0xIGxvb2thaGVhZF90aHJlYWRzPTEgc2xpY2VkX3RocmVhZHM9MCBucj0wIGRlY2ltYXRlPTEgaW50ZXJsYWNlZD0wIGJsdXJheV9jb21wYXQ9MCBzdGl0Y2hhYmxlPTEgY29uc3RyYWluZWRfaW50cmE9MCBiZnJhbWVzPTAgd2VpZ2h0cD0wIGtleWludD0yNTAga2V5aW50X21pbj0yIHNjZW5lY3V0PTQwIGludHJhX3JlZnJlc2g9MCByY19sb29rYWhlYWQ9MTAgcmM9Y3JmIG1idHJlZT0xIGNyZj01MS4wIHFjb21wPTAuNjAgcXBtaW49MCBxcG1heD02OSBxcHN0ZXA9NCBpcF9yYXRpbz0xLjQwIGFxPTE6MS4wMACAAAAADWWIhBX///BFf0cAAzgBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwAAAAVBmiBXUAEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHAAAABUGaQFdQARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcAAAAFQZpgd1ABGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBw==';
    const VIDEO_PENJAGA_WEBM = 'data:video/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwEAAAAAAAe9EU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHYTbuMU6uEElTDZ1OsggGETbuMU6uEHFO7a1Osggen7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsirXsYMPQkBNgI1MYXZmNjAuMTYuMTAwV0GNTGF2ZjYwLjE2LjEwMESJiECfYAAAAAAAFlSua0CmrgEAAAAAAAA414EBc8WIFHl9POSa+o2cgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QdzWUA4ImwgRC6gRCagQKuAQAAAAAAAFzXgQJzxYgB2OfpZJ3wbpyBACK1nIN1bmSIgQCGhkFfT1BVU1aqg2MuoFa7hATEtACDgQLhkZ+BAbWIQOdwAAAAAABiZIEQY6KTT3B1c0hlYWQBATgBgLsAAAAAABJUw2dA1nNzoGPAgGfImkWjh0VOQ09ERVJEh41MYXZmNjAuMTYuMTAwc3PWY8CLY8WIFHl9POSa+o1nyKFFo4dFTkNPREVSRIeUTGF2YzYwLjMxLjEwMiBsaWJ2cHhnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAyLjAwMDAwMDAwMABzc9djwItjxYgB2OfpZJ3wbmfIokWjh0VOQ09ERVJEh5VMYXZjNjAuMzEuMTAyIGxpYm9wdXNnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAyLjAwODAwMDAwMAAfQ7Z1RUHngQCji4IAAIAIC+Y7I6tgo7GBAACAMAIAnQEqEAAQAABHCIWFiIWEiAICAnT0b4/A/tdevT/774f/33w//vvh/koAo4qCABWACAissw7Go4qCACmACAissw7Go4qCAD2ACAissw7Go4qCAFGACAissw7Go4qCAGWACAissw7Go4qCAHmACAissw7Go4qCAI2ACAissw7Go4qCAKGACAissw7Go4qCALWACAissw7Go4qCAMmACAissw7Go4qCAN2ACAissw7Go4qCAPGACAissw7Go4qCAQWACAissw7Go4qCARmACAissw7Go4qCAS2ACAissw7Go4qCAUGACAissw7Go4qCAVWACAissw7Go4qCAWmACAissw7Go4qCAX2ACAissw7Go4qCAZGACAissw7Go4qCAaWACAissw7Go4qCAbmACAissw7Go4qCAc2ACAissw7Go4qCAeGACAissw7Go4qCAfWACAissw7Go5WBAfQAsQEAARAQABgAGFgv9AAIAACjioICCYAICKyzDsajioICHYAICKyzDsajioICMYAICKyzDsajioICRYAICKyzDsajioICWYAICKyzDsajioICbYAICKyzDsajioICgYAICKyzDsajioIClYAICKyzDsajioICqYAICKyzDsajioICvYAICKyzDsajioIC0YAICKyzDsajioIC5YAICKyzDsajioIC+YAICKyzDsajioIDDYAICKyzDsajioIDIYAICKyzDsajioIDNYAICKyzDsajioIDSYAICKyzDsajioIDXYAICKyzDsajioIDcYAICKyzDsajioIDhYAICKyzDsajioIDmYAICKyzDsajioIDrYAICKyzDsajioIDwYAICKyzDsajioID1YAICKyzDsajioID6YAICKyzDsajlYED6ACxAQABEBAAGAAYWC/0AAgAAKOKggP9gAgIrLMOxqOKggQRgAgIrLMOxqOKggQlgAgIrLMOxqOKggQ5gAgIrLMOxqOKggRNgAgIrLMOxqOKggRhgAgIrLMOxqOKggR1gAgIrLMOxqOKggSJgAgIrLMOxqOKggSdgAgIrLMOxqOKggSxgAgIrLMOxqOKggTFgAgIrLMOxqOKggTZgAgIrLMOxqOKggTtgAgIrLMOxqOKggUBgAgIrLMOxqOKggUVgAgIrLMOxqOKggUpgAgIrLMOxqOKggU9gAgIrLMOxqOKggVRgAgIrLMOxqOKggVlgAgIrLMOxqOKggV5gAgIrLMOxqOKggWNgAgIrLMOxqOKggWhgAgIrLMOxqOKggW1gAgIrLMOxqOKggXJgAgIrLMOxqOKggXdgAgIrLMOxqOVgQXcALEBAAEQEAAYABhYL/QACAAAo4qCBfGACAissw7Go4qCBgWACAissw7Go4qCBhmACAissw7Go4qCBi2ACAissw7Go4qCBkGACAissw7Go4qCBlWACAissw7Go4qCBmmACAissw7Go4qCBn2ACAissw7Go4qCBpGACAissw7Go4qCBqWACAissw7Go4qCBrmACAissw7Go4qCBs2ACAissw7Go4qCBuGACAissw7Go4qCBvWACAissw7Go4qCBwmACAissw7Go4qCBx2ACAissw7Go4qCBzGACAissw7Go4qCB0WACAissw7Go4qCB1mACAissw7Go4qCB22ACAissw7Go4qCB4GACAissw7Go4qCB5WACAissw7Go4qCB6mACAissw7Go4qCB72ACAissw7GoJOhioIH0QAICKyzDsZ1ooQAzf5gHFO7a5G7j7OBALeK94EB8YICYPCBEA==';
    let videoPenjaga = null;
    let modeLayar = 'mati'; // 'aktif' (wake lock asli) | 'cadangan' (video) | 'mati'
    let peringatanLayarDitutup = false;

    function buatVideoPenjaga() {
        if (videoPenjaga) return videoPenjaga;
        const v = document.createElement('video');
        v.id = 'video-penjaga-layar';
        v.setAttribute('playsinline', '');
        v.setAttribute('webkit-playsinline', '');
        v.setAttribute('aria-hidden', 'true');
        v.setAttribute('title', 'Penjaga layar');
        v.loop = true;
        v.preload = 'auto';
        v.style.cssText = 'position:fixed;left:6px;bottom:6px;width:8px;height:8px;border-radius:50%;object-fit:cover;pointer-events:none;z-index:1030;';
        [['video/mp4', VIDEO_PENJAGA_MP4], ['video/webm', VIDEO_PENJAGA_WEBM]].forEach(function(sumber) {
            const src = document.createElement('source');
            src.type = sumber[0];
            src.src = sumber[1];
            v.appendChild(src);
        });
        document.body.appendChild(v);
        videoPenjaga = v;
        return v;
    }

    // Dipanggil langsung dari klik siswa (tombol Masuk / Ya, Mulai) agar browser mengizinkan video diputar nanti.
    function siapkanPenjagaLayar() {
        const v = buatVideoPenjaga();
        v.muted = false;
        const p = v.play();
        if (p && p.then) p.then(function() { if (modeLayar !== 'cadangan') hentikanVideoPenjaga(); }, function() {});
    }

    function putarVideoPenjaga() {
        const v = buatVideoPenjaga();
        v.style.display = 'block';
        if (!v.paused && !v.muted) return;
        // Video bersuara (trek audionya senyap) lebih kuat menahan layar; jika belum diizinkan, putar tanpa suara.
        v.muted = false;
        const p = v.play();
        if (p && p.catch) p.catch(function() {
            v.muted = true;
            v.play().catch(function() {});
        });
    }

    function hentikanVideoPenjaga() {
        if (!videoPenjaga) return;
        videoPenjaga.pause();
        videoPenjaga.style.display = 'none';
    }

    function setStatusLayar(mode) {
        modeLayar = mode;
        const el = document.getElementById('status-layar');
        if (el) {
            if (mode === 'aktif') el.innerHTML = '<span class="text-success" title="Layar dijaga tetap menyala"><i class="bi bi-brightness-high-fill"></i><span class="d-none d-md-inline ms-1">Layar terjaga</span></span>';
            else if (mode === 'cadangan') el.innerHTML = '<span class="text-warning" title="Browser menolak penahan layar utama; memakai cara cadangan"><i class="bi bi-brightness-alt-high"></i><span class="d-none d-md-inline ms-1">Layar: mode cadangan</span></span>';
            else el.innerHTML = '';
        }
        const banner = document.getElementById('peringatan-layar');
        if (banner) banner.classList.toggle('d-none', mode !== 'cadangan' || peringatanLayarDitutup);
    }

    function tutupPeringatanLayar() {
        peringatanLayarDitutup = true;
        setStatusLayar(modeLayar);
    }

    async function jagaLayar() {
        if (!ujianBerjalan() || document.visibilityState !== 'visible') return;
        let asliAktif = false;
        if ('wakeLock' in navigator) {
            try {
                if (!wakeLock || wakeLock.released) {
                    const sentinel = await navigator.wakeLock.request('screen');
                    wakeLock = sentinel;
                    sentinel.addEventListener('release', function() {
                        if (wakeLock === sentinel) wakeLock = null;
                        // Dilepas sistem saat halaman masih terlihat (mis. mode hemat baterai) -> coba lagi / pakai cadangan
                        if (ujianBerjalan() && document.visibilityState === 'visible') setTimeout(jagaLayar, 1000);
                    });
                }
                asliAktif = true;
            } catch (err) {
                wakeLock = null;
                console.warn('Penahan layar ditolak browser: ' + (err && err.name) + ' ' + (err && err.message));
            }
        }
        if (!ujianBerjalan()) return;
        if (asliAktif) {
            hentikanVideoPenjaga();
            setStatusLayar('aktif');
        } else {
            putarVideoPenjaga();
            setStatusLayar('cadangan');
        }
    }

    function lepasLayar() {
        if (wakeLock !== null) {
            const wl = wakeLock;
            wakeLock = null;
            wl.release().catch(function() {});
        }
        hentikanVideoPenjaga();
        setStatusLayar('mati');
    }

    // Setiap sentuhan siswa saat ujian dipakai untuk memastikan video cadangan berjalan dengan izin penuh.
    ['click', 'touchend', 'keydown'].forEach(function(jenis) {
        document.addEventListener(jenis, function() {
            if (modeLayar === 'cadangan' && ujianBerjalan() && videoPenjaga && (videoPenjaga.paused || videoPenjaga.muted)) {
                videoPenjaga.muted = false;
                videoPenjaga.play().catch(function() {});
            }
        }, true);
    });

    // ==========================================
    // 11. HASIL UJIAN
    // ==========================================
    function muatHasilUjianSiswa() {
        const containerHasil = document.getElementById('body-hasil-jawaban');
        if (!containerHasil || !tokenSesi) return;
        containerHasil.innerHTML = `
            <div class="text-center py-5">
                <div class="spinner-border text-teal" role="status"></div>
                <p class="mt-2 text-muted fw-bold">Memuat Rekap Hasil Ujian...</p>
            </div>`;

        panggilServer('getRekapHasilSiswa', [tokenSesi], { ulang: 1 }).then(function(res) {
            if (res.status !== 'success') {
                containerHasil.innerHTML = `<div class="alert alert-danger my-4" role="alert">Gagal memuat data: ${esc(res.message)}</div>`;
                return;
            }
            globalDataHasilUjian = res.data || [];
            if (globalDataHasilUjian.length === 0) {
                containerHasil.innerHTML = `<div class="alert alert-info text-center my-4" role="alert">Belum ada rekap hasil ujian yang tersimpan untuk akun Anda.</div>`;
                return;
            }
            const listKategori = [...new Set(globalDataHasilUjian.map(function(i) { return i.kategori; }))];
            const listSubtes = [...new Set(globalDataHasilUjian.map(function(i) { return i.subTes; }))];
            const savedState = JSON.parse(penyimpanan.getItem('filter_hasil_state') || '{}');
            const selKategori = savedState.kategori || 'ALL';
            const selSubtes = savedState.subtes || 'ALL';

            containerHasil.innerHTML = `
                <div class="card card-custom mb-4 p-3 shadow-sm">
                    <div class="row g-3 align-items-end">
                        <div class="col-md-5">
                            <label for="filterKategori" class="form-label fw-bold text-teal">Filter Ujian</label>
                            <select id="filterKategori" class="form-select" onchange="terapkanFilterHasil()">
                                <option value="ALL">-- Semua Ujian --</option>
                                ${listKategori.map(function(k) { return `<option value="${esc(k)}" ${k === selKategori ? 'selected' : ''}>${esc(k)}</option>`; }).join('')}
                            </select>
                        </div>
                        <div class="col-md-5">
                            <label for="filterSubtes" class="form-label fw-bold text-teal">Filter Sub-Tes / Mapel</label>
                            <select id="filterSubtes" class="form-select" onchange="terapkanFilterHasil()">
                                <option value="ALL">-- Semua Sub-Tes --</option>
                                ${listSubtes.map(function(s) { return `<option value="${esc(s)}" ${s === selSubtes ? 'selected' : ''}>${esc(s)}</option>`; }).join('')}
                            </select>
                        </div>
                        <div class="col-md-2">
                            <button class="btn btn-primary-custom w-100" onclick="terapkanFilterHasil()"><i class="bi bi-funnel"></i> Filter</button>
                        </div>
                    </div>
                </div>
                <div id="areaTabelHasil" class="table-responsive"></div>`;
            terapkanFilterHasil();
        }, function(err) {
            containerHasil.innerHTML = `<div class="alert alert-danger my-4" role="alert">Terjadi kesalahan jaringan/server: ${esc(err && err.message)}</div>`;
        });
    }

    function terapkanFilterHasil() {
        const elKategori = document.getElementById('filterKategori');
        const elSubtes = document.getElementById('filterSubtes');
        const fKategori = elKategori ? elKategori.value : 'ALL';
        const fSubtes = elSubtes ? elSubtes.value : 'ALL';
        penyimpanan.setItem('filter_hasil_state', JSON.stringify({ kategori: fKategori, subtes: fSubtes }));
        dataHasilTampil = globalDataHasilUjian.filter(function(item) {
            return (fKategori === 'ALL' || item.kategori === fKategori) && (fSubtes === 'ALL' || item.subTes === fSubtes);
        });
        renderTabelTerfilter(dataHasilTampil);
    }

    function renderTabelTerfilter(dataHasil) {
        const areaTabel = document.getElementById('areaTabelHasil');
        if (!areaTabel) return;
        if (dataHasil.length === 0) {
            areaTabel.innerHTML = `<div class="alert alert-warning text-center my-3">Data hasil ujian tidak ditemukan sesuai filter yang dipilih.</div>`;
            return;
        }
        let html = `
            <table class="table table-hover align-middle border">
                <thead class="table-light">
                    <tr>
                        <th class="text-center">No</th>
                        <th>Ujian / Paket</th>
                        <th>Sub-Tes / Mapel</th>
                        <th class="text-center">Benar</th>
                        <th class="text-center">Salah</th>
                        <th class="text-center">Kosong</th>
                        <th class="text-center">Total Soal</th>
                        <th class="text-center">Nilai</th>
                        <th class="text-center">Aksi</th>
                    </tr>
                </thead>
                <tbody>`;
        dataHasil.forEach(function(row, index) {
            const angka = typeof row.nilai === 'number' || (row.nilai !== '' && !isNaN(row.nilai));
            const badgeClass = angka ? (Number(row.nilai) >= 75 ? 'bg-success' : 'bg-danger') : 'bg-secondary';
            const tombol = row.detail_tersedia
                ? `<button class="btn btn-sm btn-outline-primary" onclick="toggleJawabanDetailIdx(${index})"><i class="bi bi-eye"></i> Detail</button>`
                : `<button class="btn btn-sm btn-outline-secondary" disabled title="Kunci jawaban belum dibuka"><i class="bi bi-lock"></i> Detail</button>
                   <div class="small text-muted mt-1">${row.waktu_tutup_teks ? 'Kunci dibuka ' + esc(row.waktu_tutup_teks) : 'Kunci belum dibuka'}</div>`;
            html += `
                <tr>
                    <td class="text-center fw-bold">${index + 1}</td>
                    <td><div class="small fw-semibold">${esc(row.kategori)}</div><span class="badge bg-secondary">${esc(row.paketSoal)}</span></td>
                    <td class="fw-bold text-teal">${esc(row.subTes)}</td>
                    <td class="text-center text-success fw-bold">${esc(row.benar)}</td>
                    <td class="text-center text-danger fw-bold">${esc(row.salah)}</td>
                    <td class="text-center text-warning fw-bold">${esc(row.kosong)}</td>
                    <td class="text-center fw-bold">${esc(row.totalSoal)}</td>
                    <td class="text-center"><span class="badge ${badgeClass} fs-6">${esc(row.nilai)}</span></td>
                    <td class="text-center">${tombol}</td>
                </tr>`;
        });
        html += `</tbody></table>`;
        areaTabel.innerHTML = html;
    }

    function toggleJawabanDetailIdx(index) {
        const row = dataHasilTampil[index];
        if (!row) return;
        if (row.kategori && String(row.kategori).toLowerCase() === 'tes buta warna') {
            bukaLamanDownloadPDF(row);
            return;
        }

        const modalEl = document.getElementById('modalDetailJawaban');

        const bodyDetail = document.getElementById('modalBodyJawabanDetail');
        if (typeof MathJax !== 'undefined' && MathJax.typesetClear) MathJax.typesetClear([bodyDetail]);
        document.getElementById('modalJudulDetail').innerHTML = `<i class="bi bi-card-checklist text-teal me-2"></i>${esc(row.subTes)} <span class="text-muted fw-normal small">(${esc(row.paketSoal)})</span>`;
        bodyDetail.innerHTML = `<tr><td colspan="4" class="text-center py-4 text-muted"><div class="spinner-border spinner-border-sm text-teal me-2" role="status"></div>Memuat rincian jawaban ${esc(row.subTes)}...</td></tr>`;
        bootstrap.Modal.getOrCreateInstance(modalEl).show();

        panggilServer('getDetailJawaban', [tokenSesi, row.id_ujian], { ulang: 1 }).then(function(res) {
            if (res.status !== 'success') {
                bodyDetail.innerHTML = `<tr><td colspan="4" class="text-danger py-3">${esc(res.message)}</td></tr>`;
                return;
            }
            if (!res.data.length) {
                bodyDetail.innerHTML = `<tr><td colspan="4" class="text-warning py-3">Tidak ada rincian jawaban ditemukan.</td></tr>`;
                return;
            }
            bodyDetail.innerHTML = res.data.map(function(item) {
                let badge;
                if (item.poin !== null && item.poin !== undefined) badge = `<span class="badge bg-info text-dark">Poin ${esc(item.poin)}</span>`;
                else if (item.status === 'BENAR') badge = '<span class="badge bg-success">Benar</span>';
                else if (item.status === 'SALAH') badge = '<span class="badge bg-danger">Salah</span>';
                else badge = '<span class="badge bg-warning text-dark">Kosong</span>';
                return `
                    <tr>
                        <td class="fw-bold">${esc(item.nomor)}</td>
                        <td class="fw-bold text-start p-2">${esc(item.jawabanSiswa || '-')}</td>
                        <td class="fw-bold text-success text-start p-2">${esc(item.kunciJawaban || '-')}</td>
                        <td>${badge}</td>
                    </tr>`;
            }).join('');
            if (typeof MathJax !== 'undefined' && MathJax.typesetPromise) {
                MathJax.typesetPromise([bodyDetail]).catch(function(err) { console.warn('Gagal merender MathJax di detail jawaban:', err.message); });
            }
        }, function(err) {
            bodyDetail.innerHTML = `<tr><td colspan="4" class="text-danger py-3">Terjadi kesalahan sistem: ${esc(err && err.message)}</td></tr>`;
        });
    }

    function bukaLamanDownloadPDF(row) {
        // Jendela dibuka LANGSUNG saat tombol diklik. Jika baru dibuka setelah menunggu server, browser
        // (terutama di HP) menganggapnya pop-up yang tidak diminta lalu memblokirnya.
        const printWindow = window.open('', '_blank');
        if (!printWindow) {
            tampilkanPesanCustom('Pop-up Diblokir', 'Izinkan pop-up untuk situs ini agar laman hasil dapat dibuka.', 'bi-exclamation-triangle-fill', 'text-warning');
            return;
        }
        try {
            printWindow.document.write('<p style="font-family: sans-serif; padding: 40px; text-align: center; color: #555;">Menyiapkan laman hasil analisis...</p>');
        } catch (e) {}
        const tutupJendela = function() { try { printWindow.close(); } catch (e) {} };

        tampilMemuat('Menyiapkan Laman Hasil Analisis...', 'Harap tunggu sebentar.');
        const hapusLoading = tutupMemuat;

        panggilServer('getDetailJawaban', [tokenSesi, row.id_ujian], { ulang: 1 }).then(function(res) {
            hapusLoading();
            if (res.status !== 'success') {
                tutupJendela();
                tampilkanPesanCustom('Belum Tersedia', res.message, 'bi-info-circle-fill', 'text-info');
                return;
            }
            const benar = res.data.filter(function(item) { return item.status === 'BENAR'; }).length;
            const total = res.data.length;
            const normal = benar >= (total * AMBANG_NORMAL_BUTA_WARNA);
            const kesimpulan = normal ? "Normal (Tidak Buta Warna)" : "Terindikasi Buta Warna (Parsial/Total)";
            const warnaKesimpulan = normal ? "#2a9d8f" : "#e76f51";
            const pdfHtml = `<!DOCTYPE html>
                <html><head><title>Cetak Hasil Analisis Tes Buta Warna</title>
                <style>
                    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 40px; color: #333; line-height: 1.6; }
                    .header { text-align: center; border-bottom: 3px solid #005f73; padding-bottom: 20px; margin-bottom: 30px; }
                    .header h2 { color: #005f73; margin-bottom: 5px; text-transform: uppercase; font-size: 24px; }
                    .header p { margin: 0; font-size: 14px; color: #666; font-style: italic; }
                    .content { margin: 0 auto; max-width: 700px; }
                    .info-table { width: 100%; margin-bottom: 30px; border-collapse: collapse; }
                    .info-table td { padding: 12px; border-bottom: 1px solid #ddd; font-size: 15px; }
                    .info-table td:first-child { width: 35%; font-weight: bold; color: #555; }
                    .result-box { border: 2px dashed #005f73; padding: 35px; text-align: center; background-color: #f2fcfd; border-radius: 12px; }
                    .result-box h3 { margin: 0 0 15px 0; font-size: 20px; color: #333; }
                    .result-box h1 { margin: 0; font-size: 28px; color: ${warnaKesimpulan}; }
                    .footer { text-align: center; margin-top: 50px; font-size: 12px; color: #999; border-top: 1px solid #ddd; padding-top: 15px; }
                    @media print { .btn-print { display: none; } body { padding: 0; } }
                    .btn-print { display: block; width: 220px; margin: 30px auto; padding: 14px 20px; background: #0a9396; color: white; text-align: center; border-radius: 8px; font-weight: bold; font-size: 16px; cursor: pointer; border: none; }
                </style></head>
                <body><div class="content">
                    <div class="header"><h2>Hasil Analisis Tes Buta Warna (Ishihara)</h2><p>Hasil Skrining Awal Persepsi Warna</p></div>
                    <table class="info-table">
                        <tr><td>Nama Lengkap</td><td>: ${esc(currentUser.nama_siswa)}</td></tr>
                        <tr><td>Kelas</td><td>: ${esc(currentUser.kelas)}</td></tr>
                        <tr><td>Grup</td><td>: ${esc(currentUser.grup)}</td></tr>
                        <tr><td>Asal Sekolah</td><td>: ${esc(currentUser.asal_sekolah || '-')}</td></tr>
                        <tr><td>Sub-Tes / Paket</td><td>: ${esc(row.subTes)} (${esc(row.paketSoal)})</td></tr>
                        <tr><td>Tanggal Pengecekan</td><td>: ${new Date().toLocaleDateString('id-ID')}</td></tr>
                    </table>
                    <div class="result-box"><h3>Skor: ${benar} Benar dari Total ${total} Soal</h3><h1>KESIMPULAN: ${kesimpulan}</h1></div>
                    <button class="btn-print" onclick="window.print()">Simpan / Cetak PDF</button>
                    <div class="footer"><p>Dokumen ini dihasilkan secara otomatis oleh sistem ujian sebagai hasil skrining awal kemampuan persepsi warna, bukan diagnosis. Untuk kepastian, lakukan pemeriksaan lanjutan oleh dokter.</p></div>
                </div></body></html>`;
            if (printWindow.closed) {
                tampilkanPesanCustom('Laman Ditutup', 'Jendela hasil analisis sudah ditutup. Tekan tombol Detail lagi untuk membukanya.', 'bi-info-circle-fill', 'text-info');
                return;
            }
            printWindow.document.open();
            printWindow.document.write(pdfHtml);
            printWindow.document.close();
        }, function(err) {
            hapusLoading();
            tutupJendela();
            tampilkanPesanCustom('Gagal', 'Terjadi kesalahan jaringan/server: ' + (err && err.message ? err.message : ''), 'bi-exclamation-triangle-fill', 'text-danger');
        });
    }
