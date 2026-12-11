// Online bağlantı: sunucuya tuş bilgisini yollar, gelen durumları ara değerleyerek (interpolation) gösterir.
// Rakipler 100 ms geriden yumuşak çizilir; kendi aracın ise en son durumdan ileri tahmin edilir (gecikme hissi azalır).
import * as THREE from 'three';
import { H } from './terrain.js';

export const PROTO = 1;
const INTERP = .1; // rakipler için gösterim gecikmesi (sn)
const ZSTATE = ['walk', 'run', 'fly', 'dead'];
const FWD = new THREE.Vector3(0, 0, 1);
const tmpQ = new THREE.Quaternion(), tmpQ2 = new THREE.Quaternion(), tmpV = new THREE.Vector3();
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

class RemoteCar {
  constructor(d) {
    Object.assign(this, d);
    this.pos = new THREE.Vector3(); this.quat = new THREE.Quaternion(); this.vel = new THREE.Vector3();
    this.hp = d.maxHp; this.time = 60; this.nitro = 1; this.alive = true; this.kills = 0; this.zkills = 0; this.combo = 0; this.steer = 0; this.fwdSpeed = 0;
    this.ready = false;
  }
  get heading() { tmpV.copy(FWD).applyQuaternion(this.quat); return Math.atan2(tmpV.x, tmpV.z); }
  apply(a) { // a: sunucudaki dizi
    this.hp = a[10]; this.time = a[11]; const f = a[12];
    if (this.alive && !(f & 1)) this.outAt = this._now;
    this.alive = !!(f & 1); this.boosting = !!(f & 2); this.sinking = !!(f & 4); this.smoke = !!(f & 8); this.isBot = !!(f & 16); this.thr = f & 32 ? 1 : 0;
    this.steer = a[13]; this.fwdSpeed = a[14]; this.nitro = a[15]; this.kills = a[16]; this.zkills = a[17]; this.combo = a[18];
  }
}

