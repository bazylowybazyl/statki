// KAMERA NA OBWODZIE TORU (moduł czysty). Na zwykłym torze prowadzi ją rig ringu z pionem świata (`kadrToru.js`). Na obwodzie szyna kładzie się na
// burtę, więc kadr liczy się w RAMIE TORU: to samo ramię za rufą i to samo wzniesienie, tylko „góra” kamery to góra toru w połowie drogi
// między okiem a okrętem. Okręt stoi w kadrze nieruchomo, a planeta przechodzi nad głowę. Oko nie wychodzi poza skrajnię, bo skrajnia
// kładzie się razem z nim.
//
// Rig liczy się dalej (kółko, wygładzanie), a ten moduł nadpisuje jego pozę z wagą, która narasta na pierwszych kilometrach obwodu i gaśnie w czasie po
// puszczeniu okrętu. Na obu końcach oba kadry są takie same, więc przejścia nie widać.
import { MOST_POWROTU, S_OBWODU, S_POWROTU, naObwodzie, naPowrocie, nrDrogi } from '../../game/tor21/trasa21.js';

export const KADR_OBWODU = Object.freeze({ wejscie: 9000, zejscie: 1.6, wlot: 12000, wolna: .6, opoznienie: 11000 });      // [m] narastanie, [s] zanik po puszczeniu, [m] za końcem drogi kadr zostaje niski aż do Bramy, [s] przejście do wolnej kamery i z powrotem, [m] o tyle za okrętem kamera się przechyla: okręt kładzie się pierwszy i przechył widać
/** Zejście z pasa powrotnego do portu (sieć): most się kładzie, więc kadr obwodu prowadzi do jego końca i na następnych metrach oddaje kamerę kadrowi toru [m za mostem, na jakiej drodze]. */
const ZA_MOSTEM = Object.freeze([1500, 9000]);
/** Na drodze z miasta B ten sam kadr prowadzi już od końca tunelu [m przed mostem]: tam jest jeszcze identyczny z kadrem toru, a most zastaje go gotowym. */
const PRZED_MOSTEM = 14000;

const DEG = Math.PI / 180, gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export function utworzKadrObwodu() { return { waga: 0, wolna: 0, u: 0, jest: false, lad: false, poObwodzie: false, F: [1, 0, 0], L: [0, 1, 0], G: [0, 0, 1], P: { x: 0, y: 0, z: 0, kurs: 0, kat: 0, przechyl: 0 }, S: { x: 0, y: 0, z: 0, kurs: 0, kat: 0, przechyl: 0 } }; }

/** Osie pozy z trasy: przód, lewo i góra, położone razem z torem. */
export function osiePozy(p, F, L, G) {
  const c = Math.cos(p.kurs), s = Math.sin(p.kurs), ck = Math.cos(p.kat), sk = Math.sin(p.kat), cr = Math.cos(p.przechyl || 0), sr = Math.sin(p.przechyl || 0), gx = -c * sk, gy = -s * sk;
  F[0] = c * ck; F[1] = s * ck; F[2] = sk; L[0] = -s * cr + gx * sr; L[1] = c * cr + gy * sr; L[2] = ck * sr; G[0] = gx * cr + s * sr; G[1] = gy * cr - c * sr; G[2] = ck * cr;
}

/**
 * Miejsce okrętu na obwodzie z jego pozycji w tej klatce (x, y, z względem środka ringu): szacunek `u` z migawki bywa o klatkę stary, więc
 * poprawia go rzut na kierunek toru. Oddaje poprawione `u`.
 */
export function miejsceNaObwodzie(O, u, x, y, z, P, od = 0) {
  for (let i = 0; i < 3; i++) { O.poza(Math.max(od, u), 0, 0, P); const ck = Math.cos(P.kat); u += (x - P.x) * Math.cos(P.kurs) * ck + (y - P.y) * Math.sin(P.kurs) * ck + (z - P.z) * Math.sin(P.kat); }
  return Math.max(od, u);
}

/**
 * Prowadzenie na obwodzie, wołane z `prowadzTor` (x, y, z — okręt względem środka ringu). Ustawia rigowi ten sam kierunek, więc po zejściu z obwodu
 * kamera już tam patrzy. `d` — ramię, `strop` — prześwit nad osią. True, gdy obwód prowadzi kamerę.
 */
