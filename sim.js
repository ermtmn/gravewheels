// Oyunun "beyni": fizik, araçlar, hasar, zombiler, botlar ve tur kuralları.
// Ekran/DOM/three.js kullanmaz — aynı kod tarayıcıda (tek oyunculu) ve sunucuda (online) çalışır.
// Görsel taraf olayları (sim.events) okuyup efekt çizer.
import * as CANNON from 'cannon-es';
import { H, islandR, N, ES, HALFT } from './terrain.js';
import * as D from './data.js';

export const BAL = { maxRound: 240, hitCap: .35, sameHitImmune: 1.5, startProtect: 20, regenEvery: 5, regenPauseAfterHit: 3, killHeal: .6, itemDmgCap: .6, landingMax: 5, landingKeep: .85, zombies: 34 };
export const PERS = {
  hunter: { zombie: 1.5, attack: .6, push: .7, ambush: .3, flee: 1 },
  brawler: { zombie: .7, attack: 1.5, push: 1.1, ambush: .4, flee: .7 },
  sly: { zombie: .9, attack: .9, push: 1.6, ambush: 1.4, flee: 1 },
  careful: { zombie: 1.1, attack: .6, push: .8, ambush: .5, flee: 1.5 },
};
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const FWD = new CANNON.Vec3(0, 0, 1), UP = new CANNON.Vec3(0, 1, 0), RIGHT = new CANNON.Vec3(1, 0, 0), DOWN = new CANNON.Vec3(0, -1, 0);
export const edgeOf = (x, z) => Math.hypot(x, z) / islandR(Math.atan2(z, x));

// Collider listesinin kısa özeti: istemci ile sunucunun aynı adayı kullandığını doğrulamak için
export function layoutHash(colliders) { let h = 2166136261; const s = JSON.stringify(colliders.map(c => [c.he, c.p, c.mass])); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }

export function createSim({ colliders, carSpecs, spawns, ramps }) {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82 * 1.6, 0) });
  world.broadphase = new CANNON.SAPBroadphase(world); world.allowSleep = true; world.defaultContactMaterial.friction = .3;
  const PM = { ground: new CANNON.Material('ground'), car: new CANNON.Material('car'), prop: new CANNON.Material('prop') };
  world.addContactMaterial(new CANNON.ContactMaterial(PM.car, PM.car, { friction: .05, restitution: .35 }));
  world.addContactMaterial(new CANNON.ContactMaterial(PM.car, PM.ground, { friction: .25, restitution: .05 }));
  world.addContactMaterial(new CANNON.ContactMaterial(PM.car, PM.prop, { friction: .2, restitution: .2 }));

  // zemin
  const data = []; for (let i = 0; i < N; i++) { const row = []; for (let j = 0; j < N; j++) row.push(H(i * ES - HALFT, HALFT - j * ES)); data.push(row); }
  const hf = new CANNON.Body({ mass: 0, material: PM.ground }); hf.addShape(new CANNON.Heightfield(data, { elementSize: ES }));
  hf.quaternion.setFromEuler(-Math.PI / 2, 0, 0); hf.position.set(-HALFT, 0, HALFT); world.addBody(hf);
  // sabit ve devrilebilir eşyalar
  const dynamic = []; // { ci, body, start }
  colliders.forEach((c, ci) => {
    const b = new CANNON.Body({ mass: c.mass, material: PM[c.mat] }); b.addShape(new CANNON.Box(new CANNON.Vec3(...c.he)));
    b.position.set(...c.p); b.quaternion.set(...c.q);
    if (c.mass) { b.linearDamping = .2; b.angularDamping = .3; b.allowSleep = true; b.sleepSpeedLimit = .3; dynamic.push({ ci, body: b, start: { p: b.position.clone(), q: b.quaternion.clone() } }); }
    world.addBody(b);
  });

  const sim = { world, PM, cars: [], zombies: [], dynamic, ramps, spawns, now: 0, roundStart: 0, running: false, events: [], ended: false, endT: 0, placeOrder: [] };
  const emit = e => sim.events.push(e);
  const bodyToCar = new Map();

  // ---------------- araç ----------------
  class Car {
    constructor({ id, name, carKey, loadout, human, cc, level = 1, spawn, ai, tint }) {
      Object.assign(this, { id, name, carKey, loadout, human: !!human, cc, level, ai, tint }); this.isBot = !!ai;
      const def = D.CARS[carKey], info = carSpecs[def.model];
      this.info = info; this.st = D.computeStats(carKey, loadout);
      this.maxHp = this.st.hp; this.hp = this.maxHp; this.time = 60; this.kills = 0; this.zkills = 0; this.alive = true; this.combo = 0; this.comboT = 0;
      this.nitro = 1; this.nitroMax = 1 + this.st.nitroCap; this.lastHit = null; this.lastHitT = -99; this.flipT = 0; this.stuckT = 0; this.zAttackT = 0; this.steer = 0; this.immune = {};
      this.halfL = info.len / 2; this.halfW = info.wid / 2;
      const body = new CANNON.Body({ mass: this.st.mass, material: PM.car });
      const bh = (info.bodyMaxY - info.wy) / 2 * .85;
      body.addShape(new CANNON.Box(new CANNON.Vec3(this.halfW * .9, bh, this.halfL * .92)), new CANNON.Vec3(0, (info.wy + bh + .1) - info.origin.y, (info.bodyMinZ + info.bodyMaxZ) / 2 - info.origin.z));
      body.position.set(spawn.x, H(spawn.x, spawn.z) + 1.4, spawn.z);
      body.quaternion.setFromEuler(0, spawn.heading, 0);
      body.angularDamping = .45; body.linearDamping = .05; body.allowSleep = false;
      const v = new CANNON.RaycastVehicle({ chassisBody: body, indexRightAxis: 0, indexUpAxis: 1, indexForwardAxis: 2 });
      const wopt = { radius: info.r, directionLocal: new CANNON.Vec3(0, -1, 0), suspensionStiffness: 38, suspensionRestLength: .38, frictionSlip: this.st.grip, dampingRelaxation: 2.4, dampingCompression: 4.5, maxSuspensionForce: 1e6, rollInfluence: .015, axleLocal: new CANNON.Vec3(-1, 0, 0), maxSuspensionTravel: .3, customSlidingRotationalSpeed: -30, useCustomSlidingRotationalSpeed: true };
      const cy = info.wy - info.origin.y + .3;
      for (const [x, z] of [[info.wx, info.fz], [-info.wx, info.fz], [info.wx, info.bz], [-info.wx, info.bz]]) v.addWheel({ ...wopt, chassisConnectionPointLocal: new CANNON.Vec3(x, cy, z - info.origin.z) });
      v.addToWorld(world);
      this.body = body; this.v = v; bodyToCar.set(body.id, this);
      body.addEventListener('collide', e => onCollide(this, e));
    }
    get pos() { return this.body.position; }
    get quat() { return this.body.quaternion; }
    get vel() { return this.body.velocity; }
    get heading() { const f = this.body.quaternion.vmult(FWD); return Math.atan2(f.x, f.z); }
    get fwdSpeed() { return this.body.velocity.dot(this.body.quaternion.vmult(FWD)); }
    drive(thr, steer, boost, dt) {
      const v = this.v, sp = this.fwdSpeed;
      if (!this.alive) { for (let i = 0; i < 4; i++) { v.applyEngineForce(0, i); v.setBrake(600, i); } this.boosting = false; return; }
      thr = clamp(+thr || 0, -1, 1); steer = clamp(+steer || 0, -1, 1);
      const useBoost = !!boost && this.nitro > .02;
      if (useBoost) this.nitro = Math.max(0, this.nitro - dt * .5); else this.nitro = Math.min(this.nitroMax, this.nitro + dt * .1 * (1 + this.st.nitroCap));
      const top = this.st.top * (useBoost ? 1.35 : 1);
      let force = 0, brake = 0;
      const BR = 4200 * this.st.mass / 1000;
      if (thr > 0) { if (sp < -1.5) brake = BR; else if (sp < top) force = -this.st.engine * thr * (useBoost ? 2 : 1); }
      else if (thr < 0) { if (sp > 1.5) brake = BR; else if (sp > -11) force = this.st.engine * .75 * -thr; }
      else brake = 160 * this.st.mass / 1000;
      const awd = this.carKey === 'Truck';
      for (let i = 0; i < 4; i++) { v.setBrake(brake * (i < 2 ? .6 : 1), i); v.applyEngineForce(i >= 2 || awd ? force : 0, i); }
      const maxSteer = .6 - clamp(Math.abs(sp) / 40, 0, 1) * .38;
      this.steer = lerp(this.steer, steer * maxSteer, Math.min(1, dt * 10));
      v.setSteeringValue(this.steer, 0); v.setSteeringValue(this.steer, 1);
      const down = this.body.quaternion.vmult(DOWN); this.body.applyForce(down.scale(Math.abs(sp) * this.st.mass * .25));
      this.boosting = useBoost; this.thr = thr;
    }
    damage(n, by) {
      if (!this.alive || n <= 0) return;
      const now = sim.now;
      if (by) {
        if (now - sim.roundStart < BAL.startProtect) return; // ilk 20 sn araçlar birbirine hasar vermez
        if (now - (this.immune[by.id] ?? -9) < BAL.sameHitImmune) return; // aynı rakipten 1,5 sn koruma
        this.immune[by.id] = now;
        n = Math.min(n, this.maxHp * BAL.hitCap); // tek vuruş tavanı
      }
      this.lastDmgT = now;
      this.hp -= n; if (by) { this.lastHit = by; this.lastHitT = now; }
      emit({ t: 'dmg', id: this.id, n: Math.round(n * 10) / 10, by: by ? by.id : -1 });
      if (this.hp <= 0) this.eliminate('wreck');
    }
    eliminate(how) {
      if (!this.alive) return;
      const now = sim.now;
      this.alive = false; this.hp = Math.max(0, this.hp); this.outAt = now; sim.placeOrder.push(this);
      const killer = this.lastHit && now - this.lastHitT < 6 && this.lastHit.alive ? this.lastHit : null;
      if (killer) { killer.kills++; killer.hp = Math.min(killer.maxHp, killer.hp + killer.maxHp * BAL.killHeal); killer.time += 10; }
      if (how === 'sea') { this.sinking = true; this.body.linearDamping = .85; } else this.smoke = true;
      emit({ t: 'out', id: this.id, how, killer: killer ? killer.id : -1 });
    }
    dispose() { this.v.removeFromWorld(world); bodyToCar.delete(this.body.id); }
  }

  // ---------------- çarpışma hasarı ----------------
  const pairT = new Map();
  function onCollide(self, e) {
    const other = bodyToCar.get(e.body.id);
    if (!other) {
      const iv = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (e.body.mass === 0 && iv > 10 && sim.now - (self.wallT || 0) > .6) { self.wallT = sim.now; const ground = e.body.material === PM.ground; self.damage(Math.min(ground ? BAL.landingMax : 30, (iv - 10) * 1.4 * (1 - self.st.armor)), null); }
      return;
    }
    if (self.body.id > other.body.id) return;
    const key = self.body.id + ':' + other.body.id; if (sim.now - (pairT.get(key) || -9) < .45) return; pairT.set(key, sim.now);
    resolveHit(self, other);
  }
  function resolveHit(a, b) {
    const pa = a.body.position, pb = b.body.position;
    const n = new CANNON.Vec3(pb.x - pa.x, 0, pb.z - pa.z); const dist = n.length(); if (dist < .01) return; n.scale(1 / dist, n);
    const va = Math.max(0, a.body.velocity.dot(n)), vb = Math.max(0, -b.body.velocity.dot(n)), impact = va + vb;
    if (impact < 3) return;
    const hitBy = (att, vic, share, dirToVic, sign) => {
      if (share <= 0) return 0;
      const fA = att.body.quaternion.vmult(FWD), rA = att.body.quaternion.vmult(RIGHT), fV = vic.body.quaternion.vmult(FWD);
      const front = fA.dot(dirToVic), side = Math.abs(rA.dot(dirToVic));
      let mult = 1;
      if (front > .65) mult += Math.min(BAL.itemDmgCap, att.st.frontDmg + (front > .9 ? att.st.lanceDmg : 0));
      let dmg = (impact - 3) * 2.2 * Math.sqrt(att.st.mass / vic.st.mass) * share * mult;
      const headOn = fV.dot(dirToVic) < -.65;
      dmg *= (1 - vic.st.armor) * (1 - (headOn ? vic.st.frontArmor : 0));
      if (side > .7 && att.st.sideDmg) dmg += att.st.sideDmg;
      if (vic.st.power < att.st.power - 20) dmg *= .75; // güç farkı koruması
      if (front > .65 && att.st.knock) { const imp = n.clone().scale(sign * impact * vic.st.mass * .35 * att.st.knock); imp.y = impact * vic.st.mass * .08 * att.st.knock; vic.body.applyImpulse(imp); }
      return dmg;
    };
    const toA = n.clone().scale(-1);
    const dB = hitBy(a, b, va / impact, n, 1), dA = hitBy(b, a, vb / impact, toA, -1);
    emit({ t: 'hit', a: a.id, b: b.id, x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 + .6, z: (pa.z + pb.z) / 2, k: Math.round(impact) });
    b.damage(dB + dA * .2 * (1 - b.st.armor), a); a.damage(dA + dB * .2 * (1 - a.st.armor), b);
  }

  // ---------------- zombiler ----------------
  for (let i = 0; i < BAL.zombies; i++) sim.zombies.push({ i, kind: i % 4, x: 0, z: 0, y: 0, vx: 0, vy: 0, vz: 0, dir: Math.random() * 6, t: 0, spin: 0, rx: 0, rz: 0, state: 'walk', punch: false });
  function spawnZombie(z, anywhere) {
    for (let k = 0; k < 40; k++) {
      const a = Math.random() * 6.28, s = Math.sqrt(Math.random()) * .82, R = islandR(a) * s, x = Math.cos(a) * R, zz = Math.sin(a) * R;
      if (H(x, zz) < .6) continue;
      if (!anywhere && sim.cars.some(c => c.human && c.alive && Math.hypot(x - c.pos.x, zz - c.pos.z) < 30)) continue;
      Object.assign(z, { x, z: zz, y: H(x, zz), state: 'walk', t: 0, rx: 0, rz: 0, punch: false }); z.spawnN = (z.spawnN || 0) + 1; return;
    }
  }
  function killZombie(z, c) {
    z.state = 'fly'; const s = Math.abs(c.fwdSpeed), h = c.heading, dir = Math.sign(c.fwdSpeed);
    z.vx = Math.sin(h) * s * .9 * dir + (Math.random() - .5) * 5; z.vz = Math.cos(h) * s * .9 * dir + (Math.random() - .5) * 5; z.vy = 6 + s * .45; z.spin = (Math.random() - .5) * 14;
    c.zkills++; c.combo++; c.comboT = 2.4; const gain = D.zombieTime(c.level) + Math.min(4, c.combo - 1); c.time += gain;
    emit({ t: 'zkill', z: z.i, id: c.id, gain, combo: c.combo, x: z.x, z2: z.z });
  }
  function updateZombies(dt) {
    for (const z of sim.zombies) {
      if (z.state === 'walk' || z.state === 'run') {
        let target = null, td = 20;
        for (const c of sim.cars) if (c.alive) { const d = Math.hypot(c.pos.x - z.x, c.pos.z - z.z); if (d < td) { td = d; target = c; } }
        if (target) { z.dir = Math.atan2(target.pos.x - z.x, target.pos.z - z.z); z.state = 'run'; }
        else { z.state = 'walk'; z.t -= dt; if (z.t < 0) { z.dir += (Math.random() - .5) * 2; z.t = 2 + Math.random() * 3; } }
        z.punch = !!target && td < 2.6;
        const sp = z.state === 'run' ? 3.2 : 1.1, nx = z.x + Math.sin(z.dir) * sp * dt, nz = z.z + Math.cos(z.dir) * sp * dt;
        if (H(nx, nz) > .5) { z.x = nx; z.z = nz; } else z.dir += Math.PI * .7;
        z.y = H(z.x, z.z);
        for (const c of sim.cars) {
          if (!c.alive) continue;
          const dx = z.x - c.pos.x, dz = z.z - c.pos.z; if (dx * dx + dz * dz > 49) continue;
          const h = c.heading, lx = dx * Math.cos(h) - dz * Math.sin(h), lz = dx * Math.sin(h) + dz * Math.cos(h);
          const sp2 = c.fwdSpeed, reach = c.st.reach + c.st.zReach;
          if (Math.abs(sp2) > 3.5 && Math.abs(lx) < c.halfW + .4 + c.st.zReach && lz > -c.halfL - .4 && lz < c.halfL + .5 + reach) { killZombie(z, c); break; }
          if (Math.abs(sp2) < 2 && Math.hypot(dx, dz) < c.halfL + .8) { c.zAttackT += dt; if (c.zAttackT > 1) { c.damage(3 * dt * 4 * (1 - c.st.armor), null); c.zAttackT = .75; emit({ t: 'zattack', id: c.id }); } }
        }
      } else if (z.state === 'fly') {
        z.vy -= 22 * dt; z.x += z.vx * dt; z.z += z.vz * dt; z.y += z.vy * dt; z.rx += z.spin * dt; z.rz += z.spin * .6 * dt;
        const gh = Math.max(H(z.x, z.z), -1);
        if (z.y <= gh && z.vy < 0) { z.y = gh; z.state = 'dead'; z.t = 3.5; z.rx = z.rz = 0; if (gh > 0) emit({ t: 'blood', x: z.x, z: z.z }); }
      } else if (z.state === 'dead') { z.t -= dt; if (z.t < 1) z.y -= dt * .8; if (z.t <= 0) spawnZombie(z, false); }
    }
  }

  // ---------------- bot zekası (utility AI) ----------------
  function zombieTarget(c) {
    let best = null, bs = -1;
    for (const z of sim.zombies) {
      if (z.state !== 'walk' && z.state !== 'run') continue;
      const d = Math.hypot(z.x - c.pos.x, z.z - c.pos.z); if (d > 70) continue;
      let n = 0; for (const o of sim.zombies) if ((o.state === 'walk' || o.state === 'run') && Math.abs(o.x - z.x) < 8 && Math.abs(o.z - z.z) < 8) n++;
      const sc = n / (1 + d / 18);
      if (sc > bs) { bs = sc; best = z; }
    }
    return { z: best, score: bs };
  }
  function botThink(c) {
    const a = c.ai, P = PERS[a.pers], hpR = c.hp / c.maxHp, opts = [];
    const enemies = sim.cars.filter(o => o !== c && o.alive);
    const fightOn = sim.now - sim.roundStart > BAL.startProtect;
    let nearest = null, nd = 1e9; for (const o of enemies) { const d = Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z); if (d < nd) { nd = d; nearest = o; } }
    if (hpR < .35 && nearest && nd < 30) opts.push({ s: 2.2 * P.flee * (1 - hpR), mode: 'flee', from: nearest });
    const zt = zombieTarget(c); if (zt.z) opts.push({ s: P.zombie * (.6 + zt.score) * (c.time < 30 ? 2.2 : 1), mode: 'zombie', target: zt.z });
    if (fightOn) for (const o of enemies) {
      const d = Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z); if (d > 55) continue;
      const oh = o.hp / o.maxHp, oe = edgeOf(o.pos.x, o.pos.z), me = edgeOf(c.pos.x, c.pos.z);
      if (oh < .3) opts.push({ s: P.attack * 1.8 * (1 - d / 55) * (.5 + hpR), mode: 'attack', target: o });
      if (oe > .78 && me < oe) opts.push({ s: P.push * 1.7 * (1 - d / 55), mode: 'push', target: o });
      opts.push({ s: P.attack * .7 * (1 - d / 55) * hpR, mode: 'attack', target: o });
    }
    if (fightOn && nearest && nd < 40 && nd > 15 && ramps.length) { const r = ramps.reduce((m, r) => Math.hypot(r.x - c.pos.x, r.z - c.pos.z) < Math.hypot(m.x - c.pos.x, m.z - c.pos.z) ? r : m); if (Math.hypot(r.x - c.pos.x, r.z - c.pos.z) < 30) opts.push({ s: P.ambush * .9, mode: 'ambush', ramp: r, target: nearest }); }
    if (edgeOf(c.pos.x, c.pos.z) > .8 && nearest && nd < 18) opts.push({ s: 2.0, mode: 'protect', target: nearest });
    opts.sort((x, y) => y.s - x.s);
    const best = opts[0] || { mode: 'zombie', target: null };
    if (best.mode !== a.mode) a.modeT = sim.now;
    a.from = null; a.ramp = null; Object.assign(a, best);
  }
  function botInput(c, dt) {
    const a = c.ai; a.t -= dt;
    const skill = a.skill;
    if (a.t <= 0 || (a.target && (a.target.alive === false || (a.target.state && a.target.state !== 'walk' && a.target.state !== 'run')))) { a.t = .7 - .45 * skill + Math.random() * .3; botThink(c); }
    const h = c.heading, px = c.pos.x, pz = c.pos.z;
    let tx = 0, tz = 0, thr = 1, boost = false, commit = false;
    const T = a.target;
    if (a.mode === 'flee' && a.from) {
      const ax = px - a.from.pos.x, az = pz - a.from.pos.z, l = Math.hypot(ax, az) || 1;
      tx = px + ax / l * 20 - px * .25; tz = pz + az / l * 20 - pz * .25; boost = c.nitro > .3;
      const r = ramps.find(r => Math.hypot(r.x - px, r.z - pz) < 22); if (r) { tx = r.x - Math.sin(r.rot) * 6; tz = r.z - Math.cos(r.rot) * 6; }
    } else if (a.mode === 'ambush' && a.ramp) {
      const r = a.ramp, wx = r.x + Math.sin(r.rot) * 14, wz = r.z + Math.cos(r.rot) * 14;
      const dW = Math.hypot(wx - px, wz - pz), dE = T ? Math.hypot(T.pos.x - px, T.pos.z - pz) : 99;
      if (dE < 14) { tx = T.pos.x + T.vel.x * .4; tz = T.pos.z + T.vel.z * .4; boost = true; commit = true; }
      else if (dW > 4) { tx = wx; tz = wz; } else { tx = T ? T.pos.x : px; tz = T ? T.pos.z : pz; thr = 0; }
    } else if (T && T.pos) {
      const lead = .35 + .35 * skill;
      tx = T.pos.x + T.vel.x * lead; tz = T.pos.z + T.vel.z * lead;
      const d = Math.hypot(tx - px, tz - pz);
      if (a.mode === 'push') { const oe = edgeOf(T.pos.x, T.pos.z), l = Math.hypot(T.pos.x, T.pos.z) || 1, ox = T.pos.x / l, oz = T.pos.z / l; if (d > 10 && edgeOf(px, pz) > oe - .05) { tx = T.pos.x - ox * 10; tz = T.pos.z - oz * 10; } else commit = true; }
      if (a.mode === 'protect') { tx = T.pos.x * .5; tz = T.pos.z * .5; }
      if (a.mode === 'attack' && d < 25) commit = true;
      boost = commit && d < 28 && c.nitro > .35;
    } else if (T) { tx = T.x; tz = T.z; }
    let desired = Math.atan2(tx - px, tz - pz);
    const distT = Math.hypot(tx - px, tz - pz);
    const look = d => H(px + Math.sin(h) * d, pz + Math.cos(h) * d);
    const danger = look(8) < .5 || look(15) < .3;
    if (danger && !(commit && distT < 9)) { desired = Math.atan2(-px, -pz); boost = false; }
    let diff = wrap(desired - h) + (Math.random() - .5) * .3 * (1 - skill), st = clamp(diff * 2.2, -1, 1);
    if (a.rev > 0) { a.rev -= dt; return [-1, -Math.sign(diff || 1), false]; }
    if (thr !== 0 && Math.abs(c.fwdSpeed) < 1.5) { c.stuckT += dt; if (c.stuckT > 1.4) { a.rev = 1.1; c.stuckT = 0; } } else c.stuckT = 0;
    if (Math.abs(diff) > 2.3 && Math.abs(c.fwdSpeed) < 6) { thr = -.8; st = -Math.sign(diff); }
    if (danger && Math.abs(diff) > 1) thr = .4;
    if (Math.abs(diff) > .35) boost = false;
    return [thr, st, boost];
  }

  // ---------------- tur akışı ----------------
  // entries: [{ name, carKey, loadout, human, cc, level, tint, bot: { pers, skill } | null }]
  sim.startRound = entries => {
    for (const c of sim.cars) c.dispose(); sim.cars.length = 0; sim.placeOrder = []; pairT.clear();
    for (const p of dynamic) { p.body.position.copy(p.start.p); p.body.quaternion.copy(p.start.q); p.body.velocity.setZero(); p.body.angularVelocity.setZero(); p.body.wakeUp(); }
    const sp = [...spawns].sort(() => Math.random() - .5);
    entries.forEach((e, i) => sim.cars.push(new Car({ ...e, id: i, spawn: sp[i % sp.length], ai: e.bot ? { t: 0, pers: e.bot.pers, skill: e.bot.skill, rev: 0 } : null })));
    for (const z of sim.zombies) spawnZombie(z, true);
    sim.roundStart = sim.now; sim.running = true; sim.ended = false; sim.endT = 0; sim.events.length = 0;
  };
  // Bağlantısı kopan oyuncunun aracını bot sürer
  sim.makeBot = (c, skill = .6) => { c.ai = { t: 0, pers: 'hunter', skill, rev: 0 }; c.isBot = true; };
  sim.placesOf = () => { const alive = sim.cars.filter(c => c.alive).sort((a, b) => b.time - a.time); return [...alive, ...[...sim.placeOrder].reverse()]; };
  // inputs: car.id -> [thr, steer, boost] (insan oyuncular); botlar kendi karar verir
  sim.step = (dt, inputs = {}) => {
    sim.now += dt;
    if (!sim.running) return;
    for (const c of sim.cars) {
      let inp = [0, 0, false];
      if (c.alive) inp = c.ai ? botInput(c, dt) : (inputs[c.id] || c.lastInput || [0, 0, false]);
      if (!c.ai) c.lastInput = inp;
      c.drive(inp[0], inp[1], inp[2], dt);
    }
    world.step(1 / 60, dt, 4);
    for (const c of sim.cars) {
      if (!c.alive && c.sinking) { c.body.velocity.y = Math.max(c.body.velocity.y, -.6); c.body.angularVelocity.set(Math.sin(sim.now * 2.1) * .5, 0, Math.cos(sim.now * 1.7) * .5); continue; }
      if (!c.alive) continue;
      c.comboT -= dt; if (c.comboT <= 0) c.combo = 0;
      c.time -= dt;
      if (Math.abs(c.fwdSpeed) > 2 && sim.now - (c.lastDmgT ?? -9) > BAL.regenPauseAfterHit && c.hp < c.maxHp) { c.regenAcc = (c.regenAcc || 0) + dt; if (c.regenAcc >= BAL.regenEvery) { c.regenAcc = 0; c.hp = Math.min(c.maxHp, c.hp + 1); emit({ t: 'regen', id: c.id }); } }
      const air = c.v.wheelInfos.every(w => !w.isInContact);
      if (air) { c.airT = (c.airT || 0) + dt; if (c.airT > .15) c.airVel ||= { x: c.body.velocity.x, z: c.body.velocity.z }; }
      else { if (c.airVel && c.airT > .3) { const hv = Math.hypot(c.body.velocity.x, c.body.velocity.z), av = Math.hypot(c.airVel.x, c.airVel.z) * BAL.landingKeep; if (hv < av) { const k = av / Math.max(hv, .01); const f = c.body.quaternion.vmult(FWD); if (hv < 1) { c.body.velocity.x = f.x * av; c.body.velocity.z = f.z * av; } else { c.body.velocity.x *= k; c.body.velocity.z *= k; } } } c.airT = 0; c.airVel = null; }
      if (c.pos.y < -1.3) c.eliminate('sea');
      else if (c.time <= 0) { c.time = 0; c.eliminate('time'); }
      const up = c.body.quaternion.vmult(UP);
      if (up.y < .35) { c.flipT += dt; if (c.flipT > 2.2) { c.flipT = 0; const hh = c.heading; c.body.quaternion.setFromEuler(0, hh, 0); c.body.position.y += 2; c.body.velocity.setZero(); c.body.angularVelocity.setZero(); c.damage(5, null); emit({ t: 'flip', id: c.id }); } } else c.flipT = 0;
    }
    updateZombies(dt);
    // tur sonu: tek kişi kaldı, süre doldu ya da hayatta gerçek oyuncu kalmadı (botlar için beklemeden biter)
    const alive = sim.cars.filter(c => c.alive);
    const humansAlive = alive.some(c => c.human && !c.isBot);
    if (!sim.ended && (alive.length <= 1 || !humansAlive || sim.now - sim.roundStart > BAL.maxRound)) { if (!sim.endT) sim.endT = sim.now; if (sim.now - sim.endT > 1.6) { sim.ended = true; sim.running = false; emit({ t: 'end' }); } }
  };
  return sim;
}