export function createNet(url, hooks) {
  const net = { url, connected: false, cars: [], zombies: [], props: [], roundStart: 0, me: -1, rtt: .08, phase: 'idle', layoutOk: true };
  let ws = null, offset = 0, offsetInit = false, snaps = [], zsnaps = [], seq = 0, sendAcc = 0, pingAcc = 0, lastInput = null;
  const local = () => performance.now() / 1000;
  net.now = () => local() + offset;

  net.connect = (hello) => new Promise((resolve, reject) => {
    let done = false;
    try { ws = new WebSocket(url); } catch (e) { reject(e); return; }
    const to = setTimeout(() => { if (!done) { done = true; try { ws.close(); } catch (e) { } reject(new Error('timeout')); } }, 9000);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: PROTO, ...hello }));
    ws.onerror = () => { if (!done) { done = true; clearTimeout(to); reject(new Error('connect')); } };
    ws.onclose = () => { net.connected = false; if (!done) { done = true; clearTimeout(to); reject(new Error('closed')); } else hooks.onClose?.(); };
    ws.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.t === 'welcome') { net.connected = true; net.layoutOk = m.layoutOk; if (!done) { done = true; clearTimeout(to); resolve(net); } return; }
      if (m.t === 'err' && !done) { done = true; clearTimeout(to); reject(new Error(m.m)); return; }
      onMsg(m);
    };
  });
  const send = m => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
  net.send = send;
  net.leave = () => { try { send({ t: 'leave' }); ws?.close(); } catch (e) { } ws = null; net.connected = false; };

  function syncClock(n, isPong) {
    // sunucu saatini tahmin et: en düşük gecikmeli örneğe yaklaş
    const est = n - local() + (isPong ? net.rtt / 2 : net.rtt / 2);
    if (!offsetInit) { offset = est; offsetInit = true; } else offset += (est - offset) * (est > offset ? .3 : .02);
  }
  function onMsg(m) {
    switch (m.t) {
      case 'pong': { const r = local() - m.c; net.rtt += (r - net.rtt) * .2; if (m.n) syncClock(m.n, true); break; }
      case 'lobby': net.phase = 'lobby'; hooks.onLobby?.(m); break;
      case 'round': {
        net.phase = 'playing'; net.me = m.me; net.roundStart = m.rs; offsetInit = false; syncClock(m.n);
        net.cars = m.cars.map(d => new RemoteCar(d)); snaps = []; zsnaps = []; net.props = [];
        hooks.onRound?.(m); break;
      }
      case 's': {
        syncClock(m.n);
        snaps.push({ n: m.n, c: m.c }); if (snaps.length > 30) snaps.shift();
        if (m.z) { zsnaps.push({ n: m.n, z: m.z }); if (zsnaps.length > 10) zsnaps.shift(); }
        if (m.p) for (const p of m.p) net.props[p[0]] = { p: { x: p[1], y: p[2], z: p[3] }, q: { x: p[4], y: p[5], z: p[6], w: p[7] } };
        for (const c of net.cars) c._now = m.n;
        for (let i = 0; i < net.cars.length; i++) net.cars[i].apply(m.c[i]);
        if (m.e) for (const e of m.e) hooks.onEvent?.(e);
        break;
      }
      case 'rend': net.phase = 'results'; hooks.onRoundEnd?.(m); break;
      case 'err': hooks.onError?.(m.m); break;
    }
  }

  // her karede: tuşları gönder, araç/zombi konumlarını ara değerle
  net.update = (dt, input) => {
    if (!ws) return;
    if (local() - pingAcc > 1) { pingAcc = local(); send({ t: 'ping', c: local() }); } // gerçek saate göre (kare hızından bağımsız)
    if (net.phase === 'playing' && input) {
      const el = local() - sendAcc;
      const changed = !lastInput || input.some((v, i) => v !== lastInput[i]);
      if (el >= 1 / 30 && (changed || el >= .1)) { sendAcc = local(); lastInput = input.slice(); send({ t: 'in', s: seq++, i: input }); }
    }
    if (!snaps.length) return;
    const now = net.now(), rt = now - INTERP;
    // rakipler: iki durum arasında ara değer
    let a = snaps[0], b = snaps[snaps.length - 1];
    for (let i = snaps.length - 1; i > 0; i--) if (snaps[i - 1].n <= rt) { a = snaps[i - 1]; b = snaps[i]; break; }
    const k = b.n > a.n ? Math.min(1, Math.max(0, (rt - a.n) / (b.n - a.n))) : 1;
    const latest = snaps[snaps.length - 1];
    for (let i = 0; i < net.cars.length; i++) {
      const c = net.cars[i];
      if (i === net.me) {
        // kendi aracın: en son durum + hız × (gecikme yarısı + yaş), yumuşatarak
        const s = latest.c[i], ahead = Math.min(.25, net.rtt / 2 + Math.max(0, now - latest.n));
        const tx = s[0] + s[7] * ahead, ty = s[1] + s[8] * ahead, tz = s[2] + s[9] * ahead;
        tmpQ.set(s[3], s[4], s[5], s[6]);
        if (!c.ready) { c.pos.set(tx, ty, tz); c.quat.copy(tmpQ); c.ready = true; }
        else { const f = 1 - Math.pow(.0005, dt); c.pos.x += (tx - c.pos.x) * f; c.pos.y += (ty - c.pos.y) * f; c.pos.z += (tz - c.pos.z) * f; c.quat.slerp(tmpQ, f); if (c.pos.distanceTo(tmpV.set(tx, ty, tz)) > 6) c.pos.set(tx, ty, tz); }
        c.vel.set(s[7], s[8], s[9]);
      } else {
        const sa = a.c[i], sb = b.c[i]; if (!sa || !sb) continue;
        c.pos.set(sa[0] + (sb[0] - sa[0]) * k, sa[1] + (sb[1] - sa[1]) * k, sa[2] + (sb[2] - sa[2]) * k);
        tmpQ.set(sa[3], sa[4], sa[5], sa[6]); tmpQ2.set(sb[3], sb[4], sb[5], sb[6]); c.quat.slerpQuaternions(tmpQ, tmpQ2, k);
        c.vel.set(sb[7], sb[8], sb[9]); c.ready = true;
      }
    }
    // zombiler (10 Hz)
    if (zsnaps.length) {
      let za = zsnaps[0], zb = zsnaps[zsnaps.length - 1];
      for (let i = zsnaps.length - 1; i > 0; i--) if (zsnaps[i - 1].n <= rt) { za = zsnaps[i - 1]; zb = zsnaps[i]; break; }
      const zk = zb.n > za.n ? Math.min(1, Math.max(0, (rt - za.n) / (zb.n - za.n))) : 1;
      for (let i = 0; i < zb.z.length; i++) {
        const A = za.z[i], B = zb.z[i]; const z = net.zombies[i] || (net.zombies[i] = { x: 0, y: 0, z: 0 });
        const same = A && A[4] === B[4], st = (same && zk < .5 ? A : B)[3];
        const x = same ? A[0] + (B[0] - A[0]) * zk : B[0], zz = same ? A[1] + (B[1] - A[1]) * zk : B[1];
        z.x = x / 10; z.z = zz / 10; z.dir = same ? A[2] / 100 + wrap(B[2] / 100 - A[2] / 100) * zk : B[2] / 100;
        z.state = ZSTATE[st & 3]; z.punch = !!(st & 4); z.spawnN = B[4];
        if (B.length > 5) { const ya = A && A.length > 5 && same ? A[5] : B[5]; z.y = (ya + (B[5] - ya) * zk) / 10; z.rx = B[6] / 10; z.rz = B[7] / 10; }
        else { z.y = H(z.x, z.z); z.rx = z.rz = 0; }
      }
    }
  };
  return net;
}
