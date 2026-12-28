// Źródła światła budynków z kupionego generatora (`lz-pz-…`, `ccg-wieza-…`): okna i neony są u nich w teksturze emisji, więc
// `swiatloMiasta.js` nie zobaczy ich w wierzchołkach. Narzędzie tnie ściany na kawałki do 2,5 m, czyta teksturę i zapisuje gotowe źródła do
// `dema/budowa-miasta/swiatloMiastaTekstury.json`. Uruchomić po zmianie modeli generatora albo `MOC` (zdejmowanie bloków BC7 robi Pillow):
//   node scripts/miasto/swiatla-z-tekstur.mjs
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { read } from 'three/addons/libs/ktx-parse.module.js';
import { ZSTDDecoder } from 'three/addons/libs/zstddec.module.js';
import { zrodlaModelu } from '../../src/game/cityBuilder/swiatloMiasta.js';

const KAT = 'dema/budynki-miasta/', TMP = '.tmp/swiatla-z-tekstur/', N = 256, SILA = 0.5;      // SILA_NEONOW z `budynki3D.js`
mkdirSync(TMP, { recursive: true });
const modele = [...readdirSync(KAT + 'lz').filter((n) => /^lz-pz-.*\.glb$/.test(n)).map((n) => ['lz/', n.slice(0, -4)]), ...readdirSync(KAT + 'ccg').filter((n) => /^ccg-wieza-\d\d\.glb$/.test(n)).map((n) => ['ccg/', n.slice(0, -4)])];
const zstd = new ZSTDDecoder(); await zstd.init();
const zadania = modele.map(([k, n]) => {
  const raport = JSON.parse(readFileSync(`${KAT}${k}${n}.json`, 'utf8')), plik = KAT + k + (raport.tekstury?.emisja?.plik ?? `${n}-emisja.jpg`);
  if (!plik.endsWith('.ktx2')) return { n, k, raport, plik };
  const t = read(new Uint8Array(readFileSync(plik))); let l = 0; while (t.pixelWidth >> l > N) l++;
  const w = t.pixelWidth >> l, h = t.pixelHeight >> l, q = t.levels[l], dane = t.supercompressionScheme === 2 ? zstd.decode(q.levelData, q.uncompressedByteLength) : q.levelData;
  const d = Buffer.alloc(148); d.write('DDS ', 0); d.writeUInt32LE(124, 4); d.writeUInt32LE(0x81007, 8); d.writeUInt32LE(h, 12); d.writeUInt32LE(w, 16); d.writeUInt32LE(dane.length, 20);
  d.writeUInt32LE(32, 76); d.writeUInt32LE(4, 80); d.write('DX10', 84); d.writeUInt32LE(0x1000, 108); d.writeUInt32LE(98, 128); d.writeUInt32LE(3, 132); d.writeUInt32LE(1, 140);
  writeFileSync(`${TMP}${n}.dds`, Buffer.concat([d, Buffer.from(dane)]));
  return { n, k, raport, plik: `${TMP}${n}.dds` };
});
execFileSync('python', ['-c', `import sys\nfrom PIL import Image\nfor q in sys.argv[1:]:\n    p, o = q.split('|')\n    open(o, 'wb').write(Image.open(p).convert('RGB').resize((${N}, ${N}), Image.BOX).tobytes())`, ...zadania.map((z) => `${z.plik}|${TMP}${z.n}.rgb`)]);
const lin = Float32Array.from({ length: 256 }, (_, v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });

function trojkaty(plik) {
  const b = readFileSync(plik), dl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + dl)), bin = b.subarray(28 + dl), wezel = j.nodes.find((q) => q.mesh !== undefined);
  if (wezel.matrix || wezel.rotation || wezel.scale || wezel.translation) throw Error(plik + ': węzeł z przekształceniem');
  const p = j.meshes[wezel.mesh].primitives[0];
  const czytaj = (i) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], s = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type], [r, m] = { 5126: ['readFloatLE', 4], 5123: ['readUInt16LE', 2], 5125: ['readUInt32LE', 4], 5122: ['readInt16LE', 2] }[a.componentType];
    const krok = v.byteStride || s * m, od = (v.byteOffset || 0) + (a.byteOffset || 0), sk = a.normalized ? (a.componentType === 5122 ? 1 / 32767 : 1 / 65535) : 1, o = new Float64Array(a.count * s);
    for (let k = 0; k < a.count; k++) for (let c = 0; c < s; c++) o[k * s + c] = bin[r](od + k * krok + c * m) * sk;
    return o;
  };
  return { P: czytaj(p.attributes.POSITION), T: czytaj(p.attributes.TEXCOORD_0), I: czytaj(p.indices) };
}
const wynik = {};
for (const { n, k, raport } of zadania) {
  const E = readFileSync(`${TMP}${n}.rgb`), { P, T, I } = trojkaty(`${KAT}${k}${n}.glb`), pos = [], uv = [], skala = (raport.emisjaSkala ?? 20) * SILA;
  const v = (i) => [P[i * 3], -P[i * 3 + 2], P[i * 3 + 1], T[i * 2], T[i * 2 + 1]], pol = (a, b) => a.map((x, q) => (x + b[q]) / 2), odl = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const tnij = (a, b, c) => {
    const ab = odl(a, b), bc = odl(b, c), ca = odl(c, a), m = Math.max(ab, bc, ca);
    if (m < 2.5) { pos.push(...a.slice(0, 3), ...b.slice(0, 3), ...c.slice(0, 3)); uv.push((a[3] + b[3] + c[3]) / 3, (a[4] + b[4] + c[4]) / 3); return; }
    if (m === ab) { const s = pol(a, b); tnij(a, s, c); tnij(s, b, c); } else if (m === bc) { const s = pol(b, c); tnij(a, b, s); tnij(a, s, c); } else { const s = pol(c, a); tnij(a, b, s); tnij(s, b, c); }
  };
  for (let i = 0; i < I.length; i += 3) tnij(v(I[i]), v(I[i + 1]), v(I[i + 2]));
  const px = (u) => Math.max(0, Math.min(N - 1, Math.floor(u * N)));
  const zrodla = zrodlaModelu({ pos, idx: Uint32Array.from({ length: pos.length / 3 }, (_, i) => i), jasnosc: (i, L) => {
    const o = 3 * (px(uv[(i / 3) * 2 + 1]) * N + px(uv[(i / 3) * 2])); let maks = 0;
    for (let c = 0; c < 3; c++) { L[c] = lin[E[o + c]] * skala; maks = Math.max(maks, L[c]); }
    return maks < 0.02 ? 0 : maks > 0.6 ? 1 : 2;
  } });
  wynik[n] = Array.from(zrodla, (x) => +x.toFixed(3));
  console.log(n, 'źródeł', zrodla.length / 12, 'najmocniejsze', [...zrodla.slice(0, 12)].map((x) => +x.toFixed(1)).join(' '));
}
writeFileSync('dema/budowa-miasta/swiatloMiastaTekstury.json', JSON.stringify(wynik));
rmSync(TMP, { recursive: true });
