// City builder — ZEGAR MIASTA: jedna godzina (0–24) i dzień dla nieba, prądu, rozrywki i ruchu na ulicach. Czysty JS, bez three, DOM i Math.random.
//
//   const zegar = utworzZegar();                              // nowe miasto: światło stoi tam, gdzie w chwili lądowania
//   krokZegara(zegar, dt * predkosc);                         // co klatkę, PRZED gospodarką; pauza: predkosc 0
//   krokGospodarki(G, dt * predkosc, miasto, W, zd, zegar.godzina); krokAgentow(M, dt * predkosc, G, miasto);
//   gospodarz.godzina = zegar.godzina;                        // także w pauzie
//   zapis: { …, zegar: zapiszZegar(zegar) }                   // wczytanie: wczytajZegar(dane.zegar)
//
// Decyzja użytkownika 2026-12-28: „tak, robimy dobę ze zmieniającym się niebem”. Doba trwa 30 minut przy 1×, 10 minut przy 3×. Zegar nigdy sam nie staje:
// gracz zatrzymuje najwyżej niebo (`NieboMiasta` w `dobaMiasta.js`, tam też są pory dnia). Długość doby stoi w `AGENCI.doba`.
import { AGENCI } from './agenciLiczby.js';
import { GODZINA_STARTU, PORY, godzinaDoby } from './dobaMiasta.js';

const DOBA = AGENCI.doba;
/** O tej godzinie pierwszego dnia zaczyna miasto z zapisu, który nie miał jeszcze zegara. */
export const GODZINA_BEZ_ZAPISU = PORY.dzien;

/** Nowy zegar: { dzien — od 1, godzina — 0…24, s — sekundy czasu gry od północy pierwszego dnia }. */
export function utworzZegar({ dzien = 1, godzina = GODZINA_STARTU } = {}) {
  return ustaw({ dzien: 1, godzina: 0, s: 0 }, (Math.max(1, Math.floor(dzien)) - 1) * DOBA + (godzinaDoby(godzina) / 24) * DOBA);
}
/** Mija `dt` sekund czasu gry (prędkość już wliczona). Zwraca godzinę na koniec tego czasu. */
export function krokZegara(Z, dt) { if (dt > 0) ustaw(Z, Z.s + dt); return Z.godzina; }
function ustaw(Z, s) {
  const d = Math.floor(s / DOBA);
  Z.s = s; Z.dzien = d + 1; Z.godzina = Math.max(0, ((s - d * DOBA) / DOBA) * 24);
  return Z;
}

/** Pole zapisu miasta. */
export const zapiszZegar = (Z) => ({ dzien: Z.dzien, godzina: Math.round(Z.godzina * 1e4) / 1e4 });
/** Zegar z zapisu; bez pola (dawny zapis) albo z zepsutym — rano pierwszego dnia. */
export function wczytajZegar(d) {
  return d && Number.isFinite(d.godzina) && Number.isFinite(d.dzien) ? utworzZegar(d) : utworzZegar({ godzina: GODZINA_BEZ_ZAPISU });
}

/** „7:40” na pasek. Minuta doby trwa 1,25 s przy 1×, dlatego napis skacze co `co` minut. */
export function napisGodziny(h, co = 10) { const m = Math.floor((godzinaDoby(h) * 60) / co + 1e-6) * co; return `${Math.floor(m / 60) % 24}:${String(m % 60).padStart(2, '0')}`; }
