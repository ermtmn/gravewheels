import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { buildWorld, H, islandR } from './world.js';
import * as D from './data.js';
import { T, L, setLang, getLang, detectLang, LEGAL } from './lang.js';
import { pickBots, flag } from './names.js';
import { roadDist, TER, N as TN, ES as TES } from './world.js';

const $ = id => document.getElementById(id);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------------- yükleme ----------------
const ASSETS = ['car_Pickup', 'car_Pickup_Armored', 'car_Sports', 'car_Sports_Armored', 'car_Truck', 'car_Truck_Armored',
  'zombie_Basic', 'zombie_Chubby', 'zombie_Ribcage', 'zombie_Arm',
  'env_Barrel', 'env_Container_Green', 'env_Container_Red', 'env_PlasticBarrier', 'env_TrafficBarrier_1', 'env_TrafficCone_1', 'env_WaterTower', 'env_StreetLights', 'env_Wheels_Stack', 'env_Pallet', 'env_Blood_1', 'env_Blood_2', 'env_Blood_3', 'env_Chest_Special', 'env_TownSign', 'env_Pipes', 'env_CinderBlock',
  'wpn_Spear', 'deb_debris-bumper', 'deb_debris-door', 'deb_debris-tire', 'deb_debris-plate-a', 'deb_debris-spoiler-a', 'deb_debris-drivetrain',
  'isl_palm-detailed-straight', 'isl_palm-detailed-bend', 'isl_palm-bend', 'isl_rocks-a', 'isl_rocks-b', 'isl_rocks-c', 'isl_rocks-sand-a', 'isl_rocks-sand-b', 'isl_ship-wreck', 'isl_boat-row-large', 'isl_tower-watch',
  'nat_DeadTree_1', 'nat_DeadTree_2', 'nat_DeadTree_3', 'nat_Rock_Medium_1', 'nat_Rock_Medium_2', 'nat_Rock_Medium_3', 'nat_Grass_Common_Tall'];
const A = {};
const PHOTO_TEX = ['grass', 'grass2', 'sand', 'rock', 'dirt', 'gravel', 'gravel_n', 'road', 'road_n'], PHOTOS = {};
async function loadAll() {
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  let done = 0;
  const map = await fetch('assets.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));
  await Promise.all(ASSETS.map(n => (map[n] ? loader.loadAsync(map[n]).catch(() => loader.loadAsync(`assets/${n}.glb`)) : loader.loadAsync(`assets/${n}.glb`)).then(g => { A[n] = g; done++; $('loadBar').style.width = (done / ASSETS.length * 100) + '%'; $('loadTxt').textContent = T('loadingModels', { n: done, t: ASSETS.length }); })));
  // fotoğraf dokuları (Poly Haven, CC0) — yüklenemezse kodla üretilenler kullanılır
  const img = src => new Promise(res => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  await Promise.all(PHOTO_TEX.map(async n => { const k = 'tex_' + n; let i = map[k] ? await img(map[k]) : null; if (!i) i = await img(`assets/tex/${n}.jpg`); if (i) PHOTOS[n] = i; }));
}

// ---------------- render ----------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#8fd0ee');
scene.fog = new THREE.Fog('#8fd0ee', 140, 380);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, .5, 900);
scene.add(new THREE.HemisphereLight('#dff1ff', '#6b7a4a', 1.25));
const sun = new THREE.DirectionalLight('#fff1d8', 2.8);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 200 });
sun.shadow.bias = -.0004; sun.shadow.normalBias = .04;
scene.add(sun, sun.target);

// ---------------- fizik ----------------
const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82 * 1.6, 0) });
world.broadphase = new CANNON.SAPBroadphase(world); world.allowSleep = true; world.defaultContactMaterial.friction = .3;
const PM = { ground: new CANNON.Material('ground'), car: new CANNON.Material('car'), prop: new CANNON.Material('prop') };
world.addContactMaterial(new CANNON.ContactMaterial(PM.car, PM.car, { friction: .05, restitution: .35 }));
world.addContactMaterial(new CANNON.ContactMaterial(PM.car, PM.ground, { friction: .25, restitution: .05 }));
world.addContactMaterial(new CANNON.ContactMaterial(PM.car, PM.prop, { friction: .2, restitution: .2 }));
const mats = { ...PM, metal: new THREE.MeshStandardMaterial({ color: '#7b7f86', metalness: .6, roughness: .45 }), wood: new THREE.MeshStandardMaterial({ color: '#9a6b42', roughness: .9 }), woodDark: new THREE.MeshStandardMaterial({ color: '#5a3b22', roughness: .9 }) };
const steel = new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: .85, roughness: .25 });
const darkSteel = new THREE.MeshStandardMaterial({ color: '#4a4e55', metalness: .7, roughness: .4 });

let W; // dünya
let save = D.load();

// ---------------- araç görseli ----------------
const carInfo = {};
function analyzeCar(key) {
  if (carInfo[key]) return carInfo[key];
  const root = A['car_' + key].scene; root.updateMatrixWorld(true);
  const wheels = []; let body = new THREE.Box3();
  root.traverse(o => { if (!o.isMesh) return; const b = new THREE.Box3().setFromObject(o); if (/wheel/i.test(o.name) || /wheel/i.test(o.parent?.name || '')) wheels.push({ name: o.name, box: b }); else body.union(b); });
  const fronts = wheels.filter(w => /front/i.test(w.name)), back = wheels.find(w => /back/i.test(w.name));
  const r = (fronts[0].box.max.y - fronts[0].box.min.y) / 2;
  const fz = (fronts[0].box.min.z + fronts[0].box.max.z) / 2, bz = (back.box.min.z + back.box.max.z) / 2;
  const wx = Math.abs((fronts[0].box.min.x + fronts[0].box.max.x) / 2), wy = r;
  const info = { r, fz, bz, wx, wy, body, origin: new THREE.Vector3(0, wy + .35, (fz + bz) / 2), len: body.max.z - body.min.z, wid: body.max.x - body.min.x };
  return carInfo[key] = info;
}
function buildCarVisual(carKey, loadout, tint) {
  const def = D.CARS[carKey];
  const armored = loadout.body?.type === 'armor';
  const src = A['car_' + def.model + (armored ? '_Armored' : '')].scene;
  const m = src.clone(true);
  const info = analyzeCar(def.model);
  const holder = new THREE.Group(); holder.add(m);
  m.position.set(-info.origin.x, -info.origin.y, -info.origin.z);
  const wheelPivots = [];
  m.updateMatrixWorld(true);
  const meshes = []; m.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    o.castShadow = true; o.receiveShadow = true;
    if (tint && !/wheel/i.test(o.name)) { o.material = o.material.clone(); o.material.color.lerp(new THREE.Color(tint), .45); }
    if (/wheel/i.test(o.name)) {
      const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3());
      const pivot = new THREE.Group(); m.add(pivot); pivot.position.copy(m.worldToLocal(c.clone()));
      pivot.attach(o);
      const spin = new THREE.Group(); pivot.add(spin); spin.attach(o);
      wheelPivots.push({ pivot, spin, front: /front/i.test(o.name), side: Math.sign(c.x) });
    }
  }
  // item görselleri
  const frontZ = info.body.max.z - info.origin.z, halfW = info.wid / 2, y0 = info.wy + .25 - info.origin.y;
  const fx = new THREE.Group(); holder.add(fx);
  const lv = it => it ? it.level : 0;
  const f = loadout.front, wh = loadout.wheels, en = loadout.engine;
  if (f?.type === 'spikes') {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + .1, .45, .25), darkSteel); plate.position.set(0, y0 + .35, frontZ + .05); fx.add(plate);
    const n = 5 + lv(f) * 2;
    for (let i = 0; i < n; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(.11 + lv(f) * .015, .55 + lv(f) * .12, 8), steel); c.rotation.x = Math.PI / 2; c.position.set(-halfW + .15 + i * (halfW * 2 - .3) / (n - 1), y0 + .35 + (i % 2 ? .12 : -.08), frontZ + .45); fx.add(c); }
  }
  if (f?.type === 'lance') {
    const sp = A.wpn_Spear.scene.clone(true); const b = new THREE.Box3().setFromObject(sp), sz = b.getSize(new THREE.Vector3());
    const L = 2.6 + lv(f) * .5, ax = sz.x > sz.y && sz.x > sz.z ? 'x' : sz.y > sz.z ? 'y' : 'z';
    sp.scale.setScalar(L / sz[ax]);
    const g = new THREE.Group(); g.add(sp); const c = new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3()); sp.position.sub(c);
    if (ax === 'y') g.rotation.x = Math.PI / 2; else if (ax === 'x') g.rotation.y = Math.PI / 2;
    for (const sx of lv(f) >= 2 ? [-.55, .55] : [0]) { const gg = g.clone(true); gg.position.set(sx, y0 + .45, frontZ + L / 2 - .2); fx.add(gg); }
    const mount = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.4, .3, .4), darkSteel); mount.position.set(0, y0 + .45, frontZ); fx.add(mount);
  }
  if (f?.type === 'ram') {
    const w = halfW * 2 + .35, plate = new THREE.Mesh(new THREE.BoxGeometry(w, .85 + lv(f) * .08, .35), darkSteel); plate.position.set(0, y0 + .35, frontZ + .3); fx.add(plate);
    for (let i = 0; i < 4; i++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(.18, .18, .9), steel); bar.position.set(-w / 2 + .3 + i * (w - .6) / 3, y0 + .35, frontZ - .05); fx.add(bar); }
    const wedge = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, w, 4), steel); wedge.rotation.z = Math.PI / 2; wedge.position.set(0, y0 - .05, frontZ + .5); fx.add(wedge);
  }
  if (wh?.type === 'saw') for (const p of wheelPivots) {
    const blade = new THREE.Mesh(new THREE.CylinderGeometry(.42 + lv(wh) * .05, .42 + lv(wh) * .05, .05, 18), steel); blade.rotation.z = Math.PI / 2;
    const offs = p.side * (.28); const bl = p.front ? [offs] : [.28 * 3.2, -.28 * 3.2];
    for (const o of bl) { const b2 = blade.clone(); b2.position.x = p.front ? o : o; p.spin.add(b2); for (let k = 0; k < 10; k++) { const t = new THREE.Mesh(new THREE.ConeGeometry(.05, .16, 4), steel); const a = k / 10 * Math.PI * 2; t.position.set(b2.position.x, Math.cos(a) * (.48 + lv(wh) * .05), Math.sin(a) * (.48 + lv(wh) * .05)); t.rotation.x = a; p.spin.add(t); } }
  }
  if (wh?.type === 'tires') for (const p of wheelPivots) p.spin.scale.set(1.25 + lv(wh) * .05, 1.08, 1.08);
  const flames = [];
  if (en?.type === 'nitro' || en?.type === 'turbo') {
    const backZ = info.body.min.z - info.origin.z;
    if (en.type === 'nitro') for (const sx of [-.45, .45]) { const t = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, 1.3, 14), new THREE.MeshStandardMaterial({ color: '#2f7de1', metalness: .6, roughness: .3 })); t.rotation.x = Math.PI / 2; t.position.set(sx, y0 + 1.0, backZ + .9); fx.add(t); }
    for (const sx of [-.6, .6]) { const pipe = new THREE.Mesh(new THREE.CylinderGeometry(.1, .12, .6, 10), steel); pipe.rotation.x = Math.PI / 2; pipe.position.set(sx, y0 + .05, backZ - .1); fx.add(pipe);
      const fl = new THREE.Mesh(new THREE.ConeGeometry(.16, .9, 10), new THREE.MeshBasicMaterial({ color: '#7fd4ff', transparent: true, opacity: .85 })); fl.rotation.x = -Math.PI / 2; fl.position.set(sx, y0 + .05, backZ - .75); fl.visible = false; fx.add(fl); flames.push(fl); }
  }
  fx.traverse(o => { if (o.isMesh) o.castShadow = true; });
  holder.userData = { wheelPivots, flames };
  return holder;
}

