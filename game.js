import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { buildWorld, H, islandR } from './world.js';
import * as D from './data.js';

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
async function loadAll() {
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  let done = 0;
  const map = await fetch('assets.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));
  await Promise.all(ASSETS.map(n => loader.loadAsync(map[n] || `assets/${n}.glb`).then(g => { A[n] = g; done++; $('loadBar').style.width = (done / ASSETS.length * 100) + '%'; $('loadTxt').textContent = `Modeller yükleniyor ${done}/${ASSETS.length}`; })));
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

// ---------------- araç (fizik + oyun durumu) ----------------
const cars = []; const bodyToCar = new Map();
class Car {
  constructor({ name, carKey, loadout, isPlayer, tint, spawn, ai }) {
    Object.assign(this, { name, carKey, loadout, isPlayer, ai });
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
    const t = document.createElement('div'); t.className = 'tag stroke';
    const col = this.isPlayer ? '#5cc3ff' : '#ff6a5a';
    t.innerHTML = `<span style="color:${col}">${esc(this.name)}</span><div class="bar"><i style="background:${col}"></i></div>`;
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
    this.hp -= n; if (by) { this.lastHit = by; this.lastHitT = now; }
    if (this.isPlayer) { flashHurt(); camShake = Math.max(camShake, Math.min(1.2, n / 25)); }
    floatText(`-${Math.round(n)}`, this.pos.x, this.pos.y + 3, this.pos.z, '#ff5a4a', 20 + Math.min(14, n / 3));
    if (this.hp <= 0) this.eliminate('wreck');
  }
  eliminate(how) {
    if (!this.alive) return;
    this.alive = false; this.hp = Math.max(0, this.hp); this.outAt = now; placeOrder.push(this);
    const killer = this.lastHit && now - this.lastHitT < 6 && this.lastHit.alive ? this.lastHit : null;
    const verb = how === 'sea' ? 'denize itti' : how === 'time' ? '' : 'hurdaya çevirdi';
    if (killer) { killer.kills++; killer.hp = killer.maxHp; killer.time += 10; feed(`<b class="${killer.isPlayer ? 'me' : ''}">${esc(killer.name)}</b> ${verb}: <b class="${this.isPlayer ? 'me' : ''}">${esc(this.name)}</b>`); if (killer.isPlayer) { floatText('CAN DOLDU! +10s', killer.pos.x, killer.pos.y + 4.5, killer.pos.z, '#5cff9a', 26); } }
    else feed(`<b class="${this.isPlayer ? 'me' : ''}">${esc(this.name)}</b> ${how === 'sea' ? 'denize düştü' : how === 'time' ? 'süresi bitti' : 'hurdaya döndü'}`);
    if (how === 'sea') splash(this.pos.x, this.pos.z);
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
    if (e.body.mass === 0 && iv > 10 && now - (self.wallT || 0) > .6) { self.wallT = now; self.damage((iv - 10) * 1.4 * (1 - self.st.armor), null); }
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
    if (front > .65) { mult += att.st.frontDmg; if (front > .9) mult += att.st.lanceDmg; }
    let dmg = (impact - 3) * 2.2 * Math.sqrt(att.st.mass / vic.st.mass) * share * mult;
    const headOn = fV.dot(dirToVic) < -.65;
    dmg *= (1 - vic.st.armor) * (1 - (headOn ? vic.st.frontArmor : 0));
    if (side > .7 && att.st.sideDmg) dmg += att.st.sideDmg;
    if (vic.st.power < att.st.power - 20) dmg *= .85; // zayıf tarafa küçük koruma (denge)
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
  if (!b) { const src = A[`env_Blood_${1 + (bloods.length % 3)}`].scene.clone(true); const box = new THREE.Box3().setFromObject(src), s = box.getSize(new THREE.Vector3()); src.scale.setScalar(2.2 / Math.max(s.x, s.z)); b = new THREE.Group(); b.add(src); src.traverse(o => { if (o.isMesh) o.receiveShadow = true; }); scene.add(b); }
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
        if (Math.abs(sp2) < 2 && Math.hypot(dx, dz) < c.halfL + .8) { c.zAttackT += dt; if (c.zAttackT > 1) { c.damage(3 * dt * 4 * (1 - c.st.armor), null); c.zAttackT = .75; if (c.isPlayer) warn('Zombiler saldırıyor! Hareket et!'); } }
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
  c.zkills++; c.combo++; c.comboT = 2.4; const gain = 3 + (c.combo - 1); c.time += gain;
  if (c.isPlayer) { floatText(`+${gain}s`, z.x, 3, z.z, c.combo > 1 ? '#ffcc33' : '#9be05a', c.combo > 1 ? 30 : 26); if (c.combo > 1) { $('combo').textContent = `x${c.combo} KOMBO`; $('combo').classList.add('on'); } }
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
let joyVec = null, joyId = null;
const joy = $('joy'), knob = $('knob');
function joyMove(e) { const r = joy.getBoundingClientRect(); let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2); const m = Math.hypot(dx, dy), max = r.width / 2 - 10; if (m > max) { dx *= max / m; dy *= max / m; } knob.style.transform = `translate(${dx}px,${dy}px)`; joyVec = { x: dx / max, y: dy / max }; }
joy.addEventListener('pointerdown', e => { joyId = e.pointerId; joy.setPointerCapture(e.pointerId); joyMove(e); });
joy.addEventListener('pointermove', e => { if (e.pointerId === joyId) joyMove(e); });
const joyEnd = e => { if (e.pointerId !== joyId) return; joyId = null; joyVec = null; knob.style.transform = ''; };
joy.addEventListener('pointerup', joyEnd); joy.addEventListener('pointercancel', joyEnd);
const held = {};
for (const id of ['nitroBtn', 'revBtn']) { const b = $(id); b.addEventListener('pointerdown', e => { held[id] = true; b.classList.add('on'); b.setPointerCapture(e.pointerId); }); const up = () => { held[id] = false; b.classList.remove('on'); }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); }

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
      else { thr = m; st = clamp(diff * 1.8, -1, 1); }
    }
  } else if (held.revBtn) thr = -1;
  return [thr, st, keys.Space || keys.ShiftLeft || held.nitroBtn];
}

