// Generator statków 3D — adapter modelu GLB, część CZYSTA (bez three, bez DOM, działa w Node).
//
// Zamienia prymitywy modelu z pliku glTF (okręt zbudowany w Blenderze) na `OkretDane` z kontraktu (`gen/kontrakt.js`),
// żeby model szedł TYM SAMYM torem co okręty generatora: wypiek AO, siatki po (warstwa, materiał), warstwy, rozbiór,
// materiały dema, cień słońca. Loader three siedzi obok (`modelGlb.js`) — tu są same tablice i liczby.
//
// UMOWA Z EKSPORTEM:
//  - układ pliku: glTF, +Y w górę; Blender: +X dziób, +Y lewa burta, +Z góra, 1 jednostka = 1 j., z = 0 oś dysz MAIN.
//    Przeliczenie na układ okrętu dema (+X dziób, +Y lewa burta, +Z góra): x' = x, y' = −z, z' = y (obrót, nie lustro —
//    kolejność trójkątów zostaje). Macierz świata węzła idzie PRZED przeliczeniem; macierz z odbiciem (wyznacznik < 0)
//    odwraca kolejność trójkątów.
//  - warstwa z nazwy obiektu: przedrostek przed „__” (szkielet, systemy, pancerz, detal, emisja);
//  - materiał z nazwy materiału = klucz `MATERIALY`; nazwa spoza listy: dopisek „.001” odcięty, potem nazwa uproszczona
//    (bez wielkości liter, podkreśleń i ogonków), na końcu najbliższy klucz po emisji / barwie / metaliczności;
//  - COLOR_0.r = ton panelu · 0,5 + 0,5 (gdy jest); bez niego ton to stała na obiekt z haszu nazwy;
//  - naklejki (`detal__naklejka-…`, tekstura z alfą) zamieniane na geometrię przez `naklejkiNaCzesci` (maska alfy →
//    prostokąty ciemnej farby położone na płycie), gdy wołający poda ich maski; bez masek — pomijane.
//
// `dane` wierzchołka: ton (jak wyżej, dla materiałów rodzaju `pancerz` przycięty do ±TON_MAX_PANCERZA; materiały emisji
// zawsze 0 — tam ton steruje jasnością), AO = 1 (wypełnia `wypieczAO`), id płyty = 0, rodzaj lica z normalnej TRÓJKĄTA
// (wierzch → LICO, ściana → BOK, spód → WNETRZE; trójkąt cieniowany gładko — walec, rura, kopuła — w całości BOK, jak
// płaszcze brył obrotowych generatora; wąska pochyła ściana materiału rodzaju `pancerz` → FAZA, `wykryjFazy`).
// Wierzchołek wspólny dla trójkątów o różnym rodzaju lica jest powielany: `round()` w materiale na wartości
// interpolowanej między 0 a 2 dawałby pas „fazy”.
//
// `dane2` (opcja `uklad`): części materiałów rodzaju `pancerz` niosą układ „płyta z rowkami w geometrii” — współrzędne
// wzoru z rzutu pudełkowego, ziarno ≥ ZIARNO_BEZ_LINII. Bez `dane2` materiał pancerza rysuje na płytach własne tony pól
// i brud przy liniach swojego podziału (rzut pudełkowy), które nie trafiają w rowki modelu; z nim nie rysuje linii
// ani pól, a dokłada zużycie płyty (plamy, przetarcia, odpryski na fazach).
//
// ŚCIANY DWUSTRONNE (`scianyDwustronne`): materiał dema rysuje jedną stronę ściany, a plik z Blendera ma zwykle materiały
// dwustronne (glTF `doubleSided`) i ściany zwrócone byle jak. Bryła ZAMKNIĘTA o ujemnej objętości jest odwracana;
// ściany brył OTWARTYCH (blacha, pas, klepka — strony zewnętrznej nie da się ustalić) dostają kopię zwróconą w drugą
// stronę. Dzięki temu obraz, cień słońca i mapa wysokości AO widzą te ściany z obu stron bez materiału dwustronnego.
//
// LAMPY (`przypnijLampy`): element świecący z warstwy `emisja` (lampka pokładu, okno mostka), którego najbliższa ściana
// należy do warstwy `pancerz` albo `detal`, przechodzi do tej warstwy — znika i jedzie w rozbiorze razem z płytą,
// na której siedzi (inaczej po zdjęciu pancerza lampki wiszą w powietrzu). Materiał zostaje.
//
// PODZIAŁ DŁUGICH KRAWĘDZI (`podzielDlugieKrawedzie`): AO siedzi w wierzchołkach, więc duża płaska ściana z modelu
// (dwa trójkąty na płytę) nie ma gdzie go trzymać. Krawędź dłuższa niż próg dostaje wierzchołek w połowie; decyzja
// zależy tylko od długości krawędzi (z pozycji float32), więc oba trójkąty przy krawędzi dzielą ją tak samo — także
// gdy wierzchołki są powielone na krawędzi twardej — i siatka zostaje spójna (bez styków w T).
import { WARSTWY, MATERIALY, LICO, DALEKO_OD_KRAWEDZI, SPEC_DOMYSLNY, normalizujSpec } from '../gen/kontrakt.js';
import { hash01, hashNapis } from '../gen/geom/prng.js';
import { zbudujMapeWysokosci } from '../gen/ao.js';

/** Warstwy, które może nieść nazwa obiektu modelu (bez `rdzen` — to bryła okrętu próbnego). */
export const WARSTWY_GLB = Object.freeze(['szkielet', 'systemy', 'pancerz', 'detal', 'emisja']);
/** Warstwa obiektu bez przedrostka (dowolny GLB spoza umowy): zwykła bryła zasłaniająca. */
export const WARSTWA_ZAPASOWA = 'pancerz';
/** Materiał, gdy z pliku nie da się wyczytać nic (brak nazwy i własności). */
export const MATERIAL_ZAPASOWY = 'maszynownia';
/** Próg składowej z normalnej: powyżej wierzch (LICO), poniżej −progu spód (WNETRZE), między — ściana (BOK). */
export const PROG_LICA = 0.35;
/** Trójkąt „gładki”: normalna wierzchołka odchylona od normalnej trójkąta o więcej niż ~10°. */
const COS_GLADKI = 0.985;
/**
 * FAZA: płaska, pochyła ściana (|nz| między progami), której szerokość po spadku nie przekracza tylu j. — wąski pas
 * ścięcia krawędzi płyty albo panelu. Szersza pochyła ściana to połać (LICO).
 */
export const FAZA_SZER_MAX = 4;
const FAZA_NZ_MIN = 0.2, FAZA_NZ_MAX = 0.98;
/**
 * Ziarno wzoru (dane2.w) „płyta z rowkami w geometrii” — ta sama liczba co `WZOR_BEZ_LINII` w `obraz/materialy.js`:
 * materiał nie rysuje własnych linii paneli, tonów pól ani brudu przy liniach, a dokłada zużycie płyty.
 */
export const ZIARNO_BEZ_LINII = 4096;
/**
 * Największy |ton| części materiałów rodzaju `pancerz`. Ton ≤ −0,95 na ciemnej barwie to w materiale umowa „farba pasa
 * malowanego” (`obraz/materialy.js`, `jestPas`) — ton panelu z pliku nie może w nią wpaść przypadkiem.
 */
export const TON_MAX_PANCERZA = 0.9;
/** Próg podziału krawędzi [j.] per warstwa (0 = bez podziału). Pancerz jak `PODZIAL` okrętu próbnego. */
export const PODZIAL_DOMYSLNY = Object.freeze({ szkielet: 24, systemy: 24, pancerz: 12, detal: 12, emisja: 0 });
const PRZEJSCIA_MAX = 14;
const KLUCZ_KRAWEDZI = 67108864;     // 2^26 wierzchołków na prymityw — klucz pary mieści się w 2^52
const CZESC_MAX = 160000;            // wierzchołków na część (strona skleja części w siatki do 400 tys.)

// ------------------------------------------------------------------------------------------------- układ i nazwy

/** glTF (+Y w górę) → układ okrętu dema: (x, y, z) → (x, −z, y). Zapis do `out` od pozycji `o`. */
export function gltfNaOkret(x, y, z, out = [0, 0, 0], o = 0) {
  out[o] = x; out[o + 1] = 0 - z; out[o + 2] = y;
  return out;
}

