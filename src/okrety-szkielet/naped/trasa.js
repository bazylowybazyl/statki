// ============================================================
// NOWA GRA — TRASA PODRÓŻY W JEDNYM ŚWIECIE 3D (krok 2 planu `docs/PLAN-nowa-gra-3d.md`; moduł czysty: bez three, DOM
// i okna — rdzeń symulacji, strażnik `tests/rdzenCzysty.test.mjs`).
//
// Decyzja użytkownika 2026-12-13: „na rzucie izometrycznym musi być tak samo, bez sztuczek — […] trzymamy się 3D”.
// Ciała niebieskie stoją w prawdziwym miejscu (środek kuli w płaszczyźnie gry, prawdziwy promień), więc nad planetą się
// nie przelatuje: KAŻDY odcinek podróży (TRAVEL TO, warp, hipercruise) omija kule Słońca i planet z zapasem, a cel
// podróży przy ciele to punkt POZA kulą, atmosferą i płytą ringu (`punktPrzyCiele`). Wlot w kulę to w przyszłości
// lądowanie — trasa go nie robi.
//
// Układ: FIZYKA (X wschód, Y północ, Z w górę, liczby wokół początku fizyki — `src/gra/uklad.js`). Kula:
// { id, nazwa, x, y, z (0), R (promień kuli), rOmin (promień, którego trasa nie przecina: max(R + atmosfera, płyta ringu)
// + zapas — liczy strona, `src/gra/naped/kule.js`) }.
// ============================================================

import { dyskTrasy, pozaZasiegiem, promienDoDysku, punktNadChmurami, trasaPrzyDysku, zasiegDysku } from './dysk.js';
import { ominLadRingu } from './trasaRingu.js';

/** Strojenie trasy. */
export const TRASA = Object.freeze({
  /** [j.] odstęp punktu dolotu od promienia omijania ciała (tarcza w kadrze, poza płytą ringu) */
  odstepDolotu: 6000,
  /** promień punktu objazdu × promień omijania (objazd z zapasem, kolejne odcinki nie zahaczą o kulę) */
  objazd: 1.18,
  /** najwyżej tyle podziałów odcinka przy objeździe (głębokość rekurencji) */
  glebokosc: 10,
  /** najwięcej punktów trasy */
  maksPunktow: 24,
  /** powrót pod Home prowadzi do bramy ringu, gdy okręt jest bliżej jego planety niż tyle jej promieni */
  przyPorcie: 10
});