// ---------------- bot zekası ----------------
function botInput(c, dt) {
  const a = c.ai; a.t -= dt;
  if (a.t <= 0 || (a.target && a.target.alive === false) || (a.target?.state && a.target.state !== 'walk' && a.target.state !== 'run')) {
    a.t = 1.5 + Math.random() * 1.5; a.target = null;
    let best = null, bd = 1e9;
    for (const o of cars) if (o !== c && o.alive) { const d = Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z); const edge = Math.hypot(o.pos.x, o.pos.z) / islandR(Math.atan2(o.pos.z, o.pos.x)); const score = d - (edge > .75 ? 20 : 0) - (o.isPlayer ? 6 : 0); if (score < 40 && Math.random() < a.aggr && score < bd) { bd = score; best = o; } }
    if (!best || c.time < 25) { bd = 1e9; for (const z of zombies) if (z.state === 'walk' || z.state === 'run') { const d = Math.hypot(z.x - c.pos.x, z.z - c.pos.z); if (d < bd) { bd = d; best = z; } } }
    a.target = best;
  }
  const t = a.target ? (a.target.pos ? { x: a.target.pos.x, z: a.target.pos.z } : { x: a.target.x, z: a.target.z }) : { x: 0, z: 0 };
  const h = c.heading; let desired = Math.atan2(t.x - c.pos.x, t.z - c.pos.z);
  const distT = Math.hypot(t.x - c.pos.x, t.z - c.pos.z);
  // uçurum / deniz kontrolü
  const look = (d) => H(c.pos.x + Math.sin(h) * d, c.pos.z + Math.cos(h) * d);
  const danger = look(9) < .5 || look(16) < .3;
  if (danger && !(a.target?.pos && distT < 8)) desired = Math.atan2(-c.pos.x, -c.pos.z);
  let diff = wrap(desired - h), thr = 1, st = clamp(diff * 2, -1, 1);
  if (a.rev > 0) { a.rev -= dt; return [-1, -Math.sign(diff || 1), false]; }
  if (Math.abs(c.fwdSpeed) < 1.5) { c.stuckT += dt; if (c.stuckT > 1.4) { a.rev = 1.1; c.stuckT = 0; } } else c.stuckT = 0;
  if (Math.abs(diff) > 2.3 && Math.abs(c.fwdSpeed) < 6) { thr = -.8; st = -Math.sign(diff); }
  if (danger && Math.abs(diff) > 1) thr = .4;
  const boost = a.target?.pos && distT < 30 && Math.abs(diff) < .2 && c.nitro > .5;
  return [thr, st, boost];
}