/** Bez ogonków, małymi literami, same litery i cyfry („pancerz_Ciemny.001” → „pancerzciemny001”). */
export function uproscNazwe(nazwa) {
  return String(nazwa ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L')
    .toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Nazwa bez dopisku kopii Blendera („stal.001” → „stal”; także „stal.001.002”). */
export function bezDopisku(nazwa) {
  let s = String(nazwa ?? '').trim();
  for (;;) {
    const t = s.replace(/\.\d+$/, '');
    if (t === s) return s;
    s = t;
  }
}

/**
 * Warstwa z nazwy obiektu: przedrostek przed „__”.
 * @returns {{ warstwa: string | null, reszta: string }}  warstwa null — nazwa bez znanego przedrostka
 */
export function warstwaZNazwy(nazwa) {
  const s = String(nazwa ?? '');
  const i = s.indexOf('__');
  if (i > 0) {
    const w = uproscNazwe(s.slice(0, i));
    if (WARSTWY_GLB.includes(w)) return { warstwa: w, reszta: s.slice(i + 2) };
  }
  return { warstwa: null, reszta: s };
}

/** Czy obiekt jest naklejką (płaszczyzna z teksturą z alfą nad płytą): `detal__naklejka-…`. */
export function czyNaklejka(nazwa) {
  const { warstwa, reszta } = warstwaZNazwy(nazwa);
  return warstwa === 'detal' && /^naklejka/i.test(reszta);
}

/**
 * Klucz `MATERIALY` dla materiału z pliku.
 * @param {string} nazwa  nazwa materiału glTF
 * @param {{ barwa?: ArrayLike<number>, metal?: number, szorstkosc?: number, emisja?: ArrayLike<number> }} [wl]
 *        barwa bazowa LINIOWO, emisja = barwa × siła
 * @returns {{ klucz: string, regula: 'nazwa' | 'dopisek' | 'nazwa uproszczona' | 'emisja' | 'barwa' | 'zapas' }}
 */
export function dobierzMaterial(nazwa, wl = {}, tabela = MATERIALY) {
  const n = String(nazwa ?? '');
  if (n && Object.hasOwn(tabela, n)) return { klucz: n, regula: 'nazwa' };
  const bez = bezDopisku(n);
  if (bez && Object.hasOwn(tabela, bez)) return { klucz: bez, regula: 'dopisek' };
  const klucze = Object.keys(tabela);
  const u = uproscNazwe(bez), uBezCyfr = u.replace(/\d+$/, '');
  if (u) {
    for (const k of klucze) { const uk = uproscNazwe(k); if (uk === u || uk === uBezCyfr) return { klucz: k, regula: 'nazwa uproszczona' }; }
  }
  const trojka = (v) => (v && v.length >= 3 && Number.isFinite(v[0]) && Number.isFinite(v[1]) && Number.isFinite(v[2]) ? v : null);
  const em = trojka(wl?.emisja);
  const emMax = em ? Math.max(em[0], em[1], em[2]) : 0;
  if (emMax > 0.05) {
    // emiter: najbliższa barwa światła (obie znormalizowane do największej składowej)
    let najl = null, dNajl = Infinity;
    for (const k of klucze) {
      const m = tabela[k];
      if (m.rodzaj !== 'emisja') continue;
      const mm = Math.max(m.barwa[0], m.barwa[1], m.barwa[2], 1e-6);
      let d = 0;
      for (let i = 0; i < 3; i++) { const r = em[i] / emMax - m.barwa[i] / mm; d += r * r; }
      if (d < dNajl) { dNajl = d; najl = k; }
    }
    if (najl) return { klucz: najl, regula: 'emisja' };
  }
  const b = trojka(wl?.barwa);
  if (b) {
    // powierzchnia: odległość barwy (pierwiastek ~ jasność postrzegana) + metaliczność + trochę szorstkości
    const metal = Number.isFinite(wl.metal) ? wl.metal : 0;
    const szorst = Number.isFinite(wl.szorstkosc) ? wl.szorstkosc : 0.6;
    let najl = null, dNajl = Infinity;
    for (const k of klucze) {
      const m = tabela[k];
      if (m.rodzaj === 'emisja') continue;
      let d = 0;
      for (let i = 0; i < 3; i++) { const r = Math.sqrt(Math.max(0, b[i])) - Math.sqrt(Math.max(0, m.barwa[i])); d += r * r; }
      const dm = 0.35 * (metal - m.metal), ds = 0.1 * (szorst - m.szorstkosc);
      d += dm * dm + ds * ds;
      if (d < dNajl) { dNajl = d; najl = k; }
    }
    if (najl) return { klucz: najl, regula: 'barwa' };
  }
  return { klucz: Object.hasOwn(tabela, MATERIAL_ZAPASOWY) ? MATERIAL_ZAPASOWY : klucze[0], regula: 'zapas' };
}

/** Rodzaj lica ze składowej z normalnej (układ okrętu). */
export function rodzajLica(nz) {
  return nz > PROG_LICA ? LICO.LICO : nz < -PROG_LICA ? LICO.WNETRZE : LICO.BOK;
}

/** Ton obiektu z haszu nazwy: −1…1 (zakres jak ton płyt okrętu próbnego). */
export function tonZNazwy(nazwa) {
  return hash01('glb-ton', String(nazwa ?? '')) * 2 - 1;
}

// ------------------------------------------------------------------------------------------------ przekształcenie

/**
 * Pozycje i normalne prymitywu (układ lokalny glTF) → układ okrętu. `macierz` — 16 liczb kolumnami (świat glTF) albo
 * null. Zwraca nowe tablice i znak wyznacznika (−1: trzeba odwrócić kolejność trójkątów).
 */
/**
 * Pudła osiowe obiektów KONTENERÓW (nazwa obiektu z „kontener-” albo „pokrywa-kont”, z przedrostkiem warstwy lub bez)
 * w układzie okrętu: [{ obiekt, min: [x, y, z], max: [x, y, z] }] — ładunek rudy w demie fizyki (`dema/statki-3d/ladunek/`).
 * Pokrywy łączą się z kontenerem, z którym się przecinają (inaczej — osobne pudło).
 */
export function pudlaKontenerow(rekordy) {
  const m = new Map();
  for (const r of rekordy) {
    const n = String(r.obiekt || '');
    if (!/kontener-|pokrywa-kont/.test(n)) continue;
    let b = m.get(n);
    if (!b) { b = { obiekt: n, min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }; m.set(n, b); }
    const q = r.pos;
    for (let i = 0; i < q.length; i += 3) for (let d = 0; d < 3; d++) { const v = q[i + d]; if (v < b.min[d]) b.min[d] = v; if (v > b.max[d]) b.max[d] = v; }
  }
  const kont = [], pokr = [];
  for (const b of m.values()) { if (!(b.max[0] > b.min[0])) continue; (/pokrywa-kont/.test(b.obiekt) ? pokr : kont).push(b); }
  for (const p of pokr) {
    const k = kont.find((b) => p.min[0] < b.max[0] && p.max[0] > b.min[0] && p.min[1] < b.max[1] && p.max[1] > b.min[1] && p.min[2] <= b.max[2] + 2 && p.max[2] >= b.min[2] - 2);
    if (k) for (let d = 0; d < 3; d++) { k.min[d] = Math.min(k.min[d], p.min[d]); k.max[d] = Math.max(k.max[d], p.max[d]); }
  }
  return kont;
}

export function naUkladOkretu(pos, nor, macierz) {
  const n = Math.floor(pos.length / 3);
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3);
  let m = null, c = null, znak = 1;
  if (macierz && macierz.length >= 16) {
    const e = macierz;
    const jedn = e[0] === 1 && e[5] === 1 && e[10] === 1 && e[1] === 0 && e[2] === 0 && e[4] === 0 && e[6] === 0 && e[8] === 0 && e[9] === 0
      && e[12] === 0 && e[13] === 0 && e[14] === 0;
    if (!jedn) {
      m = e;
      // macierz dopełnień części 3 × 3 (normalna' ∝ cof · n · znak wyznacznika)
      c = [
        e[5] * e[10] - e[6] * e[9], e[6] * e[8] - e[4] * e[10], e[4] * e[9] - e[5] * e[8],
        e[9] * e[2] - e[10] * e[1], e[10] * e[0] - e[8] * e[2], e[8] * e[1] - e[9] * e[0],
        e[1] * e[6] - e[2] * e[5], e[2] * e[4] - e[0] * e[6], e[0] * e[5] - e[1] * e[4],
      ];
      const det = e[0] * c[0] + e[1] * c[1] + e[2] * c[2];
      if (det < 0) znak = -1;
    }
  }
  for (let i = 0; i < n; i++) {
    const a = i * 3;
    let x = pos[a], y = pos[a + 1], z = pos[a + 2];
    let nx = nor ? nor[a] : 0, ny = nor ? nor[a + 1] : 0, nz = nor ? nor[a + 2] : 0;
    if (m) {
      const tx = m[0] * x + m[4] * y + m[8] * z + m[12];
      const ty = m[1] * x + m[5] * y + m[9] * z + m[13];
      const tz = m[2] * x + m[6] * y + m[10] * z + m[14];
      x = tx; y = ty; z = tz;
      const ux = (c[0] * nx + c[1] * ny + c[2] * nz) * znak;
      const uy = (c[3] * nx + c[4] * ny + c[5] * nz) * znak;
      const uz = (c[6] * nx + c[7] * ny + c[8] * nz) * znak;
      nx = ux; ny = uy; nz = uz;
    }
    const d = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (d > 1e-12) { nx /= d; ny /= d; nz /= d; } else { nx = 0; ny = 0; nz = 0; }
    gltfNaOkret(x, y, z, P, a);
    gltfNaOkret(nx, ny, nz, N, a);
  }
  return { pos: P, nor: N, znak };
}

// ---------------------------------------------------------------------------------------------- ściany dwustronne

const SPAW_KRATA = 128;              // spawanie wierzchołków po pozycji: krata 1/128 j.

/**
 * Spawanie wierzchołków po pozycji (krata 1/128 j.): wierzchołek → wierzchołek-wzorzec (pierwszy o tej pozycji).
 * Tablica mieszająca z adresowaniem otwartym, klucz = pozycja na kracie.
 */
function spawPoPozycji(P) {
  const nV = P.length / 3;
  const q = new Int32Array(nV * 3);
  for (let i = 0; i < nV * 3; i++) q[i] = Math.round(P[i] * SPAW_KRATA);
  let rozm = 1024;
  while (rozm < nV * 2) rozm *= 2;
  const tab = new Int32Array(rozm).fill(-1);
  const spaw = new Int32Array(nV);
  for (let v = 0; v < nV; v++) {
    const x = q[v * 3], y = q[v * 3 + 1], z = q[v * 3 + 2];
    let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (rozm - 1);
    for (;;) {
      const w = tab[h];
      if (w < 0) { tab[h] = v; spaw[v] = v; break; }
      if (q[w * 3] === x && q[w * 3 + 1] === y && q[w * 3 + 2] === z) { spaw[v] = w; break; }
      h = (h + 1) & (rozm - 1);
    }
  }
  return spaw;
}

/**
 * Ściany materiału dwustronnego → geometria jednostronna. Wierzchołki spawane po pozycji, trójkąty łączone w bryły
 * przez wspólne KRAWĘDZIE (bryły stykające się samym wierzchołkiem zostają osobne).
 *  - Bryła zamknięta: każda jej krawędź ma dokładnie jedno przejście w każdą stronę (powierzchnia dwurozmaitościowa,
 *    zgodnie zorientowana). Znak objętości mówi wtedy pewnie, czy jest na lewą stronę — taka jest odwracana
 *    (kolejność trójkątów, przeciwne normalne).
 *  - Każda inna (blacha, pas, klepka, bryły sklejone krawędzią, ściany zwrócone niezgodnie) — strony zewnętrznej nie
 *    da się ustalić: każdy trójkąt dostaje kopię z odwróconą kolejnością i przeciwną normalną.
 * Kopie i ściany odwrócone stoją na NOWYCH wierzchołkach (wierzchołek bywa wspólny dla dwóch brył). Każda ściana
 * wyniku ma normalne po stronie, w którą jest zwrócona.
 * @param {{ pos: Float32Array, nor: Float32Array, idx: Uint32Array, ton?: Float32Array | null }} s  układ okrętu
 * @returns {{ pos: Float32Array, nor: Float32Array, idx: Uint32Array, ton: Float32Array | null,
 *             bryly: number, otwarte: number, odwrocone: number, trojkatyPowielone: number, trojkatyOdwrocone: number,
 *             normalnePrzeciwne: number }}  normalnePrzeciwne — trójkąty z normalną z pliku po złej stronie (poprawione)
 */
export function scianyDwustronne(s) {
  const P = s.pos, N = s.nor, I = s.idx, T = s.ton || null;
  const nV = P.length / 3, nT = I.length / 3;
  const wynik = { pos: P, nor: N, idx: I, ton: T, bryly: 0, otwarte: 0, odwrocone: 0, trojkatyPowielone: 0, trojkatyOdwrocone: 0, normalnePrzeciwne: 0 };
  if (nT === 0) return wynik;
  const spaw = spawPoPozycji(P);
  // — krawędzie: pierwszy trójkąt krawędzi i przejścia w obie strony; trójkąty łączone przez krawędzie
  const rodzic = new Int32Array(nT);
  for (let i = 0; i < nT; i++) rodzic[i] = i;
  const znajdz = (v) => { let r = v; while (rodzic[r] !== r) r = rodzic[r]; while (rodzic[v] !== r) { const n = rodzic[v]; rodzic[v] = r; v = n; } return r; };
  const numer = new Map();                          // klucz pary wzorców → numer krawędzi
  const pierwszy = new Int32Array(nT * 3), wPrzod = new Uint16Array(nT * 3), wTyl = new Uint16Array(nT * 3);
  const zdegenerowany = new Uint8Array(nT);
  let nK = 0;
  for (let t = 0; t < nT; t++) {
    const a = spaw[I[t * 3]], b = spaw[I[t * 3 + 1]], c = spaw[I[t * 3 + 2]];
    if (a === b || b === c || c === a) { zdegenerowany[t] = 1; continue; }
    for (let e = 0; e < 3; e++) {
      const x = e === 0 ? a : e === 1 ? b : c, y = e === 0 ? b : e === 1 ? c : a;
      const klucz = x < y ? x * KLUCZ_KRAWEDZI + y : y * KLUCZ_KRAWEDZI + x;
      let k = numer.get(klucz);
      if (k === undefined) { k = nK++; numer.set(klucz, k); pierwszy[k] = t; }
      else { const r1 = znajdz(pierwszy[k]), r2 = znajdz(t); if (r1 !== r2) rodzic[r2] = r1; }
      if (x < y) { if (wPrzod[k] < 65535) wPrzod[k]++; } else if (wTyl[k] < 65535) wTyl[k]++;
    }
  }
  const otwarta = new Uint8Array(nT);
  for (let k = 0; k < nK; k++) if (wPrzod[k] !== 1 || wTyl[k] !== 1) otwarta[znajdz(pierwszy[k])] = 1;
  // — objętość ze znakiem brył zamkniętych
  const obj = new Float64Array(nT);
  for (let t = 0; t < nT; t++) {
    if (zdegenerowany[t]) continue;
    const r = znajdz(t);
    if (otwarta[r]) continue;
    const ia = I[t * 3], ib = I[t * 3 + 1], ic = I[t * 3 + 2];
    const ax = P[ia * 3], ay = P[ia * 3 + 1], az = P[ia * 3 + 2];
    const bx = P[ib * 3], by = P[ib * 3 + 1], bz = P[ib * 3 + 2];
    const cx = P[ic * 3], cy = P[ic * 3 + 1], cz = P[ic * 3 + 2];
    obj[r] += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }
  // — zliczenie: 0 zostaje, 1 kopia tyłem, 2 odwrócenie
  const co = new Uint8Array(nT), jest = new Uint8Array(nT);
  let dodatkowe = 0;
  for (let t = 0; t < nT; t++) {
    if (zdegenerowany[t]) continue;
    const r = znajdz(t);
    const rodzaj = otwarta[r] ? 1 : obj[r] < -1e-9 ? 2 : 0;
    if (!jest[r]) { jest[r] = 1; wynik.bryly++; if (rodzaj === 1) wynik.otwarte++; else if (rodzaj === 2) wynik.odwrocone++; }
    co[t] = rodzaj;
    if (rodzaj === 1) dodatkowe++; else if (rodzaj === 2) wynik.trojkatyOdwrocone++;
  }
  // — wynik. Normalna ma leżeć po tej stronie ściany, którą ściana jest zwrócona (kolejność trójkąta): narożnik bierze
  //   wierzchołek z normalną z pliku albo jego kopię z normalną przeciwną. Dotyczy też ścian, które w pliku mają
  //   normalną przeciwną do kolejności wierzchołków (cienkie trójkąty z podziału wielokątów) — bez tego kopia takiej
  //   ściany była rysowana z normalną „od widza” i wychodziła czarna.
  const kopia = new Int32Array(nV).fill(-1);
  let nowe = 0, przeciwne = 0;
  let P2 = new Float32Array(nV * 6), N2 = new Float32Array(nV * 6), T2 = T ? new Float32Array(nV * 2) : null;
  P2.set(P); N2.set(N);
  if (T2) T2.set(T);
  const wez = (v, przeciwna) => {
    if (!przeciwna) return v;
    let k = kopia[v];
    if (k < 0) {
      k = nV + nowe++;
      kopia[v] = k;
      P2[k * 3] = P[v * 3]; P2[k * 3 + 1] = P[v * 3 + 1]; P2[k * 3 + 2] = P[v * 3 + 2];
      N2[k * 3] = 0 - N[v * 3]; N2[k * 3 + 1] = 0 - N[v * 3 + 1]; N2[k * 3 + 2] = 0 - N[v * 3 + 2];
      if (T2) T2[k] = T[v];
    }
    return k;
  };
  const I2 = new Uint32Array((nT + dodatkowe) * 3);
  let j = 0;
  for (let t = 0; t < nT; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    // normalna wierzchołka przeciwna do strony, w którą patrzy trójkąt o kolejności z pliku?
    const sa = fx * N[a * 3] + fy * N[a * 3 + 1] + fz * N[a * 3 + 2] < 0;
    const sb = fx * N[b * 3] + fy * N[b * 3 + 1] + fz * N[b * 3 + 2] < 0;
    const sc = fx * N[c * 3] + fy * N[c * 3 + 1] + fz * N[c * 3 + 2] < 0;
    if (sa || sb || sc) przeciwne++;
    if (co[t] !== 2) { I2[j++] = wez(a, sa); I2[j++] = wez(b, sb); I2[j++] = wez(c, sc); }
    if (co[t] !== 0) { I2[j++] = wez(a, !sa); I2[j++] = wez(c, !sc); I2[j++] = wez(b, !sb); }
  }
  wynik.normalnePrzeciwne = przeciwne;
  if (nowe === 0 && dodatkowe === 0 && wynik.trojkatyOdwrocone === 0) return wynik;
  wynik.pos = P2.slice(0, (nV + nowe) * 3); wynik.nor = N2.slice(0, (nV + nowe) * 3); wynik.idx = I2; wynik.ton = T2 ? T2.slice(0, nV + nowe) : null;
  wynik.trojkatyPowielone = dodatkowe;
  return wynik;
}

// ------------------------------------------------------------------------------------------------------- podział

/**
 * Dzieli krawędzie dłuższe niż `maxDl` (wierzchołek w połowie, do skutku). Siatka zostaje spójna: decyzja zależy tylko
 * od długości krawędzi, środek liczy się symetrycznie, więc trójkąty po obu stronach krawędzi (także z powielonymi
 * wierzchołkami) dostają ten sam punkt. Normalna i ton środka — średnia końców.
 * @param {{ pos: Float32Array, nor: Float32Array, idx: Uint32Array, ton?: Float32Array | null }} s
 * @param {number} maxDl  próg [j.]; ≤ 0 — bez zmian
 * @returns {{ pos: Float32Array, nor: Float32Array, idx: Uint32Array, ton: Float32Array | null, przejscia: number }}
 */
export function podzielDlugieKrawedzie(s, maxDl) {
  let P = s.pos, N = s.nor, T = s.ton || null, I = s.idx;
  if (!(maxDl > 0) || I.length < 3) return { pos: P, nor: N, idx: I, ton: T, przejscia: 0 };
  const max2 = maxDl * maxDl;
  let nV = P.length / 3, poj = nV, wlasne = false;
  const rosnij = (ile) => {
    if (wlasne && nV + ile <= poj) return;
    let p = Math.max(poj, 64);
    while (p < nV + ile) p *= 2;
    const P2 = new Float32Array(p * 3); P2.set(P.subarray(0, nV * 3)); P = P2;
    const N2 = new Float32Array(p * 3); N2.set(N.subarray(0, nV * 3)); N = N2;
    if (T) { const T2 = new Float32Array(p); T2.set(T.subarray(0, nV)); T = T2; }
    poj = p; wlasne = true;
  };
  let przejscia = 0;
  for (; przejscia < PRZEJSCIA_MAX; przejscia++) {
    const nT = I.length / 3;
    const srodek = new Int32Array(I.length).fill(-1);
    const mapa = new Map();
    let ile = 0;
    for (let t = 0; t < nT; t++) {
      for (let e = 0; e < 3; e++) {
        const a = I[t * 3 + e], b = I[t * 3 + (e === 2 ? 0 : e + 1)];
        const dx = P[a * 3] - P[b * 3], dy = P[a * 3 + 1] - P[b * 3 + 1], dz = P[a * 3 + 2] - P[b * 3 + 2];
        if (!(dx * dx + dy * dy + dz * dz > max2)) continue;
        const klucz = a < b ? a * KLUCZ_KRAWEDZI + b : b * KLUCZ_KRAWEDZI + a;
        let v = mapa.get(klucz);
        if (v === undefined) {
          rosnij(1);
          v = nV++;
          P[v * 3] = (P[a * 3] + P[b * 3]) * 0.5; P[v * 3 + 1] = (P[a * 3 + 1] + P[b * 3 + 1]) * 0.5; P[v * 3 + 2] = (P[a * 3 + 2] + P[b * 3 + 2]) * 0.5;
          let nx = N[a * 3] + N[b * 3], ny = N[a * 3 + 1] + N[b * 3 + 1], nz = N[a * 3 + 2] + N[b * 3 + 2];
          const d = Math.sqrt(nx * nx + ny * ny + nz * nz);
          if (d > 1e-9) { nx /= d; ny /= d; nz /= d; } else { nx = N[a * 3]; ny = N[a * 3 + 1]; nz = N[a * 3 + 2]; }
          N[v * 3] = nx; N[v * 3 + 1] = ny; N[v * 3 + 2] = nz;
          if (T) T[v] = (T[a] + T[b]) * 0.5;
          mapa.set(klucz, v);
        }
        srodek[t * 3 + e] = v;
        ile++;
      }
    }
    if (ile === 0) break;
    const J = new Uint32Array((nT + ile) * 3);
    let j = 0;
    const tr = (a, b, c) => { J[j++] = a; J[j++] = b; J[j++] = c; };
    const odl2 = (a, b) => {
      const dx = P[a * 3] - P[b * 3], dy = P[a * 3 + 1] - P[b * 3 + 1], dz = P[a * 3 + 2] - P[b * 3 + 2];
      return dx * dx + dy * dy + dz * dz;
    };
    for (let t = 0; t < nT; t++) {
      let a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
      let mab = srodek[t * 3], mbc = srodek[t * 3 + 1], mca = srodek[t * 3 + 2];
      const k = (mab >= 0 ? 1 : 0) + (mbc >= 0 ? 1 : 0) + (mca >= 0 ? 1 : 0);
      if (k === 0) { tr(a, b, c); continue; }
      if (k === 3) { tr(a, mab, mca); tr(mab, b, mbc); tr(mca, mbc, c); tr(mab, mbc, mca); continue; }
      if (k === 1) {
        // obrót tak, żeby dzielona była krawędź a–b
        if (mbc >= 0) { const x = a; a = b; b = c; c = x; mab = mbc; } else if (mca >= 0) { const x = b; b = a; a = c; c = x; mab = mca; }
        tr(a, mab, c); tr(mab, b, c);
        continue;
      }
      // k === 2: obrót tak, żeby NIE była dzielona krawędź c–a
      if (mab < 0) { const x = a; a = b; b = c; c = x; mab = mbc; mbc = mca; } else if (mbc < 0) { const x = b; b = a; a = c; c = x; mbc = mab; mab = mca; }
      tr(mab, b, mbc);
      if (odl2(a, mbc) <= odl2(mab, c)) { tr(a, mab, mbc); tr(a, mbc, c); } else { tr(a, mab, c); tr(mab, mbc, c); }
    }
    I = J;
  }
  if (wlasne) {
    P = P.slice(0, nV * 3); N = N.slice(0, nV * 3);
    if (T) T = T.slice(0, nV);
  }
  return { pos: P, nor: N, idx: I, ton: T, przejscia };
}

// --------------------------------------------------------------------------------------------------------- lampy

const LAMPY_OCZKO = 8;               // oczko kraty ścian [j.]
const LAMPY_ZASIEG = 3;              // o tyle rozszerzone pudło ściany w kracie = największa odległość szukania [j.]
const LAMPY_WARSTWY = ['pancerz', 'detal'];

/** Kwadrat odległości punktu od trójkąta (najbliższy punkt trójkąta — Ericson, „Real-Time Collision Detection” 5.1.5). */
export function odlegloscOdTrojkata2(px, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz) {
  const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  let qx, qy, qz;
  if (d1 <= 0 && d2 <= 0) { qx = ax; qy = ay; qz = az; }
  else {
    const bpx = px - bx, bpy = py - by, bpz = pz - bz;
    const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) { qx = bx; qy = by; qz = bz; }
    else {
      const vc = d1 * d4 - d3 * d2;
      if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); qx = ax + v * abx; qy = ay + v * aby; qz = az + v * abz; }
      else {
        const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
        const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
        if (d6 >= 0 && d5 <= d6) { qx = cx; qy = cy; qz = cz; }
        else {
          const vb = d5 * d2 - d1 * d6;
          if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); qx = ax + w * acx; qy = ay + w * acy; qz = az + w * acz; }
          else {
            const va = d3 * d6 - d5 * d4;
            if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
              const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
              qx = bx + w * (cx - bx); qy = by + w * (cy - by); qz = bz + w * (cz - bz);
            } else {
              const m = va + vb + vc;
              if (!(Math.abs(m) > 1e-30)) { qx = ax; qy = ay; qz = az; }
              else { const v = vb / m, w = vc / m; qx = ax + abx * v + acx * w; qy = ay + aby * v + acy * w; qz = az + abz * v + acz * w; }
            }
          }
        }
      }
    }
  }
  const dx = px - qx, dy = py - qy, dz = pz - qz;
  return dx * dx + dy * dy + dz * dz;
}

