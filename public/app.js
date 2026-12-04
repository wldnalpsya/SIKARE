(function () {
  'use strict';

  const LAMPUNG_REGIONS = [
    'Bandar Lampung',
    'Kota Metro',
    'Lampung Selatan',
    'Pesawaran',
    'Pringsewu',
    'Tanggamus',
    'Lampung Tengah',
    'Lampung Timur',
    'Lampung Utara',
    'Lampung Barat',
    'Way Kanan',
    'Tulang Bawang',
    'Tulang Bawang Barat',
    'Mesuji',
    'Pesisir Barat'
  ];

  const VIEW_META = {
    dashboard: {
      title: 'Dashboard',
      subtitle: 'Ringkasan jumlah relawan, distribusi kesiapan, dan evaluasi terbaru di Lampung'
    },
    relawan: {
      title: 'Data Relawan',
      subtitle: 'Tambah, edit, hapus, dan kelola data relawan kegiatan sosial'
    },
    penilaian: {
      title: 'Penilaian Fuzzy Sugeno',
      subtitle: 'Alur Input Crisp → Fuzzifikasi → Evaluasi Aturan → Defuzzifikasi Weighted Average'
    },
    hasil: {
      title: 'Hasil Evaluasi Kesiapan',
      subtitle: 'Detail skor akhir, kategori kesiapan, grafik kurva, dan rekomendasi tugas'
    },
    riwayat: {
      title: 'Riwayat Evaluasi',
      subtitle: 'Arsip seluruh penilaian kesiapan relawan sebelumnya'
    },
    informasi: {
      title: 'Informasi Fuzzy Sugeno & Validasi',
      subtitle: 'Variabel, fungsi keanggotaan, 81 aturan IF–THEN, dan uji validasi 10 skenario'
    }
  };

  const state = {
    user: null,
    activeView: 'dashboard',
    relawan: [],
    evaluasi: [],
    dashboard: null,
    sugenoInfo: null,
    validationData: null,
    selectedEval: null,
    penilaianInputs: {
      kompetensi: 70,
      pengalaman: 12,
      waktu: 26,
      komitmen: 75
    }
  };

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(iso) {
    if (!iso) return '-';
    try {
      return new Date(iso).toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });
    } catch (_e) {
      return iso;
    }
  }

  function categoryBadgeClass(category) {
    if (category === 'Siap') return 'badge-siap';
    if (category === 'Cukup Siap') return 'badge-cukup';
    return 'badge-belum';
  }

  function categoryColor(category) {
    if (category === 'Siap') return '#15803d';
    if (category === 'Cukup Siap') return '#d97706';
    return '#dc2626';
  }

  function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3200);
  }

  async function api(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      },
      ...options
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && !url.includes('/api/login') && !url.includes('/api/me')) {
      showLogin();
      throw new Error(data.error || 'Sesi berakhir. Silakan login kembali.');
    }
    if (!res.ok) {
      throw new Error(data.error || 'Permintaan gagal diproses.');
    }
    return data;
  }

  // ==================== AUTH & NAVIGATION ====================
  function showLogin() {
    state.user = null;
    document.getElementById('app-shell').classList.add('hidden');
    document.getElementById('login-view').classList.remove('hidden');
  }

  function showApp(user) {
    state.user = user;
    document.getElementById('login-view').classList.add('hidden');
    document.getElementById('app-shell').classList.remove('hidden');
    document.getElementById('user-name').textContent = user.name || user.username;
    document.getElementById('user-role').textContent = user.role || 'Admin';
    document.getElementById('user-avatar').textContent = (user.name || user.username || 'A')[0].toUpperCase();
  }

  function switchView(viewName) {
    if (!VIEW_META[viewName]) return;
    state.activeView = viewName;

    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });

    document.querySelectorAll('.view-section').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `view-${viewName}`);
    });

    document.getElementById('page-title').textContent = VIEW_META[viewName].title;
    document.getElementById('page-subtitle').textContent = VIEW_META[viewName].subtitle;
    document.getElementById('sidebar').classList.remove('open');

    if (viewName === 'dashboard') loadDashboard();
    if (viewName === 'relawan') loadRelawan();
    if (viewName === 'penilaian') preparePenilaianView();
    if (viewName === 'hasil') renderHasilView();
    if (viewName === 'riwayat') loadRiwayat();
    if (viewName === 'informasi') loadInformasiSugeno();
  }

  // ==================== SVG VISUALIZATIONS ====================
  function buildSetPolylinePoints(setDef, varMin, varMax) {
    const p = setDef.params;
    if (setDef.shape === 'bahu_kiri') {
      const [_a, _b, c, d] = p;
      return [
        [varMin, 1],
        [c, 1],
        [d, 0],
        [varMax, 0]
      ];
    }
    if (setDef.shape === 'segitiga') {
      const [a, b, c] = p;
      return [
        [varMin, 0],
        [a, 0],
        [b, 1],
        [c, 0],
        [varMax, 0]
      ];
    }
    if (setDef.shape === 'bahu_kanan') {
      const [a, b] = p;
      return [
        [varMin, 0],
        [a, 0],
        [b, 1],
        [varMax, 1]
      ];
    }
    return [];
  }

  function renderMembershipSvg(varDef, crispValue = null) {
    const w = 420;
    const h = 180;
    const padL = 34;
    const padR = 16;
    const padT = 16;
    const padB = 28;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const mapX = (x) => padL + ((x - varDef.min) / (varDef.max - varDef.min)) * plotW;
    const mapY = (mu) => padT + (1 - mu) * plotH;

    // Grid horizontal lines (0, 0.5, 1)
    const yTicks = [0, 0.5, 1];
    const gridLines = yTicks
      .map((t) => {
        const py = mapY(t).toFixed(1);
        return `
          <line x1="${padL}" y1="${py}" x2="${w - padR}" y2="${py}" stroke="#e5ece8" stroke-width="1" />
          <text x="${padL - 6}" y="${Number(py) + 3}" text-anchor="end" font-size="10" fill="#64748b">${t}</text>
        `;
      })
      .join('');

    // X ticks
    const stepCount = 4;
    const xTicks = [];
    for (let i = 0; i <= stepCount; i++) {
      const val = Math.round(varDef.min + ((varDef.max - varDef.min) * i) / stepCount);
      const px = mapX(val).toFixed(1);
      xTicks.push(`
        <line x1="${px}" y1="${padT + plotH}" x2="${px}" y2="${padT + plotH + 4}" stroke="#94a3b8" />
        <text x="${px}" y="${h - 8}" text-anchor="middle" font-size="10" fill="#64748b">${val}</text>
      `);
    }

    const curves = varDef.sets
      .map((setDef) => {
        const pts = buildSetPolylinePoints(setDef, varDef.min, varDef.max);
        const pointStr = pts.map(([x, y]) => `${mapX(x).toFixed(1)},${mapY(y).toFixed(1)}`).join(' ');
        return `<polyline fill="none" stroke="${setDef.color}" stroke-width="2.3" points="${pointStr}" />`;
      })
      .join('');

    let markerSvg = '';
    if (crispValue !== null && crispValue !== undefined && Number.isFinite(Number(crispValue))) {
      const cx = mapX(Number(crispValue)).toFixed(1);
      markerSvg += `<line x1="${cx}" y1="${padT}" x2="${cx}" y2="${padT + plotH}" stroke="#0f172a" stroke-width="1.5" stroke-dasharray="4 3" />`;
      varDef.sets.forEach((setDef) => {
        const mu = window.FuzzySugeno.evalSetMembership(setDef, Number(crispValue));
        if (mu > 0) {
          const cy = mapY(mu).toFixed(1);
          markerSvg += `<circle cx="${cx}" cy="${cy}" r="4.2" fill="${setDef.color}" stroke="#ffffff" stroke-width="1.5" />`;
        }
      });
    }

    const legendItems = varDef.sets
      .map((s) => {
        let muBadge = '';
        if (crispValue !== null && crispValue !== undefined) {
          const muVal = Math.round(window.FuzzySugeno.evalSetMembership(s, Number(crispValue)) * 1000) / 1000;
          muBadge = ` (μ=${muVal})`;
        }
        return `<span style="display:inline-flex;align-items:center;gap:4px;font-size:11px;color:#334155;">
          <span style="width:9px;height:9px;border-radius:2px;background:${s.color};display:inline-block;"></span>
          ${escapeHtml(s.label)}${muBadge}
        </span>`;
      })
      .join('');

    return `
      <div class="curve-card">
        <div class="curve-title">
          <span>${escapeHtml(varDef.label)} (${escapeHtml(varDef.min)}–${escapeHtml(varDef.max)} ${escapeHtml(varDef.unit)})</span>
          ${crispValue !== null ? `<span class="badge badge-neutral">x = ${escapeHtml(crispValue)}</span>` : ''}
        </div>
        <svg viewBox="0 0 ${w} ${h}" width="100%" height="auto" role="img" aria-label="Kurva Keanggotaan ${escapeHtml(varDef.label)}">
          ${gridLines}
          <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="#94a3b8" stroke-width="1.2" />
          <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}" stroke="#94a3b8" stroke-width="1.2" />
          ${xTicks.join('')}
          ${curves}
          ${markerSvg}
        </svg>
        <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:4px;">${legendItems}</div>
      </div>
    `;
  }

  function renderDonutChart(counts) {
    const items = [
      { label: 'Siap', value: counts.Siap || 0, color: '#15803d' },
      { label: 'Cukup Siap', value: counts['Cukup Siap'] || 0, color: '#d97706' },
      { label: 'Belum Siap', value: counts['Belum Siap'] || 0, color: '#dc2626' }
    ];
    const total = items.reduce((acc, it) => acc + it.value, 0);
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;

    const segments =
      total === 0
        ? `<circle cx="80" cy="80" r="${radius}" fill="none" stroke="#e2e8f0" stroke-width="20" />`
        : items
            .map((it) => {
              const frac = it.value / total;
              const len = frac * circumference;
              const seg = `<circle cx="80" cy="80" r="${radius}" fill="none" stroke="${it.color}" stroke-width="20" stroke-dasharray="${len} ${circumference}" stroke-dashoffset="${-offset}" transform="rotate(-90 80 80)" />`;
              offset += len;
              return seg;
            })
            .join('');

    const legend = items
      .map((it) => {
        const pct = total > 0 ? Math.round((it.value / total) * 100) : 0;
        return `
          <div class="legend-row">
            <div class="legend-left">
              <span class="dot" style="background:${it.color}"></span>
              <span>${it.label}</span>
            </div>
            <div><strong>${it.value}</strong> <span class="muted">(${pct}%)</span></div>
          </div>
        `;
      })
      .join('');

    return `
      <svg width="160" height="160" viewBox="0 0 160 160" aria-label="Grafik Distribusi Kesiapan">
        ${segments}
        <text x="80" y="76" text-anchor="middle" font-size="22" font-weight="800" fill="#15221b">${total}</text>
        <text x="80" y="95" text-anchor="middle" font-size="11" fill="#5b6d63">Evaluasi</text>
      </svg>
      <div class="legend-list">${legend}</div>
    `;
  }

  // ==================== DASHBOARD ====================
  async function loadDashboard() {
    try {
      const data = await api('/api/dashboard');
      state.dashboard = data;

      document.getElementById('dashboard-kpis').innerHTML = `
        <div class="kpi-card">
          <div class="kpi-label">Total Relawan Terdaftar</div>
          <div class="kpi-value">${data.totalRelawan}</div>
          <div class="kpi-foot">${data.evaluatedRelawanCount} relawan sudah dievaluasi</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Relawan Kategori Siap</div>
          <div class="kpi-value" style="color:#15803d;">${data.categoryCounts.Siap || 0}</div>
          <div class="kpi-foot">Skor Fuzzy Sugeno &ge; 75</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Kategori Cukup Siap</div>
          <div class="kpi-value" style="color:#d97706;">${data.categoryCounts['Cukup Siap'] || 0}</div>
          <div class="kpi-foot">Skor 45 &le; Z &lt; 75</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Rata-Rata Skor Kesiapan</div>
          <div class="kpi-value">${data.avgScore}</div>
          <div class="kpi-foot">Dari total ${data.totalEvaluasi} penilaian</div>
        </div>
      `;

      document.getElementById('dashboard-chart-area').innerHTML = renderDonutChart(data.categoryCounts);

      const wilayahEntries = Object.entries(data.wilayahDistribution).sort((a, b) => b[1] - a[1]);
      const maxWilayah = Math.max(1, ...wilayahEntries.map((e) => e[1]));
      document.getElementById('dashboard-wilayah-list').innerHTML = wilayahEntries.length
        ? wilayahEntries
            .map(
              ([wil, count]) => `
            <div class="wilayah-row">
              <div class="wilayah-meta">
                <span>${escapeHtml(wil)}</span>
                <span>${count} relawan</span>
              </div>
              <div class="bar-track">
                <div class="bar-fill" style="width:${(count / maxWilayah) * 100}%"></div>
              </div>
            </div>
          `
            )
            .join('')
        : '<p class="muted">Belum ada data relawan.</p>';

      const tbody = document.getElementById('dashboard-recent-tbody');
      tbody.innerHTML = data.recentEvaluations.length
        ? data.recentEvaluations
            .map(
              (ev) => `
            <tr>
              <td><code>${escapeHtml(ev.id)}</code></td>
              <td>
                <strong>${escapeHtml(ev.relawanNama)}</strong>
                <div class="muted" style="font-size:0.78rem;">${escapeHtml(ev.relawanWilayah)}</div>
              </td>
              <td>${escapeHtml(ev.kegiatan)}</td>
              <td><strong>${escapeHtml(ev.result.crispScore)}</strong></td>
              <td><span class="badge ${categoryBadgeClass(ev.result.category)}">${escapeHtml(ev.result.category)}</span></td>
              <td>
                <button class="btn btn-outline btn-xs" data-view-eval="${escapeHtml(ev.id)}">Detail</button>
              </td>
            </tr>
          `
            )
            .join('')
        : '<tr><td colspan="6" class="muted">Belum ada evaluasi tercatat.</td></tr>';
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  // ==================== DATA RELAWAN CRUD ====================
  async function loadRelawan() {
    try {
      const data = await api('/api/relawan');
      state.relawan = data.items || [];
      populateWilayahFilter();
      renderRelawanTable();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function populateWilayahFilter() {
    const sel = document.getElementById('relawan-filter-wilayah');
    const prev = sel.value;
    const regions = Array.from(new Set([...LAMPUNG_REGIONS, ...state.relawan.map((r) => r.wilayah)]));
    sel.innerHTML =
      '<option value="">Semua Wilayah Lampung</option>' +
      regions.map((w) => `<option value="${escapeHtml(w)}">${escapeHtml(w)}</option>`).join('');
    sel.value = prev;
  }

  function renderRelawanTable() {
    const q = document.getElementById('relawan-search').value.trim().toLowerCase();
    const wilayahFilter = document.getElementById('relawan-filter-wilayah').value;

    const filtered = state.relawan.filter((r) => {
      const matchWilayah = !wilayahFilter || r.wilayah === wilayahFilter;
      const matchQuery =
        !q ||
        r.nama.toLowerCase().includes(q) ||
        r.keahlian.toLowerCase().includes(q) ||
        r.wilayah.toLowerCase().includes(q) ||
        (r.catatan || '').toLowerCase().includes(q);
      return matchWilayah && matchQuery;
    });

    const tbody = document.getElementById('relawan-tbody');
    tbody.innerHTML = filtered.length
      ? filtered
          .map((r) => {
            const statusHtml = r.lastEvaluation
              ? `<span class="badge ${categoryBadgeClass(r.lastEvaluation.category)}">${escapeHtml(
                  r.lastEvaluation.category
                )} (${escapeHtml(r.lastEvaluation.crispScore)})</span>`
              : '<span class="badge badge-neutral">Belum Dievaluasi</span>';

            return `
              <tr>
                <td><code>${escapeHtml(r.id)}</code></td>
                <td>
                  <strong>${escapeHtml(r.nama)}</strong>
                  <div class="muted" style="font-size:0.78rem;">${escapeHtml(r.telepon)}</div>
                </td>
                <td>${escapeHtml(r.wilayah)}</td>
                <td>${escapeHtml(r.keahlian)}</td>
                <td>${statusHtml}</td>
                <td>
                  <div class="row-actions">
                    <button class="btn btn-primary btn-xs" data-eval-relawan="${escapeHtml(r.id)}">Evaluasi</button>
                    <button class="btn btn-outline btn-xs" data-detail-relawan="${escapeHtml(r.id)}">Lihat</button>
                    <button class="btn btn-outline btn-xs" data-edit-relawan="${escapeHtml(r.id)}">Edit</button>
                    <button class="btn btn-danger-outline btn-xs" data-delete-relawan="${escapeHtml(r.id)}">Hapus</button>
                  </div>
                </td>
              </tr>
            `;
          })
          .join('')
      : '<tr><td colspan="6" class="muted">Tidak ada data relawan yang cocok.</td></tr>';
  }

  function openRelawanFormModal(existing = null) {
    const isEdit = Boolean(existing);
    document.getElementById('modal-title').textContent = isEdit ? `Edit Relawan (${existing.id})` : 'Tambah Relawan Baru';
    const regionOptions = LAMPUNG_REGIONS.map(
      (w) => `<option value="${escapeHtml(w)}" ${existing && existing.wilayah === w ? 'selected' : ''}>${escapeHtml(w)}</option>`
    ).join('');

    document.getElementById('modal-body').innerHTML = `
      <form id="relawan-modal-form" class="stack-md">
        <div class="form-group">
          <label for="m-nama">Nama Lengkap Relawan</label>
          <input id="m-nama" type="text" required value="${escapeHtml(existing ? existing.nama : '')}" placeholder="Contoh: Raka Pratama" />
        </div>
        <div class="grid-2">
          <div class="form-group">
            <label for="m-wilayah">Wilayah Lampung</label>
            <select id="m-wilayah" required>${regionOptions}</select>
          </div>
          <div class="form-group">
            <label for="m-telepon">Nomor Telepon / WA</label>
            <input id="m-telepon" type="text" value="${escapeHtml(existing ? existing.telepon : '')}" placeholder="0812-xxxx-xxxx" />
          </div>
        </div>
        <div class="form-group">
          <label for="m-keahlian">Bidang Keahlian / Minat Sosial</label>
          <input id="m-keahlian" type="text" required value="${escapeHtml(existing ? existing.keahlian : '')}" placeholder="Contoh: Logistik, Medis, Edukasi Anak" />
        </div>
        <div class="form-group">
          <label for="m-catatan">Catatan Tambahan</label>
          <textarea id="m-catatan" rows="2" placeholder="Latar belakang atau pengalaman singkat...">${escapeHtml(existing ? existing.catatan : '')}</textarea>
        </div>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary">${isEdit ? 'Simpan Perubahan' : 'Tambahkan Relawan'}</button>
          <button type="button" class="btn btn-outline" id="modal-cancel-btn">Batal</button>
        </div>
      </form>
    `;
    document.getElementById('modal-backdrop').classList.remove('hidden');

    document.getElementById('modal-cancel-btn').onclick = closeModal;
    document.getElementById('relawan-modal-form').onsubmit = async (e) => {
      e.preventDefault();
      const payload = {
        nama: document.getElementById('m-nama').value,
        wilayah: document.getElementById('m-wilayah').value,
        telepon: document.getElementById('m-telepon').value,
        keahlian: document.getElementById('m-keahlian').value,
        catatan: document.getElementById('m-catatan').value
      };
      try {
        if (isEdit) {
          await api(`/api/relawan/${encodeURIComponent(existing.id)}`, {
            method: 'PUT',
            body: JSON.stringify(payload)
          });
          showToast('Data relawan berhasil diperbarui.');
        } else {
          await api('/api/relawan', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          showToast('Relawan baru berhasil ditambahkan.');
        }
        closeModal();
        loadRelawan();
      } catch (err) {
        showToast(err.message, 'error');
      }
    };
  }

  function openRelawanDetailModal(rel) {
    document.getElementById('modal-title').textContent = `Profil Relawan — ${rel.nama}`;
    document.getElementById('modal-body').innerHTML = `
      <div class="stack-md">
        <div class="criterion-box">
          <div><strong>ID Relawan:</strong> <code>${escapeHtml(rel.id)}</code></div>
          <div><strong>Wilayah Domisili:</strong> ${escapeHtml(rel.wilayah)}</div>
          <div><strong>Bidang Keahlian:</strong> ${escapeHtml(rel.keahlian)}</div>
          <div><strong>Kontak:</strong> ${escapeHtml(rel.telepon)}</div>
          <div><strong>Terdaftar Sejak:</strong> ${formatDate(rel.createdAt)}</div>
          <div><strong>Catatan:</strong> ${escapeHtml(rel.catatan)}</div>
        </div>
        <div class="form-actions">
          <button class="btn btn-primary" id="modal-go-eval">Evaluasi Kesiapan Relawan Ini</button>
          <button class="btn btn-outline" id="modal-close-detail">Tutup</button>
        </div>
      </div>
    `;
    document.getElementById('modal-backdrop').classList.remove('hidden');
    document.getElementById('modal-close-detail').onclick = closeModal;
    document.getElementById('modal-go-eval').onclick = () => {
      closeModal();
      goToEvaluateRelawan(rel.id);
    };
  }

  function closeModal() {
    document.getElementById('modal-backdrop').classList.add('hidden');
  }

  function goToEvaluateRelawan(relawanId) {
    switchView('penilaian');
    setTimeout(() => {
      const sel = document.getElementById('eval-relawan');
      if (sel) sel.value = relawanId;
    }, 50);
  }

  // ==================== PENILAIAN FUZZY SUGENO ====================
  async function preparePenilaianView() {
    if (!state.relawan.length) {
      try {
        const data = await api('/api/relawan');
        state.relawan = data.items || [];
      } catch (_e) {}
    }

    const sel = document.getElementById('eval-relawan');
    const current = sel.value;
    sel.innerHTML = state.relawan.length
      ? state.relawan
          .map(
            (r) =>
              `<option value="${escapeHtml(r.id)}">${escapeHtml(r.nama)} (${escapeHtml(r.wilayah)})</option>`
          )
          .join('')
      : '<option value="">Belum ada data relawan</option>';
    if (current && state.relawan.some((r) => r.id === current)) {
      sel.value = current;
    }

    const kegiatanInput = document.getElementById('eval-kegiatan');
    if (!kegiatanInput.value.trim()) {
      kegiatanInput.value = 'Bakti Sosial & Tanggap Darurat Wilayah Lampung';
    }

    buildCriteriaSliders();
    updateLiveSugenoPreview();
  }

  function buildCriteriaSliders() {
    const container = document.getElementById('criteria-sliders');
    const vars = window.FuzzySugeno.VARIABLES;

    container.innerHTML = vars
      .map((v) => {
        const val = state.penilaianInputs[v.key];
        return `
          <div class="criterion-box">
            <div class="criterion-top">
              <label class="criterion-title" for="num-${v.key}">${escapeHtml(v.label)}</label>
              <div class="criterion-input-wrap">
                <input
                  type="number"
                  id="num-${v.key}"
                  class="criterion-num"
                  min="${v.min}"
                  max="${v.max}"
                  step="${v.step}"
                  value="${val}"
                  data-key="${v.key}"
                />
                <span class="criterion-unit">${escapeHtml(v.unit)}</span>
              </div>
            </div>
            <input
              type="range"
              id="range-${v.key}"
              min="${v.min}"
              max="${v.max}"
              step="${v.step}"
              value="${val}"
              data-key="${v.key}"
            />
            <div class="criterion-desc">${escapeHtml(v.description)} (Rentang: ${v.min}–${v.max} ${escapeHtml(v.unit)})</div>
          </div>
        `;
      })
      .join('');

    vars.forEach((v) => {
      const rangeEl = document.getElementById(`range-${v.key}`);
      const numEl = document.getElementById(`num-${v.key}`);

      rangeEl.addEventListener('input', () => {
        const val = Number(rangeEl.value);
        numEl.value = val;
        state.penilaianInputs[v.key] = val;
        updateLiveSugenoPreview();
      });

      numEl.addEventListener('input', () => {
        let val = Number(numEl.value);
        if (!Number.isFinite(val)) return;
        val = Math.max(v.min, Math.min(v.max, val));
        rangeEl.value = val;
        state.penilaianInputs[v.key] = val;
        updateLiveSugenoPreview();
      });
    });
  }

  function renderSugenoBreakdownHtml(result, includeCurves = true) {
    const scoreColor = categoryColor(result.category);
    const outputHtml = `
      <div class="score-hero">
        <div>
          <div class="muted" style="font-size:0.8rem;">Nilai Crisp Akhir (Weighted Average)</div>
          <div class="score-number" style="color:${scoreColor};">${escapeHtml(result.crispScore)}</div>
        </div>
        <div style="text-align:right;">
          <div class="muted" style="font-size:0.8rem;margin-bottom:4px;">Kategori Kesiapan</div>
          <span class="badge ${categoryBadgeClass(result.category)}" style="font-size:0.92rem;padding:6px 14px;">
            ${escapeHtml(result.category)}
          </span>
        </div>
      </div>

      <div class="formula-box">
        Z = &Sigma;(&alpha;<sub>i</sub> &middot; z<sub>i</sub>) / &Sigma;&alpha;<sub>i</sub>
        = ${escapeHtml(result.sumAlphaZ)} / ${escapeHtml(result.sumAlpha)}
        = <strong>${escapeHtml(result.crispScore)}</strong>
      </div>

      <div class="reco-box">
        <strong>${escapeHtml(result.recommendation.headline)}</strong>
        <p>${escapeHtml(result.recommendation.detail)}</p>
      </div>
    `;

    const fuzzHtml = window.FuzzySugeno.VARIABLES.map((v) => {
      const f = result.fuzzification[v.key];
      const pills = v.sets
        .map((s) => {
          const item = f.sets[s.key];
          const activeClass = item.mu > 0 ? 'active' : '';
          return `
            <div class="fuzz-pill ${activeClass}">
              <span>${escapeHtml(s.label)}</span>
              <span>&mu;=${escapeHtml(item.mu)}</span>
            </div>
          `;
        })
        .join('');
      return `
        <div class="fuzz-var-block">
          <div class="fuzz-var-head">
            <span>${escapeHtml(v.label)}</span>
            <span>Input: <code>${escapeHtml(f.value)} ${escapeHtml(v.unit)}</code></span>
          </div>
          <div class="fuzz-pills">${pills}</div>
        </div>
      `;
    }).join('');

    const firedHtml = `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Rule</th>
              <th>Kaidah IF–THEN</th>
              <th>&alpha;-Predikat (MIN)</th>
              <th>Konsekuen (z<sub>i</sub>)</th>
              <th>&alpha;<sub>i</sub> &middot; z<sub>i</sub></th>
            </tr>
          </thead>
          <tbody>
            ${result.firedRules
              .map(
                (r) => `
              <tr>
                <td><code>${escapeHtml(r.id)}</code></td>
                <td>
                  IF Komp <strong>${escapeHtml(r.conditions.kompetensi)}</strong> (${r.muValues.kompetensi})
                  AND Peng <strong>${escapeHtml(r.conditions.pengalaman)}</strong> (${r.muValues.pengalaman})
                  AND Waktu <strong>${escapeHtml(r.conditions.waktu)}</strong> (${r.muValues.waktu})
                  AND Komit <strong>${escapeHtml(r.conditions.komitmen)}</strong> (${r.muValues.komitmen})
                  &rarr; <span class="badge ${categoryBadgeClass(r.outputCategory)}">${escapeHtml(r.outputCategory)}</span>
                </td>
                <td><code>${escapeHtml(r.alpha)}</code></td>
                <td><code>${escapeHtml(r.z)}</code></td>
                <td><code>${escapeHtml(r.alphaZ)}</code></td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;

    const curvesHtml = includeCurves
      ? window.FuzzySugeno.VARIABLES.map((v) => renderMembershipSvg(v, result.inputs[v.key])).join('')
      : '';

    return { outputHtml, fuzzHtml, firedHtml, curvesHtml };
  }

  function updateLiveSugenoPreview() {
    const result = window.FuzzySugeno.evaluateSugeno(state.penilaianInputs);
    const parts = renderSugenoBreakdownHtml(result, true);
    document.getElementById('live-output-summary').innerHTML = parts.outputHtml;
    document.getElementById('live-fuzzification-panel').innerHTML = parts.fuzzHtml;
    document.getElementById('live-curves-grid').innerHTML = parts.curvesHtml;
    document.getElementById('live-fired-rules').innerHTML = parts.firedHtml;
  }

  function applyPreset(name) {
    const presets = {
      manual1: { kompetensi: 70, pengalaman: 12, waktu: 26, komitmen: 75 },
      manual2: { kompetensi: 40, pengalaman: 4, waktu: 12, komitmen: 45 },
      siap: { kompetensi: 88, pengalaman: 16, waktu: 32, komitmen: 92 },
      belum: { kompetensi: 10, pengalaman: 1, waktu: 4, komitmen: 20 }
    };
    if (!presets[name]) return;
    state.penilaianInputs = { ...presets[name] };
    buildCriteriaSliders();
    updateLiveSugenoPreview();
  }

  // ==================== HASIL EVALUASI DETAIL ====================
  async function openEvaluationDetail(evalId) {
    try {
      const data = await api(`/api/evaluasi/${encodeURIComponent(evalId)}`);
      state.selectedEval = data.item;
      switchView('hasil');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function renderHasilView() {
    const container = document.getElementById('hasil-detail-container');
    if (!state.selectedEval) {
      try {
        const list = await api('/api/evaluasi');
        state.evaluasi = list.items || [];
        state.selectedEval = state.evaluasi[0] || null;
      } catch (_e) {}
    }

    if (!state.selectedEval) {
      container.innerHTML = `
        <div class="card">
          <h3>Belum Ada Hasil Evaluasi Dipilih</h3>
          <p class="muted" style="margin:8px 0 16px;">Silakan lakukan penilaian relawan terlebih dahulu atau pilih dari Riwayat Evaluasi.</p>
          <button class="btn btn-primary" data-goto="penilaian">Mulai Penilaian Baru</button>
        </div>
      `;
      return;
    }

    const ev = state.selectedEval;
    const parts = renderSugenoBreakdownHtml(ev.result, true);

    container.innerHTML = `
      <div class="card">
        <div class="card-header wrap">
          <div>
            <h3>Laporan Hasil Evaluasi — ${escapeHtml(ev.relawanNama)} (<code>${escapeHtml(ev.id)}</code>)</h3>
            <p class="muted">
              Wilayah: <strong>${escapeHtml(ev.relawanWilayah)}</strong> &bull;
              Kegiatan: <strong>${escapeHtml(ev.kegiatan)}</strong> &bull;
              Tanggal: ${formatDate(ev.createdAt)}
            </p>
          </div>
          <div class="row-actions no-print">
            <button class="btn btn-outline btn-sm" onclick="window.print()">Cetak Laporan</button>
            <button class="btn btn-primary btn-sm" data-goto="penilaian">+ Evaluasi Baru</button>
          </div>
        </div>

        <div class="grid-2" style="margin-bottom:16px;">
          <div class="criterion-box">
            <strong>Ringkasan Input Crisp</strong>
            <div style="margin-top:8px;display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:0.86rem;">
              <div>Kompetensi: <strong>${ev.inputs.kompetensi} poin</strong></div>
              <div>Pengalaman: <strong>${ev.inputs.pengalaman} bulan</strong></div>
              <div>Waktu: <strong>${ev.inputs.waktu} jam/mgg</strong></div>
              <div>Komitmen: <strong>${ev.inputs.komitmen} poin</strong></div>
            </div>
          </div>
          <div class="criterion-box">
            <strong>Catatan Koordinator</strong>
            <p class="muted" style="margin-top:6px;">${escapeHtml(ev.catatanKoordinator || '-')}</p>
          </div>
        </div>

        <div class="penilaian-layout">
          <div>${parts.outputHtml}</div>
          <div class="criterion-box">
            <strong style="display:block;margin-bottom:6px;">Derajat Keanggotaan (&mu;)</strong>
            ${parts.fuzzHtml}
          </div>
        </div>
      </div>

      <div class="card mt-lg">
        <div class="card-header">
          <div>
            <h3>Visualisasi Kurva Fungsi Keanggotaan</h3>
            <p class="muted">Posisi nilai input pada masing-masing variabel Fuzzy Sugeno</p>
          </div>
        </div>
        <div class="curves-grid">${parts.curvesHtml}</div>
      </div>

      <div class="card mt-lg">
        <div class="card-header">
          <div>
            <h3>Daftar Aturan yang Terpicu (${ev.result.firedRules.length} dari ${ev.result.totalRulesChecked} Aturan)</h3>
            <p class="muted">Evaluasi implikasi MIN dan kontribusi konsekuen z<sub>i</sub></p>
          </div>
        </div>
        ${parts.firedHtml}
      </div>
    `;
  }

  // ==================== RIWAYAT EVALUASI ====================
  async function loadRiwayat() {
    try {
      const data = await api('/api/evaluasi');
      state.evaluasi = data.items || [];
      renderRiwayatTable();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function renderRiwayatTable() {
    const q = document.getElementById('riwayat-search').value.trim().toLowerCase();
    const catFilter = document.getElementById('riwayat-filter-category').value;

    const filtered = state.evaluasi.filter((ev) => {
      const matchCat = !catFilter || ev.result.category === catFilter;
      const matchQ =
        !q ||
        ev.relawanNama.toLowerCase().includes(q) ||
        ev.relawanWilayah.toLowerCase().includes(q) ||
        ev.kegiatan.toLowerCase().includes(q) ||
        ev.id.toLowerCase().includes(q);
      return matchCat && matchQ;
    });

    const tbody = document.getElementById('riwayat-tbody');
    tbody.innerHTML = filtered.length
      ? filtered
          .map(
            (ev) => `
          <tr>
            <td><code>${escapeHtml(ev.id)}</code></td>
            <td>${formatDate(ev.createdAt)}</td>
            <td>
              <strong>${escapeHtml(ev.relawanNama)}</strong>
              <div class="muted" style="font-size:0.78rem;">${escapeHtml(ev.relawanWilayah)}</div>
            </td>
            <td>${escapeHtml(ev.kegiatan)}</td>
            <td><code>${ev.inputs.kompetensi} / ${ev.inputs.pengalaman} / ${ev.inputs.waktu} / ${ev.inputs.komitmen}</code></td>
            <td><strong>${escapeHtml(ev.result.crispScore)}</strong></td>
            <td><span class="badge ${categoryBadgeClass(ev.result.category)}">${escapeHtml(ev.result.category)}</span></td>
            <td>
              <div class="row-actions">
                <button class="btn btn-outline btn-xs" data-view-eval="${escapeHtml(ev.id)}">Detail</button>
                <button class="btn btn-danger-outline btn-xs" data-delete-eval="${escapeHtml(ev.id)}">Hapus</button>
              </div>
            </td>
          </tr>
        `
          )
          .join('')
      : '<tr><td colspan="8" class="muted">Belum ada riwayat evaluasi yang cocok.</td></tr>';
  }

  // ==================== INFORMASI SUGENO & VALIDASI ====================
  async function loadInformasiSugeno() {
    try {
      const [info, val] = await Promise.all([
        api('/api/sugeno/info'),
        api('/api/sugeno/validation')
      ]);
      state.sugenoInfo = info;
      state.validationData = val;

      document.getElementById('sugeno-rationale-box').innerHTML = `
        <strong>${escapeHtml(info.methodName)}</strong>
        <p style="margin:6px 0 0;">${escapeHtml(info.rationale)}</p>
        <div style="margin-top:8px;font-size:0.84rem;">
          <strong>Konsekuen Konstan:</strong> Belum Siap (<code>z = 30</code>), Cukup Siap (<code>z = 60</code>), Siap (<code>z = 90</code>) &bull;
          <strong>Ambang Keputusan:</strong> <code>Z &lt; 45</code> Belum Siap | <code>45 &le; Z &lt; 75</code> Cukup Siap | <code>Z &ge; 75</code> Siap
        </div>
      `;

      const varRows = [];
      info.variables.forEach((v) => {
        v.sets.forEach((s, idx) => {
          varRows.push(`
            <tr>
              ${idx === 0 ? `<td rowspan="3"><strong>${escapeHtml(v.label)}</strong><div class="muted">[${v.min}–${v.max}] ${escapeHtml(v.unit)}</div></td>` : ''}
              <td><strong>${escapeHtml(s.label)}</strong></td>
              <td>${escapeHtml(s.shapeLabel)}</td>
              <td><code>${escapeHtml(s.formulaText)}</code></td>
            </tr>
          `);
        });
      });

      document.getElementById('sugeno-variables-table').innerHTML = `
        <table class="data-table">
          <thead>
            <tr>
              <th>Variabel &amp; Semesta</th>
              <th>Himpunan Fuzzy</th>
              <th>Bentuk Kurva</th>
              <th>Persamaan Matematis &mu;(x)</th>
            </tr>
          </thead>
          <tbody>${varRows.join('')}</tbody>
        </table>
      `;

      document.getElementById('sugeno-info-curves').innerHTML = window.FuzzySugeno.VARIABLES.map((v) =>
        renderMembershipSvg(v, null)
      ).join('');

      renderRulesTable();

      document.getElementById('validation-summary-badge').innerHTML = `
        <span class="badge badge-siap">Lolos Validasi: ${val.passed} / ${val.total} Skenario (Galat &lt; 1%)</span>
      `;

      document.getElementById('validation-table-wrap').innerHTML = `
        <table class="data-table">
          <thead>
            <tr>
              <th>Kode</th>
              <th>Skenario Pengujian</th>
              <th>Input (K / P / W / Km)</th>
              <th>Target Manual</th>
              <th>Output Program</th>
              <th>Galat (%)</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${val.scenarios
              .map(
                (s) => `
              <tr>
                <td><code>${escapeHtml(s.code)}</code></td>
                <td>
                  <strong>${escapeHtml(s.name)}</strong>
                  ${s.isManualCase ? `<div><span class="badge badge-cukup">${escapeHtml(s.manualLabel)}</span></div>` : ''}
                </td>
                <td><code>${s.inputs.kompetensi} / ${s.inputs.pengalaman} / ${s.inputs.waktu} / ${s.inputs.komitmen}</code></td>
                <td><strong>${escapeHtml(s.expectedScore)}</strong> (${escapeHtml(s.expectedCategory)})</td>
                <td><strong>${escapeHtml(s.actualScore)}</strong> (${escapeHtml(s.actualCategory)})</td>
                <td><code>${escapeHtml(s.errorPct)}%</code></td>
                <td><span class="badge ${s.passed ? 'badge-siap' : 'badge-belum'}">${s.passed ? 'VALID' : 'GAGAL'}</span></td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      `;
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function renderRulesTable() {
    if (!state.sugenoInfo) return;
    const cat = document.getElementById('rule-filter-category').value;
    const rules = state.sugenoInfo.rules.filter((r) => !cat || r.outputCategory === cat);

    document.getElementById('sugeno-rules-table').innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>ID</th>
            <th>Kompetensi</th>
            <th>Pengalaman</th>
            <th>Waktu</th>
            <th>Komitmen</th>
            <th>Kesiapan (Konsekuen z<sub>i</sub>)</th>
          </tr>
        </thead>
        <tbody>
          ${rules
            .map(
              (r) => `
            <tr>
              <td><code>${escapeHtml(r.id)}</code></td>
              <td>${escapeHtml(r.labels.kompetensi)}</td>
              <td>${escapeHtml(r.labels.pengalaman)}</td>
              <td>${escapeHtml(r.labels.waktu)}</td>
              <td>${escapeHtml(r.labels.komitmen)}</td>
              <td><span class="badge ${categoryBadgeClass(r.outputCategory)}">${escapeHtml(r.outputCategory)} (z=${r.z})</span></td>
            </tr>
          `
            )
            .join('')}
        </tbody>
      </table>
    `;
  }

  // ==================== EVENT LISTENERS ====================
  function bindEvents() {
    document.getElementById('fill-demo-btn').addEventListener('click', () => {
      document.getElementById('login-username').value = 'admin';
      document.getElementById('login-password').value = 'sikare2026';
    });

    document.getElementById('login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('login-error');
      errBox.classList.add('hidden');
      const username = document.getElementById('login-username').value;
      const password = document.getElementById('login-password').value;
      try {
        const data = await api('/api/login', {
          method: 'POST',
          body: JSON.stringify({ username, password })
        });
        showApp(data.user);
        switchView('dashboard');
        showToast('Selamat datang di SIKARE!');
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('hidden');
      }
    });

    document.getElementById('logout-btn').addEventListener('click', async () => {
      try {
        await api('/api/logout', { method: 'POST' });
      } catch (_e) {}
      showLogin();
    });

    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    document.getElementById('quick-eval-btn').addEventListener('click', () => switchView('penilaian'));
    document.getElementById('mobile-menu-btn').addEventListener('click', () => {
      document.getElementById('sidebar').classList.toggle('open');
    });

    document.getElementById('btn-add-relawan').addEventListener('click', () => openRelawanFormModal(null));
    document.getElementById('relawan-search').addEventListener('input', renderRelawanTable);
    document.getElementById('relawan-filter-wilayah').addEventListener('change', renderRelawanTable);

    document.getElementById('riwayat-search').addEventListener('input', renderRiwayatTable);
    document.getElementById('riwayat-filter-category').addEventListener('change', renderRiwayatTable);
    document.getElementById('rule-filter-category').addEventListener('change', renderRulesTable);

    document.getElementById('modal-close-btn').addEventListener('click', closeModal);
    document.getElementById('modal-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'modal-backdrop') closeModal();
    });

    document.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
    });

    document.getElementById('penilaian-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const relawanId = document.getElementById('eval-relawan').value;
      const kegiatan = document.getElementById('eval-kegiatan').value;
      const catatanKoordinator = document.getElementById('eval-catatan').value;

      try {
        const res = await api('/api/evaluasi', {
          method: 'POST',
          body: JSON.stringify({
            relawanId,
            kegiatan,
            catatanKoordinator,
            inputs: state.penilaianInputs
          })
        });
        state.selectedEval = res.item;
        showToast('Evaluasi berhasil dihitung dan disimpan.');
        switchView('hasil');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // Global delegated clicks for dynamic table buttons & data-goto
    document.body.addEventListener('click', async (e) => {
      const gotoBtn = e.target.closest('[data-goto]');
      if (gotoBtn) {
        switchView(gotoBtn.dataset.goto);
        return;
      }

      const viewEvalBtn = e.target.closest('[data-view-eval]');
      if (viewEvalBtn) {
        openEvaluationDetail(viewEvalBtn.dataset.viewEval);
        return;
      }

      const evalRelBtn = e.target.closest('[data-eval-relawan]');
      if (evalRelBtn) {
        goToEvaluateRelawan(evalRelBtn.dataset.evalRelawan);
        return;
      }

      const detailRelBtn = e.target.closest('[data-detail-relawan]');
      if (detailRelBtn) {
        const rel = state.relawan.find((r) => r.id === detailRelBtn.dataset.detailRelawan);
        if (rel) openRelawanDetailModal(rel);
        return;
      }

      const editRelBtn = e.target.closest('[data-edit-relawan]');
      if (editRelBtn) {
        const rel = state.relawan.find((r) => r.id === editRelBtn.dataset.editRelawan);
        if (rel) openRelawanFormModal(rel);
        return;
      }

      const delRelBtn = e.target.closest('[data-delete-relawan]');
      if (delRelBtn) {
        const id = delRelBtn.dataset.deleteRelawan;
        if (!confirm(`Hapus data relawan ${id} beserta riwayat evaluasinya?`)) return;
        try {
          await api(`/api/relawan/${encodeURIComponent(id)}`, { method: 'DELETE' });
          showToast('Data relawan berhasil dihapus.');
          loadRelawan();
        } catch (err) {
          showToast(err.message, 'error');
        }
        return;
      }

      const delEvalBtn = e.target.closest('[data-delete-eval]');
      if (delEvalBtn) {
        const id = delEvalBtn.dataset.deleteEval;
        if (!confirm(`Hapus riwayat evaluasi ${id}?`)) return;
        try {
          await api(`/api/evaluasi/${encodeURIComponent(id)}`, { method: 'DELETE' });
          if (state.selectedEval && state.selectedEval.id === id) {
            state.selectedEval = null;
          }
          showToast('Riwayat evaluasi dihapus.');
          loadRiwayat();
        } catch (err) {
          showToast(err.message, 'error');
        }
      }
    });
  }

  async function init() {
    bindEvents();
    try {
      const me = await api('/api/me');
      if (me.authenticated && me.user) {
        showApp(me.user);
        switchView('dashboard');
        return;
      }
    } catch (_e) {}
    showLogin();
  }

  init();
})();
