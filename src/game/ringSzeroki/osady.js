// OSADY I DROGI LĄDU (czyste). Kratka 10,3 km ma najwyżej jedną osadę: wieś, miasteczko albo miasto, na płaskim gruncie,
// nie w wodzie. Drogi łączą sąsiadów łagodnymi łukami. Tabelę liczymy raz z mapy; ulice i place maluje z niej karta
// (`src/3d/ringSzeroki/osadyTSL.js`), a domy stawia ten plik na tych samych kwartałach. Wzory kwartałów są w obu plikach.
import { ILE_JEDN, WEZEL, KROK_H, ZERO_H, mapaLadu } from './mapa.js';
import { mieszaj32 } from './teren.js';
import { doMiasta } from './miasta.js';

export const LOG_KRATKI = 13, KRATKA = 1 << LOG_KRATKI, KOLUMN = ILE_JEDN / KRATKA, RZEDOW = 15;
/** Kwartał z połową ulic po bokach [m] i połowa szerokości ulicy. */
export const KWARTAL = [150, 110], POL_ULICY = 9;
export const RODZAJ = { wies: 1, miasteczko: 2, miasto: 3 };
/** Rodzaje kwartałów: park, wieże, pierzeje, domy z ogrodami, duży blok. */
export const KW = { park: 0, wieze: 1, pierzeje: 2, domy: 3, blok: 4 };
/** Drogi z kratki: ku (1, 0), (0, 1), (1, 1), (1, −1). */
export const KIERUNKI = [[1, 0], [0, 1], [1, 1], [1, -1]];
/** Szerokość drogi lokalnej i głównej [m]. */
export const DROGA = [15, 34];

const bit = (h, od, ile) => (h >>> od & ((1 << ile) - 1)) / ((1 << ile) - 1);

/**
 * Tabela kratek, 8 liczb na kratkę: [x, d — miejsce w kratce w jednostkach, promień [m] (0 — nikt nie mieszka), kąt,
 * bity dróg (1 << k — jest droga ku KIERUNKI[k], 16 << k — główna), rodzaj, skrót / 2¹⁶, —].
 */