/** Najbliższy punkt odcinka a → b (3D) do punktu c: parametr t ∈ [0, 1]. */
export function tNajblizszy(ax, ay, az, bx, by, bz, cx, cy, cz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const L2 = dx * dx + dy * dy + dz * dz;
  if (!(L2 > 1e-12)) return 0;
  const t = ((cx - ax) * dx + (cy - ay) * dy + (cz - az) * dz) / L2;
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

/** Odległość² odcinka a → b od punktu c. */
export function odleglosc2Odcinka(a, b, c) {
  const t = tNajblizszy(a.x, a.y, a.z || 0, b.x, b.y, b.z || 0, c.x, c.y, c.z || 0);
  const px = a.x + (b.x - a.x) * t - c.x, py = a.y + (b.y - a.y) * t - c.y, pz = (a.z || 0) + ((b.z || 0) - (a.z || 0)) * t - (c.z || 0);
  return px * px + py * py + pz * pz;
}

/**
 * Pierwsza kula (wzdłuż odcinka a → b), której promień omijania odcinek przecina, albo null. Kula, w której stoi `a`
 * (start w strefie omijania — np. tuż po wylocie z portu), liczy się tylko, gdy odcinek idzie GŁĘBIEJ niż `a` (zbliża
 * się do środka) — wylot na zewnątrz jest wolny.
 */
export function pierwszaKolizja(a, b, kule) {
  let best = null, bestT = Infinity;
  for (let i = 0; i < kule.length; i++) {
    const k = kule[i];
    const r = k.rOmin;
    if (!(r > 0)) continue;
    const t = tNajblizszy(a.x, a.y, a.z || 0, b.x, b.y, b.z || 0, k.x, k.y, k.z || 0);
    const d2 = odleglosc2Odcinka(a, b, k);
    if (d2 >= r * r) continue;
    const ax = a.x - k.x, ay = a.y - k.y, az = (a.z || 0) - (k.z || 0);
    const da2 = ax * ax + ay * ay + az * az;
    if (da2 < r * r && d2 >= da2 - 1e-6) continue;   // start w strefie, odcinek nie schodzi głębiej
    if (t < bestT) { bestT = t; best = k; }
  }
  return best;
}

/** Odcinek a → b nie wchodzi w żadną kulę (promień omijania; wylot ze strefy startu dozwolony). */
export function odcinekWolny(a, b, kule) {
  return pierwszaKolizja(a, b, kule) === null;
}

/**
 * Punkt objazdu kuli k dla odcinka a → b: `objazd` × promień omijania w stronę najbliższego punktu odcinka, w pełnym 3D.
 * To najkrótsza strona kuli: trasa w płaszczyźnie gry zostaje w niej, a znad bieguna albo wysoka idzie górą (dołem).
 */
function punktObjazdu(a, b, k, mnoznik) {
  const az = a.z || 0, dx = b.x - a.x, dy = b.y - a.y, dz = (b.z || 0) - az, kz = k.z || 0;
  const t = tNajblizszy(a.x, a.y, az, b.x, b.y, b.z || 0, k.x, k.y, kz);
  let ux = a.x + dx * t - k.x, uy = a.y + dy * t - k.y, uz = az + dz * t - kz;
  let l = Math.sqrt(ux * ux + uy * uy + uz * uz);
  if (!(l > 1e-6 * k.rOmin)) {
    // odcinek przez sam środek kuli: objazd w lewo od kierunku lotu (w płaszczyźnie gry); lot prosto w pion — na wschód
    l = Math.sqrt(dx * dx + dy * dy); ux = -dy; uy = dx; uz = 0;
    if (!(l > 0)) { ux = l = 1; uy = 0; }
  }
  const r = k.rOmin * mnoznik / l;
  return { x: k.x + ux * r, y: k.y + uy * r, z: kz + uz * r };
}

/** Punkt wewnątrz którejś kuli (promień omijania) → wypchnięty na jej brzeg × mnożnik (punkty objazdu dwóch bliskich kul). */
function wypchnij(p, kule, mnoznik) {
  for (let n = 0; n < 4; n++) {
    let ruch = false;
    for (const k of kule) {
      const kz = k.z || 0, dx = p.x - k.x, dy = p.y - k.y, dz = p.z - kz, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d >= k.rOmin) continue;
      const r = k.rOmin * mnoznik, l = d > 1e-6 ? d : 1;
      p.x = k.x + (d > 1e-6 ? dx / l : 1) * r; p.y = k.y + dy / l * r; p.z = kz + dz / l * r;
      ruch = true;
    }
    if (!ruch) break;
  }
  return p;
}

function _odcinek(a, b, kule, glebokosc, out, opcje) {
  const k = pierwszaKolizja(a, b, kule);
  if (!k || glebokosc <= 0 || out.length >= opcje.maksPunktow) { out.push(b); return; }
  const w = wypchnij(punktObjazdu(a, b, k, opcje.objazd), kule, opcje.objazd);
  _odcinek(a, w, kule, glebokosc - 1, out, opcje);
  _odcinek(w, b, kule, glebokosc - 1, out, opcje);
}

/**
 * Trasa z `a` do `b` omijająca kule: lista punktów (bez `a`, ostatni = `b`). Odcinek przecinający strefę omijania
 * kuli dostaje punkt objazdu (najbliższa strona kuli, także górą), podział powtarza się do skutku
 * (`TRASA.glebokosc`), punkty po drodze, które nic nie omijają, wypadają (`uprosc`).
 */
export function planujTrase(a, b, kule, opcje = TRASA) {
  const out = [];
  _odcinek({ x: a.x, y: a.y, z: a.z || 0 }, { x: b.x, y: b.y, z: b.z || 0 }, kule, opcje.glebokosc ?? TRASA.glebokosc, out,
    { objazd: opcje.objazd ?? TRASA.objazd, maksPunktow: opcje.maksPunktow ?? TRASA.maksPunktow });
  return uprosc(a, out, kule);
}

