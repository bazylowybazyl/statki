// PAKOWANIE MODELI MIASTA do `.tnm` (format i odczyt: `dema/budowa-miasta/paczkaTn.js`).
//
//   node scripts/blender/budowle-miasta/spakuj.mjs <model.glb>[#węzeł] … [do=<katalog>] [raport=<katalog z JSON-ami>] [gra] [prog=<px/m>]
//
// `gra` (albo `gra=<katalog>`) — paczka idzie do `tn2`, a do JSON-a modelu trafia pole `blisko` { plik, trojkaty, wierzcholki, bajty, prog }; `prog` to własny próg modelu
// (budowle osobne biorą wspólny, domy i fabryki stoją gęsto, więc 22).
// Węzeł domyślny to `blisko`. Siatkę zamienia ta sama funkcja co strona (`geometria`), więc klucze tafli, szyby i para wychodzą tak samo.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { MeshoptEncoder } from 'meshoptimizer';
import { KROKI_TNM, MAGIA_TNM, PALETA_TNM } from '../../../dema/budowa-miasta/paczkaTn.js';

const KROK = 0.0005;                                        // pół milimetra: znaki na placu leżą kilka milimetrów nad płytą
const bajty = (a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);

/** Trójkąty części siatki w kolejności dobrej dla karty i kodera. */
function uloz(s) {
  if (!s.length) return s;
  const nr = new Map(), u = [];
  const ix = Uint32Array.from(s, (v) => { let k = nr.get(v); if (k === undefined) { k = u.length; nr.set(v, k); u.push(v); } return k; });
  const [re] = MeshoptEncoder.reorderMesh(ix, true, true), od = new Uint32Array(u.length);
  re.forEach((v, i) => { if (v !== 0xffffffff) od[v] = u[i]; });
  return ix.map((v) => od[v]);
}

/** Tablice karty (`geometria` z `budowleTn.js` rozłożona na tablice, role bez numeru ruchu) → bajty pliku. `ruch` — numer ruchu wierzchołka albo null. */
export async function spakuj({ pos, nor, fl, kol, u1, idx, para = null, opis = {}, ruch = null }) {
  await MeshoptEncoder.ready;
  const nSzyb = opis.szyby ? opis.szyby.ile : 0;
  const czesci = [idx.subarray(0, idx.length - nSzyb), idx.subarray(idx.length - nSzyb), para || new Uint32Array(0)].map(uloz);
  const nowy = new Map(), st = [];
  for (const s of czesci) for (const v of s) if (!nowy.has(v)) { nowy.set(v, st.length); st.push(v); }      // wierzchołki w kolejności użycia, nieużyte odpadają
  const n = st.length, I = Uint32Array.from(czesci.flatMap((s) => Array.from(s, (v) => nowy.get(v))));
  const min = [Infinity, Infinity, Infinity], minMetry = [Infinity, Infinity];
  for (const v of st) { for (let c = 0; c < 3; c++) min[c] = Math.min(min[c], pos[v * 3 + c]); for (let c = 0; c < 2; c++) minMetry[c] = Math.min(minMetry[c], fl[v * 7 + c]); }
  const P = new Uint32Array(n * 3), N = new Float32Array(n * 4), Q = new Uint32Array(n * 2), U = new Uint16Array(n * 2), M = new Uint32Array(n), paleta = new Map(), W = [];
  st.forEach((v, i) => {
    for (let c = 0; c < 3; c++) { P[i * 3 + c] = Math.round((pos[v * 3 + c] - min[c]) / KROK); N[i * 4 + c] = nor[v * 3 + c]; }
    for (let c = 0; c < 2; c++) { Q[i * 2 + c] = Math.round((fl[v * 7 + c] - minMetry[c]) / KROK); U[i * 2 + c] = u1[v * 2 + c]; }
    const w = [fl[v * 7 + 2], fl[v * 7 + 3], fl[v * 7 + 4], fl[v * 7 + 5], fl[v * 7 + 6], kol[v * 4], kol[v * 4 + 1], kol[v * 4 + 2], ruch ? ruch[v] : 0], k = w.join('|');
    let nr = paleta.get(k);
    if (nr === undefined) { nr = paleta.size; paleta.set(k, nr); W.push(...w); }
    M[i] = nr * 256 + kol[v * 4 + 3];
  });
  if (paleta.size >= 1 << 24) throw new Error('paleta modelu nie mieści się w 24 bitach');
  const S = { P: MeshoptEncoder.encodeVertexBuffer(bajty(P), n, KROKI_TNM.P), N: MeshoptEncoder.encodeVertexBuffer(MeshoptEncoder.encodeFilterOct(N, n, KROKI_TNM.N, 12), n, KROKI_TNM.N),
    Q: MeshoptEncoder.encodeVertexBuffer(bajty(Q), n, KROKI_TNM.Q), U: MeshoptEncoder.encodeVertexBuffer(bajty(U), n, KROKI_TNM.U), M: MeshoptEncoder.encodeVertexBuffer(bajty(M), n, KROKI_TNM.M),
    W: bajty(Float32Array.from(W)), I: MeshoptEncoder.encodeIndexBuffer(bajty(I), I.length, 4) };
  const strumienie = {}; let od = 0;
  for (const [k, q] of Object.entries(S)) { strumienie[k] = [od, q.byteLength]; od += q.byteLength; }
  const H = Buffer.from(JSON.stringify({ wierzcholki: n, indeksy: I.length, para: czesci[2].length, min, minMetry, krok: KROK, krokMetry: KROK, paleta: W.length / PALETA_TNM, opis, strumienie }));
  const czolo = Buffer.alloc(8); czolo.writeUInt32BE(MAGIA_TNM, 0); czolo.writeUInt32LE(H.length, 4);
  return Buffer.concat([czolo, H, deflateRawSync(Buffer.concat(Object.values(S).map((q) => Buffer.from(q))), { level: 9 })]);
}

