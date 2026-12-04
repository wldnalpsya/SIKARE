/**
 * SIKARE - Mesin Inferensi Fuzzy Sugeno Orde-Nol
 * Aplikasi Evaluasi Kesiapan Relawan dalam Kegiatan Sosial (Wilayah Lampung)
 *
 * Dapat dijalankan di Node.js (server & unit test) maupun langsung di browser.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FuzzySugeno = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /**
   * Fungsi keanggotaan Bahu Kiri (Left Shoulder): bernilai 1 pada x <= c, turun linier ke 0 pada c..d
   */
  function leftShoulder(x, _a, _b, c, d) {
    if (x <= c) return 1;
    if (x >= d) return 0;
    return (d - x) / (d - c);
  }

  /**
   * Fungsi keanggotaan Segitiga (Triangular): naik linier a..b, puncak 1 di b, turun linier b..c
   */
  function triangle(x, a, b, c) {
    if (x <= a || x >= c) return 0;
    if (x === b) return 1;
    if (x < b) return (x - a) / (b - a);
    return (c - x) / (c - b);
  }

  /**
   * Fungsi keanggotaan Bahu Kanan (Right Shoulder): bernilai 0 pada x <= a, naik linier ke 1 pada a..b
   */
  function rightShoulder(x, a, b, _c, _d) {
    if (x <= a) return 0;
    if (x >= b) return 1;
    return (x - a) / (b - a);
  }

  function roundTo(val, digits) {
    const factor = Math.pow(10, digits);
    return Math.round((val + Number.EPSILON) * factor) / factor;
  }

  /**
   * Definisi 4 Variabel Input Sistem Fuzzy Sugeno
   */
  const VARIABLES = [
    {
      key: 'kompetensi',
      label: 'Kompetensi',
      unit: 'poin',
      min: 0,
      max: 100,
      step: 1,
      description: 'Kemampuan teknis, komunikasi lapangan, serta kesiapan keterampilan dasar relawan.',
      sets: [
        {
          key: 'rendah',
          label: 'Rendah',
          weight: 1,
          shape: 'bahu_kiri',
          shapeLabel: 'Bahu Kiri',
          params: [0, 0, 30, 50],
          color: '#DC2626',
          formulaText: 'μ(x) = 1 [x ≤ 30]; (50 - x)/20 [30 < x < 50]; 0 [x ≥ 50]'
        },
        {
          key: 'sedang',
          label: 'Sedang',
          weight: 2,
          shape: 'segitiga',
          shapeLabel: 'Segitiga',
          params: [30, 55, 80],
          color: '#D97706',
          formulaText: 'μ(x) = 0 [x ≤ 30 atau x ≥ 80]; (x - 30)/25 [30 < x ≤ 55]; (80 - x)/25 [55 < x < 80]'
        },
        {
          key: 'tinggi',
          label: 'Tinggi',
          weight: 3,
          shape: 'bahu_kanan',
          shapeLabel: 'Bahu Kanan',
          params: [60, 80, 100, 100],
          color: '#15803D',
          formulaText: 'μ(x) = 0 [x ≤ 60]; (x - 60)/20 [60 < x < 80]; 1 [x ≥ 80]'
        }
      ]
    },
    {
      key: 'pengalaman',
      label: 'Pengalaman',
      unit: 'bulan',
      min: 0,
      max: 24,
      step: 1,
      description: 'Lama keterlibatan aktif relawan pada kegiatan sosial, kebencanaan, atau pengabdian masyarakat.',
      sets: [
        {
          key: 'kurang',
          label: 'Kurang',
          weight: 1,
          shape: 'bahu_kiri',
          shapeLabel: 'Bahu Kiri',
          params: [0, 0, 4, 10],
          color: '#DC2626',
          formulaText: 'μ(x) = 1 [x ≤ 4]; (10 - x)/6 [4 < x < 10]; 0 [x ≥ 10]'
        },
        {
          key: 'cukup',
          label: 'Cukup',
          weight: 2,
          shape: 'segitiga',
          shapeLabel: 'Segitiga',
          params: [4, 12, 18],
          color: '#D97706',
          formulaText: 'μ(x) = 0 [x ≤ 4 atau x ≥ 18]; (x - 4)/8 [4 < x ≤ 12]; (18 - x)/6 [12 < x < 18]'
        },
        {
          key: 'baik',
          label: 'Baik',
          weight: 3,
          shape: 'bahu_kanan',
          shapeLabel: 'Bahu Kanan',
          params: [14, 18, 24, 24],
          color: '#15803D',
          formulaText: 'μ(x) = 0 [x ≤ 14]; (x - 14)/4 [14 < x < 18]; 1 [x ≥ 18]'
        }
      ]
    },
    {
      key: 'waktu',
      label: 'Ketersediaan Waktu',
      unit: 'jam/minggu',
      min: 0,
      max: 40,
      step: 1,
      description: 'Alokasi waktu luang per minggu yang dapat didedikasikan untuk persiapan hingga pelaksanaan kegiatan.',
      sets: [
        {
          key: 'rendah',
          label: 'Rendah',
          weight: 1,
          shape: 'bahu_kiri',
          shapeLabel: 'Bahu Kiri',
          params: [0, 0, 8, 16],
          color: '#DC2626',
          formulaText: 'μ(x) = 1 [x ≤ 8]; (16 - x)/8 [8 < x < 16]; 0 [x ≥ 16]'
        },
        {
          key: 'sedang',
          label: 'Sedang',
          weight: 2,
          shape: 'segitiga',
          shapeLabel: 'Segitiga',
          params: [10, 20, 30],
          color: '#D97706',
          formulaText: 'μ(x) = 0 [x ≤ 10 atau x ≥ 30]; (x - 10)/10 [10 < x ≤ 20]; (30 - x)/10 [20 < x < 30]'
        },
        {
          key: 'tinggi',
          label: 'Tinggi',
          weight: 3,
          shape: 'bahu_kanan',
          shapeLabel: 'Bahu Kanan',
          params: [24, 32, 40, 40],
          color: '#15803D',
          formulaText: 'μ(x) = 0 [x ≤ 24]; (x - 24)/8 [24 < x < 32]; 1 [x ≥ 32]'
        }
      ]
    },
    {
      key: 'komitmen',
      label: 'Komitmen',
      unit: 'poin',
      min: 0,
      max: 100,
      step: 1,
      description: 'Tingkat kedisiplinan, tanggung jawab, serta kesungguhan relawan menuntaskan tugas sosial.',
      sets: [
        {
          key: 'rendah',
          label: 'Rendah',
          weight: 1,
          shape: 'bahu_kiri',
          shapeLabel: 'Bahu Kiri',
          params: [0, 0, 35, 55],
          color: '#DC2626',
          formulaText: 'μ(x) = 1 [x ≤ 35]; (55 - x)/20 [35 < x < 55]; 0 [x ≥ 55]'
        },
        {
          key: 'sedang',
          label: 'Sedang',
          weight: 2,
          shape: 'segitiga',
          shapeLabel: 'Segitiga',
          params: [35, 60, 85],
          color: '#D97706',
          formulaText: 'μ(x) = 0 [x ≤ 35 atau x ≥ 85]; (x - 35)/25 [35 < x ≤ 60]; (85 - x)/25 [60 < x < 85]'
        },
        {
          key: 'tinggi',
          label: 'Tinggi',
          weight: 3,
          shape: 'bahu_kanan',
          shapeLabel: 'Bahu Kanan',
          params: [65, 85, 100, 100],
          color: '#15803D',
          formulaText: 'μ(x) = 0 [x ≤ 65]; (x - 65)/20 [65 < x < 85]; 1 [x ≥ 85]'
        }
      ]
    }
  ];

  const CONSEQUENTS = {
    'Belum Siap': { label: 'Belum Siap', z: 30, color: '#DC2626' },
    'Cukup Siap': { label: 'Cukup Siap', z: 60, color: '#D97706' },
    'Siap': { label: 'Siap', z: 90, color: '#15803D' }
  };

  function evalSetMembership(setDef, x) {
    const p = setDef.params;
    if (setDef.shape === 'bahu_kiri') return leftShoulder(x, p[0], p[1], p[2], p[3]);
    if (setDef.shape === 'segitiga') return triangle(x, p[0], p[1], p[2]);
    if (setDef.shape === 'bahu_kanan') return rightShoulder(x, p[0], p[1], p[2], p[3]);
    return 0;
  }

  /**
   * Membangun basis aturan lengkap 3^4 = 81 aturan IF-THEN berdasarkan logika pakar koordinator:
   * - Belum Siap (z=30): Total bobot <= 6, ATAU (Kompetensi = Rendah DAN Komitmen = Rendah)
   * - Siap (z=90): Total bobot >= 10 DAN tidak ada kriteria bernilai Rendah/Kurang (weight === 1)
   * - Cukup Siap (z=60): Kondisi transisi/moderat lainnya
   */
  function buildRuleBase() {
    const [vKomp, vPeng, vWaktu, vKomit] = VARIABLES;
    const rules = [];
    let counter = 1;

    for (const sKomp of vKomp.sets) {
      for (const sPeng of vPeng.sets) {
        for (const sWaktu of vWaktu.sets) {
          for (const sKomit of vKomit.sets) {
            const totalWeight = sKomp.weight + sPeng.weight + sWaktu.weight + sKomit.weight;
            const hasLow =
              sKomp.weight === 1 || sPeng.weight === 1 || sWaktu.weight === 1 || sKomit.weight === 1;

            let outputCategory = 'Cukup Siap';
            if (totalWeight <= 6 || (sKomp.weight === 1 && sKomit.weight === 1)) {
              outputCategory = 'Belum Siap';
            } else if (totalWeight >= 10 && !hasLow) {
              outputCategory = 'Siap';
            }

            const z = CONSEQUENTS[outputCategory].z;
            rules.push({
              id: `R${counter++}`,
              conditions: {
                kompetensi: sKomp.key,
                pengalaman: sPeng.key,
                waktu: sWaktu.key,
                komitmen: sKomit.key
              },
              labels: {
                kompetensi: sKomp.label,
                pengalaman: sPeng.label,
                waktu: sWaktu.label,
                komitmen: sKomit.label
              },
              outputCategory,
              z,
              ruleText:
                `IF Kompetensi ${sKomp.label} AND Pengalaman ${sPeng.label} ` +
                `AND Ketersediaan Waktu ${sWaktu.label} AND Komitmen ${sKomit.label} ` +
                `THEN Kesiapan = ${outputCategory} (z = ${z})`
            });
          }
        }
      }
    }
    return rules;
  }

  const RULE_BASE = buildRuleBase();

  function validateInputs(rawInputs) {
    const normalized = {};
    for (const v of VARIABLES) {
      const val = Number(rawInputs[v.key]);
      if (!Number.isFinite(val)) {
        throw new Error(`Nilai ${v.label} harus berupa angka yang valid.`);
      }
      if (val < v.min || val > v.max) {
        throw new Error(`Nilai ${v.label} harus berada pada rentang ${v.min}–${v.max} ${v.unit}.`);
      }
      normalized[v.key] = val;
    }
    return normalized;
  }

  /**
   * Tahap 1: Fuzzifikasi nilai crisp ke derajat keanggotaan setiap himpunan fuzzy
   */
  function fuzzify(inputs) {
    const result = {};
    for (const v of VARIABLES) {
      const x = inputs[v.key];
      const sets = {};
      for (const s of v.sets) {
        const mu = evalSetMembership(s, x);
        sets[s.key] = {
          key: s.key,
          label: s.label,
          mu: roundTo(mu, 4),
          rawMu: mu
        };
      }
      result[v.key] = {
        value: x,
        label: v.label,
        unit: v.unit,
        sets
      };
    }
    return result;
  }

  function classifyScore(score) {
    if (score < 45) return 'Belum Siap';
    if (score < 75) return 'Cukup Siap';
    return 'Siap';
  }

  function buildRecommendation(category, inputs) {
    const weakAreas = [];
    if (inputs.kompetensi < 55) weakAreas.push('kompetensi teknis/lapangan');
    if (inputs.pengalaman < 10) weakAreas.push('pengalaman kegiatan sosial');
    if (inputs.waktu < 18) weakAreas.push('ketersediaan waktu');
    if (inputs.komitmen < 60) weakAreas.push('komitmen penugasan');

    if (category === 'Siap') {
      return {
        headline: 'Direkomendasikan Langsung untuk Tugas Inti Lapangan',
        detail:
          'Relawan memiliki profil kesiapan tinggi dan seimbang di seluruh kriteria. ' +
          'Dapat ditempatkan sebagai koordinator lapangan, tim respons cepat, atau pendamping utama program sosial di Lampung.'
      };
    }
    if (category === 'Cukup Siap') {
      const focusText = weakAreas.length
        ? ` Perlu penguatan pada aspek ${weakAreas.join(' dan ')}.`
        : ' Disarankan pendampingan singkat sebelum turun ke tugas berisiko tinggi.';
      return {
        headline: 'Direkomendasikan sebagai Tim Pendukung / Tugas Terbimbing',
        detail:
          'Relawan cukup siap berpartisipasi dalam kegiatan sosial dengan peran logistik, administrasi posko, ' +
          'atau pendampingan bersama relawan senior.' + focusText
      };
    }
    const needText = weakAreas.length
      ? ` Prioritaskan pembekalan pada ${weakAreas.join(', ')}.`
      : ' Perlu pembekalan dan penyesuaian jadwal terlebih dahulu.';
    return {
      headline: 'Belum Direkomendasikan untuk Penugasan Lapangan',
      detail:
        'Relawan sebaiknya mengikuti sesi orientasi, pelatihan dasar kerelawanan, atau dikelompokkan dalam program persiapan internal terlebih dahulu.' +
        needText
    };
  }

  /**
   * Menjalankan keseluruhan siklus Fuzzy Sugeno Orde-Nol:
   * Input Crisp -> Fuzzifikasi -> Evaluasi Inferensi (MIN) -> Defuzzifikasi (Weighted Average) -> Output
   */
  function evaluateSugeno(rawInputs) {
    const inputs = validateInputs(rawInputs);
    const fuzzification = fuzzify(inputs);

    const firedRules = [];
    let sumAlpha = 0;
    let sumAlphaZ = 0;

    for (const rule of RULE_BASE) {
      const muKomp = fuzzification.kompetensi.sets[rule.conditions.kompetensi].rawMu;
      const muPeng = fuzzification.pengalaman.sets[rule.conditions.pengalaman].rawMu;
      const muWaktu = fuzzification.waktu.sets[rule.conditions.waktu].rawMu;
      const muKomit = fuzzification.komitmen.sets[rule.conditions.komitmen].rawMu;

      const alpha = Math.min(muKomp, muPeng, muWaktu, muKomit);
      if (alpha > 0) {
        const weightedZ = alpha * rule.z;
        sumAlpha += alpha;
        sumAlphaZ += weightedZ;
        firedRules.push({
          id: rule.id,
          ruleText: rule.ruleText,
          conditions: rule.labels,
          muValues: {
            kompetensi: roundTo(muKomp, 4),
            pengalaman: roundTo(muPeng, 4),
            waktu: roundTo(muWaktu, 4),
            komitmen: roundTo(muKomit, 4)
          },
          alpha: roundTo(alpha, 4),
          z: rule.z,
          outputCategory: rule.outputCategory,
          alphaZ: roundTo(weightedZ, 4)
        });
      }
    }

    const crispScore = sumAlpha > 0 ? sumAlphaZ / sumAlpha : 30;
    const roundedScore = roundTo(crispScore, 2);
    const category = classifyScore(roundedScore);
    const recommendation = buildRecommendation(category, inputs);

    return {
      inputs,
      fuzzification,
      firedRules,
      totalRulesChecked: RULE_BASE.length,
      sumAlpha: roundTo(sumAlpha, 4),
      sumAlphaZ: roundTo(sumAlphaZ, 4),
      crispScore: roundedScore,
      category,
      recommendation
    };
  }

  /**
   * 10 Skenario Data Uji Resmi (termasuk 2 kasus uji validasi manual) untuk UAS Sistem Pakar
   */
  const VALIDATION_SCENARIOS = [
    {
      code: 'UJI-01',
      name: 'Ekstrem Bawah (Semua Minimum)',
      isManualCase: false,
      inputs: { kompetensi: 10, pengalaman: 1, waktu: 4, komitmen: 20 },
      expectedCategory: 'Belum Siap',
      expectedScore: 30
    },
    {
      code: 'UJI-02',
      name: 'Kasus Manual 2 (Transisi Rendah–Sedang)',
      isManualCase: true,
      manualLabel: 'Kasus Uji Manual #2',
      inputs: { kompetensi: 40, pengalaman: 4, waktu: 12, komitmen: 45 },
      expectedCategory: 'Belum Siap',
      expectedScore: 32.4
    },
    {
      code: 'UJI-03',
      name: 'Kompetensi Tinggi tapi Komitmen & Waktu Sangat Rendah',
      isManualCase: false,
      inputs: { kompetensi: 85, pengalaman: 12, waktu: 6, komitmen: 30 },
      expectedCategory: 'Cukup Siap',
      expectedScore: 60
    },
    {
      code: 'UJI-04',
      name: 'Relawan Pemula dengan Komitmen Tinggi',
      isManualCase: false,
      inputs: { kompetensi: 55, pengalaman: 3, waktu: 20, komitmen: 90 },
      expectedCategory: 'Cukup Siap',
      expectedScore: 60
    },
    {
      code: 'UJI-05',
      name: 'Kondisi Normal Menengah (Semua Puncak Tengah)',
      isManualCase: false,
      inputs: { kompetensi: 55, pengalaman: 12, waktu: 20, komitmen: 60 },
      expectedCategory: 'Cukup Siap',
      expectedScore: 60
    },
    {
      code: 'UJI-06',
      name: 'Transisi Sedang–Tinggi pada Kompetensi & Komitmen',
      isManualCase: false,
      inputs: { kompetensi: 70, pengalaman: 12, waktu: 20, komitmen: 75 },
      expectedCategory: 'Cukup Siap',
      expectedScore: 68.82
    },
    {
      code: 'UJI-07',
      name: 'Kasus Manual 1 (Transisi Mendekati Siap)',
      isManualCase: true,
      manualLabel: 'Kasus Uji Manual #1',
      inputs: { kompetensi: 70, pengalaman: 12, waktu: 26, komitmen: 75 },
      expectedCategory: 'Cukup Siap',
      expectedScore: 73.27
    },
    {
      code: 'UJI-08',
      name: 'Siap dengan Pengalaman Baik & Waktu Memadai',
      isManualCase: false,
      inputs: { kompetensi: 75, pengalaman: 18, waktu: 26, komitmen: 80 },
      expectedCategory: 'Siap',
      expectedScore: 86.76
    },
    {
      code: 'UJI-09',
      name: 'Siap Optimal (Kompetensi & Komitmen Tinggi)',
      isManualCase: false,
      inputs: { kompetensi: 88, pengalaman: 16, waktu: 32, komitmen: 92 },
      expectedCategory: 'Siap',
      expectedScore: 90
    },
    {
      code: 'UJI-10',
      name: 'Ekstrem Atas (Semua Maksimum)',
      isManualCase: false,
      inputs: { kompetensi: 100, pengalaman: 24, waktu: 40, komitmen: 100 },
      expectedCategory: 'Siap',
      expectedScore: 90
    }
  ];

  function runValidationSuite() {
    return VALIDATION_SCENARIOS.map((sc) => {
      const res = evaluateSugeno(sc.inputs);
      const errorPct = sc.expectedScore > 0
        ? roundTo((Math.abs(res.crispScore - sc.expectedScore) / sc.expectedScore) * 100, 4)
        : 0;
      const passed = res.category === sc.expectedCategory && errorPct < 1;
      return {
        ...sc,
        actualScore: res.crispScore,
        actualCategory: res.category,
        firedCount: res.firedRules.length,
        sumAlpha: res.sumAlpha,
        sumAlphaZ: res.sumAlphaZ,
        errorPct,
        passed,
        detail: res
      };
    });
  }

  return {
    VARIABLES,
    CONSEQUENTS,
    RULE_BASE,
    VALIDATION_SCENARIOS,
    evalSetMembership,
    fuzzify,
    evaluateSugeno,
    runValidationSuite,
    classifyScore
  };
}));