/** Krata XY ścian (trójkątów) rekordów: komórka → lista (numer rekordu · 2^22 + numer trójkąta). */
function indeksScian(rekordy) {
  const krata = new Map();
  for (let ri = 0; ri < rekordy.length; ri++) {
    const P = rekordy[ri].pos, I = rekordy[ri].idx;
    for (let t = 0; t < I.length / 3 && t < 4194304; t++) {
      const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
      const x0 = Math.floor((Math.min(P[a], P[b], P[c]) - LAMPY_ZASIEG) / LAMPY_OCZKO), x1 = Math.floor((Math.max(P[a], P[b], P[c]) + LAMPY_ZASIEG) / LAMPY_OCZKO);
      const y0 = Math.floor((Math.min(P[a + 1], P[b + 1], P[c + 1]) - LAMPY_ZASIEG) / LAMPY_OCZKO), y1 = Math.floor((Math.max(P[a + 1], P[b + 1], P[c + 1]) + LAMPY_ZASIEG) / LAMPY_OCZKO);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const klucz = (x + 32768) * 65536 + (y + 32768);
        let l = krata.get(klucz);
        if (!l) { l = []; krata.set(klucz, l); }
        l.push(ri * 4194304 + t);
      }
    }
  }
  return { krata, rekordy };
}