// ---------------- maç akışı ----------------
let player = null, running = false, placeOrder = [], roundStart = 0;
const BOT_NAMES = ['Burak', 'Ayşe', 'Bot_Kemal', 'Mert', 'Deniz'];
const TINTS = ['#ff4a3a', '#3a8bff', '#7ad13a', '#c45cff', '#ffcf3a'];
let series = null;
function botLoadout(power) {
  // oyuncunun gücüne yakın rastgele ekipman (eşleştirme dengesi)
  const lo = {}; let p = 0; const slots = Object.keys(D.SLOTS).sort(() => Math.random() - .5);
  for (const s of slots) { if (p >= power + 8) break; const types = Object.keys(D.ITEMS).filter(k => D.ITEMS[k].slot === s); const lvl = clamp(Math.round(power / 25 + (Math.random() - .3)), 1, 3); if (p + D.RARITY[lvl - 1].power > power + 14) continue; lo[s] = { type: types[Math.floor(Math.random() * types.length)], level: lvl }; p += D.RARITY[lvl - 1].power; }
  return lo;
}
function startSeries() {
  const lo = save.loadout, power = D.computeStats(save.car, lo).power;
  series = { round: 0, total: 3, bots: BOT_NAMES.map((n, i) => ({ name: n, carKey: ['Sports', 'Pickup', 'Truck'][i % 3], loadout: botLoadout(power), tint: TINTS[i], aggr: .35 + Math.random() * .45 })), pts: {}, kills: {} };
  for (const n of ['Sen', ...BOT_NAMES]) { series.pts[n] = 0; series.kills[n] = 0; }
  startRound();
}
function startRound() {
  series.round++;
  for (const c of cars) c.dispose(); cars.length = 0; placeOrder = [];
  for (const d of debrisList) { world.removeBody(d.b); scene.remove(d.m); } debrisList.length = 0;
  for (const p of W.dynamic) { p.body.position.copy(p.start.p); p.body.quaternion.copy(p.start.q); p.body.velocity.setZero(); p.body.angularVelocity.setZero(); }
  const sp = [...W.spawns].sort(() => Math.random() - .5);
  player = new Car({ name: 'Sen', carKey: save.car, loadout: save.loadout, isPlayer: true, spawn: sp[0] }); cars.push(player);
  series.bots.forEach((b, i) => cars.push(new Car({ ...b, isPlayer: false, spawn: sp[i + 1], ai: { t: 0, aggr: b.aggr, rev: 0 } })));
  for (const z of zombies) spawnZombie(z, true);
  camInit = false; roundStart = now; running = true;
  showScreen('hud'); $('roundTxt').textContent = `Maç ${series.round}/${series.total}`;
  renderSlotsHud();
}
function endRound() {
  running = false;
  const alive = cars.filter(c => c.alive).sort((a, b) => b.time - a.time);
  const order = [...alive, ...[...placeOrder].reverse()];
  order.forEach((c, i) => { series.pts[c.name] += D.POINTS[i] || 0; series.kills[c.name] += c.kills; });
  const place = order.indexOf(player) + 1;
  const rows = order.map((c, i) => `<tr class="${c.isPlayer ? 'me' : ''}"><td>${i + 1}.</td><td>${esc(c.name)}</td><td>${c.kills}</td><td>${c.zkills}</td><td>+${D.POINTS[i] || 0}</td><td>${series.pts[c.name]}</td></tr>`).join('');
  $('resTitle').textContent = place === 1 ? 'KAZANDIN!' : `${place}. OLDUN`;
  $('resTable').innerHTML = `<tr><th></th><th>Oyuncu</th><th>Rakip yok etti</th><th>Zombi</th><th>Puan</th><th>Seri</th></tr>${rows}`;
  const last = series.round >= series.total;
  $('resNext').textContent = last ? 'SERİ SONUCU' : `SONRAKİ MAÇ (${series.round + 1}/${series.total})`;
  $('resReward').innerHTML = '';
  showScreen('result');
}
function endSeries() {
  const tbl = Object.keys(series.pts).map(n => ({ n, p: series.pts[n], k: series.kills[n] })).sort((a, b) => b.p - a.p || b.k - a.k);
  const won = tbl[0].n === 'Sen';
  const myPts = series.pts['Sen'];
  save.weekPts += myPts; save.monthPts += myPts;
  let rewardHtml = '';
  if (won) { save.seriesWon++; const it = D.randomItem(D.REWARDS.series.min, D.REWARDS.series.max); save.inv.push(it); rewardHtml = `<div class="reward">SERİYİ KAZANDIN! Ödül: ${itemChip(it)}</div>`; }
  else rewardHtml = `<div class="reward dim">Seriyi ${esc(tbl[0].n)} kazandı. Seriyi kazanırsan item ödülü alırsın.</div>`;
  D.save(save);
  $('resTitle').textContent = won ? 'SERİ ŞAMPİYONU!' : 'SERİ BİTTİ';
  $('resTable').innerHTML = `<tr><th></th><th>Oyuncu</th><th>Rakip yok etti</th><th>Toplam puan</th></tr>` + tbl.map((r, i) => `<tr class="${r.n === 'Sen' ? 'me' : ''}"><td>${i + 1}.</td><td>${esc(r.n)}</td><td>${r.k}</td><td>${r.p}</td></tr>`).join('');
  $('resReward').innerHTML = rewardHtml + `<div class="dim small">Bu seriden haftalık ve aylık sıralamaya +${myPts} puan eklendi.</div>`;
  $('resNext').textContent = 'GARAJA DÖN'; series.done = true;
}
$('resNext').onclick = () => { if (series.done) { series = null; for (const c of cars) c.dispose(); cars.length = 0; player = null; openGarage(); } else if (series.round >= series.total) endSeries(); else startRound(); };

