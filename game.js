import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { buildWorld, H, islandR } from './world.js';
import * as D from './data.js';
import { T, L, setLang, getLang, detectLang, LEGAL } from './lang.js';
import { pickBots, flag, nickProblem } from './names.js';
import { createSim, BAL, makeBotEntries, layoutHash } from './sim.js';
import { createNet } from './net.js';
import * as S from './supa.js';
import * as N from './native.js';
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

// ---------------- görsel malzemeler ----------------
const mats = { metal: new THREE.MeshStandardMaterial({ color: '#7b7f86', metalness: .6, roughness: .45 }), wood: new THREE.MeshStandardMaterial({ color: '#9a6b42', roughness: .9 }), woodDark: new THREE.MeshStandardMaterial({ color: '#5a3b22', roughness: .9 }) };
const steel = new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: .85, roughness: .25 });
const darkSteel = new THREE.MeshStandardMaterial({ color: '#4a4e55', metalness: .7, roughness: .4 });

let W; // dünya görseli
let SIM = null; // tek oyunculu simülasyon
let NET = null; // online bağlantı (net.js)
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
// sim.js için düz sayılar (sunucuya da aynı veri gider)
function carSpecs() { const o = {}; for (const k of ['Pickup', 'Sports', 'Truck']) { const i = analyzeCar(k); o[k] = { r: i.r, fz: i.fz, bz: i.bz, wx: i.wx, wy: i.wy, origin: { x: i.origin.x, y: i.origin.y, z: i.origin.z }, len: i.len, wid: i.wid, bodyMaxY: i.body.max.y, bodyMinZ: i.body.min.z, bodyMaxZ: i.body.max.z }; } return o; }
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

// ---------------- araç görünümü ----------------
// src: tek oyunculu modda simülasyondaki araç, online modda sunucudan gelen araç durumu.
// İkisi de aynı alanları verir (pos, quat, heading, fwdSpeed, hp, time ...), görsel taraf farkı bilmez.
const cars = []; // CarView, id sırasıyla
class CarView {
  constructor(src, isPlayer) {
    this.src = src; this.isPlayer = isPlayer;
    this.mesh = buildCarVisual(src.carKey, src.loadout, isPlayer ? null : src.tint); scene.add(this.mesh);
    this.wr = analyzeCar(D.CARS[src.carKey].model).r;
    this.makeTag();
  }
  makeTag() {
    const t = document.createElement('div'); t.className = 'tag';
    const col = this.isPlayer ? '#38bdf8' : '#ff6b6b';
    t.innerHTML = `<span style="color:${col}">${this.cc ? flag(this.cc) + ' ' : ''}${esc(this.name)}</span><div class="bar"><i style="background:${col}"></i></div>`;
    $('tags').appendChild(t); this.tag = t; this.bar = t.querySelector('i');
  }
  get id() { return this.src.id; } get name() { return this.src.name; } get cc() { return this.src.cc; } get isBot() { return this.src.isBot; } get human() { return this.src.human; }
  get pos() { return this.src.pos; } get quat() { return this.src.quat; } get vel() { return this.src.vel; } get heading() { return this.src.heading; } get fwdSpeed() { return this.src.fwdSpeed; }
  get hp() { return this.src.hp; } get maxHp() { return this.src.maxHp; } get time() { return this.src.time; } get nitro() { return this.src.nitro; } get nitroMax() { return this.src.nitroMax; }
  get alive() { return this.src.alive; } get kills() { return this.src.kills; } get zkills() { return this.src.zkills; } get combo() { return this.src.combo; } get ai() { return this.src.ai; }
  get loadout() { return this.src.loadout; } get carKey() { return this.src.carKey; } get outAt() { return this.src.outAt; }
  sync(dt) {
    const s = this.src;
    this.mesh.position.copy(s.pos); this.mesh.quaternion.copy(s.quat);
    for (const p of this.mesh.userData.wheelPivots) { if (p.front) p.pivot.rotation.y = s.steer || 0; p.spin.rotation.x += s.fwdSpeed * dt / this.wr; }
    for (const fl of this.mesh.userData.flames) { fl.visible = !!s.boosting || (s.thr > 0 && Math.abs(s.fwdSpeed) > 15 && s.loadout.engine?.type === 'turbo'); fl.scale.y = .7 + Math.random() * .6; }
    if (!s.alive && s.sinking) { if (Math.random() < .2) particle(s.pos.x + (Math.random() - .5) * 2, .1, s.pos.z + (Math.random() - .5) * 2, { color: '#e8fbff', size: .15, vy: 1.2, life: .8, grow: .5, opacity: .8 }); }
    else if (!s.alive && s.smoke && Math.random() < .3) particle(s.pos.x, s.pos.y + 1.2, s.pos.z, { color: '#2e2e2e', size: .5, vy: 2.5, life: 2, grow: .8, opacity: .5 });
  }
  dispose() { scene.remove(this.mesh); this.tag.remove(); }
}
function clearCarViews() { for (const c of cars) c.dispose(); cars.length = 0; }
function buildCarViews(list, meId) { clearCarViews(); for (const s of list) cars.push(new CarView(s, s.id === meId)); player = cars[meId] || null; }

