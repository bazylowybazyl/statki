// City builder — ZABUDOWA STREFY wg typu i poziomu (etap 1: budynki od razu, bez wzrostu w czasie). Wynik zależy tylko
// od strefy (kształt, front, oś, typ, poziom), jej klucza i ziarna miasta. Czysty JS, bez three, DOM i Math.random.
//
//  - mieszkaniowa: pierzeja gięta z elementów `lz-pz-…` (`zabudujStrefeLukami` z frontem przy drogach strefy), klasy
//    wysokości jak poziomy zabudowy miasta generowanego (`POZIOMY_ZABUDOWY`: 1 kamienice, 2 wysokie kamienice, 3 wieże
//    i kamienice + wieże `ccg` w środku, 4 megaramiona i wieże), podwórko za rzędem;
//  - biurowa: poziom 1–2 — pierzeja z kamienic (1) albo wysokich kamienic z trzonem z ekranami (2), poziom 3–4 — wieże
//    `ccg` kupionego generatora na działkach wzdłuż frontu (4: najpierw najwyższe), luki domykają pary wież `h`;
//  - handlowa: kwartały starego zestawu w stylu neon (niskie bloki z witrynami, hala pod szklanym dachem) na działkach
//    224 × 154 m wzdłuż frontu, resztę frontu domykają proste kamienice (1) / wysokie kamienice z ekranami (2–4);
//  - przemysłowa: kwartały „złom” (place składowe z hangarami, dźwigami, kontenerami) — działka 224 × 154 m frontem
//    wzdłuż drogi albo obrócona (154 m frontu, 224 m w głąb).
// DZIAŁKI WZDŁUŻ FRONTU: linia frontu = kawałki obrysu strefy przy drogach (`biegiFrontu`); prostokąt stoi na cięciwie
// [s, s + front] cofnięty o wybrzuszenie linii (łuk nie wchodzi pod budynek), w całości w strefie (`prostokatWKsztalcie`)
// i bez kolizji z postawionymi (SAT, odstęp `ODSTEP_DZIALEK`); brak miejsca — krok 4 m dalej.
import { zabudujStrefeLukami, biegiFrontu } from '../cityPlan/zabudowaLukow.js';
import { parametryPoziomu, POZIOMY_ZABUDOWY } from '../cityPlan/poziomyZabudowy.js';
import { naWielokaty, prostokatWKsztalcie, ramkaKsztaltu } from '../cityPlan/ksztalty.js';
import { lancuchRzutu } from '../cityPlan/giecieBudynkow.js';
import { zabudujOsiedle, maDrogi } from './osiedleUklad.js';
import { KATALOG_BUDOWY, GLEBOKIE_TN, PIERZEJE_TN, PROGRAMY_TN, RZAD_PG, PIERZEJE_HANDLU_TN, GLEBOKIE_HANDLU_TN, PROGRAMY_HANDLU_TN,
  GLEBOKIE_PRZEMYSLU_TN, PROGRAMY_PRZEMYSLU_TN, GLEBOKIE_BIUR_TN, PROGRAMY_BIUR_TN, PIERZEJE_BIUR_TN, wariantBudynku } from './katalogBudowy.js';

export const ODSTEP_DZIALEK = 4;
/**
 * STYKI DOMÓW W RZĘDZIE (2026-12-27, ocena użytkownika: „budynki zle sie łączą”). Domy stoją ściana w ścianę także na
 * łuku: `szczelina` między sąsiadami, `zapas` testu kolizji wyraźnie od niej mniejszy (przy równych łuk wypukły ściskał
 * tył poniżej zapasu i układ przeskakiwał o cały krok — szpary 3,3 m), `krok` szukania miejsca drobny, `odchylka` frontu od
 * linii chodnika mała (bez schodków na przejściu prostej w łuk). `narozaUlic` — linia zabudowy zaokrągla się tylko między
 * dwiema ulicami; na końcu drogi ostatni dom stoi prosto przy chodniku.
 */
export const STYKI_DOMOW = Object.freeze({ szczelina: 0.08, zapas: 0.02, krok: 0.5, odchylka: 0.5, wystaje: 0.15, narozaUlic: true });
const KROK = 4;
const r2 = (v) => Math.round(v * 100) / 100;

/** Hasz 0…1 (bez Math.random). */
export function h01(a, b = 0, c = 0) {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h ^ (b | 0), 0xc2b2ae35);
  h ^= h >>> 16; h = Math.imul(h ^ (c | 0), 0x27d4eb2f);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const ziarnoNapisu = (s) => { let h = 2166136261; for (let k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 16777619); } return h | 0; };

/** Katalog elementów pierzei z indeksami (jak `katalogPierzei` układu) — opcjonalnie tylko klasy z `klasy`. */
function pierzejeKatalogu(katalog, klasy = null) {
  return katalog.pierzeje.map((e, idx) => ({ ...e, idx })).filter((e) => !klasy || klasy.includes(e.klasa));
}