// ---------------- ana döngü ----------------
let last = performance.now(), camInit = false;
function step(dt) {
  const [thr, st, boost] = playerInput();
  player.drive(thr, st, boost, dt);
  for (const c of cars) if (!c.isPlayer) { const [t, s, b] = c.alive ? botInput(c, dt) : [0, 0, false]; c.drive(t, s, b, dt); }
  world.step(1 / 60, dt, 4);
  for (const c of cars) {
    c.sync();
    if (!c.alive) { if (c.smoke && Math.random() < .3) particle(c.pos.x, c.pos.y + 1.2, c.pos.z, { color: '#2e2e2e', size: .5, vy: 2.5, life: 2, grow: .8, opacity: .5 }); continue; }
    c.comboT -= dt; if (c.comboT <= 0) { c.combo = 0; if (c.isPlayer) $('combo').classList.remove('on'); }
    c.time -= dt;
    if (c.pos.y < -1.3) c.eliminate('sea');
    else if (c.time <= 0) { c.time = 0; c.eliminate('time'); }
    // ters dönme kurtarma
    const up = c.body.quaternion.vmult(new CANNON.Vec3(0, 1, 0));
    if (up.y < .35) { c.flipT += dt; if (c.flipT > 2.2) { c.flipT = 0; const hh = c.heading; c.body.quaternion.setFromEuler(0, hh, 0); c.body.position.y += 2; c.body.velocity.setZero(); c.body.angularVelocity.setZero(); c.damage(5, null); } } else c.flipT = 0;
  }
  for (const p of W.dynamic) if (!p.body.sleepState || p.body.sleepState !== CANNON.Body.SLEEPING) { p.m.position.copy(p.body.position); p.m.quaternion.copy(p.body.quaternion); p.m.translateY(-p.m.userData.off); }
  for (const d of debrisList) { d.m.position.copy(d.b.position); d.m.quaternion.copy(d.b.quaternion); }
  updateZombies(dt);
  const aliveN = cars.filter(c => c.alive).length;
  if (!player.alive || aliveN <= 1 || now - roundStart > 240) { if (!player._endT) player._endT = now; if (now - player._endT > 1.6) endRound(); }
}
function render(dt) {
  if (player) {
    const portrait = innerHeight > innerWidth, hgt = portrait ? 52 : 34, back = portrait ? 34 : 23;
    const p = player.pos, h = player.heading, lead = clamp(player.fwdSpeed, -10, 30) * .35;
    tmpV.set(p.x + Math.sin(h) * lead, hgt, p.z + Math.cos(h) * lead + back);
    if (!camInit) { camera.position.copy(tmpV); camInit = true; } else camera.position.lerp(tmpV, 1 - Math.pow(.002, dt));
    camShake *= Math.pow(.03, dt);
    camera.position.x += (Math.random() - .5) * camShake; camera.position.z += (Math.random() - .5) * camShake;
    camera.lookAt(camera.position.x, p.y * .5, camera.position.z - back);
    sun.position.set(p.x + 25, 60, p.z + 30); sun.target.position.set(p.x, 0, p.z);
    W.update(now, camera.position);
    updateParts(dt);
    for (const c of cars) {
      const [sx, sy, vis] = project(c.pos.x, c.pos.y + 3.2, c.pos.z);
      c.tag.style.display = vis ? '' : 'none'; c.tag.style.left = sx + 'px'; c.tag.style.top = sy + 'px';
      c.bar.style.width = Math.max(0, c.hp / c.maxHp * 100) + '%';
    }
    for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.t += dt; f.p.y += dt * 3; const [sx, sy] = project(f.p.x, f.p.y, f.p.z); f.el.style.left = sx + 'px'; f.el.style.top = sy + 'px'; f.el.style.opacity = Math.min(1, 2 - f.t * 2); if (f.t > 1) { f.el.remove(); floats.splice(i, 1); } }
    const s = Math.max(0, Math.ceil(player.time));
    $('timer').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; $('timer').classList.toggle('low', s <= 10);
    $('hpFill').style.width = (player.hp / player.maxHp * 100) + '%'; $('hpTxt').textContent = `${Math.max(0, Math.ceil(player.hp))} / ${player.maxHp}`;
    $('hpFill').style.background = player.hp / player.maxHp < .3 ? '#ff4a3a' : '#47d16a';
    $('nitroFill').style.width = (player.nitro / player.nitroMax * 100) + '%';
    $('alive').textContent = `${cars.filter(c => c.alive).length}/${cars.length}`; $('zk').textContent = player.zkills;
    $('board').innerHTML = [...cars].sort((a, b) => (b.alive - a.alive) || b.time - a.time).map(c => `<div class="${c.isPlayer ? 'me' : ''} ${c.alive ? '' : 'out'}"><span>${esc(c.name)}</span><span>${c.kills}⚔ ${Math.ceil(c.time)}s</span></div>`).join('');
    renderer.render(scene, camera);
  }
}
function garageRender(dt) { garage.turn += dt * .5; if (garage.car) garage.car.rotation.y = garage.turn; renderer.render(garage.scene, garage.cam); }
function tick(t) {
  const dt = Math.min(.05, (t - last) / 1000); last = t; now += dt;
  if (screen === 'garage') garageRender(dt);
  else { if (running) step(dt); render(dt); }
  requestAnimationFrame(tick);
}

