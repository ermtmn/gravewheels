// Uygulama paketi için www/ klasörünü hazırlar: oyun dosyaları + kütüphaneler ve yazı tipi yerel kopya olarak
// (mağaza uygulaması internetten kod indirmemeli; ilk açılış da daha hızlı olur)
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'www');
const nm = path.join(root, 'node_modules');
const cp = (src, dst) => { fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(src, dst); };
const cpDir = (src, dst, filter = () => true) => { for (const f of fs.readdirSync(src, { withFileTypes: true })) { const s = path.join(src, f.name), d = path.join(dst, f.name); if (f.isDirectory()) cpDir(s, d, filter); else if (filter(s)) cp(s, d); } };

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

// oyun kodu
for (const f of ['game.js', 'sim.js', 'terrain.js', 'world.js', 'data.js', 'lang.js', 'names.js', 'net.js', 'supa.js', 'native.js']) if (fs.existsSync(path.join(root, f))) cp(path.join(root, f), path.join(out, f));
cpDir(path.join(root, 'assets'), path.join(out, 'assets'));
fs.writeFileSync(path.join(out, 'assets.json'), '{}'); // uygulamada modeller yerel klasörden
for (const f of ['logo_wide.png', 'icon_192.png']) cp(path.join(root, 'brand', f), path.join(out, 'brand', f));

// kütüphaneler
cp(path.join(nm, 'three/build/three.module.js'), path.join(out, 'vendor/three/three.module.js'));
for (const f of ['loaders/GLTFLoader.js', 'utils/SkeletonUtils.js', 'utils/BufferGeometryUtils.js', 'libs/meshopt_decoder.module.js']) cp(path.join(nm, 'three/examples/jsm', f), path.join(out, 'vendor/three/addons', f));
cp(path.join(nm, 'cannon-es/dist/cannon-es.js'), path.join(out, 'vendor/cannon-es.js'));
// yazı tipi (Türkçe harfler için latin-ext dahil)
const weights = ['400', '600', '800'];
for (const w of weights) cp(path.join(nm, '@fontsource/rubik', `${w}.css`), path.join(out, `vendor/rubik/${w}.css`));
cpDir(path.join(nm, '@fontsource/rubik/files'), path.join(out, 'vendor/rubik/files'), s => weights.some(w => s.includes(`-${w}-normal`)) && s.endsWith('.woff2'));

// index.html: CDN adreslerini yerel kopyalarla değiştir
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
html = html.replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/@fontsource\/rubik@5\/(\d+)\.css/g, './vendor/rubik/$1.css')
  .replace('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js', './vendor/three/three.module.js')
  .replace('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/', './vendor/three/addons/')
  .replace('https://cdn.jsdelivr.net/npm/cannon-es@0.20.0/dist/cannon-es.js', './vendor/cannon-es.js');
if (/cdn\.jsdelivr\.net/.test(html)) throw new Error('index.html içinde hâlâ CDN adresi var');
fs.writeFileSync(path.join(out, 'index.html'), html);

const size = d => fs.readdirSync(d, { withFileTypes: true }).reduce((s, f) => s + (f.isDirectory() ? size(path.join(d, f.name)) : fs.statSync(path.join(d, f.name)).size), 0);
console.log(`www/ hazır: ${(size(out) / 1048576).toFixed(1)} MB`);
