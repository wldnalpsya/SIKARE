# SIKARE — Sistem Informasi Kesiapan dan Analisis Relawan

**Judul Aplikasi:** Aplikasi Evaluasi Kesiapan Relawan dalam Kegiatan Sosial Menggunakan Metode Fuzzy Sugeno (Studi Wilayah Provinsi Lampung).

Dibangun untuk memenuhi Proyek Ujian Akhir Semester (UAS) Mata Kuliah **Sistem Pakar (COM620305)** — Program Studi S1 Sistem Informasi, Universitas Lampung.

---

## 1. Fitur Utama Website
1. **Login Admin / Koordinator**: Autentikasi berbasis sesi untuk koordinator kegiatan sosial.
   - Akun Demo: `admin` / `sikare2026` (atau `koordinator` / `lampung123`)
2. **Dashboard**: Ringkasan jumlah relawan, total evaluasi, distribusi kategori kesiapan (*Belum Siap*, *Cukup Siap*, *Siap*), sebaran wilayah kabupaten/kota Lampung, dan evaluasi terbaru.
3. **Data Relawan**: Manajemen CRUD (Tambah, Edit, Lihat Detail, Hapus, Cari, Filter Wilayah Lampung).
4. **Penilaian Fuzzy Sugeno (Real-Time)**:
   - Input nilai crisp 4 kriteria: **Kompetensi** (0–100 poin), **Pengalaman** (0–24 bulan), **Ketersediaan Waktu** (0–40 jam/minggu), dan **Komitmen** (0–100 poin).
   - Menampilkan derajat keanggotaan hasil **Fuzzifikasi ($\mu$)**, **Aturan yang Terpicu (*Fired Rules* & $\alpha$-predikat)**, perhitungan **Weighted Average**, skor akhir crisp, kategori kesiapan, rekomendasi tugas, dan **grafik kurva fungsi keanggotaan interaktif**.
5. **Hasil & Riwayat Evaluasi**: Arsip penilaian sebelumnya lengkap dengan rincian perhitungan dan tombol **Cetak Laporan**.
6. **Informasi Sugeno & Uji Validasi**: Dokumentasi persamaan matematis $\mu(x)$, 81 aturan `IF–THEN`, serta pengujian otomatis **10 skenario uji** (termasuk **2 Kasus Uji Manual** dengan galat `< 1%`).

---

## 2. Cara Menjalankan Aplikasi

Aplikasi ini tidak memerlukan instalasi dependensi eksternal (`node_modules`) dan berjalan langsung dengan **Node.js**.

```bash
# Masuk ke direktori proyek
cd C:\Users\wildan\.gemini\antigravity\scratch\sikare

# Jalankan pengujian unit & validasi 10 skenario
node tests/sugeno.test.js

# Jalankan server web SIKARE
node server.js
```

Buka browser dan akses:
`http://localhost:3000`

---

## 3. Struktur Berkas

- `server.js` — Server HTTP Node.js dan REST API (Auth, Dashboard, Relawan, Evaluasi, Sugeno Info/Validasi).
- `src/fuzzySugeno.js` — Mesin inferensi Fuzzy Sugeno Orde-Nol (fuzzifikasi, 81 aturan `IF–THEN`, defuzzifikasi *Weighted Average*, dan 10 skenario validasi).
- `src/store.js` — Penyimpanan data persisten JSON (`data/db.json`) beserta data awal relawan wilayah Lampung.
- `public/index.html`, `public/styles.css`, `public/app.js` — Antarmuka web responsif beserta visualisasi SVG kurva keanggotaan dan grafik distribusi.
- `tests/sugeno.test.js` — Pengujian otomatis validitas matematis Fuzzy Sugeno dan integrasi API.
