// PALMA NOVA, LOT PRZY WODZIE I W ZAPADLISKU (czyste, liczy to worker fizyki). Pole antygrawitacyjne miasta trzyma okręt nad lustrem,
// gruntem i półkami oraz z dala od murów Zapadliska: im bliżej, tym mniejsza dozwolona prędkość zbliżania, więc okręt zwalnia, zamiast
// uderzać. Mały statek (jacht, prom) siada na wodzie. Budowle zna z pola odległości `bryly.bin` (`scripts/miasto-b-bryly.mjs`, oczko 64 m):
// kadłub to rząd kul, więc okręt mieści się w obręczy Koła i między wieżami, ale przez nie nie przelatuje. Rzeczy ruchomych pole nie zna.
//
// Z KOLIZJAMI W RINGU (`src/okrety-szkielet/ring/`, reguła `kolizje-ringu`) mury, półki, grunt i budowle są twarde jak w reszcie ringu, a tutaj zostaje
// sama PODUSZKA NAD WODĄ (`tylkoWoda`): jacht siada na lustrze, duży okręt wisi 60 m nad nim. Dwa pola na jednej ścianie dawałyby raz miękkie
// hamowanie, raz zderzenie. Resztę liczy ten plik tylko przy wyłączonych kolizjach (F2 „Kolizje w ringu”) i pójdzie z nią, gdy przełącznik zniknie.
import { utworzUkladB, X0 } from './uklad.js';

/** Prześwity [m] nad lustrem i nad gruntem oraz odstęp od muru; hamowanie [m/s²] w pionie i przed murem; najszybsze wypychanie [m/s]; krok próbki nachylenia [m]; odstęp
 *  kul kadłuba od budowli (mały statek podchodzi do pomostu bliżej, niż sięga oczko pola); największa zmiana prędkości
 *  w kroku fizyki [m/s]. */
export const LOT_B = Object.freeze({ maly: 700, woda: 60, wodaMaly: -6, grunt: 40, gruntMaly: 6, mur: 50, murMaly: 15, pion: 90, bok: 250, wypycha: 45, sztywnosc: 1.5, gleboko: 400, probka: 45, bryla: 30, brylaMaly: -45, naKrok: 13 });
const DNO_KANALU = -2175, KRAWEDZ_KANALU = -620;
/** Kule kadłuba dla budowli: miejsca w ułamkach obrysu (wzdłuż, w poprzek); promień z wysokości i połowy szerokości. */
const KULE = Object.freeze([-.82, 0, -.45, -.5, -.45, .5, -.08, -.5, -.08, .5, .3, -.45, .3, .45, .62, 0, .9, 0]);

/** Rozpakowane bajty `bryly.bin` → { od, n, oczko, krok, odcisk, dane: Uint8Array } — metry / krok do najbliższej ściany. */
export function odczytajBryly(bajty) {
  const k = bajty.indexOf(10), o = JSON.parse(new TextDecoder().decode(bajty.subarray(0, k))), d = bajty.slice(k + 1), [nx, ny, nz] = o.n;
  if (d.length !== nx * ny * nz) throw new RangeError('bryly.bin: zły rozmiar');
  for (let i = 1; i < d.length; i++) if (i % nx) d[i] = d[i] + d[i - 1] & 255;
  return { ...o, dane: d };
}

/** Punkty kadłuba w ułamkach obrysu (−1 … 1): spód z węższym dziobem i rufą, burty i dziób w połowie wysokości. */
const PUNKTY = Object.freeze([-.95, 0, -1, -.6, -.8, -1, -.6, .8, -1, 0, -.9, -1, 0, 0, -1, 0, .9, -1, .6, -.75, -1, .6, .75, -1, .95, 0, -1, -1, 0, 0, 1, 0, 0, 0, -1, 0, 0, 1, 0, .7, -.7, 0, .7, .7, 0, -.7, -.8, 0, -.7, .8, 0]);

export class LotMiasta {
  /** `D` — { orbita: { r, kat, krok, obwod, liczba }, dane, mapy, srodek: { x, y } środek ringu w układzie fizyki, bryly? }. */
  constructor({ orbita, dane, mapy, srodek, bryly = null }) {
    this.U = utworzUkladB({ orbita, dane, mapy }); this.S = srodek; this.bryly = bryly;
    this.stan = { wPoblizu: false, dotyka: false, przeswit: Infinity, woda: false };
    this._p = { x: 0, y: 0, z: 0, g: 0, h: 0 };
  }

