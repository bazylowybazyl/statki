// PALMA NOVA, UKŁAD MIASTA NA RINGU (czyste: bez three, DOM i okna; liczy to obraz, ring i worker fizyki).
// Umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md. Dane z projektu: `scripts/blender/tor21/miasto-b/uklad_gry.py`.
//
// PLAN (x, g, h): x — metry po łuku w kierunku lotu od Korony, g — od krawędzi tarasu przy kanale w głąb, h — nad płaską częścią
// tarasu. RAMA MIASTA (X lot, Y kosmos, Z góra): osie siatek; zero na osi kanału w planie x = X0, styczna i promień z tego miejsca.
import { PLAN_TN, rozwiniecie21 } from '../ringStocznia/dzielnice21.js';
import { utworzGranice } from './granica.js';
import { odczytajMapy, utworzWode } from './woda.js';

/** Środek ramy w planie [m]: połowa miasta, więc pozycje siatek mają do 20 km i float32 trzyma milimetry. */
export const X0 = 18400;
/** Przęsło, w którego połowie wypada środek ujścia Zapadliska, i zespół z Koroną nad końcem rampy. */
export const PRZESLO_UJSCIA = 1009, ZESPOL_KORONY = 13;
/** Przęsła bez żeber, nabrzeży i ściany kanału: [pierwsze, za ostatnim). Sąsiednie 1007 i 1011 to bastiony. */
export const PRZESLA_UJSCIA = Object.freeze([1008, 1011]);
/** Przęsła bez dawnego pasażu, ogrodów i torowiska przy krawędzi tarasu: cztery z groblą, ujście, bastion wschodni. */
export const PRZESLA_PASA = Object.freeze([1004, 1012]);
/** Za bastionem wschodnim pasaż, tor i ogrody wracają tyle metrów od środka ujścia: spod dachu bastionu. */
const ZA_UJSCIEM = 3790;
/** Dalej od miasta grupa jest schowana i nic nie liczy [m]. */
export const ZASIEG_MIASTA = 60000;
const { brzeg: BRZEG, poziom: POZIOM } = PLAN_TN;

/** Przesunięcie całego miasta [m], przy którym ujście trafia w siatkę przęseł: Planeta 21 ok. −86, Ziemia ok. +480. */
export function przesuniecieB(orbita, srodekUjscia) {
  return (PRZESLO_UJSCIA + .5) * orbita.krok - ZESPOL_KORONY * rozwiniecie21(orbita).zespol - srodekUjscia;
}

/**
 * `dane` — `uklad.json`, `mapy` — rozpakowane bajty `uklad-mapy.bin` albo gotowy wynik `odczytajMapy`.
 * `osiedla` — `osiedla.json`: z nim powstaje granica z dawnym miastem (ok. 0,4 s, tylko strona). `srodekRingu`, `poczatek` —
 * ze sceny (układ stoczni); bez nich zero (testy, worker).
 */
export function utworzUkladB({ orbita, dane, mapy, osiedla = null, srodekRingu = { x: 0, y: 0 }, poczatek = { x: 0, y: 0 } }) {
  const o = orbita, r = o.r, Z = dane.zapadlisko;
  const przesuniecie = przesuniecieB(o, Z.x), s0 = ZESPOL_KORONY * rozwiniecie21(o).zespol + przesuniecie;
  const a0 = o.kat - (s0 + X0) / r, c0 = Math.cos(a0), t0 = Math.sin(a0);
  const M = mapy?.brzeg ? mapy : odczytajMapy(mapy, dane.mapy), woda = utworzWode(M, dane);

  /** Miejsce planu w ramie miasta. wy.kat — obrót osi X w tym miejscu względem ramy [rad], ujemny za jej zerem. */
  function rama(x, g, h, wy) {
    const a = (x - X0) / r, R = r + BRZEG - g, p = Math.sin(a / 2);
    wy.x = R * Math.sin(a); wy.y = BRZEG - g - 2 * R * p * p; wy.z = POZIOM + h; wy.kat = -a;
    return wy;
  }
  function zRamy(X, Y, Zz, wy) {
    const R = Math.sqrt(X * X + (r + Y) * (r + Y));
    // różnica kwadratów zamiast √: promień ma 7 cyfr, a szukamy metrów
    wy.g = BRZEG - (X * X + Y * (2 * r + Y)) / (R + r); wy.x = X0 + Math.atan2(X, r + Y) * r; wy.h = Zz - POZIOM;
    return wy;
  }
  /** Rama miasta ↔ osie sceny względem środka ringu (jak `punktOrbity21`). */
  function doRingu(X, Y, Zz, wy) {
    // X — styczna w kierunku lotu (sin a, −cos a), Y — od planety (cos a, sin a)
    wy.x = X * t0 + (r + Y) * c0; wy.y = -X * c0 + (r + Y) * t0; wy.z = Zz;
    return wy;
  }
  function zRingu(x, y, z, wy) {
    wy.x = x * t0 - y * c0; wy.y = x * c0 + y * t0 - r; wy.z = z;
    return wy;
  }
  const _p = { x: 0, y: 0, z: 0, kat: 0, g: 0, h: 0 };
  /** Plan → scena względem środka ringu, z kursem lotu w tym miejscu. */
  function naRing(x, g, h, wy) {
    rama(x, g, h, _p); doRingu(_p.x, _p.y, _p.z, wy); wy.kurs = a0 - Math.PI / 2 + _p.kat;
    return wy;
  }
  function naPlan(x, y, z, wy) {
    // przez kąt, nie przez ramę: działa z każdego miejsca ringu
    const kat = Math.atan2(y, x), d = Math.atan2(Math.sin(a0 - kat), Math.cos(a0 - kat)), R = Math.sqrt(x * x + y * y);
    wy.x = X0 + d * r; wy.g = BRZEG - (R - r); wy.h = z - POZIOM;
    return wy;
  }

  const uklad = {
    dane, orbita: o, X0, s0, r, przesuniecie, kurs0: a0 - Math.PI / 2, kat0: a0,
    /** Zero ramy w grupie sceny `RingStocznia` (jej początek to `poczatek`): tu stoi grupa miasta, obrócona o `kurs0`. */
    zero: { x: 0, y: 0 }, srodekRingu, poczatek,
    /** Miejsce ringu w scenie: strona zna je dopiero po ułożeniu stoczni. */
    wScenie(srodek, pocz) {
      this.srodekRingu = srodek; this.poczatek = pocz;
      this.zero.x = srodek.x - pocz.x + r * c0; this.zero.y = srodek.y - pocz.y + r * t0;
      return this;
    },
    droga: (x) => s0 + x, miejsce: (s) => s - s0,
    rama, zRamy, doRingu, zRingu, naRing, naPlan,
    woda, grunt: woda.grunt, mapy: M,
    /** Metry od górnej krawędzi Zapadliska w głąb (przybliżone, dodatnie w środku), i promień względny: 1 przy górnym murze. */
    zapad: woda.zapad, promienZapadu: woda.promienZapadu,
    /** Pas dawnego pasażu przy kanale, który miasto zastępuje [x od, x do]: grobla, ujście i bastiony do ramy bastionu wschodniego. */
    pas: [PRZESLA_PASA[0] * o.krok - s0, Z.x + ZA_UJSCIEM],
    granica: null
  };
  uklad.wScenie(srodekRingu, poczatek);
  if (osiedla) uklad.granica = utworzGranice({ U: uklad, u: rozwiniecie21(o), osiedla });
  return uklad;
}