/**
 * Dzieli rekord warstwy `emisja` na elementy (składowe spójne po pozycjach wierzchołków — ściany jednej lampki mają
 * osobne wierzchołki, ale wspólne naroża) i przenosi do warstwy
 * `pancerz` / `detal` te, których najbliższa ściana (w zasięgu wielkości elementu + 0,75 j., najwyżej LAMPY_ZASIEG)
 * należy do tej warstwy. Lampka na burcie, w rowie, żar dyszy — zostają w `emisja`.
 * @returns {object[]} rekordy: reszta w `emisja` i po jednym na warstwę docelową
 */
function przypnijLampy(r, indeks, st) {
  const P = r.pos, I = r.idx, nV = P.length / 3, nT = I.length / 3;
  const rodzic = new Int32Array(nV);
  for (let v = 0; v < nV; v++) rodzic[v] = v;
  const znajdz = (v) => { let k = v; while (rodzic[k] !== k) k = rodzic[k]; while (rodzic[v] !== k) { const n = rodzic[v]; rodzic[v] = k; v = n; } return k; };
  const spaw = spawPoPozycji(P);
  for (let v = 0; v < nV; v++) if (spaw[v] !== v) rodzic[v] = spaw[v];
  for (let t = 0; t < nT; t++) {
    const a = znajdz(I[t * 3]), b = znajdz(I[t * 3 + 1]);
    if (a !== b) rodzic[b] = a;
    const c = znajdz(I[t * 3 + 2]), a2 = znajdz(a);
    if (c !== a2) rodzic[c] = a2;
  }
  // środek i promień elementu (z wierzchołków użytych przez trójkąty)
  const sx = new Float64Array(nV), sy = new Float64Array(nV), sz = new Float64Array(nV), ile = new Int32Array(nV), uzyty = new Uint8Array(nV);
  for (let i = 0; i < I.length; i++) uzyty[I[i]] = 1;
  for (let v = 0; v < nV; v++) { if (!uzyty[v]) continue; const k = znajdz(v); sx[k] += P[v * 3]; sy[k] += P[v * 3 + 1]; sz[k] += P[v * 3 + 2]; ile[k]++; }
  const prom2 = new Float64Array(nV);
  for (let v = 0; v < nV; v++) {
    if (!uzyty[v]) continue;
    const k = znajdz(v);
    const dx = P[v * 3] - sx[k] / ile[k], dy = P[v * 3 + 1] - sy[k] / ile[k], dz = P[v * 3 + 2] - sz[k] / ile[k];
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > prom2[k]) prom2[k] = d2;
  }
  const cel = new Int8Array(nV).fill(-2);            // −2 nie policzony, −1 zostaje, 0… indeks w LAMPY_WARSTWY
  const wybor = (k) => {
    const cx = sx[k] / ile[k], cy = sy[k] / ile[k], cz = sz[k] / ile[k];
    const zasieg = Math.min(Math.sqrt(prom2[k]), LAMPY_ZASIEG - 0.75) + 0.75;
    const lista = indeks.krata.get((Math.floor(cx / LAMPY_OCZKO) + 32768) * 65536 + (Math.floor(cy / LAMPY_OCZKO) + 32768));
    let najl = zasieg * zasieg, warstwa = null;
    if (lista) for (let i = 0; i < lista.length; i++) {
      const ri = Math.floor(lista[i] / 4194304), t = lista[i] - ri * 4194304;
      const q = indeks.rekordy[ri], Q = q.pos, J = q.idx;
      const a = J[t * 3] * 3, b = J[t * 3 + 1] * 3, c = J[t * 3 + 2] * 3;
      const d2 = odlegloscOdTrojkata2(cx, cy, cz, Q[a], Q[a + 1], Q[a + 2], Q[b], Q[b + 1], Q[b + 2], Q[c], Q[c + 1], Q[c + 2]);
      if (d2 < najl) { najl = d2; warstwa = q.warstwa; }
    }
    st.elementy++;
    return warstwa === null ? -1 : LAMPY_WARSTWY.indexOf(warstwa);
  };
  const listy = [[], [], []];                        // [zostaje, pancerz, detal]
  for (let t = 0; t < nT; t++) {
    const k = znajdz(I[t * 3]);
    if (cel[k] === -2) { cel[k] = wybor(k); if (cel[k] >= 0) { st.przypiete++; const w = LAMPY_WARSTWY[cel[k]]; st.doWarstw[w] = (st.doWarstw[w] || 0) + 1; } }
    const l = listy[cel[k] + 1];
    l.push(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]);
    if (cel[k] >= 0) st.trojkaty++;
  }
  const wynik = [];
  for (let i = 0; i < 3; i++) {
    if (!listy[i].length) continue;
    const idx = Uint32Array.from(listy[i]);
    const widziane = new Uint8Array(nV);
    let w = 0;
    for (let j = 0; j < idx.length; j++) if (!widziane[idx[j]]) { widziane[idx[j]] = 1; w++; }
    wynik.push({ ...r, idx, warstwa: i === 0 ? r.warstwa : LAMPY_WARSTWY[i - 1], wierzcholkiPrzed: w });
  }
  return wynik;
}

// -------------------------------------------------------------------------------------------------------- części

class Kubel {
  constructor(warstwa, material, nosnik, zUkladem) {
    this.warstwa = warstwa; this.material = material; this.nosnik = nosnik || null; this.zUkladem = zUkladem;
    this.poj = 1024; this.pojI = 3072;
    this.pos = new Float32Array(this.poj * 3); this.nor = new Float32Array(this.poj * 3);
    this.dane = new Float32Array(this.poj * 4); this.dane2 = zUkladem ? new Float32Array(this.poj * 4) : null;
    this.idx = new Uint32Array(this.pojI);
    this.nV = 0; this.nI = 0;
  }

