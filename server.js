const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const {
  VARIABLES,
  CONSEQUENTS,
  RULE_BASE,
  evaluateSugeno,
  runValidationSuite
} = require('./src/fuzzySugeno');
const { readDb, writeDb, nextId } = require('./src/store');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

// Kredensial Admin Default untuk Demo UAS SIKARE
const ADMIN_USERS = {
  admin: {
    username: 'admin',
    passwordHash: hashPassword('sikare2026'),
    name: 'Koordinator Relawan Lampung',
    role: 'Administrator'
  },
  koordinator: {
    username: 'koordinator',
    passwordHash: hashPassword('lampung123'),
    name: 'Koordinator Wilayah Bandar Lampung',
    role: 'Koordinator Lapangan'
  }
};

// Sesi aktif disimpan di memori server
const sessions = new Map();

function hashPassword(pwd) {
  return crypto.createHash('sha256').update(String(pwd)).digest('hex');
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const key = part.slice(0, idx).trim();
      const val = decodeURIComponent(part.slice(idx + 1).trim());
      out[key] = val;
    }
  });
  return out;
}

function getSessionUser(req) {
  const authHeader = req.headers.authorization || '';
  let token = '';
  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req);
    token = cookies.sikare_token || '';
  }
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    sessions.delete(token);
    return null;
  }
  return { token, ...session.user };
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Payload terlalu besar'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (_e) {
        reject(new Error('Format JSON tidak valid'));
      }
    });
    req.on('error', reject);
  });
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const map = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.ico': 'image/x-icon'
  };
  return map[ext] || 'application/octet-stream';
}

function serveStaticFile(res, filePath) {
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }
    res.writeHead(200, { 'Content-Type': getMimeType(filePath) });
    res.end(content);
  });
}

function requireAuth(req, res) {
  const user = getSessionUser(req);
  if (!user) {
    sendJson(res, 401, { error: 'Sesi tidak valid atau telah berakhir. Silakan login kembali.' });
    return null;
  }
  return user;
}

