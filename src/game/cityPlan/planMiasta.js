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
/**
 * Gniazdo wieży w klinie (`pierzeje` z `rozmiar: 'wieza'`) [m]: obrys największej wieży kupionego generatora
 * (`ccg-wieza-04`: 100 × 75 m) z zapasem — długi bok wzdłuż osi gniazda.
 */
export const WIEZA_KLINU = Object.freeze({ dl: 104, gl: 78 });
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
  plac: { opis: 'plac centralny (nawierzchnia, zieleń, pomniki)' },
  park: { opis: 'park albo skwer dzielnicy (zieleń, alejki) — jedyna zieleń w mieście, nazwana w planie' }
});
const TYPY_PRZEMYSLU = [['hala', 0.45], ['magazyny', 0.75], ['zbiorniki', 0.92], ['zaklad', 1]];

const r1 = (v) => Math.round(v * 10) / 10;
const roznicaKata = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d <= -Math.PI) d += 2 * Math.PI; return Math.abs(d); };

/**
 * Szerokość linii między blokami pod szeroką drogą [m]: aleja i arteria — cały pas drogi z chodnikami (przekrój
 * warstwy gruntu), obwodnica — pomost estakady (41,5 m) z zapasem; pod pomostem płyta. Linia bez szerokiej drogi ma
 * ulicę 26 m; ulica na linii szerszej dostaje szersze chodniki (pas do pierzei bloków).
 */
export const SZER_LINII = Object.freeze({ aleja: 60, arteria: 70, obwodnica: 50 });
/** Promień zaokrąglenia rogu obwodnicy — ułamek najkrótszego półboku prostokąta. */
const PROMIEN_ROGU_OBWODNICY = 0.35;

/**
 * Przebieg 1 planu na siatce stałej: linie między blokami pod szerokie drogi i ich szerokości. Arterie wzdłuż siatki —
 * linia między blokiem środkowym a sąsiednim (strona z ziarna, `jr` / `ir`); obwodnica — bok +u na linii `kb.up` itd.
 * (wybór jak dawniej: ~0,7 promienia obrysu, z dala od pól celów, rogi w 0,92 obrysu); aleje — linie między blokami
 * dwóch dzielnic (`odcinkiAlei` siatki). Wynik: { linie: { u: [[c, m]], v: [[c, m]] }, kb, jr, ir }.
 */
function szkieletSiatki(S0) {
  const { R, promienObrysu } = S0;
  const [ux, uy] = S0.siatka.u, [vx, vy] = S0.siatka.v;
  const [OU, OV] = OCZKO;
  const Z = S0.ziarno;
  const celeM = S0.cele;
  const toU = (x, y) => x * ux + y * uy, toV = (x, y) => x * vx + y * vy;
  const rhoP = (x, y) => Math.hypot(x, y) / promienObrysu(x, y);
  const konflikty = (oU, wartosc) => {
    let n = 0;
    for (const c of celeM) {
      const d = oU ? Math.abs(toU(c.x, c.y) - wartosc) : Math.abs(toV(c.x, c.y) - wartosc);
      if (d < c.r + 130) n++;
    }
    return n;
  };
  const bokObwodnicy = (oU, znak) => {
    const Rd = promienObrysu(oU ? ux * znak : vx * znak, oU ? uy * znak : vy * znak);
    const O = oU ? OU : OV;
    let best = null;
    for (let k = 0; k < 200; k++) {
      const w = (3 * k + 1.5) * O;
      if (w > 0.84 * Rd) break;
      if (w < 0.5 * Rd) continue;
      const sc = Math.abs(w - 0.7 * Rd) / O + 4 * konflikty(oU, w * znak);
      if (!best || sc < best.sc) best = { sc, k };
    }
    return best ? best.k : Math.max(0, Math.round((0.7 * Rd / O - 1.5) / 3));
  };
  const kb = { up: bokObwodnicy(true, 1), um: bokObwodnicy(true, -1), vp: bokObwodnicy(false, 1), vm: bokObwodnicy(false, -1) };
  for (let proba = 0; proba < 7; proba++) {
    const up = (3 * kb.up + 1.5) * OU, um = -(3 * kb.um + 1.5) * OU, vp = (3 * kb.vp + 1.5) * OV, vm = -(3 * kb.vm + 1.5) * OV;
    const poly = prostokatZaokraglony([ux, uy], [vx, vy], up, um, vp, vm, PROMIEN_ROGU_OBWODNICY * Math.min(up, -um, vp, -vm), 10);
    if (Math.max(...poly.map(([x, y]) => rhoP(x, y))) <= 0.92) break;
    for (const k of Object.keys(kb)) kb[k] = Math.max(0, kb[k] - 1);
  }
  const jr = h01(Z, 311) < 0.5 ? 1 : -1, ir = h01(Z, 312) < 0.5 ? 1 : -1;
  const u = new Map(), v = new Map();
  const daj = (m, c, w) => m.set(c, Math.max(m.get(c) || ULICA, w));
  const osMon = S0.aleja ? Math.atan2(S0.aleja.dy, S0.aleja.dx) : null;
  for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const kat = Math.atan2(du * uy + dv * vy, du * ux + dv * vx);
    if (osMon !== null && roznicaKata(kat, osMon) < 0.7) continue;
    if (du) daj(v, jr > 0 ? 0 : -1, SZER_LINII.arteria); else daj(u, ir > 0 ? 0 : -1, SZER_LINII.arteria);
  }
  daj(u, kb.up, SZER_LINII.obwodnica); daj(u, -kb.um - 1, SZER_LINII.obwodnica);
  daj(v, kb.vp, SZER_LINII.obwodnica); daj(v, -kb.vm - 1, SZER_LINII.obwodnica);
  for (const o of S0.odcinkiAlei) {
    if (o.da) daj(u, o.da > 0 ? o.a : o.a - 1, SZER_LINII.aleja);
    else daj(v, o.db > 0 ? o.b : o.b - 1, SZER_LINII.aleja);
  }
  const lista = (m) => [...m].sort((p, q) => p[0] - q[0]);
  void R;
  return { linie: { u: lista(u), v: lista(v) }, kb, jr, ir };
}