  zapewnij(dv, di) {
    if (this.nV + dv > this.poj) {
      let p = this.poj;
      while (p < this.nV + dv) p *= 2;
      const kop = (stara, k) => { const t = new Float32Array(p * k); t.set(stara.subarray(0, this.nV * k)); return t; };
      this.pos = kop(this.pos, 3); this.nor = kop(this.nor, 3); this.dane = kop(this.dane, 4);
      if (this.dane2) this.dane2 = kop(this.dane2, 4);
      this.poj = p;
    }
    if (this.nI + di > this.pojI) {
      let p = this.pojI;
      while (p < this.nI + di) p *= 2;
      const t = new Uint32Array(p); t.set(this.idx.subarray(0, this.nI)); this.idx = t;
      this.pojI = p;
    }
  }

  czesc() {
    const c = {
      warstwa: this.warstwa, material: this.material,
      pos: this.pos.slice(0, this.nV * 3), nor: this.nor.slice(0, this.nV * 3), idx: this.idx.slice(0, this.nI),
      dane: this.dane.slice(0, this.nV * 4),
    };
    if (this.nosnik) c.nosnik = this.nosnik;
    if (this.dane2) c.dane2 = this.dane2.slice(0, this.nV * 4);
    return c;
  }
}

/**
 * Fazy siatki: trójkąty płaskie i pochyłe łączone w ściany przez wspólne wierzchołki (w siatce o twardych krawędziach
 * wierzchołek należy do jednej ściany albo do ścian współpłaszczyznowych); ściana o szerokości po spadku ≤ `szerMax`
 * to faza. Liczy się na ścianę, nie na trójkąt — wąski trójkąt z podziału dużej połaci fazą nie jest.
 * @returns {Uint8Array} 1 — trójkąt fazy
 */
export function wykryjFazy(P, N, I, szerMax = FAZA_SZER_MAX) {
  const nT = I.length / 3, nV = P.length / 3;
  const faza = new Uint8Array(nT);
  if (!(szerMax > 0) || nT === 0) return faza;
  const rodzic = new Int32Array(nV).fill(-1);          // −1: wierzchołek poza ścianami pochyłymi
  const znajdz = (v) => { let r = v; while (rodzic[r] !== r) r = rodzic[r]; while (rodzic[v] !== r) { const n = rodzic[v]; rodzic[v] = r; v = n; } return r; };
  const kier = new Float32Array(nT * 3);               // kierunek spadku ściany (w jej płaszczyźnie, ku górze)
  const kandydat = new Uint8Array(nT);
  for (let t = 0; t < nT; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    let fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    const dl = Math.sqrt(fx * fx + fy * fy + fz * fz);
    if (!(dl > 1e-10)) continue;
    fx /= dl; fy /= dl; fz /= dl;
    const az = Math.abs(fz);
    if (!(az > FAZA_NZ_MIN && az < FAZA_NZ_MAX)) continue;
    // płaski: wszystkie trzy normalne wierzchołków równoległe do normalnej trójkąta (znak nie ma znaczenia)
    const da = Math.abs(fx * N[a * 3] + fy * N[a * 3 + 1] + fz * N[a * 3 + 2]);
    const db = Math.abs(fx * N[b * 3] + fy * N[b * 3 + 1] + fz * N[b * 3 + 2]);
    const dc = Math.abs(fx * N[c * 3] + fy * N[c * 3 + 1] + fz * N[c * 3 + 2]);
    if (da < COS_GLADKI || db < COS_GLADKI || dc < COS_GLADKI) continue;
    kandydat[t] = 1;
    const s = 1 / Math.sqrt(1 - fz * fz);
    kier[t * 3] = -fz * fx * s; kier[t * 3 + 1] = -fz * fy * s; kier[t * 3 + 2] = (1 - fz * fz) * s;
    if (rodzic[a] < 0) rodzic[a] = a;
    if (rodzic[b] < 0) rodzic[b] = b;
    if (rodzic[c] < 0) rodzic[c] = c;
    const ra = znajdz(a), rb = znajdz(b);
    if (ra !== rb) rodzic[rb] = ra;
    const rc = znajdz(c), r2 = znajdz(a);
    if (rc !== r2) rodzic[rc] = r2;
  }
  const mn = new Float32Array(nV).fill(Infinity), mx = new Float32Array(nV).fill(-Infinity);
  for (let t = 0; t < nT; t++) {
    if (!kandydat[t]) continue;
    const r = znajdz(I[t * 3]);
    for (let e = 0; e < 3; e++) {
      const v = I[t * 3 + e];
      const d = P[v * 3] * kier[t * 3] + P[v * 3 + 1] * kier[t * 3 + 1] + P[v * 3 + 2] * kier[t * 3 + 2];
      if (d < mn[r]) mn[r] = d;
      if (d > mx[r]) mx[r] = d;
    }
  }
  for (let t = 0; t < nT; t++) {
    if (!kandydat[t]) continue;
    const r = znajdz(I[t * 3]);
    if (mx[r] - mn[r] <= szerMax) faza[t] = 1;
  }
  return faza;
}

/**
 * Dopisuje siatkę (układ okrętu) do kubła: rodzaj lica per trójkąt, powielenie wierzchołków na granicy rodzajów,
 * opcjonalnie układ wzoru „płyta z rowkami w geometrii” (rzut pudełkowy jak w materiale, ziarno ≥ ZIARNO_BEZ_LINII).
 * Zwraca liczniki.
 */
function dopiszSiatke(k, s, o) {
  const { pos: P, nor: N, idx: I } = s;
  const T = s.ton || null;
  const nV = P.length / 3, nT = I.length / 3;
  const WAR = 16;                                   // 4 rodzaje lica × 4 rzuty wzoru (0 — bez układu, 1 z, 2 x, 3 y)
  const fazy = o.fazy > 0 ? wykryjFazy(P, N, I, o.fazy) : null;
  let ileFaz = 0;
  const nowy = new Int32Array(nV * WAR).fill(-1);
  k.zapewnij(0, I.length);
  let zdegenerowane = 0, niezgodne = 0, gladkie = 0;
  const ziarno = o.ziarno || 0, tonStaly = o.tonStaly, tonMax = o.tonMax > 0 ? o.tonMax : 1;
  for (let t = 0; t < nT; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
    const ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az;
    const vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az;
    let fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    const dl = Math.sqrt(fx * fx + fy * fy + fz * fz);
    if (!(dl > 1e-10)) { zdegenerowane++; continue; }
    fx /= dl; fy /= dl; fz /= dl;
    const da = fx * N[a * 3] + fy * N[a * 3 + 1] + fz * N[a * 3 + 2];
    const db = fx * N[b * 3] + fy * N[b * 3 + 1] + fz * N[b * 3 + 2];
    const dc = fx * N[c * 3] + fy * N[c * 3 + 1] + fz * N[c * 3 + 2];
    if (da + db + dc < 0) niezgodne++;
    const gladki = da < COS_GLADKI || db < COS_GLADKI || dc < COS_GLADKI;
    if (gladki) gladkie++;
    let lico = gladki ? LICO.BOK : rodzajLica(fz);
    if (fazy && fazy[t] === 1 && !gladki) { lico = LICO.FAZA; ileFaz++; }
    let rzut = 0;
    if (k.zUkladem && !gladki && ziarno > 0) {
      // ten sam wybór osi co rzut pudełkowy materiału pancerza (remis 45° idzie do rzutu z góry)
      const nx = Math.abs(fx), ny = Math.abs(fy), nz = Math.abs(fz);
      rzut = nz * 1.02 >= Math.max(nx, ny) ? 1 : nx >= ny * 1.02 ? 2 : 3;
    }
    const wariant = (lico === LICO.LICO ? 0 : lico === LICO.BOK ? 1 : lico === LICO.WNETRZE ? 2 : 3) * 4 + rzut;
    for (let e = 0; e < 3; e++) {
      const v = e === 0 ? a : e === 1 ? b : c;
      let w = nowy[v * WAR + wariant];
      if (w < 0) {
        k.zapewnij(1, 0);
        w = k.nV++;
        nowy[v * WAR + wariant] = w;
        const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
        k.pos[w * 3] = x; k.pos[w * 3 + 1] = y; k.pos[w * 3 + 2] = z;
        k.nor[w * 3] = N[v * 3]; k.nor[w * 3 + 1] = N[v * 3 + 1]; k.nor[w * 3 + 2] = N[v * 3 + 2];
        let ton = tonStaly;
        if (ton === undefined) { ton = T ? T[v] : 0; }
        k.dane[w * 4] = ton < -tonMax ? -tonMax : ton > tonMax ? tonMax : ton;
        k.dane[w * 4 + 1] = 1;
        k.dane[w * 4 + 2] = 0;
        k.dane[w * 4 + 3] = lico;
        if (k.dane2) {
          if (rzut === 0) { k.dane2[w * 4] = 0; k.dane2[w * 4 + 1] = 0; k.dane2[w * 4 + 2] = DALEKO_OD_KRAWEDZI; k.dane2[w * 4 + 3] = 0; }
          else {
            k.dane2[w * 4] = rzut === 2 ? y : x;
            k.dane2[w * 4 + 1] = rzut === 1 ? y : z;
            k.dane2[w * 4 + 2] = DALEKO_OD_KRAWEDZI;
            k.dane2[w * 4 + 3] = ziarno;
          }
        }
      }
      k.idx[k.nI++] = w;
    }
  }
  return { zdegenerowane, niezgodne, gladkie, fazy: ileFaz };
}

/** Normalne płaskie dla prymitywu bez normalnych: wierzchołki rozdzielone na trójkąty. */
function plaskieNormalne(pos, idx) {
  const nT = idx.length / 3;
  const P = new Float32Array(nT * 9), N = new Float32Array(nT * 9), I = new Uint32Array(nT * 3);
  for (let t = 0; t < nT; t++) {
    for (let e = 0; e < 3; e++) { const v = idx[t * 3 + e]; P[t * 9 + e * 3] = pos[v * 3]; P[t * 9 + e * 3 + 1] = pos[v * 3 + 1]; P[t * 9 + e * 3 + 2] = pos[v * 3 + 2]; I[t * 3 + e] = t * 3 + e; }
    const ux = P[t * 9 + 3] - P[t * 9], uy = P[t * 9 + 4] - P[t * 9 + 1], uz = P[t * 9 + 5] - P[t * 9 + 2];
    const vx = P[t * 9 + 6] - P[t * 9], vy = P[t * 9 + 7] - P[t * 9 + 1], vz = P[t * 9 + 8] - P[t * 9 + 2];
    let fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    const d = Math.sqrt(fx * fx + fy * fy + fz * fz);
    if (d > 1e-12) { fx /= d; fy /= d; fz /= d; } else { fx = 0; fy = 1; fz = 0; }
    for (let e = 0; e < 3; e++) { N[t * 9 + e * 3] = fx; N[t * 9 + e * 3 + 1] = fy; N[t * 9 + e * 3 + 2] = fz; }
  }
  return { pos: P, nor: N, idx: I };
}

