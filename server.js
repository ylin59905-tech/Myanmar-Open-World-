'use strict';
/*
 * «ရွှေမြန်မာ» — Myanmar multiplayer open-world game server.
 * One Node.js process: static website + JSON API + WebSocket world.
 * Only dependency: ws. Everything else is vanilla Node.
 * Lawless social-experiment world: no police, no missions, no safe zones.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const net = require('net');
const tls = require('tls');
const { WebSocketServer } = require('ws');

// ---------------------------------------------------------------- config
const PORT = parseInt(process.env.PORT || '3000', 10);
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const PUBLIC_DIR = path.join(__dirname, 'public');
const DAY_LENGTH_SEC = Math.max(20, parseFloat(process.env.DAY_LENGTH_SEC || '600'));
const CLOCK_START_HOUR = parseFloat(process.env.CLOCK_START_HOUR || '8');
const ENEMY_DAMAGE = parseFloat(process.env.ENEMY_DAMAGE || '7');
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '')
  .split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
const SMTP = {
  host: process.env.SMTP_HOST || '',
  port: parseInt(process.env.SMTP_PORT || '587', 10),
  user: process.env.SMTP_USER || '',
  pass: process.env.SMTP_PASS || '',
  from: process.env.SMTP_FROM || process.env.SMTP_USER || '',
};
const SMTP_CONFIGURED = Boolean(SMTP.host && SMTP.user && SMTP.pass);
const WORLD_BOUND = 235;
const SPAWN = { x: 0, y: 0, z: 26 };
// Shop positions must match the client world layout (public/game.js).
const SHOPS = {
  weapon: { x: 20, z: -30, radius: 9 },
  snack: { x: 20, z: -8, radius: 9 },
  market: { x: -36, z: 42, radius: 13 },
};
const WEAPONS = [
  { tier: 0, name: 'လက်သီး', price: 0, damage: 9, range: 2.8, cooldownMs: 420 },
  { tier: 1, name: 'တုတ်', price: 300, damage: 20, range: 3.1, cooldownMs: 400 },
  { tier: 2, name: 'ဓား', price: 800, damage: 38, range: 3.1, cooldownMs: 360 },
  { tier: 3, name: 'သေနတ်', price: 2000, damage: 75, range: 30, cooldownMs: 650 },
];
const FOOD = {
  snack: [
    { id: 'mohinga', name: 'မုန့်ဟင်းခါး', price: 50, heal: 20, hunger: 55 },
    { id: 'laphet', name: 'လက်ဖက်သုပ်', price: 30, heal: 10, hunger: 32 },
    { id: 'juice', name: 'အအေး', price: 20, heal: 6, hunger: 18 },
  ],
  market: [
    { id: 'meal', name: 'ထမင်းဟင်း', price: 80, heal: 35, hunger: 85 },
    { id: 'medicine', name: 'ဆေးဝါး', price: 120, heal: 100, hunger: 0 },
    { id: 'snacks', name: 'မုန့်ထုပ်', price: 40, heal: 12, hunger: 40 },
  ],
};

fs.mkdirSync(DATA_DIR, { recursive: true });

// ------------------------------------------------------- session secret
function loadSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const file = path.join(DATA_DIR, 'secret.txt');
  try {
    const existing = fs.readFileSync(file, 'utf8').trim();
    if (existing.length >= 32) return existing;
  } catch { /* first run */ }
  const secret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(file, secret, { mode: 0o600 });
  return secret;
}
const SECRET = loadSecret();

// ------------------------------------------------------------ persistence
const DB_FILE = path.join(DATA_DIR, 'db.json');
let db = { accounts: {}, events: [] };
try {
  const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  if (parsed && typeof parsed.accounts === 'object') db = parsed;
} catch { /* fresh database */ }
if (!Array.isArray(db.events)) db.events = [];

let saveTimer = null;
function saveDb() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      const tmp = DB_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(db));
      fs.renameSync(tmp, DB_FILE);
    } catch (err) {
      console.error('Failed to save database:', err.message);
    }
  }, 400);
}
function saveDbNow() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);
}

function normalizeAccount(account) {
  if (account.hunger == null) account.hunger = 100;
  if (!account.food) account.food = {};
  if (account.health == null) account.health = 100;
  if (account.currency == null) account.currency = 500;
  if (account.weaponTier == null) account.weaponTier = 0;
  if (account.level == null) account.level = 1;
  if (account.daysSurvived == null) account.daysSurvived = 0;
  return account;
}
function getOrCreateAccount(email) {
  let account = db.accounts[email];
  if (!account) {
    const prefix = email.split('@')[0].replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 16);
    account = {
      id: crypto.randomUUID(),
      email,
      name: prefix || 'ကစားသမား',
      photo: null,
      level: 1,
      daysSurvived: 0,
      currency: 500,
      weaponTier: 0,
      health: 100,
      hunger: 100,
      food: {},
      kills: 0,
      enemyKills: 0,
      deaths: 0,
      playtimeSec: 0,
      lastPosition: null,
      createdAt: Date.now(),
      lastSeenAt: Date.now(),
    };
    db.accounts[email] = account;
    saveDb();
  }
  return normalizeAccount(account);
}
function accountById(id) {
  for (const account of Object.values(db.accounts)) {
    if (account.id === id) return account;
  }
  return null;
}
function publicProfile(account) {
  return {
    id: account.id,
    name: account.name,
    photo: account.photo,
    level: account.level,
    daysSurvived: account.daysSurvived,
    weaponTier: account.weaponTier,
  };
}
function selfProfile(account) {
  return {
    ...publicProfile(account),
    email: account.email,
    currency: account.currency,
    health: Math.round(account.health),
    hunger: Math.round(account.hunger == null ? 100 : account.hunger),
    food: account.food || {},
  };
}

