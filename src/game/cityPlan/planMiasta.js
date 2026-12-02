// src/game/cityPlan/planMiasta.js
//
// PLAN MIASTA PRZYSZŁOŚCI na planecie: strefy od centrum po obrzeża, sieć dróg (graf z klasami, węzły wielopoziomowe,
// wiadukty, mosty, wyloty w teren), kolej magnetyczna na estakadach, korytarze powietrzne na 2–3 wysokościach
// z lądowiskami, działki pod budowle szczególne i sieć zasilania. Czysty JS (przeglądarka i Node): bez three, DOM
// i Math.random — wynik jest funkcją rekordu miasta (`planetCities`), jego celów (`cityTargets`) i ziarna.
//
// Układ: metry w płaszczyźnie stycznej w środku miasta (x = wschód, y = północ), ta sama siatka co układ brył
// (`dema/budynki-miasta/uklad.js`): oczko 250 × 180 m obrócone o `rot`, bloki 3 × 3 ze środkiem w oczku (3a, 3b),
// ten sam obrys, linia brzegu, pola celów, dzielnice i aleje między dzielnicami (`siatkaMiasta.js`). Plan NIE
// przesuwa oczek: mówi, które oczko jest czym (`oczka.uzycie`, `oczka.strefa`), a układ brył stawia osiedla tylko
// na oczkach „zabudowa” — bez zmiany położenia pozostałych.
//
// Zasady planu (rozstrzygnięcia tej sesji, nie decyzje użytkownika — reguła `plan-miasta`):
//  - ULICE to linie między blokami (co 750 m w u, co 540 m w v; 26 m) — graf na rogach bloków. Wewnątrz bloku
//    ulice między oczkami należą do osiedla (kompleks przykrywa je podium) i nie są w grafie.
//  - SZEROKIE DROGI zajmują całe rzędy oczek, jak aleja dzielnic w układzie brył: aleja (granica dzielnic, rząd oddany
//    przez dalszą dzielnicę), arteria (rząd skrajny bloku), obwodnica (kolumna / rząd wewnętrzny bloku zewnętrznego).
//    Odcinki poza siatką (przekątne, łuki rogów obwodnicy, objazdy pól celów, droga nabrzeżna) zajmują oczka, które
//    dotyka pas jezdni.
//  - ARTERIE promieniste wychodzą z drogi wokół placu centralnego (kapitol albo plac ratusza): cztery wzdłuż siatki,
//    przekątne wg stylu, w stylu monument oś od przodu kapitolu (aleja układu brył). Za obwodnicą przechodzą
//    w AUTOSTRADY WYLOTOWE (estakada, bez skrzyżowań w poziomie), które kończą się wylotem w teren.
//  - OBWODNICA: prostokąt siatki z zaokrąglonymi rogami (~0,7 promienia obrysu), obcięty od strony morza, z objazdami
//    pól celów; z arteriami łączy się w WĘZŁACH wielopoziomowych, nad resztą przechodzi wiaduktami.
//  - Pola celów oblężenia zostają tam, gdzie daje je `cityTargets`: drogi je omijają (łuk wokół pola), do każdego
//    celu prowadzi dojazd z bramą na skraju pola.
//  - KOLEJ magnetyczna jedzie estakadą nad szerokimi drogami (nad zabudową nie ma miejsca: podia 16 m, wieże do 675 m).
//  - KORYTARZE powietrzne: poziom 1 (90 m) między wieżami nad alejami, 2 (220 m) nad arteriami, 3 (750 m) tranzyt
//    ponad wszystkim; omijają strefy zakazane wokół celów (bateria strzela).
import { siatkaMiasta, h01, KWARTAL, ULICA, OCZKO, NABRZEZE, BLOK } from './siatkaMiasta.js';
import {
  odl, odlOdOdcinka, rzutNaOdcinek, przeciecie, dlugoscLamanej, punktNaLamanej, uproszczona, ominOkregi,
  obetnijPolplaszczyzna, prostokatZaokraglony, przecieciaLamanych, wycinekLamanej, odlLamanejOdPunktu
} from './geometria.js';
import { GrafDrog, KLASY_DROG, aGwiazdkaZakretami } from './grafDrog.js';

export { KLASY_DROG } from './grafDrog.js';
export { KWARTAL, ULICA, OCZKO, BLOK } from './siatkaMiasta.js';

/** Wersja formatu planu (zmiana pól wyniku → +1). */
export const WERSJA_PLANU = 1;
/** Strefy (kod = pozycja w tablicy `oczka.strefa`). */
export const STREFY = Object.freeze(['poza', 'centrum', 'srodmiescie', 'osiedla', 'przemysl', 'energetyka', 'kosmodrom', 'port', 'obrzeza']);
/** Użycie oczka (kod = pozycja w `oczka.uzycie`): tylko „zabudowa” idzie pod osiedla układu brył. */
export const UZYCIA = Object.freeze(['poza', 'zabudowa', 'cel', 'droga', 'dzialka', 'plac', 'woda', 'brzeg']);
const S_ = Object.fromEntries(STREFY.map((n, k) => [n, k]));
const U_ = Object.fromEntries(UZYCIA.map((n, k) => [n, k]));

/**
 * Parametry stylu planu: `przemysl` — udział dzielnic przemysłowych, `przekatne` — liczba arterii przekątnych
 * (miasto od 7 km), `stacjaCo` — odstęp stacji kolei [m], `poziomy` — poziomy korytarzy powietrznych,
 * `alejeP1` — udział łańcuchów alei z korytarzem poziomu 1, `obrzezaSpec` — szansa działki szczególnej w dzielnicy
 * obrzeży, `kolejObwodowa` — od tego promienia miasta [m] linia obwodowa (stolica zawsze).
 */
export const STYLE_PLANU = Object.freeze({
  neon: Object.freeze({ przemysl: 0.12, przekatne: 4, stacjaCo: 1200, poziomy: [1, 2, 3], alejeP1: 1, obrzezaSpec: 0.75, kolejObwodowa: 8000 }),
  ziemski: Object.freeze({ przemysl: 0.13, przekatne: 2, stacjaCo: 1400, poziomy: [1, 3], alejeP1: 0.5, obrzezaSpec: 0.8, kolejObwodowa: 11000 }),
  monument: Object.freeze({ przemysl: 0.07, przekatne: 0, stacjaCo: 1600, poziomy: [2, 3], alejeP1: 0, obrzezaSpec: 0.7, kolejObwodowa: 11000 })
});
/** Poziomy korytarzy powietrznych: wysokość osi [m] i szerokość korytarza [m]. */
export const POZIOMY_POWIETRZA = Object.freeze([
  null,
  Object.freeze({ n: 1, h: 90, szer: 50, nazwa: 'lokalny' }),
  Object.freeze({ n: 2, h: 220, szer: 80, nazwa: 'miejski' }),
  Object.freeze({ n: 3, h: 750, szer: 140, nazwa: 'tranzytowy' })
]);
/** Strefa zakazana lotów wokół celu: promień pola + zapas [m]. */
export const ZAKAZ_LOTOW = Object.freeze({ bateria: 700, oslona: 450, baza: 450, kapitol: 150 });
/** Wysokość toru kolei na estakadzie [m]. */
export const KOLEJ_H = 24;
/** Zapas drogi od pola celu [m] (oś jezdni dalej niż promień pola + połowa jezdni + zapas). */
const ZAPAS_CELU = 30;
/** Najdłuższe przedłużenie ślepego końca alei do szerokiej drogi [m] (~2 bloki wzdłuż u). */
const PRZEDLUZENIE_ALEI = 1600;
/** Kara kolei za zakręt (czas trasy przy 90°; ~600 m arterii) — linia biegnie prosto, nie schodkuje po ulicach. */
const KARA_ZAKRETU_KOLEI = 7.5;
/** Promień rzutu węzła wielopoziomowego [m] wg typu. */
export const WEZEL_R = Object.freeze({ koniczyna: 300, turbina: 330, polkoniczyna: 220 });
/**
 * Działki szczególne: rozmiar w oczkach (u × v) i opis budowli — lista dla generatora brył w Blenderze. Rzut działki
 * = ni · 250 − 26 × nj · 180 − 26 m (bez ulic na brzegu).
 */
export const DZIALKI = Object.freeze({
  kosmodrom: { opis: 'kosmodrom: płyty lądowisk desantu, hangary, wieża kontroli, terminal' },
  elektrownia: { ni: 3, nj: 3, opis: 'elektrownia (reaktor fuzyjny, chłodnie, rozdzielnia)' },
  podstacja: { ni: 1, nj: 1, opis: 'podstacja energetyczna (transformatory, rozdzielnia, osłonięta)' },
  hala: { ni: 3, nj: 3, opis: 'hala fabryczna (montaż, dach z naświetlami, suwnice w środku)' },
  magazyny: { ni: 3, nj: 3, opis: 'magazyny: trzy długie hale wzdłuż u z rampami' },
  zbiorniki: { ni: 3, nj: 3, opis: 'zbiorniki (pole kulistych i walcowych zbiorników, rurociągi)' },
  zaklad: { ni: 3, nj: 3, opis: 'zakład chemiczny / rafineria (kolumny, kominy, rurociągi)' },
  terminal: { ni: 3, nj: 3, opis: 'terminal portowy: place kontenerów, suwnice, magazyn' },
  szklarnie: { ni: 3, nj: 3, opis: 'farmy pod szkłem (rzędy szklarni, silosy, przetwórnia)' },
  woda: { ni: 3, nj: 3, opis: 'stacja uzdatniania wody (osadniki, zbiorniki, pompownia)' },
  odsalanie: { ni: 3, nj: 3, opis: 'odsalarnia przy morzu (hale membran, zbiorniki, ujęcie)' },
  recykling: { ni: 3, nj: 3, opis: 'zakład recyklingu (sortownia, prasy, hałdy w zasiekach)' },
  stacja: { ni: 1, nj: 1, opis: 'wejście stacji kolei magnetycznej (hala, schody i windy na peron estakady)' },
  zajezdnia: { ni: 3, nj: 1, opis: 'zajezdnia kolei (hala postojowa, tory odstawcze na estakadzie)' },
  wezel: { opis: 'węzeł wielopoziomowy (rampy, estakady) — rzut koła wg typu' },
  plac: { opis: 'plac centralny (nawierzchnia, zieleń, pomniki)' }
});
const TYPY_PRZEMYSLU = [['hala', 0.45], ['magazyny', 0.75], ['zbiorniki', 0.92], ['zaklad', 1]];