/**
 * @typedef {Object} PrymitywGlb  Jeden prymityw (siatka jednego materiału) modelu, układ glTF.
 * @property {string} obiekt             nazwa obiektu (z przedrostkiem warstwy: „pancerz__plyta-zab”)
 * @property {{ nazwa?: string, barwa?: ArrayLike<number>, metal?: number, szorstkosc?: number, emisja?: ArrayLike<number>,
 *              alfa?: boolean, tekstura?: boolean, dwustronny?: boolean }} [material]   dwustronny — glTF `doubleSided`
 * @property {ArrayLike<number>} pos     3n
 * @property {ArrayLike<number> | null} [nor]   3n (brak — normalne płaskie z trójkątów)
 * @property {ArrayLike<number> | null} [idx]   indeksy trójkątów (brak — kolejne trójki wierzchołków)
 * @property {ArrayLike<number> | null} [ton]   n — ton wierzchołka −1…1 (z COLOR_0.r · 2 − 1)
 * @property {ArrayLike<number> | null} [macierz]  16 liczb kolumnami — macierz świata węzła (układ glTF)
 */

/**
 * Prymitywy modelu → `OkretDane` (kontrakt generatora) + `raport` adaptera.
 * @param {PrymitywGlb[]} prymitywy
 * @param {object} [o]
 * @param {string} [o.klucz]            nazwa modelu (do `spec.klucz`)
 * @param {Record<string, number> | number} [o.podzial]   próg podziału krawędzi per warstwa [j.] albo jedna liczba (0 — bez)
 * @param {boolean} [o.uklad]           true — części materiałów rodzaju `pancerz` dostają `dane2` „płyta z rowkami
 *                                      w geometrii” (bez rysowanych linii i tonów pól, ze zużyciem płyty); domyślnie bez `dane2`
 * @param {number | boolean} [o.fazy]   szerokość ściany pochyłej uznawanej za fazę [j.] (materiały rodzaju `pancerz`:
 *                                      przetarta krawędź, odpryski); true — FAZA_SZER_MAX; domyślnie bez faz
 * @param {boolean} [o.dwustronne]      false — materiały dwustronne pliku zostają jak są (jedna strona ściany);
 *                                      domyślnie ściany takich materiałów idą przez `scianyDwustronne`
 * @param {boolean} [o.lampy]           false — lampy warstwy `emisja` zostają w niej wszystkie; domyślnie element świecący
 *                                      (lampka, okno) stojący na pancerzu albo detalu przechodzi do tej warstwy
 *                                      (`przypnijLampy`) — znika i jedzie w rozbiorze razem z płytą, na której siedzi
 * @param {(obiekt: string, warstwa: string, material: string) => (string | null | undefined)} [o.nosnik]
 *                                      warstwa, z którą część jedzie w rozbiorze (domyślnie własna)
 * @param {(obiekt: string) => boolean} [o.pomin]   obiekty do pominięcia
 * @param {object[]} [o.naklejki]       naklejki z maskami alfy (wejście `naklejkiNaCzesci`) — zamieniane na geometrię
 *                                      położoną na płytach; bez tego pola prymitywy naklejek są tylko pomijane
 * @param {object | null} [o.szkielet]  treść `szkielet.json` eksportu (graf belek) → `semantyka.szkielet`
 * @returns {{ spec: object, bounds: { min: number[], max: number[] }, czesci: object[], semantyka: object, raport: object }}
 */
