// Ada: arazi, deniz, yollar, dekor ve fizik çarpışma kutuları
import * as THREE from 'three';
import * as CANNON from 'cannon-es';

export const TER = 280, N = 201, ES = TER / (N - 1), HALFT = TER / 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// basit değer gürültüsü
function hash(x, z) { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, z) { const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi; const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf); return lerp(lerp(hash(xi, zi), hash(xi + 1, zi), u), lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v); }
export function fbm(x, z) { return vnoise(x, z) * .55 + vnoise(x * 2.1, z * 2.1) * .3 + vnoise(x * 4.3, z * 4.3) * .15; }

export const islandR = a => 92 + 9 * Math.sin(a * 3 + 1) + 6 * Math.sin(a * 7 + 2) + 3 * Math.sin(a * 13);
export const cliffMask = a => smooth((Math.sin(a * 2 + .6) * .5 + .5 - .62) / .2);
export const RING = .6; // halka yolun yarıçap oranı

// yollara olan uzaklık (halka + iki çapraz yol)
export function roadDist(x, z) {
  const r = Math.hypot(x, z), a = Math.atan2(z, x), R = islandR(a);
  const ring = Math.abs(r - R * RING);
  const cross = r < R * .9 ? Math.min(Math.abs(x), Math.abs(z)) : 1e9;
  return Math.min(ring, cross);
}
export function H(x, z) {
  const r = Math.hypot(x, z), a = Math.atan2(z, x), R = islandR(a), s = r / R;
  const plateau = 3 + (fbm(x * .025 + 7, z * .025 + 3) - .5) * 2.2;
  let beach;
  if (s < .8) beach = plateau; else if (s < 1) beach = lerp(plateau, -.35, smooth((s - .8) / .2)); else beach = lerp(-.35, -7, clamp((s - 1) / .22, 0, 1));
  let cliff;
  if (s < .6) cliff = plateau; else if (s < .965) cliff = lerp(plateau, plateau + 3, smooth((s - .6) / .365)); else cliff = lerp(plateau + 3, -7, clamp((s - .965) / .045, 0, 1));
  let h = lerp(beach, cliff, cliffMask(a));
  const rd = roadDist(x, z);
  if (rd < 7 && s < .95) { const flat = 3 + (fbm(x * .025 + 7, z * .025 + 3) - .5) * 1.2; h = lerp(flat, h, smooth((rd - 4) / 3)); }
  return h;
}
export const isLand = (x, z) => H(x, z) > .2;

function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