// ---------------- olaylar → efektler ----------------
// Simülasyonun (ya da sunucunun) bildirdiği olayları sese/ışığa/yazıya çevirir.
function handleEvent(e) {
  const c = cars[e.id];
  switch (e.t) {
    case 'dmg': {
      if (!c) return;
      if (c.isPlayer) { flashHurt(); vibrate(e.by >= 0 ? 35 : 15); camShake = Math.max(camShake, Math.min(1.2, e.n / 25)); }
      if (e.by >= 0) { c.tag.classList.remove('blink'); void c.tag.offsetWidth; c.tag.classList.add('blink'); }
      c.dmgAcc = (c.dmgAcc || 0) + e.n; if (c.dmgAcc >= 1 && (e.by >= 0 || now - (c.dmgShowT || 0) > .8)) { floatText(`-${Math.round(c.dmgAcc)}`, c.pos.x, c.pos.y + 3, c.pos.z, '#ff5a4a', 18 + Math.min(14, c.dmgAcc / 3)); c.dmgAcc = 0; c.dmgShowT = now; }
      break;
    }
    case 'hit': if (cars[e.a]?.isPlayer || cars[e.b]?.isPlayer) camShake = Math.max(camShake, .6); sparks(e.x, e.y, e.z, e.k); break;
    case 'out': {
      if (!c) return;
      const killer = cars[e.killer];
      const verb = e.how === 'sea' ? T('pushedSea') : T('wrecked');
      if (killer) { feed(`<b class="${killer.isPlayer ? 'me' : ''}">${esc(killer.name)}</b> ${verb}: <b class="${c.isPlayer ? 'me' : ''}">${esc(c.name)}</b>`); if (killer.isPlayer) floatText(T('killHeal'), killer.pos.x, killer.pos.y + 4.5, killer.pos.z, '#5cff9a', 26); }
      else feed(`<b class="${c.isPlayer ? 'me' : ''}">${esc(c.name)}</b> ${e.how === 'sea' ? T('fellSea') : e.how === 'time' ? T('timeUp') : T('wreckedSelf')}`);
      if (e.how === 'sea') splash(c.pos.x, c.pos.z);
      else { explode(c); c.mesh.traverse(o => { if (o.isMesh && o.material?.color) { o.material = o.material.clone(); o.material.color.multiplyScalar(.3); } }); }
      c.tag.style.opacity = .35;
      break;
    }
    case 'zkill': {
      if (!c || !c.isPlayer) return;
      vibrate(8); floatText(`+${e.gain}s`, e.x, 3, e.z2, e.combo > 1 ? '#ffcc33' : '#9be05a', e.combo > 1 ? 30 : 26);
      if (e.combo > 1) { $('combo').textContent = T('combo', { n: e.combo }); $('combo').classList.add('on'); }
      break;
    }
    case 'zattack': if (c?.isPlayer) warn(T('zombiesAttack')); break;
    case 'regen': if (c?.isPlayer) floatText('+1', c.pos.x, c.pos.y + 3, c.pos.z, '#5cff9a', 16); break;
    case 'blood': blood(e.x, e.z); break;
  }
}

// ---------------- zombi görünümü ----------------
const zviews = [];
const zTypes = ['zombie_Basic', 'zombie_Chubby', 'zombie_Ribcage', 'zombie_Arm'];
function makeZombieView(i) {
  const src = A[zTypes[i % zTypes.length]];
  const g = SkeletonUtils.clone(src.scene);
  const box = new THREE.Box3().setFromObject(g); const sc = 1.85 / (box.max.y - box.min.y); g.scale.setScalar(sc);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  const holder = new THREE.Group(); holder.add(g); scene.add(holder);
  const mixer = new THREE.AnimationMixer(g);
  const clip = n => src.animations.find(c => c.name === n) || src.animations.find(c => c.name.toLowerCase().includes(n.toLowerCase()));
  const act = {}; for (const n of ['Walk', 'Run', 'Death', 'Idle', 'Punch']) { const c = clip(n); if (c) act[n] = mixer.clipAction(c); }
  if (act.Death) { act.Death.setLoop(THREE.LoopOnce); act.Death.clampWhenFinished = true; }
  const v = { holder, g, mixer, act, cur: null, spawnN: -1 };
  play(v, 'Walk'); if (v.cur) v.cur.time = Math.random() * 2;
  zviews.push(v);
}
function play(z, n) { const a = z.act[n] || z.act.Walk; if (!a || z.cur === a) return; a.reset().fadeIn(.2).play(); if (z.cur) z.cur.fadeOut(.2); z.cur = a; }
function syncZombies(list, dt, focus) {
  for (let i = 0; i < list.length && i < zviews.length; i++) {
    const z = list[i], v = zviews[i];
    if (z.spawnN !== v.spawnN) { v.spawnN = z.spawnN; v.g.rotation.set(0, 0, 0); if (v.cur) v.cur.stop(); v.cur = null; play(v, 'Walk'); }
    const near = !focus || Math.hypot(z.x - focus.x, z.z - focus.z) < 75;
    v.holder.position.set(z.x, z.y, z.z);
    if (z.state === 'walk' || z.state === 'run') { v.holder.rotation.y = z.dir; v.g.rotation.set(0, 0, 0); if (near) play(v, z.punch ? 'Punch' : z.state === 'run' ? 'Run' : 'Walk'); }
    else { play(v, 'Death'); v.g.rotation.x = z.rx || 0; v.g.rotation.z = z.rz || 0; }
    if (near || z.state === 'fly') v.mixer.update(dt);
  }
}
const bloods = [];
function blood(x, z) {
  let b = bloods.length < 30 ? null : bloods.shift();
  if (!b) { const src = A[`env_Blood_${1 + (bloods.length % 3)}`].scene.clone(true); const box = new THREE.Box3().setFromObject(src), s = box.getSize(new THREE.Vector3()); src.scale.setScalar(2.2 / Math.max(s.x, s.z)); if (!save.settings.blood) src.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.set('#4d7a24'); } }); b = new THREE.Group(); b.add(src); src.traverse(o => { if (o.isMesh) o.receiveShadow = true; }); scene.add(b); }
  b.position.set(x, H(x, z) + .03, z); b.rotation.y = Math.random() * 6.28; bloods.push(b);
}
// devrilebilir eşyaların görüntüsü: list[k] = { p:{x,y,z}, q:{x,y,z,w} }
function syncProps(get) { W.dynamic.forEach((d, k) => { const s = get(k); if (!s) return; d.m.position.copy(s.p); d.m.quaternion.copy(s.q); d.m.translateY(-d.m.userData.off); }); }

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
  // parçalar sadece görsel (sunucuda fizik yükü olmasın): basit savrulma + zeminde sekme
  for (const n of names) {
    const m = A[n].scene.clone(true); m.scale.setScalar(1.6); m.traverse(o => { if (o.isMesh) o.castShadow = true; }); scene.add(m);
    m.position.set(p.x + (Math.random() - .5) * 2, p.y + 1.5, p.z + (Math.random() - .5) * 2);
    debrisList.push({ m, v: new THREE.Vector3((Math.random() - .5) * 14, 7 + Math.random() * 6, (Math.random() - .5) * 14), w: new THREE.Vector3(Math.random() * 10, Math.random() * 10, Math.random() * 10), rest: false });
  }
}
function updateDebris(dt) {
  for (const d of debrisList) {
    if (d.rest) continue;
    d.v.y -= 9.8 * 1.6 * dt; d.m.position.addScaledVector(d.v, dt); d.m.rotation.x += d.w.x * dt; d.m.rotation.y += d.w.y * dt; d.m.rotation.z += d.w.z * dt;
    const g = Math.max(H(d.m.position.x, d.m.position.z), -3) + .2;
    if (d.m.position.y < g) { d.m.position.y = g; if (g < 0) { d.rest = true; continue; } d.v.y = Math.abs(d.v.y) * .3; d.v.x *= .6; d.v.z *= .6; d.w.multiplyScalar(.6); if (d.v.length() < 1) d.rest = true; }
  }
}
function clearDebris() { for (const d of debrisList) scene.remove(d.m); debrisList.length = 0; }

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