export function zbudujDaneModelu(prymitywy, o = {}) {
  const progi = {};
  for (const w of WARSTWY_GLB) {
    const p = typeof o.podzial === 'number' ? o.podzial : o.podzial && Number.isFinite(o.podzial[w]) ? o.podzial[w] : PODZIAL_DOMYSLNY[w];
    progi[w] = p > 0 ? p : 0;
  }
  const zUkladem = o.uklad === true;
  const dwustronne = o.dwustronne !== false;
  const stDwu = { prymitywy: 0, bryly: 0, otwarte: 0, odwrocone: 0, trojkatyPowielone: 0, trojkatyOdwrocone: 0, normalnePrzeciwne: 0 };
  const szerFazy = o.fazy === true ? FAZA_SZER_MAX : o.fazy > 0 ? o.fazy : 0;
  const kubly = new Map(), gotowe = [];
  const stW = {};
  for (const w of WARSTWY_GLB) stW[w] = { obiekty: 0, prymitywy: 0, trojkatyPrzed: 0, wierzcholkiPrzed: 0, trojkaty: 0, wierzcholki: 0 };
  const obiektyW = new Map();                        // „warstwa|obiekt” → warstwa (licznik obiektów warstwy)
  const obiekty = new Set();
  const przypnij = o.lampy !== false;
  const stM = new Map();                             // nazwa materiału GLB → { klucz, regula, trojkaty, prymitywy }
  const pominiete = [], bezWarstwy = [];
  let zdegenerowane = 0, niezgodne = 0, gladkie = 0, przejsciaMax = 0, zOdbiciem = 0, bezNormalnych = 0, fazy = 0;
  const poklad = [];                                 // (z, pole) wierzchów płyt pancerza — poziom pokładu do `spec`

  const kubel = (warstwa, material, nosnik, uklad) => {
    const klucz = `${warstwa}|${material}|${nosnik || ''}|${uklad ? 1 : 0}`;
    let k = kubly.get(klucz);
    if (k && k.nV >= CZESC_MAX) { gotowe.push(k); k = null; }
    if (!k) { k = new Kubel(warstwa, material, nosnik, uklad); kubly.set(klucz, k); }
    return k;
  };

  // — 1. prymitywy → siatki w układzie okrętu (rekordy), jeszcze bez podziału i kopii tyłem
  const rekordy = [];
  for (let pi = 0; pi < (prymitywy ? prymitywy.length : 0); pi++) {
    const p = prymitywy[pi];
    const obiekt = String(p?.obiekt ?? '');
    if (!p || !p.pos || p.pos.length < 9) { pominiete.push({ obiekt, powod: 'brak geometrii' }); continue; }
    if (czyNaklejka(obiekt)) {
      // naklejkę rysuje `naklejkiNaCzesci` (gdy wołający podał maski); sam prostokąt z teksturą nie idzie do części
      if (!Array.isArray(o.naklejki)) pominiete.push({ obiekt, powod: 'naklejka (bez maski tekstury — pominięta)' });
      continue;
    }
    if (p.material?.alfa) { pominiete.push({ obiekt, powod: `materiał przezroczysty „${p.material.nazwa || ''}”` }); continue; }
    if (o.pomin && o.pomin(obiekt)) { pominiete.push({ obiekt, powod: 'pominięty na życzenie' }); continue; }
    let { warstwa } = warstwaZNazwy(obiekt);
    if (!warstwa) { warstwa = WARSTWA_ZAPASOWA; if (!bezWarstwy.includes(obiekt) && bezWarstwy.length < 40) bezWarstwy.push(obiekt); }
    const nazwaM = String(p.material?.nazwa ?? '');
    let wpis = stM.get(nazwaM);
    if (!wpis) { wpis = { ...dobierzMaterial(nazwaM, p.material || {}), trojkaty: 0, prymitywy: 0 }; stM.set(nazwaM, wpis); }
    const material = wpis.klucz;
    const rodzaj = MATERIALY[material]?.rodzaj;

    const nW = Math.floor(p.pos.length / 3);
    let idx = p.idx && p.idx.length >= 3 ? p.idx : null;
    if (!idx) { idx = new Uint32Array(nW - (nW % 3)); for (let i = 0; i < idx.length; i++) idx[i] = i; }
    else if (!(idx instanceof Uint32Array)) idx = Uint32Array.from(idx);
    if (idx.length % 3) idx = idx.subarray(0, idx.length - (idx.length % 3));
    let pos = p.pos, nor = p.nor && p.nor.length === p.pos.length ? p.nor : null, ton = p.ton && p.ton.length === nW ? p.ton : null;
    if (!nor) {
      const pl = plaskieNormalne(pos, idx);
      if (ton) { const t2 = new Float32Array(idx.length); for (let i = 0; i < idx.length; i++) t2[i] = ton[idx[i]]; ton = t2; }
      pos = pl.pos; nor = pl.nor; idx = pl.idx;
      bezNormalnych++;
    }
    const u = naUkladOkretu(pos, nor, p.macierz || null);
    const tonF = ton ? (ton instanceof Float32Array ? ton : Float32Array.from(ton)) : null;
    if (u.znak < 0) {
      // macierz z odbiciem: kolejność trójkątów odwrócona tu, żeby dalej szła już zwykła siatka
      zOdbiciem++;
      const odw = new Uint32Array(idx.length);
      for (let i = 0; i < idx.length; i += 3) { odw[i] = idx[i]; odw[i + 1] = idx[i + 2]; odw[i + 2] = idx[i + 1]; }
      idx = odw;
    }
    if (warstwa === 'pancerz' && rodzaj === 'pancerz') {
      // wierzchy płyt (normalna z pliku w górę) — z siatki PRZED kopiami tyłem: kopia spodu płyty też patrzy w górę
      const q = u.pos, nn = u.nor;
      for (let i = 0; i < idx.length; i += 3) {
        const a = idx[i], b = idx[i + 1], c = idx[i + 2];
        if (!(nn[a * 3 + 2] > 0.9 && nn[b * 3 + 2] > 0.9 && nn[c * 3 + 2] > 0.9)) continue;
        const pole = Math.abs((q[b * 3] - q[a * 3]) * (q[c * 3 + 1] - q[a * 3 + 1]) - (q[b * 3 + 1] - q[a * 3 + 1]) * (q[c * 3] - q[a * 3])) * 0.5;
        if (pole > 0) poklad.push([(q[a * 3 + 2] + q[b * 3 + 2] + q[c * 3 + 2]) / 3, pole]);
      }
    }
    rekordy.push({ obiekt, warstwa, wpis, material, rodzaj, dwustronny: p.material?.dwustronny === true, pos: u.pos, nor: u.nor, idx, ton: tonF });
  }

  // — 2. lampy warstwy `emisja` stojące na pancerzu albo detalu przechodzą do tej warstwy (znikają i jadą razem z nią)
  const stLamp = przypnij ? { elementy: 0, przypiete: 0, trojkaty: 0, doWarstw: {} } : null;
  const doDopisania = [];
  if (przypnij && rekordy.some((r) => r.warstwa === 'emisja') && rekordy.some((r) => r.warstwa !== 'emisja')) {
    const indeks = indeksScian(rekordy.filter((r) => r.warstwa !== 'emisja' && r.rodzaj !== 'emisja'));
    for (const r of rekordy) {
      if (r.warstwa !== 'emisja') { doDopisania.push(r); continue; }
      const podzial = przypnijLampy(r, indeks, stLamp);
      for (const q of podzial) doDopisania.push(q);
    }
  } else for (const r of rekordy) doDopisania.push(r);

  // — 3. kopie tyłem, podział krawędzi, kubły
  for (const r of doDopisania) {
    const { obiekt, warstwa, wpis, material, rodzaj } = r;
    const przed = { trojkaty: r.idx.length / 3, wierzcholki: r.wierzcholkiPrzed ?? r.pos.length / 3 };
    let siatka = { pos: r.pos, nor: r.nor, idx: r.idx, ton: r.ton };
    if (dwustronne && r.dwustronny) {
      const d = scianyDwustronne(siatka);
      siatka = { pos: d.pos, nor: d.nor, idx: d.idx, ton: d.ton };
      stDwu.prymitywy++; stDwu.bryly += d.bryly; stDwu.otwarte += d.otwarte; stDwu.odwrocone += d.odwrocone;
      stDwu.trojkatyPowielone += d.trojkatyPowielone; stDwu.trojkatyOdwrocone += d.trojkatyOdwrocone; stDwu.normalnePrzeciwne += d.normalnePrzeciwne;
    }
    const tonS = siatka.ton;
    const s = podzielDlugieKrawedzie(siatka, progi[warstwa]);
    if (s.przejscia > przejsciaMax) przejsciaMax = s.przejscia;

    const nosnik0 = o.nosnik ? o.nosnik(obiekt, warstwa, material) : null;
    const nosnik = typeof nosnik0 === 'string' && nosnik0 !== warstwa && WARSTWY.includes(nosnik0) ? nosnik0 : null;
    const uklad = zUkladem && rodzaj === 'pancerz';
    const k = kubel(warstwa, material, nosnik, uklad);
    const v0 = k.nV, i0 = k.nI;
    const licz = dopiszSiatke(k, s, {
      // emisja: ton steruje jasnością lampki (−1 = zgaszona) — zawsze 0; bez COLOR_0: stała na obiekt z haszu nazwy
      tonStaly: rodzaj === 'emisja' ? 0 : tonS ? undefined : tonZNazwy(obiekt),
      tonMax: rodzaj === 'pancerz' ? TON_MAX_PANCERZA : 1,
      fazy: rodzaj === 'pancerz' ? szerFazy : 0,
      ziarno: uklad ? ZIARNO_BEZ_LINII + (hashNapis(obiekt) % 4096) : 0,
    });
    zdegenerowane += licz.zdegenerowane; niezgodne += licz.niezgodne; gladkie += licz.gladkie; fazy += licz.fazy;
    const trojkaty = (k.nI - i0) / 3;
    const st = stW[warstwa];
    st.prymitywy++; st.trojkatyPrzed += przed.trojkaty; st.wierzcholkiPrzed += przed.wierzcholki;
    st.trojkaty += trojkaty; st.wierzcholki += k.nV - v0;
    const kluczOb = `${warstwa}|${obiekt}`;
    if (!obiektyW.has(kluczOb)) { obiektyW.set(kluczOb, warstwa); st.obiekty++; }
    obiekty.add(obiekt);
    wpis.trojkaty += trojkaty; wpis.prymitywy++;
  }

  // — części: w kolejności warstw kontraktu, potem materiału (stała kolejność = te same bajty przy tym samym pliku)
  for (const k of kubly.values()) gotowe.push(k);
  const czesci = gotowe.filter((k) => k.nI > 0).map((k) => k.czesc());
  let stNaklejek = null;
  if (Array.isArray(o.naklejki) && o.naklejki.length) {
    const wynik = naklejkiNaCzesci(o.naklejki, czesci, { oczko: o.oczkoNaklejek });
    stNaklejek = wynik.raport;
    for (const c of wynik.czesci) czesci.push(c);
  }
  const kolej = (c) => WARSTWY.indexOf(c.warstwa);
  czesci.sort((a, b) => kolej(a) - kolej(b) || (a.material < b.material ? -1 : a.material > b.material ? 1 : 0) || 0);

  // — pudło
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const c of czesci) {
    const q = c.pos;
    for (let i = 0; i < q.length; i += 3) {
      for (let d = 0; d < 3; d++) { const v = q[i + d]; if (v < min[d]) min[d] = v; if (v > max[d]) max[d] = v; }
    }
  }
  if (!(max[0] > min[0])) { min[0] = min[1] = min[2] = -1; max[0] = max[1] = max[2] = 1; }

  // — specyfikacja: wymiary z pudła, pokład pancerza = mediana (ważona polem) wysokości wierzchów płyt
  let zPoklad = max[2];
  if (poklad.length) {
    poklad.sort((a, b) => a[0] - b[0]);
    let suma = 0;
    for (const q of poklad) suma += q[1];
    let s = 0;
    for (const q of poklad) { s += q[1]; if (s >= suma * 0.5) { zPoklad = q[0]; break; } }
  }
  const zKil = min[2];
  if (!(zPoklad > zKil + 1e-3)) zPoklad = max[2] > zKil + 1e-3 ? max[2] : zKil + 1;
  const H = zPoklad - zKil;
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const spec = normalizujSpec({
    klucz: String(o.klucz || 'model-glb'),
    L: r3(Math.max(max[0] - min[0], 1e-3)), W: r3(Math.max(max[1] - min[1], 1e-3)), H: r3(H),
    zKil: r3(zKil), zPoklad: r3(zKil) + r3(H),
    glebokoscRowu: Math.min(SPEC_DOMYSLNY.glebokoscRowu, r3(H * 0.54)),
    zrodlo: 'glb',
  });

  const semantyka = { masy: [], plyty: [], rowy: { wezly: [], odcinki: [] }, wregi: [], gniazda: [] };
  let szkielet = null;
  if (o.szkielet) {
    szkielet = szkieletZJson(o.szkielet);
    if (szkielet) semantyka.szkielet = szkielet;
  }

  let trojkaty = 0, wierzcholki = 0, trojkatyPrzed = 0, wierzcholkiPrzed = 0;
  for (const w of WARSTWY_GLB) { trojkaty += stW[w].trojkaty; wierzcholki += stW[w].wierzcholki; trojkatyPrzed += stW[w].trojkatyPrzed; wierzcholkiPrzed += stW[w].wierzcholkiPrzed; }
  const raport = {
    prymitywy: prymitywy ? prymitywy.length : 0, obiekty: obiekty.size, czesci: czesci.length,
    trojkatyPrzed, wierzcholkiPrzed, trojkaty, wierzcholki,
    warstwy: stW,
    podzial: { progi, przejsciaMax },
    materialy: [...stM].map(([zrodlo, m]) => ({ zrodlo, klucz: m.klucz, regula: m.regula, trojkaty: m.trojkaty, prymitywy: m.prymitywy }))
      .sort((a, b) => (a.zrodlo < b.zrodlo ? -1 : a.zrodlo > b.zrodlo ? 1 : 0)),
    pominiete, bezWarstwy,
    geometria: { zdegenerowane, normalnaPrzeciwNawinieciu: niezgodne, trojkatyGladkie: gladkie, trojkatyFaz: fazy, prymitywyZOdbiciem: zOdbiciem, prymitywyBezNormalnych: bezNormalnych },
    uklad: zUkladem, fazy: szerFazy, dwustronne: dwustronne ? stDwu : null, lampy: stLamp,
    pudlo: { min: min.map(r3), max: max.map(r3) }, zPoklad: r3(zPoklad),
    szkielet: szkielet ? { wezly: szkielet.wezly.length / 3, belki: szkielet.belki.length } : null,
    naklejki: stNaklejek,
  };
  // — ŁADOWNIE (ładunek rudy, `dema/statki-3d/ladunek/`): pudła obiektów kontenerów (nazwa z „kontener-”) w układzie okrętu;
  //   w raporcie — kontrakt OkretDane (pola danych) bez zmian
  raport.ladownie = pudlaKontenerow(rekordy).map((b) => ({ obiekt: b.obiekt, min: b.min.map(r3), max: b.max.map(r3) }));
  return { spec, bounds: { min, max }, czesci, semantyka, raport };
}

// ------------------------------------------------------------------------------------------------------ naklejki

/**
 * Materiał naklejki: ciemna farba malowana na płycie (pierwszy klucz z listy, który jest w `MATERIALY`).
 * `maszynownia` (ciemna, matowa, graf metalu bez wzorów paneli) daje napis grafitowy jak na obrazie-wzorze.
 */
const MATERIALY_NAKLEJKI = ['pancerzPas', 'maszynownia', 'kabel', 'pancerzCiemny'];
const NAKLEJKA_OCZKO = 0.125;      // bok komórki maski [j.] (obraz tekstury uśredniany do tej gęstości)
const NAKLEJKA_NAD = 0.06;         // wysokość farby nad powierzchnią płyty [j.] (głębia: ortho 24 bity ≈ 5e-5 j.)
const NAKLEJKA_KWANT = 0.05;       // kwant wysokości przy łączeniu komórek w prostokąty [j.]
const NAKLEJKA_MAPA = 0.5;         // oczko mapy wysokości płyty pod naklejką [j.]

/**
 * Naklejki (prostokąt z teksturą z alfą nad płytą) → geometria: maska alfy uśredniona do komórek ~0,125 j., komórki
 * zapalone łączone w prostokąty (ciągi w wierszu, potem w pionie), każdy prostokąt położony tuż NAD powierzchnią
 * pancerza pod nim (mapa wysokości z części warstwy `pancerz` — farba leży na podniesionych panelach i w kieszeniach,
 * nie wisi nad płytą i nie rzuca osobnego cienia). Bez tekstur i bez nowego materiału: farba to istniejący ciemny klucz
 * (`MATERIALY_NAKLEJKI`).
 * Część jedzie w rozbiorze z pancerzem (`nosnik`), widoczność z warstwy `detal`. Część NIE niesie układu płyty
 * (`dane2`): z układem „płyta z rowkami w geometrii” materiał przeciera ciemną farbę do jasnej w skupiskach i z napisu
 * znikały całe litery — naklejka ma zostać czytelna jak w pliku.
 * @param {{ obiekt: string, pos: ArrayLike<number>, uv: ArrayLike<number>, macierz?: ArrayLike<number> | null,
 *           maska: { szer: number, wys: number, alfa: Uint8Array } | null }[]} naklejki
 *        pos / macierz w układzie glTF; uv jak w glTF (v = 0 to GÓRNY wiersz obrazu); maska: wiersz 0 = góra obrazu
 * @param {object[]} czesci   części okrętu (układ okrętu) — z nich powierzchnia płyt
 * @param {{ oczko?: number }} [o]  oczko — bok komórki maski [j.]
 * @returns {{ czesci: object[], raport: { naklejki: number, pominiete: string[], prostokaty: number, trojkaty: number, komorki: number, bezPlyty: number } }}
 */