/** Usuwa punkty pośrednie, bez których odcinek i tak jest wolny (krótsza trasa, mniej skoków). */
export function uprosc(a, punkty, kule) {
  const out = [];
  let p = { x: a.x, y: a.y, z: a.z || 0 };
  let i = 0;
  while (i < punkty.length) {
    // najdalszy punkt osiągalny wprost z p
    let j = punkty.length - 1;
    while (j > i && !odcinekWolny(p, punkty[j], kule)) j--;
    out.push(punkty[j]);
    p = punkty[j];
    i = j + 1;
  }
  return out;
}

/** Cała trasa (a + punkty) wolna od kul? */
export function trasaWolna(a, punkty, kule) {
  let p = a;
  for (const q of punkty) { if (!odcinekWolny(p, q, kule)) return false; p = q; }
  return true;
}

/**
 * Kule dla trasy a → b. Planeta z ringiem w płaszczyźnie gry (`ringZew` — promień za jego brzegiem) rośnie do tego
 * brzegu, gdy trasa zaczyna się i kończy poza ringiem, więc skok nie idzie przez miasto. Trasa z ringu albo spod niego
 * omija samą planetę. Tak samo planeta z pierścieniami (`dysk`): trasa obok omija cały dysk.
 */
export function kuleTrasy(kule, a, b) {
  const poza = (p, k) => (p.x - k.x) ** 2 + (p.y - k.y) ** 2 + ((p.z || 0) - (k.z || 0)) ** 2 > k.ringZew ** 2;
  return kule.map((k) => (k.ringZew > 0 && poza(a, k) && poza(b, k) ? { ...k, rOmin: k.ringZew }
    : k.dysk && pozaZasiegiem(a, b, k) ? { ...k, rOmin: zasiegDysku(k) } : k));
}

/** Trasa podróży a → b: omija ciała, ringi, pierścienie planet i okręty sceny (`przeszkody`). */
export function trasaPodrozy(a, b, kule, przeszkody = []) {
  for (const k of kule) if (k.probaRingu) return ominLadRingu(a, b, k, (p, q) => trasaPrzyCialach(p, q, kule, przeszkody));
  return trasaPrzyCialach(a, b, kule, przeszkody);
}

function trasaPrzyCialach(a, b, kule, przeszkody) {
  const K = kuleTrasy(kule, a, b), k = dyskTrasy(a, b, kule);
  if (!k) return planujTrase(a, b, K.concat(przeszkody));
  const zDyskiem = K.map((q) => (q.id === k.id ? { ...q, rOmin: zasiegDysku(k) } : q)).concat(przeszkody), bez = K.concat(przeszkody);
  return trasaPrzyDysku(a, b, k, (p, q, duza) => planujTrase(p, q, duza ? zDyskiem : bez));
}

/**
 * Punkt dolotu do ciała `k` od strony punktu `skad` (fizyka): na prostej środek → skad, `odstep` za promieniem
 * omijania (poza kulą, atmosferą i płytą ringu), na wysokości z = 0 (płaszczyzna gry — środek ciała). Pod ringiem
 * w płaszczyźnie gry punkt leży `nadRingiem` metrów nad nią: dolot mija ring górą. Olbrzym (`dzien`): nad jego chmurami,
 * w dzień, a z pierścieniami na półkuli po oświetlonej stronie dysku (`punktNadChmurami`). Wynik { x, y, z }.
 */
export function punktPrzyCiele(k, skad, odstep = TRASA.odstepDolotu) {
  if (k.dzien) return punktNadChmurami(k, skad, k.rOmin + odstep);
  let ux = skad.x - k.x, uy = skad.y - k.y;
  const l = Math.sqrt(ux * ux + uy * uy);
  if (l > 1e-6) { ux /= l; uy /= l; } else { ux = -1; uy = 0; }
  const r = k.rOmin + odstep, z = k.nadRingiem || 0, p = Math.sqrt(r * r - z * z);
  return { x: k.x + ux * p, y: k.y + uy * p, z };
}