// ---------------- arayüz yardımcıları ----------------
const ICON = { spikes: '<path d="M3 16h18M5 16l2-8 2 8M10 16l2-10 2 10M15 16l2-8 2 8"/>', lance: '<path d="M3 21L17 7M14 4l6 0 0 6M8 18l-2-2"/>', ram: '<path d="M4 6h12v12H4zM16 9h4v6h-4"/>', armor: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>', saw: '<circle cx="12" cy="12" r="7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>', tires: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>', nitro: '<path d="M8 3h8v18H8zM8 8h8"/>', turbo: '<path d="M13 2L5 14h6l-2 8 8-12h-6z"/>', front: '<path d="M4 15h16M6 15l2-6h8l2 6M7 18h2M15 18h2"/>', body: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>', wheels: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>', engine: '<path d="M4 9h3l2-3h6v3h3v6h-3v3H9l-2-3H4z"/>', chest: '<path d="M3 10h18v10H3zM3 10l2-5h14l2 5M10 13h4"/>' };
const icon = (t, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[t]}</svg>`;
const rar = it => D.RARITY[it.level - 1];
const itemName = it => L(D.ITEMS[it.type].name);
const itemChip = it => `<span class="ichip" style="--rc:${rar(it).color}">${icon(D.ITEMS[it.type].icon)} ${esc(itemName(it))} <small>${esc(L(rar(it).name))}</small></span>`;
function effectText(type, level) { const e = D.ITEMS[type].lv[level - 1]; return Object.entries(e).map(([k, v]) => `${T('fx.' + k)} ${k === 'sideDmg' ? '+' + v : k === 'reach' || k === 'zReach' ? '+' + v + ' m' : (v > 0 ? '+' : '') + Math.round(v * 100) + '%'}`).join(' · '); }
function vibrate(ms) { try { if (save.settings.haptics) N.vibrate(ms); } catch (e) { } }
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
let player = null, running = false, series = null, spectating = null;
const myName = () => save.nick || T('you');
const myEntry = () => ({ name: myName(), carKey: save.car, loadout: save.loadout, human: true, level: save.level, cc: null, bot: null });
function makeBots(n) { return makeBotEntries(pickBots(n), D.computeStats(save.car, save.loadout).power, save.level); }
// oyunun saati ve tur başlangıcı: tek oyunculuda simülasyondan, online'da sunucudan
const gNow = () => NET ? NET.now() : SIM.now;
const gRoundStart = () => NET ? NET.roundStart : SIM.roundStart;
const gZombies = () => NET ? NET.zombies : SIM.zombies;
function startSeries({ total = 3, players = 6, bots = null } = {}) {
  series = { round: 0, total, bots: bots || makeBots(players - 1), pts: {}, kills: {}, zk: {}, cc: {} };
  for (const b of [myEntry(), ...series.bots]) { series.pts[b.name] = 0; series.kills[b.name] = 0; series.zk[b.name] = 0; series.cc[b.name] = b.cc; }
  startRound();
}
function resetRoundVisuals() { spectating = null; $('spectate').style.display = 'none'; clearDebris(); $('feed').innerHTML = ''; $('combo').classList.remove('on'); camInit = false; }
function startRound() {
  series.round++; resetRoundVisuals();
  SIM.startRound([myEntry(), ...series.bots]);
  buildCarViews(SIM.cars, 0);
  running = true;
  showScreen('hud'); closePanel(); $('roundTxt').textContent = T('match', { r: series.round, t: series.total });
  renderSlotsHud();
}
function endRound() { // tek oyunculu tur sonu
  running = false;
  const order = SIM.placesOf().map(s => cars[s.id]);
  order.forEach((c, i) => { series.pts[c.name] += D.POINTS[i] || 0; series.kills[c.name] += c.kills; series.zk[c.name] += c.zkills; });
  const fo = SIM.placeOrder[0]?.outAt;
  const last = series.round >= series.total;
  showRoundResults(order, fo != null ? fo - SIM.roundStart : null, last, () => (last ? endSeries() : startRound()));
}
// tur sonucu paneli (tek oyunculu ve online ortak). nextIn verilirse sonraki tur sunucuda otomatik başlar.
function showRoundResults(order, firstOutSec, last, onNext, nextIn) {
  const place = order.indexOf(player) + 1;
  if (firstOutSec != null) { save.firstOut.push(Math.round(firstOutSec)); save.firstOut = save.firstOut.slice(-30); }
  save.matches++;
  const xp = D.XP.play + D.XP.perPlace * (order.length - place) + D.XP.kill * player.kills + D.XP.zombie * player.zkills;
  const before = { level: save.level, xp: save.xp };
  const gain = D.addXp(save, xp); D.save(save);
  const rows = order.map((c, i) => `<tr class="${c.isPlayer ? 'me' : ''}"${c.src.pid && !c.isPlayer ? ` data-pid="${c.src.pid}" style="cursor:pointer"` : ''}><td>${i + 1}</td><td>${c.cc ? flag(c.cc) + ' ' : ''}${esc(c.name)}${c.human && !c.isPlayer ? ' <span class="dim small">●</span>' : ''}</td><td>${c.kills}</td><td>${c.zkills}</td><td>+${D.POINTS[i] || 0}</td><td>${series.pts[c.name]}</td></tr>`).join('');
  const label = last ? T('seriesResult') : T('nextMatch', { r: series.round + 1, t: series.total });
  openPanel(`<h2 class="${place === 1 ? 'gold' : ''}">${place === 1 ? T('won') : T('place', { n: place })}</h2>
    <table class="res"><tr><th>#</th><th>${T('thPlayer')}</th><th>${T('thKills')}</th><th>${T('thZombies')}</th><th>${T('thPts')}</th><th>${T('thSeries')}</th></tr>${rows}</table>
    ${order.some(c => c.src.pid && !c.isPlayer) ? `<div class="dim small" style="text-align:center">${T('tapToReport')}</div>` : ''}
    ${xpBlock(before, xp, gain)}
    <button class="btn btn-main" id="resNext">${label}${nextIn ? ` · <span id="resLeft">${nextIn}</span>` : ''}</button>`);
  animateXp(before, gain);
  document.querySelectorAll('#panel tr[data-pid]').forEach(tr => tr.onclick = () => { const c = cars.find(x => x.src.pid === tr.dataset.pid); if (c) openPlayerMenu(c.src.pid, c.name); });
  lastResults = () => { if (!$('resNext')) return; if (nextIn) $('resNext').onclick = () => toast(T('waitNext')); else if (onNext) $('resNext').onclick = onNext; else if (last) $('resNext').onclick = () => { const n = NET; NET = null; n?.leave(); endSeries(); }; };
  if (nextIn) { // online: sonraki tur sunucu tarafından başlatılır, buton sadece geri sayım gösterir
    let left = nextIn; const iv = setInterval(() => { left--; const el = $('resLeft'); if (!el) return clearInterval(iv); el.textContent = Math.max(0, left); if (left <= 0) clearInterval(iv); }, 1000);
    $('resNext').onclick = () => toast(T('waitNext'));
  } else $('resNext').onclick = onNext;
}
function xpBlock(before, xp, gain) {
  return `<div class="xp"><div class="xprow"><span>${T('level')} <b id="xpLvl">${before.level}</b></span><b style="color:var(--amber)">${T('xpGained', { n: xp })}</b></div><div class="xpbar"><i id="xpFill" style="width:${before.xp / D.xpToNext(before.level) * 100}%"></i></div>
  ${gain.levels.map(l => `<div class="banner">${T('levelUp', { l })}</div>`).join('')}${gain.badges.map(l => `<div class="banner">${T('newBadge', { b: esc(L(D.BADGES[l])) })}</div>`).join('')}${gain.items.length ? `<div class="banner">${T('levelReward')} ${gain.items.map(itemChip).join(' ')}</div>` : ''}</div>`;
}
function animateXp(before, gain) { requestAnimationFrame(() => setTimeout(() => { const f = $('xpFill'); if (!f) return; if (gain.levels.length) { f.style.width = '100%'; setTimeout(() => { if (!$('xpFill')) return; $('xpLvl').textContent = save.level; f.style.transition = 'none'; f.style.width = '0'; requestAnimationFrame(() => { f.style.transition = ''; f.style.width = (save.xp / D.xpToNext(save.level) * 100) + '%'; }); }, 1000); } else f.style.width = (save.xp / D.xpToNext(save.level) * 100) + '%'; }, 60)); }
function endSeries() {
  const me = player ? player.name : myName();
  const tbl = Object.keys(series.pts).map(n => ({ n, p: series.pts[n], k: series.kills[n], cc: series.cc[n] })).sort((a, b) => b.p - a.p || b.k - a.k);
  const won = tbl[0].n === me, myPts = series.pts[me] || 0;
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
function leaveToGarage() { running = false; series = null; if (SIM) SIM.running = false; if (NET) { const n = NET; NET = null; n.leave(); } clearInterval(mmTimer); clearCarViews(); player = null; spectating = null; closePanel(); openGarage(); }

// ---------------- online ----------------
// Sunucu adresi: ?server=... ile değiştirilebilir; yerelde localhost
const SERVER_URL = new URLSearchParams(location.search).get('server') || (/^(localhost|127\.)/.test(location.hostname) ? 'ws://localhost:2567' : 'wss://gravewheels-server.onrender.com');
let lobbyCb = null;
async function goOnline(onLobby) {
  if (NET && NET.connected) { lobbyCb = onLobby; return NET; }
  lobbyCb = onLobby;
  const net = createNet(SERVER_URL, {
    onLobby: m => lobbyCb?.(m),
    onRound: m => onlineRound(m),
    onEvent: e => handleEvent(e),
    onRoundEnd: m => onlineRoundEnd(m),
    onError: e => toast(T('netErr_' + e) || e),
    onClose: () => { if (NET === net) { NET = null; if (screen === 'hud' || $('screen').style.display !== 'none') { toast(T('disconnected')); leaveToGarage(); } } },
  });
  await S.ensureSession().catch(() => null);
  await net.connect({ name: myName(), carKey: save.car, loadout: save.loadout, level: save.level, layout: layoutHash(W.colliders), token: S.accessToken(), blocked: (save.blocked || []).map(b => b.pid) });
  if (!net.layoutOk) console.warn('Sunucu adası istemciyle aynı değil (layout.json güncellenmeli)');
  NET = net; return net;
}
function onlineRound(m) {
  lobbyCb = null; closePanel(); clearInterval(mmTimer);
  if (m.round === 1 || !series) { series = { round: 0, total: m.total, pts: {}, kills: {}, zk: {}, cc: {} }; for (const c of m.cars) { series.pts[c.name] = 0; series.kills[c.name] = 0; series.zk[c.name] = 0; series.cc[c.name] = c.cc; } }
  series.round = m.round; series.total = m.total;
  resetRoundVisuals(); buildCarViews(NET.cars, m.me);
  running = true; showScreen('hud'); $('roundTxt').textContent = T('match', { r: m.round, t: m.total }); renderSlotsHud();
}
function onlineRoundEnd(m) {
  running = false;
  for (const c of cars) { series.pts[c.name] = m.pts[c.id]; series.kills[c.name] = m.kills[c.id]; }
  const order = m.order.map(o => cars[o.id]);
  showRoundResults(order, m.firstOut, m.last, null, m.last ? null : m.next);
  if (m.last) { $('resNext').onclick = () => { const n = NET; NET = null; n?.leave(); endSeries(); }; }
}

// ---------------- eşleşme ve oda ----------------
let mmTimer = null;
function lobbyCards(list, size) {
  return `<div class="slots8">${Array.from({ length: 8 }, (_, i) => { const p = list[i]; return p ? `<div class="pcard fill ${p.you ? 'me' : ''}">${p.cc ? `<span class="fl">${flag(p.cc)}</span>` : ''}<b>${esc(p.name)}</b>${p.level ? `<span class="dim">${T('level')} ${p.level}</span>` : ''}</div>` : i < size ? `<div class="pcard"><span class="dim">${T('waiting')}</span></div>` : `<div class="pcard" style="opacity:.3"></div>`; }).join('')}</div>`;
}
async function openMatchmaking() {
  openPanel(`<h2>${T('connecting')}</h2><div class="dim small" style="text-align:center">${T('connectingNote')}</div>${lobbyCards([{ name: myName(), level: save.level, you: true }], 6)}<button class="btn btn-sec" id="mmCancel">${T('cancel')}</button>`);
  $('mmCancel').onclick = () => leaveToGarage();
  try {
    await goOnline(m => {
      const left = m.left ?? 0;
      openPanel(`<h2>${T('searching')}</h2><div class="big" id="mmLeft">0:${String(left).padStart(2, '0')}</div><div class="dim small" style="text-align:center">${T('botsFillIn', { s: left })} · ${T('onlineCount', { n: m.players.length })}</div>${lobbyCards(m.players, 6)}<div style="display:flex;gap:8px"><button class="btn btn-sec" id="mmCancel" style="flex:1">${T('cancel')}</button>${m.early ? `<button class="btn btn-ghost" id="mmNow" style="flex:1">${T('startNow')}</button>` : ''}</div>`);
      $('mmCancel').onclick = () => leaveToGarage();
      if ($('mmNow')) $('mmNow').onclick = () => NET?.send({ t: 'start' });
    });
    if (!$('mmCancel')) return; // kullanıcı vazgeçti
    NET.send({ t: 'quick' });
  } catch (e) {
    console.warn('online olmadı', e);
    if (!$('mmCancel')) return;
    NET = null; offlineMatchmaking(true);
  }
}
// sunucuya ulaşılamazsa: botlarla tek oyunculu
function offlineMatchmaking(fallback) {
  const n = 6; let left = fallback ? 3 : 30;
  const bots = makeBots(n - 1);
  openPanel(`<h2>${fallback ? T('offlineTitle') : T('searching')}</h2><div class="big" id="mmLeft">0:${String(left).padStart(2, '0')}</div><div class="dim small" style="text-align:center" id="mmNote">${fallback ? T('offlineNote') : T('botsFillIn', { s: left })}</div>${lobbyCards([{ name: myName(), level: save.level, you: true }], n)}<div style="display:flex;gap:8px"><button class="btn btn-sec" id="mmCancel" style="flex:1">${T('cancel')}</button><button class="btn btn-ghost" id="mmNow" style="flex:1">${T('startNow')}</button></div>`);
  const cards = [...document.querySelectorAll('#panel .pcard')];
  const fillAndGo = () => { clearInterval(mmTimer); let i = 1; const step = () => { if (i < n) { const b = bots[i - 1], el = cards[i]; if (el) { el.className = 'pcard fill'; el.innerHTML = `<span class="fl">${flag(b.cc)}</span><b>${esc(b.name)}</b>`; } i++; setTimeout(step, 140); } else setTimeout(() => startSeries({ players: n, bots }), 500); }; step(); };
  clearInterval(mmTimer);
  mmTimer = setInterval(() => { left--; if (!$('mmLeft')) { clearInterval(mmTimer); return; } $('mmLeft').textContent = `0:${String(Math.max(0, left)).padStart(2, '0')}`; if (!fallback) $('mmNote').textContent = T('botsFillIn', { s: left }); if (left <= 0) fillAndGo(); }, 1000);
  $('mmCancel').onclick = () => { clearInterval(mmTimer); closePanel(); };
  $('mmNow').onclick = fillAndGo;
}
async function openRoom(joinCode) {
  openPanel(`<h2>${T('roomTitle')}</h2><div class="dim small" style="text-align:center">${T('connecting')}</div><button class="btn btn-sec" id="rmCancel">${T('cancel')}</button>`);
  $('rmCancel').onclick = () => leaveToGarage();
  let room = null;
  const draw = m => {
    room = m; const cfg = m.cfg, link = `${location.origin}${location.pathname}?room=${m.code}`;
    openPanel(`<h2>${T('roomTitle')}</h2><div class="dim small" style="text-align:center">${T('roomCode')}</div><div class="code">${m.code}</div>
      <button class="btn btn-sec" id="rmCopy">${T('copyLink')}</button>
      ${m.owner ? `<div class="opt"><span>${T('players')}</span>${seg('rmP', [2, 3, 4, 5, 6, 7, 8].map(v => [v, v]), cfg.players)}</div>
      <div class="opt"><span>${T('fillBots')}</span>${seg('rmB', [[1, T('on')], [0, T('off')]], cfg.bots ? 1 : 0)}</div>
      <div class="opt"><span>${T('matchCount')}</span>${seg('rmM', [[1, 1], [3, 3], [5, 5]], cfg.total)}</div>` : `<div class="dim small" style="text-align:center">${T('roomGuest', { p: cfg.players, m: cfg.total })}</div>`}
      ${lobbyCards(m.players.concat(cfg.bots ? Array.from({ length: Math.max(0, cfg.players - m.players.length) }, () => ({ name: 'BOT' })) : []), cfg.players)}
      <div class="dim small">${m.owner ? T('roomNoteOnline') : T('roomWaitOwner')}</div>
      <div style="display:flex;gap:8px"><button class="btn btn-sec" id="rmCancel" style="flex:1">${T('leave')}</button>${m.owner ? `<button class="btn btn-main" id="rmStart" style="flex:2" ${cfg.bots || m.players.length >= 2 ? '' : 'disabled'}>${T('startMatch')}</button>` : ''}</div>`);
    if (m.owner) { const send = c => NET.send({ t: 'cfg', cfg: { ...room.cfg, ...c } }); bindSeg('rmP', v => send({ players: +v })); bindSeg('rmB', v => send({ bots: v === '1' })); bindSeg('rmM', v => send({ total: +v })); $('rmStart').onclick = () => NET.send({ t: 'start' }); }
    $('rmCopy').onclick = () => { navigator.clipboard?.writeText(link).then(() => toast(T('copied')), () => toast(link)); };
    $('rmCancel').onclick = () => leaveToGarage();
  };
  try {
    await goOnline(draw);
    if (!$('rmCancel')) return;
    NET.send(joinCode ? { t: 'join', code: joinCode } : { t: 'create', cfg: { players: 6, bots: true, total: 3 } });
  } catch (e) {
    if (!$('rmCancel')) return;
    NET = null; toast(T('offlineNote'));
    // sunucu yoksa eski tek oyunculu oda
    startSeries({ total: 3, players: 6 });
  }
}
function openJoin() {
  openPanel(`<h2>${T('joinTitle')}</h2><input id="jnCode" class="txt" inputmode="numeric" maxlength="6" placeholder="123456" style="text-align:center;font-size:28px;letter-spacing:6px"><div style="display:flex;gap:8px"><button class="btn btn-sec" id="jnCancel" style="flex:1">${T('cancel')}</button><button class="btn btn-main" id="jnGo" style="flex:2">${T('join')}</button></div>`);
  $('jnCancel').onclick = closePanel;
  $('jnGo').onclick = () => { const c = $('jnCode').value.replace(/\D/g, ''); if (c.length === 6) openRoom(c); else toast(T('codeInvalid')); };
}

// ---------------- izleme modu (elenince) ----------------
function startSpectate() {
  if (spectating && spectating.alive) return;
  const alive = cars.filter(c => c.alive); if (!alive.length) return;
  spectating = alive[0]; $('spectate').style.display = ''; $('specName').textContent = spectating.name;
}
function nextSpectate() { const alive = cars.filter(c => c.alive); if (!alive.length) return; const i = alive.indexOf(spectating); spectating = alive[(i + 1) % alive.length]; $('specName').textContent = spectating.name; }
$('specNext').onclick = nextSpectate;
$('specLeave').onclick = () => { if (NET) leaveToGarage(); else endRound(); };
$('pauseBtn').onclick = () => {
  if (!running) return;
  if (NET) { // online maçta oyun durmaz
    openPanel(`<h2>${T('menu')}</h2><div class="dim small" style="text-align:center">${T('onlineNoPause')}</div><button class="btn btn-main" id="psRes">${T('resume')}</button><button class="btn btn-sec" id="psLeave">${T('leaveMatch')}</button>`);
    $('psRes').onclick = closePanel; $('psLeave').onclick = () => leaveToGarage(); return;
  }
  running = false;
  openPanel(`<h2>${T('pause')}</h2><button class="btn btn-main" id="psRes">${T('resume')}</button><button class="btn btn-sec" id="psLeave">${T('leaveMatch')}</button>`);
  $('psRes').onclick = () => { closePanel(); running = true; last = performance.now(); };
  $('psLeave').onclick = () => leaveToGarage();
};

// ---------------- ana döngü ----------------
let last = performance.now(), camInit = false;
function step(dt) {
  SIM.step(dt, { [player.id]: player.alive ? playerInput() : [0, 0, false] });
  for (const e of SIM.events) handleEvent(e); SIM.events.length = 0;
  if (SIM.ended) { endRound(); return; }
  if (!player.alive) startSpectate();
}
// her karede görselleri simülasyona/sunucuya eşitle
function syncVisuals(dt) {
  for (const c of cars) c.sync(dt);
  if (NET) syncProps(k => NET.props[k]); else syncProps(k => { const b = SIM.dynamic[k].body; return b.sleepState === 2 ? null : { p: b.position, q: b.quaternion }; });
  updateDebris(dt);
  const tgt = (spectating && spectating.alive) ? spectating : player;
  syncZombies(gZombies(), dt, tgt ? tgt.pos : null);
  if (player && !player.combo) $('combo').classList.remove('on');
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
  mctx.fillStyle = 'rgba(120,255,120,.35)'; for (const z of gZombies()) if (z.state === 'walk' || z.state === 'run') { const [x, y] = P(z.x, z.z); mctx.fillRect(x - 1, y - 1, 2.5, 2.5); }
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
  syncVisuals(dt);
  updateParts(dt);
  for (const c of cars) {
    const [sx, sy, vis] = project(c.pos.x, c.pos.y + 3.2, c.pos.z);
    c.tag.style.display = vis && c.alive ? '' : 'none'; c.tag.style.left = sx + 'px'; c.tag.style.top = sy + 'px';
    c.bar.style.width = Math.max(0, c.hp / c.maxHp * 100) + '%';
  }
  for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.t += dt; f.p.y += dt * 3; const [sx, sy] = project(f.p.x, f.p.y, f.p.z); f.el.style.left = sx + 'px'; f.el.style.top = sy + 'px'; f.el.style.opacity = Math.min(1, 2 - f.t * 2); if (f.t > 1) { f.el.remove(); floats.splice(i, 1); } }
  const s = Math.max(0, Math.ceil(player.time));
  $('timer').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; $('timer').classList.toggle('low', s <= 10);
  const prot = BAL.startProtect - (gNow() - gRoundStart()); $('protTxt').textContent = prot > 0 ? T('protect', { s: Math.ceil(prot) }) : '';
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
  else if (screen === 'hud') { if (NET) { NET.update(dt, player && player.alive && running ? playerInput() : [0, 0, false]); if (running && player && !player.alive) startSpectate(); } else if (running) step(dt); render(dt); }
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
async function playAd(done) {
  if (D.adsLeft(save) <= 0) { toast(T('noAdsLeft')); return; }
  if (N.isNative) { // telefonda gerçek ödüllü reklam
    openPanel(`<h2>${T('adTitle')}</h2><div class="dim small" style="text-align:center;padding:20px">${T('adLoading')}</div>`);
    const r = await N.showRewarded();
    closePanel();
    if (r === true) done(); else if (r === false) toast(T('adSkipped')); else toast(T('adUnavailable'));
    return;
  }
  // tarayıcıda (test): 3 saniyelik sahte reklam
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
$('roomBtn').onclick = () => {
  openPanel(`<h2>${T('roomChoose')}</h2><button class="btn btn-main" id="rcNew">${T('roomCreate')}</button><button class="btn btn-sec" id="rcJoin">${T('roomJoin')}</button><button class="btn btn-ghost" id="rcX">${T('cancel')}</button>`);
  $('rcNew').onclick = () => openRoom(); $('rcJoin').onclick = openJoin; $('rcX').onclick = closePanel;
};
function renderSlotsHud() { $('hudItems').innerHTML = Object.values(save.loadout).map(it => `<span style="--rc:${rar(it).color}" title="${esc(itemName(it))}">${icon(D.ITEMS[it.type].icon)}</span>`).join(''); }

// sıralama
// liderlik tablosu: Supabase'ten gerçek puanlar (yalnızca online seriler sayılır)
async function boardList(kind) {
  const key = D.periodKeys()[kind];
  const rows = await S.fetchBoard(key, 100);
  const me = S.userId();
  return rows.map(r => ({ name: r.nick, pts: r.pts, me: r.user_id === me }));
}
async function openBoard(kind) {
  const isW = kind === 'week';
  const rw = isW ? [T('rw1w'), T('rw2w'), T('rw3w')] : [T('rw1m'), T('rw2m'), T('rw3m')];
  const frame = body => { openPanel(`<h2>${T('leaderboard')}</h2>${seg('lbTab', [['week', T('weekly')], ['month', T('monthly')]], kind)}${body}<button class="btn btn-sec" id="lbClose">${T('close')}</button>`, () => { }); bindSeg('lbTab', v => openBoard(v)); $('lbClose').onclick = closePanel; };
  frame(`<div class="dim small" style="text-align:center;padding:24px">${T('loading')}</div>`);
  let list;
  try { list = await boardList(kind); } catch (e) { frame(`<div class="banner dim">${T('boardOffline')}</div>`); return; }
  if (!$('lbTab') || $('lbTab').querySelector('.on')?.dataset.v !== kind) return; // sekme değişti
  const rank = list.findIndex(r => r.me) + 1;
  frame(`${list.length ? `<ol class="lb">${list.slice(0, 10).map((r, i) => `<li class="${r.me ? 'me' : ''}"><span>${i + 1}. ${esc(r.name)}</span><b>${r.pts}</b>${i < 3 ? `<em>${rw[i]}</em>` : ''}</li>`).join('')}</ol>` : `<div class="banner dim">${T('boardEmpty')}</div>`}
  <div class="dim small">${rank ? T('yourRank', { n: rank }) : T('notRanked')} · ${T('boardNote')}</div>`);
}
$('boardBtn').onclick = () => openBoard('week');
$('helpBtn').onclick = () => { openPanel(`<h2>${T('itemsHelp')}</h2><table class="itbl"><tr><th></th><th>${esc(L(D.RARITY[0].name))} / ${esc(L(D.RARITY[1].name))} / ${esc(L(D.RARITY[2].name))}</th></tr>${Object.entries(D.ITEMS).map(([k, v]) => `<tr><td>${icon(v.icon)} ${esc(L(v.name))}<div class="dim small">${esc(L(D.SLOTS[v.slot]))}</div></td><td>${[1, 2, 3].map(l => esc(effectText(k, l))).join('<br>')}</td></tr>`).join('')}</table><div class="small">${T('balanceNote')}</div><div class="dim small">${T('credits')}</div><button class="btn btn-sec" id="hpClose">${T('close')}</button>`, () => { }); $('hpClose').onclick = closePanel; };

// ---------------- bildir / engelle (mağaza kuralı: kullanıcı içeriği için) ----------------
// Sonuç tablosunda gerçek bir oyuncunun satırına dokununca açılır. Panel kapanınca sonuç tablosu geri gelmez,
// bu yüzden sonuç ekranı bilgisi korunur.
let lastResults = null;
function openPlayerMenu(pid, name) {
  const back = $('panel').innerHTML, isBlocked = (save.blocked || []).some(b => b.pid === pid);
  const restore = () => { $('panel').innerHTML = back; document.querySelectorAll('#panel tr[data-pid]').forEach(tr => tr.onclick = () => { const c = cars.find(x => x.src.pid === tr.dataset.pid); if (c) openPlayerMenu(c.src.pid, c.name); }); if (lastResults) lastResults(); };
  $('panel').innerHTML = `<h2>${esc(name)}</h2>
    <div class="dim small" style="text-align:center">${T('reportWhy')}</div>
    <button class="btn btn-sec" data-r="name">${T('reportName')}</button><button class="btn btn-sec" data-r="cheat">${T('reportCheat')}</button><button class="btn btn-sec" data-r="other">${T('reportOther')}</button>
    <button class="btn btn-ghost" id="pmBlock" style="color:var(--foe)">${isBlocked ? T('unblock') : T('block')}</button>
    <button class="btn btn-main" id="pmBack">${T('back')}</button>`;
  $('panel').querySelectorAll('[data-r]').forEach(b => b.onclick = () => { NET?.send({ t: 'report', pid, reason: b.dataset.r }); toast(T('reported')); restore(); });
  $('pmBlock').onclick = () => { save.blocked ||= []; if (isBlocked) save.blocked = save.blocked.filter(b => b.pid !== pid); else save.blocked.push({ pid, name }); D.save(save); toast(isBlocked ? T('unblocked') : T('blocked')); restore(); };
  $('pmBack').onclick = restore;
}
function openBlocked() {
  const list = save.blocked || [];
  openPanel(`<h2>${T('blockedPlayers')}</h2>${list.length ? `<ol class="lb">${list.map(b => `<li><span>${esc(b.name)}</span><button class="btn btn-ghost" data-ub="${b.pid}" style="width:auto;padding:4px 12px">${T('unblock')}</button></li>`).join('')}</ol>` : `<div class="banner dim">${T('noBlocked')}</div>`}<div class="dim small">${T('blockNote')}</div><button class="btn btn-sec" id="blBack">${T('back')}</button>`);
  $('panel').querySelectorAll('[data-ub]').forEach(b => b.onclick = () => { save.blocked = list.filter(x => x.pid !== b.dataset.ub); D.save(save); openBlocked(); });
  $('blBack').onclick = openSettings;
}

// ayarlar
function openSettings() {
  openPanel(`<h2>${T('settings')}</h2>
    <div class="opt"><span>${T('nickname')}</span><span style="display:flex;gap:6px;flex:1;max-width:260px"><input class="txt" id="stNick" maxlength="16" value="${esc(save.nick)}"><button class="btn btn-sec" id="stNickSave">${T('save')}</button></span></div>
    <div class="opt"><span>${T('language')}</span>${seg('stLang', [['tr', 'Türkçe'], ['en', 'English']], getLang())}</div>
    <div class="opt"><span>${T('graphics')}</span>${seg('stQ', [['auto', T('auto')], ['low', T('low')], ['medium', T('medium')], ['high', T('high')]], save.settings.quality)}</div>
    <div class="opt"><span>${T('blood')}</span>${seg('stBlood', [[1, T('on')], [0, T('off')]], save.settings.blood ? 1 : 0)}</div>
    <div class="opt"><span>${T('vibration')}</span>${seg('stVib', [[1, T('on')], [0, T('off')]], save.settings.haptics ? 1 : 0)}</div>
    <div class="opt"><span>${T('legal')}</span><span class="small"><a href="${LEGAL.terms}" target="_blank" rel="noopener">${T('terms')}</a> · <a href="${LEGAL.privacy}" target="_blank" rel="noopener">${T('privacy')}</a> · <a href="${LEGAL.support}" target="_blank" rel="noopener">${T('support')}</a></span></div>
    <button class="btn btn-ghost" id="stBlocked">${T('blockedPlayers')} (${(save.blocked || []).length})</button>
    ${N.isNative ? `<button class="btn btn-ghost" id="stPriv">${T('privacyAds')}</button>` : ''}
    <button class="btn btn-ghost" id="stDel" style="color:var(--foe)">${T('deleteAccount')}</button>
    ${N.DEV_TOOLS ? `<div class="dim small">${T('testTools')}</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn btn-ghost" id="stAll">${T('giveAll')}</button><button class="btn btn-ghost" id="stLv">${T('plus5')}</button></div>` : ''}
    <button class="btn btn-sec" id="stClose">${T('close')}</button>`, () => renderGarage());
  $('stNickSave').onclick = () => { const v = $('stNick').value.trim(); if (!validNick(v)) { toast(T('nickBad')); return; } save.nick = v; D.save(save); toast('✓'); renderGarage(); };
  bindSeg('stLang', v => { save.lang = v; setLang(v); D.save(save); openSettings(); renderGarage(); });
  bindSeg('stQ', v => { save.settings.quality = v; D.save(save); applyQuality(); });
  bindSeg('stBlood', v => { save.settings.blood = v === '1'; D.save(save); });
  bindSeg('stVib', v => { save.settings.haptics = v === '1'; D.save(save); vibrate(20); });
  $('stBlocked').onclick = openBlocked;
  if ($('stPriv')) $('stPriv').onclick = () => N.privacyOptions();
  $('stDel').onclick = () => { openPanel(`<h2>${T('deleteAccount')}</h2><div class="banner dim">${T('deleteConfirm')}</div><div style="display:flex;gap:8px"><button class="btn btn-sec" id="dlNo" style="flex:1">${T('cancel')}</button><button class="btn btn-main" id="dlYes" style="flex:1;background:var(--foe);color:#fff">${T('deleteYes')}</button></div>`); $('dlNo').onclick = openSettings; $('dlYes').onclick = async () => { try { await S.deleteAccount(); } catch (e) { if (S.userId()) { toast(T('deleteFailed')); return; } } D.resetSave(); save = D.load(); toast(T('deleted')); closePanel(); onboarding(); }; };
  if ($('stAll')) $('stAll').onclick = () => { for (const t of Object.keys(D.ITEMS)) for (let l = 1; l <= 3; l++) if (!save.inv.find(i => i.type === t && i.level === l)) save.inv.push(D.newItem(t, l)); D.save(save); toast('✓'); renderGarage(); };
  if ($('stLv')) $('stLv').onclick = () => { const g = D.addXp(save, Array.from({ length: 5 }, (_, i) => D.xpToNext(save.level + i)).reduce((a, b) => a + b, 0) - save.xp); D.save(save); toast(`${T('level')} ${save.level}${g.items.length ? ' · +' + g.items.length : ''}`); renderGarage(); };
  $('stClose').onclick = () => { closePanel(); renderGarage(); };
}
$('settingsBtn').onclick = openSettings;
const validNick = v => !nickProblem(v);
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

// ---------------- bulut kaydı ----------------
// İlk açılışta anonim hesap açılır; kayıt her değişiklikte (en geç 5 sn içinde) buluta yazılır.
// Yeni cihazda yerel kayıt boşsa buluttaki kayıt yüklenir.
let cloudT = null, cloudReady = false;
const localSave = D.save;
D.setOnSave(() => queueCloud());
function queueCloud() { if (!cloudReady) return; clearTimeout(cloudT); cloudT = setTimeout(() => { S.pushSave(save).catch(() => { }); S.saveProfile(save.nick, save.level).catch(() => { }); }, 5000); }
async function cloudSync() {
  try {
    await S.ensureSession();
    const remote = await S.pullSave();
    if (remote?.data?.nick && !save.nick) { save = Object.assign(D.load(), remote.data); localSave(save); applyTexts(); if (screen === 'garage') openGarage(); }
    cloudReady = true;
    if (save.nick) { await S.saveProfile(save.nick, save.level); await S.pushSave(save); }
  } catch (e) { console.warn('bulut kaydı kapalı:', e.message); }
}

// ---------------- başlat ----------------
setLang(save.lang || detectLang()); applyTexts(); $('loadTxt').textContent = T('loading');
(async () => {
  try {
    await loadAll();
    $('loadTxt').textContent = T('buildingIsland');
    await new Promise(r => setTimeout(r, 30));
    const q = applyQuality(); W = buildWorld(scene, A, mats, q === 'low' ? { photos: PHOTOS, texSize: 512, grass: 4000, waterSeg: 100 } : q === 'medium' ? { photos: PHOTOS, texSize: 1024, grass: 10000, waterSeg: 160 } : { photos: PHOTOS, texSize: 1024, grass: 18000, waterSeg: 220 });
    SIM = createSim({ colliders: W.colliders, carSpecs: carSpecs(), spawns: W.spawns, ramps: W.ramps });
    for (let i = 0; i < BAL.zombies; i++) makeZombieView(i);
    buildMinimap();
    cloudSync();
    N.initNative({ onBack: () => { if ($('sheet').classList.contains('on')) closeSheet(); else if ($('screen').style.display !== 'none') { if (screen === 'garage' && !$('obNick')) closePanel(); } else if (screen === 'hud') $('pauseBtn').click(); } });
    const roomParam = new URLSearchParams(location.search).get('room');
    if (!save.nick || !save.acceptedTerms) onboarding(); else { openGarage(); if (/^\d{6}$/.test(roomParam || '')) openRoom(roomParam); }
    requestAnimationFrame(tick);
  } catch (e) { $('loadTxt').textContent = T('loadError', { e: e.message }); console.error(e); }
})();
window.__g = { scene, camera, renderer, advance(sec) { const n = Math.round(sec * 60); for (let i = 0; i < n && running; i++) { now += 1 / 60; step(1 / 60); if (!running) break; } syncVisuals(0); }, get player() { return player; }, cars, get zombies() { return gZombies(); }, startSeries, get screen() { return screen; }, get sim() { return SIM; }, get world() { return W; }, carSpecs: () => carSpecs(), save: () => save, setSave(s) { save = s; }, get running() { return running; }, get net() { return NET; } };