export function tabelaOsad(lad) {
  const m = mapaLadu(), T = new Float32Array(KOLUMN * RZEDOW * 8), W = lad.szerokosc / lad.jednostka, seed = lad.seed;
  const wez = (X, D) => { const x = ((Math.round(X / WEZEL) - m.x0) % m.nx + m.nx) % m.nx, y = Math.max(0, Math.min(m.ny - 1, Math.round(D / WEZEL))); return y * m.nx + x; };
  const wys = (i) => m.h[i] * KROK_H + ZERO_H, woda = (i) => m.bajt[i] >> 4 === 15;
  for (let j = 0; j < RZEDOW; j++) for (let i = 0; i < KOLUMN; i++) {
    const h = mieszaj32(i, j, seed + 5501 | 0), g = mieszaj32(i, j, seed + 7703 | 0), o = (j * KOLUMN + i) * 8;
    const x = 1400 + Math.round(bit(h, 0, 10) * 5390), d = 1400 + Math.round(bit(h, 10, 10) * 5390), X = i * KRATKA + x, D = j * KRATKA + d;
    T[o] = x; T[o + 1] = d; T[o + 6] = h >>> 16;
    const los = h >>> 24 & 15, rodzaj = los < 2 ? RODZAJ.miasto : los < 7 ? RODZAJ.miasteczko : RODZAJ.wies;
    const r = rodzaj === 3 ? 900 + 520 * bit(g, 0, 8) : rodzaj === 2 ? 430 + 380 * bit(g, 0, 8) : 190 + 190 * bit(g, 0, 8);
    T[o + 3] = bit(g, 8, 10) * Math.PI; T[o + 5] = rodzaj;
    if (doMiasta(X * lad.jednostka / 1000, lad.obwod / 1000) < 4) continue;      // tu staną wielkie miasta
    if (D < 5000 || D > W - 5500 || (g >>> 20 & 15) < 1) continue;
    const c = wez(X, D), z = wys(c); let dobre = !woda(c) && z < 760 && z > 62;
    for (let k = 0; k < 8 && dobre; k++) { const q = wez(X + [2, 2, 0, -2, -2, -2, 0, 2][k] * WEZEL, D + [0, 2, 2, 2, 0, -2, -2, -2][k] * WEZEL); dobre = Math.abs(wys(q) - z) < 90 && !(rodzaj === 3 && woda(q)); }
    if (!dobre) continue;
    // Rynek nie może wypaść w korycie rzeki. Rzeka obok jest w porządku: domy ją omijają, drogi dostają most.
    lad.probka(lad.przekroj(X * lad.jednostka), D * lad.jednostka, Q);
    if (Q.rzeka > 110) T[o + 2] = r;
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
/** Punkt drogi k z kratki (i, j): cięciwa między osadami i dwie fale w poprzek, z zerem na końcach. */
export function punktDrogi(T, i, j, k, t, out) {
  const o = (j * KOLUMN + i) * 8, [di, dj] = KIERUNKI[k], q = ((j + dj) * KOLUMN + (i + di) % KOLUMN) * 8;
  const ax = T[o], ay = T[o + 1], bx = T[q] + di * KRATKA, by = T[q + 1] + dj * KRATKA, dx = bx - ax, dy = by - ay;
  const s = T[o + 6], a1 = ((s * (k + 1) % 97) / 96 - .5) * .22, a2 = ((s * (k + 3) % 89) / 88 - .5) * .13, f = a1 * Math.sin(Math.PI * t) + a2 * Math.sin(2 * Math.PI * t);
  out.X = i * KRATKA + ax + dx * t - dy * f; out.D = j * KRATKA + ay + dy * t + dx * f;
  out.dx = dx; out.dy = dy;
  return out;
}

/** Czy kwartał (u, v) osady o skrócie `s` jest zabudowany i jaki: −1 — pole. `rr` — odległość środka od centrum / promień. */
export function kwartal(s, rodzaj, u, v, rr) {
  const h = mieszaj32(u, v, s), los = (h & 1023) / 1023;
  if (rr + (los - .5) * .42 > .86) return -1;
  const l = (h >>> 10 & 1023) / 1023, r = rr + (l - .5) * .3;
  if (rodzaj === RODZAJ.wies) return l < .10 ? KW.park : KW.domy;
  if (l > .90) return KW.park;
  if (rodzaj === RODZAJ.miasteczko) return r < .24 ? (l < .30 ? KW.blok : KW.pierzeje) : r < .52 ? KW.pierzeje : KW.domy;
  return r < .26 ? (l < .55 ? KW.wieze : KW.blok) : r < .60 ? (l < .16 ? KW.blok : KW.pierzeje) : r < .74 ? KW.pierzeje : KW.domy;
}

/** Ulice są pogięte: miejsce w siatce kwartałów = miejsce w terenie + ugięcie. Fale mają setki metrów, więc kwartały zostają proste. */
export const UGIECIE = [[74, 1130, .9], [52, 1490, 2.3]];
function zUlic(x, y, s, out) {
  // Odwrotność ugięcia: trzy przybliżenia zostawiają mniej niż pół metra.
  let a = x, b = y;
  for (let k = 0; k < 4; k++) { const f = UGIECIE[0][0] * Math.sin(b * 2 * Math.PI / UGIECIE[0][1] + UGIECIE[0][2] + s), g = UGIECIE[1][0] * Math.sin(a * 2 * Math.PI / UGIECIE[1][1] + UGIECIE[1][2] + 2 * s); a = x - f; b = y - g; }
  out[0] = a; out[1] = b;
  // Kąt pierzei względem prostej siatki.
  out[2] = -Math.atan(UGIECIE[1][0] * 2 * Math.PI / UGIECIE[1][1] * Math.cos(a * 2 * Math.PI / UGIECIE[1][1] + UGIECIE[1][2] + 2 * s));
  return out;
}
const UL = [0, 0, 0];

/**
 * Domy jednej osady: wywołuje `dom(x, y, kąt, rodzina, los)` z miejscem w metrach od środka osady, w osiach (obwód, w głąb).
 * `rodzina` wybiera modele w obrazie.
 */
export function domyOsady(T, i, j, dom) {
  const o = (j * KOLUMN + i) * 8, r = T[o + 2]; if (!r) return;
  const s = T[o + 6] | 0, rodzaj = T[o + 5], c = Math.cos(T[o + 3]), z = Math.sin(T[o + 3]), nu = Math.ceil(r / KWARTAL[0]) + 1, nv = Math.ceil(r / KWARTAL[1]) + 1;
  for (let v = -nv; v < nv; v++) for (let u = -nu; u < nu; u++) {
    const cx = (u + .5) * KWARTAL[0], cy = (v + .5) * KWARTAL[1], rr = Math.sqrt(cx * cx + cy * cy) / r, k = kwartal(s, rodzaj, u, v, rr);
    if (k <= KW.park) continue;
    const h = mieszaj32(v, u, s + 17 | 0), los = (n) => (mieszaj32(h, n, 911) >>> 8) / 16777216;
    const postaw = (x, y, kat, rodzina, l) => { zUlic(cx + x, cy + y, s % 7, UL); dom(UL[0] * c - UL[1] * z, UL[0] * z + UL[1] * c, T[o + 3] + kat + UL[2], rodzina, l); };
    if (k === KW.wieze) { postaw(-34, 0, Math.PI / 2, 'wieza', los(1)); postaw(33, 0, 0, 'wieza', los(2)); }
    else if (k === KW.blok) postaw(0, 0, 0, 'blok', los(1));
    else if (k === KW.pierzeje) for (let a = 0; a < 4; a++) for (const b of [-1, 1]) { const l = los(a * 2 + (b > 0)); if (l < .93) postaw((a - 1.5) * 32.5, b * 31, b > 0 ? 0 : Math.PI, 'pierzeja', l); }
    else for (let a = 0; a < 3; a++) for (const b of [-1, 1]) { const l = los(a * 2 + (b > 0)); if (l < .84) postaw((a - 1) * 43 + (l - .4) * 9, b * (26 + 6 * l), (b > 0 ? 0 : Math.PI) + (l - .4) * .25, 'dom', l); }
  }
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