  /** Czy punkt fizyki leży przy mieście: tu nie działa zwykła granica wysokości lotu. */
  wPoblizu(pos) {
    const p = this.U.naPlan(pos.x - this.S.x, pos.y - this.S.y, pos.z, this._p), [a, b] = this.U.dane.x;
    return p.x > a - 1500 && p.x < b + 1500 && p.g > -4200 && p.g < this.U.dane.gKonca && p.h < 4600 && p.h > -2700;
  }

  /**
   * Ogranicza prędkość ciała okrętu przed krokiem silnika. `rama` — { R, pos, sh } modelu, `obrys` — pudło kadłuba, `v` — wektor
   * prędkości ciała (zmieniany), `tylkoWoda` — ściany ringu liczy już fizyka. Zwraca true, gdy pole działało.
   */
  krok(rama, obrys, v, pos, tylkoWoda = false) {
    const st = this.stan; st.dotyka = false; st.przeswit = Infinity; st.woda = false;
    if (!(st.wPoblizu = this.wPoblizu(pos))) return false;
    const { U, S } = this, { R, pos: O, sh } = rama, Z = U.dane.zapadlisko, P = Z.pietra, W = U.woda, maly = obrys.x1 - obrys.x0 < LOT_B.maly, mur = maly ? LOT_B.murMaly : LOT_B.mur;
    const cx = (obrys.x0 + obrys.x1) / 2, cy = (obrys.y0 + obrys.y1) / 2, cz = (obrys.z0 + obrys.z1) / 2, hx = obrys.x1 - cx, hy = obrys.y1 - cy, hz = obrys.z1 - cz, p = this._p;
    const v0x = v.x, v0y = v.y, v0z = v.z;
    let dzialalo = false;
    for (let i = 0; i < PUNKTY.length; i += 3) {
      const a = cx + PUNKTY[i] * hx + sh[0], b = cy + PUNKTY[i + 1] * hy + sh[1], c = cz + PUNKTY[i + 2] * hz + sh[2];
      U.naPlan(O[0] + R[0] * a + R[1] * b + R[2] * c - S.x, O[1] + R[3] * a + R[4] * b + R[5] * c - S.y, O[2] + R[6] * a + R[7] * b + R[8] * c, p);
      const { x, g, h } = p, q = U.promienZapadu(x, g), wUjsciu = q < 1;
      // najbliższy mur Zapadliska na tej wysokości: pierwsza półka od środka, która sięga wyżej niż punkt
      if (!tylkoWoda && h < U.dane.bulwar && q < 1.3 && g > KRAWEDZ_KANALU) {
        let mq = 1;
        for (let k = P.length - 1; k > 0; k--) if (P[k - 1][1] > h) { mq = P[k][0]; break; }
        const dx = (x - Z.x) / (Z.a * Z.a), dg = Math.max(g - Z.g, 0) / (Z.b * Z.b), grad = Math.sqrt(dx * dx + dg * dg);
        const odstep = grad > 1e-9 ? (mq - q) * q / grad : 1e4;
        if (odstep > -LOT_B.gleboko && grad > 1e-9 && this._ogranicz(v, x, -dx / grad, -dg / grad, 0, odstep - mur, LOT_B.bok)) dzialalo = true;
        if (odstep < 0) continue;      // punkt w murze wypycha w bok, nie na półkę nad nim
      }
      let grunt, woda = false;
      if (wUjsciu) { grunt = U.grunt(x, g); woda = grunt === U.dane.lustroDna; }
      else if (g < 0) grunt = g < KRAWEDZ_KANALU ? DNO_KANALU : -1e9;
      else if (W.wObszarze(x, g)) { grunt = U.grunt(x, g); woda = W.poziom(x, g) !== null; }
      else continue;
      if (tylkoWoda && !woda) continue;
      const zapas = woda ? (maly ? LOT_B.wodaMaly : LOT_B.woda) : maly ? LOT_B.gruntMaly : LOT_B.grunt, od = h - grunt;
      if (od < st.przeswit) { st.przeswit = od; st.woda = woda; }
      if (od < -LOT_B.gleboko) continue;
      // Nad stokiem i nad progiem palmy odpycha normalna gruntu: samo podnoszenie nie nadąża za okrętem, który leci w zbocze.
      let nx = 0, ng = 0, nh = 1;
      if (!woda && !wUjsciu && g > 60 && od < 900) { const K = LOT_B.probka; nx = (U.grunt(x - K, g) - U.grunt(x + K, g)) / (2 * K); ng = (U.grunt(x, g - K) - U.grunt(x, g + K)) / (2 * K); nh = 1 / Math.sqrt(1 + nx * nx + ng * ng); nx *= nh; ng *= nh; }
      if (this._ogranicz(v, x, nx, ng, nh, od * nh - zapas, LOT_B.pion)) dzialalo = true;
    }
    if (this.bryly !== null && !tylkoWoda) {
      const ro = Math.max(hz, hy / 2), odstep = ro + (maly ? LOT_B.brylaMaly : LOT_B.bryla);
      for (let i = 0; i < KULE.length; i += 2) {
        const a = cx + KULE[i] * hx + sh[0], b = cy + KULE[i + 1] * hy + sh[1], c = cz + sh[2];
        U.naPlan(O[0] + R[0] * a + R[1] * b + R[2] * c - S.x, O[1] + R[3] * a + R[4] * b + R[5] * c - S.y, O[2] + R[6] * a + R[7] * b + R[8] * c, p);
        const { x, g, h } = p, d = this.doBryly(x, g, h);
        if (d > 1000) continue;
        const K = this.bryly.oczko, nx = this.doBryly(x + K, g, h) - this.doBryly(x - K, g, h), ng = this.doBryly(x, g + K, h) - this.doBryly(x, g - K, h), nh = this.doBryly(x, g, h + K) - this.doBryly(x, g, h - K), l = Math.sqrt(nx * nx + ng * ng + nh * nh);
        if (l > 1 && this._ogranicz(v, x, nx / l, ng / l, nh / l, d - odstep, LOT_B.bok)) dzialalo = true;
      }
    }
    // Bliższa przeszkoda potrafi wyskoczyć zza dalszej: okręt wtedy hamuje mocno, ale nie staje w jednym kroku.
    if (dzialalo) { const ax = v.x - v0x, ay = v.y - v0y, az = v.z - v0z, l = Math.sqrt(ax * ax + ay * ay + az * az); if (l > LOT_B.naKrok) { const f = LOT_B.naKrok / l; v.x = v0x + ax * f; v.y = v0y + ay * f; v.z = v0z + az * f; } }
    return (st.dotyka = dzialalo);
  }

