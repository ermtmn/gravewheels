// GRAVEWHEELS oyun sunucusu
// - Herkese açık eşleşme: oda 30 sn bekler, dolmazsa boş yerler botla dolar
// - Özel oda: 6 haneli kod, kurucu ayarlar ve başlatır
// - Fizik ve kurallar sunucuda çalışır (sim.js); istemci sadece tuş bilgisini yollar
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { attach } from './ws.js';
import { createSim, makeBotEntries, layoutHash, BAL } from '../sim.js';
import { pickBots, nickProblem } from '../names.js';
import * as D from '../data.js';
import { verifyUser, addPoints, logMatch, reportPlayer, dbEnabled } from './db.js';

const PORT = +process.env.PORT || 2567;
const PROTO = 1;
const TICK = 1 / 60, SNAP_EVERY = 3; // 60 Hz fizik, 20 Hz durum gönderimi
const LOBBY_WAIT = +process.env.LOBBY_WAIT || 30; // sn
const PUBLIC_SIZE = 6, MAX_PLAYERS = 8;
const RESULTS_WAIT = 12; // tur arası bekleme (sn)
const EARLY_START = process.env.EARLY_START !== '0'; // test aşamasında "hemen başla" açık
const layout = JSON.parse(fs.readFileSync(new URL('./layout.json', import.meta.url)));
const LAYOUT_HASH = layoutHash(layout.colliders);

const rooms = new Map(); // code -> Room
let nextClient = 1;
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const clampInt = (v, a, b, d) => { v = Math.round(+v); return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d; };

// İstemcinin gönderdiği araç/ekipmanı doğrula (şimdilik sadece biçim; Supabase gelince envanterle karşılaştırılacak)
function cleanEntry(h) {
  const carKey = D.CARS[h.carKey] ? h.carKey : 'Pickup';
  const loadout = {};
  for (const s of Object.keys(D.SLOTS)) { const it = h.loadout?.[s]; if (it && D.ITEMS[it.type]?.slot === s) loadout[s] = { type: it.type, level: clampInt(it.level, 1, 3, 1) }; }
  let name = String(h.name || '').replace(/[^\p{L}\p{N}_]/gu, '').slice(0, 16);
  if (nickProblem(name)) name = 'Player' + Math.floor(1000 + Math.random() * 9000); // uygunsuz ad sunucuda da engellenir
  return { name, carKey, loadout, level: clampInt(h.level, 1, 99, 1), cc: null };
}

// oyuncunun herkese açık kısa kimliği (bildir/engelle için); gerçek kullanıcı kimliğini açığa çıkarmaz
const PID_SALT = process.env.PID_SALT || 'gw-pid-v1';
const pidOf = key => crypto.createHash('sha256').update(PID_SALT + ':' + key).digest('hex').slice(0, 12);

function makeCode() { for (;;) { const c = String(Math.floor(100000 + Math.random() * 900000)); if (!rooms.has(c)) return c; } }