// ---------------- denge ----------------
const BAL = { maxRound: 240, hitCap: .35, sameHitImmune: 1.5, startProtect: 20, regenEvery: 5, regenPauseAfterHit: 3, killHeal: .6, itemDmgCap: .6, landingMax: 5, landingKeep: .85 };

// ---------------- araç (fizik + oyun durumu) ----------------
const cars = []; const bodyToCar = new Map();
class Car {
  constructor({ name, carKey, loadout, isPlayer, tint, spawn, ai, cc }) {
    Object.assign(this, { name, carKey, loadout, isPlayer, ai, cc }); this.isBot = !!ai;
    const def = D.CARS[carKey], info = analyzeCar(def.model);
    this.st = D.computeStats(carKey, loadout);
    this.maxHp = this.st.hp; this.hp = this.maxHp; this.time = 60; this.kills = 0; this.zkills = 0; this.alive = true; this.combo = 0; this.comboT = 0;
    this.nitro = 1; this.nitroMax = 1 + this.st.nitroCap; this.lastHit = null; this.lastHitT = -99; this.flipT = 0; this.stuckT = 0; this.zAttackT = 0;
    this.mesh = buildCarVisual(carKey, loadout, tint); scene.add(this.mesh);
    this.halfL = info.len / 2; this.halfW = info.wid / 2;
    const body = new CANNON.Body({ mass: this.st.mass, material: PM.car });
    const bh = (info.body.max.y - info.wy) / 2 * .85;
    body.addShape(new CANNON.Box(new CANNON.Vec3(this.halfW * .9, bh, this.halfL * .92)), new CANNON.Vec3(0, (info.wy + bh + .1) - info.origin.y, (info.body.min.z + info.body.max.z) / 2 - info.origin.z));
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
    this.makeTag();
  }
  makeTag() {
    const t = document.createElement('div'); t.className = 'tag';
    const col = this.isPlayer ? '#38bdf8' : '#ff6b6b';
    t.innerHTML = `<span style="color:${col}">${this.cc ? flag(this.cc) + ' ' : ''}${esc(this.name)}</span><div class="bar"><i style="background:${col}"></i></div>`;
    $('tags').appendChild(t); this.tag = t; this.bar = t.querySelector('i');
  }
  get pos() { return this.body.position; }
  get heading() { const f = this.body.quaternion.vmult(new CANNON.Vec3(0, 0, 1)); return Math.atan2(f.x, f.z); }
  get fwdSpeed() { const f = this.body.quaternion.vmult(new CANNON.Vec3(0, 0, 1)); return this.body.velocity.dot(f); }
  drive(thr, steer, boost, dt) {
    const v = this.v, sp = this.fwdSpeed;
    if (!this.alive) { for (let i = 0; i < 4; i++) { v.applyEngineForce(0, i); v.setBrake(600, i); } return; }
    const useBoost = boost && this.nitro > .02;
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
    this.steer = THREE.MathUtils.lerp(this.steer || 0, steer * maxSteer, Math.min(1, dt * 10));
    v.setSteeringValue(this.steer, 0); v.setSteeringValue(this.steer, 1);
    // bastırma kuvveti (yüksek hızda dengede kalsın)
    const down = this.body.quaternion.vmult(new CANNON.Vec3(0, -1, 0)); this.body.applyForce(down.scale(Math.abs(sp) * this.st.mass * .25));
    for (const fl of this.mesh.userData.flames) { fl.visible = useBoost || (thr > 0 && Math.abs(sp) > 15 && this.loadout.engine?.type === 'turbo'); fl.scale.y = .7 + Math.random() * .6; }
    this.boosting = useBoost;
  }
  sync() {
    this.mesh.position.copy(this.body.position); this.mesh.quaternion.copy(this.body.quaternion);
    const wp = this.mesh.userData.wheelPivots, info = this.v.wheelInfos;
    for (const p of wp) { if (p.front) p.pivot.rotation.y = this.steer || 0; p.spin.rotation.x += this.fwdSpeed * (1 / 60) / analyzeCar(D.CARS[this.carKey].model).r; }
  }
  damage(n, by, why) {
    if (!this.alive || n <= 0) return;
    if (by) {
      if (now - roundStart < BAL.startProtect) return; // ilk 20 sn araçlar birbirine hasar vermez
      this.immune ||= {};
      if (now - (this.immune[by.name] ?? -9) < BAL.sameHitImmune) return; // aynı rakipten 1,5 sn koruma
      this.immune[by.name] = now;
      n = Math.min(n, this.maxHp * BAL.hitCap); // tek vuruş tavanı
    }
    this.lastDmgT = now;
    this.hp -= n; if (by) { this.lastHit = by; this.lastHitT = now; this.blinkT = now; }
    if (this.isPlayer) { flashHurt(); vibrate(by ? 35 : 15); camShake = Math.max(camShake, Math.min(1.2, n / 25)); }
    if (by) { this.tag.classList.remove('blink'); void this.tag.offsetWidth; this.tag.classList.add('blink'); }
    this.dmgAcc = (this.dmgAcc || 0) + n; if (this.dmgAcc >= 1 && (by || now - (this.dmgShowT || 0) > .8)) { floatText(`-${Math.round(this.dmgAcc)}`, this.pos.x, this.pos.y + 3, this.pos.z, '#ff5a4a', 18 + Math.min(14, this.dmgAcc / 3)); this.dmgAcc = 0; this.dmgShowT = now; }
    if (this.hp <= 0) this.eliminate('wreck');
  }
  eliminate(how) {
    if (!this.alive) return;
    this.alive = false; this.hp = Math.max(0, this.hp); this.outAt = now; placeOrder.push(this);
    const killer = this.lastHit && now - this.lastHitT < 6 && this.lastHit.alive ? this.lastHit : null;
    const verb = how === 'sea' ? T('pushedSea') : T('wrecked');
    if (killer) { killer.kills++; killer.hp = Math.min(killer.maxHp, killer.hp + killer.maxHp * BAL.killHeal); killer.time += 10; feed(`<b class="${killer.isPlayer ? 'me' : ''}">${esc(killer.name)}</b> ${verb}: <b class="${this.isPlayer ? 'me' : ''}">${esc(this.name)}</b>`); if (killer.isPlayer) { floatText(T('killHeal'), killer.pos.x, killer.pos.y + 4.5, killer.pos.z, '#5cff9a', 26); } }
    else feed(`<b class="${this.isPlayer ? 'me' : ''}">${esc(this.name)}</b> ${how === 'sea' ? T('fellSea') : how === 'time' ? T('timeUp') : T('wreckedSelf')}`);
    if (how === 'sea') { splash(this.pos.x, this.pos.z); this.sinking = true; this.body.linearDamping = .85; }
    else explode(this);
    this.mesh.traverse(o => { if (o.isMesh && o.material?.color && how !== 'sea') { o.material = o.material.clone(); o.material.color.multiplyScalar(.3); } });
    this.tag.style.opacity = .35;
  }
  dispose() { this.v.removeFromWorld(world); scene.remove(this.mesh); this.tag.remove(); bodyToCar.delete(this.body.id); }
}

// ---------------- çarpışma hasarı ----------------
const pairT = new Map();
function onCollide(self, e) {
  const other = bodyToCar.get(e.body.id);
  if (!other) { // sabit/fizikli eşya
    const iv = Math.abs(e.contact.getImpactVelocityAlongNormal());
    if (e.body.mass === 0 && iv > 10 && now - (self.wallT || 0) > .6) { self.wallT = now; const ground = e.body.material === PM.ground; self.damage(Math.min(ground ? BAL.landingMax : 30, (iv - 10) * 1.4 * (1 - self.st.armor)), null); }
    return;
  }
  if (self.body.id > other.body.id) return; // çifti bir kez işle
  const key = self.body.id + ':' + other.body.id; if (now - (pairT.get(key) || -9) < .45) return; pairT.set(key, now);
  resolveHit(self, other);
}
function resolveHit(a, b) {
  const pa = a.body.position, pb = b.body.position;
  const n = new CANNON.Vec3(pb.x - pa.x, 0, pb.z - pa.z); const dist = n.length(); if (dist < .01) return; n.scale(1 / dist, n);
  const va = Math.max(0, a.body.velocity.dot(n)), vb = Math.max(0, -b.body.velocity.dot(n)), impact = va + vb;
  if (impact < 3) return;
  const hitBy = (att, vic, share, dirToVic) => {
    if (share <= 0) return 0;
    const fA = att.body.quaternion.vmult(new CANNON.Vec3(0, 0, 1)), rA = att.body.quaternion.vmult(new CANNON.Vec3(1, 0, 0));
    const fV = vic.body.quaternion.vmult(new CANNON.Vec3(0, 0, 1));
    const front = fA.dot(dirToVic), side = Math.abs(rA.dot(dirToVic));
    let mult = 1;
    if (front > .65) { mult += Math.min(BAL.itemDmgCap, att.st.frontDmg + (front > .9 ? att.st.lanceDmg : 0)); }
    let dmg = (impact - 3) * 2.2 * Math.sqrt(att.st.mass / vic.st.mass) * share * mult;
    const headOn = fV.dot(dirToVic) < -.65;
    dmg *= (1 - vic.st.armor) * (1 - (headOn ? vic.st.frontArmor : 0));
    if (side > .7 && att.st.sideDmg) dmg += att.st.sideDmg;
    if (vic.st.power < att.st.power - 20) dmg *= .75; // güç farkı koruması (denge)
    if (front > .65 && att.st.knock) { const imp = n.clone().scale((dirToVic === n ? 1 : -1) * impact * vic.st.mass * .35 * att.st.knock); imp.y = impact * vic.st.mass * .08 * att.st.knock; vic.body.applyImpulse(imp); }
    return dmg;
  };
  const toB = n, toA = n.clone().scale(-1);
  const dB = hitBy(a, b, va / impact, toB), dA = hitBy(b, a, vb / impact, toA);
  // çarpan da sarsılır (geri tepme hasarı)
  b.damage(dB + dA * .2 * (1 - b.st.armor), a, 'hit'); a.damage(dA + dB * .2 * (1 - a.st.armor), b, 'hit');
  if (a.isPlayer || b.isPlayer) camShake = Math.max(camShake, .6);
  sparks((pa.x + pb.x) / 2, (pa.y + pb.y) / 2 + .6, (pa.z + pb.z) / 2, impact);
}