  /** Metry od punktu planu do najbliższej budowli (trójliniowo z oczek 64 m, najwyżej ok. 1020); poza polem dużo. */
  doBryly(x, g, h) {
    const { od, n, oczko, krok, dane: B } = this.bryly, a = (x - od[0]) / oczko, b = (g - od[1]) / oczko, c = (h - od[2]) / oczko;
    if (!(a >= 0 && b >= 0 && c >= 0 && a < n[0] - 1 && b < n[1] - 1 && c < n[2] - 1)) return 1e4;
    const i = a | 0, j = b | 0, k = c | 0, u = a - i, v = b - j, w = c - k, sy = n[0], sz = n[0] * n[1], q = i + sy * j + sz * k;
    const d = (B[q] * (1 - u) + B[q + 1] * u) * (1 - v) + (B[q + sy] * (1 - u) + B[q + sy + 1] * u) * v, e = (B[q + sz] * (1 - u) + B[q + sz + 1] * u) * (1 - v) + (B[q + sz + sy] * (1 - u) + B[q + sz + sy + 1] * u) * v;
    return (d * (1 - w) + e * w) * krok;
  }

  /** `n` — kierunek od przeszkody w planie (x, g, h), `od` — metry ponad wymagany odstęp. Zmienia tylko składową ku przeszkodzie. */
  _ogranicz(v, x, nx, ng, nh, od, hamowanie) {
    const U = this.U, a = U.kat0 - (x - X0) / U.r, c = Math.cos(a), s = Math.sin(a);
    // plan → scena: lot (sin a, −cos a), w głąb (−cos a, −sin a)
    const wx = nx * s - ng * c, wy = -nx * c - ng * s, vn = v.x * wx + v.y * wy + v.z * nh;
    const wolno = od > 0 ? -Math.sqrt(2 * hamowanie * od) : Math.min(LOT_B.wypycha, -od * LOT_B.sztywnosc);
    if (vn >= wolno) return false;
    const d = wolno - vn; v.x += wx * d; v.y += wy * d; v.z += nh * d;
    return true;
  }
}

/** Rozkaz `miastoB` i lustro strony: dane układu → pole miasta w scenie; null — ring bez miasta. */
export function ustawMiastoSceny(sc, D) { return (sc.miastoB = D ? new LotMiasta(D) : null) !== null; }
/** Dane dla workera z układu strony; `u` — przeliczenie fizyka ↔ scena, `bryly` — wynik `odczytajBryly`. */
export const daneLotu = (uklad, srodek, u, bryly = null) => { const { r, kat, krok, obwod, liczba } = uklad.orbita; return { orbita: { r, kat, krok, obwod, liczba }, dane: uklad.dane, mapy: uklad.mapy, srodek: { x: srodek.x - u.X, y: srodek.y - u.Y }, bryly }; };
