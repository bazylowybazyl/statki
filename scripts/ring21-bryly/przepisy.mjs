// PRZEPISY WYPIEKU: z czego składa się każde pole kanału i portów, w jakim pudle i z jaką dokładnością. Same dane, bez funkcji, bo idą do wątków.
//
// Osie: x — wzdłuż lotu od środka modelu, y — `bok` od osi kanału, z — w górę. Żebro, krawędź i wnęka mają osie modelu z Blendera (ściana po
// stronie −y), więc jedno pole służy obu brzegom: brzeg kosmosu czyta je obrócone o 180°.
//   wlasne   ściany, od których liczy się odległość (razem z tym, co stoi obok i zawsze jest: kadłub, żebro pod budowlą, sąsiednie odcinki ciągów)
//   tlo      tylko zamyka bryły od tyłu i od spodu (sąsiad o innym kształcie, taras miasta). Pole z odbiciem nie może mieć tła bez pary po drugiej
//            stronie: zamknięta nim wnęka powstałaby także w odbiciu
//   pelne    1 — pole ma w sobie kadłub, więc odczyt nie pyta o niego osobno; lustro 1 — upieczona połowa x ≥ 0, druga jest jej odbiciem
//            (2 — to samo dla y)
//   pudlo    od, komorka, n, glebokosc: najmniejsza komórka = komorka / 2^glebokosc
import { PROMIEN_WYPIEKU } from '../../src/3d/ringStocznia/lukTN.js';
import { join } from 'node:path';
import { REPO, bezDrobiazgow, bezNaklejek, bryly, graniastoslup, modelRingu, polacz, przesun, rozdzielLustro, rozwin, rozwinLukTN, wybierz } from './siatki.mjs';
import { Bvh } from './bvh.mjs';
import { ukladRingu } from './uklady.mjs';

/** Długość połówki przęsła w modelach [m]; na orbicie różni się o ułamek metra. */
export const L = 946.22, S = 2 * L;
const uklad = ukladRingu('Planeta 21'), O = uklad.droga.orbita, R = O.r, P0 = uklad.droga.przekroj;
/** Profil kadłuba [y, z]; `podHala` — obniżony pokład hali C, `rampa` — bez dna kanału (otwór toru). */
export const KADLUB = uklad.droga.korpus.profil.map(([y, z]) => [y, z]);
export const KADLUB_HALI = KADLUB.map(([y, z]) => [y, y > -6000 && z >= -1080 ? z - (z === -1050 ? 60 : 180) : z]);
const POL = P0.polKanalu - 360;
const KADLUB_RAMPY = KADLUB.flatMap((p) => (p[1] === P0.dno && p[0] < 0 ? [p, [-POL, -4000]] : p[1] === P0.dno ? [[POL, -4000], p] : [p]));
const taras = (y) => [[y, -842], [y, -419], [-22100, -419], [-22100, -842]];
/** Taras miasta; w portach R01 i C zaczyna się 3900 m dalej (`wPorcie21`), bo do tego miejsca stoi ich własna zabudowa. */
export const TARAS = taras(-2160), TARAS_PORTU = taras(-6060);

const cache = new Map();
const model = (n, ...f) => { if (!cache.has(n)) cache.set(n, modelRingu(n).then((q) => bezNaklejek(bezDrobiazgow(q, ...f), Bvh))); return cache.get(n); };
const rura = (w, x0, x1, krok = 473) => graniastoslup(w, x0, x1, krok);
const ciag = (q, co, od, ile) => polacz(...Array.from({ length: ile }, (_, i) => przesun(q, od + i * co)));
const bezDna = (q) => { const t = q.t, w = []; for (let i = 0; i < q.czesc.length; i++) { const o = 9 * i; if (t[o + 2] > -2600 || t[o + 5] > -2600 || t[o + 8] > -2600) w.push(i); } const s = new Set(w); let nr = -1; return wybierz(q, () => s.has(++nr)); };
/** Prostopadłościan [x0, y0, z0, x1, y1, z1]. */
export const pudelko = ([x0, y0, z0, x1, y1, z1]) => { const q = graniastoslup([[y0, z0], [y1, z0], [y1, z1], [y0, z1]], x0, x1, 1e9), t = [...q.t]; for (const x of [x0, x1]) t.push(x, y0, z0, x, y1, z0, x, y1, z1, x, y0, z0, x, y1, z1, x, y0, z1); return { t: Float32Array.from(t), czesc: new Uint16Array(t.length / 9), nazwy: ['pudelko'] }; };
/** Część modelu po dodatniej stronie płaszczyzny os = c. */
function przytnij(q, os, c) {
  const w = [];
  for (let o = 0; o < q.t.length; o += 9) {
    const v = [0, 3, 6].map((k) => Array.from(q.t.subarray(o + k, o + k + 3))), r = [];
    for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3], da = a[os] - c, db = b[os] - c; if (da >= 0) r.push(a); if (da * db < 0) { const f = da / (da - db); r.push(a.map((x, j) => x + (b[j] - x) * f)); } }
    for (let k = 1; k + 1 < r.length; k++) w.push(...r[0], ...r[k], ...r[k + 1]);
  }
  return { t: Float32Array.from(w), czesc: new Uint16Array(w.length / 9), nazwy: q.nazwy };
}

