/* ==========================================================
   Jejak Barang - website pelaporan barang hilang / temuan
   Semua data disimpan di localStorage browser (tanpa backend).
   Peran:
     - Pelapor  : melapor barang hilang, lalu mengecek status
     - Penemu   : melapor barang ditemukan / mengabari pemilik
     - Pemilik  : mengajukan klaim atas barang temuan
     - Admin    : memvalidasi laporan, memverifikasi klaim, ubah status
   ========================================================== */

const DB_KEY = 'jejak-barang-db-v1';
const ME_KEY = 'jejak-barang-me-v1';
const ADMIN_KEY = 'jejak-barang-admin-v1';
// PENTING: ini hanya demo. Untuk produksi, login admin harus diverifikasi di server.
const ADMIN_PASSWORD = 'admin123';

const CATEGORIES = ['Dompet', 'Kunci', 'Buku / Catatan', 'Tas', 'Elektronik', 'Dokumen / Kartu', 'Pakaian', 'Lainnya'];
const LOCATIONS = ['Perpustakaan', 'Masjid Kampus', 'Gedung Kuliah', 'Kantin', 'Parkiran', 'Laboratorium', 'Lapangan', 'Lainnya'];
const STORAGES = ['Pos keamanan', 'Dibawa penemu', 'Meja layanan perpustakaan', 'Sekretariat fakultas'];

/* ---------- penyimpanan ---------- */
function isoDaysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

function seedData() {
  return {
    seq: 7,
    claimSeq: 1,
    reports: [
      {
        id: 'LF-0007', type: 'ditemukan', name: 'Dompet kulit cokelat', category: 'Dompet',
        location: 'Perpustakaan', place: 'Perpustakaan, lantai 1', date: isoDaysAgo(3),
        storedAt: 'Pos keamanan', desc: 'Warna cokelat, ada kartu di dalam',
        secret: 'Ada kartu perpustakaan, goresan sudut kanan', photos: [],
        reporter: 'Petugas Perpustakaan', contact: '081234567890', status: 'dicocokkan',
        valid: true, createdAt: Date.now() - 3 * 864e5, demo: true
      },
      {
        id: 'LF-0006', type: 'hilang', name: 'Kunci motor + gantungan', category: 'Kunci',
        location: 'Masjid Kampus', place: 'Masjid Kampus', date: isoDaysAgo(4),
        storedAt: '', desc: 'Kunci motor Honda dengan gantungan huruf A',
        secret: 'Gantungan berbentuk huruf A warna merah', photos: [],
        reporter: 'Contoh Pelapor', contact: '081200000001', status: 'terbuka',
        valid: true, createdAt: Date.now() - 4 * 864e5, demo: true
      },
      {
        id: 'LF-0005', type: 'ditemukan', name: 'Buku catatan hitam', category: 'Buku / Catatan',
        location: 'Gedung Kuliah', place: 'Gedung Kuliah', date: isoDaysAgo(6),
        storedAt: 'Pos keamanan', desc: 'Sampul hitam, tebal sekitar 100 halaman',
        secret: 'Nama pemilik di halaman pertama', photos: [],
        reporter: 'Contoh Penemu', contact: '081200000002', status: 'selesai',
        valid: true, createdAt: Date.now() - 6 * 864e5, demo: true
      }
    ],
    claims: [
      {
        id: 1, reportId: 'LF-0007', name: 'Contoh Pengklaim', contact: '081200000003',
        text: 'Ada kartu perpustakaan, goresan di sudut kanan, ada stiker biru',
        proof: null, status: 'pending', note: '', createdAt: Date.now() - 2 * 864e5
      }
    ]
  };
}

let db = loadDB();
let me = loadMe();
let isAdmin = sessionStorage.getItem(ADMIN_KEY) === '1';
let filt = { q: '', cat: '', loc: '', tab: 'semua' };

function loadDB() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* abaikan */ }
  const d = seedData();
  try { localStorage.setItem(DB_KEY, JSON.stringify(d)); } catch (e) { /* abaikan */ }
  return d;
}
function loadMe() {
  try {
    const raw = localStorage.getItem(ME_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* abaikan */ }
  return { reports: [], claims: [] };
}
function saveDB() {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
    return true;
  } catch (e) {
    toast('Penyimpanan penuh. Coba hapus beberapa laporan atau gunakan foto lebih kecil.');
    return false;
  }
}
function saveMe() {
  try { localStorage.setItem(ME_KEY, JSON.stringify(me)); } catch (e) { /* abaikan */ }
}

/* ---------- helper ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const app = $('#app');

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function fmtShort(iso) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}
function fmtLong(iso) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}
function fmtTs(ts) {
  return new Date(ts).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}
function pad4(n) { return String(n).padStart(4, '0'); }
function statusLabel(s) { return { terbuka: 'Terbuka', dicocokkan: 'Dicocokkan', selesai: 'Selesai' }[s] || s; }
function options(list, selected, placeholder) {
  return (placeholder ? `<option value="">${esc(placeholder)}</option>` : '') +
    list.map(o => `<option value="${esc(o)}" ${o === selected ? 'selected' : ''}>${esc(o)}</option>`).join('');
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}

/* WhatsApp: ubah 08xx / +628xx menjadi tautan wa.me yang bisa diklik */
function normalizePhone(num) {
  let d = String(num).replace(/\D/g, '');
  if (d.startsWith('0')) d = '62' + d.slice(1);
  else if (d.startsWith('8')) d = '62' + d;
  return d;
}
function validPhone(num) {
  return /^628\d{7,12}$/.test(normalizePhone(num));
}
function waLink(num, text) {
  return 'https://wa.me/' + normalizePhone(num) + (text ? '?text=' + encodeURIComponent(text) : '');
}
function waButton(num, text, label) {
  return `<a class="btn btn-wa btn-sm" href="${esc(waLink(num, text))}" target="_blank" rel="noopener">
    &#128222; ${esc(label || 'Chat WhatsApp')} (${esc(num)})</a>`;
}