class Room {
  constructor({ priv, cfg, owner }) {
    this.code = makeCode(); this.priv = priv; this.owner = owner;
    this.cfg = { players: PUBLIC_SIZE, bots: true, total: 3, ...cfg };
    this.clients = []; this.phase = 'lobby'; this.created = Date.now(); this.deadline = Date.now() + LOBBY_WAIT * 1000;
    this.sim = null; this.series = null; this.events = []; this.tickN = 0;
    rooms.set(this.code, this);
    log(`oda açıldı ${this.code} ${priv ? 'özel' : 'açık'}`);
  }
  get humans() { return this.clients.length; }
  broadcast(m) { const s = JSON.stringify(m); for (const c of this.clients) c.ws.send(s); }
  lobbyState() {
    const left = this.priv ? null : Math.max(0, Math.ceil((this.deadline - Date.now()) / 1000));
    for (const c of this.clients) c.ws.send(JSON.stringify({ t: 'lobby', code: this.code, priv: this.priv, owner: this.owner === c, cfg: this.cfg, left, early: EARLY_START, players: this.clients.map(o => ({ name: o.entry.name, level: o.entry.level, you: o === c })) }));
  }
  add(c) {
    if (this.phase !== 'lobby' || this.humans >= (this.priv ? this.cfg.players : MAX_PLAYERS)) return false;
    this.clients.push(c); c.room = this; this.lobbyState();
    if (!this.priv && this.humans >= PUBLIC_SIZE) this.startSeries();
    return true;
  }
  remove(c) {
    const i = this.clients.indexOf(c); if (i < 0) return;
    this.clients.splice(i, 1); c.room = null;
    if (this.owner === c) this.owner = this.clients[0] || null;
    if (this.sim && c.carId != null) { const car = this.sim.cars[c.carId]; if (car && car.alive) this.sim.makeBot(car, .5); }
    if (this.series) { const e = this.series.entries[c.carId]; if (e) { e.bot = { pers: 'hunter', skill: .5 }; e.human = false; } }
    if (!this.clients.length) return this.close();
    if (this.phase === 'lobby') this.lobbyState();
  }
  close() { this.phase = 'done'; rooms.delete(this.code); for (const c of this.clients) c.room = null; log(`oda kapandı ${this.code}`); }
  tickLobby() {
    if (this.phase !== 'lobby') return;
    if (!this.priv && Date.now() >= this.deadline) this.startSeries();
    else if (!this.priv && (this.tickN++ % 60) === 0) this.lobbyState();
  }
  startSeries() {
    if (this.phase !== 'lobby') return;
    const humans = this.clients.map(c => c.entry);
    const size = this.priv ? (this.cfg.bots ? this.cfg.players : humans.length) : Math.max(PUBLIC_SIZE, humans.length);
    const avgLevel = Math.round(humans.reduce((s, e) => s + e.level, 0) / humans.length);
    const avgPower = humans.reduce((s, e) => s + D.computeStats(e.carKey, e.loadout).power, 0) / humans.length;
    const bots = makeBotEntries(pickBots(Math.max(0, size - humans.length)), avgPower, avgLevel);
    const entries = [...humans.map(e => ({ ...e, human: true, bot: null })), ...bots];
    this.clients.forEach((c, i) => { c.carId = i; });
    this.series = { round: 0, total: this.cfg.total, entries, pts: entries.map(() => 0), kills: entries.map(() => 0), zk: entries.map(() => 0) };
    this.sim = createSim(layout); this.sim.now = 0;
    log(`seri başladı ${this.code}: ${humans.length} oyuncu + ${bots.length} bot`);
    this.startRound();
  }
  startRound() {
    const s = this.series; s.round++;
    this.sim.startRound(s.entries.map(e => ({ ...e })));
    for (const c of this.clients) { const car = this.sim.cars[c.carId]; c.input = [0, 0, false]; c.lastSeq = -1; if (car) car.lastInput = null; }
    this.phase = 'playing'; this.events = []; this.tickN = 0; this.propSent = [];
    const cars = this.sim.cars.map(c => ({ id: c.id, name: c.name, cc: c.cc || null, carKey: c.carKey, loadout: c.loadout, tint: c.tint || null, human: c.human, isBot: c.isBot, maxHp: c.maxHp, nitroMax: c.nitroMax, pid: c.human ? s.entries[c.id].pid || null : null }));
    for (const c of this.clients) c.ws.send(JSON.stringify({ t: 'round', round: s.round, total: s.total, me: c.carId, cars, n: r3(this.sim.now), rs: r3(this.sim.roundStart), bal: { startProtect: BAL.startProtect } }));
  }
  tickPlay() {
    const sim = this.sim, inputs = {};
    for (const c of this.clients) inputs[c.carId] = c.input;
    sim.step(TICK, inputs);
    this.events.push(...sim.events); sim.events.length = 0;
    if (++this.tickN % SNAP_EVERY === 0 || sim.ended) this.snapshot();
    if (sim.ended) this.endRound();
  }
  snapshot() {
    const sim = this.sim;
    const c = sim.cars.map(k => { const p = k.pos, q = k.quat, v = k.vel; const fl = (k.alive ? 1 : 0) | (k.boosting ? 2 : 0) | (k.sinking ? 4 : 0) | (k.smoke ? 8 : 0) | (k.isBot ? 16 : 0) | ((k.thr || 0) > 0 ? 32 : 0);
      return [r2(p.x), r2(p.y), r2(p.z), r3(q.x), r3(q.y), r3(q.z), r3(q.w), r1(v.x), r1(v.y), r1(v.z), r1(k.hp), r1(k.time), fl, r2(k.steer), r1(k.fwdSpeed), r2(k.nitro), k.kills, k.zkills, k.combo]; });
    // zombiler 10 Hz; yürürken y istemcide zeminden hesaplanır, sadece uçarken y ve dönüş gönderilir
    let z;
    if ((this.tickN / SNAP_EVERY) % 2 === 0) { const ZS = { walk: 0, run: 1, fly: 2, dead: 3 };
      z = sim.zombies.map(o => { const a = [Math.round(o.x * 10), Math.round(o.z * 10), Math.round(o.dir * 100), ZS[o.state] | (o.punch ? 4 : 0), (o.spawnN || 0) & 255]; if (o.state === 'fly' || o.state === 'dead') a.push(Math.round(o.y * 10), Math.round(o.rx * 10), Math.round(o.rz * 10)); return a; }); }
    // devrilebilir eşyalar: yalnızca hareket edenler
    const p = []; this.propSent ||= [];
    sim.dynamic.forEach((d, k) => { const b = d.body; if (b.sleepState === 2) return; const ps = b.position, last = this.propSent[k]; if (last && Math.abs(last[0] - ps.x) + Math.abs(last[1] - ps.y) + Math.abs(last[2] - ps.z) < .03) return; this.propSent[k] = [ps.x, ps.y, ps.z]; p.push([k, r2(ps.x), r2(ps.y), r2(ps.z), r3(b.quaternion.x), r3(b.quaternion.y), r3(b.quaternion.z), r3(b.quaternion.w)]); });
    const m = { t: 's', n: r3(sim.now), c }; if (z) m.z = z; if (p.length) m.p = p; if (this.events.length) m.e = this.events;
    const msg = JSON.stringify(m);
    this.events = [];
    for (const cl of this.clients) { if (cl.ws.buffered > 256 * 1024) continue; cl.ws.send(msg); } // yavaş bağlantıyı boğma
  }
  endRound() {
    const sim = this.sim, s = this.series;
    const order = sim.placesOf();
    order.forEach((c, i) => { s.pts[c.id] += D.POINTS[i] || 0; s.kills[c.id] += c.kills; s.zk[c.id] += c.zkills; });
    const firstOut = sim.placeOrder[0] ? r1(sim.placeOrder[0].outAt - sim.roundStart) : null;
    const last = s.round >= s.total;
    this.broadcast({ t: 'rend', round: s.round, total: s.total, last, order: order.map(c => ({ id: c.id, kills: c.kills, zk: c.zkills })), pts: s.pts, kills: s.kills, firstOut, next: last ? null : RESULTS_WAIT });
    this.phase = 'results';
    if (last) { this.saveSeries(); setTimeout(() => this.close(), 2000); return; }
    this.resultsUntil = Date.now() + RESULTS_WAIT * 1000;
  }
  // seri bitti: gerçek oyunculara puan yaz (yalnızca kimliği doğrulanmışlara)
  saveSeries() {
    const s = this.series, keys = D.periodKeys();
    const win = s.entries.map((_, i) => i).sort((a, b) => s.pts[b] - s.pts[a] || s.kills[b] - s.kills[a])[0]; // istemcideki seri tablosuyla aynı sıralama
    const humans = s.entries.map((e, i) => ({ e, i })).filter(x => x.e.uid && x.e.human); // maçı bırakanlar puan almaz
    for (const { e, i } of humans) addPoints(e.uid, keys, s.pts[i], i === win).catch(err => log('puan yazılamadı ' + err.message));
    logMatch(this.code, s.entries.filter(e => e.human).length, s.entries.filter(e => !e.human).length, s.entries.map((e, i) => ({ n: e.name, uid: e.uid || null, bot: !e.human, pts: s.pts[i], k: s.kills[i], zk: s.zk[i] }))).catch(err => log('maç kaydı yazılamadı ' + err.message));
  }
  tick() {
    if (this.phase === 'lobby') this.tickLobby();
    else if (this.phase === 'playing') this.tickPlay();
    else if (this.phase === 'results' && Date.now() >= this.resultsUntil) this.startRound();
  }
}

