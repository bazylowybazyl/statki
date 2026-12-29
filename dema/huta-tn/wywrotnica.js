// HUTA TERRA NOVY — WYWROTNICA: obieg jednej maszyny (czysty moduł, bez alokacji w biegu).
//
// Maszyna stoi przy jednym przęśle ładowni i bierze PARĘ kontenerów naraz. Ruchy to plany od spoczynku do spoczynku
// (`kompleks/ruchMasy.js`, rampa S5: ograniczona prędkość, przyspieszenie i zryw), a poza wynika z planu i czasu etapu.
//   ramiona pod kontenery w gnieździe → zatrzask → wciągnięcie na tacę → taca jedzie na wysokość wysypu i już się
//   przechyla → wysyp (czeka na ostatnie ziarno) → powrót → pusta para wraca do gniazda → zatrzask puszcza → ramiona wracają.
// Najpierw poziom górny, potem dolny. Po obu taca wraca na górę i czeka na następny statek.
import { evalRamp, planRamp } from '../ring-dzielnice/huta/kompleks/ruchMasy.js';
import { NABRZEZE, POZIOM } from './uklad.js';

export const ETAP = Object.freeze({ czeka: 0, wysuw: 1, zatrzask: 2, wciaga: 3, przechyl: 4, wysyp: 5, powrot: 6, wsuwa: 7, pusc: 8, cofa: 9, poziom: 10 });
export const ETAP_NAZWY = Object.freeze(['czeka', 'ramiona do gniazda', 'zatrzask', 'wciąga parę', 'przechył', 'wysyp', 'powrót tacy', 'pusta para do gniazda', 'zwolnienie', 'ramiona wracają', 'zmiana poziomu']);

/** Granice ruchów: [prędkość, przyspieszenie, zryw] — m, a dla przechyłu radiany. */
export const RUCHY = Object.freeze({
  puste: [36, 95, 520], pelne: [26, 48, 230], winda: [20, 38, 190], kat: [1.6, 2, 7], katPusty: [1.9, 2.8, 12],
  zatrzask: 0.4, dosyp: 0.25, start: 0.42
});

/** Pola pozy maszyny. */
export const POZA = Object.freeze({ winda: 0, kat: 1, wysuw: 2, omega: 3, alfa: 4, az: 5, para: 6, poziom: 7, etap: 8, rozmiar: 9 });

export function utworzWywrotnice() {
  // plany: A — wysuw albo przechył, B — winda
  const A = new Float64Array(5), B = new Float64Array(5), e = new Float64Array(4);
  /** Poza: wysokość spodu kontenera na tacy [m], przechył [rad], wysuw ramion [m], prędkość i przyspieszenie kątowe, przyspieszenie
   *  windy [m/s²], para na ramionach (0 / 1), poziom, etap. */
  const p = new Float64Array(POZA.rozmiar);
  p[POZA.winda] = POZIOM[0];
  let t = 0, od = 0, doz = 0, poziomow = 0, gotowe = true, kiedyB = 0;

  const plan = (P, D, g) => planRamp(Math.abs(D), g[0], g[1], g[2], P);
  function etap(n) {
    p[POZA.etap] = n; t = 0; kiedyB = 0; B[3] = 0;
    const z = p[POZA.winda], S = NABRZEZE.skok;
    if (n === ETAP.wysuw) plan(A, S, RUCHY.puste);
    else if (n === ETAP.wciaga) plan(A, S, RUCHY.pelne);
    else if (n === ETAP.wsuwa) plan(A, S, RUCHY.puste);
    else if (n === ETAP.cofa) plan(A, S, RUCHY.puste);
    else if (n === ETAP.przechyl) { od = z; doz = NABRZEZE.wysyp; plan(B, doz - od, RUCHY.winda); plan(A, NABRZEZE.kat, RUCHY.kat); }
    else if (n === ETAP.powrot) { od = z; doz = POZIOM[p[POZA.poziom]]; plan(B, doz - od, RUCHY.winda); plan(A, NABRZEZE.kat, RUCHY.katPusty); kiedyB = A[3] * 0.55; }
    else if (n === ETAP.poziom) { od = z; doz = POZIOM[p[POZA.poziom]]; plan(B, doz - od, RUCHY.winda); }
  }
  /** Zlecenie: `n` poziomów (2 — cała burta). */
  function start(n = 2) { poziomow = n; gotowe = false; p[POZA.poziom] = 0; etap(ETAP.wysuw); }

  /**
   * Krok `dt`. `puste` — obie skrzynie na tacy są puste (maszyna kończy wysyp dopiero wtedy). Zwraca etap, który się
   * w tym kroku ZACZĄŁ, albo −1.
   */
  function krok(dt, puste) {
    const n = p[POZA.etap];
    if (n === ETAP.czeka) return -1;
    t += dt;
    let koniec = false;
    p[POZA.omega] = 0; p[POZA.alfa] = 0; p[POZA.az] = 0;
    if (n === ETAP.wysuw || n === ETAP.wsuwa) { evalRamp(A, t, e); p[POZA.wysuw] = e[0]; koniec = t >= A[3]; }
    else if (n === ETAP.wciaga || n === ETAP.cofa) { evalRamp(A, t, e); p[POZA.wysuw] = NABRZEZE.skok - e[0]; koniec = t >= A[3]; }
    else if (n === ETAP.zatrzask || n === ETAP.pusc) koniec = t >= RUCHY.zatrzask;
    else if (n === ETAP.poziom) { winda(t); koniec = t >= B[3]; }
    else if (n === ETAP.przechyl) {
      winda(t);
      const s = B[3] * RUCHY.start;
      evalRamp(A, t - s, e); p[POZA.kat] = e[0]; p[POZA.omega] = e[1]; p[POZA.alfa] = e[2];
      koniec = t >= s + A[3] && t >= B[3];
    } else if (n === ETAP.wysyp) koniec = puste && t >= RUCHY.dosyp;
    else if (n === ETAP.powrot) {
      evalRamp(A, t, e); p[POZA.kat] = NABRZEZE.kat - e[0]; p[POZA.omega] = -e[1]; p[POZA.alfa] = -e[2];
      winda(t - kiedyB);
      koniec = t >= A[3] && t >= kiedyB + B[3];
    }
    if (!koniec) return -1;
    let nast;
    if (n === ETAP.wysuw) nast = ETAP.zatrzask;
    else if (n === ETAP.zatrzask) { p[POZA.para] = 1; nast = ETAP.wciaga; }
    else if (n === ETAP.wciaga) nast = ETAP.przechyl;
    else if (n === ETAP.przechyl) nast = ETAP.wysyp;
    else if (n === ETAP.wysyp) nast = ETAP.powrot;
    else if (n === ETAP.powrot) nast = ETAP.wsuwa;
    else if (n === ETAP.wsuwa) nast = ETAP.pusc;
    else if (n === ETAP.pusc) { p[POZA.para] = 0; nast = ETAP.cofa; }
    else if (n === ETAP.cofa) {
      const dalej = p[POZA.poziom] + 1 < poziomow;
      if (!dalej) gotowe = true;
      p[POZA.poziom] = dalej ? p[POZA.poziom] + 1 : 0;
      nast = ETAP.poziom;
    } else nast = gotowe ? ETAP.czeka : ETAP.wysuw;
    etap(nast);
    return nast;
  }
  function winda(tt) {
    evalRamp(B, tt, e);
    const s = doz < od ? -1 : 1;
    p[POZA.winda] = od + s * e[0]; p[POZA.az] = s * e[2];
  }
  return { poza: p, start, krok, get gotowe() { return gotowe; }, get t() { return t; } };
}
