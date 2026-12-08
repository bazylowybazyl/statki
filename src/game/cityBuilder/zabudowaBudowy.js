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
import { naWielokaty, prostokatWKsztalcie } from '../cityPlan/ksztalty.js';
import { KATALOG_BUDOWY } from './katalogBudowy.js';

export const ODSTEP_DZIALEK = 4;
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
 * Budynki strefy. `strefa` = { klucz, typ, poziom, ksztalt, front, os }. Zwraca listę { klocek, x, y, obrot, dl, gl, rola,
 * rzad, luk?, rodzaj: 'lz' | 'ccg' | 'stary' } (rodzaj — zestaw plików i materiał strony).
 */
export function zabudujStrefeBudowy(strefa, { ziarno = 0, katalog = KATALOG_BUDOWY } = {}) {
  const lv = Math.max(1, Math.min(4, strefa.poziom | 0));
  const zs = ziarnoNapisu(String(strefa.klucz)) ^ (ziarno | 0);
  const S = { id: strefa.klucz, ksztalt: strefa.ksztalt, siatka: { u: strefa.os || [1, 0], oczka: [] } };
  const luki = (klasy, zapasowe, wieze) => {
    const P = { ...parametryPoziomu(lv), ...(klasy ? { klasyRzedow: klasy, klasyZapasowe: zapasowe } : {}) };
    return zabudujStrefeLukami(S, { ziarno, pierzeje: pierzejeKatalogu(katalog), wieze, parametry: P, front: strefa.front, liczby: false }).budynki;
  };
  const wiezeCcg = katalog.wieze.map((w) => ({ klocek: w.klocek, dl: w.dl, gl: w.gl, h: w.h }));
  let lista;
  switch (strefa.typ) {
    case 'mieszkaniowa':
      lista = luki(null, null, POZIOMY_ZABUDOWY[lv].wieze ? wiezeCcg : []);
      break;
    case 'biurowa':
      if (lv <= 2) lista = luki(lv === 1 ? [{ n: 1 }] : [{ w: 1 }], lv === 1 ? [] : ['n'], []);
      else {
        const wieze = (lv === 4 ? wiezeCcg.slice().sort((a, b) => b.h - a.h) : wiezeCcg).map((w) => ({ ...w, obroty: [0, 1], wybor: lv === 4 ? null : 'ccg' }));
        const domyk = pierzejeKatalogu(katalog, lv === 4 ? ['m', 'h'] : ['h']).map(elementJakoDzialka);
        lista = dzialkiWzdluzFrontu(strefa, [...wieze, ...domyk], zs, { odstep: 6 });
      }
      break;
    case 'handlowa': {
      const kw = katalog.dzialki.filter((d) => d.typ === 'handlowa').map((d) => ({ ...d, obroty: [0], wybor: 'kwartal' }));
      const domyk = pierzejeKatalogu(katalog, lv === 1 ? ['n'] : ['w']).map(elementJakoDzialka);
      lista = dzialkiWzdluzFrontu(strefa, [...kw, ...domyk], zs);
      break;
    }
    case 'przemyslowa': {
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
    rodzaj: b.klocek.startsWith('lz-') ? 'lz' : b.klocek.startsWith('ccg-') ? 'ccg' : nazwyStare.has(b.klocek) ? 'stary' : 'inny'
  }));
}