// ------------------------------------------------------------- event log
const MAX_EVENTS = 20000;
function logEvent(type, actor, target, detail) {
  db.events.push({
    id: crypto.randomUUID(),
    ts: Date.now(),
    type,
    actorId: actor ? actor.id : null,
    actorName: actor ? actor.name : null,
    targetId: target ? target.id : null,
    targetName: target ? target.name : null,
    detail: detail || {},
  });
  if (db.events.length > MAX_EVENTS) db.events.splice(0, db.events.length - MAX_EVENTS);
  saveDb();
}
function isAdmin(account) {
  return Boolean(account) && ADMIN_EMAILS.includes(account.email);
}
function areaName(x, z) {
  const near = (cx, cz, r) => Math.hypot(x - cx, z - cz) < r;
  if (near(-120, -120, 55)) return 'ရွှေတိဂုံစေတီတော်';
  if (near(135, 135, 60)) return 'ပုဂံဘုရားများ';
  if (near(150, -150, 70)) return 'လေယာဉ်ကွင်း';
  if (near(-110, 85, 45)) return 'ကားဂိတ်ကြီး';
  if (near(-34, -47, 26)) return 'ရုပ်ရှင်ရုံ';
  if (near(-36, 42, 28)) return 'ဈေး';
  if (near(20, -30, 16)) return 'လက်နက်ဆိုင်';
  if (near(20, -8, 16)) return 'မုန့်ဆိုင်';
  if (Math.abs(z - 70) < 14 && Math.abs(x) < 100) return 'ကုန်းကျော်တံတား';
  if (z > 175) return 'မြစ်ကမ်းဆိပ်';
  if (near(75, -80, 55) || near(-80, -20, 45)) return 'တိုက်ခန်းများ';
  if (Math.abs(x) < 16 && z > -80 && z < 80) return 'ဆိုင်ခန်းလမ်း';
  if (near(0, 26, 30)) return 'မြို့လယ်ရင်ပြင်';
  return 'မြို့ထဲ';
}

// ------------------------------------------------------------------ auth
function signToken(account) {
  const payload = Buffer.from(JSON.stringify({
    sub: account.id,
    email: account.email,
    iat: Date.now(),
    exp: Date.now() + 30 * 24 * 3600 * 1000,
  })).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  return payload + '.' + sig;
}
function verifyToken(token) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.sub || !data.exp || data.exp < Date.now()) return null;
    return accountById(data.sub);
  } catch {
    return null;
  }
}

const otpStore = new Map();
function hashOtp(email, code) {
  return crypto.createHmac('sha256', SECRET).update(email + ':' + code).digest('hex');
}
function isValidEmail(email) {
  return typeof email === 'string' && email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// ------------------------------------------------------------- SMTP send
// Minimal SMTP client (no extra dependency). Supports implicit TLS (465)
// and STARTTLS (587), AUTH LOGIN — enough for Gmail with an App Password.
function sendMail(to, subject, text) {
  return new Promise((resolve, reject) => {
    const useImplicitTls = SMTP.port === 465;
    let socket = useImplicitTls
      ? tls.connect(SMTP.port, SMTP.host, { servername: SMTP.host })
      : net.connect(SMTP.port, SMTP.host);
    let buffer = '';
    let step = 0;
    let settled = false;
    const fail = (err) => {
      if (settled) return;
      settled = true;
      try { socket.destroy(); } catch { /* ignore */ }
      reject(err);
    };
    const done = () => {
      if (settled) return;
      settled = true;
      try { socket.end(); } catch { /* ignore */ }
      resolve();
    };
    socket.setTimeout(20000, () => fail(new Error('SMTP timeout')));
    socket.on('error', fail);
    const send = (line) => socket.write(line + '\r\n');
    const steps = [
      () => send('EHLO shwe-myanmar'),
      () => {
        if (!useImplicitTls) { send('STARTTLS'); }
        else { send('AUTH LOGIN'); step++; }
      },
      () => {
        const plain = socket;
        plain.removeAllListeners('data');
        socket = tls.connect({ socket: plain, servername: SMTP.host }, () => {
          attach();
          send('EHLO shwe-myanmar');
        });
        socket.on('error', fail);
      },
      () => send('AUTH LOGIN'),
      () => send(Buffer.from(SMTP.user).toString('base64')),
      () => send(Buffer.from(SMTP.pass).toString('base64')),
      () => send('MAIL FROM:<' + SMTP.from + '>'),
      () => send('RCPT TO:<' + to + '>'),
      () => send('DATA'),
      () => {
        const headers = [
          'From: Shwe Myanmar Game <' + SMTP.from + '>',
          'To: <' + to + '>',
          'Subject: ' + subject,
          'Content-Type: text/plain; charset=utf-8',
          '',
          text.replace(/\r?\n/g, '\r\n'),
          '.',
        ].join('\r\n');
        socket.write(headers + '\r\n');
      },
      () => { send('QUIT'); done(); },
    ];
    function attach() {
      socket.on('data', (chunk) => {
        buffer += chunk.toString('utf8');
        let idx;
        while ((idx = buffer.indexOf('\r\n')) >= 0) {
          const line = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 2);
          const code = parseInt(line.slice(0, 3), 10);
          if (line[3] === '-') continue;
          if (code >= 400) { fail(new Error('SMTP error: ' + line)); return; }
          if (step < steps.length) steps[step++]();
        }
      });
    }
    attach();
  });
}