/** Łamana z długościami skumulowanymi (jak `zabudowaLukow.js`). */
function lamana(P, zamkniety) {
  const cum = new Float64Array(P.length);
  for (let k = 1; k < P.length; k++) cum[k] = cum[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
  return { P, cum, L: cum[P.length - 1], zamkniety };
}
function punktNa(R, s) {
  const { P, cum } = R, n = P.length;
  if (s <= 0) return P[0];
  if (s >= cum[n - 1]) return P[n - 1];
  let lo = 1, hi = n - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < s) lo = m + 1; else hi = m; }
  const l = cum[lo] - cum[lo - 1], t = l > 0 ? (s - cum[lo - 1]) / l : 0;
  return [P[lo - 1][0] + (P[lo][0] - P[lo - 1][0]) * t, P[lo - 1][1] + (P[lo][1] - P[lo - 1][1]) * t];
}
function prostokat4(x, y, obrot, dl, gl) {
  const c = Math.cos(obrot), s = Math.sin(obrot), hx = dl / 2, hy = gl / 2;
  return [[x - c * hx + s * hy, y - s * hx - c * hy], [x + c * hx + s * hy, y + s * hx - c * hy], [x + c * hx - s * hy, y + s * hx + c * hy], [x - c * hx - s * hy, y - s * hx + c * hy]];
}
function rozdzielone(A, B, zapas) {
  for (const W of [A, B]) {
    for (let i = 0, j = W.length - 1; i < W.length; j = i++) {
      const ex = W[i][0] - W[j][0], ey = W[i][1] - W[j][1], l = Math.hypot(ex, ey);
      if (l < 1e-9) continue;
      const ax = -ey / l, ay = ex / l;
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const [x, y] of A) { const v = x * ax + y * ay; if (v < a0) a0 = v; if (v > a1) a1 = v; }
      for (const [x, y] of B) { const v = x * ax + y * ay; if (v < b0) b0 = v; if (v > b1) b1 = v; }
      if (a0 - b1 >= zapas || b0 - a1 >= zapas) return true;
    }
  }
  return false;
}

/** Linie frontu strefy: kawałki obrysu (wnętrze po lewej) leżące we froncie. */
export function linieFrontu(strefa) {
  let pier;
  try { pier = naWielokaty(strefa.ksztalt, { tol: 0.05 }); } catch { return []; }
  const biegi = pier.filter((r) => r.p.length >= 3).map((r) => lamana([...r.p, r.p[0]], true));
  return biegiFrontu(biegi, strefa.front);
}

/**
 * DZIAŁKI WZDŁUŻ FRONTU: `katalog` = [{ klocek, dl, gl, obroty?: [0] | [0, 1], cx?, cy?, luk?, wybor? }] w kolejności
 * pierwszeństwa (`wybor` — grupa równorzędnych: wariant z haszu). (cx, cy) — przesunięcie środka rzutu względem początku
 * modelu (element pierzei o niesymetrycznym zasięgu). Zwraca budynki { klocek, x, y, obrot, dl, gl, rola: 'dzialka', … }.
 */
export function dzialkiWzdluzFrontu(strefa, katalog, zs, { odstep = ODSTEP_DZIALEK, zajete = [] } = {}) {
  const K = strefa.ksztalt;
  const linie = linieFrontu(strefa);
  const quady = zajete.slice();
  const out = [];
  let licznik = 0;
  // PRZEBIEGI: najpierw duże działki (`przebieg` 0) na całym froncie, potem domykanie luk (1, 2…) — inaczej małe elementy
  // zajmowały front, zanim działka zdążyła się zmieścić
  const przebiegi = [...new Set(katalog.map((e) => e.przebieg || 0))].sort((a, b) => a - b);
  for (const pb of przebiegi) {
  const grupy = [];
  for (const e of katalog) {
    if ((e.przebieg || 0) !== pb) continue;
    const g = grupy.find((q) => e.wybor && q.wybor === e.wybor);
    if (g) g.lista.push(e); else grupy.push({ wybor: e.wybor || null, lista: [e] });
  }
  const minDl = grupy.reduce((m, g) => g.lista.reduce((mm, e) => Math.min(mm, Math.min(e.dl, (e.obroty || [0]).includes(1) ? e.gl : e.dl)), m), Infinity);
  linie.forEach((R, nr) => {
    let s = 0;
    while (s + minDl <= R.L + 1e-6) {
      let postawiony = false;
      const nieweszly = new Set();
      for (const g of grupy) {
        const start = Math.floor(h01(zs, 4111 + nr, licznik) * g.lista.length) % g.lista.length;
        for (let kk = 0; kk < g.lista.length && !postawiony; kk++) {
        const e = g.lista[(start + kk) % g.lista.length];
        for (const obr of e.obroty || [0]) {
          const wym = `${obr ? e.gl : e.dl}x${obr ? e.dl : e.gl}x${e.cx || 0}x${e.cy || 0}`;
          if (nieweszly.has(wym)) continue;
          nieweszly.add(wym);
          const dlF = obr ? e.gl : e.dl, glF = obr ? e.dl : e.gl;
          if (s + dlF > R.L + 1e-6) continue;
          const A = punktNa(R, s), B = punktNa(R, s + dlF);
          const cx = B[0] - A[0], cy = B[1] - A[1], Lc = Math.hypot(cx, cy);
          if (Lc < 0.92 * dlF) continue;
          const ux = cx / Lc, uy = cy / Lc, nx = -uy, ny = ux;
          // wybrzuszenie linii frontu w głąb strefy między końcami cięciwy
          let off = 0;
          for (let q = 1; q < 8; q++) { const P = punktNa(R, s + (dlF * q) / 8); off = Math.max(off, (P[0] - A[0]) * nx + (P[1] - A[1]) * ny); }
          off += 0.6;
          const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
          const sx = mx + nx * (off + glF / 2), sy = my + ny * (off + glF / 2);   // środek rzutu
          const kat = Math.atan2(uy, ux);
          if (!prostokatWKsztalcie(K, sx, sy, kat, dlF, glF, 0.3)) continue;
          const q4 = prostokat4(sx, sy, kat, dlF, glF);
          if (quady.some((q) => !rozdzielone(q, q4, odstep))) continue;
          // obrót modelu: oś x wzdłuż frontu (obr 0) albo w głąb (obr 1); odwrócenie o π z haszu (front w stronę drogi
          // dla elementów pierzei — bez odwracania)
          const obrot = kat + (obr ? Math.PI / 2 : 0) + (!e.luk && h01(zs, 4211 + nr, licznik) < 0.5 ? Math.PI : 0);
          const c = Math.cos(obrot), sn = Math.sin(obrot), ox = e.cx || 0, oy = e.cy || 0;
          const b = { klocek: e.klocek, x: r2(sx - (ox * c - oy * sn)), y: r2(sy - (ox * sn + oy * c)), obrot: +obrot.toFixed(5), dl: e.dl, gl: e.gl, rola: 'dzialka', rzad: 0 };
          if (e.luk) b.luk = { kappa: 0, yF: e.luk.yF, xMin: e.luk.xMin, xMax: e.luk.xMax };
          out.push(b);
          quady.push(q4);
          s += dlF + odstep;
          postawiony = true;
          break;
        }
        }
        if (postawiony) break;
      }
      licznik++;
      if (!postawiony) s += KROK;
    }
  });
  }
  return out;
}