// ---------------- zombiler ----------------
const zombies = [];
const zTypes = ['zombie_Basic', 'zombie_Chubby', 'zombie_Ribcage', 'zombie_Arm'];
function makeZombie(i) {
  const src = A[zTypes[i % zTypes.length]];
  const g = SkeletonUtils.clone(src.scene);
  const box = new THREE.Box3().setFromObject(g); const sc = 1.85 / (box.max.y - box.min.y); g.scale.setScalar(sc);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  const holder = new THREE.Group(); holder.add(g); scene.add(holder);
  const mixer = new THREE.AnimationMixer(g);
  const clip = n => src.animations.find(c => c.name === n) || src.animations.find(c => c.name.toLowerCase().includes(n.toLowerCase()));
  const act = {}; for (const n of ['Walk', 'Run', 'Death', 'Idle', 'Punch']) { const c = clip(n); if (c) act[n] = mixer.clipAction(c); }
  if (act.Death) { act.Death.setLoop(THREE.LoopOnce); act.Death.clampWhenFinished = true; }
  const z = { holder, g, mixer, act, cur: null, state: 'walk', x: 0, z: 0, y: 0, vx: 0, vy: 0, vz: 0, dir: Math.random() * 6, t: 0, spin: 0 };
  play(z, 'Walk'); if (z.cur) z.cur.time = Math.random() * 2;
  spawnZombie(z, true); zombies.push(z);
}
function play(z, n) { const a = z.act[n] || z.act.Walk; if (!a || z.cur === a) return; a.reset().fadeIn(.2).play(); if (z.cur) z.cur.fadeOut(.2); z.cur = a; }
function spawnZombie(z, anywhere) {
  for (let k = 0; k < 40; k++) {
    const a = Math.random() * 6.28, s = Math.sqrt(Math.random()) * .82, R = islandR(a) * s, x = Math.cos(a) * R, zz = Math.sin(a) * R;
    if (H(x, zz) < .6) continue;
    if (!anywhere && player && Math.hypot(x - player.pos.x, zz - player.pos.z) < 30) continue;
    Object.assign(z, { x, z: zz, y: H(x, zz), state: 'walk', t: 0 }); z.holder.visible = true; z.g.rotation.set(0, 0, 0); z.holder.rotation.set(0, z.dir, 0); play(z, 'Walk'); return;
  }
}
const bloods = [];
function blood(x, z) {
  let b = bloods.length < 30 ? null : bloods.shift();
  if (!b) { const src = A[`env_Blood_${1 + (bloods.length % 3)}`].scene.clone(true); const box = new THREE.Box3().setFromObject(src), s = box.getSize(new THREE.Vector3()); src.scale.setScalar(2.2 / Math.max(s.x, s.z)); if (!save.settings.blood) src.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.set('#4d7a24'); } }); b = new THREE.Group(); b.add(src); src.traverse(o => { if (o.isMesh) o.receiveShadow = true; }); scene.add(b); }
  b.position.set(x, H(x, z) + .03, z); b.rotation.y = Math.random() * 6.28; bloods.push(b);
}
function updateZombies(dt) {
  for (const z of zombies) {
    const near = player && Math.hypot(z.x - player.pos.x, z.z - player.pos.z) < 75;
    if (z.state === 'walk' || z.state === 'run') {
      let target = null, td = 20;
      for (const c of cars) if (c.alive) { const d = Math.hypot(c.pos.x - z.x, c.pos.z - z.z); if (d < td) { td = d; target = c; } }
      if (target) { z.dir = Math.atan2(target.pos.x - z.x, target.pos.z - z.z); z.state = 'run'; }
      else { z.state = 'walk'; z.t -= dt; if (z.t < 0) { z.dir += (Math.random() - .5) * 2; z.t = 2 + Math.random() * 3; } }
      const sp = z.state === 'run' ? 3.2 : 1.1, nx = z.x + Math.sin(z.dir) * sp * dt, nz = z.z + Math.cos(z.dir) * sp * dt;
      if (H(nx, nz) > .5) { z.x = nx; z.z = nz; } else z.dir += Math.PI * .7;
      z.y = H(z.x, z.z);
      if (near) play(z, target && td < 2.6 ? 'Punch' : z.state === 'run' ? 'Run' : 'Walk');
      // araçla temas
      for (const c of cars) {
        if (!c.alive) continue;
        const dx = z.x - c.pos.x, dz = z.z - c.pos.z; if (dx * dx + dz * dz > 49) continue;
        const h = c.heading, lx = dx * Math.cos(h) - dz * Math.sin(h), lz = dx * Math.sin(h) + dz * Math.cos(h);
        const sp2 = c.fwdSpeed, reach = c.st.reach + c.st.zReach;
        if (Math.abs(sp2) > 3.5 && Math.abs(lx) < c.halfW + .4 + c.st.zReach && lz > -c.halfL - .4 && lz < c.halfL + .5 + reach) { killZombie(z, c); break; }
        if (Math.abs(sp2) < 2 && Math.hypot(dx, dz) < c.halfL + .8) { c.zAttackT += dt; if (c.zAttackT > 1) { c.damage(3 * dt * 4 * (1 - c.st.armor), null); c.zAttackT = .75; if (c.isPlayer) warn(T('zombiesAttack')); } }
      }
    } else if (z.state === 'fly') {
      z.vy -= 22 * dt; z.x += z.vx * dt; z.z += z.vz * dt; z.y += z.vy * dt; z.g.rotation.x += z.spin * dt; z.g.rotation.z += z.spin * .6 * dt;
      const gh = Math.max(H(z.x, z.z), -1);
      if (z.y <= gh && z.vy < 0) { z.y = gh; z.state = 'dead'; z.t = 3.5; z.g.rotation.set(0, 0, 0); if (gh > 0) blood(z.x, z.z); }
    } else if (z.state === 'dead') { z.t -= dt; if (z.t < 1) z.y -= dt * .8; if (z.t <= 0) spawnZombie(z, false); }
    z.holder.position.set(z.x, z.y, z.z); if (z.state === 'walk' || z.state === 'run') z.holder.rotation.y = z.dir;
    if (near || z.state === 'fly') z.mixer.update(dt);
  }
}
function killZombie(z, c) {
  z.state = 'fly'; const s = Math.abs(c.fwdSpeed), h = c.heading, dir = Math.sign(c.fwdSpeed);
  z.vx = Math.sin(h) * s * .9 * dir + (Math.random() - .5) * 5; z.vz = Math.cos(h) * s * .9 * dir + (Math.random() - .5) * 5; z.vy = 6 + s * .45; z.spin = (Math.random() - .5) * 14;
  play(z, 'Death');
  c.zkills++; c.combo++; c.comboT = 2.4; const gain = D.zombieTime(save.level) + Math.min(4, c.combo - 1); c.time += gain; if (c.isPlayer) vibrate(8);
  if (c.isPlayer) { floatText(`+${gain}s`, z.x, 3, z.z, c.combo > 1 ? '#ffcc33' : '#9be05a', c.combo > 1 ? 30 : 26); if (c.combo > 1) { $('combo').textContent = T('combo', { n: c.combo }); $('combo').classList.add('on'); } }
}

// ---------------- efektler ----------------
const parts = [];
const partGeo = new THREE.SphereGeometry(1, 8, 6);
function particle(x, y, z, { color = '#888', size = 1, vx = 0, vy = 2, vz = 0, life = 1.5, grow = 1.5, g = 0, opacity = .8 }) {
  const m = new THREE.Mesh(partGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
  m.position.set(x, y, z); m.scale.setScalar(size); scene.add(m); parts.push({ m, vx, vy, vz, life, max: life, grow, g, opacity });
}
function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life -= dt; p.vy -= p.g * dt; p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt; p.m.scale.multiplyScalar(1 + p.grow * dt); p.m.material.opacity = p.opacity * Math.max(0, p.life / p.max); if (p.life <= 0) { scene.remove(p.m); p.m.material.dispose(); parts.splice(i, 1); } }
}
function sparks(x, y, z, k) { for (let i = 0; i < Math.min(14, k); i++) particle(x, y, z, { color: i % 2 ? '#ffd27a' : '#fff4c0', size: .08, vx: (Math.random() - .5) * 12, vy: 3 + Math.random() * 6, vz: (Math.random() - .5) * 12, life: .5, grow: 0, g: 20, opacity: 1 }); }
function splash(x, z) { for (let i = 0; i < 26; i++) particle(x, .2, z, { color: '#e8fbff', size: .3 + Math.random() * .4, vx: (Math.random() - .5) * 6, vy: 5 + Math.random() * 7, vz: (Math.random() - .5) * 6, life: 1.2, grow: .5, g: 16, opacity: .9 }); }
const debrisList = [];
function explode(c) {
  const p = c.pos; const l = new THREE.PointLight('#ff8a2a', 80, 25, 1.5); l.position.set(p.x, p.y + 2, p.z); scene.add(l); setTimeout(() => scene.remove(l), 350);
  for (let i = 0; i < 18; i++) particle(p.x, p.y + 1, p.z, { color: i < 8 ? '#ffb347' : '#3a3a3a', size: .6 + Math.random() * .6, vx: (Math.random() - .5) * 6, vy: 2 + Math.random() * 4, vz: (Math.random() - .5) * 6, life: 1.4, grow: 1.2, opacity: .9 });
  const names = ['deb_debris-bumper', 'deb_debris-door', 'deb_debris-tire', 'deb_debris-plate-a', 'deb_debris-spoiler-a', 'deb_debris-drivetrain'];
  for (const n of names) {
    const m = A[n].scene.clone(true); m.scale.setScalar(1.6); m.traverse(o => { if (o.isMesh) o.castShadow = true; }); scene.add(m);
    const b = new CANNON.Body({ mass: 15, material: PM.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.35, .2, .35)));
    b.position.set(p.x + (Math.random() - .5) * 2, p.y + 1.5, p.z + (Math.random() - .5) * 2); b.velocity.set((Math.random() - .5) * 14, 7 + Math.random() * 6, (Math.random() - .5) * 14); b.angularVelocity.set(Math.random() * 10, Math.random() * 10, Math.random() * 10);
    world.addBody(b); debrisList.push({ m, b });
  }
  c.smoke = true;
}

// ---------------- kamera / HUD yardımcıları ----------------
let camShake = 0, now = 0;
const tmpV = new THREE.Vector3();
function project(x, y, z) { tmpV.set(x, y, z).project(camera); return [(tmpV.x + 1) / 2 * innerWidth, (1 - tmpV.y) / 2 * innerHeight, tmpV.z < 1]; }
const floats = [];
function floatText(text, x, y, z, color, size = 24) { if (!player || Math.hypot(x - player.pos.x, z - player.pos.z) > 60) return; const el = document.createElement('div'); el.className = 'float stroke'; el.textContent = text; el.style.color = color; el.style.fontSize = size + 'px'; $('hud').appendChild(el); floats.push({ el, p: new THREE.Vector3(x, y, z), t: 0 }); }
function feed(html) { const d = document.createElement('div'); d.innerHTML = html; $('feed').prepend(d); setTimeout(() => d.remove(), 5000); while ($('feed').children.length > 4) $('feed').lastChild.remove(); }
let warnT = 0; function warn(t) { if (now - warnT < 2) return; warnT = now; $('warn').textContent = t; $('warn').classList.add('on'); setTimeout(() => $('warn').classList.remove('on'), 1600); }
function flashHurt() { const h = $('hurt'); h.classList.remove('on'); void h.offsetWidth; h.classList.add('on'); }

// ---------------- giriş ----------------
const keys = {};
addEventListener('keydown', e => { keys[e.code] = true; if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); });
addEventListener('keyup', e => keys[e.code] = false);
// Yüzen joystick: parmak sol yarıda nereye basarsa orada belirir
let joyVec = null, joyId = null, joyC = null;
const joy = $('joy'), knob = $('knob'), zone = $('joyZone');
function resetJoy() { joy.style.left = '96px'; joy.style.top = (innerHeight - 110) + 'px'; joy.classList.remove('on'); knob.style.transform = ''; }
function joyMove(e) { let dx = e.clientX - joyC.x, dy = e.clientY - joyC.y; const m = Math.hypot(dx, dy), max = 50; if (m > max) { dx *= max / m; dy *= max / m; } knob.style.transform = `translate(${dx}px,${dy}px)`; joyVec = { x: dx / max, y: dy / max }; }
zone.addEventListener('pointerdown', e => { joyId = e.pointerId; zone.setPointerCapture(e.pointerId); joyC = { x: e.clientX, y: e.clientY }; joy.style.left = e.clientX + 'px'; joy.style.top = e.clientY + 'px'; joy.classList.add('on'); joyMove(e); });
zone.addEventListener('pointermove', e => { if (e.pointerId === joyId) joyMove(e); });
const joyEnd = e => { if (e.pointerId !== joyId) return; joyId = null; joyVec = null; resetJoy(); };
zone.addEventListener('pointerup', joyEnd); zone.addEventListener('pointercancel', joyEnd);
const held = {};
for (const id of ['nitroBtn', 'revBtn', 'gasBtn']) { const b = $(id); b.addEventListener('pointerdown', e => { held[id] = true; b.classList.add('on'); b.setPointerCapture(e.pointerId); vibrate(6); }); const up = () => { held[id] = false; b.classList.remove('on'); }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); }