/** Klocek bez kolizji, który jednak widać jako bryłę: szyny przy ścianach, listwy i znaki portali od 24 m grubości. Reszta to lampy i pasy na posadzce, `pole` to pole siłowe. */
const gruby = (b) => { const [a, c] = [b.sx, b.sy, b.sz].map((v) => 2 * v).sort((p, q) => p - q); return b.rola !== 'pole' && a >= 14 && c >= 24; };
/** Bryły hali C z układu stoczni (klocki z `kolizja: true` i grube bez niej) w osiach hali: x wzdłuż lotu, y od osi kanału, z. */
export function klockiHali(u) {
  const { droga: { orbita: o }, srodekRingu: C } = u, a0 = o.kat - o.hala / o.r, c = Math.cos(a0), s = Math.sin(a0), t = [];
  for (const b of u.bryly) {
    if (b.rola === 'pole' || (!b.kolizja && !gruby(b))) continue;
    const cy = Math.cos(b.yaw), sy = Math.sin(b.yaw), k = b.ksztalt === 'trapez' ? b.zwezenie : 1, w = [];
    for (const z of [-1, 1]) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const lx = x * b.sx * (y > 0 ? k : 1), ly = y * b.sy, X = b.x + lx * cy - ly * sy - C.x, Y = b.y + lx * sy + ly * cy - C.y;
      // styczna w kierunku lotu (sin a, −cos a), promień (cos a, sin a); potem rozwinięcie po łuku
      const u1 = X * s - Y * c, v1 = X * c + Y * s; w.push([Math.atan2(u1, v1) * o.r, Math.sqrt(u1 * u1 + v1 * v1) - o.r, b.z + z * b.sz]);
    }
    for (const [p, q, r, f] of [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) t.push(...w[p], ...w[q], ...w[r], ...w[p], ...w[r], ...w[f]);
  }
  return { t: Float32Array.from(t), czesc: new Uint16Array(t.length / 9), nazwy: ['klocki'] };
}
/** Portal C01 albo C02 z `orbita-21.glb` w osiach hali (położenie i obrót jak w `przesla21.js`). */
export async function portalHali(u, id) {
  const { droga: { orbita: o }, srodekRingu: C, wymiary } = u, q = await model('Brama'), w = [];
  for (const b of u.punkty.bramy.filter((x) => x.id === id)) {
    const d = wymiary.gruboscBramy * .5, x = b.x - C.x - d * Math.cos(b.kurs), y = b.y - C.y - d * Math.sin(b.kurs), kat = Math.atan2(y, x), r = Math.hypot(x, y), obrot = b.kurs - kat + Math.PI / 2, c = Math.cos(obrot), s = Math.sin(obrot), luk = (o.kat - o.hala / o.r - kat) * o.r, t = q.t.slice();
    for (let i = 0; i < t.length; i += 3) { const a = q.t[i] * c - q.t[i + 1] * s, e = q.t[i] * s + q.t[i + 1] * c; t[i] = Math.atan2(a, r + e) * o.r + luk; t[i + 1] = Math.sqrt(a * a + (r + e) * (r + e)) - o.r; }
    w.push({ ...q, t });
  }
  return polacz(...w);
}

