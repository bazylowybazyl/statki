// ============================================================
// WEZWANIA — DOLOT (moduł czysty rdzenia): wezwany okręt wychodzi z warpa `D` j. za swoim miejscem, na swoim kursie, i hamuje dokładnie do niego.
//
// NPC nie ma w rdzeniu warpa ani „ducha”: pojawia się w scenie od razu z prędkością, a hamują go stabilizatory działającego okrętu
// (`OkretSzkieletu.stabilizuj` — `decel` tabeli lotu wzdłuż kadłuba) i tłumienie silnika belek. Korytarz dolotu musi być więc wolny: od innych okrętów
// (w ich ruchu), kul ciał, płyty ringu i brył w pierścieniach planet. Zajęty — krótszy dolot, potem inny kurs; gdy nic nie pasuje, plan oddaje powód.
// ============================================================
import { createDriveTransmission } from '../../game/flight/driveTransmission.js';
import { AI_OKRETOW } from '../../data/aiOkretow.js';
import { MODELE_SZKIELETU } from '../modele.js';
import { wejscieWDysk } from '../naped/dysk.js';
import { doLaduRingu } from '../naped/trasaRingu.js';
import { DT } from '../stale.js';
import { kola, odOdcinka2, promienKola } from './szyk.js';

/** Drogi dolotu [j.] i odchyłki kursu [°] w kolejności prób: najpierw kurs szyku z coraz krótszym dolotem. */
export const DROGI = Object.freeze([3600, 2700, 1900, 1200, 800]);
const KURSY = Object.freeze([0, 15, -15, 30, -30, 45, -45, 60, -60, 90, -90, 120, -120, 150, -150, 180]);
/** Odstęp toru od innego kadłuba [j.] (mniej niż `ODSTEP` szyku), odstęp od brył pierścieni [j.] i liczba odcinków, na które dzieli się tor w czasie. */
const ZAPAS = 70, ZAPAS_BRYL = 230, ODCINKI = 14;

const HAMOWANIE = new Map();
/** Hamowanie okrętu wzdłuż kadłuba [j/s²] z tabeli lotu gry. */
export function hamowanie(klucz) {
  let a = HAMOWANIE.get(klucz);
  if (a === undefined) HAMOWANIE.set(klucz, a = createDriveTransmission({ hullClass: MODELE_SZKIELETU[klucz]?.naped || 'battleship' }).flightSpec.decel);
  return a;
}

/**
 * Prędkość wyjścia i czas hamowania na drodze `D`: ten sam krok co fizyka (hamulec, tłumienie, ruch), liczony od końca. Między sąsiednimi krokami
 * droga jest liniowa w prędkości, więc wynik jest dokładny.
 */
export function biegDolotu(decel, D, tlumienie = 0.02) {
  const k = Math.exp(-tlumienie * DT); let v = 0, s = 0, v1 = 0, s1 = 0, n = 0;
  while (s < D) { v1 = v; s1 = s; s += v * DT; v = v / k + decel * DT; n++; }
  return { v0: v1 + (v - v1) * (D - s1) / (s - s1), T: n * DT };
}

const BIEGI = new Map();
/** `biegDolotu` modelu na drodze `DROGI[i]`, liczony raz. */
function bieg(klucz, i) { let L = BIEGI.get(klucz); if (!L) BIEGI.set(klucz, L = []); return (L[i] ??= biegDolotu(hamowanie(klucz), DROGI[i])); }

const _k = new Float64Array(9), _b = new Float64Array(9), _o = { x: 0, y: 0, kurs: 0, m: 0, szer: 0 };
/** Czy lecący okręt (tor `w`) zahaczy o okręt `o` { x, y, z, vx, vy, kurs, m, szer }: oba w ruchu, kształty z trzech kół. */
function zahacza(w, o) {
  const dz = w.z - (o.z || 0), R = promienKola(w.m, w.szer) + promienKola(o.m, o.szer) + ZAPAS, r2 = R * R - dz * dz; if (r2 <= 0) return false;
  const vx = o.vx || 0, vy = o.vy || 0, dal = (w.m + o.m) / 2 + ZAPAS;
  // z daleka: środek obcego okrętu od odcinka toru, z zapasem na jego ruch
  if (odOdcinka2(0, 0, w.x0 - o.x, w.y0 - o.y, w.x - o.x, w.y - o.y) > (dal + Math.sqrt(vx * vx + vy * vy) * w.T) ** 2) return false;
  _o.x = _o.y = 0; _o.kurs = w.kurs; _o.m = w.m; _o.szer = w.szer; kola(_o, _k); _o.kurs = o.kurs || 0; _o.m = o.m; _o.szer = o.szer; kola(_o, _b);
  let ax = w.x0 - o.x, ay = w.y0 - o.y;
  for (let n = 1; n <= ODCINKI; n++) {
    const t = n / ODCINKI, s = w.D * (1 - (1 - t) * (1 - t)), bx = w.x0 + w.c * s - o.x - vx * w.T * t, by = w.y0 + w.s * s - o.y - vy * w.T * t;
    for (let i = 0; i < 9; i += 3) for (let j = 0; j < 9; j += 3) {
      const x = _k[i] - _b[j], y = _k[i + 1] - _b[j + 1]; if (odOdcinka2(0, 0, ax + x, ay + y, bx + x, by + y) < r2) return true;
    }
    ax = bx; ay = by;
  }
  return false;
}