/** Element pierzei jako działka prosta (front przy drodze): rzut przesunięty o środek zasięgu x i front yF. */
const elementJakoDzialka = (e) => ({ klocek: e.klocek, dl: e.dl, gl: e.gl, cx: (e.xMin + e.xMax) / 2, cy: e.yF + e.gl / 2, luk: { yF: e.yF, xMin: e.xMin, xMax: e.xMax }, obroty: [0], wybor: `pz-${e.klasa}`, przebieg: 1 });

/**
 * STREFA MIESZKANIOWA TERRA NOVY (styl `terranova-nowe`, `STYLE_ZABUDOWY` katalogu): poziom 1 — rzędy szeregowców i niskich
 * bloków (klasa d i n); poziomy 2–3 — program z haszu strefy (`PROGRAMY_TN`): jeden rząd frontowy (bloki przy ulicy albo
 * pierzeja głęboka `pg` — `RZAD_PG`), a w środku strefy elementy głębokie programu na kratce wzdłuż osi strefy (jak wieże
 * `ccg`); gdy żaden się nie zmieści (strefa płytka) — rzędy z tym samym rzędem frontowym, bez elementów w środku.
 */
function zabudowaTerraNovy(S, strefa, lv, zs, { ziarno, katalog }) {
  const pz = [...pierzejeKatalogu(katalog), ...PIERZEJE_TN.map((e, i) => ({ ...e, idx: 900 + i }))];
  const run = (P) => zabudujStrefeLukami(S, { ziarno, pierzeje: pz, wieze: [], parametry: { ...P, ...STYKI_DOMOW }, front: strefa.front, liczby: false }).budynki;
  if (lv === 1) return run({ ...parametryPoziomu(1), klasyRzedow: [{ d: 0.65, n: 0.35 }], klasyZapasowe: ['n'] });
  const programy = PROGRAMY_TN[lv];
  const prog = programy[(zs >>> 0) % programy.length];
  const P0 = parametryPoziomu(lv);
  // rząd frontowy: bloki poziomu albo pierzeja głęboka (końce biegu — bloki z klas zapasowych); dalsze rzędy (zapas, gdy
  // środek się nie zmieści) — klasy poziomu
  const Pr = prog.rzad === 'pg' ? { ...P0, klasyRzedow: [RZAD_PG[lv].wagi, ...P0.klasyRzedow.slice(1)], klasyZapasowe: RZAD_PG[lv].zapasowe } : P0;
  const rzad = run({ ...Pr, rzedyMaks: 1 });
  const srodek = srodekTerraNovy(S, strefa, rzad, prog.srodek.map((k) => GLEBOKIE_TN[k]), zs);
  if (srodek.length) return rzad.concat(srodek.map((b, i) => ({ id: rzad.length + i, ...b })));
  return run(Pr);
}

/**
 * STREFA HANDLOWA TERRA NOVY (styl `terranova-handel`, umowa tn-1 § 9c): program z haszu strefy (`PROGRAMY_HANDLU_TN`) —
 * rząd przy ulicy z bloków handlowych (miejsca `lz-pz` n / w; zestaw podmienia je na `hz`) i rzędu sklepików `hs` (klasa
 * d), w środku pawilony, supermarket, galeria, wieża i centrum na zmianę (`srodekTerraNovy`); gdy środek się nie zmieści —
 * same rzędy tych klas.
 */
function zabudowaHandluTn(S, strefa, lv, zs, { ziarno, katalog }) {
  const pz = [...pierzejeKatalogu(katalog, ['n', 'w']), ...PIERZEJE_HANDLU_TN.map((e, i) => ({ ...e, idx: 950 + i }))];
  const run = (P) => zabudujStrefeLukami(S, { ziarno, pierzeje: pz, wieze: [], parametry: { ...P, ...STYKI_DOMOW }, front: strefa.front, liczby: false }).budynki;
  const programy = PROGRAMY_HANDLU_TN[lv];
  const prog = programy[(zs >>> 0) % programy.length];
  const Pr = { ...parametryPoziomu(lv), klasyRzedow: [prog.wagi], klasyZapasowe: prog.zapasowe };
  const rzad = run({ ...Pr, rzedyMaks: 1 });
  const srodek = srodekTerraNovy(S, strefa, rzad, prog.srodek.map((k) => GLEBOKIE_HANDLU_TN[k]), zs);
  if (srodek.length) return rzad.concat(srodek.map((b, i) => ({ id: rzad.length + i, ...b })));
  return run(Pr);
}

