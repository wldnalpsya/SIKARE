const fs = require('fs');
const path = require('path');
const { evaluateSugeno } = require('./fuzzySugeno');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

function createSeedData() {
  const relawan = [
    {
      id: 'REL-001',
      nama: 'Ahmad Rizky Pratama',
      wilayah: 'Bandar Lampung',
      keahlian: 'Evakuasi & Tanggap Bencana',
      telepon: '0812-7201-4410',
      catatan: 'Aktif di komunitas relawan kemanusiaan Rajabasa sejak 2024.',
      createdAt: '2026-11-20T08:30:00.000Z'
    },
    {
      id: 'REL-002',
      nama: 'Siti Nurhaliza Putri',
      wilayah: 'Kota Metro',
      keahlian: 'Edukasi Anak & Literasi',
      telepon: '0852-6902-1182',
      catatan: 'Penggerak taman baca keliling dan pengajaran desa binaan.',
      createdAt: '2026-11-21T09:15:00.000Z'
    },
    {
      id: 'REL-003',
      nama: 'Bagus Saputra Wijaya',
      wilayah: 'Lampung Selatan',
      keahlian: 'Logistik & Distribusi Pangan',
      telepon: '0813-7910-5504',
      catatan: 'Memiliki kendaraan operasional untuk distribusi bantuan Kalianda.',
      createdAt: '2026-11-22T10:00:00.000Z'
    },
    {
      id: 'REL-004',
      nama: 'Dina Ayu Lestari',
      wilayah: 'Pringsewu',
      keahlian: 'Pertolongan Pertama & Kesehatan',
      telepon: '0821-8114-9032',
      catatan: 'Mahasiswa keperawatan tingkat akhir, berpengalaman posko sehat.',
      createdAt: '2026-11-23T14:20:00.000Z'
    },
    {
      id: 'REL-005',
      nama: 'M. Fajar Ramadhan',
      wilayah: 'Pesawaran',
      keahlian: 'Dokumentasi & Publikasi Sosial',
      telepon: '0896-3302-7741',
      catatan: 'Relawan baru, berminat membantu peliputan dan media sosial.',
      createdAt: '2026-11-24T11:10:00.000Z'
    },
    {
      id: 'REL-006',
      nama: 'Rina Oktaviani',
      wilayah: 'Lampung Tengah',
      keahlian: 'Pendampingan Lansia & Psikososial',
      telepon: '0853-8011-2290',
      catatan: 'Koordinator kelompok pemuda peduli lingkungan Gunung Sugih.',
      createdAt: '2026-11-25T16:40:00.000Z'
    },
    {
      id: 'REL-007',
      nama: 'Hendra Gunawan',
      wilayah: 'Tanggamus',
      keahlian: 'Dapur Umum & Sanitasi',
      telepon: '0812-9045-3112',
      catatan: 'Berpengalaman mengelola dapur umum kegiatan bakti sosial.',
      createdAt: '2026-11-26T07:50:00.000Z'
    },
    {
      id: 'REL-008',
      nama: 'Nadia Kusuma Wardani',
      wilayah: 'Bandar Lampung',
      keahlian: 'Administrasi Posko & Pendataan',
      telepon: '0878-9941-6620',
      catatan: 'Mahasiswi Sistem Informasi, terbiasa mengelola pendataan lapangan.',
      createdAt: '2026-11-27T13:05:00.000Z'
    }
  ];

  const seedEvaluations = [
    {
      id: 'EV-001',
      relawanId: 'REL-001',
      kegiatan: 'Bakti Sosial & Mitigasi Banjir Pesisir Teluk Betung',
      inputs: { kompetensi: 88, pengalaman: 16, waktu: 32, komitmen: 92 },
      catatanKoordinator: 'Siap ditugaskan sebagai koordinator tim lapangan.',
      createdAt: '2026-11-28T09:00:00.000Z'
    },
    {
      id: 'EV-002',
      relawanId: 'REL-004',
      kegiatan: 'Layanan Kesehatan Gratis Desa Binaan Pringsewu',
      inputs: { kompetensi: 75, pengalaman: 18, waktu: 26, komitmen: 80 },
      catatanKoordinator: 'Memenuhi kualifikasi tim kesehatan utama.',
      createdAt: '2026-11-29T10:30:00.000Z'
    },
    {
      id: 'EV-003',
      relawanId: 'REL-002',
      kegiatan: 'Kelas Inspirasi Anak Pesisir Lampung Selatan',
      inputs: { kompetensi: 70, pengalaman: 12, waktu: 26, komitmen: 75 },
      catatanKoordinator: 'Mendekati siap; cocok menjadi pendamping kelas literasi.',
      createdAt: '2026-11-30T14:15:00.000Z'
    },
    {
      id: 'EV-004',
      relawanId: 'REL-008',
      kegiatan: 'Posko Bantuan Logistik Lampung Tengah',
      inputs: { kompetensi: 70, pengalaman: 12, waktu: 20, komitmen: 75 },
      catatanKoordinator: 'Tepat ditempatkan di bagian administrasi dan pendataan posko.',
      createdAt: '2026-12-01T11:45:00.000Z'
    },
    {
      id: 'EV-005',
      relawanId: 'REL-005',
      kegiatan: 'Kampanye Kebersihan Pantai Mutun Pesawaran',
      inputs: { kompetensi: 40, pengalaman: 4, waktu: 12, komitmen: 45 },
      catatanKoordinator: 'Perlu pembekalan dasar kerelawanan terlebih dahulu.',
      createdAt: '2026-12-02T15:20:00.000Z'
    },
    {
      id: 'EV-006',
      relawanId: 'REL-003',
      kegiatan: 'Distribusi Sembako Wilayah Kalianda',
      inputs: { kompetensi: 55, pengalaman: 12, waktu: 20, komitmen: 60 },
      catatanKoordinator: 'Siap membantu sebagai tim pendukung distribusi logistik.',
      createdAt: '2026-12-03T08:40:00.000Z'
    }
  ];

  const evaluasi = seedEvaluations.map((ev) => {
    const rel = relawan.find((r) => r.id === ev.relawanId);
    const result = evaluateSugeno(ev.inputs);
    return {
      ...ev,
      relawanNama: rel ? rel.nama : 'Relawan',
      relawanWilayah: rel ? rel.wilayah : 'Lampung',
      result
    };
  });

  return { relawan, evaluasi };
}

function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const initial = createSeedData();
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.relawan) || !Array.isArray(parsed.evaluasi)) {
      throw new Error('Invalid DB structure');
    }
    return parsed;
  } catch (_err) {
    const fallback = createSeedData();
    fs.writeFileSync(DB_PATH, JSON.stringify(fallback, null, 2), 'utf8');
    return fallback;
  }
}

function readDb() {
  return ensureDb();
}

function writeDb(data) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf8');
}

function nextId(items, prefix) {
  let maxNum = 0;
  for (const item of items) {
    const m = String(item.id || '').match(/\d+$/);
    if (m) {
      const n = parseInt(m[0], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
}

module.exports = {
  readDb,
  writeDb,
  nextId,
  DB_PATH
};