async function deliverOtp(email, code) {
  if (!SMTP_CONFIGURED) {
    console.log('[DEV OTP] ' + email + ' -> ' + code +
      '  (set SMTP_* env vars to send real email)');
    return { devMode: true };
  }
  await sendMail(
    email,
    '«ရွှေမြန်မာ» ဂိမ်း ဝင်ရောက်ရန် ကုဒ် / Your login code',
    'သင်၏ ဝင်ရောက်ရန် ကုဒ်မှာ: ' + code + '\n' +
    'Your «Shwe Myanmar» login code is: ' + code + '\n\n' +
    'ဤကုဒ်သည် ၅ မိနစ်အတွင်း သက်တမ်းကုန်ပါမည်။ ' +
    'This code expires in 5 minutes. If you did not request it, ignore this email.'
  );
  return { devMode: false };
}

// ------------------------------------------------------------------- HTTP
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};
function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}
function readJsonBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) { reject(new Error('body_too_large')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
      catch { reject(new Error('invalid_json')); }
    });
    req.on('error', reject);
  });
}
function bearerAccount(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  return verifyToken(header.slice(7));
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      });
      res.end();
      return;
    }
    if (url.pathname.startsWith('/api/admin/')) {
      await handleAdminApi(req, res, url);
      return;
    }
    if (url.pathname === '/admin' || url.pathname === '/admin/') {
      serveStatic(res, path.join(PUBLIC_DIR, 'admin.html'));
      return;
    }
    if (url.pathname === '/api/health') {
      sendJson(res, 200, { ok: true, online: players.size, clock: clockNow() });
      return;
    }
    if (url.pathname === '/api/auth/request-otp' && req.method === 'POST') {
      const body = await readJsonBody(req, 16384);
      const email = String(body.email || '').trim().toLowerCase();
      if (!isValidEmail(email)) return sendJson(res, 400, { ok: false, error: 'invalid_email' });
      const now = Date.now();
      const existing = otpStore.get(email);
      if (existing && now - existing.lastSentAt < 30000) {
        return sendJson(res, 429, { ok: false, error: 'too_soon' });
      }
      const recent = existing ? existing.sentAt.filter((t) => now - t < 3600000) : [];
      if (recent.length >= 5) return sendJson(res, 429, { ok: false, error: 'rate_limited' });
      const code = String(crypto.randomInt(100000, 1000000));
      otpStore.set(email, {
        hash: hashOtp(email, code),
        expiresAt: now + 5 * 60 * 1000,
        attempts: 0,
        lastSentAt: now,
        sentAt: [...recent, now],
      });
      try {
        const { devMode } = await deliverOtp(email, code);
        return sendJson(res, 200, { ok: true, devMode });
      } catch (err) {
        console.error('OTP email failed:', err.message);
        return sendJson(res, 502, { ok: false, error: 'email_failed' });
      }
    }
    if (url.pathname === '/api/auth/verify-otp' && req.method === 'POST') {
      const body = await readJsonBody(req, 16384);
      const email = String(body.email || '').trim().toLowerCase();
      const code = String(body.code || '').trim();
      const record = otpStore.get(email);
      if (!record || record.expiresAt < Date.now()) {
        return sendJson(res, 400, { ok: false, error: 'code_expired' });
      }
      record.attempts += 1;
      if (record.attempts > 5) {
        otpStore.delete(email);
        return sendJson(res, 429, { ok: false, error: 'too_many_attempts' });
      }
      const expected = Buffer.from(record.hash);
      const actual = Buffer.from(hashOtp(email, code));
      if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
        return sendJson(res, 400, { ok: false, error: 'wrong_code' });
      }
      otpStore.delete(email);
      const account = getOrCreateAccount(email);
      account.lastSeenAt = Date.now();
      saveDb();
      return sendJson(res, 200, {
        ok: true,
        token: signToken(account),
        profile: selfProfile(account),
        isAdmin: isAdmin(account),
      });
    }
    if (url.pathname === '/api/me' && req.method === 'GET') {
      const account = bearerAccount(req);
      if (!account) return sendJson(res, 401, { ok: false, error: 'unauthorized' });
      return sendJson(res, 200, { ok: true, profile: selfProfile(account), isAdmin: isAdmin(account) });
    }
    if (url.pathname === '/api/profile' && req.method === 'POST') {
      const account = bearerAccount(req);
      if (!account) return sendJson(res, 401, { ok: false, error: 'unauthorized' });
      const body = await readJsonBody(req, 700 * 1024);
      if (body.name !== undefined) {
        const name = String(body.name).trim().replace(/\s+/g, ' ').slice(0, 24);
        if (!name) return sendJson(res, 400, { ok: false, error: 'invalid_name' });
        account.name = name;
      }
      if (body.photo !== undefined) {
        if (body.photo === null || body.photo === '') {
          account.photo = null;
        } else if (typeof body.photo === 'string' &&
          /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(body.photo) &&
          body.photo.length <= 400 * 1024) {
          account.photo = body.photo;
        } else {
          return sendJson(res, 400, { ok: false, error: 'invalid_photo' });
        }
      }
      saveDb();
      broadcast({ type: 'profile', player: publicProfile(account) });
      return sendJson(res, 200, { ok: true, profile: selfProfile(account) });
    }
    if (url.pathname.startsWith('/api/')) {
      return sendJson(res, 404, { ok: false, error: 'not_found' });
    }
    // Static files with SPA fallback to index.html.
    const decoded = decodeURIComponent(url.pathname);
    const filePath = path.normalize(path.join(PUBLIC_DIR, decoded));
    if (!filePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403); res.end('Forbidden'); return;
    }
    serveStatic(res, filePath, () => serveStatic(res, path.join(PUBLIC_DIR, 'index.html')));
  } catch (err) {
    console.error('HTTP error:', err.message);
    if (!res.headersSent) sendJson(res, 500, { ok: false, error: 'server_error' });
  }
});
function serveStatic(res, filePath, onMissing) {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      if (onMissing) onMissing();
      else { res.writeHead(404); res.end('Not found'); }
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': 'no-cache',
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

// --------------------------------------------------------- day/night clock
const bootAt = Date.now();
let lastIsNight = null;
function clockNow() {
  const elapsedSec = (Date.now() - bootAt) / 1000;
  const totalHours = CLOCK_START_HOUR + (elapsedSec / DAY_LENGTH_SEC) * 24;
  const hour = ((totalHours % 24) + 24) % 24;
  const day = Math.floor(totalHours / 24) + 1;
  return { hour, day, isNight: hour >= 19 || hour < 6, dayLengthSec: DAY_LENGTH_SEC };
}

// ------------------------------------------------------------ world state
const players = new Map(); // accountId -> runtime player
const enemies = new Map();
const loots = new Map();
let enemySeq = 0;
let lootSeq = 0;

function broadcast(obj) {
  const data = JSON.stringify(obj);
  for (const player of players.values()) {
    if (player.ws.readyState === 1) player.ws.send(data);
  }
}
function sendTo(player, obj) {
  if (player.ws.readyState === 1) player.ws.send(JSON.stringify(obj));
}
function playerState(player) {
  return {
    id: player.account.id,
    name: player.account.name,
    level: player.account.level,
    weaponTier: player.account.weaponTier,
    x: player.x, y: player.y, z: player.z, ry: player.ry,
    moving: player.moving, running: player.running,
    health: Math.round(player.account.health),
    dead: player.dead,
  };
}
function findFood(itemId) {
  for (const list of Object.values(FOOD)) {
    const found = list.find((f) => f.id === itemId);
    if (found) return found;
  }
  return null;
}
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function killPlayer(victim, killerAccount) {
  if (victim.dead) return;
  victim.dead = true;
  victim.deathAt = Date.now();
  victim.nightAliveSec = 0;
  const account = victim.account;
  account.health = 0;
  account.deaths = (account.deaths || 0) + 1;
  if (killerAccount && killerAccount.id !== account.id) {
    killerAccount.kills = (killerAccount.kills || 0) + 1;
  }
  const droppedCurrency = Math.floor(account.currency * 0.3);
  account.currency -= droppedCurrency;
  const droppedFood = { ...account.food };
  account.food = {};
  if (droppedCurrency > 0 || Object.keys(droppedFood).length) {
    const id = 'loot' + (++lootSeq);
    loots.set(id, {
      id, x: victim.x, z: victim.z,
      currency: droppedCurrency, food: droppedFood,
      ownerName: account.name, expiresAt: Date.now() + 180000,
    });
  }
  logEvent('death', account, killerAccount || null,
    { droppedCurrency, droppedFood, area: areaName(victim.x, victim.z) });
  if (killerAccount && killerAccount.id !== account.id) {
    logEvent('kill', killerAccount, account, { area: areaName(victim.x, victim.z) });
  }
  broadcast({
    type: 'event', kind: 'death',
    victimId: account.id, victimName: account.name,
    killerName: killerAccount ? killerAccount.name : null,
  });
  sendTo(victim, { type: 'youDied', killerName: killerAccount ? killerAccount.name : null });
  saveDb();
}
function respawnPlayer(player) {
  player.dead = false;
  player.x = SPAWN.x; player.y = SPAWN.y; player.z = SPAWN.z;
  player.account.health = 100;
  player.account.hunger = Math.max(50, player.account.hunger || 0);
  logEvent('respawn', player.account, null, {});
  sendTo(player, { type: 'respawn', spawn: SPAWN, profile: selfProfile(player.account) });
  saveDb();
}

// -------------------------------------------------------------- websocket
const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', (ws) => {
  let player = null;
  const authTimeout = setTimeout(() => { if (!player) ws.close(4001, 'auth timeout'); }, 10000);
  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (!player) {
      if (msg.type !== 'auth') { ws.close(4001, 'auth required'); return; }
      const account = verifyToken(msg.token);
      if (!account) { ws.close(4001, 'invalid token'); return; }
      clearTimeout(authTimeout);
      normalizeAccount(account);
      const existing = players.get(account.id);
      if (existing && existing.ws !== ws) {
        try { existing.ws.close(4002, 'logged in elsewhere'); } catch { /* ignore */ }
        players.delete(account.id);
      }
      if (account.health <= 0) account.health = 100;
      account.lastSeenAt = Date.now();
      player = {
        ws, account,
        x: SPAWN.x, y: SPAWN.y, z: SPAWN.z, ry: Math.PI,
        moving: false, running: false, dead: false, deathAt: 0,
        lastAttackAt: 0, lastDamageAt: 0, nightAliveSec: 0,
        joinedAt: Date.now(), lastMoveAt: Date.now(),
      };
      players.set(account.id, player);
      logEvent('login', account, null, {});
      saveDb();
      sendTo(player, {
        type: 'welcome',
        self: selfProfile(account),
        spawn: SPAWN,
        players: [...players.values()].map((p) => ({
          ...publicProfile(p.account), state: playerState(p),
        })),
        shops: SHOPS, weapons: WEAPONS, food: FOOD,
        clock: clockNow(),
      });
      broadcast({
        type: 'joined',
        player: { ...publicProfile(account), state: playerState(player) },
      });
      return;
    }
    const account = player.account;
    switch (msg.type) {
      case 'move': {
        if (player.dead) break;
        const now = Date.now();
        const dt = Math.max(0.001, (now - player.lastMoveAt) / 1000);
        player.lastMoveAt = now;
        const nx = clamp(Number(msg.x) || 0, -WORLD_BOUND, WORLD_BOUND);
        const nz = clamp(Number(msg.z) || 0, -WORLD_BOUND, WORLD_BOUND);
        const maxStep = 14 * dt + 2;
        const dist = Math.hypot(nx - player.x, nz - player.z);
        if (dist <= maxStep) { player.x = nx; player.z = nz; }
        player.y = clamp(Number(msg.y) || 0, 0, 30);
        player.ry = Number(msg.ry) || 0;
        player.moving = Boolean(msg.moving);
        player.running = Boolean(msg.running);
        account.lastPosition = { x: Math.round(player.x), z: Math.round(player.z) };
        break;
      }
      case 'attack': {
        if (player.dead) break;
        const weapon = WEAPONS[account.weaponTier] || WEAPONS[0];
        const now = Date.now();
        if (now - player.lastAttackAt < weapon.cooldownMs) break;
        player.lastAttackAt = now;
        let hit = false;
        const facing = { x: Math.sin(player.ry), z: Math.cos(player.ry) };
        const inFront = (tx, tz) => {
          const dx = tx - player.x; const dz = tz - player.z;
          const dist = Math.hypot(dx, dz);
          if (dist > weapon.range || dist < 0.001) return false;
          if (weapon.range > 5) return true;
          return (dx / dist) * facing.x + (dz / dist) * facing.z > 0.25;
        };
        for (const enemy of [...enemies.values()]) {
          if (!inFront(enemy.x, enemy.z)) continue;
          hit = true;
          enemy.hp -= weapon.damage;
          enemy.lastAttackerId = account.id;
          broadcast({ type: 'event', kind: 'enemyHit', enemyId: enemy.id });
          if (enemy.hp <= 0) {
            enemies.delete(enemy.id);
            const reward = 60 + Math.floor(Math.random() * 61);
            account.currency += reward;
            account.enemyKills = (account.enemyKills || 0) + 1;
            logEvent('kill_enemy', account, null, { reward, area: areaName(enemy.x, enemy.z) });
            sendTo(player, { type: 'reward', gained: reward, currency: account.currency });
            saveDb();
          }
          if (weapon.range <= 5) break;
        }
        if (!hit || weapon.range > 5) {
          for (const other of players.values()) {
            if (other === player || other.dead) continue;
            if (Math.abs(other.y - player.y) > 3) continue;
            if (!inFront(other.x, other.z)) continue;
            hit = true;
            other.account.health -= weapon.damage;
            other.lastDamageAt = now;
            sendTo(other, { type: 'damage', amount: weapon.damage, fromName: account.name });
            if (other.account.health <= 0) killPlayer(other, account);
            saveDb();
            if (weapon.range <= 5) break;
          }
        }
        broadcast({ type: 'event', kind: 'attack', playerId: account.id, hit });
        break;
      }
      case 'buy': {
        if (player.dead) break;
        const shop = SHOPS[msg.shop];
        if (!shop || Math.hypot(shop.x - player.x, shop.z - player.z) > shop.radius + 3) {
          sendTo(player, { type: 'shopResult', ok: false, error: 'too_far' });
          break;
        }
        if (msg.shop === 'weapon') {
          const weapon = WEAPONS.find((w) => w.tier === msg.tier);
          if (!weapon || weapon.tier === 0) {
            sendTo(player, { type: 'shopResult', ok: false, error: 'invalid' });
          } else if (account.weaponTier >= weapon.tier) {
            sendTo(player, { type: 'shopResult', ok: false, error: 'already_owned' });
          } else if (account.currency < weapon.price) {
            sendTo(player, { type: 'shopResult', ok: false, error: 'not_enough_currency' });
          } else {
            account.currency -= weapon.price;
            account.weaponTier = weapon.tier;
            logEvent('purchase', account, null,
              { shop: 'weapon', item: weapon.name, price: weapon.price });
            broadcast({ type: 'profile', player: publicProfile(account) });
            sendTo(player, { type: 'shopResult', ok: true, profile: selfProfile(account) });
            saveDb();
          }
        } else {
          const item = (FOOD[msg.shop] || []).find((f) => f.id === msg.item);
          const carried = Object.values(account.food).reduce((a, b) => a + b, 0);
          if (!item) {
            sendTo(player, { type: 'shopResult', ok: false, error: 'invalid' });
          } else if (carried >= 10) {
            sendTo(player, { type: 'shopResult', ok: false, error: 'bag_full' });
          } else if (account.currency < item.price) {
            sendTo(player, { type: 'shopResult', ok: false, error: 'not_enough_currency' });
          } else {
            account.currency -= item.price;
            account.food[item.id] = (account.food[item.id] || 0) + 1;
            logEvent('purchase', account, null,
              { shop: msg.shop, item: item.name, price: item.price });
            sendTo(player, { type: 'shopResult', ok: true, profile: selfProfile(account) });
            saveDb();
          }
        }
        break;
      }
      case 'eat': {
        if (player.dead) break;
        const item = findFood(msg.item);
        if (!item || !(account.food[item.id] > 0)) break;
        account.food[item.id] -= 1;
        if (account.food[item.id] <= 0) delete account.food[item.id];
        account.hunger = clamp((account.hunger || 0) + item.hunger, 0, 100);
        account.health = clamp(account.health + item.heal, 0, 100);
        logEvent('eat', account, null, { item: item.name });
        sendTo(player, { type: 'profileSelf', profile: selfProfile(account) });
        saveDb();
        break;
      }
      case 'give': {
        if (player.dead) break;
        const target = players.get(msg.targetId);
        if (!target || target === player || target.dead ||
            Math.hypot(target.x - player.x, target.z - player.z) > 7) {
          sendTo(player, { type: 'giveResult', ok: false, error: 'too_far' });
          break;
        }
        if (msg.kind === 'currency') {
          const amount = Math.floor(Number(msg.amount) || 0);
          if (amount <= 0 || amount > account.currency) {
            sendTo(player, { type: 'giveResult', ok: false, error: 'invalid_amount' });
            break;
          }
          account.currency -= amount;
          target.account.currency += amount;
          logEvent('give_currency', account, target.account, { amount });
          sendTo(target, { type: 'received', kind: 'currency', amount, fromName: account.name });
          sendTo(target, { type: 'profileSelf', profile: selfProfile(target.account) });
        } else if (msg.kind === 'food') {
          const item = findFood(msg.item);
          if (!item || !(account.food[item.id] > 0)) {
            sendTo(player, { type: 'giveResult', ok: false, error: 'no_item' });
            break;
          }
          account.food[item.id] -= 1;
          if (account.food[item.id] <= 0) delete account.food[item.id];
          target.account.food[item.id] = (target.account.food[item.id] || 0) + 1;
          logEvent('give_food', account, target.account, { item: item.name });
          sendTo(target, { type: 'received', kind: 'food', item: item.name, fromName: account.name });
          sendTo(target, { type: 'profileSelf', profile: selfProfile(target.account) });
        } else {
          sendTo(player, { type: 'giveResult', ok: false, error: 'invalid' });
          break;
        }
        sendTo(player, { type: 'giveResult', ok: true, profile: selfProfile(account) });
        saveDb();
        break;
      }
      case 'chat': {
        const text = String(msg.text || '').trim().slice(0, 300);
        if (!text) break;
        const now = Date.now();
        if (player.lastChatAt && now - player.lastChatAt < 700) break;
        player.lastChatAt = now;
        logEvent('chat', account, null, { text, area: areaName(player.x, player.z) });
        broadcast({
          type: 'chat',
          from: { id: account.id, name: account.name, level: account.level },
          text,
        });
        break;
      }
      case 'ping':
        sendTo(player, { type: 'pong' });
        break;
      default:
        break;
    }
  });
  ws.on('close', () => {
    clearTimeout(authTimeout);
    if (player && players.get(player.account.id) === player) {
      players.delete(player.account.id);
      player.account.lastSeenAt = Date.now();
      player.account.playtimeSec = (player.account.playtimeSec || 0) +
        Math.round((Date.now() - player.joinedAt) / 1000);
      player.account.lastPosition = { x: Math.round(player.x), z: Math.round(player.z) };
      logEvent('logout', player.account, null, {
        sessionSec: Math.round((Date.now() - player.joinedAt) / 1000),
      });
      broadcast({ type: 'left', playerId: player.account.id });
      saveDb();
    }
  });
  ws.on('error', () => { /* close handler cleans up */ });
});