/**
 * Frachtowiec, który stoi pod suwnicą M03 przez cały pokaz (`src/3d/ringStocznia/przeladunekM03.js`): kadłub z kontenerami, bez ruchomych wózków
 * i chwytaków. Osie: x wzdłuż lotu od środka stanowiska, y od osi stanowiska, z.
 */
async function frachtowiecM03() {
  const { wczytajPrzeladunek } = await import('../../src/3d/ringStocznia/przeladunekM03.js'), { Vector3 } = await import('three/webgpu'), { uniform } = await import('three/tsl'), { readFileSync } = await import('node:fs');
  const b = readFileSync(join(REPO, 'assets/terra-nova/frachtowiec-m03/M03-pokaz.glb')), { mesh, macierze } = await wczytajPrzeladunek({ x: 0, y: 0, z: 0, kurs: 0 }, { x: 0, y: 0 }, uniform(new Vector3(0, 0, 1)), b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  const g = mesh.geometry, p = g.attributes.position, nr = g.attributes.mechanizm, ix = g.index, e = macierze[0].elements, t = [];
  for (let i = 0; i < ix.count; i += 3) { if ([0, 1, 2].some((k) => nr.getX(ix.getX(i + k)) !== 0)) continue; for (let k = 0; k < 3; k++) { const v = ix.getX(i + k), x = p.getX(v), y = p.getY(v), z = p.getZ(v); t.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); } }
  return { t: Float32Array.from(t), czesc: new Uint16Array(t.length / 9), nazwy: ['frachtowiec'] };
}

const zewnatrz = (m) => [-1e6, -1e6, -1e6, 1e6, 1e6, 1e6, m];
/** Doki D01 i D02 z drogą od kanału przed bramę. */
const DOK = (s) => [s * 3110 - 1350, 1700, -760, s * 3110 + 1350, 12900, 1500, 1], KORYTARZE = [[-1e6, -1750, -2750, 1e6, 1750, 1600, 1], DOK(-1), DOK(1)];
const BRAMA = { komorka: [L / 4, 256, 256], glebokosc: 4, kawalek: 4, zapas: { x: 160 }, sciany: ['z1', 'y1'], tol: 6, luzno: [[-2150, -1e6, -760, 2150, 1e6, 1300, 1], zewnatrz(2)], ziarna: Array.from({ length: 34 }, (_, i) => [0, 1600 + 400 * i, 0]) };
const PORT = { komorka: [512, 512, 512], glebokosc: 5, kawalek: 2, h: 10, zapas: { x: 160 }, sciany: ['z1', 'y1'] };
const doPortu = (q) => rozwin(przesun(q, 0, 2060), R);
/** Portal i przelot bramy G, każdy z osobna symetryczny: [połowy wspólne, bryły bez pary]. */
let brama = null, r01 = null;
const czesciBramy = () => (brama ??= (async () => rozdzielLustro(polacz(await model('Portal'), await model('Przelot')), Bvh))());
/** R01 bez suwnic, rozwinięty po łuku: [doki i kapitanat z parą, reszta]. */
const czesciR01 = () => (r01 ??= (async () => rozdzielLustro(wybierz(await model('R01'), (n) => !/^r01-[ab]-/.test(n)), Bvh).map(doPortu))());