export function buildWorld(scene, world, A, mats) {
  const heights = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) heights[j * N + i] = H(i * ES - HALFT, j * ES - HALFT);

  // ---- arazi rengi (yükseklik, eğim ve yollara göre boyanır) ----
  const TS = 1536;
  const colorTex = canvasTex(TS, TS, (g) => {
    const img = g.createImageData(TS, TS), d = img.data;
    const px = TER / TS;
    for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
      const wx = x * px - HALFT, wz = y * px - HALFT;
      const h = H(wx, wz), hx = H(wx + 1, wz) - h, hz = H(wx, wz + 1) - h, slope = Math.hypot(hx, hz);
      const n = fbm(wx * .15, wz * .15), n2 = vnoise(wx * 1.3, wz * 1.3);
      let r, gg, b;
      // çimen
      r = 92 + n * 40 - 15; gg = 140 + n * 45; b = 62 + n * 20;
      if (n2 > .78) { r += 25; gg += 10; } // kuru çimen lekeleri
      const dirt = vnoise(wx * .06 + 40, wz * .06);
      if (dirt > .7) { const t = smooth((dirt - .7) / .1); r = lerp(r, 140 + n * 20, t); gg = lerp(gg, 112 + n * 15, t); b = lerp(b, 78, t); }
      // kum
      const sR = Math.hypot(wx, wz) / islandR(Math.atan2(wz, wx)); const sandT = Math.max(smooth((sR - .76) / .07) * (1 - cliffMask(Math.atan2(wz, wx))), smooth((.9 - h) / .7));
      if (sandT > 0) { r = lerp(r, 226 + n * 18, sandT); gg = lerp(gg, 205 + n * 15, sandT); b = lerp(b, 150 + n * 10, sandT); }
      if (h < .1) { const wet = smooth((.1 - h) / .6); r = lerp(r, 176, wet); gg = lerp(gg, 160, wet); b = lerp(b, 118, wet); }
      // kaya (dik yamaç ve uçurum)
      const rockT = smooth((slope - .45) / .35);
      if (rockT > 0) { const k = 100 + n2 * 40; r = lerp(r, k, rockT); gg = lerp(gg, k - 6, rockT); b = lerp(b, k - 14, rockT); }
      const i = (y * TS + x) * 4; d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    // yollar
    const toPx = v => (v + HALFT) / px;
    g.lineCap = 'round'; g.lineJoin = 'round';
    const ringPath = () => { g.beginPath(); for (let k = 0; k <= 360; k++) { const a = k / 360 * Math.PI * 2, R = islandR(a) * RING; const X = toPx(Math.cos(a) * R), Y = toPx(Math.sin(a) * R); k ? g.lineTo(X, Y) : g.moveTo(X, Y); } };
    const crossPath = () => { g.beginPath(); for (const [ax, az] of [[1, 0], [0, 1]]) { const R1 = islandR(Math.atan2(az, ax)) * .9, R2 = islandR(Math.atan2(-az, -ax)) * .9; g.moveTo(toPx(-ax * R2), toPx(-az * R2)); g.lineTo(toPx(ax * R1), toPx(az * R1)); } };
    for (const p of [ringPath, crossPath]) { p(); g.strokeStyle = '#8f8a7e'; g.lineWidth = 9.5 / px; g.stroke(); p(); g.strokeStyle = '#3f434a'; g.lineWidth = 8 / px; g.stroke(); }
    // yol dokusu
    for (let k = 0; k < 9000; k++) { g.fillStyle = `rgba(0,0,0,${Math.random() * .12})`; const a = Math.random() * Math.PI * 2, R = islandR(a) * RING + (Math.random() - .5) * 7; g.fillRect(toPx(Math.cos(a) * R), toPx(Math.sin(a) * R), 2, 2); }
    for (const p of [ringPath, crossPath]) { p(); g.setLineDash([3 / px, 3 / px]); g.strokeStyle = '#e8c23a'; g.lineWidth = .35 / px; g.stroke(); g.setLineDash([]); }
    // meydan
    g.fillStyle = '#9a958a'; g.beginPath(); g.arc(toPx(0), toPx(0), 14 / px, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#7d786e'; g.lineWidth = .4 / px; for (let k = 1; k < 5; k++) { g.beginPath(); g.arc(toPx(0), toPx(0), k * 3 / px, 0, Math.PI * 2); g.stroke(); }
  });

  const geo = new THREE.PlaneGeometry(TER, TER, N - 1, N - 1); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let k = 0; k < pos.count; k++) pos.setY(k, H(pos.getX(k), pos.getZ(k)));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: colorTex, roughness: .95, metalness: 0 }));
  terrain.receiveShadow = true; scene.add(terrain);
  // dış deniz tabanı
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshStandardMaterial({ color: '#c8b88a', roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -7.2; scene.add(floor);

  // fizik zemini
  const data = []; for (let i = 0; i < N; i++) { const row = []; for (let j = 0; j < N; j++) row.push(H(i * ES - HALFT, HALFT - j * ES)); data.push(row); }
  const hf = new CANNON.Body({ mass: 0, material: mats.ground }); hf.addShape(new CANNON.Heightfield(data, { elementSize: ES }));
  hf.quaternion.setFromEuler(-Math.PI / 2, 0, 0); hf.position.set(-HALFT, 0, HALFT); world.addBody(hf);

  // ---- deniz ----
  const hTex = new THREE.DataTexture(heights, N, N, THREE.RedFormat, THREE.FloatType); hTex.needsUpdate = true; hTex.magFilter = hTex.minFilter = THREE.LinearFilter;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600, 1, 1), new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { uTime: { value: 0 }, uH: { value: hTex }, uTer: { value: TER }, uSun: { value: new THREE.Vector3(.5, .8, .4).normalize() }, uCam: { value: new THREE.Vector3() } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `
      uniform float uTime, uTer; uniform sampler2D uH; uniform vec3 uSun, uCam; varying vec3 vW;
      float hs(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float ns(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }
      void main(){
        vec2 uv = (vW.xz + uTer*.5)/uTer;
        float ground = (uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) ? -7. : texture2D(uH, uv).r;
        float depth = max(0., -ground);
        vec2 p = vW.xz*.18; float t = uTime;
        float w1 = ns(p + vec2(t*.35, t*.2)), w2 = ns(p*2.3 - vec2(t*.3, -t*.25));
        vec3 nrm = normalize(vec3((w1-.5)*.6 + (w2-.5)*.4, 1., (w2-.5)*.6 - (w1-.5)*.3));
        vec3 shallow = vec3(.33,.86,.84), mid = vec3(.09,.58,.72), deep = vec3(.03,.27,.48);
        vec3 col = mix(shallow, mid, smoothstep(.2, 2.2, depth)); col = mix(col, deep, smoothstep(2.5, 7., depth));
        vec3 v = normalize(uCam - vW); vec3 hlf = normalize(uSun + v);
        float spec = pow(max(dot(nrm, hlf), 0.), 90.) * 1.4;
        float fres = pow(1. - max(dot(nrm, v), 0.), 3.) * .35;
        // kıyı köpüğü
        float foamBand = smoothstep(.55, .0, depth) * (.55 + .45*sin(depth*14. - t*2.4 + w1*3.));
        float foam = clamp(foamBand * smoothstep(.35, .7, ns(vW.xz*1.6 + t*.5)) * 1.6 + smoothstep(.12,.0,depth), 0., 1.);
        col = col + spec + fres*vec3(.7,.85,1.);
        col = mix(col, vec3(1.), foam*.85);
        float alpha = mix(.55, .93, smoothstep(.0, 2.5, depth)); alpha = max(alpha, foam);
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }`
  }));
  water.rotation.x = -Math.PI / 2; water.position.y = 0; water.renderOrder = 2; scene.add(water);

  // ---- dekor ----
  const props = [], dynamic = [];
  const placeRnd = (() => { let s = 99; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
  function model(name, size, axis = 'y') {
    const g = A[name].scene.clone(true);
    const box = new THREE.Box3().setFromObject(g), sz = box.getSize(new THREE.Vector3());
    const sc = size / (axis === 'y' ? sz.y : Math.max(sz.x, sz.z));
    g.scale.setScalar(sc);
    g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    const wrap = new THREE.Group(); wrap.add(g);
    const b2 = new THREE.Box3().setFromObject(wrap); g.position.y -= b2.min.y; g.position.x -= (b2.min.x + b2.max.x) / 2; g.position.z -= (b2.min.z + b2.max.z) / 2;
    wrap.userData.size = b2.getSize(new THREE.Vector3());
    return wrap;
  }
  function place(name, x, z, { size = 2, axis = 'y', rot = placeRnd() * 6.28, collide = 'box', shrink = 1, sink = 0, mass = 0, y } = {}) {
    const m = model(name, size, axis); const gy = y ?? H(x, z) - sink;
    m.position.set(x, gy, z); m.rotation.y = rot; scene.add(m);
    const s = m.userData.size;
    if (collide) {
      const he = collide === 'trunk' ? new CANNON.Vec3(.35, s.y / 2, .35) : new CANNON.Vec3(s.x / 2 * shrink, s.y / 2, s.z / 2 * shrink);
      const body = new CANNON.Body({ mass, material: mats.prop }); body.addShape(new CANNON.Box(he));
      body.position.set(x, gy + s.y / 2, z); body.quaternion.setFromEuler(0, rot, 0);
      if (mass) { body.linearDamping = .2; body.angularDamping = .3; body.allowSleep = true; body.sleepSpeedLimit = .3; m.userData.off = s.y / 2; dynamic.push({ m, body }); }
      world.addBody(body); props.push(body);
    }
    return m;
  }
  const polar = (a, s) => { const R = islandR(a) * s; return [Math.cos(a) * R, Math.sin(a) * R]; };
  const freeSpot = (x, z, r = 3) => roadDist(x, z) > r + 4 && Math.hypot(x, z) > 18;

  // kasaba meydanı
  place('env_WaterTower', 9, 9, { size: 13, shrink: .5 });
  place('env_TownSign', -8, 16, { size: 3.5, rot: .4 });
  const contSpots = [[-13, -10, .2], [14, -13, 1.4], [-16, 12, 2.6], [22, 6, .9], [-24, -4, 1.9], [6, -22, 3.1], [-6, 24, .5]];
  for (const [x, z, r] of contSpots) place(placeRnd() < .5 ? 'env_Container_Green' : 'env_Container_Red', x, z, { size: 7, axis: 'xz', rot: r });
  for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2; place('env_StreetLights', Math.cos(a) * 15.5, Math.sin(a) * 15.5, { size: 6, rot: -a, collide: 'trunk' }); }
  // halka yol boyunca lambalar
  for (let k = 0; k < 22; k++) { const a = k / 22 * Math.PI * 2 + .1, R = islandR(a) * RING + 5.6; place('env_StreetLights', Math.cos(a) * R, Math.sin(a) * R, { size: 6, rot: -a + Math.PI, collide: 'trunk' }); }
  // devrilebilir eşyalar (fizikli)
  for (let k = 0; k < 26; k++) { const a = placeRnd() * 6.28, s = placeRnd() * .55 + .1; const [x, z] = polar(a, s); if (Math.hypot(x, z) < 6) continue; const kind = placeRnd();
    if (kind < .35) place('env_TrafficCone_1', x, z, { size: .8, mass: 6 });
    else if (kind < .6) place('env_Barrel', x, z, { size: 1.3, mass: 40 });
    else if (kind < .75) place('env_Wheels_Stack', x, z, { size: 1.4, mass: 60 });
    else if (kind < .88) place('env_Pallet', x, z, { size: 1.6, axis: 'xz', mass: 25 });
    else place('env_CinderBlock', x, z, { size: .5, axis: 'xz', mass: 20 }); }
  for (let k = 0; k < 10; k++) { const a = placeRnd() * 6.28; const [x, z] = polar(a, .35 + placeRnd() * .2); place(placeRnd() < .5 ? 'env_PlasticBarrier' : 'env_TrafficBarrier_1', x, z, { size: 2.6, axis: 'xz', mass: 70 }); }
  for (let k = 0; k < 5; k++) { const a = placeRnd() * 6.28; const [x, z] = polar(a, .3 + placeRnd() * .35); if (freeSpot(x, z)) place('env_Pipes', x, z, { size: 5, axis: 'xz' }); }

  // rampalar (gerçek fizik: araç zıplar)
  const rampTex = canvasTex(256, 256, (g) => { g.fillStyle = '#6d6a63'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#e8c23a' : '#262626'; g.fillRect(0, i * 32, 256, 32); } g.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 400; i++) g.fillRect(Math.random() * 256, Math.random() * 256, 3, 3); });
  const ramps = [];
  function ramp(x, z, rot) {
    ramps.push({ x, z, rot });
    const L = 9, W = 5, Hh = 2.1, ang = Math.atan2(Hh, L), len = Math.hypot(L, Hh);
    const gy = H(x, z);
    const m = new THREE.Mesh(new THREE.BoxGeometry(W, .4, len), [mats.metal, mats.metal, new THREE.MeshStandardMaterial({ map: rampTex, roughness: .7 }), mats.metal, mats.metal, mats.metal]);
    m.castShadow = m.receiveShadow = true;
    const grp = new THREE.Group(); grp.position.set(x, gy, z); grp.rotation.y = rot; scene.add(grp);
    m.rotation.x = -ang; m.position.set(0, Hh / 2 - .1, 0); grp.add(m);
    const sup = new THREE.Mesh(new THREE.BoxGeometry(W, Hh, .5), mats.metal); sup.position.set(0, Hh / 2, L / 2 - .2); sup.castShadow = true; grp.add(sup);
    const body = new CANNON.Body({ mass: 0, material: mats.ground }); body.addShape(new CANNON.Box(new CANNON.Vec3(W / 2, .2, len / 2)));
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-ang, rot, 0, 'YXZ'));
    body.quaternion.set(q.x, q.y, q.z, q.w);
    const off = new THREE.Vector3(0, Hh / 2 - .1, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot);
    body.position.set(x + off.x, gy + off.y, z + off.z); world.addBody(body);
  }
  ramp(0, 34, Math.PI); ramp(-40, 0, Math.PI / 2); ramp(30, -34, .3);
  { const a = 2.2, R = islandR(a) * RING; ramp(Math.cos(a) * R, Math.sin(a) * R, -a); }

  // plato: ölü ağaçlar, kayalar, çalılar, otlar
  for (let k = 0; k < 70; k++) { const a = placeRnd() * 6.28, s = .2 + placeRnd() * .55; const [x, z] = polar(a, s); if (!freeSpot(x, z)) continue; const t = placeRnd();
    if (t < .35) place(`nat_DeadTree_${1 + (k % 3)}`, x, z, { size: 6 + placeRnd() * 3, collide: 'trunk' });
    else if (t < .6) place(`nat_Rock_Medium_${1 + (k % 3)}`, x, z, { size: 1.6 + placeRnd() * 2, shrink: .8, sink: .3 });
    else place(`nat_Rock_Medium_${1 + (k % 3)}`, x, z, { size: .8 + placeRnd() * .6, collide: null, sink: .2 }); }
  for (let k = 0; k < 120; k++) { const a = placeRnd() * 6.28, s = .15 + placeRnd() * .65; const [x, z] = polar(a, s); if (roadDist(x, z) < 6) continue; place('nat_Grass_Common_Tall', x, z, { size: .7 + placeRnd() * .5, collide: null }); }

  // sahil: palmiyeler, kum kayaları, sandal
  for (let k = 0; k < 46; k++) { const a = placeRnd() * 6.28; if (cliffMask(a) > .3) continue; const [x, z] = polar(a, .8 + placeRnd() * .12); if (H(x, z) < .25) continue;
    const t = placeRnd(); if (t < .65) place(['isl_palm-detailed-bend', 'isl_palm-detailed-straight', 'isl_palm-bend'][k % 3], x, z, { size: 7 + placeRnd() * 3, collide: 'trunk' });
    else place(['isl_rocks-sand-a', 'isl_rocks-sand-b'][k % 2], x, z, { size: 2 + placeRnd() * 1.5, axis: 'xz', shrink: .7 }); }
  // uçurum kenarı kayaları
  for (let k = 0; k < 30; k++) { const a = placeRnd() * 6.28; if (cliffMask(a) < .7) continue; const [x, z] = polar(a, .9 + placeRnd() * .05); place(['isl_rocks-a', 'isl_rocks-b', 'isl_rocks-c'][k % 3], x, z, { size: 2.5 + placeRnd() * 2.5, axis: 'xz', shrink: .7, sink: .4 }); }
  // iskele (üstünde sürülebilir, ucu denize açılıyor)
  let dockA = 0; for (let a = 0; a < 6.28; a += .05) if (cliffMask(a) < .01) { dockA = a; break; }
  { const dirA = dockA + .9, R = islandR(dirA); const sx = Math.cos(dirA) * R * .95, sz = Math.sin(dirA) * R * .95;
    const len = 26, w = 6, dx = Math.cos(dirA), dz = Math.sin(dirA), cx = sx + dx * len / 2, cz = sz + dz * len / 2, rot = -dirA + Math.PI / 2;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(w, .5, len), mats.wood); deck.position.set(cx, 1.1, cz); deck.rotation.y = rot; deck.castShadow = deck.receiveShadow = true; scene.add(deck);
    for (let k = -2; k <= 2; k++) for (const sd of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.25, .25, 8, 8), mats.woodDark); const o = new THREE.Vector3(sd * (w / 2 - .3), 0, k * len / 5).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot); p.position.set(cx + o.x, -2.6, cz + o.z); p.castShadow = true; scene.add(p); }
    const b = new CANNON.Body({ mass: 0, material: mats.ground }); b.addShape(new CANNON.Box(new CANNON.Vec3(w / 2, .25, len / 2))); b.position.set(cx, 1.1, cz); b.quaternion.setFromEuler(0, rot, 0); world.addBody(b);
    const bx = sx + dx * len + dz * 8, bz = sz + dz * len - dx * 8; place('isl_boat-row-large', bx, bz, { size: 5, axis: 'xz', y: -.3, collide: null });
  }
  // batık gemi sığlıkta
  { const a = dockA + 2.4, R = islandR(a) * 1.07; place('isl_ship-wreck', Math.cos(a) * R, Math.sin(a) * R, { size: 18, axis: 'xz', y: -2.2, rot: a + 1, shrink: .6 }); }
  // gözetleme kulesi uçurumda
  { let ca = 0, best = 0; for (let a = 0; a < 6.28; a += .05) if (cliffMask(a) > best) { best = cliffMask(a); ca = a; } const [x, z] = polar(ca, .86); place('isl_tower-watch', x, z, { size: 10, shrink: .6 }); }
  { const a = 4.1, [x, z] = polar(a, .78); place('env_Chest_Special', x, z, { size: 1.2, collide: null }); }

  // araç başlangıç noktaları halka yolda
  const spawns = []; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + .2, R = islandR(a) * RING; spawns.push({ x: Math.cos(a) * R, z: Math.sin(a) * R, heading: Math.atan2(-Math.sin(a), Math.cos(a)) }); }

  return { water, heights, dynamic, spawns, ramps, update(t, cam) { water.material.uniforms.uTime.value = t; water.material.uniforms.uCam.value.copy(cam); } };
}