/**
 * Cel powrotu na poziom ringu i planet (klawisz Home): brama ringu `port` { x, y, z, kurs }, gdy okręt jest przy jego planecie (to ona jest najbliżej), inaczej
 * najbliższy punkt płaszczyzny orbit poza ciałami. Układ automatu (z = 0 — płaszczyzna).
 */
export function punktPowrotu(s, kule, port = null) {
  if (port) {
    let k = null, min = Infinity;
    for (const q of kule) { const x = s.x - q.x, y = s.y - q.y, z = s.z - q.z, d = Math.sqrt(x * x + y * y + z * z) - q.R; if (d < min) { min = d; k = q; } }
    if (k && min < TRASA.przyPorcie * k.R && (k.x - port.x) ** 2 + (k.y - port.y) ** 2 < (4 * k.R) ** 2) return { ...(k.bramaRingu ?? port), port: true };
  }
  const p = { x: s.x, y: s.y, z: 0 };
  for (const k of kule) {
    let ux = p.x - k.x, uy = p.y - k.y; const d = Math.sqrt(ux * ux + uy * uy), r = k.rOmin + TRASA.odstepDolotu;
    if (d >= r) continue;
    if (d > 1e-6) { ux /= d; uy /= d; } else { ux = -1; uy = 0; }
    p.x = k.x + ux * r; p.y = k.y + uy * r;
  }
  return p;
}

/** Promień bryły ciała bez zapasu (kula z atmosferą albo płyta ringu; bez tych pól — 0,95 promienia omijania). */
export function promienBryly(k) {
  const r = Math.max((Number(k.R) || 0) + (Number(k.atm) || 0), Number(k.ring) || 0);
  return r > 0 ? r : k.rOmin * 0.95;
}

/** Pierwsze przecięcie promienia z kulą o promieniu r (t > 0) albo Infinity; w kuli: 0, gdy idzie ku środkowi. */
function tKuli(px, py, pz, dx, dy, dz, r) {
  const b = px * dx + py * dy + pz * dz, c = px * px + py * py + pz * pz - r * r;
  if (c <= 0) return b < 0 ? 0 : Infinity;
  const disc = b * b - c;
  if (disc < 0) return Infinity;
  const t = -b - Math.sqrt(disc);
  return t > 0 ? t : Infinity;
}

/**
 * Odległość wzdłuż promienia (o, kierunek d jednostkowy, 3D) do pierwszego wejścia w strefę omijania którejś kuli
 * → { t, kula } (Infinity — brak). Okręt stojący już w strefie ZAPASU kuli (między bryłą a promieniem omijania — np.
 * start przy ringu Ziemi) blokuje tylko promień, który trafia w samą bryłę (kula z atmosferą albo płyta ringu): t = 0;
 * wylot w bok i na zewnątrz jest wolny. Pierścienie planety (`k.dysk`) liczą się osobno: `out.dysk` — to one są najbliżej,
 * `out.wyjscie` — start jest wewnątrz nich i trzeba dolecieć co najmniej tyle.
 */
export function promienDoKuli(ox, oy, oz, dx, dy, dz, kule, out = { t: Infinity, kula: null }) {
  out.t = Infinity; out.kula = null; out.dysk = false; out.wyjscie = 0;
  for (const k of kule) {
    const r = k.rOmin;
    if (!(r > 0)) continue;
    const px = ox - k.x, py = oy - k.y, pz = oz - (k.z || 0);
    const d2 = px * px + py * py + pz * pz;
    let t;
    if (d2 <= r * r) t = tKuli(px, py, pz, dx, dy, dz, promienBryly(k)) < Infinity ? 0 : Infinity;
    else t = tKuli(px, py, pz, dx, dy, dz, r);
    if (t < out.t) { out.t = t; out.kula = k; out.dysk = false; }
    if (k.dysk) {
      const td = promienDoDysku(k, px, py, pz, dx, dy, dz, out);
      if (td < out.t) { out.t = td; out.kula = k; out.dysk = true; }
    }
  }
  return out;
}
