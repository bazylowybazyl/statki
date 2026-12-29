// Modele gry (GLB z meshopt, którego Blender nie czyta) → surowe siatki dla scen stoczni wojskowej. Format jak w `ring_tn/dekoduj.mjs`, dodatkowo zakresy obiektów.
//   node scripts/blender/stocznia_wojskowa/dekoduj.mjs [katalog wyjściowy]
// Okręty bierze z folderu gry (rodzina Aquili leży tam bez commita), resztę z tego samego miejsca, żeby zestaw był spójny.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TU = dirname(fileURLToPath(import.meta.url));
const GRA = dirname(execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: TU, encoding: 'utf8' }).trim());      // główny folder repozytorium, także z worktree
const { MeshoptDecoder } = await import(pathToFileURL(join(GRA, 'node_modules/meshoptimizer/meshopt_decoder.mjs')).href);
await MeshoptDecoder.ready;
const WY = resolve(process.argv[2] ?? join(GRA, '.tmp/stocznia-wojskowa/dane'));
mkdirSync(WY, { recursive: true });

const S = 'assets/statki-szkielet/', TN = 'assets/terra-nova/', W3 = 'assets/weapons3d/';
const PLIKI = {
  velox: S + 'fregata-tn-aquila/fregata-tn-aquila-plyty.glb', niszczyciel: S + 'niszczyciel-tn-aquila/niszczyciel-tn-aquila-plyty.glb', pancernik: S + 'pancernik-tn-aquila/pancernik-tn-aquila-plyty.glb',
  aquila: S + 'supercapital-tn/supercapital-tn-plyty.glb', augusta: S + 'augusta-tn/augusta-tn-plyty.glb',
  tnGlowna: W3 + 'tnGlowna.glb', tnBateria: W3 + 'tnBateria.glb', tnDzialko: W3 + 'tnDzialko.glb',
  'baszta-rog': TN + 'wieze21/baszta-rog.glb', 'kula-wielka': TN + 'wieze21/kula-wielka.glb', 'jarzmo-wielkie': TN + 'wieze21/jarzmo-wielkie.glb', 'kula-srednia': TN + 'wieze21/kula-srednia.glb', dzialko: TN + 'wieze21/dzialko.glb',
  'pas-szeroki': TN + 'wieze21/pas-szeroki.glb', rama: TN + 'wieze21/rama.glb', gzyms: TN + 'wieze21/gzyms.glb',
  hala: TN + 'lewa21/hala.glb', 'hala-czolo': TN + 'lewa21/hala-czolo.glb', 'parking-m': TN + 'lewa21/parking-m.glb', 'statek-38': TN + 'lewa21/statek-38.glb', 'statek-62': TN + 'lewa21/statek-62.glb', 'statek-96': TN + 'lewa21/statek-96.glb', 'statek-150': TN + 'lewa21/statek-150.glb', 'statek-220': TN + 'lewa21/statek-220.glb',
  szyna: TN + 'tor21/wiraz-szyna.glb', kil: TN + 'tor21/wiraz-kil.glb', 'platforma-fregata': TN + 'tor21/platforma-fregata.glb',
  dok21: TN + 'dok21/dok21.glb'
};
const TYPY = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const CZYT = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' };
const ILE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, MAKS = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
const razy = (A, B) => { const C = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += A[k * 4 + j] * B[i * 4 + k]; C.push(s); } return C; };
function macierz(q) {
  if (q.matrix) return q.matrix;
  const [x, y, z, w] = q.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = q.scale ?? [1, 1, 1], [a, b, c] = q.translation ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, a, b, c, 1];
}
function wczytaj(plik) {
  const b = readFileSync(join(GRA, plik)), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString('utf8')), bin = b.subarray(28 + n);
  const widoki = (j.bufferViews ?? []).map(v => {
    const e = v.extensions?.EXT_meshopt_compression ?? v.extensions?.KHR_meshopt_compression;
    if (!e) return { d: new Uint8Array(bin.buffer.slice(bin.byteOffset + (v.byteOffset ?? 0), bin.byteOffset + (v.byteOffset ?? 0) + v.byteLength)), krok: v.byteStride };
    const d = new Uint8Array(e.count * e.byteStride);
    MeshoptDecoder.decodeGltfBuffer(d, e.count, e.byteStride, new Uint8Array(bin.buffer, bin.byteOffset + (e.byteOffset ?? 0), e.byteLength), e.mode, e.filter);
    return { d, krok: e.byteStride };
  });
  const pole = nr => {
    const a = j.accessors[nr], v = widoki[a.bufferView], T = TYPY[a.componentType], ile = ILE[a.type], krok = v.krok || ile * T.BYTES_PER_ELEMENT, wy = new Float64Array(a.count * ile), dv = new DataView(v.d.buffer, v.d.byteOffset), f = CZYT[a.componentType], dziel = a.normalized ? MAKS[a.componentType] : 1;
    for (let i = 0; i < a.count; i++) for (let k = 0; k < ile; k++) wy[i * ile + k] = dv[f]((a.byteOffset ?? 0) + i * krok + k * T.BYTES_PER_ELEMENT, true) / dziel;
    return { d: wy, ile, n: a.count };
  };
  return { j, pole };
}
function zapisz(nazwa, plik, q) {
  const czesci = [new Float32Array(q.P), new Float32Array(q.N), new Float32Array(q.C), new Uint32Array(q.I), new Uint32Array(q.M)], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  writeFileSync(join(WY, nazwa + '.bin'), Buffer.concat(czesci.map(a => Buffer.from(a.buffer))));
  for (let i = 0; i < q.P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], q.P[i]); hi[i % 3] = Math.max(hi[i % 3], q.P[i]); }
  writeFileSync(join(WY, nazwa + '.json'), JSON.stringify({ plik, n: q.P.length / 3, t: q.I.length / 3, lo, hi, materialy: q.mats, obiekty: q.ob }));
  console.log(nazwa.padEnd(18), basename(plik), q.P.length / 3, q.I.length / 3, lo.map(x => x.toFixed(1)).join(','), hi.map(x => x.toFixed(1)).join(','), q.ob.length);
}
for (const [nazwa, plik] of Object.entries(PLIKI)) {
  const { j, pole } = wczytaj(plik), q = { P: [], N: [], C: [], I: [], M: [], ob: [] };
  q.mats = (j.materials ?? []).map(m => ({ nazwa: m.name, barwa: m.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1, 1], metal: m.pbrMetallicRoughness?.metallicFactor ?? 1, szorst: m.pbrMetallicRoughness?.roughnessFactor ?? 1, emisja: (m.emissiveFactor ?? [0, 0, 0]).map(x => x * (m.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1)) }));
  const poziomy = plik.startsWith(TN) && !plik.includes('dok21'), chce = w => !poziomy || w.name === 'poziom0' || w.name === 'linie0';
  function wezel(nr, A) {
    const w = j.nodes[nr], B = razy(A, macierz(w));
    if (w.mesh !== undefined && chce(w)) {
      const od = q.I.length / 3;
      for (const p of j.meshes[w.mesh].primitives) {
        const v0 = q.P.length / 3, a = pole(p.attributes.POSITION), no = p.attributes.NORMAL !== undefined ? pole(p.attributes.NORMAL) : null, c = p.attributes.COLOR_0 !== undefined ? pole(p.attributes.COLOR_0) : null;
        for (let i = 0; i < a.n; i++) {
          const x = a.d[3 * i], y = a.d[3 * i + 1], z = a.d[3 * i + 2]; q.P.push(B[0] * x + B[4] * y + B[8] * z + B[12], B[1] * x + B[5] * y + B[9] * z + B[13], B[2] * x + B[6] * y + B[10] * z + B[14]);
          if (no) { const u = no.d[3 * i], e = no.d[3 * i + 1], f = no.d[3 * i + 2]; q.N.push(B[0] * u + B[4] * e + B[8] * f, B[1] * u + B[5] * e + B[9] * f, B[2] * u + B[6] * e + B[10] * f); } else q.N.push(0, 0, 1);
          if (c) q.C.push(c.d[c.ile * i], c.d[c.ile * i + 1], c.d[c.ile * i + 2], c.ile > 3 ? c.d[c.ile * i + 3] : 1); else q.C.push(1, 1, 1, 1);
        }
        const ix = p.indices !== undefined ? pole(p.indices).d : Float64Array.from({ length: a.n }, (_, i) => i);
        for (const i of ix) q.I.push(v0 + i);
        for (let i = 0; i < ix.length / 3; i++) q.M.push(p.material ?? 0);
      }
      q.ob.push([w.name ?? j.meshes[w.mesh].name ?? '', od, q.I.length / 3 - od]);
    }
    for (const d of w.children ?? []) wezel(d, B);
  }
  const J = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const nr of j.scenes?.[j.scene ?? 0]?.nodes ?? j.nodes.map((_, i) => i)) wezel(nr, J);
  zapisz(nazwa, plik, q);
}
{
  // myśliwiec: +X dziób, +Y lewa, +Z góra, metry gry; barwa z tonu części
  const { parseFighterModel } = await import(pathToFileURL(join(GRA, 'src/3d/fighters/fighterModels.js')).href);
  const f = parseFighterModel(readFileSync(join(GRA, 'assets/fighters3d/fighter.bin'))), n = f.position.length / 3, C = [];
  for (let i = 0; i < n; i++) C.push(f.tone[i], f.tone[i], f.tone[i], f.part[i]);
  console.log('myśliwiec: promień', f.radius, 'części', [...new Set(f.part)].join(','));
  zapisz('mysliwiec', 'assets/fighters3d/fighter.bin', { P: Array.from(f.position), N: Array.from(f.normal), C, I: Array.from({ length: n }, (_, i) => i), M: new Array(n / 3).fill(0), ob: [], mats: [{ nazwa: 'mysliwiec', barwa: [1, 1, 1, 1], metal: .4, szorst: .4, emisja: [0, 0, 0] }] });
}