/** Od burty do ściany ringu i najkrótszy krok marszu [j.]; połowa wysokości kadłuba w ułamku jego połowy szerokości. */
const OD_SCIANY = 60, KROK_MARSZU = 60, WYSOKI = 0.45;
/** Czy płyta ringu jest na tyle blisko toru `w`, że trzeba pytać o jej ściany. */
const przyPlycie = (q, w, r) => { const X = w.x - q.x, Y = w.y - q.y, R = Math.sqrt(X * X + Y * Y), d = DROGI[0] + w.m; return w.z - r < q.gora && w.z + r > q.dol && R + d > q.od && R - d < q.dokad; };
/** Ile drogi za miejscem okrętu jest wolne od ścian ringu znanego dokładnie (`przeswit`): trzy tory obok siebie, krok marszu = zmierzony prześwit. */
function doSciany(w, P) {
  const r = promienKola(w.m, w.szer), g = w.m / 2 - r, h = r * WYSOKI, L = DROGI[0] + 2 * g; let wolne = Infinity;
  for (const q of P.ringi || []) {
    if (!q.przeswit || !przyPlycie(q, w, r)) continue;
    for (let t = -1; t <= 1; t++) {
      const bok = t * (r - h), x = w.x + w.c * g - w.s * bok, y = w.y + w.s * g + w.c * bok;
      for (let s = 0; ;) {
        const c = q.przeswit(x - w.c * s, y - w.s * s, w.z) - h - OD_SCIANY; if (c < 0) { wolne = Math.min(wolne, s - 2 * g); w.sciana = q.nazwa; break; }
        if (s >= L) break; s = Math.min(L, s + Math.max(c, KROK_MARSZU));
      }
    }
  }
  return wolne;
}

/** Co stoi na drodze (nazwa) albo ''. Nieruchome: kule ciał, płyty ringów z kanałem lotu (dokładnie znane ściany liczy `doSciany`), bryły pierścieni. */
function nieruchome(w, P) {
  const r = promienKola(w.m, w.szer), g = w.m / 2 - r, ax = w.x0 - w.c * g, ay = w.y0 - w.s * g, bx = w.x + w.c * g, by = w.y + w.s * g;
  for (const k of P.kule || []) {
    const R = Math.max(k.R + (k.atm || 0), k.ring || 0) + AI_OKRETOW.kule.zapas + r, dz = w.z - (k.z || 0);
    if (odOdcinka2(0, 0, ax - k.x, ay - k.y, bx - k.x, by - k.y) + dz * dz < R * R) return k.nazwa;
    if (k.ladRingu && doLaduRingu(k, ax-k.x, ay-k.y, dz, w.c, w.s, 0, r + ZAPAS, w.D + 2*g) < Infinity) return 'ring Terra Novy';
    if (k.dysk && wejscieWDysk(k.dysk, ax - k.x, ay - k.y, dz, w.c, w.s, 0, k.dysk.pol + ZAPAS_BRYL + r, k.dysk.odBryl ?? k.dysk.od, k.dysk.dokad, w.D + 2 * g) < Infinity) return `pierścienie, ${k.nazwa}`;
  }
  for (const q of P.ringi || []) {
    if (q.przeswit || w.z - r > q.gora || w.z + r < q.dol) continue;
    const a = Math.sqrt((ax - q.x) ** 2 + (ay - q.y) ** 2), b = Math.sqrt((bx - q.x) ** 2 + (by - q.y) ** 2);
    const od = Math.sqrt(odOdcinka2(0, 0, ax - q.x, ay - q.y, bx - q.x, by - q.y)) - r, dokad = Math.max(a, b) + r;
    if (dokad < q.od || od > q.dokad || (q.pol > 0 && od > q.kanal - q.pol && dokad < q.kanal + q.pol)) continue;
    return q.nazwa;
  }
  return '';
}
function przeszkoda(w, P) {
  const t = nieruchome(w, P); if (t) return t;
  for (const o of P.okrety || []) if (zahacza(w, o)) return o.nazwa || 'okręty na drodze';
  return '';
}

/**
 * Plan dolotu okrętu `q` { klucz, m, szer } do miejsca `mj` { x, y, z, kurs } → { x, y, z, kurs, D, v0, T, x0, y0 } (x0, y0 — punkt wyjścia z warpa) albo
 * { blad: co zajmuje drogę }. P = { okrety, kule, ringi }: okręty — { x, y, z, vx, vy, kurs, m, szer, nazwa }, kule — kule napędu (`kuleFizyki`), ringi —
 * { x, y, od, dokad, dol, gora, kanal, pol, nazwa, przeswit } (promienie płyty, wysokości, oś i połowa szerokości kanału lotu; pol 0 — bez kanału;
 * przeswit(x, y, z) — metry do najbliższej ściany albo null).
 */
export function planDolotu(q, mj, P) {
  const w = { x: mj.x, y: mj.y, z: mj.z || 0, kurs: 0, c: 1, s: 0, D: 0, v0: 0, T: 0, x0: 0, y0: 0, m: q.m, szer: q.szer, sciana: '' }, r = promienKola(q.m, q.szer); let blad = '';
  for (const o of P.ringi || []) if (o.przeswit && przyPlycie(o, w, r) && o.przeswit(w.x, w.y, w.z) < r * WYSOKI + OD_SCIANY) return { blad: o.nazwa };
  for (const k of KURSY) {
    w.kurs = mj.kurs + k * Math.PI / 180; w.c = Math.cos(w.kurs); w.s = Math.sin(w.kurs); const wolne = doSciany(w, P);
    for (let i = 0; i < DROGI.length; i++) {
      const D = DROGI[i]; if (D < q.m) continue; if (D > wolne) { blad ||= w.sciana; continue; }
      const b = bieg(q.klucz, i); w.D = D; w.v0 = b.v0; w.T = b.T; w.x0 = w.x - w.c * D; w.y0 = w.y - w.s * D;
      const t = przeszkoda(w, P); if (!t) return w;
      blad ||= t;
    }
  }
  return { blad };
}