function playerInput() {
  const c = player; let thr = 0, st = 0;
  if (keys.KeyW || keys.ArrowUp) thr = 1; if (keys.KeyS || keys.ArrowDown) thr = -1;
  if (keys.KeyA || keys.ArrowLeft) st = 1; if (keys.KeyD || keys.ArrowRight) st = -1;
  const h = c.heading;
  if (joyVec) {
    const m = Math.min(1, Math.hypot(joyVec.x, joyVec.y));
    if (m > .18) {
      const desired = Math.atan2(joyVec.x, joyVec.y), diff = wrap(desired - h);
      if (held.revBtn || Math.abs(diff) > 2.1) { const dr = wrap(desired - (h + Math.PI)); thr = -m; st = clamp(-dr * 1.8, -1, 1); }
      else { thr = held.gasBtn ? 1 : m; st = clamp(diff * 1.8, -1, 1); }
    } else if (held.gasBtn) thr = 1; else if (held.revBtn) thr = -1;
  } else if (held.revBtn) thr = -1; else if (held.gasBtn) thr = 1;
  return [thr, st, keys.Space || keys.ShiftLeft || held.nitroBtn];
}

// ---------------- bot zekası ----------------
// Botlar her düşünme anında seçenekleri puanlar ve en iyisini seçer (utility AI).
// Kişilik ağırlıkları seçimi değiştirir; beceri (skill) tepki süresini ve hatayı belirler.
const PERS = {
  hunter: { zombie: 1.5, attack: .6, push: .7, ambush: .3, flee: 1 },
  brawler: { zombie: .7, attack: 1.5, push: 1.1, ambush: .4, flee: .7 },
  sly: { zombie: .9, attack: .9, push: 1.6, ambush: 1.4, flee: 1 },
  careful: { zombie: 1.1, attack: .6, push: .8, ambush: .5, flee: 1.5 },
};
const edgeOf = (x, z) => Math.hypot(x, z) / islandR(Math.atan2(z, x));
function zombieTarget(c) {
  let best = null, bs = -1;
  for (const z of zombies) {
    if (z.state !== 'walk' && z.state !== 'run') continue;
    const d = Math.hypot(z.x - c.pos.x, z.z - c.pos.z); if (d > 70) continue;
    let n = 0; for (const o of zombies) if ((o.state === 'walk' || o.state === 'run') && Math.abs(o.x - z.x) < 8 && Math.abs(o.z - z.z) < 8) n++;
    const sc = n / (1 + d / 18);
    if (sc > bs) { bs = sc; best = z; }
  }
  return { z: best, score: bs };
}
function botThink(c) {
  const a = c.ai, P = PERS[a.pers], hpR = c.hp / c.maxHp, opts = [];
  const enemies = cars.filter(o => o !== c && o.alive);
  const fightOn = now - roundStart > BAL.startProtect;
  let nearest = null, nd = 1e9; for (const o of enemies) { const d = Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z); if (d < nd) { nd = d; nearest = o; } }
  // 1) kaç ve iyileş
  if (hpR < .35 && nearest && nd < 30) opts.push({ s: 2.2 * P.flee * (1 - hpR), mode: 'flee', from: nearest });
  // 2) zombi sürüsü avla (süre azaldıkça daha önemli)
  const zt = zombieTarget(c); if (zt.z) opts.push({ s: P.zombie * (.6 + zt.score) * (c.time < 30 ? 2.2 : 1), mode: 'zombie', target: zt.z });
  if (fightOn) for (const o of enemies) {
    const d = Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z); if (d > 55) continue;
    const oh = o.hp / o.maxHp, oe = edgeOf(o.pos.x, o.pos.z), me = edgeOf(c.pos.x, c.pos.z);
    // 3) zayıf rakibi bitir (kill = can dolumu)
    if (oh < .3) opts.push({ s: P.attack * 1.8 * (1 - d / 55) * (.5 + hpR), mode: 'attack', target: o });
    // 4) kenardakini denize it (içeriden yaklaşabiliyorsak)
    if (oe > .78 && me < oe) opts.push({ s: P.push * 1.7 * (1 - d / 55), mode: 'push', target: o });
    // 5) genel saldırı
    opts.push({ s: P.attack * .7 * (1 - d / 55) * hpR, mode: 'attack', target: o });
  }
  // 6) pusu: rampa çıkışında yakın rakibi bekle
  if (fightOn && nearest && nd < 40 && nd > 15 && W.ramps.length) { const r = W.ramps.reduce((m, r) => Math.hypot(r.x - c.pos.x, r.z - c.pos.z) < Math.hypot(m.x - c.pos.x, m.z - c.pos.z) ? r : m); if (Math.hypot(r.x - c.pos.x, r.z - c.pos.z) < 30) opts.push({ s: P.ambush * .9, mode: 'ambush', ramp: r, target: nearest }); }
  // 7) kendini koru: kenardayken rakip yaklaşıyorsa içeri dön ve burnunu ona çevir
  if (edgeOf(c.pos.x, c.pos.z) > .8 && nearest && nd < 18) opts.push({ s: 2.0, mode: 'protect', target: nearest });
  opts.sort((x, y) => y.s - x.s);
  const best = opts[0] || { mode: 'zombie', target: null };
  if (best.mode !== a.mode) a.modeT = now;
  Object.assign(a, best);
}
function botInput(c, dt) {
  const a = c.ai; a.t -= dt;
  const skill = a.skill;
  if (a.t <= 0 || (a.target && (a.target.alive === false || (a.target.state && a.target.state !== 'walk' && a.target.state !== 'run')))) { a.t = .7 - .45 * skill + Math.random() * .3; botThink(c); }
  const h = c.heading, px = c.pos.x, pz = c.pos.z;
  let tx = 0, tz = 0, thr = 1, boost = false, commit = false;
  const T = a.target;
  if (a.mode === 'flee' && a.from) { // rakipten uzağa, adanın içine doğru
    const ax = px - a.from.pos.x, az = pz - a.from.pos.z, l = Math.hypot(ax, az) || 1;
    tx = px + ax / l * 20 - px * .25; tz = pz + az / l * 20 - pz * .25; boost = c.nitro > .3;
    const r = W.ramps.find(r => Math.hypot(r.x - px, r.z - pz) < 22); if (r) { tx = r.x - Math.sin(r.rot) * 6; tz = r.z - Math.cos(r.rot) * 6; } // kaçarken rampadan atla
  } else if (a.mode === 'ambush' && a.ramp) {
    const r = a.ramp, wx = r.x + Math.sin(r.rot) * 14, wz = r.z + Math.cos(r.rot) * 14; // rampa iniş bölgesinin yanı
    const dW = Math.hypot(wx - px, wz - pz), dE = T ? Math.hypot(T.pos.x - px, T.pos.z - pz) : 99;
    if (dE < 14) { tx = T.pos.x + T.body.velocity.x * .4; tz = T.pos.z + T.body.velocity.z * .4; boost = true; commit = true; }
    else if (dW > 4) { tx = wx; tz = wz; } else { tx = T ? T.pos.x : px; tz = T ? T.pos.z : pz; thr = 0; }
  } else if (T && T.pos) { // saldırı / itme / korunma: rakibin gideceği yere nişan al
    const lead = .35 + .35 * skill;
    tx = T.pos.x + T.body.velocity.x * lead; tz = T.pos.z + T.body.velocity.z * lead;
    const d = Math.hypot(tx - px, tz - pz);
    if (a.mode === 'push') { const oe = edgeOf(T.pos.x, T.pos.z); const ox = T.pos.x / (Math.hypot(T.pos.x, T.pos.z) || 1), oz = T.pos.z / (Math.hypot(T.pos.x, T.pos.z) || 1); if (d > 10 && edgeOf(px, pz) > oe - .05) { tx = T.pos.x - ox * 10; tz = T.pos.z - oz * 10; } else commit = true; } // önce içeri, sonra dışa doğru vur
    if (a.mode === 'protect') { tx = T.pos.x * .5; tz = T.pos.z * .5; }
    if (a.mode === 'attack' && d < 25) commit = true;
    boost = commit && d < 28 && c.nitro > .35;
  } else if (T) { tx = T.x; tz = T.z; }
  let desired = Math.atan2(tx - px, tz - pz);
  const distT = Math.hypot(tx - px, tz - pz);
  // uçurum / deniz kontrolü (itiş anında hariç)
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

// ---------------- arayüz yardımcıları ----------------
const ICON = { spikes: '<path d="M3 16h18M5 16l2-8 2 8M10 16l2-10 2 10M15 16l2-8 2 8"/>', lance: '<path d="M3 21L17 7M14 4l6 0 0 6M8 18l-2-2"/>', ram: '<path d="M4 6h12v12H4zM16 9h4v6h-4"/>', armor: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>', saw: '<circle cx="12" cy="12" r="7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>', tires: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>', nitro: '<path d="M8 3h8v18H8zM8 8h8"/>', turbo: '<path d="M13 2L5 14h6l-2 8 8-12h-6z"/>', front: '<path d="M4 15h16M6 15l2-6h8l2 6M7 18h2M15 18h2"/>', body: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>', wheels: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>', engine: '<path d="M4 9h3l2-3h6v3h3v6h-3v3H9l-2-3H4z"/>', chest: '<path d="M3 10h18v10H3zM3 10l2-5h14l2 5M10 13h4"/>' };
const icon = (t, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[t]}</svg>`;
const rar = it => D.RARITY[it.level - 1];
const itemName = it => L(D.ITEMS[it.type].name);
const itemChip = it => `<span class="ichip" style="--rc:${rar(it).color}">${icon(D.ITEMS[it.type].icon)} ${esc(itemName(it))} <small>${esc(L(rar(it).name))}</small></span>`;
function effectText(type, level) { const e = D.ITEMS[type].lv[level - 1]; return Object.entries(e).map(([k, v]) => `${T('fx.' + k)} ${k === 'sideDmg' ? '+' + v : k === 'reach' || k === 'zReach' ? '+' + v + ' m' : (v > 0 ? '+' : '') + Math.round(v * 100) + '%'}`).join(' · '); }
function vibrate(ms) { try { if (save.settings.haptics) navigator.vibrate?.(ms); } catch (e) { } }
function toast(msg) { const t = document.createElement('div'); t.className = 'glass toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2200); }
let screen = 'loading';
function showScreen(s) { screen = s; for (const id of ['loading', 'garage', 'hud']) $(id).style.display = id === s ? '' : 'none'; $('controls').style.display = s === 'hud' ? '' : 'none'; if (s === 'hud') resetJoy(); }
function openPanel(html, onClose) { $('panel').innerHTML = html; $('screen').style.display = 'flex'; $('screen').onclick = e => { if (e.target === $('screen') && onClose) { closePanel(); onClose(); } }; }
function closePanel() { $('screen').style.display = 'none'; $('panel').innerHTML = ''; }
function seg(id, opts, val) { return `<div class="seg" id="${id}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(v) === String(val) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`; }
function bindSeg(id, fn) { const el = $(id); el.querySelectorAll('button').forEach(b => b.onclick = () => { el.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); fn(b.dataset.v); }); }
function applyTexts() {
  $('playBtn').textContent = T('play'); $('roomBtn').textContent = T('createRoom'); $('powerLbl').textContent = T('power');
  $('boardBtn').setAttribute('aria-label', T('leaderboard')); $('helpBtn').setAttribute('aria-label', T('itemsHelp')); $('settingsBtn').setAttribute('aria-label', T('settings')); $('pauseBtn').setAttribute('aria-label', T('pause'));
  $('lblAlive').textContent = T('alive'); $('lblZ').textContent = T('zombies'); $('lblGas').textContent = T('gas'); $('lblRev').textContent = T('reverse'); $('lblNitro').textContent = T('nitro');
  $('hint').textContent = T('keyHint'); $('lblSpec').textContent = T('spectating'); $('specNext').textContent = T('nextPlayer'); $('specLeave').textContent = T('backToMenu');
}

// ---------------- kalite ayarı ----------------
function applyQuality() {
  let q = save.settings.quality;
  if (q === 'auto') q = (navigator.hardwareConcurrency || 4) >= 6 && devicePixelRatio <= 3 ? 'high' : 'medium';
  const pr = q === 'low' ? 1 : q === 'medium' ? Math.min(devicePixelRatio, 1.5) : Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight);
  const ms = q === 'low' ? 1024 : 2048; if (sun.shadow.mapSize.x !== ms) { sun.shadow.mapSize.set(ms, ms); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  renderer.shadowMap.enabled = q !== 'low';
  return q;
}

// ---------------- maç akışı ----------------
let player = null, running = false, placeOrder = [], roundStart = 0, series = null, spectating = null;
const TINTS = ['#ff4a3a', '#3a8bff', '#7ad13a', '#c45cff', '#ffcf3a', '#ff8ad8', '#40e0d0'];
const myName = () => save.nick || T('you');
function botLoadout(power) {
  // oyuncunun gücüne yakın rastgele ekipman (eşleştirme dengesi)
  const lo = {}; let p = 0; const slots = Object.keys(D.SLOTS).sort(() => Math.random() - .5);
  for (const s of slots) { if (p >= power + 8) break; const types = Object.keys(D.ITEMS).filter(k => D.ITEMS[k].slot === s); const lvl = clamp(Math.round(power / 25 + (Math.random() - .3)), 1, 3); if (p + D.RARITY[lvl - 1].power > power + 14) continue; lo[s] = { type: types[Math.floor(Math.random() * types.length)], level: lvl }; p += D.RARITY[lvl - 1].power; }
  return lo;
}
function makeBots(n) {
  const power = D.computeStats(save.car, save.loadout).power, pers = Object.keys(PERS);
  return pickBots(n).map((b, i) => ({ name: b.name, cc: b.cc, carKey: ['Sports', 'Pickup', 'Truck'][Math.floor(Math.random() * 3)], loadout: botLoadout(power), tint: TINTS[i % TINTS.length], pers: pers[Math.floor(Math.random() * pers.length)], skill: clamp(D.botSkill(save.level) + (Math.random() - .5) * .2, .2, 1) }));
}
function startSeries({ total = 3, players = 6, bots = null } = {}) {
  series = { round: 0, total, bots: bots || makeBots(players - 1), pts: {}, kills: {}, zk: {} };
  for (const n of [myName(), ...series.bots.map(b => b.name)]) { series.pts[n] = 0; series.kills[n] = 0; series.zk[n] = 0; }
  startRound();
}
function startRound() {
  series.round++;
  for (const c of cars) c.dispose(); cars.length = 0; placeOrder = []; spectating = null; $('spectate').style.display = 'none';
  for (const d of debrisList) { world.removeBody(d.b); scene.remove(d.m); } debrisList.length = 0;
  for (const p of W.dynamic) { p.body.position.copy(p.start.p); p.body.quaternion.copy(p.start.q); p.body.velocity.setZero(); p.body.angularVelocity.setZero(); }
  const sp = [...W.spawns].sort(() => Math.random() - .5);
  player = new Car({ name: myName(), carKey: save.car, loadout: save.loadout, isPlayer: true, spawn: sp[0] }); cars.push(player);
  series.bots.forEach((b, i) => cars.push(new Car({ ...b, isPlayer: false, spawn: sp[(i + 1) % sp.length], ai: { t: 0, pers: b.pers, skill: b.skill, rev: 0 } })));
  for (const z of zombies) spawnZombie(z, true);
  camInit = false; roundStart = now; running = true; $('feed').innerHTML = '';
  showScreen('hud'); closePanel(); $('roundTxt').textContent = T('match', { r: series.round, t: series.total });
  renderSlotsHud();
}
function placesOf() { const alive = cars.filter(c => c.alive).sort((a, b) => b.time - a.time); return [...alive, ...[...placeOrder].reverse()]; }
function endRound() {
  running = false;
  const order = placesOf();
  order.forEach((c, i) => { series.pts[c.name] += D.POINTS[i] || 0; series.kills[c.name] += c.kills; series.zk[c.name] += c.zkills; });
  const place = order.indexOf(player) + 1;
  const firstOut = placeOrder[0]?.outAt; if (firstOut != null) { save.firstOut.push(Math.round(firstOut - roundStart)); save.firstOut = save.firstOut.slice(-30); }
  save.matches++;
  const xp = D.XP.play + D.XP.perPlace * (order.length - place) + D.XP.kill * player.kills + D.XP.zombie * player.zkills;
  const before = { level: save.level, xp: save.xp };
  const gain = D.addXp(save, xp); D.save(save);
  const rows = order.map((c, i) => `<tr class="${c.isPlayer ? 'me' : ''}"><td>${i + 1}</td><td>${c.cc ? flag(c.cc) + ' ' : ''}${esc(c.name)}</td><td>${c.kills}</td><td>${c.zkills}</td><td>+${D.POINTS[i] || 0}</td><td>${series.pts[c.name]}</td></tr>`).join('');
  const last = series.round >= series.total;
  openPanel(`<h2 class="${place === 1 ? 'gold' : ''}">${place === 1 ? T('won') : T('place', { n: place })}</h2>
    <table class="res"><tr><th>#</th><th>${T('thPlayer')}</th><th>${T('thKills')}</th><th>${T('thZombies')}</th><th>${T('thPts')}</th><th>${T('thSeries')}</th></tr>${rows}</table>
    ${xpBlock(before, xp, gain)}
    <button class="btn btn-main" id="resNext">${last ? T('seriesResult') : T('nextMatch', { r: series.round + 1, t: series.total })}</button>`);
  animateXp(before, gain);
  $('resNext').onclick = () => (last ? endSeries() : startRound());
}
function xpBlock(before, xp, gain) {
  return `<div class="xp"><div class="xprow"><span>${T('level')} <b id="xpLvl">${before.level}</b></span><b style="color:var(--amber)">${T('xpGained', { n: xp })}</b></div><div class="xpbar"><i id="xpFill" style="width:${before.xp / D.xpToNext(before.level) * 100}%"></i></div>
  ${gain.levels.map(l => `<div class="banner">${T('levelUp', { l })}</div>`).join('')}${gain.badges.map(l => `<div class="banner">${T('newBadge', { b: esc(L(D.BADGES[l])) })}</div>`).join('')}${gain.items.length ? `<div class="banner">${T('levelReward')} ${gain.items.map(itemChip).join(' ')}</div>` : ''}</div>`;
}
function animateXp(before, gain) { requestAnimationFrame(() => setTimeout(() => { const f = $('xpFill'); if (!f) return; if (gain.levels.length) { f.style.width = '100%'; setTimeout(() => { if (!$('xpFill')) return; $('xpLvl').textContent = save.level; f.style.transition = 'none'; f.style.width = '0'; requestAnimationFrame(() => { f.style.transition = ''; f.style.width = (save.xp / D.xpToNext(save.level) * 100) + '%'; }); }, 1000); } else f.style.width = (save.xp / D.xpToNext(save.level) * 100) + '%'; }, 60)); }
function endSeries() {
  const me = myName();
  const tbl = Object.keys(series.pts).map(n => ({ n, p: series.pts[n], k: series.kills[n], cc: series.bots.find(b => b.name === n)?.cc })).sort((a, b) => b.p - a.p || b.k - a.k);
  const won = tbl[0].n === me, myPts = series.pts[me];
  save.weekPts += myPts; save.monthPts += myPts;
  let reward = null, gain = { levels: [], badges: [], items: [] }, before = { level: save.level, xp: save.xp };
  if (won) { save.seriesWon++; reward = D.randomItem(D.REWARDS.series.min, D.REWARDS.series.max); save.inv.push(reward); gain = D.addXp(save, D.XP.series); }
  D.save(save);
  openPanel(`<h2 class="${won ? 'gold' : ''}">${won ? T('seriesChamp') : T('seriesOver')}</h2>
    <table class="res"><tr><th>#</th><th>${T('thPlayer')}</th><th>${T('thKills')}</th><th>${T('thTotal')}</th></tr>${tbl.map((r, i) => `<tr class="${r.n === me ? 'me' : ''}"><td>${i + 1}</td><td>${r.cc ? flag(r.cc) + ' ' : ''}${esc(r.n)}</td><td>${r.k}</td><td>${r.p}</td></tr>`).join('')}</table>
    ${won ? `<div class="banner">${T('seriesWonReward')}</div><div class="chest" style="--rc:${rar(reward).color}">${icon('chest')}</div><div style="text-align:center">${itemChip(reward)}</div><div class="dim small" style="text-align:center">${T('odds', { a: D.ODDS.series[0], b: D.ODDS.series[1], c: D.ODDS.series[2] })}</div>${xpBlock(before, D.XP.series, gain)}` : `<div class="banner dim">${T('seriesLost', { n: esc(tbl[0].n) })}</div>`}
    <div class="dim small" style="text-align:center">${T('ptsAdded', { n: myPts })}</div>
    <button class="btn btn-main" id="resNext">${T('toGarage')}</button>`);
  if (won) animateXp(before, gain);
  $('resNext').onclick = () => leaveToGarage();
}
function leaveToGarage() { running = false; series = null; for (const c of cars) c.dispose(); cars.length = 0; player = null; spectating = null; closePanel(); openGarage(); }

// ---------------- eşleşme ve oda ----------------
let mmTimer = null;
function openMatchmaking() {
  const n = 6; let left = 30;
  const bots = makeBots(n - 1);
  const cards = () => `<div class="slots8">${Array.from({ length: 8 }, (_, i) => i === 0 ? `<div class="pcard fill me"><b>${esc(myName())}</b><span class="dim">${T('level')} ${save.level}</span></div>` : i < n ? `<div class="pcard" id="pc${i}"><span class="dim">${T('waiting')}</span></div>` : `<div class="pcard" style="opacity:.3"></div>`).join('')}</div>`;
  openPanel(`<h2>${T('searching')}</h2><div class="big" id="mmLeft">0:30</div><div class="dim small" style="text-align:center" id="mmNote">${T('botsFillIn', { s: left })}</div>${cards()}<div style="display:flex;gap:8px"><button class="btn btn-sec" id="mmCancel" style="flex:1">${T('cancel')}</button><button class="btn btn-ghost" id="mmNow" style="flex:1">${T('startNow')}</button></div>`);
  const fillAndGo = () => { clearInterval(mmTimer); let i = 1; const step = () => { if (i < n) { const b = bots[i - 1], el = $('pc' + i); if (el) { el.className = 'pcard fill'; el.innerHTML = `<span class="fl">${flag(b.cc)}</span><b>${esc(b.name)}</b>`; } i++; setTimeout(step, 140); } else setTimeout(() => startSeries({ players: n, bots }), 500); }; step(); };
  mmTimer = setInterval(() => { left--; if (!$('mmLeft')) { clearInterval(mmTimer); return; } $('mmLeft').textContent = `0:${String(left).padStart(2, '0')}`; $('mmNote').textContent = T('botsFillIn', { s: left }); if (left <= 0) fillAndGo(); }, 1000);
  $('mmCancel').onclick = () => { clearInterval(mmTimer); closePanel(); };
  $('mmNow').onclick = fillAndGo;
}
function openRoom() {
  const code = String(Math.floor(100000 + Math.random() * 900000)), link = `https://azaleasan.com/gravewheels/room/${code}`;
  const cfg = { players: 6, bots: true, total: 3 };
  const draw = () => {
    openPanel(`<h2>${T('roomTitle')}</h2><div class="dim small" style="text-align:center">${T('roomCode')}</div><div class="code">${code}</div>
      <button class="btn btn-sec" id="rmCopy">${T('copyLink')}</button>
      <div class="opt"><span>${T('players')}</span>${seg('rmP', [2, 3, 4, 5, 6, 7, 8].map(v => [v, v]), cfg.players)}</div>
      <div class="opt"><span>${T('fillBots')}</span>${seg('rmB', [[1, T('on')], [0, T('off')]], cfg.bots ? 1 : 0)}</div>
      <div class="opt"><span>${T('matchCount')}</span>${seg('rmM', [[1, 1], [3, 3], [5, 5]], cfg.total)}</div>
      <div class="slots8">${Array.from({ length: cfg.players }, (_, i) => i === 0 ? `<div class="pcard fill me"><b>${esc(myName())}</b></div>` : `<div class="pcard"><span class="dim">${cfg.bots ? 'BOT' : T('waiting')}</span></div>`).join('')}</div>
      <div class="dim small">${T('roomNote')}</div>
      <div style="display:flex;gap:8px"><button class="btn btn-sec" id="rmCancel" style="flex:1">${T('cancel')}</button><button class="btn btn-main" id="rmStart" style="flex:2" ${cfg.bots ? '' : 'disabled'}>${T('startMatch')}</button></div>`);
    bindSeg('rmP', v => { cfg.players = +v; draw(); }); bindSeg('rmB', v => { cfg.bots = v === '1'; draw(); }); bindSeg('rmM', v => { cfg.total = +v; });
    $('rmCopy').onclick = () => { navigator.clipboard?.writeText(link).then(() => toast(T('copied')), () => toast(link)); };
    $('rmCancel').onclick = closePanel;
    $('rmStart').onclick = () => startSeries({ total: cfg.total, players: cfg.players });
  };
  draw();
}

// ---------------- izleme modu (elenince) ----------------
function startSpectate() {
  if (spectating && spectating.alive) return;
  const alive = cars.filter(c => c.alive); if (!alive.length) return;
  spectating = alive[0]; $('spectate').style.display = ''; $('specName').textContent = spectating.name;
}
function nextSpectate() { const alive = cars.filter(c => c.alive); if (!alive.length) return; const i = alive.indexOf(spectating); spectating = alive[(i + 1) % alive.length]; $('specName').textContent = spectating.name; }
$('specNext').onclick = nextSpectate;
$('specLeave').onclick = () => { endRound(); };
$('pauseBtn').onclick = () => {
  if (!running) return; running = false;
  openPanel(`<h2>${T('pause')}</h2><button class="btn btn-main" id="psRes">${T('resume')}</button><button class="btn btn-sec" id="psLeave">${T('leaveMatch')}</button>`);
  $('psRes').onclick = () => { closePanel(); running = true; last = performance.now(); };
  $('psLeave').onclick = () => leaveToGarage();
};

// ---------------- ana döngü ----------------
let last = performance.now(), camInit = false;
function step(dt) {
  const [thr, st, boost] = playerInput();
  player.drive(thr, st, boost, dt);
  for (const c of cars) if (!c.isPlayer) { const [t, s, b] = c.alive ? botInput(c, dt) : [0, 0, false]; c.drive(t, s, b, dt); }
  world.step(1 / 60, dt, 4);
  for (const c of cars) {
    c.sync();
    if (!c.alive && c.sinking) { c.body.velocity.y = Math.max(c.body.velocity.y, -.6); c.body.angularVelocity.set(Math.sin(now * 2.1) * .5, 0, Math.cos(now * 1.7) * .5); if (Math.random() < .2) particle(c.pos.x + (Math.random() - .5) * 2, .1, c.pos.z + (Math.random() - .5) * 2, { color: '#e8fbff', size: .15, vy: 1.2, life: .8, grow: .5, opacity: .8 }); continue; }
    if (!c.alive) { if (c.smoke && Math.random() < .3) particle(c.pos.x, c.pos.y + 1.2, c.pos.z, { color: '#2e2e2e', size: .5, vy: 2.5, life: 2, grow: .8, opacity: .5 }); continue; }
    c.comboT -= dt; if (c.comboT <= 0) { c.combo = 0; if (c.isPlayer) $('combo').classList.remove('on'); }
    c.time -= dt;
    // hareket ederken can yenilenmesi: her 5 sn +1 (hasardan sonra 3 sn durur)
    if (Math.abs(c.fwdSpeed) > 2 && now - (c.lastDmgT ?? -9) > BAL.regenPauseAfterHit && c.hp < c.maxHp) { c.regenAcc = (c.regenAcc || 0) + dt; if (c.regenAcc >= BAL.regenEvery) { c.regenAcc = 0; c.hp = Math.min(c.maxHp, c.hp + 1); if (c.isPlayer) floatText('+1', c.pos.x, c.pos.y + 3, c.pos.z, '#5cff9a', 16); } }
    // rampa inişi: havadan inince hızın %85'i korunur
    const air = c.v.wheelInfos.every(w => !w.isInContact);
    if (air) { c.airT = (c.airT || 0) + dt; if (c.airT > .15) { c.airVel ||= { x: c.body.velocity.x, z: c.body.velocity.z }; } }
    else { if (c.airVel && c.airT > .3) { const hv = Math.hypot(c.body.velocity.x, c.body.velocity.z), av = Math.hypot(c.airVel.x, c.airVel.z) * BAL.landingKeep; if (hv < av) { const k = av / Math.max(hv, .01); const f = c.body.quaternion.vmult(new CANNON.Vec3(0, 0, 1)); if (hv < 1) { c.body.velocity.x = f.x * av; c.body.velocity.z = f.z * av; } else { c.body.velocity.x *= k; c.body.velocity.z *= k; } } } c.airT = 0; c.airVel = null; }
    if (c.pos.y < -1.3) c.eliminate('sea');
    else if (c.time <= 0) { c.time = 0; c.eliminate('time'); }
    // ters dönme kurtarma
    const up = c.body.quaternion.vmult(new CANNON.Vec3(0, 1, 0));
    if (up.y < .35) { c.flipT += dt; if (c.flipT > 2.2) { c.flipT = 0; const hh = c.heading; c.body.quaternion.setFromEuler(0, hh, 0); c.body.position.y += 2; c.body.velocity.setZero(); c.body.angularVelocity.setZero(); c.damage(5, null); } } else c.flipT = 0;
  }
  for (const p of W.dynamic) if (!p.body.sleepState || p.body.sleepState !== CANNON.Body.SLEEPING) { p.m.position.copy(p.body.position); p.m.quaternion.copy(p.body.quaternion); p.m.translateY(-p.m.userData.off); }
  for (const d of debrisList) { d.m.position.copy(d.b.position); d.m.quaternion.copy(d.b.quaternion); }
  updateZombies(dt);
  const alive = cars.filter(c => c.alive);
  // maç sonu: tek kişi kaldıysa, süre dolduysa ya da hayatta yalnızca botlar kaldıysa (gerçek oyuncu yoksa beklemeden biter)
  const humansAlive = alive.some(c => !c.isBot);
  if (alive.length <= 1 || !humansAlive || now - roundStart > BAL.maxRound) { if (!player._endT) player._endT = now; if (now - player._endT > 1.6) endRound(); }
  else if (!player.alive) startSpectate();
}

// ---------------- mini harita ----------------
const mm = $('mm'), mctx = mm.getContext('2d');
let mmBase = null; const MMR = 118; // haritanın gösterdiği yarıçap (m)
function buildMinimap() {
  const S = 240, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const wx = (x / S * 2 - 1) * MMR, wz = (y / S * 2 - 1) * MMR, h = H(wx, wz), i = (y * S + x) * 4;
    let col;
    if (h < 0) col = h < -2 ? [18, 52, 82] : [28, 92, 120];
    else if (Math.abs(H(wx + 1.5, wz) - h) + Math.abs(H(wx, wz + 1.5) - h) > 1.6) col = [200, 70, 60]; // uçurum
    else if (roadDist(wx, wz) < 3.5) col = [70, 74, 82];
    else if (h < 1) col = [210, 190, 140]; else col = [70 + h * 6, 120 + h * 4, 66];
    img.data.set([...col, 255], i);
  }
  g.putImageData(img, 0, 0); mmBase = c;
}
$('mm').onclick = () => $('mm').classList.toggle('big');
function drawMinimap(tgt) {
  const S = mm.width; mctx.clearRect(0, 0, S, S);
  mctx.save(); mctx.beginPath(); mctx.arc(S / 2, S / 2, S / 2 - 1, 0, Math.PI * 2); mctx.clip();
  mctx.fillStyle = '#12344f'; mctx.fillRect(0, 0, S, S); if (mmBase) mctx.drawImage(mmBase, 0, 0, S, S);
  const P = (x, z) => [(x / MMR + 1) / 2 * S, (z / MMR + 1) / 2 * S];
  mctx.fillStyle = 'rgba(120,255,120,.35)'; for (const z of zombies) if (z.state === 'walk' || z.state === 'run') { const [x, y] = P(z.x, z.z); mctx.fillRect(x - 1, y - 1, 2.5, 2.5); }
  for (const c of cars) { if (!c.alive) continue; const [x, y] = P(c.pos.x, c.pos.z);
    if (c.isPlayer) { const h = c.heading; mctx.save(); mctx.translate(x, y); mctx.rotate(-h + Math.PI); mctx.fillStyle = '#38bdf8'; mctx.strokeStyle = '#fff'; mctx.lineWidth = 1.5; mctx.beginPath(); mctx.moveTo(0, -8); mctx.lineTo(6, 6); mctx.lineTo(-6, 6); mctx.closePath(); mctx.fill(); mctx.stroke(); mctx.restore(); }
    else { mctx.fillStyle = c.isBot ? '#c7cbd1' : '#ff5d5d'; mctx.strokeStyle = '#000'; mctx.lineWidth = 1; mctx.beginPath(); mctx.arc(x, y, 4.5, 0, Math.PI * 2); mctx.fill(); mctx.stroke(); } }
  mctx.restore();
}
// ekran dışındaki yakın rakipler için kenar okları
const arrowPool = [];
function drawArrows(tgt) {
  let k = 0;
  for (const c of cars) {
    if (!c.alive || c === tgt) continue;
    const d = Math.hypot(c.pos.x - tgt.pos.x, c.pos.z - tgt.pos.z); if (d > 70) continue;
    tmpV.set(c.pos.x, c.pos.y, c.pos.z).project(camera);
    const sx = (tmpV.x + 1) / 2 * innerWidth, sy = (1 - tmpV.y) / 2 * innerHeight;
    if (sx > 0 && sx < innerWidth && sy > 0 && sy < innerHeight && tmpV.z < 1) continue;
    const cx = innerWidth / 2, cy = innerHeight / 2, ang = Math.atan2(sy - cy, sx - cx), m = 26;
    const t = Math.min((cx - m) / Math.abs(Math.cos(ang) || 1e-6), (cy - m) / Math.abs(Math.sin(ang) || 1e-6));
    let a = arrowPool[k]; if (!a) { a = document.createElement('div'); a.className = 'offarrow'; $('arrows').appendChild(a); arrowPool.push(a); }
    a.style.display = ''; a.style.left = (cx + Math.cos(ang) * t - 9) + 'px'; a.style.top = (cy + Math.sin(ang) * t - 9) + 'px'; a.style.transform = `rotate(${ang + Math.PI / 2}rad)`; a.style.opacity = 1 - d / 80; k++;
  }
  for (; k < arrowPool.length; k++) arrowPool[k].style.display = 'none';
}