/* foto: perkecil di browser agar muat di localStorage */
function resizeImage(file, maxSide = 800, quality = 0.75) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(jpeg|png)$/.test(file.type)) return reject(new Error('Format harus JPG atau PNG.'));
    if (file.size > 2 * 1024 * 1024) return reject(new Error('Ukuran foto maksimal 2 MB.'));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File bukan gambar yang valid.'));
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/* pasang uploader foto (klik atau seret). Mengembalikan array foto yang bisa dibaca */
function setupUploader(root, maxFiles) {
  const photos = [];
  const zone = $('.dropzone', root);
  const input = $('input[type=file]', root);
  const prev = $('.previews', root);
  const draw = () => {
    prev.innerHTML = photos.map((p, i) =>
      `<div class="thumb"><img src="${p}" alt="Pratinjau foto ${i + 1}"><button type="button" data-rm="${i}" aria-label="Hapus foto">&times;</button></div>`
    ).join('');
    $$('button[data-rm]', prev).forEach(b => b.onclick = () => { photos.splice(+b.dataset.rm, 1); draw(); });
  };
  const add = async files => {
    for (const f of Array.from(files)) {
      if (photos.length >= maxFiles) { toast(`Maksimal ${maxFiles} foto.`); break; }
      try { photos.push(await resizeImage(f)); }
      catch (e) { toast(e.message); }
    }
    draw();
  };
  zone.onclick = () => input.click();
  input.onchange = () => { add(input.files); input.value = ''; };
  zone.ondragover = e => { e.preventDefault(); zone.classList.add('drag'); };
  zone.ondragleave = () => zone.classList.remove('drag');
  zone.ondrop = e => { e.preventDefault(); zone.classList.remove('drag'); add(e.dataTransfer.files); };
  return photos;
}

/* ---------- aturan akses ---------- */
function isMyReport(r) { return me.reports.includes(r.id); }
function canSee(r) { return r.valid || isAdmin || isMyReport(r); }
function myClaimFor(rid) {
  const ids = me.claims;
  return db.claims.find(c => c.reportId === rid && ids.includes(c.id));
}
function canSeeContact(r) {
  if (isAdmin || isMyReport(r)) return true;
  const c = myClaimFor(r.id);
  return !!(c && c.status === 'approved');
}
function claimsOf(rid) { return db.claims.filter(c => c.reportId === rid); }
function syncStatusAfterClaimChange(r) {
  if (r.status === 'selesai') return;
  const active = claimsOf(r.id).some(c => c.status === 'pending' || c.status === 'clarify' || c.status === 'approved');
  r.status = active ? 'dicocokkan' : 'terbuka';
}

/* ---------- komponen tampilan ---------- */
function photoBox(r, cls = '') {
  return r.photos && r.photos.length
    ? `<div class="photo ${cls}"><img src="${r.photos[0]}" alt="Foto ${esc(r.name)}"></div>`
    : `<div class="photo ${cls}">foto</div>`;
}

function cardHTML(r) {
  const pending = !r.valid ? '<span class="badge pending">Menunggu validasi</span>' : `<span class="badge ${esc(r.status)}">${statusLabel(r.status)}</span>`;
  return `<a class="card" href="#/detail/${esc(r.id)}">
    ${photoBox(r)}
    <div class="type-chip" style="margin-top:14px">${r.type === 'hilang' ? 'Barang hilang' : 'Barang ditemukan'}</div>
    <h3 style="margin-top:4px">${esc(r.name)}</h3>
    <div class="meta">${esc(r.location)} &nbsp;&bull;&nbsp; ${fmtShort(r.date)}</div>
    ${pending}
  </a>`;
}

function filteredReports(limit) {
  const q = filt.q.trim().toLowerCase();
  let list = db.reports.filter(canSee)
    .filter(r => filt.tab === 'semua' || r.type === (filt.tab === 'hilang' ? 'hilang' : 'ditemukan'))
    .filter(r => !filt.cat || r.category === filt.cat)
    .filter(r => !filt.loc || r.location === filt.loc)
    .filter(r => !q || (r.name + ' ' + r.desc + ' ' + r.category).toLowerCase().includes(q))
    .sort((a, b) => b.createdAt - a.createdAt);
  return limit ? list.slice(0, limit) : list;
}

function searchBarHTML() {
  return `<form class="searchbar" id="searchForm">
    <input type="text" id="fq" placeholder="Cari nama barang, mis. dompet, kunci..." value="${esc(filt.q)}" aria-label="Cari barang">
    <select id="fcat" aria-label="Kategori">${options(CATEGORIES, filt.cat, 'Kategori')}</select>
    <select id="floc" aria-label="Lokasi">${options(LOCATIONS, filt.loc, 'Lokasi')}</select>
    <button class="btn btn-primary" type="submit">Cari</button>
  </form>`;
}

function tabsHTML() {
  const t = [['semua', 'Semua'], ['hilang', 'Hilang'], ['ditemukan', 'Ditemukan']];
  return `<div class="tabs" role="tablist">${t.map(([k, l]) =>
    `<button class="tab ${filt.tab === k ? 'active' : ''}" data-tab="${k}" role="tab">${l}</button>`).join('')}</div>`;
}