/**
 * Układ strefy przemysłowej Terra Novy [m]: `szczelina` między działkami (rzuty fabryk to k komórek − 0,3 — szczelina 0,3
 * dzieli strefę n × 26 m bez reszty), `test` — odstęp w teście kolizji (zapas na zaokrąglenia), `krok` — przesunięcie wzdłuż
 * frontu, gdy nic nie weszło, `odsuniecie` — działka od linii frontu (strefa ma 6 × 26 = 156 m, kombinat 155,7 m),
 * `sasiad` — odstęp, przy którym działki są „obok siebie” (warianty bez powtórzeń).
 */
export const PRZEMYSL_TN = Object.freeze({ szczelina: 0.3, test: 0.2, krok: 2, odsuniecie: 0.1, sasiad: 2 });
const aabb = (q) => {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of q) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return [x0, y0, x1, y1];
};
/**
 * STREFA PRZEMYSŁOWA TERRA NOVY (styl `terranova-przemysl`, umowa tn-1 § 10): fabryki z generatora, każda na swojej działce
 * (rzut = działka z placem i murkiem), FRONTEM (−Y modelu: bramy, biuro) do drogi.
 *  1. RZĄD FRONTOWY: wzdłuż każdej linii frontu typy z kolejki programu NA ZMIANĘ (`PROGRAMY_PRZEMYSLU_TN[poziom]`); typ,
 *     który się nie mieści (strefa za płytka, za krótka, łuk — cięciwa krótsza niż 92% frontu działki), ustępuje następnemu
 *     mniejszemu; w strefie płytszej niż 54,4 m (2 rzędy komórek) — mała fabryka obrócona (54,4 m frontu, 51,7 m w głąb,
 *     brama z boku). Działka stoi na cięciwie, cofnięta o wybrzuszenie łuku (na łukach i rondach — jak działki dawnych placów:
 *     proste, na cięciwie; duże typy na ciasnym łuku się nie mieszczą i zostają małe).
 *  2. DOPEŁNIENIE: za każdą postawioną działką (wzdłuż jej osi w głąb, wyrównane do lewego / prawego boku albo środka) i obok
 *     działek dopełnienia — typy `tyl` programu (największe najpierw, początek kolejki z haszu), potem mniejsze; obrót jak
 *     działka-kotwica (front w stronę drogi), a gdy nie wejdzie — o 90°.
 *  3. WARIANT (`wariant` — numer pliku z listy miejsca katalogu): z `wariantBudynku` (kolejne działki tego samego miejsca —
 *     różne pliki), a gdy działka obok (≤ `sasiad` m) tego
 *     samego miejsca ma już ten wariant — następny wolny (sąsiednie działki nie powtarzają pliku, gdy jest wybór).
 * Reszta strefy zostaje placem (grunt strefy). Wynik zależy tylko od strefy i jej klucza.
 */