function render(dt) {
  if (!player) return;
  const portrait = innerHeight > innerWidth, hgt = portrait ? 52 : 34, back = portrait ? 34 : 23;
  const tgt = (spectating && spectating.alive) ? spectating : player;
  const p = tgt.pos, h = tgt.heading, lead = clamp(tgt.fwdSpeed, -10, 30) * .35;
  tmpV.set(p.x + Math.sin(h) * lead, hgt, p.z + Math.cos(h) * lead + back);
  if (!camInit) { camera.position.copy(tmpV); camInit = true; } else camera.position.lerp(tmpV, 1 - Math.pow(.002, dt));
  camShake *= Math.pow(.03, dt);
  camera.position.x += (Math.random() - .5) * camShake; camera.position.z += (Math.random() - .5) * camShake;
  camera.lookAt(camera.position.x, p.y * .5, camera.position.z - back);
  sun.position.set(p.x + 25, 60, p.z + 30); sun.target.position.set(p.x, 0, p.z);
  W.update(now, camera.position, dt);
  updateParts(dt);
  for (const c of cars) {
    const [sx, sy, vis] = project(c.pos.x, c.pos.y + 3.2, c.pos.z);
    c.tag.style.display = vis && c.alive ? '' : 'none'; c.tag.style.left = sx + 'px'; c.tag.style.top = sy + 'px';
    c.bar.style.width = Math.max(0, c.hp / c.maxHp * 100) + '%';
  }
  for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.t += dt; f.p.y += dt * 3; const [sx, sy] = project(f.p.x, f.p.y, f.p.z); f.el.style.left = sx + 'px'; f.el.style.top = sy + 'px'; f.el.style.opacity = Math.min(1, 2 - f.t * 2); if (f.t > 1) { f.el.remove(); floats.splice(i, 1); } }
  const s = Math.max(0, Math.ceil(player.time));
  $('timer').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; $('timer').classList.toggle('low', s <= 10);
  const prot = BAL.startProtect - (now - roundStart); $('protTxt').textContent = prot > 0 ? T('protect', { s: Math.ceil(prot) }) : '';
  $('hpFill').style.width = (player.hp / player.maxHp * 100) + '%'; $('hpTxt').textContent = `${Math.max(0, Math.ceil(player.hp))} / ${player.maxHp}`;
  $('hpBar').classList.toggle('low', player.hp / player.maxHp < .3);
  $('nitroFill').style.width = (player.nitro / player.nitroMax * 100) + '%'; $('nitroBtn').style.setProperty('--n', player.nitro / player.nitroMax);
  $('alive').textContent = `${cars.filter(c => c.alive).length}/${cars.length}`; $('zk').textContent = player.zkills;
  const ord = [...cars].sort((a, b) => (b.alive - a.alive) || b.time - a.time), top = ord.slice(0, 3); if (!top.includes(player)) top.push(player);
  $('board').innerHTML = top.map(c => `<div class="${c.isPlayer ? 'me' : ''} ${c.alive ? '' : 'out'}"><span>${ord.indexOf(c) + 1}. ${esc(c.name)}</span><span>${Math.ceil(c.time)}s</span></div>`).join('');
  if ((frameN++ & 1) === 0) drawMinimap(tgt);
  drawArrows(tgt);
  renderer.render(scene, camera);
}
let frameN = 0;
function tick(t) {
  const dt = Math.min(.05, (t - last) / 1000); last = t; now += dt;
  if (screen === 'garage') garageRender(dt);
  else if (screen === 'hud') { if (running) step(dt); render(dt); }
  requestAnimationFrame(tick);
}

