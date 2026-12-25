// ZESTAW LEWEJ STRONY: wczytanie `assets/terra-nova/lewa21/` (robią go generatory z `scripts/blender/lewa21/` i `scripts/lewa21-gry.mjs`, tam jest opis plików) oraz
// gotowych statków z zestawu toru. Elementy muru leżą obok wież, w `assets/terra-nova/wieze21/burta.json`, w tym samym formacie.
//
// Wynik bez three: siatka = { pos: Float32 × 3, nor: Int16 × 4 (znorm., czwarta liczba to łuna lamp / 4, a w siatkach linii pół szerokości pasa / 8 m), kol: Uint16 × 4
// (znorm., RGB liniowe + kod powierzchni), uv?, idx, n, trojkaty, pudlo }. Okręgi łóż niosą w czerwonym kanale numer łoża w module (/ 65535). Brak katalogu nie
// psuje gry: zostaje sam pokład.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { STATKI_LEWA } from '../../game/ringStocznia/lewa21.js';

// AGENT: adres jako szablon z `import.meta.url` w jednym wyrażeniu: tak rozpoznaje go Vite i pakuje cały katalog do wydania.
const adres = (n) => new URL(`../../../assets/terra-nova/lewa21/${n}`, import.meta.url), adresStatku = (n) => new URL(`../../../assets/terra-nova/tor21-statki/${n}`, import.meta.url);
const adresMuru = (n) => new URL(`../../../assets/terra-nova/wieze21/${n}`, import.meta.url);
async function plik(u) { const r = await fetch(u); if (!r.ok) throw new Error(`lewa21: ${String(u).split('/').pop()} ${r.status}`); return r; }

function zwarta(a, k, Typ) {
  const n = a.count, zr = a.isInterleavedBufferAttribute ? a.data.array : a.array, skok = a.isInterleavedBufferAttribute ? a.data.stride : a.itemSize, od = a.offset || 0;
  if (skok === k && !od && zr instanceof Typ && zr.length === n * k) return zr;
  const o = new Typ(n * k), ile = Math.min(k, a.itemSize); for (let i = 0; i < n; i++) for (let q = 0; q < ile; q++) o[i * k + q] = zr[i * skok + od + q]; return o;
}
/** Geometria glTF → siatka zestawu. Łuna bywa w `uv.x` (natężenie / 4), jak w zestawie dworców. */
export function siatkaZGeometrii(g, zostawUv = false) {
  const A = g.attributes, pos = zwarta(A.position, 3, Float32Array), nor = zwarta(A.normal, 4, Int16Array), kol = zwarta(A.color, 4, Uint16Array), n = A.position.count, w = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; let uv = A.uv ? zwarta(A.uv, 2, Float32Array) : null;
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { const v = pos[i + k]; if (v < w[k]) w[k] = v; if (v > w[k + 3]) w[k + 3] = v; }
  if (uv && !zostawUv) { for (let i = 0; i < n; i++) nor[i * 4 + 3] = Math.round(Math.min(1, Math.max(0, uv[i * 2])) * 32767); uv = null; }
  return { pos, nor, kol, uv, idx: g.index.array, n, trojkaty: g.index.count / 3, pudlo: w };
}
async function siatki(u) {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await (await plik(u)).arrayBuffer(), ''), w = {};
  scene.traverse((m) => { if (m.isMesh) { w[m.name] = m.name.startsWith('kregi') ? numerDoBarwy(siatkaZGeometrii(m.geometry, true)) : siatkaZGeometrii(m.geometry, /ekran/.test(m.name)); m.material.dispose(); } }); return w;
}
/** Okręgi łóż: U = pół szerokości / 8 m, V = numer łoża w module. Numer jedzie dalej w barwie, bo tę i tak daje stan łoża. */
function numerDoBarwy(g) { for (let i = 0; i < g.n; i++) { g.nor[4 * i + 3] = Math.round(Math.min(1, g.uv[2 * i]) * 32767); g.kol[4 * i] = Math.round(g.uv[2 * i + 1]); } g.uv = null; return g; }
/** Wpis `{ siatka }` → siatka pliku; bez nazwy bierze domyślną albo jedyną. */
function wybierz(zbior, wpis, domyslna, id) {
  const nazwa = (typeof wpis === 'string' ? wpis : wpis.siatka) ?? domyslna, g = zbior?.[nazwa] ?? (zbior && Object.keys(zbior).length === 1 ? Object.values(zbior)[0] : null);
  if (!g) throw new Error(`lewa21: w ${id} nie ma siatki ${nazwa}`); return g;
}
/** Trzy poziomy z listy wpisów (`nr` albo kolejność); brakujący bierze sąsiedni. */
function trzyPoziomy(zbiory, wpisy, id) {
  const p = [null, null, null]; wpisy.forEach((w, i) => { p[w.nr ?? i] = wybierz(zbiory.get(w.plik), w, 'poziom' + (w.nr ?? i), id); });
  p[1] ??= p[2] ?? p[0]; p[0] ??= p[1]; p[2] ??= p[1]; return p;
}
/** Siatki dodatkowe na poziomach 0…2: linie światła, okręgi łóż, lampa masztu. */
const naPoziomach = (zbior, wpisy, nazwa, id) => { const p = [null, null, null]; (wpisy ?? []).forEach((w, i) => { p[w.poziom ?? i] = wybierz(zbior, w, nazwa + (w.poziom ?? i), id); }); return p; };