/** Model z przebiegu `proba` nie ma światła otoczenia: czwarta składowa barwy jest wszędzie pełna i z bliska wszystko robi się płaskie i za jasne. */
export const bezSwiatlaOtoczenia = (kol) => { let n = 0; for (let i = 3; i < kol.length; i += 4) if (kol[i] > 253) n++; return n > kol.length / 4 * 0.97; };

/** Model z pliku GLB (`glb` — bajty) → bajty paczki. `raport` — JSON modelu, `doGry` — odmawia modelowi bez światła otoczenia. */
export async function spakujGlb(glb, wezel, raport, doGry = false) {
  globalThis.self ??= globalThis; globalThis.ProgressEvent ??= class {};
  const [{ GLTFLoader }, { geometria }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('../../../dema/budowa-miasta/budowleTn.js')]);
  const g = await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '');
  g.scene.updateMatrixWorld(true);
  let m = null; g.scene.traverse((o) => { if (o.isMesh && o.name === wezel) m = o; });
  if (!m) throw new Error(`brak węzła ${wezel}`);
  const w = geometria(m, null, raport), a = w.geo.attributes, R = m.geometry.getAttribute('_ruch');
  if (doGry && bezSwiatlaOtoczenia(a.color.array)) throw new Error(`${raport.nazwa}: model bez światła otoczenia (przebieg \`proba\`), najpierw przelicz_ao.py`);
  return spakuj({ pos: a.position.array, nor: a.normal.array, fl: a.uv.data.array, kol: a.color.array, u1: a.uv1.array, idx: Uint32Array.from(w.geo.index.array), para: w.para ? Uint32Array.from(w.para.geo.index.array) : null,
    opis: w.geo.userData, ruch: R ? Float32Array.from({ length: R.count }, (_, k) => Math.round(R.getX(k))) : null });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opcja = (k) => process.argv.find((a) => a.startsWith(k + '='))?.slice(k.length + 1), pliki = process.argv.slice(2).filter((a) => !/^(do|raport|prog|gra)=/.test(a) && a !== 'gra');
  const TN2 = 'dema/budynki-miasta/tn2', gra = process.argv.includes('gra') ? TN2 : opcja('gra'), zapisz = (p, t) => { writeFileSync(p + '.nowy', t); renameSync(p + '.nowy', p); };
  let przed = 0, po = 0;
  for (const p of pliki) {
    const [plik, wezel = 'blisko'] = p.split('#'), nazwa = basename(plik, '.glb'), model = nazwa.replace(/-blisko$/, ''), glb = readFileSync(plik);
    const json = [gra ?? opcja('raport'), dirname(plik), TN2].filter(Boolean).map((k) => join(k, model + '.json')).find(existsSync);
    if (!json) throw new Error(`${model}: brak JSON-a modelu`);
    const w = await spakujGlb(glb, wezel, JSON.parse(readFileSync(json, 'utf8')), !!gra), cel = join(gra ?? opcja('do') ?? dirname(plik), nazwa + (wezel === 'blisko' ? '' : '-' + wezel) + '.tnm');
    zapisz(cel, w); przed += glb.length; po += w.length;
    if (gra) {
      const s = readFileSync(json, 'utf8'), J = JSON.parse(s), H = JSON.parse(w.subarray(8, 8 + w.readUInt32LE(4)).toString());
      J.blisko = { plik: basename(cel), trojkaty: (H.indeksy - H.para) / 3, wierzcholki: H.wierzcholki, bajty: w.length, ...(opcja('prog') ? { prog: +opcja('prog') } : {}) };
      const t = JSON.stringify(J, null, /^\{\r?\n /.test(s) ? 1 : 0) + (s.endsWith('\n') ? '\n' : '');
      zapisz(json, s.includes('\r\n') ? t.replaceAll('\n', '\r\n') : t);
    }
    console.log(`PACZKA ${basename(cel)} ${(glb.length / 1e6).toFixed(1)} → ${(w.length / 1e6).toFixed(2)} MB`);
  }
  console.log(`PACZKA razem ${(przed / 1e6).toFixed(0)} → ${(po / 1e6).toFixed(1)} MB`);
}