// ---------------- garaj ----------------
const garage = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(35, 1, .1, 100), turn: .6, car: null, drag: null };
{ const g = garage.scene; g.background = new THREE.Color('#121821'); g.fog = new THREE.Fog('#121821', 14, 30); g.add(new THREE.HemisphereLight('#dfe9ff', '#2a3038', 1.2)); const l = new THREE.DirectionalLight('#fff', 2.6); l.position.set(4, 8, 5); l.castShadow = true; g.add(l); const rim = new THREE.DirectionalLight('#7cc8ff', 1.2); rim.position.set(-5, 3, -6); g.add(rim);
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(5, 5.3, .3, 64), new THREE.MeshStandardMaterial({ color: '#232a33', metalness: .4, roughness: .5 })); floor.position.y = -.15; floor.receiveShadow = true; g.add(floor);
  const ringM = new THREE.Mesh(new THREE.TorusGeometry(5.05, .04, 8, 96), new THREE.MeshBasicMaterial({ color: '#ffb020' })); ringM.rotation.x = Math.PI / 2; g.add(ringM); }
function refreshGarageCar() {
  if (garage.car) garage.scene.remove(garage.car);
  const m = buildCarVisual(save.car, save.loadout); const info = analyzeCar(D.CARS[save.car].model); m.position.y = info.origin.y; garage.car = m; garage.scene.add(m);
  const wide = innerWidth > innerHeight, Wd = innerWidth, Hd = innerHeight; garage.cam.aspect = Wd / Hd;
  if (wide) { garage.cam.position.set(0, 5.2, 15); garage.cam.lookAt(0, .6, 0); garage.cam.setViewOffset(Wd, Hd, 0, Hd * .17, Wd, Hd); }
  else { garage.cam.position.set(0, 10, 28); garage.cam.lookAt(0, .6, 0); garage.cam.setViewOffset(Wd, Hd, 0, Hd * .12, Wd, Hd); }
  garage.cam.updateProjectionMatrix();
}
function garageRender(dt) { if (!garage.drag) garage.turn += dt * .35; if (garage.car) garage.car.rotation.y = garage.turn; renderer.render(garage.scene, garage.cam); }
renderer.domElement.addEventListener('pointerdown', e => { if (screen === 'garage') garage.drag = { x: e.clientX, t: garage.turn }; });
addEventListener('pointermove', e => { if (garage.drag) garage.turn = garage.drag.t + (e.clientX - garage.drag.x) * .01; });
addEventListener('pointerup', () => { garage.drag = null; });
function openGarage() { showScreen('garage'); refreshGarageCar(); renderGarage(); }
function renderGarage() {
  applyTexts();
  const st = D.computeStats(save.car, save.loadout), def = D.CARS[save.car];
  $('pName').textContent = save.nick || T('you'); const b = D.currentBadge(save); $('pBadge').textContent = b ? L(D.BADGES[b]) : `${T('level')} ${save.level}`;
  $('lvlNum').textContent = save.level; $('lvlRing').style.setProperty('--p', Math.round(save.xp / D.xpToNext(save.level) * 100));
  const daily = D.canClaimDaily(save); $('dailyDot').style.display = daily ? '' : 'none'; $('dailyTxt').textContent = daily ? T('dailyReward') : T('adsLeft', { n: D.adsLeft(save) });
  $('carName').textContent = L(def.name); $('carDesc').textContent = L(def.desc); $('power').textContent = st.power;
  const bar = (k, v) => `<div class="stat"><span>${T('stat.' + k)}</span><i><b style="width:${v * 20}%"></b></i><em></em></div>`;
  $('carStats').innerHTML = bar('speed', def.stat.speed) + bar('accel', def.stat.accel) + bar('tough', def.stat.tough) + bar('weight', def.stat.weight) + `<div class="stat"><span>${T('stat.hp')}</span><span></span><em>${st.hp}</em></div>`;
  $('slots').innerHTML = Object.keys(D.SLOTS).map(k => { const it = save.loadout[k]; return `<button class="slot ${it ? 'has' : ''}" data-slot="${k}" style="${it ? `--rc:${rar(it).color}` : ''}">${icon(it ? D.ITEMS[it.type].icon : k)}<span>${esc(L(D.SLOTS[k]))}</span></button>`; }).join('');
  $('slots').querySelectorAll('.slot').forEach(b => b.onclick = () => openSlotSheet(b.dataset.slot));
}
function openSheet() { $('sheet').classList.add('on'); $('scrim').style.display = 'block'; }
function closeSheet() { $('sheet').classList.remove('on'); $('scrim').style.display = 'none'; }
$('scrim').onclick = closeSheet;
function openSlotSheet(slot) {
  const items = save.inv.filter(i => D.ITEMS[i.type].slot === slot).sort((a, b) => b.level - a.level || a.type.localeCompare(b.type));
  $('sheetTitle').innerHTML = `${icon(slot)} ${esc(L(D.SLOTS[slot]))}`;
  $('sheetNote').textContent = items.length ? T('adsLeft', { n: D.adsLeft(save) }) : T('noItemsSlot');
  $('cards').innerHTML = items.map(it => {
    const on = save.loadout[slot]?.id === it.id, u = D.upgradeInfo(save, it);
    const up = u.max ? '' : u.locked ? `<button class="btn btn-ghost" disabled>${T('needLevel', { l: u.minLevel })}</button>` : `<button class="btn btn-sec" data-up="${it.id}" ${D.adsLeft(save) > 0 ? '' : 'disabled'}>${T('upgrade')} ${u.have}/${u.need}</button>`;
    return `<div class="card ${on ? 'on' : ''}" style="--rc:${rar(it).color}"><div class="t">${icon(D.ITEMS[it.type].icon)}${esc(itemName(it))}</div><div class="r">${esc(L(rar(it).name))}${on ? ' · ' + T('equipped') : ''}</div><div class="fx">${esc(effectText(it.type, it.level))}</div>${u.max ? '' : `<div class="pips">${Array.from({ length: u.need }, (_, i) => `<i class="${i < u.have ? 'f' : ''}"></i>`).join('')}</div>`}<div class="row"><button class="btn ${on ? 'btn-ghost' : 'btn-main'}" data-eq="${it.id}">${on ? T('unequip') : T('equip')}</button>${up}</div></div>`;
  }).join('');
  $('cards').querySelectorAll('[data-eq]').forEach(b => b.onclick = () => { const it = save.inv.find(x => x.id === b.dataset.eq); if (save.loadout[slot]?.id === it.id) delete save.loadout[slot]; else save.loadout[slot] = it; D.save(save); vibrate(10); refreshGarageCar(); renderGarage(); openSlotSheet(slot); });
  $('cards').querySelectorAll('[data-up]').forEach(b => b.onclick = () => { const it = save.inv.find(x => x.id === b.dataset.up); playAd(() => { const r = D.watchUpgradeAd(save, it); D.save(save); if (r === 'up') { refreshGarageCar(); toast(T('upgraded', { item: itemName(it), rarity: L(rar(it).name) })); } renderGarage(); openSlotSheet(slot); }); });
  openSheet();
}
function playAd(done) {
  if (D.adsLeft(save) <= 0) { toast(T('noAdsLeft')); return; }
  let n = 3;
  openPanel(`<h2>${T('adTitle')}</h2><div class="adbox" id="adCount">${n}</div><div class="dim small" style="text-align:center">${T('adNote')}</div>`);
  const iv = setInterval(() => { n--; const el = $('adCount'); if (el) el.textContent = n; if (n <= 0) { clearInterval(iv); closePanel(); done(); } }, 1000);
}
function reveal(items, title, note = '') {
  const it = items[0];
  openPanel(`<h2 class="gold">${title}</h2><div class="chest" style="--rc:${rar(it).color}">${icon('chest')}</div><div style="text-align:center">${items.map(itemChip).join(' ')}</div>${note ? `<div class="dim small" style="text-align:center">${note}</div>` : ''}<button class="btn btn-main" id="rvOk">${T('ok')}</button>`);
  vibrate(30); $('rvOk').onclick = () => { closePanel(); renderGarage(); };
}
$('dailyBtn').onclick = () => {
  if (!D.canClaimDaily(save)) { toast(T('adsLeft', { n: D.adsLeft(save) })); return; }
  playAd(() => { D.useAd(save); save.claimDay = D.today(); const it = D.randomItem(1, 1); save.inv.push(it); D.save(save); reveal([it], T('dailyGot'), T('odds', { a: D.ODDS.ad[0], b: D.ODDS.ad[1], c: D.ODDS.ad[2] }) + ' · ' + T('tomorrow')); });
};
$('prevCar').onclick = () => { const k = Object.keys(D.CARS); save.car = k[(k.indexOf(save.car) + k.length - 1) % k.length]; D.save(save); renderGarage(); refreshGarageCar(); };
$('nextCar').onclick = () => { const k = Object.keys(D.CARS); save.car = k[(k.indexOf(save.car) + 1) % k.length]; D.save(save); renderGarage(); refreshGarageCar(); };
$('playBtn').onclick = () => openMatchmaking();
$('roomBtn').onclick = () => openRoom();
function renderSlotsHud() { $('hudItems').innerHTML = Object.values(save.loadout).map(it => `<span style="--rc:${rar(it).color}" title="${esc(itemName(it))}">${icon(D.ITEMS[it.type].icon)}</span>`).join(''); }

