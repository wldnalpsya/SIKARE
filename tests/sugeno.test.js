const assert = require('assert');
const {
  VARIABLES,
  RULE_BASE,
  evaluateSugeno,
  runValidationSuite
} = require('../src/fuzzySugeno');
const { createServer } = require('../server');

async function runTests() {
  console.log('=== Pengujian Unit & Integrasi SIKARE (Fuzzy Sugeno) ===');

  // 1. Kelengkapan Basis Aturan (3^4 = 81)
  assert.strictEqual(VARIABLES.length, 4, 'Harus ada 4 variabel input');
  assert.strictEqual(RULE_BASE.length, 81, 'Basis aturan harus lengkap 81 kombinasi IF-THEN');
  console.log('[PASS] Basis aturan lengkap 81 aturan IF-THEN.');

  // 2. Uji tidak ada dead-zone di seluruh semesta pembicaraan
  let gridChecks = 0;
  for (let k = 0; k <= 100; k += 20) {
    for (let p = 0; p <= 24; p += 6) {
      for (let w = 0; w <= 40; w += 8) {
        for (let km = 0; km <= 100; km += 20) {
          const res = evaluateSugeno({ kompetensi: k, pengalaman: p, waktu: w, komitmen: km });
          assert.ok(res.firedRules.length >= 1, `Dead zone pada (${k},${p},${w},${km})`);
          assert.ok(res.sumAlpha > 0, `sumAlpha <= 0 pada (${k},${p},${w},${km})`);
          gridChecks++;
        }
      }
    }
  }
  console.log(`[PASS] Bebas dead-zone pada ${gridChecks} titik grid 4D.`);

  // 3. Validasi 10 Skenario (termasuk 2 Kasus Manual UAS)
  const validation = runValidationSuite();
  assert.strictEqual(validation.length, 10, 'Harus terdapat 10 skenario uji');
  for (const sc of validation) {
    assert.strictEqual(
      sc.passed,
      true,
      `Skenario ${sc.code} gagal: expected ${sc.expectedScore} (${sc.expectedCategory}), actual ${sc.actualScore} (${sc.actualCategory}), err=${sc.errorPct}%`
    );
  }
  console.log('[PASS] Seluruh 10 skenario pengujian (termasuk 2 kasus uji manual) lolos dengan galat < 1%.');

  // 4. Uji validasi batas input
  assert.throws(
    () => evaluateSugeno({ kompetensi: 120, pengalaman: 10, waktu: 10, komitmen: 50 }),
    /rentang/i
  );
  console.log('[PASS] Validasi rentang input menolak nilai di luar semesta pembicaraan.');

  // 5. Uji Integrasi HTTP Server & API
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    // Cek akses tanpa login ditolak
    const unauth = await fetch(`${baseUrl}/api/dashboard`);
    assert.strictEqual(unauth.status, 401);

    // Login admin
    const loginRes = await fetch(`${baseUrl}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'sikare2026' })
    });
    assert.strictEqual(loginRes.status, 200);
    const loginData = await loginRes.json();
    assert.ok(loginData.token, 'Token login harus tersedia');
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${loginData.token}`
    };

    // Cek dashboard
    const dashRes = await fetch(`${baseUrl}/api/dashboard`, { headers: authHeaders });
    assert.strictEqual(dashRes.status, 200);
    const dash = await dashRes.json();
    assert.ok(dash.totalRelawan >= 8);

    // Cek CRUD Relawan (Create -> Read -> Update -> Evaluate -> Delete)
    const createRel = await fetch(`${baseUrl}/api/relawan`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        nama: 'Relawan Uji Integrasi',
        wilayah: 'Bandar Lampung',
        keahlian: 'Logistik Lapangan',
        telepon: '0812-0000-0001',
        catatan: 'Data uji otomatis'
      })
    });
    assert.strictEqual(createRel.status, 201);
    const createdRel = (await createRel.json()).item;

    const updateRel = await fetch(`${baseUrl}/api/relawan/${createdRel.id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        nama: 'Relawan Uji Integrasi Edited',
        wilayah: 'Kota Metro',
        keahlian: 'Medis & Posko',
        telepon: '0812-0000-0002',
        catatan: 'Diperbarui'
      })
    });
    assert.strictEqual(updateRel.status, 200);

    // Buat Evaluasi Kasus Manual #1
    const evalRes = await fetch(`${baseUrl}/api/evaluasi`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        relawanId: createdRel.id,
        kegiatan: 'Uji Integrasi Kegiatan Sosial',
        inputs: { kompetensi: 70, pengalaman: 12, waktu: 26, komitmen: 75 },
        catatanKoordinator: 'Test integrasi'
      })
    });
    assert.strictEqual(evalRes.status, 201);
    const evalItem = (await evalRes.json()).item;
    assert.strictEqual(evalItem.result.crispScore, 73.27);
    assert.strictEqual(evalItem.result.category, 'Cukup Siap');

    // Bersihkan data uji agar db tetap bersih
    const delRel = await fetch(`${baseUrl}/api/relawan/${createdRel.id}`, {
      method: 'DELETE',
      headers: authHeaders
    });
    assert.strictEqual(delRel.status, 200);

    // Cek endpoint info & validation
    const valRes = await fetch(`${baseUrl}/api/sugeno/validation`, { headers: authHeaders });
    assert.strictEqual(valRes.status, 200);
    const valBody = await valRes.json();
    assert.strictEqual(valBody.passed, 10);

    console.log('[PASS] Seluruh endpoint API (Auth, Dashboard, Relawan CRUD, Evaluasi, Validasi) berjalan normal.');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  console.log('=== SEMUA PENGUJIAN BERHASIL ===');
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
