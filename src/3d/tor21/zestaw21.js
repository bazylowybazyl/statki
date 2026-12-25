// ZESTAW TORU SZYBKIEGO RUCHU: wczytanie `assets/terra-nova/tor21/` (pliki robi `scripts/tor21-gry.mjs`) i statków z pasów
// bocznych (`assets/terra-nova/tor21-statki/`, `scripts/tor21-statki.mjs`). Umowa: docs/nowa-gra/KONTRAKT-tor-w-grze.md.
//
// Wynik jest bez three: każda siatka to { pos: Float32 × 3, nor: Int16 × 4 (znorm.), kol: Uint16 × 4 (znorm., RGB liniowe +
// kod powierzchni), uv?, idx, n, trojkaty, pudlo }. Jeden format wszystkich części = jeden pipeline na materiał.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { STATKI_WIELKIE } from '../../game/tor21/trasa21.js';

// AGENT: adres pliku jako szablon z `import.meta.url` w jednym wyrażeniu: tak rozpoznaje go Vite i pakuje cały katalog do wydania.
const adresToru = (nazwa) => new URL(`../../../assets/terra-nova/tor21/${nazwa}`, import.meta.url);
const adresStatkow = (nazwa) => new URL(`../../../assets/terra-nova/tor21-statki/${nazwa}`, import.meta.url);

/** Plik zestawu. W testach `fetch` podstawia odczyt z dysku. */
async function plik(nazwa, adres) {
  const r = await fetch(adres(nazwa));
  if (!r.ok) throw new Error(`tor21: ${nazwa} ${r.status}`);
  return r;
}

/** Atrybut glTF → zwarta tablica `k` liczb na wierzchołek (meshopt daje normalną ze skokiem 8 bajtów). */
function zwarta(a, k, Typ, dopelnij = 0) {
  const n = a.count, zr = a.isInterleavedBufferAttribute ? a.data.array : a.array, skok = a.isInterleavedBufferAttribute ? a.data.stride : a.itemSize, od = a.offset || 0;
  if (skok === k && !od && zr instanceof Typ && zr.length === n * k) return zr;
  const o = new Typ(n * k), ile = Math.min(k, a.itemSize);
  for (let i = 0; i < n; i++) { for (let q = 0; q < ile; q++) o[i * k + q] = zr[i * skok + od + q]; for (let q = ile; q < k; q++) o[i * k + q] = dopelnij; }
  return o;
}

export function pudloSiatki(pos) {
  const w = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { const v = pos[i + k]; if (v < w[k]) w[k] = v; if (v > w[k + 3]) w[k + 3] = v; }
  return w;
}

function siatka(g) {
  const A = g.attributes, pos = zwarta(A.position, 3, Float32Array);
  return { pos, nor: zwarta(A.normal, 4, Int16Array), kol: zwarta(A.color, 4, Uint16Array), uv: A.uv ? zwarta(A.uv, 2, Float32Array) : null,
    idx: g.index.array, n: A.position.count, trojkaty: g.index.count / 3, pudlo: pudloSiatki(pos) };
}

async function siatkiPliku(nazwa, adres) {
  const ladowarka = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), { scene } = await ladowarka.parseAsync(await (await plik(nazwa, adres)).arrayBuffer(), ''), wyn = {};
  scene.traverse((m) => { if (m.isMesh) { wyn[m.name] = siatka(m.geometry); m.material.dispose(); } });
  return wyn;
}

/** Zejście z miasta A: uproszczone poziomy całego przęsła wozi jego konstrukcja, pozostałe części mają tylko pełny. */
const PUSTA = Object.freeze({ pos: new Float32Array(0), nor: new Int16Array(0), kol: new Uint16Array(0), uv: null, idx: new Uint16Array(0), n: 0, trojkaty: 0, pudlo: [0, 0, 0, 0, 0, 0] });

function czesc(id, o, S) {
  const biore = (q) => { const g = S[q.siatka]; if (!g) throw new Error(`tor21: w ${id} nie ma siatki ${q.siatka}`); return g; };
  return { id, rodzaj: o.rodzaj, modul: o.modul, odmiana: o.odmiana, dlugosc: o.dlugosc, polowa: o.polowa, podzialka: o.podzialka, lampy: o.lampy ?? [],
    poziomy: o.poziomy.length > 1 ? o.poziomy.map(biore) : [biore(o.poziomy[0]), PUSTA, PUSTA], szklo: o.szklo ? biore(o.szklo[0]) : null, fala: o.fala ? biore(o.fala) : null, para: o.para ? biore(o.para) : null,
    ekrany: (o.ekrany ?? []).map((e) => ({ strona: e.strona, u: e.u, nazwa: e.nazwa, siatka: biore(e) })), czolo: o.czolo ?? null, bloki: o.bloki ?? null };
}