/** Odcinek R01 w rozwinięciu: `mur` — ściany i dno kanału o stałym rytmie, `tunel` — bryły tunelu z parą po drugiej stronie, `reszta` — miasto i wyjątki. */
const MUR = { od: -9460, do: 17974, panel: (17974 + 9460) / 29 };
let kanalR01 = null;
const czesciKanalu = () => (kanalR01 ??= (async () => {
  const luk = rozwinLukTN(await model('R01-Arc'), PROMIEN_WYPIEKU), wMurze = (n) => /^07[abc]-/.test(n), mur = wybierz(luk, wMurze), B = new Bvh(mur.t), skok = 3 * MUR.panel;
  // bryła ściany, której nie ma o okres dalej (okna w jednym miejscu, maszt), nie należy do wzoru
  const wyjatek = bryly(mur).filter((b) => { let zle = 0, ile = 0; for (const i of b.trojkaty) for (let v = 0; v < 9; v += 3) { const o = 9 * i + v, x = mur.t[o], w = x + skok < MUR.do ? x + skok : x - skok; ile++; if (B.odleglosc(w, mur.t[o + 1], mur.t[o + 2], 9) > 8) zle++; } return zle > ile * .1; }), t = wyjatek.flatMap((b) => b.trojkaty.flatMap((i) => Array.from(mur.t.subarray(9 * i, 9 * i + 9))));
  const [tunel, inne] = rozdzielLustro(rozwinLukTN(await model('R01-Tunel'), PROMIEN_WYPIEKU), Bvh, 1), bez = new Set(wyjatek.flatMap((b) => b.trojkaty)); let nr = -1;
  return { mur: wybierz(mur, () => !bez.has(++nr)), tunel, reszta: polacz(wybierz(luk, (n) => !wMurze(n)), inne, { t: Float32Array.from(t), czesc: new Uint16Array(t.length / 9), nazwy: ['wyjątki muru'] }) };
})());
let hala = null; const czesciHali = () => (hala ??= rozdzielLustro(klockiHali(uklad), Bvh));
const HALA = [[-1e6, -2150, -2750, 1e6, 2150, 1600, 1], [-2150, 0, -900, 2150, 1e6, 1600, 1], zewnatrz(2)];

const os = (od, do_, krok, f) => Array.from({ length: Math.floor((do_ - od) / krok) + 1 }, (_, i) => f(od + i * krok));
const KW = [L / 4, 256, 256], W = 1e6;
const DOKI = [...os(1000, 13000, 200, (y) => [3110, y, 0]), ...os(1000, 13000, 200, (y) => [-3110, y, 0])];
/** Dokładność: pierwsze pudło [x0, y0, z0, x1, y1, z1, mnożnik], w którym leży punkt. Przejścia mają 1, elewacje poza nimi więcej. */
const KANAL = [-W, -1750, -2750, W, 1750, 1600, 1], reszta = (m) => [-W, -W, -W, W, W, W, m];

const OS_KANALU_R01 = os(-10200, 19400, 200, (x) => [x, 0, 0]);
const OSIE_HALI = [...os(-8600, 8600, 200, (x) => [x, 0, 0]), ...os(200, 13200, 200, (y) => [0, y, 0])];