// ---------------------------------------------------------------- game tick
let lastTickAt = Date.now();
setInterval(() => {
  const now = Date.now();
  const dt = Math.min(1, (now - lastTickAt) / 1000);
  lastTickAt = now;
  const clock = clockNow();

  if (lastIsNight !== null && clock.isNight !== lastIsNight) {
    if (clock.isNight) {
      broadcast({ type: 'event', kind: 'dusk', day: clock.day });
      for (const player of players.values()) player.nightAliveSec = 0;
    } else {
      broadcast({ type: 'event', kind: 'dawn', day: clock.day });
      enemies.clear();
      const nightLengthSec = DAY_LENGTH_SEC * (11 / 24);
      for (const player of players.values()) {
        if (!player.dead && player.nightAliveSec >= nightLengthSec * 0.35) {
          const account = player.account;
          account.daysSurvived += 1;
          account.level = 1 + account.daysSurvived;
          account.currency += 200;
          logEvent('levelup', account, null,
            { level: account.level, daysSurvived: account.daysSurvived });
          sendTo(player, {
            type: 'levelup', level: account.level, reward: 200,
            profile: selfProfile(account),
          });
          broadcast({ type: 'profile', player: publicProfile(account) });
        }
        player.nightAliveSec = 0;
      }
      saveDb();
    }
  }
  lastIsNight = clock.isNight;

  if (clock.isNight && players.size > 0) {
    const desired = Math.min(4 + players.size * 3, 24);
    while (enemies.size < desired) {
      const list = [...players.values()];
      const anchor = list[Math.floor(Math.random() * list.length)];
      const angle = Math.random() * Math.PI * 2;
      const dist = 42 + Math.random() * 26;
      const id = 'enemy' + (++enemySeq);
      const maxHp = 55 + clock.day * 8;
      enemies.set(id, {
        id,
        x: clamp(anchor.x + Math.cos(angle) * dist, -WORLD_BOUND, WORLD_BOUND),
        z: clamp(anchor.z + Math.sin(angle) * dist, -WORLD_BOUND, WORLD_BOUND),
        ry: 0, hp: maxHp, maxHp, lastHitAt: 0,
      });
    }
  } else if (!clock.isNight && enemies.size) {
    enemies.clear();
  }

  for (const enemy of enemies.values()) {
    let nearest = null;
    let nearestDist = Infinity;
    for (const player of players.values()) {
      if (player.dead) continue;
      const dist = Math.hypot(player.x - enemy.x, player.z - enemy.z);
      if (dist < nearestDist) { nearestDist = dist; nearest = player; }
    }
    if (!nearest) continue;
    enemy.ry = Math.atan2(nearest.x - enemy.x, nearest.z - enemy.z);
    if (nearestDist > 1.9) {
      const speed = 3.4;
      enemy.x += ((nearest.x - enemy.x) / nearestDist) * speed * dt;
      enemy.z += ((nearest.z - enemy.z) / nearestDist) * speed * dt;
    } else if (now - enemy.lastHitAt > 900) {
      enemy.lastHitAt = now;
      nearest.account.health -= ENEMY_DAMAGE;
      nearest.lastDamageAt = now;
      sendTo(nearest, { type: 'damage', amount: ENEMY_DAMAGE, fromName: 'ညသတ္တဝါ' });
      if (nearest.account.health <= 0) killPlayer(nearest, null);
      saveDb();
    }
  }

  for (const player of players.values()) {
    const account = player.account;
    if (player.dead) {
      if (now - player.deathAt > 3000) respawnPlayer(player);
      continue;
    }
    if (clock.isNight) player.nightAliveSec += dt;
    account.hunger = clamp((account.hunger == null ? 100 : account.hunger) -
      dt * (100 / (DAY_LENGTH_SEC * 0.85)), 0, 100);
    if (account.hunger <= 0) {
      account.health -= 1.6 * dt;
      if (account.health <= 0) { killPlayer(player, null); continue; }
    } else if (!clock.isNight) {
      account.health = clamp(account.health + 1.2 * dt, 0, 100);
    } else if (now - player.lastDamageAt > 8000) {
      account.health = clamp(account.health + 0.5 * dt, 0, 100);
    }
    for (const loot of [...loots.values()]) {
      if (Math.hypot(loot.x - player.x, loot.z - player.z) < 2.4) {
        loots.delete(loot.id);
        account.currency += loot.currency;
        for (const [itemId, count] of Object.entries(loot.food)) {
          account.food[itemId] = (account.food[itemId] || 0) + count;
        }
        logEvent('loot', account, null,
          { currency: loot.currency, food: loot.food, ownerName: loot.ownerName });
        sendTo(player, {
          type: 'looted', currency: loot.currency, food: loot.food,
          profile: selfProfile(account),
        });
        saveDb();
      }
    }
  }
  for (const loot of [...loots.values()]) {
    if (loot.expiresAt < now) loots.delete(loot.id);
  }
}, 250);