function zabudowaPrzemysluTn(strefa, lv, zs, G = GLEBOKIE_PRZEMYSLU_TN, programyPoziomow = PROGRAMY_PRZEMYSLU_TN, P = PRZEMYSL_TN) {
  const K = strefa.ksztalt;
  const programy = programyPoziomow[Math.max(1, Math.min(4, lv))];
  const prog = programy[(zs >>> 0) % programy.length];
  const wgWielkosci = Object.values(G).sort((a, b) => b.wielkosc - a.wielkosc);
  const najmniejszy = wgWielkosci[wgWielkosci.length - 1];
  const out = [], quady = [], ramki = [];
  const wolne = (q) => {
    const [x0, y0, x1, y1] = aabb(q), t = P.test;
    for (let i = 0; i < quady.length; i++) {
      const r = ramki[i];
      if (r[0] > x1 + t || r[2] < x0 - t || r[1] > y1 + t || r[3] < y0 - t) continue;
      if (!rozdzielone(q, quady[i], t)) return false;
    }
    return true;
  };
  /** Działka typu `e` (obr 0 — front do drogi, 1 — obrócona o 90°) o środku (x, y) w ramie kąta `kat` (oś u wzdłuż frontu). */
  const proba = (e, obr, x, y, kat, rola) => {
    const d = obr ? e.gl : e.dl, g = obr ? e.dl : e.gl;
    if (!prostokatWKsztalcie(K, x, y, kat, d, g, 0)) return null;
    const q = prostokat4(x, y, kat, d, g);
    if (!wolne(q)) return null;
    const b = { klocek: e.klocek, x: r2(x), y: r2(y), obrot: +(kat + (obr ? Math.PI / 2 : 0)).toFixed(5), dl: e.dl, gl: e.gl, rola, rzad: rola === 'dzialka' ? 0 : 1, _kat: kat, _d: d, _g: g, _x: x, _y: y };
    out.push(b); quady.push(q); ramki.push(aabb(q));
    return b;
  };
  // 1. rząd frontowy
  let kFront = (zs >>> 5) % prog.front.length;
  const minDl = najmniejszy.dl;
  linieFrontu(strefa).forEach((R) => {
    let s = 0;
    while (s + Math.min(minDl, najmniejszy.gl) <= R.L + 1e-6) {
      const chce = G[prog.front[kFront % prog.front.length]];
      const kand = [chce, ...wgWielkosci.filter((e) => e.wielkosc < chce.wielkosc)].map((e) => [e, 0]).concat([[najmniejszy, 1]]);
      let b = null, dlF = 0;
      for (const [e, obr] of kand) {
        dlF = obr ? e.gl : e.dl;
        const glF = obr ? e.dl : e.gl;
        if (s + dlF > R.L + 1e-6) continue;
        const A = punktNa(R, s), B = punktNa(R, s + dlF);
        const cx = B[0] - A[0], cy = B[1] - A[1], Lc = Math.hypot(cx, cy);
        if (Lc < 0.92 * dlF) continue;
        const ux = cx / Lc, uy = cy / Lc, nx = -uy, ny = ux;
        // wybrzuszenie linii frontu w głąb strefy między końcami cięciwy (łuk nie wchodzi pod działkę)
        let off = 0;
        for (let q = 1; q < 8; q++) { const Pq = punktNa(R, s + (dlF * q) / 8); off = Math.max(off, (Pq[0] - A[0]) * nx + (Pq[1] - A[1]) * ny); }
        off += P.odsuniecie;
        const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
        b = proba(e, obr, mx + nx * (off + glF / 2), my + ny * (off + glF / 2), Math.atan2(uy, ux), 'dzialka');
        if (b) break;
      }
      if (b) { s += dlF + P.szczelina; kFront++; } else s += P.krok;
    }
  });
  // 2. dopełnienie za działkami (kolejka kotwic: każda postawiona działka jest kotwicą następnych)
  let kTyl = (zs >>> 7) % prog.tyl.length;
  for (let i = 0; i < out.length; i++) {
    const A = out[i], c = Math.cos(A._kat), sn = Math.sin(A._kat);
    for (;;) {
      const pierwszy = G[prog.tyl[kTyl % prog.tyl.length]];
      const typy = [pierwszy, ...prog.tyl.map((k) => G[k]).filter((e) => e !== pierwszy), ...wgWielkosci.filter((e) => !prog.tyl.includes(e.klocek))]
        .filter((e) => e.wielkosc <= Math.max(...prog.tyl.map((k) => G[k].wielkosc)));
      let b = null;
      for (const e of typy) {
        for (const obr of [0, 1]) {
          const d = obr ? e.gl : e.dl, g = obr ? e.dl : e.gl;
          // za kotwicą (w głąb: oś n), wyrównane do lewego / prawego boku albo środka; obok kotwicy dopełnienia — w tym samym rzędzie
          const za = A._g / 2 + P.szczelina + g / 2, bok = A._d / 2 + P.szczelina + d / 2;
          const miejsca = [[-A._d / 2 + d / 2, za], [A._d / 2 - d / 2, za], [0, za]];
          if (A.rola !== 'dzialka') miejsca.push([bok, 0], [-bok, 0]);
          for (const [a, n] of miejsca) {
            b = proba(e, obr, A._x + a * c - n * sn, A._y + a * sn + n * c, A._kat, 'wnetrze');
            if (b) break;
          }
          if (b) break;
        }
        if (b) break;
      }
      if (!b) break;
      kTyl++;
    }
  }
  // 3. warianty: sąsiednie działki tego samego miejsca — różne pliki
  const ileMiejsca = new Map();
  out.forEach((b, i) => {
    const n = G[b.klocek].modele.length, k = ileMiejsca.get(b.klocek) || 0;
    ileMiejsca.set(b.klocek, k + 1);
    // kolejne działki tego samego miejsca (w kolejności stawiania — wzdłuż frontu) dostają różne pliki
    let v = wariantBudynku(`${strefa.klucz}|${b.klocek}/${k}`, n);
    if (n > 1) {
      const zajete = new Set();
      for (let j = 0; j < i; j++) if (out[j].klocek === b.klocek && !rozdzielone(quady[i], quady[j], P.sasiad)) zajete.add(out[j].wariant);
      for (let t = 0; t < n && zajete.has(v); t++) v = (v + 1) % n;
    }
    b.wariant = v;
  });
  return out;
}

/** Rzędy biur na łuku: bez podwórek i ulic wewnętrznych, chodnik jednego rzędu styka się z następnym. */
const RZEDY_BIUR = Object.freeze({ szczelina: 0.3, pas: 0.3, rzedyMaks: 8, brama: 0, klasyZapasowe: Object.freeze([]), krokSrodka: 8, szczelinaWiez: 0.3 });
/** Jaka część ulicy musi biec łukiem, żeby weszły rzędy gięte, i jak mało może zająć prosty układ, zanim rzędy spróbują go pobić. */
const LUK_BIUR = 0.35, MALO_BIUR = 0.6;
/** Działki biur jak fabryk, tylko miejsca szukają drobniej: przy kroku 2 m na końcu pierzei zostawała pusta komórka, której brakowało kilkudziesięciu centymetrów. */
const DZIALKI_BIUR = Object.freeze({ ...PRZEMYSL_TN, krok: 0.3 });
/** Część ulicy przed strefą, która biegnie łukiem o promieniu 70–1500 m. Rondo i zaokrąglone naroże mają mniejszy, więc się nie liczą. */
function udzialLuku(linie) {
  let luk = 0, razem = 0;
  for (const { P, L } of linie) {
    razem += L;
    for (let i = 1; i < P.length - 1; i++) {
      const ux = P[i][0] - P[i - 1][0], uy = P[i][1] - P[i - 1][1], vx = P[i + 1][0] - P[i][0], vy = P[i + 1][1] - P[i][1], l = Math.min(Math.hypot(ux, uy), Math.hypot(vx, vy));
      const R = l / Math.max(1e-9, Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)));
      if (R >= 70 && R <= 1500) luk += l;
    }
  }
  return razem ? luk / razem : 0;
}
/**
 * DOPEŁNIENIE PROSTEGO UKŁADU: najmniejsze biuro w każdej wolnej komórce 26 × 26 m. Kratkę wyznaczają postawione budynki (najwyżej osiem różnych),
 * więc nowe stoją z nimi w jednej linii. Bez tego przy schodkowym brzegu strefy zostawały puste komórki.
 */
