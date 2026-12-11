// Ada şekli ve yükseklik fonksiyonu — saf matematik, hem tarayıcıda hem sunucuda çalışır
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

export { hash, vnoise, clamp, lerp, smooth };
