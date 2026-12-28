// DROGI LĄDU (czyste). Kratka 10,3 km ma najwyżej jeden węzeł na płaskim gruncie, nie w wodzie. Drogi łączą sąsiadów łagodnymi łukami i omijają
// jeziora oraz strome zbocza, a nad rzeką dostają most. Tabelę liczymy raz z mapy, nawierzchnię maluje z niej karta (`src/3d/ringSzeroki/drogiTSL.js`).
// Osad na lądzie nie ma: ludzie mieszkają w wielkich miastach (`miasta.js`), a tu są pola, łąki i lasy.
import { ILE_JEDN, WEZEL, KROK_H, ZERO_H, mapaLadu } from './mapa.js';
import { mieszaj32 } from './teren.js';
import { doMiasta } from './miasta.js';

export const LOG_KRATKI = 13, KRATKA = 1 << LOG_KRATKI, KOLUMN = ILE_JEDN / KRATKA, RZEDOW = 15;
/** Drogi z kratki: ku (1, 0), (0, 1), (1, 1), (1, −1). */
export const KIERUNKI = [[1, 0], [0, 1], [1, 1], [1, -1]];
/** Szerokość drogi lokalnej i głównej [m]. */
export const DROGA = [15, 34];

const bit = (h, od, ile) => (h >>> od & ((1 << ile) - 1)) / ((1 << ile) - 1);

/**
 * Tabela kratek, 8 liczb na kratkę: [x, d — miejsce węzła w kratce w jednostkach, 1 — węzeł jest, —,
 * bity dróg (1 << k — jest droga ku KIERUNKI[k], 16 << k — główna), waga węzła 1…3, skrót / 2¹⁶, —].
 */
export function tabelaDrog(lad) {
  const m = mapaLadu(), T = new Float32Array(KOLUMN * RZEDOW * 8), W = lad.szerokosc / lad.jednostka, seed = lad.seed;
  const wez = (X, D) => { const x = ((Math.round(X / WEZEL) - m.x0) % m.nx + m.nx) % m.nx, y = Math.max(0, Math.min(m.ny - 1, Math.round(D / WEZEL))); return y * m.nx + x; };
  const wys = (i) => m.h[i] * KROK_H + ZERO_H, woda = (i) => m.bajt[i] >> 4 === 15;
  for (let j = 0; j < RZEDOW; j++) for (let i = 0; i < KOLUMN; i++) {
    const h = mieszaj32(i, j, seed + 5501 | 0), g = mieszaj32(i, j, seed + 7703 | 0), o = (j * KOLUMN + i) * 8;
    const x = 1400 + Math.round(bit(h, 0, 10) * 5390), d = 1400 + Math.round(bit(h, 10, 10) * 5390), X = i * KRATKA + x, D = j * KRATKA + d;
    T[o] = x; T[o + 1] = d; T[o + 6] = h >>> 16;
    const los = h >>> 24 & 15, rodzaj = los < 2 ? 3 : los < 7 ? 2 : 1;
    T[o + 5] = rodzaj;
    if (doMiasta(X * lad.jednostka / 1000, lad.obwod / 1000) < 4) continue;      // tu staną wielkie miasta
    if (D < 5000 || D > W - 5500 || (g >>> 20 & 15) < 1) continue;
    const c = wez(X, D), z = wys(c); let dobre = !woda(c) && z < 760 && z > 62;
    for (let k = 0; k < 8 && dobre; k++) { const q = wez(X + [2, 2, 0, -2, -2, -2, 0, 2][k] * WEZEL, D + [0, 2, 2, 2, 0, -2, -2, -2][k] * WEZEL); dobre = Math.abs(wys(q) - z) < 90 && !(rodzaj === 3 && woda(q)); }
    if (!dobre) continue;
    // Skrzyżowanie nie może wypaść w korycie rzeki.
    lad.probka(lad.przekroj(X * lad.jednostka), D * lad.jednostka, Q);
    if (Q.rzeka > 110) T[o + 2] = 1;
  }
  for (let j = 0; j < RZEDOW; j++) for (let i = 0; i < KOLUMN; i++) {
    const o = (j * KOLUMN + i) * 8; if (!T[o + 2]) continue;
    let bity = 0;
    for (let k = 0; k < 4; k++) {
      const jj = j + KIERUNKI[k][1]; if (jj < 0 || jj >= RZEDOW) continue;
      const q = (jj * KOLUMN + (i + KIERUNKI[k][0]) % KOLUMN) * 8; if (!T[q + 2]) continue;
      if (k > 1 && (mieszaj32(i, j, seed + 31 * k | 0) & 7) > 2) continue;
      // Droga omija jeziora i strome zbocza: gdy na łuku trafia na wodę, nie powstaje wcale.
      let wolna = true, pop = NaN;
      for (let t = 0; t <= 12 && wolna; t++) { const p = punktDrogi(T, i, j, k, t / 12, PUNKT), n = wez(p.X, p.D), z = wys(n); wolna = !woda(n) && z < 950 && !(Math.abs(z - pop) > 75); pop = z; }
      if (!wolna) continue;
      bity |= 1 << k; if (T[o + 5] + T[q + 5] >= 4) bity |= 16 << k;
    }
    T[o + 4] = bity;
  }
  return T;
}