function dopelnijKratke(K, lista, e, modele) {
  const O = 26, quady = lista.map((b) => prostokat4(b.x, b.y, b.obrot, b.dl, b.gl)), ramki = quady.map(aabb), r = ramkaKsztaltu(K), kratki = new Map(), out = lista.slice();
  for (const b of lista) {
    const c = Math.cos(b.obrot), s = Math.sin(b.obrot), x0 = b.x - c * b.dl / 2 + s * b.gl / 2, y0 = b.y - s * b.dl / 2 - c * b.gl / 2, faza = (v) => Math.round((((v % O) + O) % O) / 2) % 13;
    const k = [Math.round((((b.obrot % (Math.PI / 2)) + Math.PI) % (Math.PI / 2)) * 50), faza(c * x0 + s * y0), faza(-s * x0 + c * y0)].join('/');
    if (!kratki.has(k) && kratki.size < 8) kratki.set(k, { b, c, s, x0: x0 - 0.15 * (c - s), y0: y0 - 0.15 * (s + c) });
  }
  for (const { b, c, s, x0, y0 } of kratki.values()) {
    const U = [], V = []; for (const [x, y] of [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]]) { U.push(c * (x - x0) + s * (y - y0)); V.push(-s * (x - x0) + c * (y - y0)); }
    for (let i = Math.floor(Math.min(...U) / O); i * O < Math.max(...U); i++) for (let j = Math.floor(Math.min(...V) / O); j * O < Math.max(...V); j++) {
      const u = (i + 0.5) * O, v = (j + 0.5) * O, x = x0 + c * u - s * v, y = y0 + s * u + c * v, q = prostokat4(x, y, b.obrot, e.dl, e.gl), R = aabb(q);
      if (quady.some((p, n) => ramki[n][0] < R[2] - 0.05 && ramki[n][2] > R[0] + 0.05 && ramki[n][1] < R[3] - 0.05 && ramki[n][3] > R[1] + 0.05 && !rozdzielone(p, q, 0.1))) continue;
      if (!prostokatWKsztalcie(K, x, y, b.obrot, e.dl, e.gl, 0)) continue;
      quady.push(q); ramki.push(R); out.push({ klocek: e.klocek, x: r2(x), y: r2(y), obrot: b.obrot, dl: e.dl, gl: e.gl, rola: 'wnetrze', rzad: 1, wariant: (((i + 2 * j) % modele) + modele) % modele });
    }
  }
  return out;
}
/**
 * Miejsce budynku-znaku na łuku: cięciwa blisko środka najdłuższego odcinka ulicy, przed nią pełne długości pierzei (26 m), żeby nie została
 * szpara. Ulica może odejść od cięciwy najwyżej o 1/16 frontu (promień co najmniej dwa fronty), inaczej obok znaku zostają kliny.
 */
function znakNaLuku(strefa, linie, e) {
  const R = linie.reduce((a, b) => (b.L > a.L ? b : a)), n0 = Math.round((R.L - e.dl) / 2 / 26);
  for (const n of [n0, n0 + 1, n0 - 1, n0 + 2, n0 - 2]) {
    const s = n * 26 + 1.5, A = punktNa(R, s), B = punktNa(R, s + e.dl), cx = B[0] - A[0], cy = B[1] - A[1], Lc = Math.hypot(cx, cy);
    if (n < 0 || s + e.dl > R.L || Lc < 0.95 * e.dl) continue;
    const ux = cx / Lc, uy = cy / Lc; let off = 0, wnetrze = 0;
    for (let q = 1; q < 8; q++) { const P = punktNa(R, s + (e.dl * q) / 8), d = (P[0] - A[0]) * -uy + (P[1] - A[1]) * ux; off = Math.max(off, d); wnetrze = Math.max(wnetrze, -d); }
    if (Math.max(off, wnetrze) > e.dl / 16) continue;
    const d = off + 0.1 + e.gl / 2, x = (A[0] + B[0]) / 2 - uy * d, y = (A[1] + B[1]) / 2 + ux * d;
    if (prostokatWKsztalcie(strefa.ksztalt, x, y, Math.atan2(uy, ux), e.dl, e.gl, 0)) return { u: [ux, uy], oczka: [[x, y]] };
  }
  return null;
}
/**
 * STREFA BIUROWA TERRA NOVY (styl `terranova-biura`). Na prostej drodze działki co do komórki: algorytm fabryk z tabelami biur, na każdym
 * poziomie tylko jego budynki, a wolne komórki dopełnia najmniejszy. Na łuku prostokąty zostawiają kliny, więc biura głębokie na 25,7 m stoją w rzędach giętych, rząd za rzędem po
 * CAŁYM obrysie strefy (sam front od ulicy zostawiał pusty pas z tyłu), wokół jednego budynku-znaku poziomu.
 */
