// NOWA GRA — POCISKI A WODA PLANETY (moduł czysty: bez three, DOM i okna; worker fizyki, woła go `walka.js`).
//
// Lustro morza, jeziora albo rzeki przecina odcinek kroku pocisku → pocisk znika, zdarzenie `ZD_WODA` (obraz: `src/3d/plusk/`).
// Wysokość gruntu i wody z tego samego próbnika co lot i lądowanie (`teren`, `czyWoda`), bez fal (te są tylko w obrazie).
//
// KOSZT: próbka terenu to kilkanaście oktaw szumu, więc pocisk nie pyta o nią co krok. Po każdym pytaniu dostaje chwilę
// następnego: prześwit podzielony przez najszybsze możliwe zbliżanie (opadanie + grunt wznoszący się `STROMO` metra na metr
// drogi w poziomie). Daleko od planety wystarcza odległość od kuli. Bez planety w scenie `walka.js` nie woła niczego.
//
// AGENT: SUCHY LĄD — ta sama droga go znajduje (`odcinek`: przecięcie z `mokro === false`), ale trafienie w ląd czeka na osobną
// decyzję: pocisk leci dalej pod powierzchnią jak dotąd i dopóki nie wyjdzie nad grunt, wody pod spodem nie trafia.
import { geografia, szczyt } from '../../game/planeta21/uklad.js';
import { teren } from '../../game/planeta21/teren.js';
import { czyWoda } from '../przyziemienie.js';
import { DT } from '../stale.js';

/** Rekord trafienia w wodę: punkt 3 (świat), kierunek lotu 3, prędkość, broń, rodzaj (`RODZAJ`), strzelec, siła 0…1, poziom lustra [m]. */
export const ZD_WODA = 12;

const STROMO = 1.2;        // wznoszenie terenu [m/m], którego rzadkie pytania nie przeoczą
const NAJDALEJ = 0.25;     // [s] najdłuższa przerwa nad planetą (rakieta skręca i przyspiesza)
const POD = 0.12;          // [s] przerwa pod powierzchnią
const geo = {}, G = {};

/** Prześwit [m] punktu świata nad gruntem albo wodą; `G` — próbka terenu tego miejsca. */
function przeswit(p, x, y, z) {
  const r = geografia(x - p.k.x, y - p.k.y, z, geo);
  return r - p.k.R - teren(p.pole, geo.lon, geo.lat, G).h;
}

export class WodaPlanety {
  constructor(maks) {
    // wiek pocisku, od którego znów pytamy o teren; ujemny — ostatnio był pod powierzchnią; 0 — jeszcze nie pytany
    this.kiedy = new Float32Array(maks);
    this.pytania = 0;      // próbki terenu od startu (testy, pomiar)
    this.poziom = 0;       // lustro ostatniego trafienia [m nad poziomem morza]
  }

  /** Pula pocisków zwarta: ostatni (j) wchodzi na miejsce usuniętego (i). */
  przenies(i, j) { this.kiedy[i] = this.kiedy[j]; this.kiedy[j] = 0; }

  /**
   * Odcinek S = [x0, y0, z0, x1, y1, z1] pocisku i w wieku `wiek` (początek kroku). Lustro wody przecięte z góry → S[3…5] =
   * punkt na wodzie, true. `zapas` [m/s] — o tyle prędkość może jeszcze urosnąć (rakieta).
   */
  odcinek(p, i, wiek, S, zapas) {
    const k = p.k, x = S[3] - k.x, y = S[4] - k.y, z = S[5];
    const r = Math.sqrt(x * x + y * y + z * z), h = r - k.R, gora = szczyt(k);
    const vx = (S[3] - S[0]) / DT, vy = (S[4] - S[1]) / DT, vz = (S[5] - S[2]) / DT;
    const v = Math.sqrt(vx * vx + vy * vy + vz * vz) + zapas;
    if (h > gora) {
      const daleko = 0.9 * (h - gora) / Math.max(1, v);
      this.kiedy[i] = wiek + DT + (h > 120000 ? daleko : Math.min(daleko, 4 * NAJDALEJ));
      return false;
    }
    this.pytania++;
    const d1 = przeswit(p, S[3], S[4], S[5]);
    if (d1 > 0) {
      const pion = (vx * x + vy * y + vz * z) / r, wzdluz = Math.sqrt(Math.max(0, v * v - pion * pion));
      const zblizanie = Math.max(1, zapas - pion + STROMO * wzdluz);
      this.kiedy[i] = wiek + DT + Math.min(NAJDALEJ, Math.max(0, 0.9 * d1 / zblizanie - DT));
      return false;
    }
    const bylPod = this.kiedy[i] < 0;
    this.kiedy[i] = -(wiek + DT + POD);
    if (bylPod) return false;
    this.pytania++;
    const d0 = przeswit(p, S[0], S[1], S[2]);
    if (!(d0 > 0)) return false;
    // Rzadkie pytania mogą nie zauważyć skarpy, ale początek kroku pod wodą nie da rozbryzgu.
    const x1 = S[3], y1 = S[4], z1 = S[5];
    if (this._przeciecie(p, S, d0, d1)) return true;
    S[3] = x1; S[4] = y1; S[5] = z1;
    return false;
  }