setInterval(() => {
  if (!players.size) return;
  broadcast({
    type: 'state',
    clock: clockNow(),
    players: [...players.values()].map(playerState),
    enemies: [...enemies.values()].map((e) => ({
      id: e.id, x: e.x, z: e.z, ry: e.ry, hp: Math.max(0, e.hp), maxHp: e.maxHp,
    })),
    loots: [...loots.values()].map((l) => ({ id: l.id, x: l.x, z: l.z })),
  });
}, 100);

setInterval(saveDb, 30000);

// -------------------------------------------------------------- admin API
function playerSummary(account) {
  const online = players.get(account.id);
  const position = online
    ? { x: Math.round(online.x), z: Math.round(online.z) }
    : account.lastPosition;
  return {
    id: account.id,
    name: account.name,
    email: account.email,
    photo: account.photo,
    level: account.level,
    daysSurvived: account.daysSurvived,
    currency: account.currency,
    weaponTier: account.weaponTier,
    weaponName: (WEAPONS[account.weaponTier] || WEAPONS[0]).name,
    health: Math.round(account.health),
    hunger: Math.round(account.hunger == null ? 100 : account.hunger),
    food: account.food || {},
    kills: account.kills || 0,
    enemyKills: account.enemyKills || 0,
    deaths: account.deaths || 0,
    online: Boolean(online),
    position,
    area: position ? areaName(position.x, position.z) : null,
    createdAt: account.createdAt,
    lastSeenAt: account.lastSeenAt,
    playtimeSec: (account.playtimeSec || 0) +
      (online ? Math.round((Date.now() - online.joinedAt) / 1000) : 0),
  };
}
async function handleAdminApi(req, res, url) {
  const account = bearerAccount(req);
  if (!account) return sendJson(res, 401, { ok: false, error: 'unauthorized' });
  if (!isAdmin(account)) return sendJson(res, 403, { ok: false, error: 'not_admin' });
  const accounts = Object.values(db.accounts).map(normalizeAccount);
  if (url.pathname === '/api/admin/overview') {
    const summaries = accounts.map(playerSummary);
    const by = (key) => [...summaries].sort((a, b) => b[key] - a[key]).slice(0, 5)
      .map((p) => ({ id: p.id, name: p.name, value: p[key] }));
    return sendJson(res, 200, {
      ok: true,
      totalAccounts: accounts.length,
      onlineNow: players.size,
      clock: clockNow(),
      recentEvents: db.events.slice(-60).reverse(),
      leaderboards: {
        level: by('level'),
        kills: by('kills'),
        currency: by('currency'),
      },
    });
  }
  if (url.pathname === '/api/admin/players') {
    const summaries = accounts.map(playerSummary)
      .sort((a, b) => (b.online - a.online) || (b.lastSeenAt - a.lastSeenAt));
    return sendJson(res, 200, { ok: true, players: summaries });
  }
  const match = url.pathname.match(/^\/api\/admin\/player\/([A-Za-z0-9-]+)$/);
  if (match) {
    const target = accountById(match[1]);
    if (!target) return sendJson(res, 404, { ok: false, error: 'not_found' });
    normalizeAccount(target);
    const events = db.events
      .filter((e) => e.actorId === target.id || e.targetId === target.id)
      .slice(-300).reverse();
    return sendJson(res, 200, { ok: true, player: playerSummary(target), events });
  }
  return sendJson(res, 404, { ok: false, error: 'not_found' });
}

// ------------------------------------------------------------------ start
server.listen(PORT, () => {
  console.log('«ရွှေမြန်မာ» game server listening on port ' + PORT);
  console.log('  Game:  http://localhost:' + PORT + '/');
  console.log('  Admin: http://localhost:' + PORT + '/admin' +
    (ADMIN_EMAILS.length ? ' (admins: ' + ADMIN_EMAILS.join(', ') + ')' : ' (ADMIN_EMAILS not set!)'));
  console.log(SMTP_CONFIGURED
    ? '  OTP email: SMTP via ' + SMTP.host + ':' + SMTP.port
    : '  OTP email: DEV MODE (codes printed to this console)');
});
function shutdown() {
  try { saveDbNow(); } catch { /* ignore */ }
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