function bindSearch(afterSearch) {
  const form = $('#searchForm');
  if (form) form.onsubmit = e => {
    e.preventDefault();
    filt.q = $('#fq').value;
    filt.cat = $('#fcat').value;
    filt.loc = $('#floc').value;
    afterSearch();
  };
  $$('.tab').forEach(b => b.onclick = () => { filt.tab = b.dataset.tab; render(); });
}

/* ---------- halaman: Beranda ---------- */
function viewHome() {
  const list = filteredReports(6);
  app.innerHTML = `
    <section class="hero"><div class="hero-inner">
      <h1>Cari barang hilang atau barang temuan di kampus</h1>
      <p>Satu tempat untuk melapor, mencari, dan mengklaim barang</p>
      ${searchBarHTML()}
    </div></section>
    <div class="container">
      <div class="cta-row">
        <a class="btn btn-primary btn-block" href="#/lapor?jenis=hilang">+ &nbsp;Lapor Barang Hilang</a>
        <a class="btn btn-dark btn-block" href="#/lapor?jenis=ditemukan">+ &nbsp;Lapor Barang Ditemukan</a>
      </div>
      <div class="section-head"><h2>Laporan terbaru</h2>${tabsHTML()}</div>
      ${list.length ? `<div class="grid">${list.map(cardHTML).join('')}</div>`
        : '<div class="empty">Belum ada laporan yang cocok.</div>'}
      <p style="text-align:center;margin-top:24px"><a href="#/cari">Lihat semua laporan &rarr;</a></p>
    </div>`;
  bindSearch(render);
}

/* ---------- halaman: Cari ---------- */
function viewSearch() {
  const list = filteredReports();
  app.innerHTML = `
    <section class="hero"><div class="hero-inner">
      <h1>Cari Barang</h1>
      <p>Gunakan kata kunci, kategori, dan lokasi untuk mempersempit hasil</p>
      ${searchBarHTML()}
    </div></section>
    <div class="container">
      <div class="section-head"><h2>${list.length} laporan ditemukan</h2>${tabsHTML()}</div>
      ${list.length ? `<div class="grid">${list.map(cardHTML).join('')}</div>`
        : '<div class="empty">Tidak ada laporan yang cocok. Coba kata kunci lain.</div>'}
    </div>`;
  bindSearch(render);
}

