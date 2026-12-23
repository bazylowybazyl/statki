// Plan ruin metropolii na zajechanej Ziemi: dzielnice z własnym kierunkiem ulic, kwartały i pola żniwne, na których
// maszyny rozbierają miasto pas po pasie. Czysty moduł: rozstawia bryły, a tablica `oknoPlanu` niesie te same liczby do
// shadera gruntu (`src/3d/ziemiaLot/miasto/planTSL.js`), więc ulica na gruncie i luka między budynkami to jedno miejsce.
//
// Współrzędne: wiersz j to pas szerokości geograficznej o boku DZIELNICA, i — numer w pasie. Metry w dzielnicy liczą się
// od jej środka: e na wschód, n na północ; (u, v) to te same metry obrócone wzdłuż ulic. Plan jest wygięty (`FALE`): dzielnice i ulice
// są proste w układzie planu, a na ziemi aleje łagodnie skręcają. Pola żniwne leżą wprost na ziemi, więc ich pasy są proste.
import { stok } from './pole.js';
import { wGryzie, zasiegGryzu } from './ziemiaGryz.js';

const TAU = Math.PI * 2;
export const DZIELNICA = 2240, ULICA = 24, ALEJA = 46, REJON = 6;
/** Pas jednej maszyny [m], jej prędkość [m/s] i odstęp głowic w szyku. */
export const POKOS = Object.freeze({ szer: 260, predkosc: 0.35, odstep: 430 });
/** Okno planu dla shadera: dzielnice wokół kamery, pola żniwne (rejony) i liczba tekseli na wpis. */
export const OKNO = Object.freeze({ bok: 48, rejony: 10, naDzielnice: 3, naPole: 3 });
/**
 * Wygięcie planu: plan = ziemia + suma A · sin(k · współrzędna + faza). Wiersz: [oś przesunięcia, oś argumentu (0 = λ, 1 = φ), A [m], obiegów
 * na kulę, faza]. Obiegów jest całkowicie wiele, więc plan domyka się na 180° długości.
 */
export const FALE = Object.freeze([[1, 0, 430, 2860, 0.4], [1, 0, 120, 7150, 2.1], [0, 1, 430, 3010, 1.3], [0, 1, 120, 7600, 4.4]]);
/**
 * Wyschnięte koryta rzek w układzie planu: co `co` metrów na północ jedno, wije się dwiema falami [A m, obiegów na kulę, faza na numer].
 * Koryto ma `pol` metrów od osi do brzegu, dalej 60 m nabrzeża bez zabudowy.
 */
export const RZEKI = Object.freeze({ co: 16800, pol: 150, brzeg: 60, fale: Object.freeze([[2300, 2210, 1.7], [620, 6900, 2.9]]) });
export const RODZAJ = Object.freeze({ PUSTO: 0, MIASTO: 1, ZAKLAD: 2 });