/** Łuna wypieczona w czole miasta (`uv.x`, natężenie / 4) idzie do czwartej składowej normalnej: ten sam układ atrybutów, ten sam pipeline. */
function lunaDoNormalnej(c) {
  for (const g of new Set(c.poziomy)) if (g.uv) { for (let i = 0; i < g.n; i++) g.nor[i * 4 + 3] = Math.round(Math.min(1, Math.max(0, g.uv[i * 2])) * 32767); g.uv = null; }
  return c;
}

/** Nowe części mają wypieczoną łunę zapisaną tak samo jak czoła miast. Platformy na wymiar wczytuje się tylko dla okrętu, który na nich jedzie. */
const NA_WYMIAR = new Set(['platforma-aquila', 'platforma-pancernik']);
/**
 * Opis zestawu z koleją w mieście A (pole `lewa` w `tor21.json`, eksport `tor21-lewa-gry.mjs`): nowe części, otwarta Brama, podpory zejścia rozstawione na boki, pełna szyna główna na −3600
 * pod zejściem. Zwraca nowy opis; bez pola `lewa` oddaje stary. `siec` w wyniku: { przesla (tor główny pod miastem), dodatki, podpory, ruch, odmiany, ramiona, wlasneDrzewa }.
 * Klej woła to samo, zanim dobierze platformę do okrętu (`wybierzPlatforme`).
 */
export function zSiecia21(opis) {
  const S = opis.lewa; if (!S || opis.siec) return opis; const czesci = { ...opis.czesci, ...S.czesci }, przesla = { ...opis.przesla }, zmien = (id) => S.zamiany[id] ?? id, dawne = new Set(Object.values(opis.przesla).flat()), nowe = {};
  // przęsła 157–159: na dole tunel z własną posadzką, na górze zostaje wyrzutnia; pas z naprzeciwka kończy tu w obudowanym szybie, więc szyny są te z trzema pasami
  for (const [n, ids] of Object.entries(S.przesla)) nowe[n] = ids.includes('szyb-boczny') ? ids.map((id) => (id === 'szyny-tunel-tn' ? 'szyny-tunel' : id)) : ids;
  for (const n of Object.keys(przesla)) { if (+n < 160) { przesla[n] = przesla[n].filter((id) => id !== 'szyny-zejscie-boczne' && id !== 'wyrzutnia-wregi'); continue; } if (+n >= 192) continue; const z = S.zejscie[n]; przesla[n] = (z ? [...z, ...przesla[n].filter((id) => opis.czesci[id]?.obwod)] : przesla[n]).map((id) => (id === 'szyny-zejscie-boczne' ? 'szyny-odkryte' : id)); }
  const czola = Object.fromEntries(Object.entries(opis.czola ?? {}).map(([k, q]) => [k, { ...q, czesci: q.czesci.map(zmien) }])), dzis = new Set(Object.values(przesla).flat());
  for (const id of dawne) if (!dzis.has(id) && !Object.values(nowe).some((ids) => ids.includes(id))) delete czesci[id]; for (const id of Object.keys(S.zamiany)) if ((opis.czesci[id]?.czolo ?? null) !== null) delete czesci[id];
  return { ...opis, czesci, przesla, czola, wysokosci: { ...opis.wysokosci, ...S.wysokosciZejscia }, siec: { przesla: nowe, dodatki: S.dodatki, podpory: S.podpory, ruch: S.ruch, odmiany: S.odmiany, ramiona: S.ramiona, drzewa: S.drzewa ?? null, wlasneDrzewa: Object.keys(S.czesci).filter((id) => S.czesci[id].drzewa && !S.czesci[id].zamiast), pod: new Set(Object.keys(S.czesci)) } };
}

async function wczytajKatalog(spis, adres, chce = () => true, przerob = (q) => q) {
  const opis = przerob(await (await plik(spis, adres)).json()), czesci = new Map();
  await Promise.all(Object.entries(opis.czesci).filter(([id, o]) => chce(id, o)).map(async ([id, o]) => { const c = czesc(id, o, await siatkiPliku(o.poziomy[0].plik, adres)); czesci.set(id, o.luna ? lunaDoNormalnej(c) : c); }));
  return { opis, czesci };
}

/**
 * → { opis, czesci: Map(id → część) }. Bez pliku statków pasy boczne mają same platformy (`statki` = false). `obwod` — czy wczytać też pasy od
 * planety, obwód i wielkie okręty (`obwod` w opisie części): trasa bez rozjazdów ich nie ma. `siec` — czy dołożyć kolej w mieście A (`zSiecia21`), `platforma` — część pod okrętem gracza.
 */
export async function wczytajZestaw21({ obwod = true, siec = false, platforma = null } = {}) {
  await MeshoptDecoder.ready;
  const [tor, statki] = await Promise.all([wczytajKatalog('tor21.json', adresToru, (id, o) => (obwod || !o.obwod) && (!NA_WYMIAR.has(id) || id === platforma), siec ? zSiecia21 : undefined), wczytajKatalog('statki.json', adresStatkow, (id, o) => obwod || !STATKI_WIELKIE.includes(o.odmiana)).catch(() => null)]);
  if (statki) for (const [id, c] of statki.czesci) tor.czesci.set(id, c);
  tor.statki = !!statki;
  return tor;
}
