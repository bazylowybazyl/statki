// Modele gry (GLB z meshopt, którego Blender nie czyta) → surowe siatki dla sceny projektu ringu.
//   node scripts/blender/ring_tn/dekoduj.mjs <katalog wyjściowy>
// Z każdego pliku bierze wskazane siatki: <nazwa>.json (układ pól) i <nazwa>.bin (float32 pozycje, normalne, barwy z kodem powierzchni, uint32 trójkąty).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';

const TU = dirname(fileURLToPath(import.meta.url)), REPO = resolve(TU, '../../..');
let kat = REPO;
while (!existsSync(join(kat, 'node_modules/meshoptimizer'))) kat = dirname(kat);
const { MeshoptDecoder } = await import(pathToFileURL(join(kat, 'node_modules/meshoptimizer/meshopt_decoder.mjs')).href);
await MeshoptDecoder.ready;
const WY = resolve(process.argv[2] ?? '.tmp/ring-wyglad/blender/dane');
mkdirSync(WY, { recursive: true });

const TN = 'assets/terra-nova/';
const PLIKI = {
  'baszta-rog': [TN + 'wieze21/baszta-rog.glb'], 'kula-wielka': [TN + 'wieze21/kula-wielka.glb'], 'jarzmo-wielkie': [TN + 'wieze21/jarzmo-wielkie.glb'],
  'kula-srednia': [TN + 'wieze21/kula-srednia.glb'], 'dzialko': [TN + 'wieze21/dzialko.glb'], 'baszta-mur': [TN + 'wieze21/baszta-mur.glb'], 'jarzmo-srednie': [TN + 'wieze21/jarzmo-srednie.glb'],
  'pas-szeroki': [TN + 'wieze21/pas-szeroki.glb'], 'pas-waski': [TN + 'wieze21/pas-waski.glb'], 'rama': [TN + 'wieze21/rama.glb'], 'gzyms': [TN + 'wieze21/gzyms.glb'], 'spod-szeroki': [TN + 'wieze21/spod-szeroki.glb'],
  'keja-gladka': [TN + 'lewa21/keja-gladka.glb'], 'keja-rozdzielnia': [TN + 'lewa21/keja-rozdzielnia.glb'], 'hala': [TN + 'lewa21/hala.glb'], 'parking-m': [TN + 'lewa21/parking-m.glb'],
  'szyna': [TN + 'tor21/wiraz-szyna.glb'], 'kil': [TN + 'tor21/wiraz-kil.glb'], 'platforma-atlas': [TN + 'tor21/platforma-atlas.glb'], 'platforma-aquila': [TN + 'tor21/platforma-aquila.glb'],
  'atlas': ['assets/ships3d/atlas_pelny.glb'], 'aquila': ['assets/statki-szkielet/supercapital-tn/supercapital-tn-plyty.glb'], 'fregata': ['assets/ships3d/fregata-tn_pelny.glb'], 'niszczyciel': ['assets/ships3d/niszczyciel-tn_pelny.glb'],
};
const TYPY = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const ILE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const MAKS = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };

function macierz(q) {
  if (q.matrix) return q.matrix;
  const [x, y, z, w] = q.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = q.scale ?? [1, 1, 1], [a, b, c] = q.translation ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, a, b, c, 1];
}
const razy = (A, B) => { const C = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += A[k * 4 + j] * B[i * 4 + k]; C.push(s); } return C; };