export function naklejkiNaCzesci(naklejki, czesci, o = {}) {
  const raport = { naklejki: 0, pominiete: [], prostokaty: 0, trojkaty: 0, komorki: 0, bezPlyty: 0 };
  const material = MATERIALY_NAKLEJKI.find((k) => Object.hasOwn(MATERIALY, k));
  if (!material || !Array.isArray(naklejki) || !naklejki.length) return { czesci: [], raport };
  const oczko = o.oczko > 0 ? o.oczko : NAKLEJKA_OCZKO;
  const plyty = (czesci || []).filter((c) => c.warstwa === 'pancerz');
  const P = [], I = [];
  const pomin = (n, powod) => { if (raport.pominiete.length < 40) raport.pominiete.push(`${n.obiekt}: ${powod}`); };

  for (const n of naklejki) {
    if (!n || !n.maska || !(n.maska.szer > 0) || !n.pos || n.pos.length < 9 || !n.uv || n.uv.length * 3 < n.pos.length * 2) { if (n) pomin(n, 'brak maski alfy, pozycji albo uv'); continue; }
    const pos = naUkladOkretu(n.pos, null, n.macierz || null).pos;
    const uv = n.uv, nW = pos.length / 3;
    // odwzorowanie afiniczne uv → pozycja z trzech wierzchołków o największym polu w uv
    let i1 = -1, i2 = -1, detNaj = 0;
    for (let a = 1; a < nW; a++) for (let b = a + 1; b < nW; b++) {
      const det = (uv[a * 2] - uv[0]) * (uv[b * 2 + 1] - uv[1]) - (uv[b * 2] - uv[0]) * (uv[a * 2 + 1] - uv[1]);
      if (Math.abs(det) > Math.abs(detNaj)) { detNaj = det; i1 = a; i2 = b; }
    }
    if (!(Math.abs(detNaj) > 1e-9)) { pomin(n, 'zdegenerowane uv'); continue; }
    const du1 = uv[i1 * 2] - uv[0], dv1 = uv[i1 * 2 + 1] - uv[1], du2 = uv[i2 * 2] - uv[0], dv2 = uv[i2 * 2 + 1] - uv[1];
    const A = [0, 0, 0], B = [0, 0, 0], P0 = [0, 0, 0];
    for (let d = 0; d < 3; d++) {
      const p1 = pos[i1 * 3 + d] - pos[d], p2 = pos[i2 * 3 + d] - pos[d];
      A[d] = (p1 * dv2 - p2 * dv1) / detNaj;
      B[d] = (p2 * du1 - p1 * du2) / detNaj;
      P0[d] = pos[d] - uv[0] * A[d] - uv[1] * B[d];           // pozycja dla uv = (0, 0)
    }
    const dlA = Math.sqrt(A[0] * A[0] + A[1] * A[1]), dlB = Math.sqrt(B[0] * B[0] + B[1] * B[1]);
    if (!(dlA > 1e-6 && dlB > 1e-6)) { pomin(n, 'naklejka pionowa albo zerowa'); continue; }
    const { szer: W, wys: H, alfa } = n.maska;
    const nx = Math.max(1, Math.min(W, Math.round(dlA / oczko))), ny = Math.max(1, Math.min(H, Math.round(dlB / oczko)));
    // komórki: średnia alfy z bloku tekseli ≥ połowa
    const kom = new Uint8Array(nx * ny);
    let zapalone = 0;
    for (let cy = 0; cy < ny; cy++) {
      const y0 = Math.floor((cy * H) / ny), y1 = Math.max(y0 + 1, Math.floor(((cy + 1) * H) / ny));
      for (let cx = 0; cx < nx; cx++) {
        const x0 = Math.floor((cx * W) / nx), x1 = Math.max(x0 + 1, Math.floor(((cx + 1) * W) / nx));
        let s = 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) s += alfa[y * W + x];
        if (s >= 127.5 * (x1 - x0) * (y1 - y0)) { kom[cy * nx + cx] = 1; zapalone++; }
      }
    }
    if (!zapalone) { pomin(n, 'pusta maska'); continue; }
    // powierzchnia płyt pod naklejką
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity, bz0 = Infinity, bz1 = -Infinity;
    for (let i = 0; i < nW; i++) {
      bx0 = Math.min(bx0, pos[i * 3]); bx1 = Math.max(bx1, pos[i * 3]);
      by0 = Math.min(by0, pos[i * 3 + 1]); by1 = Math.max(by1, pos[i * 3 + 1]);
      bz0 = Math.min(bz0, pos[i * 3 + 2]); bz1 = Math.max(bz1, pos[i * 3 + 2]);
    }
    const dno = bz0 - 1000;
    const mapa = plyty.length
      ? zbudujMapeWysokosci(plyty, { min: [bx0, by0, bz0], max: [bx1, by1, bz1] }, { krok: NAKLEJKA_MAPA, warstwy: null, dno })
      : null;
    const wys = new Int32Array(nx * ny);             // wysokość komórki w kwantach; BRAK — bez płyty pod spodem
    const BRAK = -2147483648;
    for (let cy = 0; cy < ny; cy++) for (let cx = 0; cx < nx; cx++) {
      const m = cy * nx + cx;
      if (!kom[m]) { wys[m] = BRAK; continue; }
      const u = (cx + 0.5) / nx, v = (cy + 0.5) / ny;
      const x = P0[0] + u * A[0] + v * B[0], y = P0[1] + u * A[1] + v * B[1];
      let z = P0[2] + u * A[2] + v * B[2];
      if (mapa) {
        const ix = Math.floor((x - mapa.x0) / mapa.krok), iy = Math.floor((y - mapa.y0) / mapa.krok);
        const h = ix >= 0 && iy >= 0 && ix < mapa.nx && iy < mapa.ny ? mapa.d[iy * mapa.nx + ix] : dno;
        // bez płyty pod spodem albo płyta wyżej niż sama naklejka (nawis innej bryły) — komórka zostaje pusta
        if (!(h > dno + 1) || h > z + 0.5) { wys[m] = BRAK; raport.bezPlyty++; continue; }
        z = h + NAKLEJKA_NAD;
      }
      wys[m] = Math.round(z / NAKLEJKA_KWANT);
      raport.komorki++;
    }
    // prostokąty: ciągi komórek tej samej wysokości w wierszu, przedłużane w dół, gdy następny wiersz ma taki sam ciąg
    const obieg = A[0] * B[1] - A[1] * B[0] >= 0;    // (u, v) → (x, y) zachowuje obieg?
    const prostokat = (c0, c1, r0, r1, hq) => {
      const z = hq * NAKLEJKA_KWANT;
      const v0 = P.length / 3;
      const rog = (cu, cv) => {
        const u = cu / nx, v = cv / ny;
        const x = P0[0] + u * A[0] + v * B[0], y = P0[1] + u * A[1] + v * B[1];
        P.push(x, y, z);
      };
      rog(c0, r0); rog(c1, r0); rog(c1, r1); rog(c0, r1);
      if (obieg) I.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3); else I.push(v0, v0 + 2, v0 + 1, v0, v0 + 3, v0 + 2);
      raport.prostokaty++;
    };
    let otwarte = new Map();                          // „c0|c1|hq” → wiersz początku
    for (let cy = 0; cy <= ny; cy++) {
      const teraz = new Map();
      if (cy < ny) {
        for (let cx = 0; cx < nx;) {
          const hq = wys[cy * nx + cx];
          if (hq === BRAK) { cx++; continue; }
          let c1 = cx + 1;
          while (c1 < nx && wys[cy * nx + c1] === hq) c1++;
          const klucz = `${cx}|${c1}|${hq}`;
          teraz.set(klucz, otwarte.has(klucz) ? otwarte.get(klucz) : cy);
          cx = c1;
        }
      }
      for (const [klucz, r0] of otwarte) {
        if (teraz.has(klucz)) continue;
        const [c0, c1, hq] = klucz.split('|').map(Number);
        prostokat(c0, c1, r0, cy, hq);
      }
      otwarte = teraz;
    }
    raport.naklejki++;
  }

  const nV = P.length / 3;
  if (!nV) return { czesci: [], raport };
  const pos = Float32Array.from(P), nor = new Float32Array(nV * 3), dane = new Float32Array(nV * 4);
  for (let i = 0; i < nV; i++) { nor[i * 3 + 2] = 1; dane[i * 4 + 1] = 1; dane[i * 4 + 3] = LICO.LICO; }
  const czesc = { warstwa: 'detal', material, nosnik: 'pancerz', pos, nor, idx: Uint32Array.from(I), dane };
  raport.trojkaty = I.length / 3;
  raport.material = material;
  return { czesci: [czesc], raport };
}

/**
 * `szkielet.json` eksportu (osie belek kratownicy w układzie okrętu) → `semantyka.szkielet` z kontraktu:
 * { wezly: Float32Array(3n), belki: [{ a, b, klasa, masa, przekroj }] }. Zły plik → null.
 */
export function szkieletZJson(json) {
  if (!json || !Array.isArray(json.wezly) || !Array.isArray(json.belki)) return null;
  const n = json.wezly.length;
  const wezly = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const w = json.wezly[i];
    if (!w || !(Number.isFinite(w[0]) && Number.isFinite(w[1]) && Number.isFinite(w[2]))) return null;
    wezly[i * 3] = w[0]; wezly[i * 3 + 1] = w[1]; wezly[i * 3 + 2] = w[2];
  }
  const belki = [];
  for (const b of json.belki) {
    if (!b || !Number.isInteger(b.a) || !Number.isInteger(b.b) || b.a < 0 || b.b < 0 || b.a >= n || b.b >= n || b.a === b.b) continue;
    belki.push({ a: b.a, b: b.b, klasa: String(b.klasa ?? ''), masa: String(b.masa ?? ''), przekroj: b.przekroj ?? null });
  }
  const out = { wezly, belki };
  if (json.przekroje && typeof json.przekroje === 'object') out.przekroje = { ...json.przekroje };
  if (Number.isFinite(json.skladoweSpojne)) out.skladoweSpojne = json.skladoweSpojne;
  return out;
}