// ---------------- bağlantılar ----------------
function onMessage(c, raw) {
  let m; try { m = JSON.parse(raw); } catch (e) { return; }
  if (!m || typeof m.t !== 'string') return;
  if (m.t === 'ping') return c.ws.send(JSON.stringify({ t: 'pong', c: m.c, n: c.room?.sim ? r3(c.room.sim.now) : 0 }));
  if (m.t === 'hello') {
    if (m.v !== PROTO) return c.ws.send(JSON.stringify({ t: 'err', m: 'version' }));
    c.entry = cleanEntry(m); c.layoutOk = m.layout === LAYOUT_HASH;
    c.blocked = new Set(Array.isArray(m.blocked) ? m.blocked.filter(x => typeof x === 'string' && /^[0-9a-f]{12}$/.test(x)).slice(0, 200) : []);
    c.pid = c.entry.pid = pidOf('anon:' + c.id);
    return verifyUser(m.token).then(uid => {
      c.userId = uid; c.entry.uid = uid; if (uid) c.pid = c.entry.pid = pidOf(uid);
      c.ws.send(JSON.stringify({ t: 'welcome', id: c.id, layoutOk: c.layoutOk, pid: c.pid }));
    });
  }
  if (!c.entry) return;
  if (m.t === 'in') { if (c.room?.phase === 'playing' && Array.isArray(m.i) && (m.s ?? 0) > c.lastSeq) { c.lastSeq = m.s ?? 0; c.input = [Math.max(-1, Math.min(1, +m.i[0] || 0)), Math.max(-1, Math.min(1, +m.i[1] || 0)), !!m.i[2]]; } return; }
  if (m.t === 'quick') {
    if (c.room) c.room.remove(c);
    // engellediğin ya da seni engelleyen oyuncuların odasına konmazsın
    const clash = r => r.clients.some(o => c.blocked.has(o.pid) || o.blocked?.has(c.pid));
    let room = [...rooms.values()].find(r => !r.priv && r.phase === 'lobby' && r.humans < MAX_PLAYERS && !clash(r));
    if (!room) room = new Room({ priv: false });
    room.add(c); return;
  }
  if (m.t === 'create') {
    if (c.room) c.room.remove(c);
    const cfg = { players: clampInt(m.cfg?.players, 2, 8, 6), bots: m.cfg?.bots !== false, total: [1, 3, 5].includes(+m.cfg?.total) ? +m.cfg.total : 3 };
    const room = new Room({ priv: true, cfg, owner: c }); room.add(c); return;
  }
  if (m.t === 'join') {
    const room = rooms.get(String(m.code || ''));
    if (!room || room.phase !== 'lobby') return c.ws.send(JSON.stringify({ t: 'err', m: 'noRoom' }));
    if (c.room && c.room !== room) c.room.remove(c);
    if (c.room !== room && !room.add(c)) c.ws.send(JSON.stringify({ t: 'err', m: 'full' }));
    return;
  }
  const room = c.room; if (!room) return;
  if (m.t === 'cfg' && room.owner === c && room.phase === 'lobby') {
    room.cfg = { players: clampInt(m.cfg?.players, Math.max(2, room.humans), 8, room.cfg.players), bots: m.cfg?.bots !== false, total: [1, 3, 5].includes(+m.cfg?.total) ? +m.cfg.total : room.cfg.total };
    room.lobbyState(); return;
  }
  if (m.t === 'start' && room.phase === 'lobby') {
    if (room.priv ? room.owner === c && (room.cfg.bots || room.humans >= 2) : EARLY_START) room.startSeries();
    return;
  }
  if (m.t === 'report' && typeof m.pid === 'string') {
    const e = room.series?.entries.find(x => x.pid === m.pid) || room.clients.find(o => o.pid === m.pid)?.entry;
    if (!e || e === c.entry || (c.reported ||= new Set()).has(m.pid)) return;
    c.reported.add(m.pid);
    const reason = ['name', 'cheat', 'other'].includes(m.reason) ? m.reason : 'other';
    log(`bildirim: ${c.entry.name} -> ${e.name} (${reason})`);
    reportPlayer({ reporter: c.userId || null, target: e.uid || null, target_nick: e.name, reason, room: room.code }).catch(err => log('bildirim yazılamadı ' + err.message));
    return;
  }
  if (m.t === 'leave') { room.remove(c); return; }
}