function zabudowaBiurTn(S, strefa, lv, zs, { ziarno }) {
  const l = Math.max(1, Math.min(4, lv)), typy = new Set(PROGRAMY_BIUR_TN[l].flatMap((p) => [...p.front, ...p.tyl]));
  const G = Object.fromEntries(Object.entries(GLEBOKIE_BIUR_TN).filter(([k]) => typy.has(k)));
  const linie = linieFrontu(strefa), luk = udzialLuku(linie) >= LUK_BIUR, pole = (lista) => lista.reduce((s, b) => s + b.dl * b.gl, 0);
  const pierzeje = PIERZEJE_BIUR_TN.filter((e) => typy.has(e.klocek)).map((e, idx) => ({ ...e, idx })), maly = pierzeje.reduce((a, b) => (b.dl < a.dl ? b : a));
  const dzialki = dopelnijKratke(strefa.ksztalt, zabudowaPrzemysluTn(strefa, l, zs, G, PROGRAMY_BIUR_TN, DZIALKI_BIUR), maly, G[maly.klocek].modele.length);
  if (!luk && pole(dzialki) >= MALO_BIUR * strefa.pole) return dzialki;
  const parametry = { ...parametryPoziomu(l), ...STYKI_DOMOW, ...RZEDY_BIUR, klasyRzedow: [{ [pierzeje[0].klasa]: 1 }] };
  const obrot = (lista) => lista.map((_, i) => lista[(i + (zs >>> 9)) % lista.length]);
  // znak poziomu: najpierw największe (Korona, Brama, Dziedziniec), potem wieże i Pierścień; który pierwszy, zależy od strefy
  const wielkie = [...obrot(Object.values(G).filter((e) => e.gl > 60)), ...obrot(Object.values(G).filter((e) => e.gl > 30 && e.gl <= 60))];
  const uloz = (e, znak) => zabudujStrefeLukami(znak ? { ...S, siatka: znak } : S, { ziarno, pierzeje, wieze: [maly], kwartal: e, parametry, liczby: false }).budynki;
  let rzedy = [];
  for (const e of linie.length ? wielkie : []) { const znak = znakNaLuku(strefa, linie, e); if (znak) { rzedy = uloz(e, znak); break; } }
  if (pole(rzedy) < 0.6 * strefa.pole) { const bez = uloz(null, null); if (pole(bez) > pole(rzedy)) rzedy = bez; }
  if (pole(rzedy) <= (luk ? 0.8 : 1) * pole(dzialki)) return dzialki;
  const ile = {};
  return rzedy.map((b) => ({ ...b, rola: b.rola === 'siatka' ? 'dzialka' : b.rola, wariant: ((zs >>> 3) + b.rzad + (ile[b.klocek] = (ile[b.klocek] ?? -1) + 1)) % G[b.klocek].modele.length }));
}

/** Kratka środka strefy [m] (jak `krokSrodka` zabudowy łukami) i odstęp elementów głębokich od siebie i od rzędu. */
const SRODEK_TN = { krok: 12, szczelina: 4, kubelek: 48 };
/**
 * ŚRODEK STREFY Terra Novy: elementy głębokie programu NA ZMIANĘ wzdłuż osi strefy (kratka co `krok`, kolejność wzdłuż osi):
 * typ k-ty w kolejce staje w pierwszym wolnym miejscu, potem następny typ — osiedle, wieża, kwartał… zamiast jednego typu
 * w całym pasie; na końcu dopełnienie luk (największe najpierw). Prostokąt w osi strefy, w całości w strefie, z odstępem
 * `szczelina` od rzędu frontowego (elementy gięte — łańcuch czworokątów rzutu, `lancuchRzutu`) i od siebie.
 */
function srodekTerraNovy(S, strefa, rzad, typy, zs) {
  if (!typy.length) return [];
  const K = strefa.ksztalt;
  const r = ramkaKsztaltu(K);
  const os = Math.atan2(S.siatka.u[1], S.siatka.u[0]), c = Math.cos(os), sn = Math.sin(os);
  const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
  const Ra = Math.abs((r.x1 - r.x0) * c) + Math.abs((r.y1 - r.y0) * sn), Rb = Math.abs((r.x1 - r.x0) * sn) + Math.abs((r.y1 - r.y0) * c);
  // kubełki czworokątów zajętych (rząd i postawione)
  const kub = new Map(), zajete = [], B = SRODEK_TN.kubelek;
  const dodaj = (q) => {
    const i = zajete.length; zajete.push(q);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of q) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    for (let a = Math.floor(x0 / B); a <= Math.floor(x1 / B); a++) for (let b = Math.floor(y0 / B); b <= Math.floor(y1 / B); b++) {
      const k = `${a},${b}`; if (!kub.has(k)) kub.set(k, []); kub.get(k).push(i);
    }
  };
  const wolne = (q) => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of q) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const g = SRODEK_TN.szczelina, spr = new Set();
    for (let a = Math.floor((x0 - g) / B); a <= Math.floor((x1 + g) / B); a++) for (let b = Math.floor((y0 - g) / B); b <= Math.floor((y1 + g) / B); b++) {
      for (const i of kub.get(`${a},${b}`) || []) { if (spr.has(i)) continue; spr.add(i); if (!rozdzielone(q, zajete[i], g)) return false; }
    }
    return true;
  };
  for (const b of rzad) for (const q of (b.luk ? lancuchRzutu({ ...b, ...b.luk, gl: b.gl }, 8) : [prostokat4(b.x, b.y, b.obrot, b.dl, b.gl)])) dodaj(q);
  const pozycje = [];
  for (let a = -Ra / 2; a <= Ra / 2; a += SRODEK_TN.krok) for (let b = -Rb / 2; b <= Rb / 2; b += SRODEK_TN.krok) pozycje.push([cx + a * c - b * sn, cy + a * sn + b * c]);
  const out = [];
  const proba = (e, x, y) => {
    const q = prostokat4(x, y, os, e.dl, e.gl);
    if (!wolne(q) || !prostokatWKsztalcie(K, x, y, os, e.dl, e.gl, 0)) return false;
    out.push({ klocek: e.klocek, x: r2(x), y: r2(y), obrot: +os.toFixed(5), dl: e.dl, gl: e.gl, rola: 'wnetrze', rzad: 99 });
    dodaj(q);
    return true;
  };
  // 1. na zmianę (początek kolejki z haszu strefy — sąsiednie strefy z tym samym programem zaczynają innym typem)
  let k = (zs >>> 3) % typy.length;
  for (const [x, y] of pozycje) if (proba(typy[k % typy.length], x, y)) k++;
  // 2. dopełnienie luk: największe najpierw
  for (const e of typy.slice().sort((p, q) => q.dl * q.gl - p.dl * p.gl || p.klocek.localeCompare(q.klocek))) for (const [x, y] of pozycje) proba(e, x, y);
  return out;
}