/** Moduły jednego opisu (`lewa21.json`, `burta.json`): → Map(id → moduł z odmianami). */
async function wczytajModuly(opis, adresPliku) {
  const S = new Map(), nazwy = new Set(), moduly = new Map(), wpisy = Object.entries(opis.moduly ?? {}).flatMap(([id, o]) => [[id, o], ...Object.entries(o.odmiany ?? {}).map(([nr, q]) => [id + '~' + nr, q])]);
  for (const [, o] of wpisy) for (const w of o.poziomy) nazwy.add(w.plik ?? o.plik);
  await Promise.all([...nazwy].map(async (n) => { S.set(n, await siatki(adresPliku(n))); }));
  for (const [klucz, o] of wpisy) {
    const [id, odm] = klucz.split('~'), zbior = S.get(o.plik ?? o.poziomy[0].plik), m = { id: klucz, dl: o.dl, poziomy: trzyPoziomy(S, o.poziomy, klucz), linie: naPoziomach(zbior, o.linie, 'linie', klucz), kregi: naPoziomach(zbior, o.kregi, 'kregi', klucz), lampa: naPoziomach(zbior, o.lampa, 'lampa', klucz),
      szyby: o.szyby ? { siatka: wybierz(zbior, o.szyby, 'szklo0', klucz), poziomy: o.szyby.poziomy ?? [0] } : null, ekrany: o.ekrany ? { siatka: wybierz(zbior, o.ekrany, 'ekrany', klucz), lista: o.ekrany.lista ?? [] } : null, drzewa: o.drzewa ?? null, odmiany: new Map() };
    if (odm === undefined) moduly.set(id, m); else moduly.get(id).odmiany.set(+odm, m);
  }
  return moduly;
}
/** → { opis, moduly: Map(id → { id, dl, poziomy, linie, kregi, lampa: [siatka × 3], szyby, ekrany, drzewa, odmiany: Map(nr → to samo) }), statki: Map(id → { id, dl, szer, poziomy }), drzewa: Float32Array | null }. */
export async function wczytajZestawLewej() {
  await MeshoptDecoder.ready; const opis = await (await plik(adres('lewa21.json'))).json(), S = new Map(), statki = new Map(), nazwy = new Set(Object.values(opis.statki ?? {}).flatMap((o) => o.poziomy.map((w) => w.plik ?? o.plik)));
  // bez zestawu muru zostaje sam kształt kadłuba z liniami światła
  const [moduly, mur] = await Promise.all([wczytajModuly(opis, adres), plik(adresMuru('burta.json')).then((r) => r.json()).then((q) => wczytajModuly(q, adresMuru)).catch((e) => { console.warn('lewa21: mur bez elementów, ' + e.message); return new Map(); }), ...[...nazwy].map(async (n) => { S.set(n, await siatki(adres(n))); })]);
  for (const [id, m] of mur) moduly.set(id, m);
  const drzewa = await plik(adres('drzewa.bin')).then((r) => r.arrayBuffer()).then((b) => (b.byteLength ? new Float32Array(b) : null)).catch(() => null);
  for (const [id, o] of Object.entries(opis.statki ?? {})) statki.set(id, { id, dl: o.dl, szer: o.szer, poziomy: trzyPoziomy(S, o.poziomy.map((w) => ({ plik: o.plik, ...w })), id) });
  await Promise.all(STATKI_LEWA.filter((s) => s.gotowy).map(async (s) => { try { const q = await siatki(adresStatku(`statek-${s.id}.glb`)); statki.set(s.id, { id: s.id, dl: s.dl, szer: s.szer, poziomy: [q.poziom0, q.poziom1 ?? q.poziom0, q.poziom2 ?? q.poziom1 ?? q.poziom0] }); } catch (e) { console.warn('lewa21: ' + e.message); } }));
  return { opis, moduly, statki, drzewa };
}