export function prowadzObwod(K, r, x, y, z, d, strop) {
  const A = K.trasa.siec?.powrot, doPortu = !!A && K.trzyma && nrDrogi(K.droga) === A.nr, kres = MOST_POWROTU.koniec + ZA_MOSTEM[0];
  const Q = K.obwod, s = K.droga, wraca = naPowrocie(s), O = doPortu ? A : wraca ? K.trasa.powrot : K.trasa.obwod, s0 = doPortu ? A.s0 : wraca ? S_POWROTU : S_OBWODU, od = wraca ? O.wMostu - PRZED_MOSTEM : 0, min = doPortu ? -2e4 : 0;
  Q.jest = !!O && K.trzyma && (naObwodzie(s) || wraca && s - s0 > od || doPortu && s - s0 < kres + ZA_MOSTEM[1]);
  if (!Q.jest) { if (doPortu) Q.waga = 0; return false; }
  const u = Q.u = miejsceNaObwodzie(O, s - s0, x, y, z, Q.P, min);
  O.poza(Math.max(min, u - d / 2), 0, 0, Q.S); O.poza(Math.max(min, u - KADR_OBWODU.opoznienie), 0, 0, Q.P); Q.S.przechyl = Q.P.przechyl; osiePozy(Q.S, Q.F, Q.L, Q.G);
  Q.waga = doPortu ? 1 - gladko((u - kres) / ZA_MOSTEM[1]) : gladko((u - od) / KADR_OBWODU.wejscie); Q.poObwodzie = true;
  r.sila = 1; r.ciasno = 1; r.skret = r.sciana = 0; r.strop = K.strop = strop - K.nad; r.pochyl = Q.S.kat / DEG; r.kierunek = Q.S.kurs - Math.PI / 2;
  return true;
}

/** Okręt przestawiony (start, F9): stary kadr łuku nie może się domieszać do nowego miejsca. */
export function zerujKadrObwodu(Q) { Q.waga = Q.wolna = 0; Q.jest = Q.lad = Q.poObwodzie = false; }

/** Zanik po puszczeniu okrętu i przejście do wolnej kamery: raz na klatkę, `dt` [s]. */
export function wygasObwod(K, dt, wolna = false) {
  const Q = K.obwod; if (!Q.jest && Q.waga) Q.waga = Math.max(0, Q.waga - dt / KADR_OBWODU.zejscie);
  Q.wolna = Math.min(1, Math.max(0, Q.wolna + (wolna ? dt : -dt) / KADR_OBWODU.wolna));
}

/**
 * Kamera klatki `c` (z `ustawPoze`) w ramie toru. Ramię, wzniesienie i kąt to wzór rigu (`okoNadOsia` w `kadrToru.js`). `wpisz(c)` przelicza
 * kwaternion, zakres głębi i środek kadru.
 */
const f = [0, 0, 0], g = [0, 0, 0], p = [0, 0, 0];
export function kadrObwodu(c, K, okret, wpisz) {
  const Q = K.obwod; c.naObwodzie = Q.jest;
  if (!(Q.waga > 0 && Q.wolna < 1)) return false;
  const d = c.odleglosc, h = d * K.skala, strop = K.strop, nad = Math.min(h * .078, Math.max(0, strop - d * Math.cos(88 * DEG))), kat = Math.min(88 * DEG, Math.max(81 * DEG, Math.acos(Math.min(1, Math.max(0, (strop - nad) / d))))), si = Math.sin(kat), co = Math.cos(kat), w = gladko(Q.waga) * (1 - gladko(Q.wolna));
  let lf = 0, lg = 0, il = 0;
  for (let i = 0; i < 3; i++) { f[i] = c.przod[i] * (1 - w) + (Q.F[i] * si - Q.G[i] * co) * w; g[i] = c.gora[i] * (1 - w) + (Q.F[i] * co + Q.G[i] * si) * w; c.cel[i] = c.cel[i] * (1 - w) + (okret[i] + Q.G[i] * nad) * w; lf += f[i] * f[i]; }
  lf = Math.sqrt(lf); for (let i = 0; i < 3; i++) { f[i] /= lf; il += f[i] * g[i]; } for (let i = 0; i < 3; i++) { g[i] -= f[i] * il; lg += g[i] * g[i]; } lg = Math.sqrt(lg); for (let i = 0; i < 3; i++) g[i] /= lg;
  p[0] = f[1] * g[2] - f[2] * g[1]; p[1] = f[2] * g[0] - f[0] * g[2]; p[2] = f[0] * g[1] - f[1] * g[0];
  for (let i = 0; i < 3; i++) { c.przod[i] = f[i]; c.gora[i] = g[i]; c.prawo[i] = p[i]; }
  c.position.x = c.cel[0] - f[0] * d; c.position.y = c.cel[1] - f[1] * d; c.position.z = c.cel[2] - f[2] * d;
  wpisz(c); return true;
}