/* ---------- halaman: Lapor ---------- */
function viewReport(params) {
  const jenisAwal = params.get('jenis') === 'ditemukan' ? 'ditemukan' : 'hilang';
  app.innerHTML = `
    <div class="container">
      <h1>Formulir Laporan Barang</h1>
      <p class="hint" style="margin-bottom:28px">Kolom bertanda <span class="req">*</span> wajib diisi</p>
      <div class="form-layout">
        <form id="reportForm" novalidate>
          <div class="field">
            <label class="lbl">Jenis laporan <span class="req">*</span></label>
            <div class="radios">
              <label><input type="radio" name="type" value="hilang" ${jenisAwal === 'hilang' ? 'checked' : ''}> Barang hilang</label>
              <label><input type="radio" name="type" value="ditemukan" ${jenisAwal === 'ditemukan' ? 'checked' : ''}> Barang ditemukan</label>
            </div>
          </div>
          <div class="field">
            <label class="lbl" for="name">Nama barang <span class="req">*</span></label>
            <input type="text" id="name" maxlength="80" placeholder="mis. dompet kulit cokelat">
            <div class="error-msg" data-err="name"></div>
          </div>
          <div class="row2">
            <div class="field">
              <label class="lbl" for="category">Kategori <span class="req">*</span></label>
              <select id="category">${options(CATEGORIES, '', 'Pilih kategori')}</select>
              <div class="error-msg" data-err="category"></div>
            </div>
            <div class="field">
              <label class="lbl" for="location">Lokasi <span class="req">*</span></label>
              <select id="location">${options(LOCATIONS, '', 'Pilih lokasi (daftar baku)')}</select>
              <div class="error-msg" data-err="location"></div>
            </div>
          </div>
          <div class="row2">
            <div class="field">
              <label class="lbl" for="date">Tanggal kejadian <span class="req">*</span></label>
              <input type="date" id="date" max="${isoDaysAgo(0)}" value="${isoDaysAgo(0)}">
              <div class="error-msg" data-err="date"></div>
            </div>
            <div class="field">
              <label class="lbl" for="storedAt">Disimpan di (khusus temuan)</label>
              <select id="storedAt">${options(STORAGES, '', 'Pilih tempat penyimpanan')}</select>
            </div>
          </div>
          <div class="field">
            <label class="lbl" for="desc">Ciri-ciri barang <span class="req">*</span></label>
            <textarea id="desc" placeholder="Warna, ukuran, merek, goresan, stiker..."></textarea>
            <div class="hint">Tulis ciri umum saja, ini akan tampil di daftar publik.</div>
            <div class="error-msg" data-err="desc"></div>
          </div>
          <div class="field">
            <label class="lbl" for="secret">Ciri khusus (rahasia, hanya dilihat admin)</label>
            <textarea id="secret" style="min-height:80px" placeholder="Isi dompet, nomor seri, tanda khusus. Pisahkan dengan koma."></textarea>
            <div class="hint">Dipakai admin untuk mencocokkan klaim. Tidak tampil di daftar publik.</div>
          </div>
          <div class="field" id="uploadField">
            <label class="lbl">Foto barang (opsional, maks. 3)</label>
            <div class="dropzone">Seret foto ke sini atau klik untuk unggah (JPG/PNG, maks. 2 MB)</div>
            <input type="file" accept="image/jpeg,image/png" multiple hidden>
            <div class="previews"></div>
          </div>
          <div class="row2">
            <div class="field">
              <label class="lbl" for="reporter">Nama pelapor <span class="req">*</span></label>
              <input type="text" id="reporter" maxlength="60" placeholder="Nama lengkap">
              <div class="error-msg" data-err="reporter"></div>
            </div>
            <div class="field">
              <label class="lbl" for="contact">Kontak (WhatsApp / telepon) <span class="req">*</span></label>
              <input type="tel" id="contact" placeholder="08xx-xxxx-xxxx" inputmode="tel">
              <div class="hint red">Kontak tidak tampil sebelum klaim diverifikasi admin.</div>
              <div class="error-msg" data-err="contact"></div>
            </div>
          </div>
          <label class="check">
            <input type="checkbox" id="agree">
            <span>Saya menyatakan data yang diisi benar dan setuju datanya dipakai untuk proses verifikasi.</span>
          </label>
          <div class="error-msg" data-err="agree" style="margin:-14px 0 14px"></div>
          <div class="actions">
            <button class="btn btn-primary" type="submit" style="min-width:260px">Kirim Laporan</button>
            <a class="btn btn-outline" href="#/" style="min-width:140px">Batal</a>
          </div>
        </form>
        <aside class="guide">
          <h3>Panduan pengisian</h3>
          <ul>
            <li>Isi kategori dan lokasi dari daftar pilihan.</li>
            <li>Tulis ciri umum saja; simpan ciri khusus untuk verifikasi klaim.</li>
            <li>Foto tidak boleh memuat wajah, KTM, atau nomor identitas.</li>
            <li>Laporan tampil setelah lengkap dan tervalidasi admin.</li>
          </ul>
        </aside>
      </div>
    </div>`;

  const form = $('#reportForm');
  const photos = setupUploader($('#uploadField'), 3);
  const toggleStored = () => {
    const found = form.type.value === 'ditemukan';
    $('#storedAt').disabled = !found;
    if (!found) $('#storedAt').value = '';
  };
  $$('input[name=type]').forEach(r => r.onchange = toggleStored);
  toggleStored();

  form.onsubmit = e => {
    e.preventDefault();
    const v = {
      type: form.type.value, name: $('#name').value.trim(), category: $('#category').value,
      location: $('#location').value, date: $('#date').value, storedAt: $('#storedAt').value,
      desc: $('#desc').value.trim(), secret: $('#secret').value.trim(),
      reporter: $('#reporter').value.trim(), contact: $('#contact').value.trim(),
      agree: $('#agree').checked
    };
    const errs = {};
    if (!v.name) errs.name = 'Nama barang wajib diisi.';
    if (!v.category) errs.category = 'Pilih kategori.';
    if (!v.location) errs.location = 'Pilih lokasi.';
    if (!v.date) errs.date = 'Tanggal wajib diisi.';
    else if (v.date > isoDaysAgo(0)) errs.date = 'Tanggal tidak boleh di masa depan.';
    if (!v.desc) errs.desc = 'Ciri-ciri wajib diisi.';
    if (!v.reporter) errs.reporter = 'Nama pelapor wajib diisi.';
    if (!v.contact) errs.contact = 'Kontak wajib diisi.';
    else if (!validPhone(v.contact)) errs.contact = 'Nomor tidak valid. Contoh: 081234567890.';
    if (!v.agree) errs.agree = 'Centang pernyataan terlebih dahulu.';
    $$('[data-err]').forEach(el => el.textContent = errs[el.dataset.err] || '');
    if (Object.keys(errs).length) {
      const first = Object.keys(errs)[0];
      const target = $('#' + first) || $('[data-err=' + first + ']');
      if (target && target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    db.seq += 1;
    const report = {
      id: 'LF-' + pad4(db.seq), type: v.type, name: v.name, category: v.category,
      location: v.location, place: v.location, date: v.date,
      storedAt: v.type === 'ditemukan' ? v.storedAt : '', desc: v.desc, secret: v.secret,
      photos: photos.slice(), reporter: v.reporter, contact: v.contact,
      status: 'terbuka', valid: false, createdAt: Date.now()
    };
    db.reports.push(report);
    if (!saveDB()) { db.reports.pop(); db.seq -= 1; return; }
    me.reports.push(report.id);
    saveMe();
    toast('Laporan terkirim. Menunggu validasi admin.');
    location.hash = '#/detail/' + report.id;
  };
}

/* ---------- halaman: Detail ---------- */
let galleryIndex = 0;
function viewDetail(id) {
  const r = db.reports.find(x => x.id === id);
  if (!r || !canSee(r)) return viewNotFound();
  galleryIndex = 0;
  const mine = myClaimFor(r.id);
  const showContact = canSeeContact(r);
  const claimLabel = r.type === 'ditemukan' ? 'Ajukan Klaim' : 'Saya Menemukan Barang Ini';
  const waText = `Halo, saya menghubungi terkait laporan ${r.id} (${r.name}) di Jejak Barang.`;

  let contactBlock;
  if (showContact) {
    contactBlock = `<div class="notice ok"><strong>Kontak ${r.type === 'ditemukan' ? 'penemu' : 'pelapor'} (${esc(r.reporter)})</strong>
      ${waButton(r.contact, waText)}</div>`;
  } else {
    contactBlock = `<div class="notice"><strong>Kontak ${r.type === 'ditemukan' ? 'penemu' : 'pelapor'} disembunyikan</strong>
      Tampil setelah klaim diverifikasi admin.</div>`;
  }

  // kontak pengklaim ditampilkan ke pemilik laporan setelah klaim disetujui
  let claimantBlock = '';
  if (isMyReport(r) && !isAdmin) {
    claimantBlock = claimsOf(r.id).filter(c => c.status === 'approved').map(c =>
      `<div class="notice ok"><strong>Klaim disetujui: ${esc(c.name)}</strong>
       ${waButton(c.contact, `Halo ${c.name}, saya pemilik laporan ${r.id} (${r.name}) di Jejak Barang.`, 'Hubungi ' + c.name)}</div>`).join('');
  }

  let myClaimBlock = '';
  if (mine) {
    const map = {
      pending: ['info', 'Klaim Anda sedang menunggu verifikasi admin.'],
      approved: ['ok', 'Klaim Anda disetujui. Silakan hubungi lewat WhatsApp di atas dan lakukan serah terima.'],
      rejected: ['bad', 'Klaim Anda ditolak admin.' + (mine.note ? ' Catatan: ' + mine.note : '')],
      clarify: ['', 'Admin meminta klarifikasi: ' + (mine.note || '-')]
    };
    const [cls, txt] = map[mine.status];
    myClaimBlock = `<div class="notice ${cls}"><strong>Status klaim Anda</strong>${esc(txt)}
      ${mine.status === 'clarify' ? `<div style="margin-top:8px"><a class="btn btn-warn btn-sm" href="#/klaim/${esc(r.id)}">Perbarui klaim</a></div>` : ''}</div>`;
  }

  const canClaim = r.valid && r.status !== 'selesai' && !mine && !isMyReport(r);
  const adminLink = isAdmin ? `<a class="btn btn-warn" href="#/klaim/${esc(r.id)}" style="margin-left:8px">Buka panel admin</a>` : '';

  app.innerHTML = `
    <div class="container">
      <div class="breadcrumb"><a href="#/">Beranda</a> &nbsp;&gt;&nbsp; Detail Laporan &nbsp;&gt;&nbsp; ${esc(r.id)}</div>
      <div class="detail-layout">
        <div class="gallery">
          <div class="photo main" id="mainPhoto">${r.photos.length ? `<img src="${r.photos[0]}" alt="Foto ${esc(r.name)}">` : 'foto barang'}</div>
          ${r.photos.length > 1 ? `<div class="thumbs">${r.photos.map((p, i) =>
            `<button data-i="${i}" class="${i === 0 ? 'sel' : ''}" aria-label="Foto ${i + 1}"><img src="${p}" alt=""></button>`).join('')}</div>` : ''}
          <div class="cap">${r.photos.length ? 'Foto dari ' + (r.type === 'ditemukan' ? 'penemu' : 'pelapor') : 'Belum ada foto'}${r.demo ? ' (data uji coba)' : ''}</div>
        </div>
        <div>
          <div class="detail-head">
            <h1>${esc(r.name)}</h1>
            ${r.valid ? `<span class="badge ${esc(r.status)}">${statusLabel(r.status)}</span>` : '<span class="badge pending">Menunggu validasi</span>'}
          </div>
          <div class="kv"><span>Jenis</span><span>${r.type === 'hilang' ? 'Barang hilang' : 'Barang ditemukan'}</span></div>
          <div class="kv"><span>Kategori</span><span>${esc(r.category)}</span></div>
          <div class="kv"><span>Lokasi</span><span>${esc(r.place || r.location)}</span></div>
          <div class="kv"><span>Tanggal</span><span>${fmtLong(r.date)}</span></div>
          ${r.type === 'ditemukan' ? `<div class="kv"><span>Disimpan di</span><span>${esc(r.storedAt || '-')}</span></div>` : ''}
          <div class="kv"><span>Ciri umum</span><span>${esc(r.desc)}</span></div>
          ${r.valid ? contactBlock : '<div class="notice"><strong>Menunggu validasi admin</strong>Laporan akan tampil publik setelah divalidasi.</div>'}
          ${claimantBlock}
          ${myClaimBlock}
          <div>
            ${canClaim ? `<a class="btn btn-primary" href="#/klaim/${esc(r.id)}" style="min-width:230px">${claimLabel}</a>` : ''}
            ${adminLink}
          </div>
          ${!isAdmin && !canClaim && !mine && isMyReport(r) ? '<p class="hint">Ini laporan Anda. Admin akan menghubungi bila ada klaim yang cocok.</p>' : ''}
        </div>
      </div>
    </div>`;
  $$('.thumbs button').forEach(b => b.onclick = () => {
    galleryIndex = +b.dataset.i;
    $('#mainPhoto').innerHTML = `<img src="${r.photos[galleryIndex]}" alt="Foto ${esc(r.name)}">`;
    $$('.thumbs button').forEach(x => x.classList.toggle('sel', x === b));
  });
}

/* ---------- halaman: Klaim + Panel Admin ---------- */
function splitPoints(text) {
  return String(text || '').split(/[,;\n]+|\s+dan\s+/i).map(s => s.trim()).filter(Boolean);
}
function words(s) {
  return s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length > 3);
}
function compareClaim(claimText, secretText) {
  const stored = splitPoints(secretText);
  return splitPoints(claimText).map(pt => {
    const pw = words(pt);
    let best = null, bestScore = 0;
    stored.forEach(sp => {
      const sw = words(sp);
      const score = pw.filter(w => sw.some(x => x === w || x.startsWith(w) || w.startsWith(x))).length;
      if (score > bestScore) { bestScore = score; best = sp; }
    });
    return { point: pt, match: bestScore > 0 ? best : null };
  });
}

function viewClaim(id) {
  const r = db.reports.find(x => x.id === id);
  if (!r || !canSee(r)) return viewNotFound();
  const isFinder = r.type === 'hilang';
  const mine = myClaimFor(r.id);
  if (isMyReport(r) && !isAdmin) {
    toast('Anda tidak bisa mengklaim laporan Anda sendiri.');
    location.hash = '#/detail/' + id;
    return;
  }
  if (mine && mine.status !== 'clarify' && !isAdmin) {
    location.hash = '#/detail/' + id;
    return;
  }

  const leftTitle = isFinder ? 'Form Penemu (mengabari pemilik)' : 'Form Klaim (pemilik barang)';
  const textLabel = isFinder ? 'Jelaskan di mana barang ditemukan dan kondisinya' : 'Jelaskan ciri khusus barang';
  const textHint = isFinder
    ? 'Mis. ditemukan di lantai 2, sekarang saya simpan.'
    : 'Isi dompet, goresan, stiker, atau nomor yang hanya diketahui pemilik.';
  const btnText = mine ? 'Perbarui Klaim' : (isFinder ? 'Kirim Info Penemuan' : 'Kirim Klaim');

  const leftForm = (mine && mine.status !== 'clarify' && isAdmin)
    ? `<div class="notice info"><strong>Anda masuk sebagai admin</strong>Form ini hanya untuk pengguna biasa.</div>`
    : `<form id="claimForm" novalidate>
        <div class="field">
          <label class="lbl" for="cname">Nama Anda <span class="req">*</span></label>
          <input type="text" id="cname" maxlength="60" value="${esc(mine ? mine.name : '')}" placeholder="Nama lengkap">
          <div class="error-msg" data-err="cname"></div>
        </div>
        <div class="field">
          <label class="lbl" for="ccontact">WhatsApp / telepon <span class="req">*</span></label>
          <input type="tel" id="ccontact" value="${esc(mine ? mine.contact : '')}" placeholder="08xx-xxxx-xxxx" inputmode="tel">
          <div class="error-msg" data-err="ccontact"></div>
        </div>
        <div class="field">
          <label class="lbl" for="ctext">${textLabel} <span class="req">*</span></label>
          <textarea id="ctext" placeholder="${esc(textHint)}">${esc(mine ? mine.text : '')}</textarea>
          <div class="error-msg" data-err="ctext"></div>
        </div>
        <div class="field" id="proofField">
          <label class="lbl">Bukti pendukung (opsional)</label>
          <div class="dropzone" style="padding:18px">Unggah foto bukti</div>
          <input type="file" accept="image/jpeg,image/png" hidden>
          <div class="previews"></div>
        </div>
        <button class="btn btn-primary" type="submit" style="min-width:200px">${btnText}</button>
        <p class="hint red" style="margin-top:16px">Ciri khusus ini hanya dilihat admin, tidak tampil di daftar publik.</p>
      </form>`;

  const claims = claimsOf(r.id);
  let rightBody;
  if (!isAdmin) {
    rightBody = `<div class="notice"><strong>Panel ini khusus petugas</strong>
      Admin akan membandingkan ciri yang Anda tulis dengan data tersimpan, lalu menghubungi Anda lewat WhatsApp.</div>
      <p class="small">Petugas? Masuk lewat menu <a href="#/admin">Admin</a>.</p>`;
  } else {
    rightBody = (claims.length ? claims.map((c, i) => {
      const rows = compareClaim(c.text, r.secret);
      const stMap = { pending: 'Menunggu', approved: 'Disetujui', rejected: 'Ditolak', clarify: 'Minta klarifikasi' };
      return `<div class="claim-box">
        <h4>Klaim #${i + 1} &nbsp;&bull;&nbsp; diajukan ${fmtTs(c.createdAt)}</h4>
        <div class="small">${esc(c.name)} &middot; status: <b>${stMap[c.status]}</b></div>
        <div style="margin:8px 0">${waButton(c.contact, `Halo ${c.name}, saya admin Jejak Barang terkait klaim ${r.id} (${r.name}).`, 'Hubungi pengklaim')}</div>
        <table class="cmp">
          <thead><tr><th>Ciri dari pengklaim</th><th>Ciri tersimpan</th></tr></thead>
          <tbody>${rows.length ? rows.map(x => `<tr><td>${esc(x.point)}</td>
            <td>${x.match ? `<span class="ok-text">${esc(x.match)} &#10003;</span>` : '<span class="unk-text">Belum tercatat ?</span>'}</td></tr>`).join('')
            : '<tr><td colspan="2">Tidak ada ciri yang ditulis.</td></tr>'}</tbody>
        </table>
        ${c.note ? `<p class="small">Catatan admin: ${esc(c.note)}</p>` : ''}
        ${c.proof ? `<p class="small">Bukti foto:</p><img src="${c.proof}" alt="Bukti" style="max-width:160px;border-radius:6px">` : ''}
        <div class="actions" style="margin-top:12px">
          <button class="btn btn-primary btn-sm" data-act="approve" data-id="${c.id}">Setujui</button>
          <button class="btn btn-warn btn-sm" data-act="clarify" data-id="${c.id}">Minta klarifikasi</button>
          <button class="btn btn-danger btn-sm" data-act="reject" data-id="${c.id}">Tolak</button>
        </div>
      </div>`;
    }).join('') : '<p class="small">Belum ada klaim untuk laporan ini.</p>') +
    `<div class="field" style="margin-top:20px">
        <label class="lbl" for="stSel">Ubah status laporan</label>
        <select id="stSel">${['terbuka', 'dicocokkan', 'selesai'].map(s => `<option value="${s}" ${r.status === s ? 'selected' : ''}>${statusLabel(s)}</option>`).join('')}</select>
      </div>
      <p class="small"><em>Setelah disetujui, kontak dibuka dan status menjadi Selesai usai serah terima.</em></p>
      <div style="margin-top:12px">${waButton(r.contact, `Halo ${r.reporter}, saya admin Jejak Barang terkait laporan ${r.id} (${r.name}).`, 'Hubungi pelapor')}</div>
      <p class="small" style="margin-top:12px">Ciri khusus tersimpan: ${esc(r.secret || '-')}</p>`;
  }

  app.innerHTML = `
    <div class="container">
      <div class="breadcrumb"><a href="#/">Beranda</a> &nbsp;&gt;&nbsp; <a href="#/detail/${esc(r.id)}">${esc(r.id)}</a> &nbsp;&gt;&nbsp; Klaim</div>
      <h2 style="margin-bottom:20px">Klaim untuk laporan ${esc(r.id)} &nbsp;&bull;&nbsp; ${esc(r.name)}</h2>
      <div class="claim-layout">
        <div class="panel"><div class="panel-head">${leftTitle}</div><div class="panel-body">${leftForm}</div></div>
        <div class="panel admin"><div class="panel-head">Panel Admin (hanya petugas)</div><div class="panel-body">${rightBody}</div></div>
      </div>
    </div>`;

  const form = $('#claimForm');
  if (form) {
    const proofs = setupUploader($('#proofField'), 1);
    form.onsubmit = e => {
      e.preventDefault();
      const v = { name: $('#cname').value.trim(), contact: $('#ccontact').value.trim(), text: $('#ctext').value.trim() };
      const errs = {};
      if (!v.name) errs.cname = 'Nama wajib diisi.';
      if (!v.contact) errs.ccontact = 'Kontak wajib diisi.';
      else if (!validPhone(v.contact)) errs.ccontact = 'Nomor tidak valid. Contoh: 081234567890.';
      if (v.text.length < 5) errs.ctext = 'Tulis penjelasan yang cukup jelas.';
      $$('[data-err]', form).forEach(el => el.textContent = errs[el.dataset.err] || '');
      if (Object.keys(errs).length) return;

      if (mine) {
        Object.assign(mine, { name: v.name, contact: v.contact, text: v.text, status: 'pending', note: '' });
        if (proofs[0]) mine.proof = proofs[0];
      } else {
        const claim = {
          id: db.claimSeq++, reportId: r.id, name: v.name, contact: v.contact, text: v.text,
          proof: proofs[0] || null, status: 'pending', note: '', createdAt: Date.now()
        };
        db.claims.push(claim);
        me.claims.push(claim.id);
        saveMe();
      }
      syncStatusAfterClaimChange(r);
      if (!saveDB()) return;
      toast('Klaim terkirim. Admin akan memverifikasi.');
      location.hash = '#/detail/' + r.id;
    };
  }

  $$('button[data-act]').forEach(b => b.onclick = () => {
    const c = db.claims.find(x => x.id === +b.dataset.id);
    const act = b.dataset.act;
    if (act === 'approve') {
      c.status = 'approved';
      db.claims.filter(o => o.reportId === r.id && o.id !== c.id && o.status === 'pending').forEach(o => o.status = 'clarify');
      r.status = 'dicocokkan';
      toast('Klaim disetujui. Kontak sudah dibuka untuk pengklaim.');
    } else if (act === 'clarify') {
      const note = prompt('Tulis permintaan klarifikasi untuk pengklaim:');
      if (!note) return;
      c.status = 'clarify'; c.note = note;
      toast('Permintaan klarifikasi dikirim.');
    } else {
      const note = prompt('Alasan penolakan (opsional):') || '';
      c.status = 'rejected'; c.note = note;
      syncStatusAfterClaimChange(r);
      toast('Klaim ditolak.');
    }
    saveDB();
    render();
  });
  const stSel = $('#stSel');
  if (stSel) stSel.onchange = () => { r.status = stSel.value; saveDB(); toast('Status diubah menjadi ' + statusLabel(r.status) + '.'); };
}

/* ---------- halaman: Admin ---------- */
function viewAdmin() {
  if (!isAdmin) {
    app.innerHTML = `<div class="container"><form class="login-box" id="loginForm">
      <h2>Masuk Admin</h2>
      <p class="hint">Khusus petugas kampus. (Demo: kata sandi <b>admin123</b>)</p>
      <div class="field"><label class="lbl" for="pw">Kata sandi</label>
        <input type="password" id="pw" autocomplete="current-password"><div class="error-msg" id="pwErr"></div></div>
      <button class="btn btn-primary" type="submit" style="width:100%">Masuk</button>
    </form></div>`;
    $('#loginForm').onsubmit = e => {
      e.preventDefault();
      if ($('#pw').value === ADMIN_PASSWORD) {
        isAdmin = true;
        sessionStorage.setItem(ADMIN_KEY, '1');
        toast('Berhasil masuk sebagai admin.');
        render();
      } else {
        $('#pwErr').textContent = 'Kata sandi salah.';
      }
    };
    return;
  }

  const pendingReports = db.reports.filter(r => !r.valid);
  const openClaims = db.claims.filter(c => c.status === 'pending' || c.status === 'clarify');
  const stat = (n, l) => `<div class="stat"><b>${n}</b>${l}</div>`;
  app.innerHTML = `
    <div class="container">
      <div class="section-head"><h1 style="margin:0 0 8px">Dashboard Admin</h1>
        <button class="btn btn-outline btn-sm" id="logout">Keluar</button></div>
      <div class="stats">
        ${stat(db.reports.length, 'Total laporan')}
        ${stat(pendingReports.length, 'Menunggu validasi')}
        ${stat(openClaims.length, 'Klaim perlu ditinjau')}
        ${stat(db.reports.filter(r => r.status === 'selesai').length, 'Selesai')}
      </div>

      <h2>Menunggu validasi</h2>
      ${pendingReports.length ? pendingReports.map(r => `
        <div class="list-item"><div class="info"><b>${esc(r.id)} &middot; ${esc(r.name)}</b>
          <div class="small">${r.type === 'hilang' ? 'Hilang' : 'Ditemukan'} &middot; ${esc(r.location)} &middot; oleh ${esc(r.reporter)}</div></div>
          <div class="actions">
            <a class="btn btn-outline btn-sm" href="#/detail/${esc(r.id)}">Lihat</a>
            <button class="btn btn-primary btn-sm" data-v="${esc(r.id)}">Validasi</button>
            <button class="btn btn-danger btn-sm" data-d="${esc(r.id)}">Hapus</button>
          </div></div>`).join('') : '<p class="small">Tidak ada laporan yang menunggu.</p>'}

      <h2 style="margin-top:32px">Klaim masuk</h2>
      ${openClaims.length ? openClaims.map(c => {
        const r = db.reports.find(x => x.id === c.reportId);
        return `<div class="list-item"><div class="info"><b>${esc(c.name)}</b> &rarr; ${esc(r ? r.id + ' · ' + r.name : c.reportId)}
          <div class="small">${esc(c.text.slice(0, 90))}${c.text.length > 90 ? '...' : ''}</div></div>
          <a class="btn btn-warn btn-sm" href="#/klaim/${esc(c.reportId)}">Tinjau</a></div>`;
      }).join('') : '<p class="small">Tidak ada klaim yang perlu ditinjau.</p>'}

      <h2 style="margin-top:32px">Semua laporan</h2>
      ${db.reports.slice().sort((a, b) => b.createdAt - a.createdAt).map(r => `
        <div class="list-item"><div class="info"><b>${esc(r.id)} &middot; ${esc(r.name)}</b>
          <div class="small">${r.type === 'hilang' ? 'Hilang' : 'Ditemukan'} &middot; ${fmtShort(r.date)} &middot; ${esc(r.reporter)}</div></div>
          <div class="actions"><span class="badge ${r.valid ? esc(r.status) : 'pending'}">${r.valid ? statusLabel(r.status) : 'Menunggu'}</span>
            <a class="btn btn-outline btn-sm" href="#/klaim/${esc(r.id)}">Panel</a>
            <button class="btn btn-danger btn-sm" data-d="${esc(r.id)}">Hapus</button></div></div>`).join('')}
      <p class="small" style="margin-top:28px">
        <button class="btn btn-outline btn-sm" id="resetDemo">Reset data demo</button>
      </p>
    </div>`;

  $('#logout').onclick = () => { isAdmin = false; sessionStorage.removeItem(ADMIN_KEY); toast('Anda telah keluar.'); render(); };
  $$('button[data-v]').forEach(b => b.onclick = () => {
    const r = db.reports.find(x => x.id === b.dataset.v);
    r.valid = true; saveDB(); toast('Laporan divalidasi dan tampil publik.'); render();
  });
  $$('button[data-d]').forEach(b => b.onclick = () => {
    if (!confirm('Hapus laporan ' + b.dataset.d + ' beserta klaimnya?')) return;
    db.reports = db.reports.filter(x => x.id !== b.dataset.d);
    db.claims = db.claims.filter(x => x.reportId !== b.dataset.d);
    saveDB(); toast('Laporan dihapus.'); render();
  });
  $('#resetDemo').onclick = () => {
    if (!confirm('Semua data akan dikembalikan ke data contoh. Lanjutkan?')) return;
    db = seedData(); me = { reports: [], claims: [] };
    saveDB(); saveMe(); toast('Data direset.'); render();
  };
}

function viewNotFound() {
  app.innerHTML = `<div class="container"><div class="empty"><h2>Halaman tidak ditemukan</h2>
    <p>Laporan tidak ada atau belum divalidasi admin.</p><a class="btn btn-primary" href="#/">Kembali ke Beranda</a></div></div>`;
}

/* ---------- router ---------- */
function render() {
  const [path, qs] = (location.hash.slice(1) || '/').split('?');
  const params = new URLSearchParams(qs || '');
  const parts = path.split('/').filter(Boolean);
  const route = parts[0] || 'beranda';

  $$('nav a').forEach(a => a.classList.toggle('active',
    a.dataset.nav === (route === 'detail' || route === 'klaim' ? 'cari' : route)));
  $('#nav').classList.remove('open');

  if (route === 'beranda') viewHome();
  else if (route === 'lapor') viewReport(params);
  else if (route === 'cari') viewSearch();
  else if (route === 'detail' && parts[1]) viewDetail(parts[1]);
  else if (route === 'klaim' && parts[1]) viewClaim(parts[1]);
  else if (route === 'admin') viewAdmin();
  else viewNotFound();
  window.scrollTo(0, 0);
}

$('#menuToggle').onclick = () => $('#nav').classList.toggle('open');
window.addEventListener('hashchange', render);
render();