  /** Miejsce przecięcia powierzchni między końcami o prześwitach d0 > 0 ≥ d1 → S[3…5]; true — jest tam woda. */
  _przeciecie(p, S, d0, d1) {
    let a = 0, b = 1, u = 0;
    const x = S[0], y = S[1], z = S[2], dx = S[3] - x, dy = S[4] - y, dz = S[5] - z;
    for (let n = 0; n < 6; n++) {
      u = a + (b - a) * Math.min(0.95, Math.max(0.05, d0 / (d0 - d1)));
      this.pytania++;
      const d = przeswit(p, x + dx * u, y + dy * u, z + dz * u);
      if (d > 0) { a = u; d0 = d; } else { b = u; d1 = d; }
      if (Math.abs(d) < 0.05) break;
    }
    this.poziom = G.h;
    S[3] = x + dx * u; S[4] = y + dy * u; S[5] = z + dz * u;
    return czyWoda(G);
  }

  /** Wiązka natychmiastowa (S jak wyżej, dowolna długość): true — pierwsza powierzchnia na drodze to woda, S[3…5] na niej. */
  promien(p, S) { return this.powierzchnia(p, S) && czyWoda(G); }

  /** Pierwsza powierzchnia (ląd albo woda) na odcinku S: kroki po prześwicie. S[3…5] = punkt; celownik strony pyta tą samą drogą. */
  powierzchnia(p, S) {
    const k = p.k, dx = S[3] - S[0], dy = S[4] - S[1], dz = S[5] - S[2], dl = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!(dl > 1)) return false;
    // najbliższy planety punkt odcinka jest nad najwyższą górą — bez pytania o teren
    const ox = S[0] - k.x, oy = S[1] - k.y, oz = S[2], gora = k.R + szczyt(k);
    const n = Math.min(1, Math.max(0, -(ox * dx + oy * dy + oz * dz) / (dl * dl)));
    if ((ox + dx * n) ** 2 + (oy + dy * n) ** 2 + (oz + dz * n) ** 2 > gora * gora) return false;
    let t = 0, d0 = 0;
    for (let i = 0; i < 64; i++) {
      const x = S[0] + dx * t, y = S[1] + dy * t, z = S[2] + dz * t;
      this.pytania++;
      const d = przeswit(p, x, y, z);
      if (d <= 0) {
        if (i === 0) return false;
        const u = Math.max(0, t - this._krok);
        S[0] += dx * u; S[1] += dy * u; S[2] += dz * u; S[3] = x; S[4] = y; S[5] = z;
        this._przeciecie(p, S, d0, d);
        return true;
      }
      if (t >= 1) return false;
      d0 = d;
      this._krok = Math.min(1 - t, Math.max(6, 0.6 * d, 0.004 * t * dl) / dl);
      t += this._krok;
    }
    return false;
  }

  /** Woda pod punktem S[3…5] nie dalej niż `zasieg` [m]: S[3…5] schodzi na lustro, zwraca prześwit; −1 — ląd albo za wysoko. */
  podPunktem(p, S, zasieg) {
    const x = S[3] - p.k.x, y = S[4] - p.k.y, z = S[5], r = Math.sqrt(x * x + y * y + z * z);
    if (r - p.k.R > szczyt(p.k) + zasieg) return -1;
    this.pytania++;
    const d = przeswit(p, S[3], S[4], S[5]);
    if (d < 0 || d > zasieg || !czyWoda(G)) return -1;
    this.poziom = G.h;
    S[3] -= x / r * d; S[4] -= y / r * d; S[5] -= z / r * d;
    return d;
  }
}