// Botlar için ekipman ve kimlik (oyuncu gücüne yakın — eşleştirme dengesi)
export function botLoadout(power) {
  const lo = {}; let p = 0; const slots = Object.keys(D.SLOTS).sort(() => Math.random() - .5);
  for (const s of slots) { if (p >= power + 8) break; const types = Object.keys(D.ITEMS).filter(k => D.ITEMS[k].slot === s); const lvl = clamp(Math.round(power / 25 + (Math.random() - .3)), 1, 3); if (p + D.RARITY[lvl - 1].power > power + 14) continue; lo[s] = { type: types[Math.floor(Math.random() * types.length)], level: lvl }; p += D.RARITY[lvl - 1].power; }
  return lo;
}
export const TINTS = ['#ff4a3a', '#3a8bff', '#7ad13a', '#c45cff', '#ffcf3a', '#ff8ad8', '#40e0d0'];
export function makeBotEntries(list, power, level) {
  const pers = Object.keys(PERS);
  return list.map((b, i) => ({ name: b.name, cc: b.cc, human: false, level, carKey: ['Sports', 'Pickup', 'Truck'][Math.floor(Math.random() * 3)], loadout: botLoadout(power), tint: TINTS[i % TINTS.length], bot: { pers: pers[Math.floor(Math.random() * pers.length)], skill: clamp(D.botSkill(level) + (Math.random() - .5) * .2, .2, 1) } }));
}