const server = http.createServer((req, res) => {
  // Render sağlık kontrolü ve basit durum
  if (req.url === '/' || req.url === '/health') { res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); res.end(JSON.stringify({ ok: true, proto: PROTO, layout: LAYOUT_HASH, rooms: rooms.size, players: [...rooms.values()].reduce((s, r) => s + r.humans, 0) })); return; }
  res.writeHead(404); res.end();
});
attach(server, ws => {
  const c = { id: nextClient++, ws, room: null, entry: null, input: [0, 0, false], lastSeq: -1, carId: null, msgs: 0, msgT: Date.now() };
  ws.on('message', raw => {
    // basit taşma koruması: saniyede 120 mesajdan fazlası yok sayılır
    const t = Date.now(); if (t - c.msgT > 1000) { c.msgT = t; c.msgs = 0; } if (++c.msgs > 120) return;
    try { onMessage(c, raw); } catch (e) { log('hata ' + e.stack); }
  });
  ws.on('close', () => { if (c.room) c.room.remove(c); });
});

// sabit adımlı döngü (60 Hz)
let acc = 0, lastT = process.hrtime.bigint();
setInterval(() => {
  const t = process.hrtime.bigint(); acc += Number(t - lastT) / 1e9; lastT = t;
  if (acc > .25) acc = .25; // takılma sonrası yakalamaya çalışıp donmasın
  while (acc >= TICK) { acc -= TICK; for (const r of rooms.values()) { try { r.tick(); } catch (e) { log('oda hatası ' + r.code + ' ' + e.stack); r.close(); } } }
}, 5);

function log(s) { console.log(new Date().toISOString().slice(11, 19), s); }
server.listen(PORT, () => log(`GRAVEWHEELS sunucusu :${PORT} (layout ${LAYOUT_HASH}, veritabanı ${dbEnabled ? 'açık' : 'kapalı'})`));