/** [nazwa, async () => przepis]. Kolejność = kolejność w pliku. */
export const PRZEPISY = [
  ['zebro', async () => { const p = await model('Pylon'); return { od: [-L / 2, -2048, -2816], komorka: KW, n: [4, 8, 9], glebokosc: 4, wlasne: polacz(ciag(p, L, -L, 3), ciag(przesun(p, 0, 0, 0, true), L, -L, 3), rura(KADLUB, -1500, 1500)), bryly: [KADLUB], ziarna: [[0, -600, -1500]] }; }],
  ['zebro-rampa', async () => { const p = bezDna(await model('Pylon')); return { od: [-L / 2, -2048, -2816], komorka: KW, n: [4, 8, 9], glebokosc: 4, wlasne: polacz(ciag(p, L, -L, 3), ciag(przesun(p, 0, 0, 0, true), L, -L, 3), rura(KADLUB_RAMPY, -1500, 1500)), bryly: [KADLUB_RAMPY], ziarna: [[0, -600, -1500], [0, -600, -2790]] }; }],
  ...[['Nabrzeze', 6], ['Taras', 4]].flatMap(([typ, ile]) => Array.from({ length: ile }, (_, i) => [`${typ.toLowerCase()}-${i}`, async () => {
    const p = await model('Pylon'), q = await model(`${typ}-${i}`), pomost = wybierz(q, (n) => n === 'pomost'), reszta = wybierz(q, (n) => n !== 'pomost');
    return { od: [-L / 2, -1792, -768], komorka: [L / 8, 128, 128], n: [8, 5, 3], glebokosc: 3, zapas: { z0: 400, y1: 300 }, sciany: ['z1', 'y1'], wlasne: polacz(ciag(p, L, -L, 3), q, przesun(pomost, -L), przesun(pomost, L), rura(KADLUB, -1500, 1500)), tlo: polacz(przesun(reszta, -L), przesun(reszta, L)), bryly: [KADLUB] };
  }])),
  ...[0, 1, 2].map((i) => [`wneka-${i}`, async () => {
    const p = await model('Pylon'), q = await model('Wneka-' + i);
    return { od: [-L / 2, -1664, -2304], komorka: KW, n: [4, 2, 6], glebokosc: 4, zapas: { z0: 200, z1: 450, y1: 200 }, sciany: ['z1', 'y1'], wlasne: polacz(ciag(p, L, -L, 3), q, rura(KADLUB, -1500, 1500)), tlo: polacz(przesun(q, -L), przesun(q, L)), bryly: [KADLUB] };
  }]),
  ...[['pasaz', null], ['pasaz-brzeg', [1, -1724]], ['pasaz-bastion', [0, -300]]].map(([nazwa, ciecie]) => [nazwa, async () => {
    const p = await model('Pylon'), q = await model('Pasaz'), w = ciecie ? przytnij(q, ...ciecie) : q, brzeg = nazwa === 'pasaz-brzeg', bastion = nazwa === 'pasaz-bastion';
    const tyl = brzeg ? rura([[-1722, -842], [-1722, -400], [-2600, -400], [-2600, -842]], -3000, 3000) : rura(TARAS, -3000, 3000);
    const lustro = nazwa === 'pasaz' ? 1 : 0;
    return { lustro, od: [lustro ? 0 : -L, -2304, -896], komorka: KW, n: [lustro ? 4 : 8, 3, 2], glebokosc: 4, zapas: { z0: 300, y1: 300 }, sciany: ['z1', 'y1'], bryly: [KADLUB, brzeg ? [[-1722, -842], [-1722, -400], [-2600, -400], [-2600, -842]] : TARAS],
      wlasne: polacz(w, ...(bastion ? [przesun(q, S)] : [przesun(w, -S), przesun(w, S)]), ciag(p, L, -1.5 * L, 4), rura(KADLUB, -3000, 3000)), tlo: polacz(tyl, ...(bastion ? [pudelko([-300.5, -2300, -900, -300, -1600, -380])] : [])) };
  }]),
  // Pasaż nad stanowiskiem M03: dwóch żeber od strony miasta tam nie ma, pod galerią jest wnęka. Przęsło przed halą, drugie jest jego odbiciem.
  ['pasaz-m03', async () => {
    const p = await model('Pylon'), q = await model('Pasaz');
    return { od: [-L, -2304, -896], komorka: KW, n: [8, 3, 2], glebokosc: 4, zapas: { z0: 300, y1: 300 }, sciany: ['z1', 'y1'], bryly: [KADLUB, TARAS],
      wlasne: polacz(q, przesun(q, -S), przesun(q, S), przesun(p, -L / 2), przesun(p, -1.5 * L), rura(KADLUB, -3000, 3000)), tlo: polacz(rura(TARAS, -3000, 3000), przesun(await model('Zatoka'), L, -1360, -1190)) };
  }],
  ['kil', async () => { const k = await model('Kil'), z = await model('Zasilanie'); return { lustro: 1, od: [0, 9728, -4352], komorka: KW, n: [4, 10, 14], glebokosc: 3, tol: 7, gruba: 9, sciany: ['z1', 'y1'], wlasne: polacz(ciag(k, S, -S, 3), rura(KADLUB, -3000, 3000)), tlo: ciag(z, S, -S, 3), bryly: [KADLUB] }; }],
  ['zasilanie', async () => { const k = await model('Kil'), z = await model('Zasilanie'); return { lustro: 1, od: [0, 7936, -1280], komorka: KW, n: [4, 15, 5], glebokosc: 3, tol: 7, gruba: 9, sciany: ['z1', 'y1'], wlasne: polacz(ciag(k, S, -S, 3), ciag(z, S, -S, 3), rura(KADLUB, -3000, 3000)), bryly: [KADLUB] }; }],
  ...[['chlodnia-0', 'Chlodnia'], ['chlodnia-1', 'Chlodnia-B'], ['chlodnia-2', 'Chlodnia-C'], ['pochylnia', 'Pochylnia'], ['warsztat', 'Warsztat']].map(([nazwa, m]) => [nazwa, async () => {
    const q = await model(m), z = await model('Zasilanie'); return { od: [-L, 1536, -1024], komorka: KW, n: [8, 27, 8], ...(nazwa === 'pochylnia' ? { glebokosc: 4, tol: 7 } : { glebokosc: 3, tol: 9, gruba: 14 }), sciany: ['z1'], wlasne: polacz(q, rura(KADLUB, -3000, 3000)), tlo: ciag(z, S, -S, 3), bryly: [KADLUB] };
  }]),
  ['brama', async () => {
    const [q] = await czesciBramy(), k = await model('Kil'), p = przesun(await model('Pylon'), 0, 0, 0, true);
    return { ...BRAMA, lustro: 1, od: [0, 1280, -2816], n: [12, 55, 24], wlasne: polacz(rozwin(q, R), rura(KADLUB, -5000, 5000)), tlo: polacz(ciag(k, S, -2 * S, 5), ciag(p, L, -3.5 * L, 8)), bryly: [KADLUB] };
  }],
  ['odprawa', async () => {
    const [q, reszta] = await czesciBramy();
    return { ...BRAMA, pelne: 0, od: [-1.5 * S, 1280, -1536], n: [24, 54, 16], sciany: ['z1', 'y1'], wlasne: rozwin(polacz(await model('Odprawa'), reszta), R), tlo: polacz(rozwin(q, R), rura(KADLUB, -5000, 5000)), bryly: [KADLUB] };
  }],
  ['r01', async () => {
    const [q] = await czesciR01();
    return { ...PORT, lustro: 1, od: [0, -6144, -4096], n: [19, 38, 20], tol: 6, wlasne: polacz(q, rura(KADLUB, -12000, 12000, 1000)), bryly: [KADLUB], ziarna: DOKI, luzno: [[1760, 1700, -760, 4460, 12900, 1500, 1], KANAL, zewnatrz(2)] };
  }],
  ['r01-reszta', async () => {
    const [q, reszta] = await czesciR01();
    return { ...PORT, pelne: 0, od: [-9728, -6144, -4096], n: [38, 38, 20], tol: 6, wlasne: reszta, tlo: polacz(q, rura(KADLUB, -12000, 12000, 1000)), bryly: [KADLUB], ziarna: DOKI, luzno: [...KORYTARZE, zewnatrz(2)] };
  }],
  // Suwnica w spoczynku; w drugim doku stoi jej odbicie, dalej od kanału (`SUWNICE_R01` w kanal21.js).
  ['r01-suwnica', async () => ({ pelne: 0, od: [768, 5000 + 768, 512], komorka: [256, 256, 256], n: [19, 8, 9], glebokosc: 4, tol: 6, sciany: ['z1', 'z0'], wlasne: przesun(wybierz(await model('R01'), (n) => /^r01-a-/.test(n)), 0, 2830), bryly: [] })],
  // Ściany kanału przy R01 powtarzają się co trzy połówki przęsła, każdy brzeg w swoim rytmie: `mur-k` od kosmosu, `mur-m` od miasta.
  ...['k', 'm'].flatMap((brzeg) => [0, 1, 2].map((i) => [`mur-${brzeg}-${i}`, async () => {
    const { mur } = await czesciKanalu(), srodek = MUR.od + (i + 3.5) * MUR.panel; return { od: [-L / 2, brzeg === 'k' ? 0 : -2048, -2816], komorka: KW, n: [4, 8, 9], glebokosc: 4, wlasne: polacz(przesun(mur, -srodek), rura(KADLUB, -1500, 1500)), bryly: [KADLUB], ziarna: [[0, brzeg === 'k' ? 600 : -600, -1500]] };
  }])),
  // Tunel ma oba brzegi jednakowe, więc wystarcza brzeg kosmosu.
  ['r01-tunel', async () => { const { tunel } = await czesciKanalu(); return { ...PORT, pelne: 0, lustro: 2, od: [9216, 0, -1024], n: [11, 6, 7], tol: 6, wlasne: tunel, tlo: rura(KADLUB, 7000, 17000, 1000), bryly: [KADLUB], ziarna: OS_KANALU_R01, luzno: [KANAL, zewnatrz(2)] }; }],
  ['r01-miasto', async () => {
    const { mur, tunel, reszta } = await czesciKanalu(), [w] = await czesciR01();
    return { ...PORT, pelne: 0, od: [-10240, -8192, -3072], n: [58, 23, 10], tol: 6, wlasne: reszta, tlo: polacz(mur, tunel, w, rura(KADLUB, -12000, 21000, 1000), rura(TARAS_PORTU, -12000, 21000, 1000)), bryly: [KADLUB, TARAS_PORTU], ziarna: OS_KANALU_R01, luzno: [KANAL, [-W, -W, -W, W, -2350, W, 3], zewnatrz(2)] };
  }],
  ['port', async () => { const q = await model('H02'); return { ...PORT, lustro: 1, od: [0, -4096, -4096], n: [15, 34, 8], tol: 6, wlasne: polacz(doPortu(wybierz(q, (n) => /^01-/.test(n))), rura(KADLUB, -9000, 9000, 1000)), bryly: [KADLUB], ziarna: os(-7600, 7600, 200, (x) => [x, 0, 0]), luzno: [KANAL, zewnatrz(2)] }; }],
  ...['H02', 'M03', 'P04'].map((id) => [id.toLowerCase(), async () => {
    const q = await model(id), lustro = id === 'P04' ? 1 : 0;
    return { ...PORT, pelne: 0, lustro, od: [lustro ? 0 : -7680, 1536, -1024], n: [lustro ? 15 : 30, 22, 12], tol: 6, sciany: ['z1'], wlasne: doPortu(wybierz(q, (n) => !/^01-/.test(n))), tlo: polacz(doPortu(wybierz(q, (n) => /^01-/.test(n))), rura(KADLUB, -9000, 9000, 1000)), bryly: [KADLUB], luzno: [zewnatrz(2.2)] };
  }]),
  ['zatoka', async () => ({ od: [-1024, -1792, -1920], komorka: [256, 256, 256], n: [8, 3, 5], glebokosc: 4, zapas: { z1: 300, y1: 300 }, sciany: ['z1', 'y1'], wlasne: polacz(przesun(await model('Zatoka'), 0, -1360, -1190), rura(KADLUB, -1500, 1500)), bryly: [KADLUB] })],
  // Ładownie są otwarte, więc wnętrze kadłuba zamyka skrzynia trochę mniejsza od niego.
  ['m03-fracht', async () => ({ pelne: 0, od: [-384, -1536, -1344], komorka: [128, 128, 128], n: [6, 4, 3], glebokosc: 4, sciany: ['z1', 'y1'], wlasne: polacz(przesun(await frachtowiecM03(), 0, -1360, -1190), pudelko([-225, -1384, -1214, 245, -1336, -1166])), bryly: [] })],
  ['hala', async () => ({ ...PORT, lustro: 1, od: [0, -5632, -3072], n: [17, 37, 14], tol: 6, wlasne: polacz(czesciHali()[0], rura(KADLUB_HALI, -10500, 10500, 1000)), tlo: polacz(await portalHali(uklad, 'C01'), await portalHali(uklad, 'C02'), rura(TARAS_PORTU, -10500, 10500, 1000)), bryly: [KADLUB_HALI, TARAS_PORTU], ziarna: OSIE_HALI, luzno: HALA })],
  ['hala-reszta', async () => ({ ...PORT, pelne: 0, od: [-7680, -5632, -3072], n: [30, 37, 14], tol: 6, wlasne: czesciHali()[1], tlo: polacz(czesciHali()[0], rura(KADLUB_HALI, -10500, 10500, 1000)), bryly: [KADLUB_HALI], ziarna: OSIE_HALI, luzno: HALA })],
  // Portal C01; C02 jest jego odbiciem.
  ['portal-c', async () => ({ pelne: 0, od: [-8704, -5632, -2560], komorka: [256, 256, 256], n: [8, 44, 25], glebokosc: 4, tol: 6, h: 10, zapas: { x: 160 }, sciany: ['z1', 'y1'], wlasne: await portalHali(uklad, 'C01'), tlo: polacz(klockiHali(uklad), rura(KADLUB_HALI, -10500, 10500, 1000)), bryly: [KADLUB_HALI], ziarna: os(-8600, 6700, 200, (x) => [x, 0, 0]), luzno: [[-W, -2150, -2750, W, 2150, 1600, 1], zewnatrz(2)] })]
];
