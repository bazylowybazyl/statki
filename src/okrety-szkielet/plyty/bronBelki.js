// Demo „okręt na szkielecie z płytami” — BROŃ A BELKI SZKIELETU (moduł czysty: bez three i DOM).
//
// Zgłoszenie użytkownika (12-09): „jest rozjazd między tym, co widzę, a fizyką — poklikałem Yamato w statek i zrobiłem
// w nim dziurę, ale ma w niej cały czas bardzo dużo wiązań”. Strzał trafiał tylko w obiekty (płyty, części) — gdzie
// płyt już nie było, promień przelatywał, a belki nie dostawały nic. Zasada: CO WIDAĆ, TO TRZYMA — i odwrotnie:
// - promień trafia też w BELKI (kapsuła belki z przekrojem: promień √przekroju / 2) — najbliższe trafienie płyty albo
//   belki wygrywa;
// - ciężki pocisk PRZECINA belki na swojej drodze (pas o promieniu pół promienia broni wokół toru): energia, która
//   przeszła przez płyty, zużywa się na kolejne belki wzdłuż toru (najbliższe pierwsze), aż się skończy;
// - wybuch (rakieta) rwie belki w promieniu z zanikiem (1 − d / R)²;
// - WYTRZYMAŁOŚĆ belki = przekrój × mnożnik klasy × twardość okrętu × `HP_NA_PRZEKROJ`;
// - zerwanie idzie przez silnik (`ModelSilnik.zerwijBelki`: belka magazynu zerwana, węzły aktywne, rozpad w kolejce) —
//   gdy przekrój kadłuba zostaje bez belek, `processSplits` dzieli okręt na części.
import { K, dlugosc } from '../fizyka/szkielet.js';

export const STROJ_BELEK_BRONI = Object.freeze({
  hpNaPrzekroj: 28,          // HP belki na j² przekroju (× klasa × twardość)
  klasa: Object.freeze([2, 1.4, 1, 1.2, 0.6]),   // główna, drugorzędna, trzeciorzędna, łącznik, stężenie
  pasToru: 0.5,              // pas cięcia wokół toru = pasToru × promień broni
  wybuchUdzial: 0.6,         // część energii wybuchu na belki w promieniu (z zanikiem)
  zapasTrafienia: 1.5        // [j.] zapas kapsuły przy szukaniu pierwszego trafienia
});

/** HP belki e (wytrzymałość na cięcie bronią). */
export function hpBelki(sz, e, twardosc = 1) {
  const S = STROJ_BELEK_BRONI;
  return sz.przekroj[e] * (S.klasa[sz.klasa[e]] ?? 1) * twardosc * S.hpNaPrzekroj;
}

/**
 * Najmniejsza odległość odcinka (a, b) od półprostej (o + t·d, t ≥ 0): wynik w out = [odległość², t na promieniu].
 * d jednostkowy.
 */
function odcinekPromien(ax, ay, az, bx, by, bz, ox, oy, oz, dx, dy, dz, out) {
  const ux = bx - ax, uy = by - ay, uz = bz - az;
  const wx = ax - ox, wy = ay - oy, wz = az - oz;
  const a = ux * ux + uy * uy + uz * uz, b = ux * dx + uy * dy + uz * dz, c = 1;
  const d = ux * wx + uy * wy + uz * wz, e = dx * wx + dy * wy + dz * wz;
  const den = a * c - b * b;
  let s = den > 1e-9 ? (b * e - c * d) / den : 0;           // parametr na odcinku
  s = s < 0 ? 0 : s > 1 ? 1 : s;
  let t = b * s + e;                                          // parametr na promieniu (dla s)
  if (t < 0) { t = 0; s = a > 1e-12 ? Math.min(1, Math.max(0, -d / a)) : 0; }
  const px = ax + ux * s - (ox + dx * t), py = ay + uy * s - (oy + dy * t), pz = az + uz * s - (oz + dz * t);
  out[0] = px * px + py * py + pz * pz; out[1] = t;
  return out;
}

const _w = [0, 0];

/**
 * Pierwsza belka na promieniu (rama M): kapsuła z przekrojem. zerw — stan belek okrętu (1 — zerwana). Zwraca
 * { e, t, x, y, z } albo null.
 */
export function promienWBelki(sz, X, zerw, ox, oy, oz, dx, dy, dz, tMax = Infinity, lista = null, nLista = 0) {
  // tMax — długość odcinka (pocisk w kroku); lista / nLista — kandydaci z siatki trafień (`walka/trafienia.js`)
  let best = tMax, be = -1;
  const nw = sz.niewid;     // niewidoczne stężenia obiektów (rzadki szkielet): broń ich nie widzi — rwą się z płytą
  const ile = lista ? nLista : sz.a.length;
  for (let i = 0; i < ile; i++) {
    const e = lista ? lista[i] : i;
    if (zerw[e] || (nw && nw[e])) continue;
    const ia = sz.a[e] * 3, ib = sz.b[e] * 3;
    const ax = X[ia]; if (!(ax === ax)) continue;
    const bx = X[ib]; if (!(bx === bx)) continue;
    const r = 0.5 * Math.sqrt(sz.przekroj[e]) + STROJ_BELEK_BRONI.zapasTrafienia;
    odcinekPromien(ax, X[ia + 1], X[ia + 2], bx, X[ib + 1], X[ib + 2], ox, oy, oz, dx, dy, dz, _w);
    if (_w[0] > r * r || _w[1] >= best) continue;
    best = _w[1]; be = e;
  }
  if (be < 0) return null;
  return { e: be, t: best, x: ox + dx * best, y: oy + dy * best, z: oz + dz * best };
}

