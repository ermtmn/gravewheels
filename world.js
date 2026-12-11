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

export { vnoise };
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

export function buildWorld(scene, world, A, mats, opts = {}) {
  opts = { texSize: 512, grass: 14000, waterSeg: 200, ...opts };
  const heights = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) heights[j * N + i] = H(i * ES - HALFT, j * ES - HALFT);

  // ---- dokular: kodla üretilen, tekrarlanan, keskin dokular ----
  const tex = makeTextures(opts.texSize, opts.photos || {});
  // ---- arazi: her köşeye çimen/kum/kaya/toprak ağırlığı (splat) ----
  const geo = new THREE.PlaneGeometry(TER, TER, N - 1, N - 1); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, splat = new Float32Array(pos.count * 4);
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), z = pos.getZ(k), h = H(x, z); pos.setY(k, h);
    const slope = Math.hypot(H(x + 1, z) - h, H(x, z + 1) - h), a = Math.atan2(z, x), sR = Math.hypot(x, z) / islandR(a);
    let rock = smooth((slope - .45) / .3), sand = Math.max(smooth((sR - .76) / .07) * (1 - cliffMask(a)), smooth((.9 - h) / .7)) * (1 - rock);
    const dirtN = vnoise(x * .06 + 40, z * .06), dirt = smooth((dirtN - .72) / .1) * .85 * (1 - sand) * (1 - rock);
    const grass = Math.max(0, 1 - rock - sand - dirt);
    splat.set([grass, sand, rock, dirt], k * 4);
  }
  geo.setAttribute('splat', new THREE.BufferAttribute(splat, 4));
  geo.computeVertexNormals();
  const tMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .95, metalness: 0 });
  tMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tGrass: { value: tex.grass }, tGrass2: { value: tex.grass2 }, tSand: { value: tex.sand }, tRock: { value: tex.rock }, tDirt: { value: tex.dirt }, tMacro: { value: tex.macro } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 splat; varying vec4 vSplat; varying vec3 vWP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = splat; vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tGrass, tGrass2, tSand, tRock, tDirt, tMacro; varying vec4 vSplat; varying vec3 vWP;')
      .replace('#include <map_fragment>', `
        vec2 tuv = vWP.xz / 3.2;
        vec3 g = texture2D(tGrass, tuv).rgb; vec3 g2 = texture2D(tGrass2, vWP.xz / 11.0).rgb; float gm = smoothstep(.35, .75, texture2D(tMacro, vWP.xz / 60.0).r); g = mix(g, g2, .2 + gm * .35); g *= vec3(.72, .98, .6); float gl = dot(g, vec3(.33)); g = mix(vec3(gl), g, 1.15);
        vec3 s = mix(texture2D(tSand, tuv * .8).rgb, texture2D(tSand, tuv * .19 + .7).rgb, .35);
        vec3 r = texture2D(tRock, vec2(vWP.x + vWP.z, vWP.y * 1.6) / 4.5).rgb;
        vec3 d = texture2D(tDirt, tuv).rgb;
        float sum = vSplat.r + vSplat.g + vSplat.b + vSplat.a + 1e-4;
        vec3 col = (g * vSplat.r + s * vSplat.g + r * vSplat.b + d * vSplat.a) / sum;
        col *= .75 + .5 * texture2D(tMacro, vWP.xz / 90.0).rgb;
        float wet = smoothstep(.25, -.2, vWP.y); col *= 1.0 - wet * .35;
        diffuseColor.rgb *= col;`);
  };
  const terrain = new THREE.Mesh(geo, tMat);
  terrain.receiveShadow = true; scene.add(terrain);
  // dış deniz tabanı
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshStandardMaterial({ color: '#b9a87a', roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -7.2; scene.add(floor);

  // ---- yollar: ayrı şerit modeli (asfalt dokusu metre başına tekrarlanır, çizgiler keskin) ----
  function roadStrip(pts, width, closed) {
    const P = [], UV = [], I = []; let v = 0;
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[closed ? (i + 1) % n : Math.min(i + 1, n - 1)], p0 = pts[closed ? (i - 1 + n) % n : Math.max(i - 1, 0)];
      const dx = b[0] - p0[0], dz = b[1] - p0[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
      if (i > 0) v += Math.hypot(a[0] - pts[i - 1][0], a[1] - pts[i - 1][1]);
      for (const side of [-1, 1]) { const x = a[0] + nx * width / 2 * side, z = a[1] + nz * width / 2 * side; P.push(x, Math.max(H(x, z), H(a[0], a[1])) + .06, z); UV.push(side < 0 ? 0 : 1, v / width); }
    }
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) { const a = i * 2, b = ((i + 1) % n) * 2; I.push(a, a + 1, b, a + 1, b + 1, b); }
    if (closed) { /* son halkada UV dikişini kapat: son noktayı tekrarla */ }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
    return g;
  }
  const roadMat = new THREE.MeshStandardMaterial({ map: tex.road, normalMap: tex.roadN, roughness: .85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const shoulderMat = new THREE.MeshStandardMaterial({ map: tex.gravel, normalMap: tex.gravelN, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const ringPts = []; for (let k = 0; k <= 720; k++) { const a = k / 720 * Math.PI * 2, R = islandR(a) * RING; ringPts.push([Math.cos(a) * R, Math.sin(a) * R]); }
  const crossLines = [];
  for (const [ax, az] of [[1, 0], [0, 1]]) { const R1 = islandR(Math.atan2(az, ax)) * .9, R2 = islandR(Math.atan2(-az, -ax)) * .9, pts = []; for (let t = -R2; t <= R1; t += 1.5) pts.push([ax * t, az * t]); crossLines.push(pts); }
  for (const [pts, closed] of [[ringPts, false], ...crossLines.map(p => [p, false])]) {
    const sh = new THREE.Mesh(roadStrip(pts, 10.5, closed), shoulderMat); sh.receiveShadow = true; scene.add(sh);
    const rd = new THREE.Mesh(roadStrip(pts, 8, closed), roadMat); rd.receiveShadow = true; rd.renderOrder = 1; scene.add(rd);
  }
  // meydan
  { const sq = new THREE.Mesh(new THREE.CircleGeometry(14, 64), new THREE.MeshStandardMaterial({ map: tex.plaza, roughness: .9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); sq.rotation.x = -Math.PI / 2; sq.position.y = H(0, 0) + .09; sq.receiveShadow = true; scene.add(sq); }

  // ---- 3D çimen öbekleri (tek çizim çağrısı, rüzgârda sallanır) ----
  const grassUniforms = { uTime: { value: 0 } };
  {
    const blades = new THREE.BufferGeometry(), P = [], C = [];
    for (let b = 0; b < 5; b++) { const a = b / 5 * Math.PI * 2 + Math.random() * .6, ox = Math.cos(a) * .12, oz = Math.sin(a) * .12, w = .055, hgt = .35 + Math.random() * .3, lean = .12;
      const dx = Math.cos(a + 1.57) * w, dz = Math.sin(a + 1.57) * w;
      P.push(ox - dx, 0, oz - dz, ox + dx, 0, oz + dz, ox + Math.cos(a) * lean, hgt, oz + Math.sin(a) * lean);
      C.push(.18, .32, .1, .18, .32, .1, .55, .75, .3); }
    blades.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); blades.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); blades.computeVertexNormals();
    const gm = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .9 });
    gm.onBeforeCompile = sh => { sh.uniforms.uTime = grassUniforms.uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 ip = instanceMatrix * vec4(0.,0.,0.,1.); float sw = sin(uTime * 1.8 + ip.x * .35 + ip.z * .25) * .09 * position.y; transformed.x += sw; transformed.z += sw * .5;'); };
    const pts = [];
    for (let k = 0; pts.length < opts.grass && k < opts.grass * 6; k++) {
      const a = Math.random() * 6.283, s = Math.sqrt(Math.random()) * .8, R = islandR(a) * s, x = Math.cos(a) * R, z = Math.sin(a) * R, h = H(x, z);
      if (h < 1.2 || roadDist(x, z) < 6 || Math.hypot(x, z) < 15) continue;
      if (Math.hypot(H(x + 1, z) - h, H(x, z + 1) - h) > .35) continue;
      if (vnoise(x * .06 + 40, z * .06) > .7) continue;
      if (vnoise(x * .15 + 9, z * .15) < .35) continue; // öbek öbek dağılım
      pts.push([x, h, z]);
    }
    const im = new THREE.InstancedMesh(blades, gm, pts.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    pts.forEach((p, i) => { const sc = .7 + Math.random() * .8; q.setFromEuler(e.set(0, Math.random() * 6.28, 0)); m4.compose(new THREE.Vector3(...p), q, new THREE.Vector3(sc, sc * (.8 + Math.random() * .5), sc)); im.setMatrixAt(i, m4); });
    im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
  }

  // fizik zemini
  const data = []; for (let i = 0; i < N; i++) { const row = []; for (let j = 0; j < N; j++) row.push(H(i * ES - HALFT, HALFT - j * ES)); data.push(row); }
  const hf = new CANNON.Body({ mass: 0, material: mats.ground }); hf.addShape(new CANNON.Heightfield(data, { elementSize: ES }));
  hf.quaternion.setFromEuler(-Math.PI / 2, 0, 0); hf.position.set(-HALFT, 0, HALFT); world.addBody(hf);

  // ---- deniz: Gerstner dalgaları, derinliğe göre renk, köpük, güneş yansıması ----
  const hTex = new THREE.DataTexture(heights, N, N, THREE.RedFormat, THREE.FloatType); hTex.needsUpdate = true; hTex.magFilter = hTex.minFilter = THREE.LinearFilter;
  const WAVES = `
    vec3 gerstner(vec2 p, float t, out vec3 nrm) {
      vec4 W[4]; W[0] = vec4(1.0, .25, .12, 26.); W[1] = vec4(-.35, 1.0, .09, 17.); W[2] = vec4(.7, -.6, .05, 9.); W[3] = vec4(-.9, -.3, .035, 5.5);
      vec3 o = vec3(0.); vec3 tx = vec3(1., 0., 0.), tz = vec3(0., 0., 1.);
      for (int i = 0; i < 4; i++) { vec2 d = normalize(W[i].xy); float k = 6.2831 / W[i].w, c = sqrt(9.8 / k), a = W[i].z / k * 3.0, f = k * (dot(d, p) - c * t);
        o += vec3(d.x * a * cos(f), a * sin(f), d.y * a * cos(f));
        tx += vec3(-d.x * d.x * W[i].z * sin(f), d.x * W[i].z * cos(f), -d.x * d.y * W[i].z * sin(f));
        tz += vec3(-d.x * d.y * W[i].z * sin(f), d.y * W[i].z * cos(f), -d.y * d.y * W[i].z * sin(f)); }
      nrm = normalize(cross(tz, tx)); return o; }`;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(320, 320, opts.waterSeg, opts.waterSeg).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uH: { value: hTex }, uTer: { value: TER }, uSun: { value: new THREE.Vector3(.45, .8, .35).normalize() }, uCam: { value: new THREE.Vector3() } }]),
    vertexShader: `uniform float uTime, uTer; uniform sampler2D uH; varying vec3 vW; varying vec3 vN; varying float vCrest; varying float vDepth; ${WAVES}
      #include <fog_pars_vertex>
      void main(){ vec4 w = modelMatrix * vec4(position, 1.); vec2 uv = (w.xz + uTer * .5) / uTer;
        float ground = (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) ? -7. : texture2D(uH, uv).r; vDepth = max(0., -ground);
        float damp = smoothstep(0., 2.5, vDepth) * .85 + .15; vec3 n; vec3 g = gerstner(w.xz, uTime, n);
        w.xyz += g * damp; vN = normalize(mix(vec3(0., 1., 0.), n, damp)); vCrest = g.y * damp; vW = w.xyz;
        vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime; uniform vec3 uSun, uCam; varying vec3 vW; varying vec3 vN; varying float vCrest; varying float vDepth;
      #include <fog_pars_fragment>
      float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        float t = uTime; vec2 p = vW.xz;
        vec3 n = normalize(vN + vec3((ns(p * .9 + t * .6) - .5) * .25, 0., (ns(p * .9 - t * .5 + 7.) - .5) * .25));
        vec3 v = normalize(uCam - vW);
        vec3 shallow = vec3(.25, .82, .78), mid = vec3(.05, .55, .68), deep = vec3(.02, .22, .42);
        vec3 col = mix(shallow, mid, smoothstep(.2, 2.4, vDepth)); col = mix(col, deep, smoothstep(2.8, 7., vDepth));
        float fres = pow(1. - max(dot(n, v), 0.), 4.);
        vec3 sky = vec3(.62, .82, .95);
        col = mix(col, sky, fres * .55);
        vec3 hlf = normalize(uSun + v); col += pow(max(dot(n, hlf), 0.), 160.) * 2.2 + pow(max(dot(n, hlf), 0.), 18.) * .12;
        float crestFoam = smoothstep(.22, .45, vCrest) * smoothstep(.35, .7, ns(p * 1.4 + t));
        float shore = smoothstep(.7, .0, vDepth) * (.5 + .5 * sin(vDepth * 12. - t * 2.2 + ns(p * .5) * 4.));
        float foam = clamp(crestFoam + shore * smoothstep(.3, .65, ns(p * 2.2 + t * .4)) * 1.4 + smoothstep(.12, .0, vDepth), 0., 1.);
        col = mix(col, vec3(.97, .99, 1.), foam * .9);
        float alpha = mix(.5, .94, smoothstep(.0, 2.6, vDepth)); alpha = max(alpha, foam * .95);
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  }));
  water.renderOrder = 2; water.frustumCulled = false; scene.add(water);
  const farSea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#0d4f72', roughness: .25, metalness: .1 }));
  farSea.position.y = -.25; scene.add(farSea);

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

  return { water, heights, dynamic, spawns, ramps, update(t, cam) { const u = water.material.uniforms; u.uTime.value = t; u.uCam.value.copy(cam); water.position.set(Math.round(cam.x / 4) * 4, 0, Math.round((cam.z - 20) / 4) * 4); grassUniforms.uTime.value = t; } };
}

// ---------------- kodla üretilen tekrarlanan dokular ----------------
function makeTextures(S = 512, ph = {}) {
  const fromImg = (img, s = S, srgb = true) => { const c = document.createElement('canvas'); c.width = c.height = Math.min(s, img.width); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  const P = 8; // gürültü periyodu (doku kenarları birleşsin diye)
  const hp = (x, y) => { x = ((x % P) + P) % P; y = ((y % P) + P) % P; return hash(x * 7 + 3, y * 13 + 5); };
  const tn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); return lerp(lerp(hp(xi, yi), hp(xi + 1, yi), u), lerp(hp(xi, yi + 1), hp(xi + 1, yi + 1), u), v); };
  // periyodik fbm: her oktavda periyot ölçeğe göre büyüdüğü için kenarlar birleşir
  const tf = (x, y, oct = 4) => { let s = 0, a = .5, f = 1, n = 0; for (let o = 0; o < oct; o++) { const pp = P * f; const xx = x * f, yy = y * f; const xi = Math.floor(xx), yi = Math.floor(yy), xf = xx - xi, yf = yy - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); const h2 = (X, Y) => { X = ((X % pp) + pp) % pp; Y = ((Y % pp) + pp) % pp; return hash(X * 7 + o * 101, Y * 13 + o * 57); }; s += a * lerp(lerp(h2(xi, yi), h2(xi + 1, yi), u), lerp(h2(xi, yi + 1), h2(xi + 1, yi + 1), u), v); n += a; a *= .5; f *= 2; } return s / n; };
  const make = (w, h, fn, after) => canvasTex(w, h, g => { const img = g.createImageData(w, h), d = img.data; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x / w * P, y / h * P, x, y), i = (y * w + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; } g.putImageData(img, 0, 0); after?.(g, w, h); });
  const wrapDraw = (g, w, h, fn) => { for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { g.save(); g.translate(ox, oy); fn(); g.restore(); } };
  const rep = t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  const grass = rep(make(S, S, (x, y) => { const n = tf(x, y), m = tf(x * .5 + 3, y * .5); return [70 + n * 50 + m * 20, 112 + n * 55, 48 + n * 25]; }, (g, w, h) => {
    const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    const pal = ['#5f8f3a', '#6fa043', '#4e7c2f', '#86b350', '#3f6a28', '#9cbf5f'];
    const blades = []; for (let i = 0; i < w * h / 40; i++) blades.push([rnd() * w, rnd() * h, rnd() * 6.28, 3 + rnd() * 8, pal[Math.floor(rnd() * pal.length)], .5 + rnd() * 1.2]);
    wrapDraw(g, w, h, () => { for (const [x, y, a, l, c, lw] of blades) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } });
  }));
  const sand = rep(make(S, S, (x, y) => { const n = tf(x * 2, y * 2, 3), r = Math.sin((y + tf(x, y, 2) * 2.5) * 6.28 * 1.5) * .5 + .5, gr = hash(Math.floor(x * 64), Math.floor(y * 64)); const v = 200 + n * 30 + r * 14 - (gr > .92 ? 40 : 0); return [v + 22, v + 4, v - 48]; }));
  const rock = rep(make(S, S, (x, y) => { const n = tf(x, y, 5), rr = 1 - Math.abs(tf(x * 1.5 + 2, y * 1.5, 4) * 2 - 1); const crack = rr > .93 ? .45 : 1; const v = (95 + n * 80) * crack; return [v, v - 4, v - 12]; }));
  const dirt = rep(make(S, S, (x, y) => { const n = tf(x * 1.5, y * 1.5), p = hash(Math.floor(x * 40), Math.floor(y * 40)); const v = 118 + n * 45 + (p > .95 ? 35 : 0); return [v + 20, v - 2, v - 34]; }));
  const macro = rep(make(256, 256, (x, y) => { const n = tf(x * .7, y * .7, 3); return [110 + n * 60, 120 + n * 55, 110 + n * 40]; }));
  const gravel = rep(make(256, 256, (x, y) => { const n = tf(x * 3, y * 3, 3), p = hash(Math.floor(x * 30), Math.floor(y * 30)); const v = 120 + n * 40 + (p - .5) * 50; return [v + 6, v, v - 10]; }));
  // asfalt: u = yol genişliği (0..1), v = boyunca (1 doku = 8 m)
  const road = ph.road ? canvasTex(1024, 1024, (g, w, h) => { g.drawImage(ph.road, 0, 0, w, h); g.globalAlpha = .9; g.fillStyle = '#e9e9e2'; g.fillRect(w * .045, 0, w * .022, h); g.fillRect(w * .933, 0, w * .022, h); g.fillStyle = '#f0c232'; g.fillRect(w * .492, h * .08, w * .016, h * .42); g.fillRect(w * .492, h * .58, w * .016, h * .34); g.globalAlpha = 1; }) : make(512, 512, (x, y) => { const n = tf(x * 3, y * 3, 3), gr = hash(Math.floor(x * 90), Math.floor(y * 90)); const v = 58 + n * 22 + (gr > .9 ? 26 : gr < .06 ? -14 : 0); return [v, v + 2, v + 6]; }, (g, w, h) => {
    g.fillStyle = '#e9e9e2'; g.fillRect(w * .045, 0, w * .022, h); g.fillRect(w * .933, 0, w * .022, h);
    g.fillStyle = '#f0c232'; g.fillRect(w * .492, h * .08, w * .016, h * .42); g.fillRect(w * .492, h * .58, w * .016, h * .34);
    g.globalAlpha = .18; g.fillStyle = '#000'; for (let i = 0; i < 40; i++) { g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 8 + Math.random() * 30, 4 + Math.random() * 12, Math.random() * 3, 0, 6.28); g.fill(); } g.globalAlpha = 1;
  });
  road.wrapS = THREE.ClampToEdgeWrapping; road.wrapT = THREE.RepeatWrapping; road.anisotropy = 8;
  const plaza = ph.gravel ? rep(canvasTex(1024, 1024, (g, w, h) => { g.drawImage(ph.gravel, 0, 0, w, h); g.strokeStyle = 'rgba(30,28,24,.6)'; g.lineWidth = 4; const st = w / 8; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * st, 0); g.lineTo(i * st, h); g.stroke(); for (let j = 0; j <= 8; j++) { g.beginPath(); g.moveTo(i * st + (j % 2) * st / 2, j * st); g.lineTo(i * st + st + (j % 2) * st / 2, j * st); g.stroke(); } } })) : rep(make(512, 512, (x, y) => { const n = tf(x * 2, y * 2, 3); const v = 150 + n * 40; return [v, v - 6, v - 16]; }, (g, w, h) => { g.strokeStyle = 'rgba(40,36,30,.55)'; g.lineWidth = 3; const st = w / 8; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * st, 0); g.lineTo(i * st, h); g.stroke(); for (let j = 0; j <= 8; j++) { g.beginPath(); g.moveTo(i * st + (j % 2) * st / 2, j * st); g.lineTo(i * st + st + (j % 2) * st / 2, j * st); g.stroke(); } } }));
  plaza.repeat.set(5, 5);
  const P2 = n => ph[n] ? fromImg(ph[n]) : null;
  return { grass: P2('grass') || grass, grass2: P2('grass2') || grass, sand: P2('sand') || sand, rock: P2('rock') || rock, dirt: P2('dirt') || dirt, macro, gravel: P2('gravel') || gravel, road, plaza,
    roadN: ph.road_n ? fromImg(ph.road_n, 1024, false) : null, gravelN: ph.gravel_n ? fromImg(ph.gravel_n, 1024, false) : null };
}