/**
 * Budynki strefy. `strefa` = { klucz, typ, poziom, ksztalt, front, os }. Zwraca listę { klocek, x, y, obrot, dl, gl, rola,
 * rzad, luk?, rodzaj: 'lz' | 'ccg' | 'stary' } (rodzaj — zestaw plików i materiał strony). `styl` — styl zabudowy typu strefy
 * (`stan.zabudowa`; `terranova-nowe` dla mieszkaniowej), null — dawny układ. `osiedla` (`stan.osiedla`) — układ z drogami
 * wewnętrznymi (`osiedleUklad.js`).
 */
export function zabudujStrefeBudowy(strefa, { ziarno = 0, katalog = KATALOG_BUDOWY, styl = null, osiedla = false, stoja = null, zwolnione = [] } = {}) {
  const lv = Math.max(1, Math.min(4, strefa.poziom | 0));
  const zs = ziarnoNapisu(String(strefa.klucz)) ^ (ziarno | 0);
  const S = { id: strefa.klucz, ksztalt: strefa.ksztalt, siatka: { u: strefa.os || [1, 0], oczka: [] } };
  const luki = (klasy, zapasowe, wieze) => {
    const P = { ...parametryPoziomu(lv), ...(klasy ? { klasyRzedow: klasy, klasyZapasowe: zapasowe } : {}) };
    return zabudujStrefeLukami(S, { ziarno, pierzeje: pierzejeKatalogu(katalog), wieze, parametry: { ...P, ...STYKI_DOMOW }, front: strefa.front, liczby: false }).budynki;
  };
  const wiezeCcg = katalog.wieze.map((w) => ({ klocek: w.klocek, dl: w.dl, gl: w.gl, h: w.h }));
  let lista;
  if (osiedla && maDrogi(strefa.typ, styl)) lista = zabudujOsiedle(strefa, lv, { ziarno, katalog, styl, styki: STYKI_DOMOW, stoja, zwolnione });
  else switch (strefa.typ) {
    case 'mieszkaniowa':
      if (styl === 'terranova-nowe' && lv <= 3) { lista = zabudowaTerraNovy(S, strefa, lv, zs, { ziarno, katalog }); break; }
      lista = luki(null, null, POZIOMY_ZABUDOWY[lv].wieze ? wiezeCcg : []);
      break;
    case 'biurowa':
      if (styl === 'terranova-biura') { lista = zabudowaBiurTn(S, strefa, lv, zs, { ziarno }); break; }
      if (lv <= 2) lista = luki(lv === 1 ? [{ n: 1 }] : [{ w: 1 }], lv === 1 ? [] : ['n'], []);
      else {
        const wieze = (lv === 4 ? wiezeCcg.slice().sort((a, b) => b.h - a.h) : wiezeCcg).map((w) => ({ ...w, obroty: [0, 1], wybor: lv === 4 ? null : 'ccg' }));
        const domyk = pierzejeKatalogu(katalog, lv === 4 ? ['m', 'h'] : ['h']).map(elementJakoDzialka);
        lista = dzialkiWzdluzFrontu(strefa, [...wieze, ...domyk], zs, { odstep: 6 });
      }
      break;
    case 'handlowa': {
      if (styl === 'terranova-handel' && lv <= 3) { lista = zabudowaHandluTn(S, strefa, lv, zs, { ziarno, katalog }); break; }
      const kw = katalog.dzialki.filter((d) => d.typ === 'handlowa').map((d) => ({ ...d, obroty: [0], wybor: 'kwartal' }));
      const domyk = pierzejeKatalogu(katalog, lv === 1 ? ['n'] : ['w']).map(elementJakoDzialka);
      lista = dzialkiWzdluzFrontu(strefa, [...kw, ...domyk], zs);
      break;
    }
    case 'przemyslowa': {
      if (styl === 'terranova-przemysl') { lista = zabudowaPrzemysluTn(strefa, lv, zs); break; }
      // place składowe 224 × 154 m (frontem albo bokiem), potem — gdzie się nie mieszczą — wieże „złom” na płytach 112–140 m
      const kw = katalog.dzialki.filter((d) => d.typ === 'przemyslowa').map((d) => ({ ...d, obroty: d.przebieg ? [0] : [0, 1], wybor: d.przebieg ? 'wieza' : 'kwartal' }));
      lista = dzialkiWzdluzFrontu(strefa, kw, zs, { odstep: 8 });
      break;
    }
    default:
      lista = [];
  }
  const nazwyStare = new Set(katalog.dzialki.map((d) => d.klocek));
  return lista.map((b) => ({
    klocek: b.klocek, x: b.x, y: b.y, obrot: b.obrot, dl: b.dl, gl: b.gl, rola: b.rola, rzad: b.rzad ?? 0,
    ...(b.luk ? { luk: { kappa: b.luk.kappa, yF: b.luk.yF, xMin: b.luk.xMin, xMax: b.luk.xMax } } : {}),
    // numer pliku z listy wariantów miejsca (przemysł Terra Novy — sąsiedzi bez powtórzeń); inne style go nie mają
    ...(b.wariant !== undefined ? { wariant: b.wariant } : {}),
    // przy czyim chodniku stoi próg (`podlogaBudynku.js`)
    ...(b.podloga ? { podloga: b.podloga } : {}),
    rodzaj: b.klocek.startsWith('lz-') ? 'lz' : b.klocek.startsWith('ccg-') ? 'ccg' : nazwyStare.has(b.klocek) ? 'stary' : 'inny'
  }));
}