function wczytaj(plik) {
  const b = readFileSync(join(REPO, plik)), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString('utf8')), bin = b.subarray(28 + n);
  const widoki = (j.bufferViews ?? []).map(v => {
    const e = v.extensions?.EXT_meshopt_compression;
    if (!e) return { d: new Uint8Array(bin.buffer.slice(bin.byteOffset + (v.byteOffset ?? 0), bin.byteOffset + (v.byteOffset ?? 0) + v.byteLength)), krok: v.byteStride };
    const d = new Uint8Array(e.count * e.byteStride);
    MeshoptDecoder.decodeGltfBuffer(d, e.count, e.byteStride, new Uint8Array(bin.buffer, bin.byteOffset + (e.byteOffset ?? 0), e.byteLength), e.mode, e.filter);
    return { d, krok: e.byteStride };
  });
  function pole(nr) {
    const a = j.accessors[nr], v = widoki[a.bufferView], T = TYPY[a.componentType], ile = ILE[a.type], krok = v.krok || ile * T.BYTES_PER_ELEMENT, wy = new Float64Array(a.count * ile), dv = new DataView(v.d.buffer, v.d.byteOffset);
    const czyt = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType], dziel = a.normalized ? MAKS[a.componentType] : 1;
    for (let i = 0; i < a.count; i++) for (let k = 0; k < ile; k++) wy[i * ile + k] = dv[czyt]((a.byteOffset ?? 0) + i * krok + k * T.BYTES_PER_ELEMENT, true) / dziel;
    return { d: wy, ile, n: a.count };
  }
  return { j, pole };
}

for (const [nazwa, [plik]] of Object.entries(PLIKI)) {
  const { j, pole } = wczytaj(plik), P = [], N = [], C = [], I = [], M = [], mats = (j.materials ?? []).map(m => ({ nazwa: m.name, barwa: m.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1, 1], metal: m.pbrMetallicRoughness?.metallicFactor ?? 1, szorst: m.pbrMetallicRoughness?.roughnessFactor ?? 1, emisja: (m.emissiveFactor ?? [0, 0, 0]).map(x => x * (m.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1)) }));
  const chce = w => plik.startsWith(TN) ? w.name === 'poziom0' || w.name === 'linie0' : true;
  function wezel(nr, A) {
    const q = j.nodes[nr], B = razy(A, macierz(q));
    if (q.mesh !== undefined && chce(q)) for (const p of j.meshes[q.mesh].primitives) {
      const od = P.length / 3, a = pole(p.attributes.POSITION), no = p.attributes.NORMAL !== undefined ? pole(p.attributes.NORMAL) : null, c = p.attributes.COLOR_0 !== undefined ? pole(p.attributes.COLOR_0) : null;
      for (let i = 0; i < a.n; i++) {
        const [x, y, z] = [a.d[3 * i], a.d[3 * i + 1], a.d[3 * i + 2]];
        P.push(B[0] * x + B[4] * y + B[8] * z + B[12], B[1] * x + B[5] * y + B[9] * z + B[13], B[2] * x + B[6] * y + B[10] * z + B[14]);
        if (no) { const [u, v, w] = [no.d[3 * i], no.d[3 * i + 1], no.d[3 * i + 2]]; N.push(B[0] * u + B[4] * v + B[8] * w, B[1] * u + B[5] * v + B[9] * w, B[2] * u + B[6] * v + B[10] * w); } else N.push(0, 0, 1);
        if (c) C.push(c.d[c.ile * i], c.d[c.ile * i + 1], c.d[c.ile * i + 2], c.ile > 3 ? c.d[c.ile * i + 3] : 1); else C.push(1, 1, 1, 1);
      }
      const ix = p.indices !== undefined ? pole(p.indices).d : Float64Array.from({ length: a.n }, (_, i) => i);
      for (const i of ix) I.push(od + i);
      for (let i = 0; i < ix.length / 3; i++) M.push(p.material ?? 0);
    }
    for (const d of q.children ?? []) wezel(d, B);
  }
  const J = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const nr of j.scenes?.[j.scene ?? 0]?.nodes ?? j.nodes.map((_, i) => i)) wezel(nr, J);
  const czesci = [new Float32Array(P), new Float32Array(N), new Float32Array(C), new Uint32Array(I), new Uint32Array(M)];
  writeFileSync(join(WY, nazwa + '.bin'), Buffer.concat(czesci.map(q => Buffer.from(q.buffer))));
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); }
  writeFileSync(join(WY, nazwa + '.json'), JSON.stringify({ plik, tn: plik.startsWith(TN), n: P.length / 3, t: I.length / 3, lo, hi, materialy: mats }));
  console.log(nazwa.padEnd(18), basename(plik), P.length / 3, I.length / 3, lo.map(x => x.toFixed(0)).join(','), hi.map(x => x.toFixed(0)).join(','));
}