const Q = {}, PUNKT = { X: 0, D: 0, dx: 0, dy: 0 };
/** Punkt drogi k z kratki (i, j): cięciwa między węzłami i dwie fale w poprzek, z zerem na końcach. */
export function punktDrogi(T, i, j, k, t, out) {
  const o = (j * KOLUMN + i) * 8, [di, dj] = KIERUNKI[k], q = ((j + dj) * KOLUMN + (i + di) % KOLUMN) * 8;
  const ax = T[o], ay = T[o + 1], bx = T[q] + di * KRATKA, by = T[q + 1] + dj * KRATKA, dx = bx - ax, dy = by - ay;
  const s = T[o + 6], a1 = ((s * (k + 1) % 97) / 96 - .5) * .22, a2 = ((s * (k + 3) % 89) / 88 - .5) * .13, f = a1 * Math.sin(Math.PI * t) + a2 * Math.sin(2 * Math.PI * t);
  out.X = i * KRATKA + ax + dx * t - dy * f; out.D = j * KRATKA + ay + dy * t + dx * f;
  out.dx = dx; out.dy = dy;
  return out;
}

/**
 * Mosty na drogach wychodzących z kratki: `most(X, D, cos, sin, długość [m], pokład [m])`. Droga idzie dołem, więc szukamy odcinków
 * łuku w korycie rzeki; pokład leży nad lustrem i oboma brzegami.
 */
export function mostyKratki(T, lad, i, j, most) {
  const o = (j * KOLUMN + i) * 8, bity = T[o + 4], q = {}, JED = lad.jednostka;
  const sprawdz = (P) => { lad.probka(lad.przekroj(P.X * JED), P.D * JED, q); return q.rzeka; };
  for (let k = 0; k < 4; k++) {
    if (!(bity & 1 << k)) continue;
    punktDrogi(T, i, j, k, 0, PUNKT);
    const dl = Math.sqrt(PUNKT.dx * PUNKT.dx + PUNKT.dy * PUNKT.dy) * JED, n = Math.ceil(dl / 20);
    let od = -1, wys = -1e9;
    for (let t = 1; t < n; t++) {
      punktDrogi(T, i, j, k, t / n, PUNKT);
      const brzeg = sprawdz(PUNKT), mokro = brzeg < 14;
      if (mokro) { if (od < 0) od = t; wys = Math.max(wys, q.h, q.lustro); }
      else if (od >= 0) {
        const a = { ...punktDrogi(T, i, j, k, (od - 2.5) / n, PUNKT) }, b = punktDrogi(T, i, j, k, (t + 1.5) / n, PUNKT), dx = (b.X - a.X) * JED, dy = (b.D - a.D) * JED, l = Math.sqrt(dx * dx + dy * dy);
        if (l < 4200) most((a.X + b.X) / 2, (a.D + b.D) / 2, dx / l, dy / l, l, wys + 13);
        od = -1; wys = -1e9;
      }
      // Daleko od wody krok rośnie: rzeki spoza zasięgu próbki są co najmniej 300 m dalej.
      else if (brzeg > 60) t += Math.floor((Math.min(brzeg, 300) - 40) / 20);
    }
  }
}