/**
 * Belki cięte strzałem (rama M): tor (o, d) od t0, pas toru = pasToru × promień broni, energia — co przeszło przez
 * płyty; wybuch — belki w promieniu R od punktu (px, py, pz). Zwraca listę belek do zerwania i zużytą energię.
 */
export function belkiStrzalu(sz, X, zerw, twardosc, bron, energia, ox, oy, oz, dx, dy, dz, t0, px, py, pz, hpTab = null, tRdzen = NaN) {
  // tRdzen — parametr toru wejścia w komorę reaktora (`wnetrznosci/`): wynik `przyRdzeniu` = energia, która doszła do
  // komory po belkach PRZED nią (NaN — tor jej nie przecina; 0 — pocisk zatrzymał się wcześniej)
  // hpTab — pamięć obrażeń belek okrętu (Float32Array, NaN — pełne HP): belka grubsza niż energia pocisku zatrzymuje go,
  // ale traci HP — kolejne strzały w to samo miejsce ją przetną
  const hp = (e) => { if (!hpTab) return hpBelki(sz, e, twardosc); if (!(hpTab[e] === hpTab[e])) hpTab[e] = hpBelki(sz, e, twardosc); return hpTab[e]; };
  const S = STROJ_BELEK_BRONI;
  const pas = bron.promienPrzebicia ?? bron.promien * S.pasToru;
  // Mars: głębokość kanału liczona od trafionej powierzchni. Początek kroku pocisku może być daleko przed nią.
  const koniec = bron.glebokoscPrzebicia ? (px - ox) * dx + (py - oy) * dy + (pz - oz) * dz + bron.glebokoscPrzebicia : Infinity;
  const kand = [], nw = sz.niewid;     // niewidoczne stężenia obiektów — poza zasięgiem broni (rwą się z płytą)
  const nToru = energia > 0 ? sz.a.length : 0;
  for (let e = 0; e < nToru; e++) {
    if (zerw[e] || (nw && nw[e])) continue;
    const ia = sz.a[e] * 3, ib = sz.b[e] * 3;
    const ax = X[ia]; if (!(ax === ax)) continue;
    const bx = X[ib]; if (!(bx === bx)) continue;
    const r = 0.5 * Math.sqrt(sz.przekroj[e]) + pas;
    odcinekPromien(ax, X[ia + 1], X[ia + 2], bx, X[ib + 1], X[ib + 2], ox, oy, oz, dx, dy, dz, _w);
    if (_w[0] > r * r || _w[1] < t0 - r || _w[1] > koniec) continue;
    kand.push([_w[1], e]);
  }
  kand.sort((u, v) => u[0] - v[0]);
  const zerwij = new Set();
  let E = energia, przyRdzeniu = NaN;
  const maRdzen = tRdzen === tRdzen;
  for (const [t, e] of kand) {
    if (maRdzen && przyRdzeniu !== przyRdzeniu && t >= tRdzen) przyRdzeniu = E;
    const h = hp(e);
    if (h > E) { if (hpTab) hpTab[e] = h - E; E = 0; break; }   // pocisk zatrzymuje się na belce, którą tylko nadciął
    E -= h;
    zerwij.add(e);
  }
  if (maRdzen && przyRdzeniu !== przyRdzeniu) przyRdzeniu = tRdzen > koniec ? 0 : E;
  // wybuch: belki w promieniu z zanikiem (najbliższy punkt belki)
  if (bron.wybuch > 0) {
    const R = bron.wybuch, Ew = bron.obrazenia * S.wybuchUdzial * (bron.falaWewnatrz ?? 1);
    for (let e = 0; e < sz.a.length; e++) {
      if (zerw[e] || zerwij.has(e) || (nw && nw[e])) continue;
      const ia = sz.a[e] * 3, ib = sz.b[e] * 3;
      const ax = X[ia]; if (!(ax === ax)) continue;
      const bx = X[ib]; if (!(bx === bx)) continue;
      const ux = bx - ax, uy = X[ib + 1] - X[ia + 1], uz = X[ib + 2] - X[ia + 2];
      const L2 = ux * ux + uy * uy + uz * uz || 1;
      let s = ((px - ax) * ux + (py - X[ia + 1]) * uy + (pz - X[ia + 2]) * uz) / L2;
      s = s < 0 ? 0 : s > 1 ? 1 : s;
      const qx = ax + ux * s - px, qy = X[ia + 1] + uy * s - py, qz = X[ia + 2] + uz * s - pz;
      const d = Math.sqrt(qx * qx + qy * qy + qz * qz);
      if (d >= R) continue;
      const f = 1 - d / R;
      const dmg = Ew * f * f, h = hp(e);
      if (dmg > h) zerwij.add(e); else if (hpTab) hpTab[e] = h - dmg;
    }
  }
  return { belki: [...zerwij], zuzyta: energia - E, przyRdzeniu };
}

export { K, dlugosc };