const r1 = (v) => Math.round(v * 10) / 10;

/**
 * Plan miasta. `miasto` — rekord jak z `planetCities` (`radiusKm`, `sea` — [wschód, północ] ku morzu albo null
 * = bez morza, `rot`, `seed`, `style` ziemski | neon | monument, `capital`, opcjonalnie `kind` — 'ujscie': rzeka),
 * `cele` — `cityTargets` tego miasta. Opcje: `rzeka` — true / false / łamana [[x, y] km] (domyślnie: rzeka, gdy
 * `kind === 'ujscie'` i jest morze).
 * Wynik (wszystko w metrach, x = wschód, y = północ) — opis pól w regule `plan-miasta`.
 */
export function planMiasta(miasto, cele = [], opcje = {}) {
  const S = siatkaMiasta(miasto, cele);
  const { R, obrys, brzeg, oczka, bloki, blokWg, dzielnice, klucz, promienObrysu } = S;
  const celeM = S.cele;
  const [ux, uy] = S.siatka.u, [vx, vy] = S.siatka.v;
  const [OU, OV] = OCZKO;
  const styl = S.styl;
  const PS = STYLE_PLANU[styl];
  const Z = S.ziarno;
  const morze = brzeg.morze;
  const [sx, sy] = brzeg.s;
  const dB = brzeg.d;
  const tx = -sy, ty = sx;                                   // wzdłuż brzegu
  const stolica = !!miasto.capital;
  const kapitol = celeM.find((c) => c.kind === 'kapitol') || null;
  const C = kapitol ? [kapitol.x, kapitol.y] : [0, 0];
  const toU = (x, y) => x * ux + y * uy, toV = (x, y) => x * vx + y * vy;
  const zUV = (u, v) => [u * ux + v * vx, u * uy + v * vy];
  const rhoP = (x, y) => Math.hypot(x, y) / promienObrysu(x, y);
  const naLadzie = (x, y, zapas = 0) => !morze || x * sx + y * sy < dB - zapas;
  const celeOkregi = (zapas) => celeM.map((c) => ({ x: c.x, y: c.y, r: c.r + zapas, id: c.id }));

  // ── RASTER OCZEK ──
  const N = S.N, W = 2 * N + 1;
  const idx = (i, j) => (i < -N || i > N || j < -N || j > N ? -1 : (i + N) * W + (j + N));
  const uzycie = new Uint8Array(W * W);
  const strefa = new Uint8Array(W * W);
  const dzielnicaR = new Int16Array(W * W).fill(-1);
  const dzialkaR = new Int32Array(W * W).fill(-1);
  for (const s of oczka.values()) {
    const k = idx(s.i, s.j);
    uzycie[k] = s.ok ? U_.zabudowa : s.powod === 'poza' ? U_.poza : s.powod === 'brzeg' ? U_.brzeg : s.powod === 'cel' ? U_.cel : U_.droga;
  }
  for (const bl of bloki) for (const o of bl.oc) if (o.s) dzielnicaR[idx(o.i, o.j)] = bl.dz.id;
  const uz = (i, j) => { const k = idx(i, j); return k < 0 ? U_.poza : uzycie[k]; };
  const ustaw = (i, j, u, gdy = null) => { const k = idx(i, j); if (k >= 0 && (gdy === null || gdy.includes(uzycie[k]))) uzycie[k] = u; };

  // pas oczek dotykanych przez jezdnię (prostokąt kwartału w odległości < pol od łamanej)
  const HU = KWARTAL.dl / 2, HV = KWARTAL.gl / 2;
  const pasOczek = (pts, pol, fn) => {
    const byly = new Set();
    for (let k = 1; k < pts.length; k++) {
      const au = toU(...pts[k - 1]), av = toV(...pts[k - 1]), bu = toU(...pts[k]), bv = toV(...pts[k]);
      const i0 = Math.floor((Math.min(au, bu) - pol - HU) / OU) - 1, i1 = Math.ceil((Math.max(au, bu) + pol + HU) / OU) + 1;
      const j0 = Math.floor((Math.min(av, bv) - pol - HV) / OV) - 1, j1 = Math.ceil((Math.max(av, bv) + pol + HV) / OV) + 1;
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const kk = `${i},${j}`;
        if (byly.has(kk)) continue;
        if (odlProstokataOdOdcinka(i * OU - HU, i * OU + HU, j * OV - HV, j * OV + HV, au, av, bu, bv) < pol) { byly.add(kk); fn(i, j); }
      }
    }
  };

  // ── PLAC CENTRALNY ──
  const rPlac = kapitol ? kapitol.r + 230 : 330;
  const rDrogiPlacu = rPlac + 40;
  const rCentrum = Math.max(rPlac + 700, 0.1 * R);
  for (const s of oczka.values()) if (odl(s.x, s.y, C[0], C[1]) < rPlac) ustaw(s.i, s.j, U_.plac, [U_.zabudowa]);

  // ── RZEKA (miasto u ujścia: kanał od brzegu w głąb lądu; łamaną może podać wołający) ──
  let rzeka = null;
  const chceRzeke = Array.isArray(opcje.rzeka) || (opcje.rzeka === true || (opcje.rzeka !== false && miasto.kind === 'ujscie'));
  if (chceRzeke && (morze || Array.isArray(opcje.rzeka))) {
    let pts;
    if (Array.isArray(opcje.rzeka)) pts = opcje.rzeka.map(([x, y]) => [x * 1000, y * 1000]);
    else {
      const t0 = (h01(Z, 301) - 0.5) * 0.5 * R;
      const kat = Math.atan2(-sy, -sx) + (h01(Z, 302) - 0.5) * 0.7;
      const dx = Math.cos(kat), dy = Math.sin(kat), nx = -dy, ny = dx;
      const fi = h01(Z, 303) * Math.PI * 2, A = 220 + 160 * h01(Z, 304);
      const x0 = sx * (dB + 250) + tx * t0, y0 = sy * (dB + 250) + ty * t0;
      pts = [];
      for (let k = 0; k < 200; k++) {
        const s = k * 350;
        const off = A * Math.sin(fi + k * 0.42) * Math.min(1, s / 1500);
        const x = x0 + dx * s + nx * off, y = y0 + dy * s + ny * off;
        pts.push([x, y]);
        if (rhoP(x, y) > 1.12 && s > R * 0.3) break;
      }
    }
    pts = ominOkregi(pts, celeOkregi(110));
    if (pts.length >= 2) {
      rzeka = { punkty: pts, szer: 120 };
      pasOczek(pts, 70, (i, j) => ustaw(i, j, U_.woda, [U_.zabudowa, U_.plac, U_.droga]));
    }
  }

  // ── OBWODNICA (prostokąt siatki z zaokrąglonymi rogami) ──
  // bok +u w kolumnie i = 3k + 2 (wewnętrzna kolumna bloku zewnętrznego — blok wewnątrz zostaje pełny), bok −u w −(3k + 2)
  const R_kier = (dx, dy) => promienObrysu(dx, dy);
  const konflikty = (oU, wartosc) => {
    let n = 0;
    for (const c of celeM) {
      const cu = toU(c.x, c.y), cv = toV(c.x, c.y);
      const d = oU ? Math.abs(cu - wartosc) : Math.abs(cv - wartosc);
      if (d < c.r + 130) n++;
    }
    return n;
  };
  const bokObwodnicy = (oU, znak) => {
    const Rd = R_kier(oU ? ux * znak : vx * znak, oU ? uy * znak : vy * znak);
    const O = oU ? OU : OV;
    let best = null;
    for (let k = 0; k < 200; k++) {
      const w = (3 * k + 2) * O;
      if (w > 0.84 * Rd) break;
      if (w < 0.5 * Rd) continue;
      const sc = Math.abs(w - 0.7 * Rd) / O + 4 * konflikty(oU, w * znak);
      if (!best || sc < best.sc) best = { sc, k, w: w * znak };
    }
    return best ? best.k : Math.max(0, Math.round((0.7 * Rd / O - 2) / 3));
  };
  let kb = { up: bokObwodnicy(true, 1), um: bokObwodnicy(true, -1), vp: bokObwodnicy(false, 1), vm: bokObwodnicy(false, -1) };
  let obwodnica = null;
  for (let proba = 0; proba < 8; proba++) {
    const up = (3 * kb.up + 2) * OU, um = -(3 * kb.um + 2) * OU, vp = (3 * kb.vp + 2) * OV, vm = -(3 * kb.vm + 2) * OV;
    const rc = 0.5 * Math.min(up, -um, vp, -vm);
    let poly = prostokatZaokraglony([ux, uy], [vx, vy], up, um, vp, vm, rc, 10);
    const maks = Math.max(...poly.map(([x, y]) => rhoP(x, y)));
    if (maks > 0.92 && proba < 7) { for (const k of Object.keys(kb)) kb[k] = Math.max(0, kb[k] - 1); continue; }
    if (morze) poly = obetnijPolplaszczyzna(poly, sx, sy, dB - NABRZEZE.gl - 200);
    if (poly.length >= 4) obwodnica = ominOkregi(poly, celeOkregi(KLASY_DROG.autostrada.szer / 2 + ZAPAS_CELU), { zamknieta: true, krok: 80 });
    if (obwodnica && obwodnica.length < 4) obwodnica = null;
    break;
  }

  // ── ARTERIE I AUTOSTRADY WYLOTOWE ──
  const ramiona = [];
  const jr = h01(Z, 311) < 0.5 ? 1 : -1, ir = h01(Z, 312) < 0.5 ? 1 : -1;
  const osMon = S.aleja ? Math.atan2(S.aleja.dy, S.aleja.dx) : null;
  const katSiatki = Math.atan2(uy, ux);
  const roznicaKata = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d <= -Math.PI) d += 2 * Math.PI; return Math.abs(d); };
  for (const [du, dv, typ] of [[1, 0, 'siatka'], [-1, 0, 'siatka'], [0, 1, 'siatka'], [0, -1, 'siatka']]) {
    const d = zUV(du, dv);
    const p0 = du ? zUV(0, jr * OV) : zUV(ir * OU, 0);
    const kat = Math.atan2(d[1], d[0]);
    if (osMon !== null && roznicaKata(kat, osMon) < 0.7) continue;
    ramiona.push({ p0, d, kat, typ, szer: KLASY_DROG.arteria.szer });
  }
  if (R >= 7000) {
    // (miasto do 12 km — najwyżej dwie przekątne: osiem wylotów w małym mieście to plątanina węzłów)
    const nP = R >= 12000 ? PS.przekatne : Math.min(2, PS.przekatne);
    const start = h01(Z, 313) < 0.5 ? 0 : 1;
    for (let k = 0; k < nP; k++) {
      const m = nP === 4 ? k : nP === 2 ? start + 2 * k : 0;
      const kat = katSiatki + Math.PI / 4 + m * Math.PI / 2;
      if (osMon !== null && roznicaKata(kat, osMon) < 0.5) continue;
      ramiona.push({ p0: [0, 0], d: [Math.cos(kat), Math.sin(kat)], kat, typ: 'przekatna', szer: KLASY_DROG.arteria.szer });
    }
  }
  if (osMon !== null) ramiona.push({ p0: [S.aleja.x0, S.aleja.y0], d: [S.aleja.dx, S.aleja.dy], kat: osMon, typ: 'os', szer: S.aleja.szer });
  ramiona.sort((a, b) => a.kat - b.kat);
  const linNabrzezna = dB - NABRZEZE.gl - 13;
  for (const ar of ramiona) {
    const [px, py] = ar.p0, [dx, dy] = ar.d;
    // początek: przecięcie z drogą placu (koło rDrogiPlacu wokół C)
    const fx = px - C[0], fy = py - C[1];
    const b = fx * dx + fy * dy, c = fx * fx + fy * fy - rDrogiPlacu * rDrogiPlacu;
    const tS = -b + Math.sqrt(Math.max(0, b * b - c));
    // koniec: 900 m za obrysem albo droga nabrzeżna
    let tK = tS, doMorza = false, tObrys = null;
    for (let t = tS; t < 3 * R; t += 25) {
      const x = px + dx * t, y = py + dy * t;
      if (morze && x * sx + y * sy >= linNabrzezna) { tK = t; doMorza = true; break; }
      if (tObrys === null && rhoP(x, y) > 1) tObrys = t;
      if (tObrys !== null && t > tObrys + 900) { tK = t; break; }
      tK = t;
    }
    if (doMorza) {
      // dokładnie na linii nabrzeżnej
      const den = dx * sx + dy * sy;
      if (Math.abs(den) > 1e-6) tK = (linNabrzezna - (px * sx + py * sy)) / den;
    }
    ar.doMorza = doMorza;
    let pts = [[px + dx * tS, py + dy * tS], [px + dx * tK, py + dy * tK]];
    pts = ominOkregi(pts, celeOkregi(ar.szer / 2 + ZAPAS_CELU));
    ar.pts = pts;
    if (pts.length < 2) { ar.pusta = true; continue; }
    ar.tObrys = tObrys !== null && !doMorza ? tObrys - tS : null;
    // podział na obwodnicy
    ar.wew = pts; ar.zew = null; ar.teren = null; ar.wezel = null;
    if (obwodnica) {
      const X = przecieciaLamanych(pts, obwodnica);
      if (X.length) {
        const L = dlugoscLamanej(pts);
        ar.wezel = [X[0].x, X[0].y];
        ar.wew = wycinekLamanej(pts, 0, X[0].sA);
        if (!doMorza && L - X[0].sA > 200) {
          const zew = wycinekLamanej(pts, X[0].sA, L);
          // obrys wzdłuż łamanej: pierwszy punkt za obrysem
          const Lz = dlugoscLamanej(zew);
          let sO = Lz;
          for (let s = 0; s <= Lz; s += 20) { const [x, y] = punktNaLamanej(zew, s); if (rhoP(x, y) > 1) { sO = s; break; } }
          ar.zew = sO > 1 ? wycinekLamanej(zew, 0, sO) : null;
          ar.teren = sO < Lz - 1 ? wycinekLamanej(zew, sO, Lz) : null;
          if (!ar.zew) { ar.zew = ar.teren; ar.teren = null; }
        }
      }
    }
  }

  for (let k = ramiona.length - 1; k >= 0; k--) if (ramiona[k].pusta) ramiona.splice(k, 1);

  // ── DROGA NABRZEŻNA (bulwar za pasem nabrzeży) ──
  let nabrzezna = null;
  if (morze) {
    const pts = [];
    for (let a = -R * 1.2; a <= R * 1.2; a += 100) {
      const x = sx * linNabrzezna + tx * a, y = sy * linNabrzezna + ty * a;
      if (rhoP(x, y) <= 0.99) pts.push([x, y]);
    }
    if (pts.length >= 2) nabrzezna = ominOkregi(uproszczona(pts, 0.5), celeOkregi(KLASY_DROG.aleja.szer / 2 + ZAPAS_CELU));
    if (nabrzezna && nabrzezna.length < 2) nabrzezna = null;
  }

  // ── DROGA PLACU (pierścień wokół placu centralnego) ──
  const drogaPlacu = [];
  for (let k = 0; k <= 36; k++) { const a = (k / 36) * Math.PI * 2; drogaPlacu.push([C[0] + Math.cos(a) * rDrogiPlacu, C[1] + Math.sin(a) * rDrogiPlacu]); }
  const drogaPlacuO = ominOkregi(drogaPlacu, celeM.filter((c) => c !== kapitol).map((c) => ({ x: c.x, y: c.y, r: c.r + KLASY_DROG.aleja.szer / 2 + ZAPAS_CELU })), { zamknieta: true });

  // rezerwacja pasów szerokich dróg (oczka → droga)
  const zarezerwuj = (pts, pol) => pasOczek(pts, pol, (i, j) => ustaw(i, j, U_.droga, [U_.zabudowa, U_.plac]));
  if (obwodnica) zarezerwuj(obwodnica, KLASY_DROG.autostrada.szer / 2 + 10);
  for (const ar of ramiona) {
    zarezerwuj(ar.wew, ar.szer / 2 + 10);
    if (ar.zew) zarezerwuj(ar.zew, KLASY_DROG.autostrada.szer / 2 + 10);
  }
  zarezerwuj(drogaPlacuO, KLASY_DROG.aleja.szer / 2 + 5);

  // ── DZIAŁKI ──
  const dzialki = [];
  const wolneProstokat = (i0, j0, ni, nj) => {
    for (let i = i0; i < i0 + ni; i++) for (let j = j0; j < j0 + nj; j++) if (uz(i, j) !== U_.zabudowa) return false;
    return true;
  };
  const srodekProstokata = (i0, j0, ni, nj) => zUV((i0 + (ni - 1) / 2) * OU, (j0 + (nj - 1) / 2) * OV);
  const dodajDzialke = (rodzaj, i0, j0, ni, nj, extra = {}) => {
    const id = dzialki.length;
    const [x, y] = srodekProstokata(i0, j0, ni, nj);
    let oczek = 0;
    for (let i = i0; i < i0 + ni; i++) for (let j = j0; j < j0 + nj; j++) {
      const k = idx(i, j);
      if (k >= 0 && (uzycie[k] === U_.zabudowa || (extra.nadDrogami && uzycie[k] === U_.droga))) {
        if (uzycie[k] === U_.zabudowa) uzycie[k] = U_.dzialka;
        if (dzialkaR[k] < 0) { dzialkaR[k] = id; oczek++; }
      }
    }
    const d = { id, rodzaj, strefa: '', i0, j0, ni, nj, x: r1(x), y: r1(y), obrot: +S.rot.toFixed(5), dl: ni * OU - ULICA, gl: nj * OV - ULICA, oczek, dojazd: -1, ...extra };
    delete d.nadDrogami;
    dzialki.push(d);
    return d;
  };
  const blokPelny = (bl) => wolneProstokat(bl.a * BLOK - 1, bl.b * BLOK - 1, 3, 3);
  const dzialkaBloku = (rodzaj, bl, extra) => dodajDzialke(rodzaj, bl.a * BLOK - 1, bl.b * BLOK - 1, 3, 3, extra);

  // węzły wielopoziomowe (rzut koła; oczka zabudowy w rzucie → działka węzła)
  const wezlyDrogowe = [];
  for (const ar of ramiona) {
    if (!ar.wezel) continue;
    let typ = ar.zew ? (ar.typ === 'siatka' ? 'koniczyna' : 'turbina') : 'polkoniczyna';
    let r = WEZEL_R[typ];
    const [x, y] = ar.wezel;
    while (r > 140 && celeM.some((c) => odl(x, y, c.x, c.y) < c.r + r)) r -= 20;
    const cu = toU(x, y), cv = toV(x, y);
    const i0 = Math.round((cu - r) / OU), i1 = Math.round((cu + r) / OU), j0 = Math.round((cv - r) / OV), j1 = Math.round((cv + r) / OV);
    let dz = null;
    if (!celeM.some((c) => odl(x, y, c.x, c.y) < c.r + r)) {
      dz = dodajDzialke('wezel', i0, j0, i1 - i0 + 1, j1 - j0 + 1, { nadDrogami: true, r, typWezla: typ, x: r1(x), y: r1(y) });
      // oczka prostokąta poza kołem rzutu oddaj (działka węzła = koło)
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const k = idx(i, j);
        if (k < 0 || dzialkaR[k] !== dz.id) continue;
        const [ox, oy] = zUV(i * OU, j * OV);
        if (odl(ox, oy, x, y) > r + 0.5 * Math.min(OU, OV)) { dzialkaR[k] = -1; if (uzycie[k] === U_.dzialka) uzycie[k] = U_.zabudowa; dz.oczek--; }
      }
    }
    wezlyDrogowe.push({ ramie: ar, x, y, typ, r, dzialka: dz ? dz.id : -1 });
  }

  // dzielnice przemysłowe: na zewnątrz śródmieścia, przy morzu (port) albo z wiatrem (kierunek z ziarna)
  const katWiatru = h01(Z, 321) * Math.PI * 2, wiatr = [Math.cos(katWiatru), Math.sin(katWiatru)];
  const ocenaPrzemyslu = (dz) => {
    if (dz.typ === 'srodmiescie') return -Infinity;
    const l = Math.hypot(dz.x, dz.y) || 1;
    let s = 1 - Math.abs(dz.rho - 0.74) * 2;
    if (morze) s += 0.9 * Math.min(1, Math.max(0, (dz.x * sx + dz.y * sy) / dB));
    else s += 0.6 * (dz.x * wiatr[0] + dz.y * wiatr[1]) / l;
    if (odl(dz.x, dz.y, C[0], C[1]) < 0.35 * R) s -= 1;
    return s + 0.15 * h01(Z, 322, dz.id);
  };
  const nPrz = Math.max(dzielnice.length >= 12 ? 2 : 1, Math.min(6, Math.round(dzielnice.length * PS.przemysl)));
  const przemysl = new Set();
  {
    const oceny = dzielnice.map((dz) => ocenaPrzemyslu(dz));
    let pierwsza = -1;
    for (const dz of dzielnice) if (oceny[dz.id] > -Infinity && (pierwsza < 0 || oceny[dz.id] > oceny[pierwsza])) pierwsza = dz.id;
    if (pierwsza >= 0) przemysl.add(pierwsza);
    while (przemysl.size < nPrz) {
      let best = -1;
      for (const id of przemysl) for (const s of dzielnice[id].sasiedzi) {
        if (przemysl.has(s.id) || !(oceny[s.id] > -Infinity)) continue;
        if (best < 0 || oceny[s.id] > oceny[best]) best = s.id;
      }
      if (best < 0) break;
      przemysl.add(best);
    }
  }
  let srodekPrzemyslu = null;
  {
    let x = 0, y = 0, n = 0;
    for (const id of przemysl) for (const bl of dzielnice[id].bloki) { x += bl.x; y += bl.y; n++; }
    if (n) srodekPrzemyslu = [x / n, y / n];
  }

  // port: pas przy brzegu (do ~1,1 km w głąb) na odcinku brzegu najbliżej przemysłu
  let port = null;
  if (morze) {
    const tc = srodekPrzemyslu ? srodekPrzemyslu[0] * tx + srodekPrzemyslu[1] * ty : 0;
    port = { t0: tc - 0.27 * R, t1: tc + 0.27 * R, glebokosc: 750 };
  }
  const wPorcie = (x, y) => !!port && dB - (x * sx + y * sy) < port.glebokosc && (x * tx + y * ty) > port.t0 && (x * tx + y * ty) < port.t1;

  // kosmodrom: prostokąt bloków na zewnątrz, od strony lądu, przy autostradzie wylotowej
  const wylotyZew = ramiona.filter((a) => a.zew).map((a) => a.zew.concat(a.teren ? a.teren.slice(1) : []));
  const rozmiaryKosm = stolica || R >= 14000 ? [[3, 2], [2, 3], [2, 2], [2, 1], [1, 2], [1, 1]] : [[2, 2], [2, 1], [1, 2], [1, 1]];
  let kosmodrom = null;
  for (const [na, nb] of rozmiaryKosm) {
    let best = null;
    for (const bl of bloki) {
      const i0 = bl.a * BLOK - 1, j0 = bl.b * BLOK - 1;
      if (!wolneProstokat(i0, j0, na * 3, nb * 3)) continue;
      const [x, y] = srodekProstokata(i0, j0, na * 3, nb * 3);
      const rho = rhoP(x, y);
      if (rho > 0.97 || wPorcie(x, y)) continue;
      let sc = -Math.abs(rho - 0.8) * 3;
      if (morze) sc -= 1.2 * (x * sx + y * sy) / R;
      let dW = Infinity;
      for (const w of wylotyZew) dW = Math.min(dW, odlLamanejOdPunktu(w, x, y));
      if (dW < Infinity) sc -= Math.max(0, dW - 500) / 1500;
      sc += Math.min(1, odl(x, y, C[0], C[1]) / (0.5 * R));
      if (srodekPrzemyslu) sc -= 0.4 * Math.max(0, 1 - odl(x, y, ...srodekPrzemyslu) / (0.3 * R));
      sc += 0.1 * h01(Z, 331, bl.a, bl.b);
      if (!best || sc > best.sc) best = { sc, i0, j0, na, nb };
    }
    if (best) {
      const d = dodajDzialke('kosmodrom', best.i0, best.j0, best.na * 3, best.nb * 3, { blokow: [best.na, best.nb] });
      // płyty lądowisk: siatka w rzucie (krok ~250 m)
      const pady = [];
      const nU = Math.max(1, Math.floor(d.dl / 260)), nV = Math.max(1, Math.floor(d.gl / 260));
      const cu = toU(d.x, d.y), cv = toV(d.x, d.y);
      for (let a = 0; a < nU; a++) for (let b = 0; b < nV; b++) {
        const [px, py] = zUV(cu + (a - (nU - 1) / 2) * (d.dl / nU), cv + (b - (nV - 1) / 2) * (d.gl / nV));
        pady.push([r1(px), r1(py)]);
      }
      d.pady = pady;
      kosmodrom = d;
      break;
    }
  }

  // elektrownia: pełny blok na skraju przemysłu (przy morzu — chłodzenie), daleko od kapitolu
  let elektrownia = null;
  {
    let best = null;
    for (const bl of bloki) {
      if (!blokPelny(bl)) continue;
      const rho = rhoP(bl.x, bl.y);
      if (rho < 0.45) continue;
      let sc = (przemysl.has(bl.dz.id) ? 2 : 0) + rho;
      if (srodekPrzemyslu) sc -= odl(bl.x, bl.y, ...srodekPrzemyslu) / R;
      if (morze) sc += 0.5 * Math.min(1, Math.max(0, (bl.x * sx + bl.y * sy) / dB));
      if (wPorcie(bl.x, bl.y)) sc -= 3;
      sc += 0.05 * h01(Z, 341, bl.a, bl.b);
      if (!best || sc > best.sc) best = { sc, bl };
    }
    if (best) elektrownia = dzialkaBloku('elektrownia', best.bl);
  }

  // przemysł i port: bloki → hale, magazyny, zbiorniki, zakłady; w porcie — terminale. Blok niepełny (aleja, pole
  // celu, pas drogi) — największy wolny prostokąt 3 × 2 / 2 × 3 oczka w bloku
  const czescBloku = (bl) => {
    const i0 = bl.a * BLOK - 1, j0 = bl.b * BLOK - 1;
    for (const [di, dj, ni, nj] of [[0, 0, 3, 3], [0, 0, 3, 2], [0, 1, 3, 2], [0, 0, 2, 3], [1, 0, 2, 3]]) {
      if (wolneProstokat(i0 + di, j0 + dj, ni, nj)) return [i0 + di, j0 + dj, ni, nj];
    }
    return null;
  };
  for (const bl of bloki.slice().sort((p, q) => p.a - q.a || p.b - q.b)) {
    // terminal: blok, którego środek leży w pasie portu powiększonym o pół bloku (pełne bloki zaczynają się ~400 m od brzegu)
    const wPorcieBlok = !!port && dB - (bl.x * sx + bl.y * sy) < port.glebokosc + 450 && (bl.x * tx + bl.y * ty) > port.t0 && (bl.x * tx + bl.y * ty) < port.t1;
    const pr = czescBloku(bl);
    if (!pr) continue;
    if (wPorcieBlok && bl.dz.typ !== 'srodmiescie') { dodajDzialke('terminal', ...pr); continue; }
    if (!przemysl.has(bl.dz.id)) continue;
    const h = h01(Z, 351, bl.a, bl.b);
    const rodzaj = TYPY_PRZEMYSLU.find(([, p]) => h < p)[0];
    dodajDzialke(rodzaj, ...pr);
  }

  // obrzeża: farmy pod szkłem, woda (odsalarnia przy morzu), recykling (przy przemyśle)
  {
    const kand = [];
    for (const dz of dzielnice) {
      if (dz.typ !== 'obrzeza' || przemysl.has(dz.id)) continue;
      const pelne = dz.bloki.filter(blokPelny).sort((p, q) => h01(Z, 361, p.a, p.b) - h01(Z, 361, q.a, q.b));
      if (pelne.length) kand.push({ dz, bloki: pelne });
    }
    const wziete = new Set();
    const wez = (rodzaj, ocena) => {
      let best = null;
      for (const k of kand) for (const bl of k.bloki) {
        if (wziete.has(bl) || !blokPelny(bl)) continue;
        const sc = ocena(bl);
        if (!best || sc > best.sc) best = { sc, bl };
      }
      if (best) { wziete.add(best.bl); dzialkaBloku(rodzaj, best.bl); }
    };
    if (kand.length) {
      wez(morze ? 'odsalanie' : 'woda', (bl) => (morze ? (bl.x * sx + bl.y * sy) / R : -odl(bl.x, bl.y, C[0], C[1]) / R) + 0.05 * h01(Z, 362, bl.a, bl.b));
      wez('recykling', (bl) => (srodekPrzemyslu ? -odl(bl.x, bl.y, ...srodekPrzemyslu) / R : 0) + 0.05 * h01(Z, 363, bl.a, bl.b));
      for (const k of kand) {
        if (h01(Z, 364, k.dz.id) > PS.obrzezaSpec) continue;
        const bl = k.bloki.find((b) => !wziete.has(b) && blokPelny(b));
        if (bl) { wziete.add(bl); dzialkaBloku('szklarnie', bl); }
      }
    }
  }

  // podstacje: grupy ~4 dzielnic (najdalszy punkt od wybranych), podstacja na wolnym oczku najbliżej środka grupy
  const energia = { elektrownia: elektrownia ? elektrownia.id : -1, podstacje: [] };
  {
    const K = Math.max(1, Math.ceil(dzielnice.length / 4));
    const ziarnaG = [];
    const start = elektrownia ? dzielnice.reduce((b, dz) => (odl(dz.x, dz.y, elektrownia.x, elektrownia.y) < odl(b.x, b.y, elektrownia.x, elektrownia.y) ? dz : b), dzielnice[0]) : dzielnice[0];
    if (start) ziarnaG.push(start);
    while (ziarnaG.length < K) {
      let best = null, bd = -1;
      for (const dz of dzielnice) {
        let d = Infinity;
        for (const g of ziarnaG) d = Math.min(d, odl(dz.x, dz.y, g.x, g.y));
        if (d > bd) { bd = d; best = dz; }
      }
      if (!best || bd <= 0) break;
      ziarnaG.push(best);
    }
    const grupy = ziarnaG.map(() => []);
    for (const dz of dzielnice) {
      let g = 0;
      for (let k = 1; k < ziarnaG.length; k++) if (odl(dz.x, dz.y, ziarnaG[k].x, ziarnaG[k].y) < odl(dz.x, dz.y, ziarnaG[g].x, ziarnaG[g].y)) g = k;
      grupy[g].push(dz.id);
    }
    grupy.forEach((ids, g) => {
      if (!ids.length) return;
      let x = 0, y = 0;
      for (const id of ids) { x += dzielnice[id].x; y += dzielnice[id].y; }
      x /= ids.length; y /= ids.length;
      let best = null, bd = Infinity;
      for (const s of oczka.values()) {
        if (uz(s.i, s.j) !== U_.zabudowa) continue;
        const d = odl(s.x, s.y, x, y);
        if (d < bd) { bd = d; best = s; }
      }
      if (!best) return;
      const d = dodajDzialke('podstacja', best.i, best.j, 1, 1);
      energia.podstacje.push({ dzialka: d.id, zasila: ids.slice().sort((p, q) => p - q), cele: [] });
    });
    for (const c of celeM) {
      if (c.kind === 'kapitol' && !energia.podstacje.length) continue;
      let best = null, bd = Infinity;
      for (const p of energia.podstacje) { const d = dzialki[p.dzialka]; const dd = odl(c.x, c.y, d.x, d.y); if (dd < bd) { bd = dd; best = p; } }
      if (best) best.cele.push(c.id);
    }
  }

  // ── GRAF DRÓG ──
  const G = new GrafDrog(400);
  const wnetrzaDzialek = dzialki.filter((d) => d.rodzaj !== 'wezel' && (d.ni > 3 || d.nj > 3));
  const wDzialce = (x, y) => {
    const cu = toU(x, y), cv = toV(x, y);
    for (const d of wnetrzaDzialek) {
      const u0 = (d.i0 - 0.5) * OU + 20, u1 = (d.i0 + d.ni - 0.5) * OU - 20, v0 = (d.j0 - 0.5) * OV + 20, v1 = (d.j0 + d.nj - 0.5) * OV - 20;
      if (cu > u0 && cu < u1 && cv > v0 && cv < v1) return true;
    }
    return false;
  };
  const rogOk = (x, y) => rhoP(x, y) <= 1 && naLadzie(x, y, NABRZEZE.gl + 30) && !celeM.some((c) => odl(x, y, c.x, c.y) < c.r + ULICA / 2 + 5);
  // koło węzła wielopoziomowego należy do łącznic (estakady i pętle w warstwie gruntu) — bez ulic i alei w poziomie
  const wKoleWezla = (ax, ay, bx, by, pol) => wezlyDrogowe.some((w) => odlOdOdcinka(w.x, w.y, ax, ay, bx, by) < w.r + pol);
  const wezlyRogow = new Map();
  const wezelRogu = (ca, cb) => {
    const kk = `${ca},${cb}`;
    if (wezlyRogow.has(kk)) return wezlyRogow.get(kk);
    const [x, y] = zUV((3 * ca + 1.5) * OU, (3 * cb + 1.5) * OV);
    const id = rogOk(x, y) ? G.dodajWezel(x, y, 'skrzyzowanie') : -1;
    wezlyRogow.set(kk, id);
    return id;
  };
  const AB = Math.ceil(N / BLOK) + 2;
  for (let ca = -AB; ca <= AB; ca++) {
    for (let cb = -AB; cb <= AB; cb++) {
      for (const [da, db] of [[1, 0], [0, 1]]) {
        const [ax, ay] = zUV((3 * ca + 1.5) * OU, (3 * cb + 1.5) * OV);
        const [bx, by] = zUV((3 * (ca + da) + 1.5) * OU, (3 * (cb + db) + 1.5) * OV);
        if (!rogOk(ax, ay) || !rogOk(bx, by)) continue;
        if (celeM.some((c) => odlOdOdcinka(c.x, c.y, ax, ay, bx, by) < c.r + ULICA / 2 + 5)) continue;
        if (wDzialce((ax + bx) / 2, (ay + by) / 2)) continue;
        if (wKoleWezla(ax, ay, bx, by, ULICA / 2)) continue;
        const a = wezelRogu(ca, cb), b = wezelRogu(ca + da, cb + db);
        if (a >= 0 && b >= 0) G.dodajKrawedz(a, b, 'ulica');
      }
    }
  }
  // łączniki do drogi nabrzeżnej: ulica z rogu na lądzie, której drugi róg leży w pasie brzegu, dochodzi do linii
  // nabrzeżnej (węzeł końca — drogę nabrzeżną wstawia się niżej i łączy z nim)
  if (morze) {
    for (let ca = -AB; ca <= AB; ca++) for (let cb = -AB; cb <= AB; cb++) for (const [da, db] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const [ax, ay] = zUV((3 * ca + 1.5) * OU, (3 * cb + 1.5) * OV);
      const [bx, by] = zUV((3 * (ca + da) + 1.5) * OU, (3 * (cb + db) + 1.5) * OV);
      if (!rogOk(ax, ay) || naLadzie(bx, by, NABRZEZE.gl + 30)) continue;
      const wa = ax * sx + ay * sy, wb = bx * sx + by * sy;
      if (!(wb > linNabrzezna && wa < linNabrzezna)) continue;
      const t = (linNabrzezna - wa) / (wb - wa);
      const px = ax + (bx - ax) * t, py = ay + (by - ay) * t;
      if (rhoP(px, py) > 0.99 || celeM.some((c) => odlOdOdcinka(c.x, c.y, ax, ay, px, py) < c.r + ULICA / 2 + 5)) continue;
      const a = wezelRogu(ca, cb);
      if (a >= 0) G.dodajKrawedz(a, G.wezelLubNowy(px, py, 1), 'ulica');
    }
  }
  const naziemne = (e) => e.klasa !== 'autostrada';
  // arterie (wnętrze obwodnicy)
  ramiona.forEach((ar, k) => {
    ar.id = k;
    G.wstawLamana(ar.wew, 'arteria', { laczy: naziemne, linia: k, szer: ar.szer });
  });
  if (drogaPlacuO.length >= 2) G.wstawLamana(drogaPlacuO, 'aleja', { laczy: naziemne, linia: -2 });
  if (nabrzezna) G.wstawLamana(nabrzezna, 'aleja', { laczy: naziemne, linia: -3 });
  // aleje między dzielnicami (rząd oddany przez dalszą dzielnicę) — poza tymi, które biegną wzdłuż szerokiej drogi
  const odcinkiAlei = [];
  for (const o of S.odcinkiAlei) {
    let pts;
    if (o.da) { const i = 3 * o.a + o.da; pts = [zUV(i * OU, (3 * o.b - 1.5) * OV), zUV(i * OU, (3 * o.b + 1.5) * OV)]; }
    else { const j = 3 * o.b + o.db; pts = [zUV((3 * o.a - 1.5) * OU, j * OV), zUV((3 * o.a + 1.5) * OU, j * OV)]; }
    const mx = (pts[0][0] + pts[1][0]) / 2, my = (pts[0][1] + pts[1][1]) / 2;
    if (!pts.every(([x, y]) => rogOk(x, y))) continue;
    if (!naLadzie(mx, my, NABRZEZE.gl + 30) || rhoP(mx, my) > 1) continue;
    if (celeM.some((c) => odlOdOdcinka(c.x, c.y, pts[0][0], pts[0][1], pts[1][0], pts[1][1]) < c.r + KLASY_DROG.aleja.szer / 2)) continue;
    if (wDzialce(mx, my)) continue;
    if (wKoleWezla(pts[0][0], pts[0][1], pts[1][0], pts[1][1], KLASY_DROG.aleja.szer / 2)) continue;
    // wzdłuż szerokiej drogi (równolegle, < 40 m) — pomiń
    let wzdluz = false;
    for (const id of G.krawedzieWPoblizu(mx - 40, my - 40, mx + 40, my + 40)) {
      const e = G.krawedzie[id];
      if (e.klasa !== 'arteria' && e.klasa !== 'autostrada') continue;
      const A = G.wezly[e.a], B = G.wezly[e.b];
      if (odlOdOdcinka(mx, my, A.x, A.y, B.x, B.y) < 40) { wzdluz = true; break; }
    }
    if (wzdluz) continue;
    odcinkiAlei.push(pts);
  }
  for (const pts of odcinkiAlei) G.wstawLamana(pts, 'aleja', { laczy: naziemne, linia: -4 });
  // PRZEDŁUŻENIA ALEI: koniec łańcucha alei, który wchodzi w samą ulicę (60 m jezdni kończy się na 26 m — w 3D ślepy
  // koniec), biegnie dalej tym samym rzędem oczek do najbliższej szerokiej drogi naziemnej (aleja, arteria, droga placu,
  // nabrzeżna) w zasięgu `PRZEDLUZENIE_ALEI` — o ile po drodze nie ma pola celu, działki, placu, koła węzła ani brzegu.
  // Rząd oczek pod przedłużeniem → „droga” (jak aleja dzielnic: blok oddaje skrajny rząd).
  const przedluzeniaAlei = [];
  {
    const konce = new Map();
    const kl = (x, y) => `${Math.round(x)},${Math.round(y)}`;
    for (const pts of odcinkiAlei) for (let k = 0; k < 2; k++) {
      const p = pts[k], q = pts[1 - k], key = kl(p[0], p[1]);
      const z = konce.get(key);
      if (z) z.n++; else konce.set(key, { p, q, n: 1 });
    }
    const adjA = G.sasiedztwo();
    const szeroka = (e) => !e.usunieta && (e.klasa === 'arteria' || e.klasa === 'aleja');
    const halfA = KLASY_DROG.aleja.szer / 2;
    for (const { p, q, n } of konce.values()) {
      if (n !== 1) continue;
      const w = G.wezelW(p[0], p[1], 2);
      // koniec już na szerokiej drodze (poza samym łańcuchem: inna aleja pod kątem, arteria, droga placu, nabrzeżna)
      if (w >= 0 && adjA[w] && adjA[w].some(({ e }) => {
        const k = G.krawedzie[e];
        if (!szeroka(k)) return false;
        const A = G.wezly[k.a], B = G.wezly[k.b];
        // krawędź tego samego łańcucha (współliniowa z odcinkiem p–q) się nie liczy
        return odlOdOdcinka(A.x, A.y, p[0], p[1], q[0], q[1]) > 1 || odlOdOdcinka(B.x, B.y, p[0], p[1], q[0], q[1]) > 1;
      })) continue;
      const L0 = odl(p[0], p[1], q[0], q[1]) || 1;
      const dx = (p[0] - q[0]) / L0, dy = (p[1] - q[1]) / L0;
      const ex = p[0] + dx * PRZEDLUZENIE_ALEI, ey = p[1] + dy * PRZEDLUZENIE_ALEI;
      let hit = null;
      for (const id of G.krawedzieWPoblizu(p[0], p[1], ex, ey, 1)) {
        const k = G.krawedzie[id];
        if (!szeroka(k)) continue;
        const A = G.wezly[k.a], B = G.wezly[k.b];
        const X = przeciecie(p[0], p[1], ex, ey, A.x, A.y, B.x, B.y, 1e-7);
        if (!X || X.s * PRZEDLUZENIE_ALEI < 40) continue;
        if (!hit || X.s < hit.s) hit = X;
      }
      if (!hit) continue;
      const hx = hit.x, hy = hit.y;
      let ok = true;
      for (let s = 0; s <= 1 && ok; s += 0.05) {
        const x = p[0] + (hx - p[0]) * s, y = p[1] + (hy - p[1]) * s;
        if (rhoP(x, y) > 1 || !naLadzie(x, y, NABRZEZE.gl + 30)) ok = false;
      }
      if (!ok) continue;
      if (celeM.some((c) => odlOdOdcinka(c.x, c.y, p[0], p[1], hx, hy) < c.r + halfA + ZAPAS_CELU)) continue;
      if (wKoleWezla(p[0], p[1], hx, hy, halfA)) continue;
      // oczka pod pasem: tylko zabudowa i drogi (bez działek, placu, celów)
      pasOczek([p, [hx, hy]], halfA + 10, (i, j) => {
        const k = idx(i, j);
        if (k < 0) return;
        if (dzialkaR[k] >= 0 || uzycie[k] === U_.plac || uzycie[k] === U_.cel) ok = false;
      });
      if (!ok) continue;
      przedluzeniaAlei.push([[p[0], p[1]], [hx, hy]]);
    }
    for (const pts of przedluzeniaAlei) {
      pasOczek(pts, halfA + 10, (i, j) => ustaw(i, j, U_.droga, [U_.zabudowa]));
      G.wstawLamana(pts, 'aleja', { laczy: naziemne, linia: -4 });
    }
  }
  // obwodnica: łączy się tylko z arteriami (węzły), nad resztą wiadukty
  if (obwodnica) G.wstawLamana(obwodnica, 'autostrada', { laczy: (e) => e.klasa === 'arteria' && e.linia >= 0, linia: -5, typWezla: 'wezel' });
  // autostrady wylotowe: od węzła na obwodnicy (początek łamanej) w teren, bez skrzyżowań w poziomie
  for (const ar of ramiona) {
    if (!ar.zew) continue;
    G.wstawLamana(ar.zew, 'autostrada', { laczy: () => false, linia: ar.id });
    if (ar.teren) G.wstawLamana(ar.teren, 'autostrada', { laczy: () => false, linia: ar.id, teren: true, typKonca: 'wylot' });
  }
  // tylko składowa ze środkiem miasta
  const mapaW = G.zostawSkladowa(C[0], C[1]);
  void mapaW;

  // węzły drogowe → id węzła grafu (po przenumerowaniu); typy węzłów
  const naziemnyWezel = new Uint8Array(G.wezly.length);
  for (const e of G.krawedzie) if (e.klasa !== 'autostrada') { naziemnyWezel[e.a] = 1; naziemnyWezel[e.b] = 1; }
  for (const w of wezlyDrogowe) {
    w.wezel = G.wezelW(w.x, w.y, 3);
    if (w.wezel >= 0) G.wezly[w.wezel].typ = 'wezel';
  }

  // dojazdy: cele (brama na skraju pola) i działki (najbliższy węzeł naziemny; odnoga, gdy dalej niż 40 m)
  const najblizszyNaziemny = (x, y, ocena = null) => {
    let best = -1, bd = Infinity;
    for (const w of G.wezly) {
      if (!naziemnyWezel[w.id]) continue;
      const d = ocena ? ocena(w) : odl(x, y, w.x, w.y);
      if (d < bd) { bd = d; best = w.id; }
    }
    return best;
  };
  const dojazdyCelow = [];
  for (const c of celeM) {
    const n = najblizszyNaziemny(c.x, c.y, (w) => {
      const d = odl(c.x, c.y, w.x, w.y);
      // odnoga nie może przecinać innego pola
      const zly = celeM.some((o) => o !== c && odlOdOdcinka(o.x, o.y, c.x, c.y, w.x, w.y) < o.r);
      return zly ? Infinity : d;
    });
    if (n < 0) { dojazdyCelow.push({ cel: c.id, wezel: -1, brama: -1 }); continue; }
    const w = G.wezly[n];
    const l = odl(c.x, c.y, w.x, w.y) || 1;
    const gx = c.x + (w.x - c.x) / l * c.r, gy = c.y + (w.y - c.y) / l * c.r;
    const brama = G.dodajWezel(gx, gy, 'brama');
    G.dodajKrawedz(n, brama, 'dojazd');
    naziemnyWezel[brama] = 0;
    dojazdyCelow.push({ cel: c.id, wezel: n, brama });
  }

  // ── KOLEJ MAGNETYCZNA (estakada nad szerokimi drogami) ──
  const adjG = () => G.sasiedztwo();
  let adj = adjG();
  const wagaKolei = (e) => (e.teren ? Infinity : e.klasa === 'arteria' ? 1 : e.klasa === 'autostrada' ? 1.15 : e.klasa === 'aleja' ? 1.3 : e.klasa === 'ulica' ? 6 : Infinity);
  const wezelPrzy = (x, y) => {
    let best = -1, bd = Infinity;
    for (const w of G.wezly) {
      if (w.typ === 'brama') continue;
      const d = odl(x, y, w.x, w.y);
      if (d < bd) { bd = d; best = w.id; }
    }
    return best;
  };
  const trasaKolei = (A, B) => {
    const r = aGwiazdkaZakretami(G.wezly, G.krawedzie, adj, A, B, wagaKolei, KARA_ZAKRETU_KOLEI);
    return r ? r.wezly.map((n) => [G.wezly[n].x, G.wezly[n].y]) : null;
  };
  const linie = [];
  const nC = wezelPrzy(C[0] + rDrogiPlacu, C[1]);
  const srodekPortu = (() => {
    const t = dzialki.filter((d) => d.rodzaj === 'terminal');
    if (!t.length) return null;
    return [t.reduce((s, d) => s + d.x, 0) / t.length, t.reduce((s, d) => s + d.y, 0) / t.length];
  })();
  {
    const A = kosmodrom ? [kosmodrom.x, kosmodrom.y] : zUV(-0.75 * R, 0);
    const B = srodekPortu || srodekPrzemyslu || [C[0] - (A[0] - C[0]), C[1] - (A[1] - C[1])];
    // początek M1 przy kosmodromie: węzeł ramienia arterii / autostrady wylotowej (kosmodrom stoi przy wylocie), gdy jest blisko
    const szerokiePrzy = (x, y, maks) => {
      const szer = new Uint8Array(G.wezly.length);
      for (const e of G.krawedzie) if (!e.teren && e.linia >= 0 && (e.klasa === 'arteria' || e.klasa === 'autostrada')) { szer[e.a] = 1; szer[e.b] = 1; }
      let best = -1, bd = maks;
      for (const w of G.wezly) { if (!szer[w.id]) continue; const d = odl(x, y, w.x, w.y); if (d < bd) { bd = d; best = w.id; } }
      return best >= 0 ? best : wezelPrzy(x, y);
    };
    const p1 = trasaKolei(kosmodrom ? szerokiePrzy(...A, 2500) : wezelPrzy(...A), nC), p2 = trasaKolei(nC, wezelPrzy(...B));
    if (p1 && p2) linie.push({ nazwa: 'M1', rodzaj: 'pasazerska', punkty: uproszczona(p1.concat(p2.slice(1)), 1), zamknieta: false });
    // M2: w poprzek M1
    const kat = Math.atan2(A[1] - C[1], A[0] - C[0]) + Math.PI / 2;
    // końce M2: węzeł na obwodnicy ramienia najbliższego kierunkowi (arteria prowadzi estakadę), inaczej punkt 0,8 R
    const koniec = (zn) => {
      const kk = kat + (zn < 0 ? Math.PI : 0);
      let best = null, bd = 0.9;
      for (const w of wezlyDrogowe) {
        const d = roznicaKata(Math.atan2(w.y - C[1], w.x - C[0]), kk);
        if (d < bd) { bd = d; best = [w.x, w.y]; }
      }
      if (best) return best;
      for (let f = 0.8; f > 0.3; f -= 0.05) {
        const x = C[0] + Math.cos(kat) * zn * f * R, y = C[1] + Math.sin(kat) * zn * f * R;
        if (rhoP(x, y) < 0.92 && naLadzie(x, y, 600)) return [x, y];
      }
      return null;
    };
    const k1 = koniec(1), k2 = koniec(-1);
    if (k1 && k2) {
      const q1 = trasaKolei(wezelPrzy(...k1), nC), q2 = trasaKolei(nC, wezelPrzy(...k2));
      if (q1 && q2) linie.push({ nazwa: 'M2', rodzaj: 'pasazerska', punkty: uproszczona(q1.concat(q2.slice(1)), 1), zamknieta: false });
    }
    if (obwodnica && (stolica || R >= PS.kolejObwodowa)) linie.push({ nazwa: 'M3', rodzaj: 'pasazerska', punkty: uproszczona(obwodnica, 1), zamknieta: true });
    if (srodekPortu && srodekPrzemyslu && odl(...srodekPortu, ...srodekPrzemyslu) > 900) {
      const t = trasaKolei(wezelPrzy(...srodekPortu), wezelPrzy(...srodekPrzemyslu));
      if (t) linie.push({ nazwa: 'T1', rodzaj: 'towarowa', punkty: uproszczona(t, 1), zamknieta: false });
    }
  }
  linie.forEach((l, k) => { l.id = k; l.dl = Math.round(dlugoscLamanej(l.punkty)); });
  // stacje: co `stacjaCo` wzdłuż linii pasażerskich + końce; stacje bliżej niż 300 m — wspólne (przesiadkowe)
  const stacje = [];
  const dodajStacje = (x, y, linia) => {
    for (const s of stacje) if (odl(x, y, s.x, s.y) < 300) { if (!s.linie.includes(linia)) s.linie.push(linia); return; }
    stacje.push({ id: stacje.length, x, y, linie: [linia], dzialka: -1, typ: 'zwykla' });
  };
  for (const l of linie) {
    const L = l.dl;
    const krok = l.rodzaj === 'towarowa' ? L : l.zamknieta ? PS.stacjaCo * 1.4 : PS.stacjaCo;
    const n = Math.max(1, Math.round(L / krok));
    for (let k = 0; k <= n; k++) {
      if (l.zamknieta && k === n) break;
      const [x, y] = punktNaLamanej(l.punkty, (L * k) / n);
      dodajStacje(x, y, l.id);
    }
  }
  // przesiadki tam, gdzie linie się przecinają
  for (let a = 0; a < linie.length; a++) for (let b = a + 1; b < linie.length; b++) {
    for (const X of przecieciaLamanych(linie[a].punkty, linie[b].punkty)) { dodajStacje(X.x, X.y, linie[a].id); dodajStacje(X.x, X.y, linie[b].id); }
  }
  for (const s of stacje) {
    if (s.linie.length > 1) s.typ = 'przesiadkowa';
    if (odl(s.x, s.y, C[0], C[1]) < rDrogiPlacu + 250) s.typ = 'centralna';
    let best = null, bd = 320;
    for (const o of oczka.values()) {
      if (uz(o.i, o.j) !== U_.zabudowa) continue;
      const d = odl(o.x, o.y, s.x, s.y);
      if (d < bd) { bd = d; best = o; }
    }
    if (best) s.dzialka = dodajDzialke('stacja', best.i, best.j, 1, 1, { stacja: s.id }).id;
    s.x = r1(s.x); s.y = r1(s.y);
  }
  // zajezdnia: trzy oczka w rzędzie w strefie przemysłu, najbliżej linii
  if (linie.length && przemysl.size) {
    let best = null, bd = Infinity;
    for (const o of oczka.values()) {
      if (!przemysl.has(dzielnicaR[idx(o.i, o.j)])) continue;
      // trzy oczka jednego bloku (zajezdnia nie leży w poprzek ulicy między blokami)
      if (Math.round(o.i / BLOK) !== Math.round((o.i + 2) / BLOK)) continue;
      if (!wolneProstokat(o.i, o.j, 3, 1)) continue;
      const [x, y] = srodekProstokata(o.i, o.j, 3, 1);
      let d = Infinity;
      for (const l of linie) d = Math.min(d, odlLamanejOdPunktu(l.punkty, x, y));
      if (d < bd) { bd = d; best = o; }
    }
    if (best) dodajDzialke('zajezdnia', best.i, best.j, 3, 1);
  }

  // dojazdy działek
  for (const d of dzialki) {
    if (d.rodzaj === 'wezel') {
      const w = wezlyDrogowe.find((q) => q.dzialka === d.id);
      d.dojazd = w ? w.wezel : -1;
      continue;
    }
    const u0 = (d.i0 - 0.5) * OU, u1 = (d.i0 + d.ni - 0.5) * OU, v0 = (d.j0 - 0.5) * OV, v1 = (d.j0 + d.nj - 0.5) * OV;
    const odlProst = (x, y) => {
      const cu = toU(x, y), cv = toV(x, y);
      return Math.hypot(Math.max(0, u0 - cu, cu - u1), Math.max(0, v0 - cv, cv - v1));
    };
    const n = najblizszyNaziemny(d.x, d.y, (w) => odlProst(w.x, w.y) + (celeM.some((c) => odlOdOdcinka(c.x, c.y, w.x, w.y, d.x, d.y) < c.r) ? 1e6 : 0));
    if (n < 0) continue;
    const w = G.wezly[n];
    if (odlProst(w.x, w.y) <= 40) { d.dojazd = n; continue; }
    // brama: punkt brzegu prostokąta najbliżej węzła
    const cu = Math.min(u1, Math.max(u0, toU(w.x, w.y))), cv = Math.min(v1, Math.max(v0, toV(w.x, w.y)));
    const [gx, gy] = zUV(cu, cv);
    const brama = G.dodajWezel(gx, gy, 'brama');
    G.dodajKrawedz(n, brama, 'dojazd');
    d.dojazd = brama;
  }

  // ── STREFY (raster) ──
  for (const s of oczka.values()) {
    const k = idx(s.i, s.j);
    const dz = dzielnicaR[k];
    if (uzycie[k] === U_.poza) continue;
    let z = 0;
    if (dz >= 0) {
      const typ = dzielnice[dz].typ;
      z = typ === 'srodmiescie' ? S_.srodmiescie : typ === 'mieszkaniowa' ? S_.osiedla : S_.obrzeza;
      if (przemysl.has(dz)) z = S_.przemysl;
    }
    if (wPorcie(s.x, s.y) && ((z !== S_.srodmiescie && z !== S_.przemysl) || uzycie[k] === U_.brzeg)) z = S_.port;
    if (odl(s.x, s.y, C[0], C[1]) < rCentrum) z = S_.centrum;
    const pd = dzialkaR[k];
    if (pd >= 0) {
      const r = dzialki[pd].rodzaj;
      if (r === 'kosmodrom') z = S_.kosmodrom;
      else if (r === 'elektrownia') z = S_.energetyka;
      else if (r === 'terminal') z = S_.port;
    }
    if (uzycie[k] === U_.brzeg && z !== S_.port) z = dz >= 0 ? z : 0;
    strefa[k] = z;
  }
  for (const d of dzialki) {
    const k = idx(Math.round(d.i0 + (d.ni - 1) / 2), Math.round(d.j0 + (d.nj - 1) / 2));
    d.strefa = STREFY[k >= 0 ? strefa[k] : 0];
  }

  // ── TYPY WĘZŁÓW, MOSTY, WIADUKTY ──
  adj = adjG();
  for (const w of G.wezly) {
    if (w.typ === 'wezel' || w.typ === 'brama' || w.typ === 'wylot') continue;
    const st = adj[w.id].length;
    if (st >= 3) {
      const klasy = new Set(adj[w.id].map(({ e }) => G.krawedzie[e].klasa));
      w.typ = klasy.has('arteria') || klasy.has('aleja') ? 'swiatla' : 'skrzyzowanie';
    } else w.typ = st === 2 ? 'punkt' : 'koniec';
  }
  const mosty = [];
  if (rzeka) {
    for (const e of G.krawedzie) {
      const A = G.wezly[e.a], B = G.wezly[e.b];
      for (let k = 1; k < rzeka.punkty.length; k++) {
        const [px, py] = rzeka.punkty[k - 1], [qx, qy] = rzeka.punkty[k];
        const X = przeciecie(A.x, A.y, B.x, B.y, px, py, qx, qy, 0);
        if (!X) continue;
        const ex = B.x - A.x, ey = B.y - A.y, rx = qx - px, ry = qy - py;
        const sin = Math.abs(ex * ry - ey * rx) / ((Math.hypot(ex, ey) * Math.hypot(rx, ry)) || 1);
        e.most = true;
        mosty.push({ typ: 'most', x: r1(X.x), y: r1(X.y), krawedz: e.id, klasa: e.klasa, dl: Math.round(rzeka.szer / Math.max(0.3, sin) + 40) });
      }
    }
  }
  for (const p of G.przejazdy) mosty.push({ typ: 'wiadukt', x: r1(p.x), y: r1(p.y), krawedz: p.gora, pod: p.dol, klasa: G.krawedzie[p.gora].klasa, klasaPod: G.krawedzie[p.dol].klasa });

  // ── KORYTARZE POWIETRZNE ──
  const zakazane = celeM.map((c) => ({ cel: c.id, kind: c.kind, x: c.x, y: c.y, r: c.r + (ZAKAZ_LOTOW[c.kind] ?? 400) }));
  const omijajZakaz = (pts, opc) => ominOkregi(pts, zakazane, opc);
  const korytarze = [];
  const dodajKorytarz = (poziom, rola, pts, zamknieta = false) => {
    let p = omijajZakaz(pts, { zamknieta, krok: 80 });
    p = p.filter(([x, y]) => rhoP(x, y) <= 1.02);
    if (p.length < 2 || dlugoscLamanej(p) < 300) return;
    const P = POZIOMY_POWIETRZA[poziom];
    korytarze.push({ id: korytarze.length, poziom, h: P.h, szer: P.szer, rola, punkty: uproszczona(p, 2).map(([x, y]) => [r1(x), r1(y)]), zamknieta });
  };
  const ma = (n) => PS.poziomy.includes(n);
  const poziomArterii = ma(2) ? 2 : 1;
  for (const ar of ramiona) dodajKorytarz(poziomArterii, 'nad arterią', ar.wew);
  if (ma(1)) {
    // łańcuchy alei (granice dzielnic) dłuższe niż 700 m
    const alejeE = G.krawedzie.filter((e) => e.klasa === 'aleja' && e.linia === -4);
    const st = new Map();
    for (const e of alejeE) { st.set(e.a, (st.get(e.a) || 0) + 1); st.set(e.b, (st.get(e.b) || 0) + 1); }
    const uzyta = new Set();
    const poE = new Map();
    for (const e of alejeE) { for (const n of [e.a, e.b]) { if (!poE.has(n)) poE.set(n, []); poE.get(n).push(e); } }
    for (const e0 of alejeE) {
      if (uzyta.has(e0.id)) continue;
      uzyta.add(e0.id);
      const lancuch = [e0.a, e0.b];
      for (const kier of [1, -1]) {
        for (;;) {
          const kon = kier === 1 ? lancuch[lancuch.length - 1] : lancuch[0];
          if (st.get(kon) !== 2) break;
          const dalej = poE.get(kon).find((e) => !uzyta.has(e.id));
          if (!dalej) break;
          uzyta.add(dalej.id);
          const nast = dalej.a === kon ? dalej.b : dalej.a;
          if (kier === 1) lancuch.push(nast); else lancuch.unshift(nast);
        }
      }
      const pts = lancuch.map((n) => [G.wezly[n].x, G.wezly[n].y]);
      if (dlugoscLamanej(pts) < 700) continue;
      if (h01(Z, 371, e0.a, e0.b) > PS.alejeP1) continue;
      dodajKorytarz(1, 'nad aleją', pts);
    }
  }
  // tranzyt: z placu do kosmodromu, portu, przemysłu; obwodowy nad obwodnicą
  const huby = [];
  if (kosmodrom) huby.push(['kosmodrom', [kosmodrom.x, kosmodrom.y]]);
  if (srodekPortu) huby.push(['port', srodekPortu]);
  if (srodekPrzemyslu) huby.push(['przemysl', srodekPrzemyslu]);
  // hub centrum: na drodze placu od strony kosmodromu, poza strefami zakazanymi (kolejne kąty i promienie)
  const katHub = kosmodrom ? Math.atan2(kosmodrom.y - C[1], kosmodrom.x - C[0]) : 0;
  let hubCentrum = null;
  for (let rr = rDrogiPlacu; rr < 0.5 * R && !hubCentrum; rr += 250) {
    for (let k = 0; k < 24; k++) {
      const a = katHub + ((k & 1 ? 1 : -1) * Math.ceil(k / 2) * Math.PI) / 12;
      const x = C[0] + Math.cos(a) * rr, y = C[1] + Math.sin(a) * rr;
      if (!zakazane.some((z) => odl(x, y, z.x, z.y) < z.r + 50) && naLadzie(x, y, 300)) { hubCentrum = [x, y]; break; }
    }
  }
  if (!hubCentrum) hubCentrum = [C[0] + Math.cos(katHub) * rDrogiPlacu, C[1] + Math.sin(katHub) * rDrogiPlacu];
  if (ma(3)) {
    for (const [, p] of huby) dodajKorytarz(3, 'tranzyt', [hubCentrum, p]);
    if (obwodnica) dodajKorytarz(3, 'obwodowy', obwodnica, true);
  }
  // lądowiska: plac (hub), kosmodrom, port, przemysł, dachy stacji, dachy dominant dzielnic
  const ladowiska = [];
  const dodajLadowisko = (typ, x, y, h) => {
    if (zakazane.some((z) => odl(x, y, z.x, z.y) < z.r)) return;
    let best = null, bd = Infinity, bp = null;
    for (const k of korytarze) {
      for (let m = 1; m < k.punkty.length; m++) {
        const r = rzutNaOdcinek(x, y, ...k.punkty[m - 1], ...k.punkty[m]);
        if (r.d < bd) { bd = r.d; best = k; bp = [r.x, r.y]; }
      }
    }
    ladowiska.push({ id: ladowiska.length, typ, x: r1(x), y: r1(y), h, korytarz: best ? best.id : -1, dolot: bp ? [r1(bp[0]), r1(bp[1])] : null });
  };
  dodajLadowisko('hub', hubCentrum[0], hubCentrum[1], 0);
  if (kosmodrom) for (const [x, y] of kosmodrom.pady) dodajLadowisko('kosmodrom', x, y, 0);
  if (srodekPortu) dodajLadowisko('port', srodekPortu[0], srodekPortu[1], 0);
  if (srodekPrzemyslu) dodajLadowisko('przemysl', srodekPrzemyslu[0], srodekPrzemyslu[1], 0);
  for (const s of stacje) dodajLadowisko('stacja', s.x, s.y, KOLEJ_H + 12);
  for (const dz of dzielnice) if (dz.typ !== 'obrzeza' && !przemysl.has(dz.id) && rhoP(dz.x, dz.y) < 0.95) dodajLadowisko('dach', dz.x, dz.y, null);

  // ── WYNIK ──
  adj = adjG();
  const wezly = G.wezly.map((w) => ({ id: w.id, x: r1(w.x), y: r1(w.y), typ: w.typ }));
  const krawedzie = G.krawedzie.map((e) => {
    const A = G.wezly[e.a], B = G.wezly[e.b];
    return { id: e.id, a: e.a, b: e.b, klasa: e.klasa, szer: e.szer, dl: r1(odl(A.x, A.y, B.x, B.y)), poziom: KLASY_DROG[e.klasa].poziom, linia: e.linia, most: !!e.most, teren: e.teren };
  });
  const wyloty = G.wezly.filter((w) => w.typ === 'wylot').map((w) => ({ wezel: w.id, x: r1(w.x), y: r1(w.y), kierunek: +Math.atan2(w.y, w.x).toFixed(4) }));
  const wezlyWiel = wezlyDrogowe.filter((w) => w.wezel >= 0).map((w, k) => ({
    id: k, wezel: w.wezel, x: r1(w.x), y: r1(w.y), typ: w.typ, r: w.r, dzialka: w.dzialka,
    ramiona: adj[w.wezel].map(({ e, n }) => {
      const B = G.wezly[n], A = G.wezly[w.wezel];
      return { krawedz: e, klasa: G.krawedzie[e].klasa, kat: +Math.atan2(B.y - A.y, B.x - A.x).toFixed(4) };
    })
  }));
  const liczby = { oczka: 0, zabudowa: 0, droga: 0, dzialka: 0, cel: 0, plac: 0, woda: 0, wezly: wezly.length, krawedzie: krawedzie.length, dzialki: dzialki.length, stacje: stacje.length, linie: linie.length, korytarze: korytarze.length, ladowiska: ladowiska.length, mosty: mosty.filter((m) => m.typ === 'most').length, wiadukty: mosty.filter((m) => m.typ === 'wiadukt').length, wyloty: wyloty.length, wezlyWielopoziomowe: wezlyWiel.length };
  for (const s of oczka.values()) {
    const u = uzycie[idx(s.i, s.j)];
    if (u === U_.poza || u === U_.brzeg) continue;
    liczby.oczka++;
    liczby[UZYCIA[u]]++;
  }
  const dlKlas = {};
  for (const e of krawedzie) dlKlas[e.klasa] = Math.round((dlKlas[e.klasa] || 0) + e.dl);
  liczby.dlugosciKlas = dlKlas;
  const strefySum = STREFY.map((nazwa) => ({ nazwa, oczek: 0, x: 0, y: 0 }));
  for (const s of oczka.values()) {
    const k = idx(s.i, s.j);
    if (uzycie[k] === U_.poza) continue;
    const z = strefySum[strefa[k]];
    z.oczek++; z.x += s.x; z.y += s.y;
  }
  for (const z of strefySum) if (z.oczek) { z.x = Math.round(z.x / z.oczek); z.y = Math.round(z.y / z.oczek); }

  return {
    wersja: WERSJA_PLANU,
    R, styl, stolica, srodek: [r1(C[0]), r1(C[1])],
    obrys: Array.from(obrys, (v) => r1(v)),
    brzeg: { s: [sx, sy], d: Number.isFinite(dB) ? r1(dB) : null, morze, nabrzezna: nabrzezna ? nabrzezna.map(([x, y]) => [r1(x), r1(y)]) : null },
    siatka: { u: [ux, uy], v: [vx, vy], oczko: [OU, OV], kwartal: [KWARTAL.dl, KWARTAL.gl], ulica: ULICA, blok: BLOK },
    oczka: { N, W, uzycie, strefa, dzielnica: dzielnicaR, dzialka: dzialkaR },
    cele: celeM.map((c) => ({ ...c, dojazd: dojazdyCelow.find((d) => d.cel === c.id)?.wezel ?? -1, brama: dojazdyCelow.find((d) => d.cel === c.id)?.brama ?? -1 })),
    aleja: S.aleja,
    plac: { x: r1(C[0]), y: r1(C[1]), r: rPlac, rDrogi: rDrogiPlacu, rCentrum: Math.round(rCentrum) },
    dzielnice: dzielnice.map((dz) => ({
      id: dz.id, typ: dz.typ, strefa: przemysl.has(dz.id) ? 'przemysl' : dz.typ === 'srodmiescie' ? 'srodmiescie' : dz.typ === 'mieszkaniowa' ? 'osiedla' : 'obrzeza',
      x: Math.round(dz.x), y: Math.round(dz.y), rho: +dz.rho.toFixed(3), bloki: dz.bloki.length,
      sasiedzi: [...dz.sasiedzi].map((s) => s.id).sort((p, q) => p - q)
    })),
    strefy: strefySum.filter((z) => z.oczek),
    drogi: { wezly, krawedzie, klasy: KLASY_DROG },
    obwodnica: obwodnica ? obwodnica.map(([x, y]) => [r1(x), r1(y)]) : null,
    arterie: ramiona.map((ar) => ({ id: ar.id, typ: ar.typ, kat: +ar.kat.toFixed(4), szer: ar.szer, doMorza: ar.doMorza, punkty: ar.wew.map(([x, y]) => [r1(x), r1(y)]), wylot: ar.zew ? ar.zew.concat(ar.teren ? ar.teren.slice(1) : []).map(([x, y]) => [r1(x), r1(y)]) : null })),
    wezly: wezlyWiel,
    wyloty,
    mosty,
    rzeka: rzeka ? { punkty: rzeka.punkty.map(([x, y]) => [r1(x), r1(y)]), szer: rzeka.szer } : null,
    kolej: {
      h: KOLEJ_H,
      linie: linie.map((l) => ({ id: l.id, nazwa: l.nazwa, rodzaj: l.rodzaj, zamknieta: l.zamknieta, dl: l.dl, punkty: l.punkty.map(([x, y]) => [r1(x), r1(y)]) })),
      stacje
    },
    powietrze: { poziomy: POZIOMY_POWIETRZA.filter(Boolean).filter((p) => PS.poziomy.includes(p.n) || (p.n === poziomArterii)), korytarze, ladowiska, zakazane: zakazane.map((z) => ({ ...z, r: Math.round(z.r) })) },
    dzialki,
    energia,
    przemysl: [...przemysl].sort((p, q) => p - q),
    port: port ? { t0: Math.round(port.t0), t1: Math.round(port.t1), glebokosc: port.glebokosc } : null,
    liczby
  };
}

/** Odległość prostokąta [u0, u1] × [v0, v1] od odcinka (a → b) w układzie (u, v). */
function odlProstokataOdOdcinka(u0, u1, v0, v1, au, av, bu, bv) {
  // przecięcie (Liang–Barsky)
  let t0 = 0, t1 = 1;
  const du = bu - au, dv = bv - av;
  const kl = (p, q) => {
    if (Math.abs(p) < 1e-12) return q >= 0;
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
    return true;
  };
  if (kl(-du, au - u0) && kl(du, u1 - au) && kl(-dv, av - v0) && kl(dv, v1 - av) && t0 <= t1) return 0;
  const dP = (pu, pv) => Math.hypot(Math.max(0, u0 - pu, pu - u1), Math.max(0, v0 - pv, pv - v1));
  return Math.min(
    dP(au, av), dP(bu, bv),
    odlOdOdcinka(u0, v0, au, av, bu, bv), odlOdOdcinka(u1, v0, au, av, bu, bv),
    odlOdOdcinka(u0, v1, au, av, bu, bv), odlOdOdcinka(u1, v1, au, av, bu, bv)
  );
}