// sıralama
function boardList(kind) { const isW = kind === 'week', key = isW ? save.week : save.month, mine = isW ? save.weekPts : save.monthPts; return [...D.fakeBoard(key, isW ? 1 : 4), { name: save.nick || T('you'), pts: mine, me: true }].sort((a, b) => b.pts - a.pts); }
function openBoard(kind) {
  const isW = kind === 'week', list = boardList(kind), rank = list.findIndex(r => r.me) + 1;
  const rw = isW ? [T('rw1w'), T('rw2w'), T('rw3w')] : [T('rw1m'), T('rw2m'), T('rw3m')];
  openPanel(`<h2>${T('leaderboard')}</h2>${seg('lbTab', [['week', T('weekly')], ['month', T('monthly')]], kind)}
  <ol class="lb">${list.slice(0, 10).map((r, i) => `<li class="${r.me ? 'me' : ''}"><span>${i + 1}. ${esc(r.name)}</span><b>${r.pts}</b>${i < 3 ? `<em>${rw[i]}</em>` : ''}</li>`).join('')}</ol>
  <div class="dim small">${T('yourRank', { n: rank })} · ${T('fakeNote')}</div>
  <div style="display:flex;gap:8px"><button class="btn btn-ghost" id="endPeriod" style="flex:1">${isW ? T('endPeriodW') : T('endPeriodM')}</button><button class="btn btn-sec" id="lbClose" style="flex:1">${T('close')}</button></div>`, () => { });
  bindSeg('lbTab', v => openBoard(v)); $('lbClose').onclick = closePanel;
  $('endPeriod').onclick = () => {
    const r = boardList(kind).findIndex(x => x.me);
    if (isW) save.weekPts = 0; else save.monthPts = 0;
    if (r < 3) { const t = D.REWARDS[isW ? 'week' : 'month'][r], got = []; for (let i = 0; i < t.count; i++) got.push(D.randomItem(t.min, t.max)); if (t.plus) got.push(D.randomItem(t.plus.min, t.plus.max)); save.inv.push(...got); D.save(save); reveal(got, T('periodEnd'), T('periodWin', { n: r + 1 })); }
    else { D.save(save); openPanel(`<h2>${T('periodEnd')}</h2><div class="banner dim">${T('periodLose', { n: r + 1 })}</div><button class="btn btn-main" id="peOk">${T('ok')}</button>`); $('peOk').onclick = closePanel; }
  };
}
$('boardBtn').onclick = () => openBoard('week');
$('helpBtn').onclick = () => { openPanel(`<h2>${T('itemsHelp')}</h2><table class="itbl"><tr><th></th><th>${esc(L(D.RARITY[0].name))} / ${esc(L(D.RARITY[1].name))} / ${esc(L(D.RARITY[2].name))}</th></tr>${Object.entries(D.ITEMS).map(([k, v]) => `<tr><td>${icon(v.icon)} ${esc(L(v.name))}<div class="dim small">${esc(L(D.SLOTS[v.slot]))}</div></td><td>${[1, 2, 3].map(l => esc(effectText(k, l))).join('<br>')}</td></tr>`).join('')}</table><div class="small">${T('balanceNote')}</div><div class="dim small">${T('credits')}</div><button class="btn btn-sec" id="hpClose">${T('close')}</button>`, () => { }); $('hpClose').onclick = closePanel; };

