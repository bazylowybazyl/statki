// DWORZEC RINGU: wczytanie zestawu `assets/terra-nova/dworzec21/` (robią go `scripts/blender/dworzec21/eksport.py` i `scripts/dworzec21-gry.mjs`)
// i trzech statków pasażerskich z zestawu toru. Wynik bez three: siatka = { pos: Float32 × 3, nor: Int16 × 4 (znorm., czwarta liczba to łuna
// lamp / 4, a w siatkach linii pół szerokości pasa / 8 m), kol: Uint16 × 4 (znorm., RGB liniowe + kod powierzchni), uv?, idx, trojkaty, pudlo }. Jeden format = jeden pipeline na materiał.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// AGENT: adres jako szablon z `import.meta.url` w jednym wyrażeniu: tak rozpoznaje go Vite i pakuje cały katalog do wydania.
const adres = (n) => new URL(`../../../assets/terra-nova/dworzec21/${n}`, import.meta.url), adresStatku = (n) => new URL(`../../../assets/terra-nova/tor21-statki/${n}`, import.meta.url);
async function plik(u) { const r = await fetch(u); if (!r.ok) throw new Error(`dworzec21: ${String(u).split('/').pop()} ${r.status}`); return r; }

function zwarta(a, k, Typ) {
  const n = a.count, zr = a.isInterleavedBufferAttribute ? a.data.array : a.array, skok = a.isInterleavedBufferAttribute ? a.data.stride : a.itemSize, od = a.offset || 0;
  if (skok === k && !od && zr instanceof Typ && zr.length === n * k) return zr;
  const o = new Typ(n * k), ile = Math.min(k, a.itemSize); for (let i = 0; i < n; i++) for (let q = 0; q < ile; q++) o[i * k + q] = zr[i * skok + od + q]; return o;
}
function siatka(g, tablice) {
  const A = g.attributes, pos = zwarta(A.position, 3, Float32Array), nor = zwarta(A.normal, 4, Int16Array), kol = zwarta(A.color, 4, Uint16Array), n = A.position.count, w = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; let uv = A.uv ? zwarta(A.uv, 2, Float32Array) : null;
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { const v = pos[i + k]; if (v < w[k]) w[k] = v; if (v > w[k + 3]) w[k + 3] = v; }
  if (uv && !tablice) { for (let i = 0; i < n; i++) nor[i * 4 + 3] = Math.round(Math.min(1, Math.max(0, uv[i * 2])) * 32767); uv = null; }
  return { pos, nor, kol, uv, idx: g.index.array, n, trojkaty: g.index.count / 3, pudlo: w };
}
async function siatki(u) {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await (await plik(u)).arrayBuffer(), ''), w = {};
  scene.traverse((m) => { if (m.isMesh) { w[m.name] = siatka(m.geometry, m.name === 'tablice'); m.material.dispose(); } }); return w;
}

/** Statki przy molu: część zestawu toru i najniższy punkt kadłuba. */
export const STATKI_DWORCA = Object.freeze(['liniowiec', 'jacht', 'kurier']);

/** → { opis, czesci: Map(id → { id, poziomy: [siatka × 3], szklo, tablice, zegary, drzewa }), drzewa: Float32Array | null }. */
export async function wczytajZestawDworca() {
  await MeshoptDecoder.ready;
  const opis = await (await plik(adres('dworzec21.json'))).json(), czesci = new Map();
  await Promise.all([
    ...Object.entries(opis.czesci).map(async ([id, o]) => { const S = await siatki(adres(o.plik)), p = o.poziomy.map((q) => S[q.siatka]); while (p.length < 3) p.push(null); czesci.set(id, { id, poziomy: p, linie: o.linie0 ? S.linie0 : null, linie2: o.linie2 ? S.linie2 : null, szklo: o.szklo ? S[o.szklo.siatka] : null, tablice: o.tablice ? S[o.tablice.siatka] : null, zegary: o.zegary ?? [], drzewa: o.drzewa ?? null }); }),
    ...STATKI_DWORCA.map(async (n) => { try { const S = await siatki(adresStatku(`statek-${n}.glb`)); czesci.set('statek-' + n, { id: 'statek-' + n, poziomy: [S.poziom0, S.poziom1 ?? S.poziom0, S.poziom2 ?? S.poziom1 ?? S.poziom0], linie: null, linie2: null, szklo: null, tablice: null, zegary: [], drzewa: null }); } catch (e) { console.warn('dworzec21: ' + e.message); } })
  ]);
  const drzewa = await plik(adres('drzewa.bin')).then((r) => r.arrayBuffer()).then((b) => new Float32Array(b)).catch(() => null);
  return { opis, czesci, drzewa };
}