async function handleApi(req, res, urlObj) {
  const pathname = urlObj.pathname;
  const method = req.method.toUpperCase();

  // 1. Auth endpoints
  if (pathname === '/api/login' && method === 'POST') {
    const body = await readJsonBody(req);
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    const userRecord = ADMIN_USERS[username];
    if (!userRecord || userRecord.passwordHash !== hashPassword(password)) {
      return sendJson(res, 401, { error: 'Username atau kata sandi salah.' });
    }
    const token = crypto.randomBytes(24).toString('hex');
    const user = {
      username: userRecord.username,
      name: userRecord.name,
      role: userRecord.role
    };
    sessions.set(token, {
      user,
      expiresAt: Date.now() + 1000 * 60 * 60 * 12 // 12 jam
    });
    return sendJson(
      res,
      200,
      { token, user },
      { 'Set-Cookie': `sikare_token=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax` }
    );
  }

  if (pathname === '/api/logout' && method === 'POST') {
    const user = getSessionUser(req);
    if (user) sessions.delete(user.token);
    return sendJson(
      res,
      200,
      { ok: true },
      { 'Set-Cookie': 'sikare_token=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax' }
    );
  }

  if (pathname === '/api/me' && method === 'GET') {
    const user = getSessionUser(req);
    if (!user) return sendJson(res, 401, { authenticated: false });
    return sendJson(res, 200, {
      authenticated: true,
      user: { username: user.username, name: user.name, role: user.role }
    });
  }

  // Semua endpoint data di bawah ini wajib login admin
  const user = requireAuth(req, res);
  if (!user) return;

  // 2. Dashboard summary
  if (pathname === '/api/dashboard' && method === 'GET') {
    const db = readDb();
    const totalRelawan = db.relawan.length;
    const totalEvaluasi = db.evaluasi.length;

    const counts = { Siap: 0, 'Cukup Siap': 0, 'Belum Siap': 0 };
    let scoreSum = 0;

    // Status terbaru per relawan (berdasarkan evaluasi terakhir)
    const latestByRelawan = new Map();
    const sortedEval = [...db.evaluasi].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    for (const ev of sortedEval) {
      const cat = ev.result && ev.result.category;
      if (counts[cat] !== undefined) counts[cat] += 1;
      scoreSum += Number(ev.result?.crispScore || 0);
      if (!latestByRelawan.has(ev.relawanId)) {
        latestByRelawan.set(ev.relawanId, ev);
      }
    }

    const avgScore = totalEvaluasi > 0 ? Math.round((scoreSum / totalEvaluasi) * 100) / 100 : 0;
    const wilayahMap = {};
    for (const rel of db.relawan) {
      wilayahMap[rel.wilayah] = (wilayahMap[rel.wilayah] || 0) + 1;
    }

    return sendJson(res, 200, {
      totalRelawan,
      totalEvaluasi,
      evaluatedRelawanCount: latestByRelawan.size,
      avgScore,
      categoryCounts: counts,
      wilayahDistribution: wilayahMap,
      recentEvaluations: sortedEval.slice(0, 6)
    });
  }

  // 3. Relawan CRUD
  if (pathname === '/api/relawan' && method === 'GET') {
    const db = readDb();
    const latestByRelawan = new Map();
    const sortedEval = [...db.evaluasi].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    for (const ev of sortedEval) {
      if (!latestByRelawan.has(ev.relawanId)) {
        latestByRelawan.set(ev.relawanId, {
          id: ev.id,
          category: ev.result.category,
          crispScore: ev.result.crispScore,
          createdAt: ev.createdAt
        });
      }
    }
    const items = db.relawan.map((r) => ({
      ...r,
      lastEvaluation: latestByRelawan.get(r.id) || null
    }));
    return sendJson(res, 200, { items });
  }

  if (pathname === '/api/relawan' && method === 'POST') {
    const body = await readJsonBody(req);
    const nama = String(body.nama || '').trim();
    const wilayah = String(body.wilayah || '').trim();
    const keahlian = String(body.keahlian || '').trim();
    const telepon = String(body.telepon || '').trim();
    const catatan = String(body.catatan || '').trim();

    if (!nama || !wilayah || !keahlian) {
      return sendJson(res, 400, { error: 'Nama, wilayah Lampung, dan bidang keahlian wajib diisi.' });
    }

    const db = readDb();
    const item = {
      id: nextId(db.relawan, 'REL'),
      nama,
      wilayah,
      keahlian,
      telepon: telepon || '-',
      catatan: catatan || '-',
      createdAt: new Date().toISOString()
    };
    db.relawan.unshift(item);
    writeDb(db);
    return sendJson(res, 201, { item });
  }

  const relawanIdMatch = pathname.match(/^\/api\/relawan\/([^/]+)$/);
  if (relawanIdMatch) {
    const id = decodeURIComponent(relawanIdMatch[1]);
    const db = readDb();
    const idx = db.relawan.findIndex((r) => r.id === id);
    if (idx === -1) return sendJson(res, 404, { error: 'Data relawan tidak ditemukan.' });

    if (method === 'PUT') {
      const body = await readJsonBody(req);
      const nama = String(body.nama || '').trim();
      const wilayah = String(body.wilayah || '').trim();
      const keahlian = String(body.keahlian || '').trim();
      if (!nama || !wilayah || !keahlian) {
        return sendJson(res, 400, { error: 'Nama, wilayah, dan keahlian wajib diisi.' });
      }
      db.relawan[idx] = {
        ...db.relawan[idx],
        nama,
        wilayah,
        keahlian,
        telepon: String(body.telepon || '-').trim() || '-',
        catatan: String(body.catatan || '-').trim() || '-',
        updatedAt: new Date().toISOString()
      };
      // Sinkronkan nama & wilayah pada riwayat evaluasi
      for (const ev of db.evaluasi) {
        if (ev.relawanId === id) {
          ev.relawanNama = db.relawan[idx].nama;
          ev.relawanWilayah = db.relawan[idx].wilayah;
        }
      }
      writeDb(db);
      return sendJson(res, 200, { item: db.relawan[idx] });
    }

    if (method === 'DELETE') {
      const removed = db.relawan.splice(idx, 1)[0];
      db.evaluasi = db.evaluasi.filter((ev) => ev.relawanId !== id);
      writeDb(db);
      return sendJson(res, 200, { deleted: removed });
    }
  }

  // 4. Preview & Save Evaluasi Fuzzy Sugeno
  if (pathname === '/api/evaluasi/preview' && method === 'POST') {
    const body = await readJsonBody(req);
    try {
      const result = evaluateSugeno(body.inputs || body);
      return sendJson(res, 200, { result });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (pathname === '/api/evaluasi' && method === 'GET') {
    const db = readDb();
    const sorted = [...db.evaluasi].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    return sendJson(res, 200, { items: sorted });
  }

  if (pathname === '/api/evaluasi' && method === 'POST') {
    const body = await readJsonBody(req);
    const db = readDb();
    const relawan = db.relawan.find((r) => r.id === body.relawanId);
    if (!relawan) {
      return sendJson(res, 400, { error: 'Silakan pilih relawan yang valid terlebih dahulu.' });
    }
    const kegiatan = String(body.kegiatan || '').trim();
    if (!kegiatan) {
      return sendJson(res, 400, { error: 'Nama kegiatan sosial wajib diisi.' });
    }

    let result;
    try {
      result = evaluateSugeno(body.inputs || {});
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }

    const item = {
      id: nextId(db.evaluasi, 'EV'),
      relawanId: relawan.id,
      relawanNama: relawan.nama,
      relawanWilayah: relawan.wilayah,
      kegiatan,
      inputs: result.inputs,
      catatanKoordinator: String(body.catatanKoordinator || '').trim() || '-',
      evaluatedBy: user.name,
      createdAt: new Date().toISOString(),
      result
    };

    db.evaluasi.unshift(item);
    writeDb(db);
    return sendJson(res, 201, { item });
  }

  const evalIdMatch = pathname.match(/^\/api\/evaluasi\/([^/]+)$/);
  if (evalIdMatch) {
    const id = decodeURIComponent(evalIdMatch[1]);
    const db = readDb();
    const idx = db.evaluasi.findIndex((ev) => ev.id === id);
    if (idx === -1) return sendJson(res, 404, { error: 'Riwayat evaluasi tidak ditemukan.' });

    if (method === 'GET') {
      return sendJson(res, 200, { item: db.evaluasi[idx] });
    }
    if (method === 'DELETE') {
      const removed = db.evaluasi.splice(idx, 1)[0];
      writeDb(db);
      return sendJson(res, 200, { deleted: removed });
    }
  }

  // 5. Informasi Sugeno & Uji Validasi 10 Skenario
  if (pathname === '/api/sugeno/info' && method === 'GET') {
    return sendJson(res, 200, {
      methodName: 'Fuzzy Sugeno Orde-Nol (Zero-Order Takagi-Sugeno-Kang)',
      rationale:
        'Metode Fuzzy Sugeno Orde-Nol dipilih karena keluaran sistem berupa skor kesiapan numerik (0–100) yang terpetakan ke 3 kategori keputusan diskrit (Belum Siap = 30, Cukup Siap = 60, Siap = 90) dengan komputasi defuzzifikasi Weighted Average yang cepat, deterministik, dan mudah divalidasi secara matematis.',
      variables: VARIABLES,
      consequents: CONSEQUENTS,
      rules: RULE_BASE,
      thresholds: [
        { range: 'Z < 45', category: 'Belum Siap' },
        { range: '45 ≤ Z < 75', category: 'Cukup Siap' },
        { range: 'Z ≥ 75', category: 'Siap' }
      ]
    });
  }

  if (pathname === '/api/sugeno/validation' && method === 'GET') {
    const scenarios = runValidationSuite();
    return sendJson(res, 200, {
      total: scenarios.length,
      passed: scenarios.filter((s) => s.passed).length,
      scenarios
    });
  }

  return sendJson(res, 404, { error: 'Endpoint API tidak ditemukan.' });
}

function createServer() {
  return http.createServer(async (req, res) => {
    try {
      const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const pathname = urlObj.pathname;

      if (pathname.startsWith('/api/')) {
        return await handleApi(req, res, urlObj);
      }

      if (pathname === '/js/fuzzySugeno.js') {
        return serveStaticFile(res, path.join(__dirname, 'src', 'fuzzySugeno.js'));
      }

      let relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const targetPath = path.normalize(path.join(PUBLIC_DIR, relPath));
      if (!targetPath.startsWith(PUBLIC_DIR)) {
        res.writeHead(403);
        return res.end('Forbidden');
      }

      if (fs.existsSync(targetPath) && fs.statSync(targetPath).isFile()) {
        return serveStaticFile(res, targetPath);
      }

      return serveStaticFile(res, path.join(PUBLIC_DIR, 'index.html'));
    } catch (err) {
      console.error('Server error:', err);
      return sendJson(res, 500, { error: err.message || 'Terjadi kesalahan pada server.' });
    }
  });
}

if (require.main === module) {
  const server = createServer();
  server.listen(PORT, () => {
    console.log(`SIKARE Server berjalan pada http://localhost:${PORT}`);
  });
}

module.exports = { createServer };