// ayarlar
function openSettings() {
  openPanel(`<h2>${T('settings')}</h2>
    <div class="opt"><span>${T('nickname')}</span><span style="display:flex;gap:6px;flex:1;max-width:260px"><input class="txt" id="stNick" maxlength="16" value="${esc(save.nick)}"><button class="btn btn-sec" id="stNickSave">${T('save')}</button></span></div>
    <div class="opt"><span>${T('language')}</span>${seg('stLang', [['tr', 'Türkçe'], ['en', 'English']], getLang())}</div>
    <div class="opt"><span>${T('graphics')}</span>${seg('stQ', [['auto', T('auto')], ['low', T('low')], ['medium', T('medium')], ['high', T('high')]], save.settings.quality)}</div>
    <div class="opt"><span>${T('blood')}</span>${seg('stBlood', [[1, T('on')], [0, T('off')]], save.settings.blood ? 1 : 0)}</div>
    <div class="opt"><span>${T('vibration')}</span>${seg('stVib', [[1, T('on')], [0, T('off')]], save.settings.haptics ? 1 : 0)}</div>
    <div class="opt"><span>${T('legal')}</span><span class="small"><a href="${LEGAL.terms}" target="_blank" rel="noopener">${T('terms')}</a> · <a href="${LEGAL.privacy}" target="_blank" rel="noopener">${T('privacy')}</a> · <a href="${LEGAL.support}" target="_blank" rel="noopener">${T('support')}</a></span></div>
    <button class="btn btn-ghost" id="stDel" style="color:var(--foe)">${T('deleteAccount')}</button>
    <div class="dim small">${T('testTools')}</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn btn-ghost" id="stAll">${T('giveAll')}</button><button class="btn btn-ghost" id="stLv">${T('plus5')}</button></div>
    <button class="btn btn-sec" id="stClose">${T('close')}</button>`, () => renderGarage());
  $('stNickSave').onclick = () => { const v = $('stNick').value.trim(); if (!validNick(v)) { toast(T('nickBad')); return; } save.nick = v; D.save(save); toast('✓'); renderGarage(); };
  bindSeg('stLang', v => { save.lang = v; setLang(v); D.save(save); openSettings(); renderGarage(); });
  bindSeg('stQ', v => { save.settings.quality = v; D.save(save); applyQuality(); });
  bindSeg('stBlood', v => { save.settings.blood = v === '1'; D.save(save); });
  bindSeg('stVib', v => { save.settings.haptics = v === '1'; D.save(save); vibrate(20); });
  $('stDel').onclick = () => { openPanel(`<h2>${T('deleteAccount')}</h2><div class="banner dim">${T('deleteConfirm')}</div><div style="display:flex;gap:8px"><button class="btn btn-sec" id="dlNo" style="flex:1">${T('cancel')}</button><button class="btn btn-main" id="dlYes" style="flex:1;background:var(--foe);color:#fff">${T('deleteYes')}</button></div>`); $('dlNo').onclick = openSettings; $('dlYes').onclick = () => { D.resetSave(); save = D.load(); toast(T('deleted')); closePanel(); onboarding(); }; };
  $('stAll').onclick = () => { for (const t of Object.keys(D.ITEMS)) for (let l = 1; l <= 3; l++) if (!save.inv.find(i => i.type === t && i.level === l)) save.inv.push(D.newItem(t, l)); D.save(save); toast('✓'); renderGarage(); };
  $('stLv').onclick = () => { const g = D.addXp(save, Array.from({ length: 5 }, (_, i) => D.xpToNext(save.level + i)).reduce((a, b) => a + b, 0) - save.xp); D.save(save); toast(`${T('level')} ${save.level}${g.items.length ? ' · +' + g.items.length : ''}`); renderGarage(); };
  $('stClose').onclick = () => { closePanel(); renderGarage(); };
}
$('settingsBtn').onclick = openSettings;
const BAD = ['amk', 'aq', 'orospu', 'sik', 'piç', 'yarrak', 'fuck', 'shit', 'bitch', 'nigger', 'cunt', 'admin', 'claude'];
const validNick = v => /^[\p{L}\d_]{3,16}$/u.test(v) && !BAD.some(b => v.toLowerCase().includes(b));
function onboarding() {
  showScreen('garage'); refreshGarageCar(); renderGarage();
  const draw = () => {
    openPanel(`<h2>${T('welcome')}</h2>
      <div class="opt"><span>${T('language')}</span>${seg('obLang', [['tr', 'Türkçe'], ['en', 'English']], getLang())}</div>
      <label class="dim small" for="obNick">${T('chooseNick')}</label><input class="txt" id="obNick" maxlength="16" autocomplete="off" value="${esc(save.nick)}"><div class="dim small">${T('nickHint')}</div>
      <label class="chk"><input type="checkbox" id="obOk"><span>${T('acceptTerms', { terms: `<a href="${LEGAL.terms}" target="_blank" rel="noopener">${T('terms')}</a>`, privacy: `<a href="${LEGAL.privacy}" target="_blank" rel="noopener">${T('privacy')}</a>` })}</span></label>
      <button class="btn btn-main" id="obGo">${T('start')}</button>`);
    bindSeg('obLang', v => { save.nick = $('obNick').value; setLang(v); save.lang = v; draw(); renderGarage(); });
    $('obGo').onclick = () => { const v = $('obNick').value.trim(); if (!validNick(v)) { toast(T('nickBad')); return; } if (!$('obOk').checked) { toast(T('mustAccept')); return; } save.nick = v; save.lang = getLang(); save.acceptedTerms = D.today(); D.save(save); closePanel(); renderGarage(); };
  };
  draw();
}

addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); if (screen === 'garage') refreshGarageCar(); if (screen === 'hud') resetJoy(); });
if (matchMedia('(pointer: coarse)').matches) $('hint').style.display = 'none';

// ---------------- başlat ----------------
setLang(save.lang || detectLang()); applyTexts(); $('loadTxt').textContent = T('loading');
(async () => {
  try {
    await loadAll();
    $('loadTxt').textContent = T('buildingIsland');
    await new Promise(r => setTimeout(r, 30));
    const q = applyQuality(); W = buildWorld(scene, world, A, mats, q === 'low' ? { photos: PHOTOS, texSize: 512, grass: 4000, waterSeg: 100 } : q === 'medium' ? { photos: PHOTOS, texSize: 1024, grass: 10000, waterSeg: 160 } : { photos: PHOTOS, texSize: 1024, grass: 18000, waterSeg: 220 });
    for (const p of W.dynamic) p.start = { p: p.body.position.clone(), q: p.body.quaternion.clone() };
    for (let i = 0; i < 34; i++) makeZombie(i);
    buildMinimap();
    if (!save.nick || !save.acceptedTerms) onboarding(); else openGarage();
    requestAnimationFrame(tick);
  } catch (e) { $('loadTxt').textContent = T('loadError', { e: e.message }); console.error(e); }
})();
window.__g = { scene, camera, renderer, advance(sec) { const n = Math.round(sec * 60); for (let i = 0; i < n && running; i++) { now += 1 / 60; step(1 / 60); } }, get player() { return player; }, cars, zombies, startSeries, get screen() { return screen; }, world, save: () => save, setSave(s) { save = s; }, get running() { return running; } };
