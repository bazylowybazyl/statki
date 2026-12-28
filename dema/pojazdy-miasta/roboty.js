// dema/pojazdy-miasta/roboty.js
//
// ROBOTY W RUCHU — od tego, co robi agent, do pól rekordu: numer ruchu, płynne przejście z poprzedniego, barwa zadania. Czysty JS (bez three i DOM).
// Siatki i klatki są w zestawie `modele/roboty.*` (generator `scripts/blender/roboty-miasta/`).
//
//   const nr = modeleRobotow(poj.nr), roboty = utworzRuchRobotow({ rek: poj.rek, modele: poj.M });
//   const m = nr[B.rodzaj[i]] ?? nr[B.model[i]];                     // numer agenta → numer modelu w zestawie, −1 — jeszcze go nie ma
//   roboty.nowy(s, los);                                             // raz, po `poj.dodaj`
//   roboty.ustaw(s, czynnosc, czas);                                 // co klatkę, gdy rekord ma już miejsce, kurs i drogę
//
// Czynność agenta jest zarazem numerem ruchu: 0 stoi, 1 idzie, 2 niesie, 3 pracuje. Krok idzie z przebytej drogi (pole `obrot`), więc stopy nie ślizgają się.
// KURS w buforze przeskakuje (trasa jest łamaną, a przy pasach robot staje twarzą do ulicy), więc `ustaw` wygładza go w rekordzie: idący skręca na przebytej drodze, stojący w czasie.
import { ROBOTY } from '../../src/game/cityBuilder/agenciLiczby.js';
import { R, REKORD, rgb, ruchIFaza } from './dane.js';

/** Barwa zadania robota (pasy na rękach i nogach) i jasność płyt. */
export const BARWY_ROBOTOW = Object.freeze({ pierscien: rgb('#d9701f') });
const PLYTY = ['#d2d5d3', '#cbcecc', '#d6d6d1', '#c6cac9'].map(rgb), ZADANIE = rgb('#d9701f');
/** Ile trwa przejście między ruchami [s]. */
const PRZEJSCIE = 0.32;
/** Obrót: po tylu metrach marszu albo sekundach stania zostaje trzecia część kąta. */
const SKRET_M = 0.4, SKRET_S = 0.36;

export const czyRobot = (m) => !!m && m.kategoria === 'robot-chodzacy';

/** Tabela: numer robota u agentów (`ROBOTY`) → numer modelu w zestawie `nr` (nazwa → numer) albo −1. */
export function modeleRobotow(nr = {}) {
  const t = new Int16Array(32).fill(-1); for (const [n, r] of Object.entries(ROBOTY)) if (nr[r.id] !== undefined) t[n] = nr[r.id]; return t;
}

export function utworzRuchRobotow({ rek, modele, pojemnosc = rek.length / REKORD }) {
  const teraz = new Uint8Array(pojemnosc), przed = new Uint8Array(pojemnosc), od = new Float64Array(pojemnosc).fill(-1e9);
  const kurs = new Float32Array(pojemnosc).fill(NaN), droga = new Float32Array(pojemnosc), kiedy = new Float64Array(pojemnosc);
  return {
    /** Świeżo dodany egzemplarz `s`: barwy i brak przejścia z cudzego ruchu. `los` 0…1. */
    nowy(s, los = 0) {
      const o = s * REKORD, m = modele[rek[o + R.model] | 0];
      rek[o + R.lakier] = BARWY_ROBOTOW[m.nazwa] ?? ZADANIE; rek[o + R.dach] = PLYTY[Math.floor(los * 3.999)];
      teraz[s] = przed[s] = 255; od[s] = -1e9; kurs[s] = NaN;
    },
    /** Ruch i wygładzony kurs na tę klatkę. Zwraca numer ruchu. */
    ustaw(s, czynnosc, czas) {
      const o = s * REKORD, m = modele[rek[o + R.model] | 0], nr = Math.min(m.ruchy.length - 1, Math.max(0, Math.round(czynnosc)));
      if (teraz[s] !== nr) { przed[s] = teraz[s] === 255 ? nr : teraz[s]; od[s] = teraz[s] === 255 ? -1e9 : czas; teraz[s] = nr; }
      const t = (czas - od[s]) / PRZEJSCIE; rek[o + R.skret] = nr; rek[o + R.wychyl] = ruchIFaza(przed[s]); rek[o + R.ciag] = t >= 1 || t < 0 ? 1 : t * t * (3 - 2 * t);
      // droga w rekordzie zawija się co 4096 m, a mech, który się cofa, ma ją malejącą; świeży albo przestawiony robot od razu patrzy, gdzie trzeba
      const cel = rek[o + R.kurs]; let l = rek[o + R.obrot] - droga[s]; if (l < -2048) l += 4096; else if (l > 2048) l -= 4096;
      if (kurs[s] !== kurs[s] || l < -1 || l > 6) kurs[s] = cel; else { const d = cel - kurs[s], dt = nr === 1 || nr === 2 ? 0 : Math.max(0, Math.min(0.1, czas - kiedy[s])); kurs[s] += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-Math.abs(l) / SKRET_M - dt / SKRET_S)); }
      droga[s] = rek[o + R.obrot]; kiedy[s] = czas; rek[o + R.kurs] = kurs[s];
      return nr;
    }
  };
}