const gladko = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mod = (a, n) => ((a % n) + n) % n;
/** Hasz 0…1. Ten sam wzór na u32 liczy shader. */
export function los(a, b, c) {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Czy kwartał (iu, iv) jest zabudowany przy udziale `p`. Luki trzymają się po cztery kwartały. */
export const zabudowany = (iu, iv, ziarno, p) => los(iu >> 2, iv >> 2, ziarno + 7) * 0.6 + los(iu, iv, ziarno) * 0.4 < p;

const _g = {};
/**
 * Czy punkt powierzchni leży nad otworem gryzu wielkości `b` (0 = brak gryzu) albo bliżej niż `zapas` metrów od jego brzegu. `probka` nie
 * zna gryzu i podaje tam dawny ląd na 5 km, więc bez tego sprawdzenia budowla wisi w powietrzu.
 */
export function nadOtworem(noise, b, R, lon, lat, zapas = 0) {
  if (!b) return false;
  const c = Math.cos(lat);
  wGryzie(noise, b, -c * Math.cos(lon) * R, Math.sin(lat) * R, c * Math.sin(lon) * R, _g, R, 300);
  return _g.r < zasiegGryzu(b, R) + zapas && _g.r < _g.beta + zapas;
}

/** `gryz()` — bieżąca wielkość gryzu. Demo zmienia ją w biegu, wtedy trzeba zawołać `wyczysc`. */
export function planMiast(pole, gryz = () => pole.gryz || 0) {
  const { R, w, h } = pole;      // tablice pola przychodzą przy dolocie, więc czytaj je z `pole` przy użyciu
  const dzielnice = new Map(), pola = new Map();
  const ile = j => Math.max(8, Math.round(TAU * R * Math.cos((j + 0.5) * DZIELNICA / R) / DZIELNICA));
  const szer = j => TAU * R * Math.cos((j + 0.5) * DZIELNICA / R) / ile(j);
  const ileR = r => Math.max(4, Math.round(ile(r * REJON + REJON / 2) / REJON));
  /** Południowa granica pasa j w jednostkach DZIELNICA. */
  const poludnie = j => j + (los(j, 17, 31) - 0.5) * 0.46;
  const zachod = (i, j) => i + (los(mod(i, ile(j)), j, 101) - 0.5) * 0.5;
  /** Przesunięcie planu w punkcie ziemi (długość, szerokość) → [λ · R, φ · R] w metrach. */
  const fala = (lon, lat, cel) => {
    cel[0] = cel[1] = 0;
    for (const [os, arg, a, n, f] of FALE) cel[os] += a * Math.sin(n * (arg ? lat : lon) + f);
    return cel;
  };
  const pf = [0, 0];
  const naPlan = (lon, lat, cel = {}) => { fala(lon, lat, pf); cel.lon = lon + pf[0] / R; cel.lat = lat + pf[1] / R; return cel; };
  /** `blisko` — `cel` ma wynik z punktu odległego o najwyżej kwartał: wystarczą trzy kroki zamiast siedmiu. */
  const naZiemie = (lon, lat, cel = {}, blisko = false) => {
    let a = lon, b = lat;
    if (blisko) { a += cel.lon - cel.p; b += cel.lat - cel.q; }
    for (let k = blisko ? 4 : 0; k < 7; k++) { fala(a, b, pf); a = lon - pf[0] / R; b = lat - pf[1] / R; }
    cel.lon = a; cel.lat = b; cel.p = lon; cel.q = lat;
    return cel;
  };
  /** Odległość punktu planu od osi najbliższego koryta [m]. */
  const odRzeki = (lonP, latP) => {
    const y = latP * R, m0 = Math.round(y / RZEKI.co);
    let d = Infinity;
    for (let m = m0 - 1; m <= m0 + 1; m++) { let s = m * RZEKI.co; for (const [a, n, f] of RZEKI.fale) s += a * Math.sin(n * lonP + m * f); d = Math.min(d, Math.abs(y - s)); }
    return d;
  };
  /** Zniszczenie okolicy 0…1: całe dzielnice zrównane z ziemią, w kępach co kilka kilometrów. */
  const zrownane = (lon, lat) => gladko(0.2, 0.52, kierunek(lon, lat, 7300, 2, 0, 1) + 0.3 * kierunek(lon, lat, 1900, 0, 2, 1));
  /** Dzielnica pod punktem ziemi. */
  const zPunktu = (lonZ, latZ) => {
    const { lon, lat } = naPlan(lonZ, latZ);
    const y = lat * R / DZIELNICA;
    let j = Math.floor(y);
    if (y < poludnie(j)) j--; else if (y >= poludnie(j + 1)) j++;
    const x = lon / TAU * ile(j);
    let i = Math.floor(x);
    if (x < zachod(i, j)) i--; else if (x >= zachod(i + 1, j)) i++;
    return { i: mod(i, ile(j)), j };
  };

  /** Udział ruin i odkrywek z siatki danych (te same bajty co barwa mapy z orbity). */
  function siatka(lon, lat, s) {
    const x = mod(lon / TAU, 1) * w - 0.5, y = (lat / Math.PI + 0.5) * h - 0.5;
    const i = Math.floor(x), j = Math.min(h - 2, Math.max(0, Math.floor(y))), a = x - i, b = y - j;
    s.miasto = s.zaklad = 0;
    for (let k = 0; k < 4; k++) {
      const v = pole.zabudowa[(j + (k >> 1)) * w + mod(i + (k & 1), w)], q = (k & 1 ? a : 1 - a) * (k >> 1 ? b : 1 - b);
      if (v < 128) s.miasto += q * v / 127; else s.zaklad += q * (v - 127) / 128;
    }
    return s;
  }
  const kierunek = (lon, lat, l, a, b, c) => {
    const cb = Math.cos(lat), p = [-cb * Math.cos(lon) * R / l, Math.sin(lat) * R / l, cb * Math.sin(lon) * R / l];
    return stok(pole.noise, p[a], p[b], p[c]);
  };
  /** Śródmieście 0…1: kępy wież co kilkanaście kilometrów. */
  const srodmiescie = (lon, lat, miasto) => gladko(0.05, 0.62, kierunek(lon, lat, 14000, 0, 1, 2) + 0.35 * kierunek(lon, lat, 3700, 1, 2, 0)) * gladko(0.35, 0.95, miasto);

  function dzielnica(i, j) {
    const n = ile(j), k = mod(i, n), klucz = j + ':' + k;
    let d = dzielnice.get(klucz);
    if (d) return d;
    const x0 = zachod(k, j), x1 = zachod(k + 1, j), y0 = poludnie(j), y1 = poludnie(j + 1), sz = szer(j);
    // lon, lat: środek na ziemi; lonP, latP: w planie.
    const lonP = (x0 + x1) / 2 / n * TAU, latP = (y0 + y1) / 2 * DZIELNICA / R, { lon, lat } = naZiemie(lonP, latP), s = siatka(lon, lat, {});
    const dziel = kierunek(lon, lat, 3700, 1, 2, 0), sr = srodmiescie(lon, lat, s.miasto), q = los(k, j, 3);
    let rodzaj = s.miasto > 0.05 ? RODZAJ.MIASTO : RODZAJ.PUSTO;
    // Zakład stały: przy odkrywkach i na przemysłowych obrzeżach.
    if (s.zaklad > 0.12 ? q < 0.3 * s.zaklad + 0.06 : s.miasto > 0.25 && dziel < -0.3 && q < 0.22) rodzaj = RODZAJ.ZAKLAD;
    // Kierunek ulic: co trzecia dzielnica wzdłuż południka, reszta odchylona o wielokrotność ósmej części kąta prostego.
    const kat = los(k, j, 5) < 0.34 ? 0 : (Math.floor(los(k, j, 6) * 7) - 3) * Math.PI / 16 + (los(k, j, 8) - 0.5) * 0.09;
    d = { i: k, j, klucz, lon, lat, lonP, latP, he: (x1 - x0) * sz / 2, hn: (y1 - y0) * DZIELNICA / 2, x0, xc: (x0 + x1) / 2, sz, n, rodzaj, srodmiescie: sr,
      miasto: s.miasto, c: Math.cos(kat), s: Math.sin(kat), kat, bu: sr > 0.4 ? 136 + 12 * los(k, j, 9) : 142 + 24 * los(k, j, 9),
      bv: sr > 0.4 ? 134 + 10 * los(k, j, 10) : 112 + 16 * los(k, j, 10), ziarno: Math.floor(los(k, j, 11) * 60000),
      p: gladko(0.04, 0.42, s.miasto * (0.85 + 0.6 * dziel)) * 0.98 };
    if (rodzaj === RODZAJ.ZAKLAD && s.miasto <= 0.05) d.p = 0;
    if ((d.p > 0 || rodzaj !== RODZAJ.PUSTO) && nadOtworem(pole.noise, gryz(), R, lon, lat, Math.sqrt(d.he * d.he + d.hn * d.hn) + 300)) { d.rodzaj = RODZAJ.PUSTO; d.p = 0; }
    dzielnice.set(klucz, d);
    if (dzielnice.size > 9000) dzielnice.delete(dzielnice.keys().next().value);
    return d;
  }
  /** Prostokąt o połowach (a, b) wzdłuż ulic, środek (u, v): czy mieści się między alejami dzielnicy. */
  function miesci(d, u, v, a, b, zapas = ALEJA / 2) {
    const e = u * d.c - v * d.s, n = u * d.s + v * d.c, ac = Math.abs(d.c), as = Math.abs(d.s);
    return Math.abs(e) + ac * a + as * b <= d.he - zapas && Math.abs(n) + as * a + ac * b <= d.hn - zapas;
  }

  /**
   * Pole żniwne rejonu (ri, rj) albo null: prostokąt `dl` × `pasow` · POKOS.szer obrócony o `kat`. Pasy od 0 do k0 − 1 są
   * skoszone, na następnych pracują maszyny. s biegnie wzdłuż pasa od jego początku, t w poprzek.
   */
  function poleZniwne(ri, rj) {
    const n = ileR(rj), k = mod(ri, n), klucz = rj + ':' + k;
    if (pola.has(klucz)) return pola.get(klucz);
    let wynik = null;
    if (los(k, rj, 41) < 0.82) {
      const lon = (k + 0.5 + (los(k, rj, 42) - 0.5) * 0.2) / n * TAU, lat = (rj + 0.5 + (los(k, rj, 43) - 0.5) * 0.2) * REJON * DZIELNICA / R;
      if (siatka(lon, lat, {}).miasto > 0.5) {
        const kat = los(k, rj, 44) * TAU, pasow = 8 + Math.floor(los(k, rj, 45) * 6), dl = 5400 + 1800 * los(k, rj, 46);
        const maszyn = 2 + Math.floor(los(k, rj, 47) * 2);
        wynik = { ri: k, rj, klucz, lon, lat, cb: Math.cos(lat), kat, c: Math.cos(kat), s: Math.sin(kat), dl, pasow, maszyn,
          k0: 1 + Math.floor(los(k, rj, 48) * (pasow - maszyn - 1)), start: dl * (0.34 + 0.3 * los(k, rj, 49)), ziarno: Math.floor(los(k, rj, 50) * 60000) };
        if (nadOtworem(pole.noise, gryz(), R, lon, lat, Math.sqrt(dl * dl + (pasow * POKOS.szer) ** 2) / 2 + 1500)) wynik = null;
      }
    }
    pola.set(klucz, wynik);
    return wynik;
  }
  const rejon = (lon, lat) => { const rj = Math.floor(lat * R / DZIELNICA / REJON); return { ri: mod(Math.floor(lon / TAU * ileR(rj)), ileR(rj)), rj }; };
  /** Czoło maszyny m (0 = pierwszy czynny pas) w chwili `czas` [s]. */
  const czolo = (f, m, czas) => Math.min(f.dl, f.start - m * POKOS.odstep + POKOS.predkosc * czas);
  /** Punkt w układzie pola → [s, t]. */
  function naPolu(f, lon, lat, cel = [0, 0]) {
    let dl = lon - f.lon; dl -= TAU * Math.round(dl / TAU);
    const e = dl * R * f.cb, n = (lat - f.lat) * R;
    cel[0] = e * f.c + n * f.s + f.dl / 2; cel[1] = -e * f.s + n * f.c + f.pasow * POKOS.szer / 2;
    return cel;
  }
  /** Odwrotnie: [s, t] → długość i szerokość. */
  function zPola(f, s, t, cel = {}) {
    const a = s - f.dl / 2, b = t - f.pasow * POKOS.szer / 2, e = a * f.c - b * f.s, n = a * f.s + b * f.c;
    cel.lon = f.lon + e / (R * f.cb); cel.lat = f.lat + n / R;
    return cel;
  }
  function skoszone(f, s, t, czas) {
    if (s < 0 || s > f.dl || t < 0) return false;
    const k = Math.floor(t / POKOS.szer);
    return k < f.k0 || (k < f.k0 + f.maszyn && s < czolo(f, k - f.k0, czas));
  }

  /**
   * Tablica RGBA32F dla shadera wokół kotwicy (lon0, lat0), wiersz = pas dzielnic, potem pasy rejonów. Metry liczą się od kotwicy:
   * λ · R na równiku i φ · R. Pierwszy teksel wiersza to jego własne liczby. Zwraca { szer, wys }.
   */
  function oknoPlanu(lonZ, latZ, cel) {
    const kotP = naPlan(lonZ, latZ);
    let lon0 = kotP.lon, lat0 = kotP.lat;
    const { bok, rejony, naDzielnice: nd, naPole: np } = OKNO, W = 1 + bok * nd, j0 = Math.floor(lat0 * R / DZIELNICA) - bok / 2;
    for (let y = 0; y < bok; y++) {
      const j = j0 + y, n = ile(j), x = lon0 / TAU * n, i0 = Math.floor(x) - bok / 2;
      let o = y * W * 4;
      // Numer w pasie = λm · [0] + [1]; [2]: południowa granica pasa względem kotwicy [m].
      cel[o] = n / (TAU * R); cel[o + 1] = x - i0; cel[o + 2] = poludnie(j) * DZIELNICA - lat0 * R; cel[o + 3] = szer(j);
      for (let k = 0; k < bok; k++) {
        const i = i0 + k, d = dzielnica(i, j), przes = i - d.i;
        o = (y * W + 1 + k * nd) * 4;
        cel[o] = d.x0 + przes - i0; cel[o + 1] = d.xc + przes - i0; cel[o + 2] = (d.latP - lat0) * R; cel[o + 3] = d.p;
        cel[o + 4] = d.he; cel[o + 5] = d.hn; cel[o + 6] = d.c; cel[o + 7] = d.s;
        cel[o + 8] = d.bu; cel[o + 9] = d.bv; cel[o + 10] = d.rodzaj + 0.5 * Math.min(0.98, d.srodmiescie); cel[o + 11] = d.ziarno;
      }
    }
    lon0 = lonZ; lat0 = latZ;                // pola żniwne liczą się na ziemi, bez wygięcia
    const r0 = Math.floor(lat0 * R / DZIELNICA / REJON) - rejony / 2;
    for (let y = 0; y < rejony; y++) {
      const r = r0 + y, n = ileR(r), x = lon0 / TAU * n, i0 = Math.floor(x) - rejony / 2;
      let o = (bok + y) * W * 4;
      cel[o] = n / (TAU * R); cel[o + 1] = x - i0; cel[o + 2] = r * REJON * DZIELNICA - lat0 * R; cel[o + 3] = 0;
      for (let k = 0; k < rejony; k++) {
        const f = poleZniwne(i0 + k, r);
        o = ((bok + y) * W + 1 + k * np) * 4;
        if (!f) { cel.fill(0, o, o + 4 * np); continue; }
        let dl = f.lon - lon0; dl -= TAU * Math.round(dl / TAU);
        cel[o] = dl * R; cel[o + 1] = (f.lat - lat0) * R; cel[o + 2] = f.cb; cel[o + 3] = f.dl;
        cel[o + 4] = f.c; cel[o + 5] = f.s; cel[o + 6] = f.pasow; cel[o + 7] = f.ziarno;
        cel[o + 8] = f.k0; cel[o + 9] = f.maszyn; cel[o + 10] = f.start; cel[o + 11] = 1;
      }
    }
  }
  return { R, ile, szer, naPlan, naZiemie, odRzeki, zrownane, zPunktu, dzielnica, miesci, siatka, srodmiescie, poleZniwne, rejon, ileR, czolo, naPolu, zPola, skoszone, oknoPlanu,
    wymiarOkna: { szer: 1 + OKNO.bok * OKNO.naDzielnice, wys: OKNO.bok + OKNO.rejony }, wyczysc() { dzielnice.clear(); pola.clear(); } };
}