// ---------------- garaj ----------------
const garage = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(35, 1, .1, 100), turn: .6, car: null };
{ const g = garage.scene; g.background = new THREE.Color('#20262b'); g.add(new THREE.HemisphereLight('#ffffff', '#3a3f44', 1.3)); const l = new THREE.DirectionalLight('#fff', 2.5); l.position.set(4, 8, 5); l.castShadow = true; g.add(l);
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(5, 5.2, .3, 48), new THREE.MeshStandardMaterial({ color: '#3a4046', metalness: .3, roughness: .6 })); floor.position.y = -.15; floor.receiveShadow = true; g.add(floor);
  const ringM = new THREE.Mesh(new THREE.TorusGeometry(5.05, .06, 8, 64), new THREE.MeshBasicMaterial({ color: '#ffcc33' })); ringM.rotation.x = Math.PI / 2; g.add(ringM); }
function refreshGarageCar() {
  if (garage.car) garage.scene.remove(garage.car);
  const m = buildCarVisual(save.car, save.loadout); const info = analyzeCar(D.CARS[save.car].model); m.position.y = info.origin.y; garage.car = m; garage.scene.add(m);
  const wide = innerWidth > innerHeight, Wd = innerWidth, Hd = innerHeight; garage.cam.aspect = Wd / Hd;
  if (wide) { garage.cam.position.set(0, 5.2, 13.5); garage.cam.lookAt(0, .6, 0); garage.cam.setViewOffset(Wd, Hd, Wd * .25, Hd * .1, Wd, Hd); }
  else { garage.cam.position.set(0, 8, 22); garage.cam.lookAt(0, .6, 0); garage.cam.setViewOffset(Wd, Hd, 0, Hd * .3, Wd, Hd); }
  garage.cam.updateProjectionMatrix();
}
let screen = 'loading';
function showScreen(s) { screen = s; for (const id of ['loading', 'garage', 'hud', 'result']) $(id).style.display = id === s ? '' : 'none'; $('controls').style.display = s === 'hud' ? '' : 'none'; }
const ICON = { spikes: '<path d="M3 16h18M5 16l2-8 2 8M10 16l2-10 2 10M15 16l2-8 2 8"/>', lance: '<path d="M3 21L17 7M14 4l6 0 0 6M8 18l-2-2"/>', ram: '<path d="M4 6h12v12H4zM16 9h4v6h-4"/>', armor: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>', saw: '<circle cx="12" cy="12" r="7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>', tires: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>', nitro: '<path d="M8 3h8v18H8zM8 8h8"/>', turbo: '<path d="M13 2L5 14h6l-2 8 8-12h-6z"/>' };
const icon = t => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[t]}</svg>`;
const itemChip = it => `<span class="chip-it" style="--rc:${D.RARITY[it.level - 1].color}">${icon(D.ITEMS[it.type].icon)} ${esc(D.ITEMS[it.type].name)} <small>${D.RARITY[it.level - 1].name}</small></span>`;
function effectText(it) { const e = D.ITEMS[it.type].lv[it.level - 1]; const L = { frontDmg: 'Ön hasar', lanceDmg: 'Mızrak hasarı', reach: 'Menzil', top: 'Azami hız', knock: 'İtme gücü', frontArmor: 'Ön zırh', accel: 'Hızlanma', armor: 'Hasar azaltma', mass: 'Ağırlık', sideDmg: 'Yan hasar', grip: 'Yol tutuş', nitroCap: 'Nitro', zReach: 'Zombi alanı' }; return Object.entries(e).map(([k, v]) => `${L[k] || k} ${k === 'sideDmg' ? '+' + v : k === 'reach' || k === 'zReach' ? '+' + v + ' m' : (v > 0 ? '+' : '') + Math.round(v * 100) + '%'}`).join(' · '); }
function openGarage() {
  showScreen('garage'); refreshGarageCar(); renderGarage();
}
function renderGarage() {
  const st = D.computeStats(save.car, save.loadout), def = D.CARS[save.car];
  $('carName').textContent = def.name; $('carDesc').textContent = def.desc;
  const bar = (l, v) => `<div class="stat"><span>${l}</span><i><b style="width:${v * 20}%"></b></i></div>`;
  $('carStats').innerHTML = bar('Hız', def.stat.speed) + bar('Hızlanma', def.stat.accel) + bar('Dayanıklılık', def.stat.tough) + bar('Ağırlık', def.stat.weight) + `<div class="stat"><span>Can</span><em>${st.hp}</em></div>`;
  $('power').textContent = st.power;
  $('slots').innerHTML = Object.entries(D.SLOTS).map(([k, n]) => { const it = save.loadout[k]; return `<button class="slot" data-slot="${k}" style="--rc:${it ? D.RARITY[it.level - 1].color : '#555'}">${it ? icon(D.ITEMS[it.type].icon) : '<span class="plus">+</span>'}<b>${n}</b><small>${it ? esc(D.ITEMS[it.type].name) : 'Boş'}</small></button>`; }).join('');
  const inv = [...save.inv].sort((a, b) => b.level - a.level || a.type.localeCompare(b.type));
  $('inv').innerHTML = inv.length ? inv.map(it => { const on = Object.values(save.loadout).some(x => x?.id === it.id); return `<button class="it ${on ? 'on' : ''}" data-id="${it.id}" style="--rc:${D.RARITY[it.level - 1].color}">${icon(D.ITEMS[it.type].icon)}<span><b>${esc(D.ITEMS[it.type].name)}</b> <small>${D.RARITY[it.level - 1].name} · ${D.SLOTS[D.ITEMS[it.type].slot]}</small><em>${effectText(it)}</em></span>${on ? '<i>Takılı</i>' : ''}</button>`; }).join('') : '<p class="dim">Henüz item yok. Seri kazan ya da reklam izle.</p>';
  $('adBtn').disabled = !D.canWatchAd(save); $('adBtn').textContent = D.canWatchAd(save) ? 'Reklam izle → günlük item' : 'Bugünkü reklam ödülü alındı';
  $('inv').querySelectorAll('.it').forEach(b => b.onclick = () => { const it = save.inv.find(x => x.id === b.dataset.id); const slot = D.ITEMS[it.type].slot; if (save.loadout[slot]?.id === it.id) delete save.loadout[slot]; else save.loadout[slot] = it; D.save(save); renderGarage(); refreshGarageCar(); });
  $('slots').querySelectorAll('.slot').forEach(b => b.onclick = () => { if (save.loadout[b.dataset.slot]) { delete save.loadout[b.dataset.slot]; D.save(save); renderGarage(); refreshGarageCar(); } });
}
function renderSlotsHud() { $('hudItems').innerHTML = Object.values(save.loadout).map(it => `<span style="--rc:${D.RARITY[it.level - 1].color}" title="${esc(D.ITEMS[it.type].name)}">${icon(D.ITEMS[it.type].icon)}</span>`).join(''); }
$('prevCar').onclick = () => { const k = Object.keys(D.CARS); save.car = k[(k.indexOf(save.car) + k.length - 1) % k.length]; D.save(save); renderGarage(); refreshGarageCar(); };
$('nextCar').onclick = () => { const k = Object.keys(D.CARS); save.car = k[(k.indexOf(save.car) + 1) % k.length]; D.save(save); renderGarage(); refreshGarageCar(); };
$('playBtn').onclick = () => startSeries();
$('allBtn').onclick = () => { for (const t of Object.keys(D.ITEMS)) for (let l = 1; l <= 3; l++) if (!save.inv.find(i => i.type === t && i.level === l)) save.inv.push(D.newItem(t, l)); D.save(save); renderGarage(); };
$('resetBtn').onclick = () => { localStorage.removeItem('gravewheels-save-v1'); save = D.load(); renderGarage(); refreshGarageCar(); };
// reklam (test simülasyonu)
$('adBtn').onclick = () => {
  if (!D.canWatchAd(save)) return;
  openModal(`<h2>Reklam (test)</h2><p class="dim">Gerçek uygulamada burada 15–30 sn'lik ödüllü reklam oynar.</p><div class="adbox"><b id="adCount">5</b></div>`);
  let n = 5; const iv = setInterval(() => { n--; const el = $('adCount'); if (el) el.textContent = n; if (n <= 0) { clearInterval(iv); const it = D.randomItem(1, 1); save.inv.push(it); D.markAd(save); D.save(save); $('modalBody').innerHTML = `<h2>Günlük ödül</h2><p>${itemChip(it)}</p><p class="dim">Yarın yeni bir reklam ödülü açılır.</p>`; renderGarage(); } }, 1000);
};
// sıralama
function board(kind) {
  const isW = kind === 'week', key = isW ? save.week : save.month, mine = isW ? save.weekPts : save.monthPts;
  const list = [...D.fakeBoard(key, isW ? 1 : 4), { name: 'Sen', pts: mine, me: true }].sort((a, b) => b.pts - a.pts).slice(0, 10);
  const rw = isW ? ['1 Destansı item', '2 Nadir item', '1 Nadir item'] : ['2 Destansı item', '1 Destansı + 1 Nadir', '1 Destansı item'];
  const myRank = [...D.fakeBoard(key, isW ? 1 : 4), { name: 'Sen', pts: mine, me: true }].sort((a, b) => b.pts - a.pts).findIndex(r => r.me) + 1;
  return `<div class="tabs"><button class="${isW ? 'on' : ''}" data-k="week">Haftalık</button><button class="${!isW ? 'on' : ''}" data-k="month">Aylık</button></div>
  <ol class="lb">${list.map((r, i) => `<li class="${r.me ? 'me' : ''}"><span>${i + 1}. ${esc(r.name)}</span><b>${r.pts}</b>${i < 3 ? `<em>${rw[i]}</em>` : ''}</li>`).join('')}</ol>
  <p class="dim small">Senin sıran: ${myRank}. · Rakipler test verisidir. ${isW ? 'Hafta' : 'Ay'} bitince ilk 3 ödülü alır.</p>
  <button class="btn2" id="endPeriod">${isW ? 'Haftayı' : 'Ayı'} bitir (test)</button>`;
}
function openBoard(kind) {
  openModal(board(kind));
  $('modalBody').querySelectorAll('.tabs button').forEach(b => b.onclick = () => openBoard(b.dataset.k));
  $('endPeriod').onclick = () => {
    const isW = kind === 'week', key = isW ? save.week : save.month, mine = isW ? save.weekPts : save.monthPts;
    const rank = [...D.fakeBoard(key, isW ? 1 : 4), { name: 'Sen', pts: mine, me: true }].sort((a, b) => b.pts - a.pts).findIndex(r => r.me);
    let html = `<h2>${isW ? 'Hafta' : 'Ay'} sonu</h2>`;
    if (rank < 3) { const t = D.REWARDS[isW ? 'week' : 'month'][rank]; const got = []; for (let i = 0; i < t.count; i++) got.push(D.randomItem(t.min, t.max)); if (t.plus) got.push(D.randomItem(t.plus.min, t.plus.max)); save.inv.push(...got); html += `<p>${rank + 1}. oldun! Ödüller:</p><p>${got.map(itemChip).join(' ')}</p>`; }
    else html += `<p>${rank + 1}. oldun. İlk 3'e girersen item ödülü kazanırsın.</p>`;
    if (isW) save.weekPts = 0; else save.monthPts = 0; D.save(save); $('modalBody').innerHTML = html; renderGarage();
  };
}
$('boardBtn').onclick = () => openBoard('week');
$('helpBtn').onclick = () => openModal(`<h2>Itemler ve denge</h2><table class="itbl"><tr><th>Item</th><th>Yuva</th><th>Sıradan / Nadir / Destansı</th></tr>${Object.entries(D.ITEMS).map(([k, v]) => `<tr><td>${icon(v.icon)} ${esc(v.name)}</td><td>${D.SLOTS[v.slot]}</td><td>${v.lv.map((_, i) => effectText({ type: k, level: i + 1 })).join('<br>')}</td></tr>`).join('')}</table>
<p class="small">Denge kuralları: her yuvaya tek item takılır (en fazla 4). Her güçlü yönün bir bedeli var (zırh ağırlaştırır, mızrak yavaşlatır, turbo hasarı artırır). Rakipler senin <b>güç puanına</b> yakın ekipmanla gelir. Güç farkı 20'den fazlaysa zayıf taraf %15 daha az hasar alır. Bir aracı parçalayan ya da denize iten oyuncunun canı tamamen dolar ve +10 sn kazanır.</p><p class="small dim">3D modeller: Quaternius (Zombie Apocalypse Kit, Stylized Nature) ve Kenney (Pirate Kit, Car Kit). Hepsi CC0, ticari kullanım serbest.</p>`);
function openModal(html) { $('modalBody').innerHTML = html; $('modal').style.display = 'flex'; }
$('modalClose').onclick = () => { $('modal').style.display = 'none'; };

addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); if (screen === 'garage') refreshGarageCar(); });
if (matchMedia('(pointer: coarse)').matches) $('hint').style.display = 'none';

// ---------------- başlat ----------------
(async () => {
  try {
    await loadAll();
    $('loadTxt').textContent = 'Ada oluşturuluyor…';
    await new Promise(r => setTimeout(r, 30));
    W = buildWorld(scene, world, A, mats);
    for (const p of W.dynamic) p.start = { p: p.body.position.clone(), q: p.body.quaternion.clone() };
    for (let i = 0; i < 34; i++) makeZombie(i);
    openGarage();
    requestAnimationFrame(tick);
  } catch (e) { $('loadTxt').textContent = 'Yükleme hatası: ' + e.message; console.error(e); }
})();
window.__g = { advance(sec) { const n = Math.round(sec * 60); for (let i = 0; i < n && running; i++) { now += 1 / 60; step(1 / 60); } }, get player() { return player; }, cars, zombies, startSeries, get screen() { return screen; }, world, save: () => save };