/**
 * Plan miasta. `miasto` — rekord jak z `planetCities` (`radiusKm`, `sea` — [wschód, północ] ku morzu albo null
 * = bez morza, `rot`, `seed`, `style` ziemski | neon | monument, `capital`, opcjonalnie `kind` — 'ujscie': rzeka),
 * `cele` — `cityTargets` tego miasta. Opcje: `rzeka` — true / false / łamana [[x, y] km] (domyślnie: rzeka, gdy
 * `kind === 'ujscie'` i jest morze).
 * Wynik (wszystko w metrach, x = wschód, y = północ) — opis pól w regule `plan-miasta`.
 */
export function planMiasta(miasto, cele = [], opcje = {}) {
  // ── SIATKA GĘSTA: przebieg 1 na siatce stałej (jak układ brył) wybiera linie między blokami pod szerokie drogi —
  //    arterie wzdłuż siatki, boki obwodnicy, aleje między dzielnicami — przebieg 2 rozsuwa bloki o szerokość tych
  //    linii (`osSiatki`): szeroka droga zajmuje swoją szerokość, oczka po obu stronach zostają pod zabudowę.
  const S0 = siatkaMiasta(miasto, cele);
  const szkielet = szkieletSiatki(S0);
  const S = siatkaMiasta(miasto, cele, { linie: szkielet.linie });
  const { R, obrys, brzeg, oczka, bloki, blokWg, dzielnice, klucz, promienObrysu } = S;
  const celeM = S.cele;
  const [ux, uy] = S.siatka.u, [vx, vy] = S.siatka.v;
  const [OU, OV] = OCZKO;
  const mU = S.osU.m, mV = S.osV.m, tU = S.osU.t, tV = S.osV.t;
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
      const i0 = Math.floor(tU(Math.min(au, bu) - pol - HU)) - 1, i1 = Math.ceil(tU(Math.max(au, bu) + pol + HU)) + 1;
      const j0 = Math.floor(tV(Math.min(av, bv) - pol - HV)) - 1, j1 = Math.ceil(tV(Math.max(av, bv) + pol + HV)) + 1;
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const kk = `${i},${j}`;
        if (byly.has(kk)) continue;
        const cu = mU(i), cv = mV(j);
        if (odlProstokataOdOdcinka(cu - HU, cu + HU, cv - HV, cv + HV, au, av, bu, bv) < pol) { byly.add(kk); fn(i, j); }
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
  // boki na liniach między blokami wybranych w przebiegu 1 (`szkielet.kb`: bok +u na linii c = kb.up, −u na −kb.um − 1)
  let obwodnica = null;
  {
    const kb = szkielet.kb;
    const up = mU(3 * kb.up + 1.5), um = mU(-3 * kb.um - 1.5), vp = mV(3 * kb.vp + 1.5), vm = mV(-3 * kb.vm - 1.5);
    const rc = PROMIEN_ROGU_OBWODNICY * Math.min(up, -um, vp, -vm);
    let poly = prostokatZaokraglony([ux, uy], [vx, vy], up, um, vp, vm, rc, 10);
    if (morze) poly = obetnijPolplaszczyzna(poly, sx, sy, dB - NABRZEZE.gl - 200);
    if (poly.length >= 4) obwodnica = ominOkregi(poly, celeOkregi(KLASY_DROG.autostrada.szer / 2 + ZAPAS_CELU), { zamknieta: true, krok: 80 });
    if (obwodnica && obwodnica.length < 4) obwodnica = null;
  }

  // ── ARTERIE I AUTOSTRADY WYLOTOWE ──
  // arterie wzdłuż siatki na liniach między blokiem środkowym a sąsiednim (`szkielet.jr`, `szkielet.ir`)
  const ramiona = [];
  const { jr, ir } = szkielet;
  const osMon = S.aleja ? Math.atan2(S.aleja.dy, S.aleja.dx) : null;
  const katSiatki = Math.atan2(uy, ux);
  for (const [du, dv, typ] of [[1, 0, 'siatka'], [-1, 0, 'siatka'], [0, 1, 'siatka'], [0, -1, 'siatka']]) {
    const d = zUV(du, dv);
    const p0 = du ? zUV(0, mV(1.5 * jr)) : zUV(mU(1.5 * ir), 0);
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
  // oś drogi nabrzeżnej: jezdnia z chodnikiem kończy się 4 m przed pasem nabrzeży (płyty portu 140 m od brzegu)
  const linNabrzezna = dB - NABRZEZE.gl - KLASY_DROG.aleja.szer / 2 - 4;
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

  // rezerwacja pasów szerokich dróg (oczka → droga): kwartał oczka nie wchodzi na pas drogi — na linii siatki
  // o szerokości drogi stoi tuż przy chodniku (pierzeja); estakada autostrady: pomost 41,5 m + 4 m zapasu
  const POL_ESTAKADY = 25;
  const zarezerwuj = (pts, pol) => pasOczek(pts, pol, (i, j) => ustaw(i, j, U_.droga, [U_.zabudowa, U_.plac]));
  if (obwodnica) zarezerwuj(obwodnica, POL_ESTAKADY);
  for (const ar of ramiona) {
    zarezerwuj(ar.wew, ar.szer / 2 - 0.5);
    if (ar.zew) zarezerwuj(ar.zew, POL_ESTAKADY);
  }
  zarezerwuj(drogaPlacuO, KLASY_DROG.aleja.szer / 2 + 2);

  // ── DZIAŁKI ──
  const dzialki = [];
  const wolneProstokat = (i0, j0, ni, nj) => {
    for (let i = i0; i < i0 + ni; i++) for (let j = j0; j < j0 + nj; j++) if (uz(i, j) !== U_.zabudowa) return false;
    return true;
  };
  const srodekProstokata = (i0, j0, ni, nj) => zUV((mU(i0) + mU(i0 + ni - 1)) / 2, (mV(j0) + mV(j0 + nj - 1)) / 2);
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
    const dl = mU(i0 + ni - 1) - mU(i0) + KWARTAL.dl, gl = mV(j0 + nj - 1) - mV(j0) + KWARTAL.gl;
    const d = { id, rodzaj, strefa: '', i0, j0, ni, nj, x: r1(x), y: r1(y), obrot: +S.rot.toFixed(5), dl: r1(dl), gl: r1(gl), oczek, dojazd: -1, ...extra };
    delete d.nadDrogami;
    dzialki.push(d);
    return d;
  };
  const blokPelny = (bl) => wolneProstokat(bl.a * BLOK - 1, bl.b * BLOK - 1, 3, 3);
  /** Oczko przy linii między blokami (nie środkowe w bloku 3 × 3) — działka 1 × 1 ma dojazd wprost z drogi. */
  const naBrzeguBloku = (i, j) => i - BLOK * Math.round(i / BLOK) !== 0 || j - BLOK * Math.round(j / BLOK) !== 0;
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
    const i0 = Math.round(tU(cu - r)), i1 = Math.round(tU(cu + r)), j0 = Math.round(tV(cv - r)), j1 = Math.round(tV(cv + r));
    let dz = null;
    if (!celeM.some((c) => odl(x, y, c.x, c.y) < c.r + r)) {
      dz = dodajDzialke('wezel', i0, j0, i1 - i0 + 1, j1 - j0 + 1, { nadDrogami: true, r, typWezla: typ, x: r1(x), y: r1(y) });
      // oczka prostokąta poza kołem rzutu oddaj (działka węzła = koło)
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const k = idx(i, j);
        if (k < 0 || dzialkaR[k] !== dz.id) continue;
        const [ox, oy] = zUV(mU(i), mV(j));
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
        if (uz(s.i, s.j) !== U_.zabudowa || !naBrzeguBloku(s.i, s.j)) continue;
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

  // ── PARKI (nazwane miejsca zieleni): w każdej dzielnicy poza przemysłem park 2 × 1 oczka najbliżej jej środka
  //    i skwer 1 × 1 w innym bloku (dalej niż 600 m); zieleń w mieście jest tylko tu — reszta ziemi to zabudowa,
  //    drogi i place
  {
    let nr = 0;
    for (const dz of dzielnice) {
      if (przemysl.has(dz.id)) continue;
      const wybrane = [];
      for (const [ni, nj, nazwa] of [[2, 1, 'park'], [1, 1, 'skwer']]) {
        let best = null;
        for (const bl of dz.bloki) {
          // przy brzegu bloku (dojazd z linii, bez odnogi przez sąsiedni kwartał)
          for (const [di, dj] of ni === 2 ? [[-1, -1], [0, -1], [-1, 1], [0, 1]] : [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 1], [0, -1]]) {
            const i0 = bl.a * BLOK + di, j0 = bl.b * BLOK + dj;
            if (!wolneProstokat(i0, j0, ni, nj)) continue;
            const [x, y] = srodekProstokata(i0, j0, ni, nj);
            if (wybrane.some((w) => odl(w[0], w[1], x, y) < 600)) continue;
            if (odl(x, y, C[0], C[1]) < rDrogiPlacu + 200) continue;
            const sc = odl(x, y, dz.x, dz.y) / 1000 + 0.6 * h01(Z, 381, i0 * 7 + ni, j0);
            if (!best || sc < best.sc) best = { sc, i0, j0, x, y };
          }
        }
        if (!best) continue;
        wybrane.push([best.x, best.y]);
        dodajDzialke('park', best.i0, best.j0, ni, nj, { nazwa: `${nazwa} ${++nr}` });
      }
    }
  }

  // ── GRAF DRÓG ──
  const G = new GrafDrog(400);
  const wnetrzaDzialek = dzialki.filter((d) => d.rodzaj !== 'wezel' && (d.ni > 3 || d.nj > 3));
  const wDzialce = (x, y) => {
    const cu = toU(x, y), cv = toV(x, y);
    for (const d of wnetrzaDzialek) {
      const u0 = mU(d.i0) - OU / 2 + 20, u1 = mU(d.i0 + d.ni - 1) + OU / 2 - 20, v0 = mV(d.j0) - OV / 2 + 20, v1 = mV(d.j0 + d.nj - 1) + OV / 2 - 20;
      if (cu > u0 && cu < u1 && cv > v0 && cv < v1) return true;
    }
    return false;
  };
  // róg bloku na lądzie: co najmniej 30 m od osi drogi nabrzeżnej w głąb lądu
  const zapasRogu = dB - linNabrzezna + 30;
  const rogOk = (x, y) => rhoP(x, y) <= 1 && naLadzie(x, y, zapasRogu) && !celeM.some((c) => odl(x, y, c.x, c.y) < c.r + ULICA / 2 + 5);
  // koło węzła wielopoziomowego należy do łącznic (estakady i pętle w warstwie gruntu) — bez ulic i alei w poziomie
  const wKoleWezla = (ax, ay, bx, by, pol) => wezlyDrogowe.some((w) => odlOdOdcinka(w.x, w.y, ax, ay, bx, by) < w.r + pol);
  const wezlyRogow = new Map();
  const rog = (ca, cb) => zUV(mU(3 * ca + 1.5), mV(3 * cb + 1.5));
  const wezelRogu = (ca, cb) => {
    const kk = `${ca},${cb}`;
    if (wezlyRogow.has(kk)) return wezlyRogow.get(kk);
    const [x, y] = rog(ca, cb);
    const id = rogOk(x, y) ? G.dodajWezel(x, y, 'skrzyzowanie') : -1;
    wezlyRogow.set(kk, id);
    return id;
  };
  // drogi na liniach siatki wstawiane łamaną (arterie wzdłuż siatki z wylotami, boki obwodnicy): ulica między rogami
  // leżąca wzdłuż nich (oba rogi < 6 m od łamanej) nie powstaje — linia należy do szerokiej drogi
  const naLiniach = [];
  for (const ar of ramiona) if (ar.typ === 'siatka') for (const l of [ar.wew, ar.zew, ar.teren]) if (l && l.length >= 2) naLiniach.push(l);
  if (obwodnica) naLiniach.push(obwodnica.concat([obwodnica[0]]));
  const wzdluzSzerokiej = (ax, ay, bx, by) => naLiniach.some((l) => odlLamanejOdPunktu(l, ax, ay) < 6 && odlLamanejOdPunktu(l, bx, by) < 6 && odlLamanejOdPunktu(l, (ax + bx) / 2, (ay + by) / 2) < 6);
  // ALEJE między dzielnicami na liniach między blokami: odcinek linii wzdłuż boku bloku na granicy dwóch dzielnic
  // (klucz: oś linii | numer linii | blok wzdłuż); aleja tylko na linii dość szerokiej (przebieg 1 ją poszerzył)
  const alejeLinii = new Set();
  for (const o of S.odcinkiAlei) {
    if (o.da) alejeLinii.add(`u|${o.da > 0 ? o.a : o.a - 1}|${o.b}`);
    else alejeLinii.add(`v|${o.db > 0 ? o.b : o.b - 1}|${o.a}`);
  }
  const AB = Math.ceil(N / BLOK) + 2;
  for (let ca = -AB; ca <= AB; ca++) {
    for (let cb = -AB; cb <= AB; cb++) {
      for (const [da, db] of [[1, 0], [0, 1]]) {
        const [ax, ay] = rog(ca, cb);
        const [bx, by] = rog(ca + da, cb + db);
        if (!rogOk(ax, ay) || !rogOk(bx, by)) continue;
        if (celeM.some((c) => odlOdOdcinka(c.x, c.y, ax, ay, bx, by) < c.r + ULICA / 2 + 5)) continue;
        if (wDzialce((ax + bx) / 2, (ay + by) / 2)) continue;
        if (wKoleWezla(ax, ay, bx, by, ULICA / 2)) continue;
        if (wzdluzSzerokiej(ax, ay, bx, by)) continue;
        const a = wezelRogu(ca, cb), b = wezelRogu(ca + da, cb + db);
        if (a < 0 || b < 0) continue;
        // krawędź wzdłuż u leży na linii v = cb (blok ca + 1), wzdłuż v — na linii u = ca (blok cb + 1)
        const szer = da ? S.osV.szerLinii(cb) : S.osU.szerLinii(ca);
        const kl = da ? `v|${cb}|${ca + 1}` : `u|${ca}|${cb + 1}`;
        if (alejeLinii.has(kl) && szer >= KLASY_DROG.aleja.szer) G.dodajKrawedz(a, b, 'aleja', { linia: -4, szer });
        else G.dodajKrawedz(a, b, 'ulica', { szer });
      }
    }
  }
  // łączniki do drogi nabrzeżnej: ulica z rogu na lądzie, której drugi róg leży w pasie brzegu, dochodzi do linii
  // nabrzeżnej (węzeł końca — drogę nabrzeżną wstawia się niżej i łączy z nim)
  if (morze) {
    for (let ca = -AB; ca <= AB; ca++) for (let cb = -AB; cb <= AB; cb++) for (const [da, db] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const [ax, ay] = rog(ca, cb);
      const [bx, by] = rog(ca + da, cb + db);
      if (!rogOk(ax, ay) || naLadzie(bx, by, zapasRogu)) continue;
      const wa = ax * sx + ay * sy, wb = bx * sx + by * sy;
      if (!(wb > linNabrzezna && wa < linNabrzezna)) continue;
      const t = (linNabrzezna - wa) / (wb - wa);
      const px = ax + (bx - ax) * t, py = ay + (by - ay) * t;
      if (rhoP(px, py) > 0.99 || celeM.some((c) => odlOdOdcinka(c.x, c.y, ax, ay, px, py) < c.r + ULICA / 2 + 5)) continue;
      // róg w węźle wielopoziomowym (siatka gęsta: węzeł obwodnicy z arterią leży na rogu bloku) — bez łącznika
      if (wKoleWezla(ax, ay, px, py, ULICA / 2) || wzdluzSzerokiej(ax, ay, px, py)) continue;
      const a = wezelRogu(ca, cb);
      if (a >= 0) G.dodajKrawedz(a, G.wezelLubNowy(px, py, 1), 'ulica', { szer: da ? S.osV.szerLinii(cb) : S.osU.szerLinii(ca) });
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
  // PRZEDŁUŻENIA ALEI: aleje między dzielnicami leżą na liniach między blokami (krawędzie rogów klasy „aleja”). Koniec
  // łańcucha alei, który wchodzi w samą ulicę (60 m jezdni kończy się na 26 m — w 3D ślepy koniec), biegnie dalej TĄ
  // SAMĄ linią: współliniowe ulice za końcem dostają klasę alei, o ile w zasięgu `PRZEDLUZENIE_ALEI` dochodzą do szerokiej
  // drogi naziemnej (aleja, arteria, droga placu, nabrzeżna), a linia ma szerokość alei. Oczka nie tracą zabudowy.
  {
    const szeroka = (e) => !e.usunieta && (e.klasa === 'arteria' || e.klasa === 'aleja');
    const adjA = G.sasiedztwo();
    const kierunek = (e, od) => {
      const A = G.wezly[od], B = G.wezly[e.a === od ? e.b : e.a];
      const L = odl(A.x, A.y, B.x, B.y) || 1;
      return [(B.x - A.x) / L, (B.y - A.y) / L, L, e.a === od ? e.b : e.a];
    };
    const doZmiany = [];
    for (const w of G.wezly) {
      const inc = (adjA[w.id] || []).map(({ e }) => G.krawedzie[e]).filter((e) => !e.usunieta);
      const alejeW = inc.filter((e) => e.klasa === 'aleja' && e.linia === -4);
      if (alejeW.length !== 1) continue;
      if (inc.some((e) => szeroka(e) && e !== alejeW[0])) continue;      // koniec już na szerokiej drodze
      // dalej: przeciwnie do kierunku alei w tym węźle
      const [dx0, dy0] = kierunek(alejeW[0], w.id);
      const dx = -dx0, dy = -dy0;
      const sciezka = [];
      let n = w.id, dl = 0, ok = false;
      for (let krok = 0; krok < 40 && dl < PRZEDLUZENIE_ALEI; krok++) {
        const nast = (adjA[n] || []).map(({ e }) => G.krawedzie[e]).find((e) => {
          if (e.usunieta || e.klasa !== 'ulica' || e.szer < KLASY_DROG.aleja.szer) return false;
          const [ex, ey] = kierunek(e, n);
          return ex * dx + ey * dy > 0.999;
        });
        if (!nast) break;
        const [, , L, dalej] = kierunek(nast, n);
        sciezka.push(nast);
        dl += L;
        n = dalej;
        const P = G.wezly[n];
        if (rhoP(P.x, P.y) > 1 || !naLadzie(P.x, P.y, zapasRogu - 30)) break;
        if ((adjA[n] || []).some(({ e }) => szeroka(G.krawedzie[e]) && !sciezka.includes(G.krawedzie[e]))) { ok = true; break; }
      }
      if (ok && dl <= PRZEDLUZENIE_ALEI) doZmiany.push(...sciezka);
    }
    for (const e of doZmiany) { e.klasa = 'aleja'; e.linia = -4; }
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
      // (środek węzła wielopoziomowego — nie: dojazd dołożyłby węzłowi ramię w poziomie gruntu)
      if (!naziemnyWezel[w.id] || w.typ === 'wezel') continue;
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
      if (uz(o.i, o.j) !== U_.zabudowa || !naBrzeguBloku(o.i, o.j)) continue;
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
    const u0 = mU(d.i0) - OU / 2, u1 = mU(d.i0 + d.ni - 1) + OU / 2, v0 = mV(d.j0) - OV / 2, v1 = mV(d.j0 + d.nj - 1) + OV / 2;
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
    let [gx, gy] = zUV(cu, cv);
    // działka na skraju miasta: brama w obrysie (przesunięta ku środkowi działki)
    for (let q = 0; q < 20 && rhoP(gx, gy) > 0.999; q++) { gx += (d.x - gx) * 0.1; gy += (d.y - gy) * 0.1; }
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

  // ── PIERZEJE (zabudowa wzdłuż dróg poza siatką): oczka przecięte drogą ukośną, łukiem obwodnicy, drogą placu,
  //    nabrzeżną albo polem celu zostają klinami ziemi bez kwartału. Wzdłuż każdej drogi (i wokół pól celów) idą
  //    gniazda kwartałów (224 × 154 m, długi bok wzdłuż drogi, 3 m od pasa drogi), które mieszczą się w klinie: nie
  //    wchodzą na drogi, pola celów, plac, wodę, morze, obrys ani na kwartały oczek zabudowy, działek i parków.
  //    Układ brył stawia na gnieździe kwartał dzielnicy, warstwa gruntu — płytę.
  const pierzeje = [];
  {
    // gniazdo kwartału (224 × 154 m); drugi przebieg — gniazda WIEŻ (`WIEZA_KLINU`) w tym, co zostało z klinów
    let HX = KWARTAL.dl / 2, HY = KWARTAL.gl / 2, rozmiar = 'kwartal';
    const ODSTEP = 3, KROK = 12;
    const KOM = 150;
    const kratka = new Map();
    const dodajDoKratki = (x0, y0, x1, y1, ob) => {
      for (let cx = Math.floor(x0 / KOM); cx <= Math.floor(x1 / KOM); cx++) for (let cy = Math.floor(y0 / KOM); cy <= Math.floor(y1 / KOM); cy++) {
        const k = `${cx},${cy}`;
        if (!kratka.has(k)) kratka.set(k, []);
        kratka.get(k).push(ob);
      }
    };
    // przeszkody: odcinki z połową szerokości (drogi, rzeka), koła (cele, węzły, plac), prostokąty (kwartały, gniazda)
    for (const e of G.krawedzie) {
      const A = G.wezly[e.a], B = G.wezly[e.b];
      const pol = (e.klasa === 'autostrada' ? 35 : e.szer / 2) + ODSTEP;
      dodajDoKratki(Math.min(A.x, B.x) - pol, Math.min(A.y, B.y) - pol, Math.max(A.x, B.x) + pol, Math.max(A.y, B.y) + pol, { t: 's', ax: A.x, ay: A.y, bx: B.x, by: B.y, pol });
    }
    if (rzeka) for (let k = 1; k < rzeka.punkty.length; k++) {
      const [ax, ay] = rzeka.punkty[k - 1], [bx, by] = rzeka.punkty[k], pol = rzeka.szer / 2 + 8;
      dodajDoKratki(Math.min(ax, bx) - pol, Math.min(ay, by) - pol, Math.max(ax, bx) + pol, Math.max(ay, by) + pol, { t: 's', ax, ay, bx, by, pol });
    }
    const kola = celeM.map((c) => ({ x: c.x, y: c.y, r: c.r + 6 }));
    kola.push({ x: C[0], y: C[1], r: rPlac });
    for (const w of wezlyDrogowe) kola.push({ x: w.x, y: w.y, r: w.r + ODSTEP });
    for (const k of kola) dodajDoKratki(k.x - k.r, k.y - k.r, k.x + k.r, k.y + k.r, { t: 'k', ...k });
    const prost = (x, y, c, s, hx, hy) => {
      const ex = Math.abs(c) * hx + Math.abs(s) * hy, ey = Math.abs(s) * hx + Math.abs(c) * hy;
      return { t: 'p', x, y, c, s, hx, hy, ex, ey };
    };
    const dodajOczka = (rodzaj) => {
      for (const s of oczka.values()) {
        if (uz(s.i, s.j) !== rodzaj) continue;
        const d = dzialkaR[idx(s.i, s.j)];
        if (d >= 0 && dzialki[d].rodzaj === 'wezel') continue;
        const P = prost(s.x, s.y, ux, uy, HX + ODSTEP, HY + ODSTEP);
        dodajDoKratki(s.x - P.ex, s.y - P.ey, s.x + P.ex, s.y + P.ey, P);
      }
    };
    dodajOczka(U_.dzialka);
    dodajOczka(U_.zabudowa);
    // test kolizji gniazda (prostokąt w (x, y), oś (c, s)) z przeszkodą
    const koliduje = (g, ob) => {
      if (ob.t === 's') {
        // odcinek w układzie gniazda
        const l = (px, py) => [(px - g.x) * g.c + (py - g.y) * g.s, -(px - g.x) * g.s + (py - g.y) * g.c];
        const [au, av] = l(ob.ax, ob.ay), [bu, bv] = l(ob.bx, ob.by);
        return odlProstokataOdOdcinka(-g.hx, g.hx, -g.hy, g.hy, au, av, bu, bv) < ob.pol;
      }
      if (ob.t === 'k') {
        const du = (ob.x - g.x) * g.c + (ob.y - g.y) * g.s, dv = -(ob.x - g.x) * g.s + (ob.y - g.y) * g.c;
        return Math.hypot(Math.max(0, Math.abs(du) - g.hx), Math.max(0, Math.abs(dv) - g.hy)) < ob.r;
      }
      // dwa prostokąty: osie rozdzielające (SAT)
      const dx = ob.x - g.x, dy = ob.y - g.y;
      for (const [ax, ay] of [[g.c, g.s], [-g.s, g.c], [ob.c, ob.s], [-ob.s, ob.c]]) {
        const rg = g.hx * Math.abs(g.c * ax + g.s * ay) + g.hy * Math.abs(-g.s * ax + g.c * ay);
        const ro = ob.hx * Math.abs(ob.c * ax + ob.s * ay) + ob.hy * Math.abs(-ob.s * ax + ob.c * ay);
        if (Math.abs(dx * ax + dy * ay) > rg + ro) return false;
      }
      return true;
    };
    const wolne = (g) => {
      // narożniki: w obrysie, na lądzie przed drogą nabrzeżną
      for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const x = g.x + g.c * g.hx * a - g.s * g.hy * b, y = g.y + g.s * g.hx * a + g.c * g.hy * b;
        if (rhoP(x, y) > 1) return false;
        if (morze && x * sx + y * sy > linNabrzezna - KLASY_DROG.aleja.szer / 2 - ODSTEP) return false;
      }
      const byly = new Set();
      for (let cx = Math.floor((g.x - g.ex) / KOM); cx <= Math.floor((g.x + g.ex) / KOM); cx++) {
        for (let cy = Math.floor((g.y - g.ey) / KOM); cy <= Math.floor((g.y + g.ey) / KOM); cy++) {
          for (const ob of kratka.get(`${cx},${cy}`) || []) {
            if (byly.has(ob)) continue;
            byly.add(ob);
            if (koliduje(g, ob)) return false;
          }
        }
      }
      return true;
    };
    const sprobujGniazdo = (x, y, kx, ky) => {
      const g = prost(x, y, kx, ky, HX, HY);
      if (!wolne(g)) return false;
      const G2 = prost(x, y, kx, ky, HX + ODSTEP, HY + ODSTEP);
      dodajDoKratki(x - G2.ex, y - G2.ey, x + G2.ex, y + G2.ey, G2);
      const { i, j } = { i: Math.round(tU(toU(x, y))), j: Math.round(tV(toV(x, y))) };
      const k = idx(i, j);
      const dz = k >= 0 && dzielnicaR[k] >= 0 ? dzielnicaR[k] : najblizszaDzielnica(x, y);
      pierzeje.push({ id: pierzeje.length, x: r1(x), y: r1(y), obrot: +Math.atan2(ky, kx).toFixed(5), dl: 2 * HX, gl: 2 * HY, rozmiar, dzielnica: dz });
      return true;
    };
    const najblizszaDzielnica = (x, y) => {
      let best = -1, bd = Infinity;
      for (const dz of dzielnice) { const d = odl(x, y, dz.x, dz.y); if (d < bd) { bd = d; best = dz.id; } }
      return best;
    };
    // źródła: łamane dróg poza siatką (droga placu, przekątne, oś monumentu, obwodnica, wyloty, nabrzeżna), potem
    // odcinki grafu (po obu stronach) i okręgi pól celów; krok wzdłuż, po udanym gnieździe skok o kwartał
    // w klinie między drogą a siatką gniazdo próbuje kilku ułożeń: długim bokiem wzdłuż drogi, bokiem do drogi i wzdłuż
    // osi siatki (u, v — kwartał w schodkowym klinie obok kwartałów oczek), z odsunięciem od drogi do 27 m (pas przed
    // kwartałem węższy niż 30 m)
    const wzdluz = (pts, pol, sprobuj = sprobujGniazdo) => {
      const L = dlugoscLamanej(pts);
      if (L < 2 * HY) return;
      for (const zn of [1, -1]) {
        for (let s = HY; s <= L - HY + 1e-6;) {
          const [x0, y0] = punktNaLamanej(pts, Math.max(0, s - 6)), [x1, y1] = punktNaLamanej(pts, Math.min(L, s + 6));
          const l = odl(x0, y0, x1, y1) || 1, tx = (x1 - x0) / l, ty = (y1 - y0) / l;
          const nx = -ty * zn, ny = tx * zn;
          const [px, py] = punktNaLamanej(pts, s);
          let skok = 0;
          for (const [c, sn] of [[tx, ty], [nx, ny], [ux, uy], [vx, vy]]) {
            // zasięg prostokąta wzdłuż normalnej i stycznej drogi
            const eN = HX * Math.abs(c * nx + sn * ny) + HY * Math.abs(-sn * nx + c * ny);
            const eT = HX * Math.abs(c * tx + sn * ty) + HY * Math.abs(-sn * tx + c * ty);
            if (s < eT - 1 || s > L - eT + 1) continue;
            for (const dod of [0, 9, 18, 27]) {
              const d = pol + ODSTEP + eN + dod;
              if (sprobuj(px + nx * d, py + ny * d, c, sn)) { skok = 2 * eT + 2 * ODSTEP; break; }
            }
            if (skok) break;
          }
          s += skok || KROK;
        }
      }
    };
    // źródła gniazd (dodatkowe odsunięcie `dalej` — kolejny rząd w głąb klinu)
    const zrodla = (dalej) => {
      // pierścienie: droga placu i skraje pól celów (kwartały stykiem do pola)
      if (drogaPlacuO.length >= 2) wzdluz(drogaPlacuO.concat([drogaPlacuO[0]]), KLASY_DROG.aleja.szer / 2 + dalej);
      for (const c of celeM) {
        const n = 72, obw = [];
        for (let q = 0; q <= n; q++) { const a = (q / n) * Math.PI * 2; obw.push([c.x + Math.cos(a) * (c.r + 3), c.y + Math.sin(a) * (c.r + 3)]); }
        wzdluz(obw, 3 + dalej);
      }
      for (const ar of ramiona) {
        if (ar.typ !== 'siatka') wzdluz(ar.wew, ar.szer / 2 + dalej);
        if (ar.zew) wzdluz(ar.zew, 35 + dalej);
      }
      if (obwodnica) wzdluz(obwodnica.concat([obwodnica[0]]), 35 + dalej);
      if (nabrzezna) wzdluz(nabrzezna, KLASY_DROG.aleja.szer / 2 + dalej);
      if (rzeka) wzdluz(rzeka.punkty, rzeka.szer / 2 + 8 + dalej);
      for (const e of G.krawedzie) {
        if (e.klasa === 'dojazd') continue;
        const A = G.wezly[e.a], B = G.wezly[e.b];
        wzdluz([[A.x, A.y], [B.x, B.y]], (e.klasa === 'autostrada' ? 35 : e.szer / 2) + dalej);
      }
    };
    zrodla(0);
    // przebieg 2: WIEŻE w resztkach klinów — gniazda mniejsze (obrys wieży z kupionego generatora), trzy rzędy w głąb;
    // układ brył stawia na nich wieżę `ccg` w trybie budowli łączonych (`lz`), w innych trybach zostają brukiem
    HX = WIEZA_KLINU.dl / 2; HY = WIEZA_KLINU.gl / 2; rozmiar = 'wieza';
    for (const rzad of [0, 1, 2]) zrodla(rzad * (WIEZA_KLINU.gl + ODSTEP));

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
  const liczby = { oczka: 0, zabudowa: 0, droga: 0, dzialka: 0, cel: 0, plac: 0, woda: 0, wezly: wezly.length, krawedzie: krawedzie.length, dzialki: dzialki.length, stacje: stacje.length, linie: linie.length, korytarze: korytarze.length, ladowiska: ladowiska.length, mosty: mosty.filter((m) => m.typ === 'most').length, wiadukty: mosty.filter((m) => m.typ === 'wiadukt').length, wyloty: wyloty.length, wezlyWielopoziomowe: wezlyWiel.length, pierzeje: pierzeje.length };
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
    siatka: { u: [ux, uy], v: [vx, vy], oczko: [OU, OV], kwartal: [KWARTAL.dl, KWARTAL.gl], ulica: ULICA, blok: BLOK, linie: S.siatka.linie },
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
    pierzeje,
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
