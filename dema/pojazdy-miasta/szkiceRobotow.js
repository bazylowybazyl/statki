// dema/pojazdy-miasta/szkiceRobotow.js
//
// PROPOZYCJE ROBOTÓW do wyboru: ustawienie na planszy (linia porównawcza i stanowisko każdej propozycji obok człowieka i auta)
// oraz tłum na chodniku próbnej ulicy, do sprawdzenia z kamery gry. Znika po wyborze użytkownika. Czysty JS.
import { LAKIERY, dachDla, losowe } from './dane.js';
import { UBRANIA } from './ludzie.js';

export const CHODZACE = Object.freeze(['pierscien', 'kapsula', 'nosiciel', 'smukly']), CIEZKIE = Object.freeze(['dzwigacz', 'platforma', 'brama', 'wanna']);
/** Postacie obok robotów: stojące i w różnych klatkach kroku. */
export const LUDZIE_SKALI = Object.freeze([
  { nazwa: 'czl-stoi-0', postac: 8, klatka: 0 }, { nazwa: 'czl-stoi-1', postac: 8, klatka: 0 }, { nazwa: 'czl-stoi-2', postac: 11, klatka: 0 },
  { nazwa: 'czl-idzie-0', postac: 10, klatka: 5 }, { nazwa: 'czl-idzie-1', postac: 2, klatka: 8 }, { nazwa: 'czl-idzie-2', postac: 8, klatka: 11 }, { nazwa: 'czl-idzie-3', postac: 4, klatka: 14 }, { nazwa: 'czl-idzie-4', postac: 11, klatka: 7 }, { nazwa: 'czl-idzie-5', postac: 5, klatka: 12 }
]);
const NAZWY = { pierscien: '1. Pierścień', kapsula: '2. Kapsuła', nosiciel: '3. Nosiciel', smukly: '4. Smukły', dzwigacz: 'A. Dwuręki', platforma: 'B. Platforma', brama: 'C. Brama', wanna: 'D. Górniczy' };
const ubior = (i) => ({ lakier: UBRANIA[i % UBRANIA.length][0], dach: UBRANIA[i % UBRANIA.length][1], ziarno: (i * 0.37) % 1 });
const auto = (x, y, kurs) => { const l = LAKIERY[7].barwa; return { model: 'miejski', x, y, kurs, lakier: l, dach: dachDla(l), skret: 0.2 }; };

/** Plansza: lista egzemplarzy, środek, zasięg i gotowe kadry narzędzia (układ planszy, kąty w stopniach). */
export function stanowiskaRobotow(tryb) {
  const lista = [], kadry = {};
  if (tryb === 'roboty-chodzace') {
    lista.push({ model: 'czl-stoi-0', x: -4.0, y: 0, kurs: -80, ...ubior(0), tekst: 'Człowiek 1,8 m' }); CHODZACE.forEach((n, i) => lista.push({ model: n + '-stoi', x: -2.35 + i * 1.6, y: 0, kurs: -72, tekst: NAZWY[n] })); lista.push(auto(5.6, 0.7, -128)); kadry.linia = { x: 0.95, y: 0, z: 0.98, d: 11.8, az: -90, el: 9, fov: 32 };
    CHODZACE.forEach((n, i) => { const x = i * 22 - 33, y = 34; lista.push({ model: 'czl-stoi-1', x: x - 1.62, y: y + 0.30, kurs: -62, ...ubior(3 + i) }, { model: n + '-stoi', x: x - 0.62, y, kurs: -68 }, { model: n + '-niesie', x: x + 0.72, y: y + 0.1, kurs: -122 }, { model: n + '-spawa', x: x + 1.72, y: y + 1.55, kurs: -28 }); kadry[n] = { x: x + 0.05, y: y + 0.3, z: 0.98, d: 5.9, az: -90, el: 12, fov: 32 }; });
    return { lista, kadry, sr: [0.9, 0], zas: 10.2 };
  }
  lista.push({ model: 'czl-stoi-0', x: -11.2, y: -0.4, kurs: -80, ...ubior(0), tekst: 'Człowiek 1,8 m' }); CIEZKIE.forEach((n, i) => lista.push({ model: n + '-pusty', x: -7.7 + i * 5.1, y: 0, kurs: -58, tekst: NAZWY[n] })); lista.push(auto(12.0, 0, -122)); kadry.linia = { x: 0.6, y: 0, z: 1.05, d: 26.5, az: -90, el: 12, fov: 32 };
  CIEZKIE.forEach((n, i) => { const x = i * 40 - 60, y = 46; lista.push({ model: 'czl-stoi-2', x: x - 0.35, y: y - 1.9, kurs: -75, ...ubior(5 + i) }, { model: n + '-pusty', x: x - 2.75, y, kurs: -52 }, { model: n + '-pelny', x: x + 2.65, y: y + 0.6, kurs: -128 }); kadry[n] = { x: x + 0.05, y: y + 0.1, z: 0.95, d: 13.6, az: -90, el: 16, fov: 32 }; });
  return { lista, kadry, sr: [0.4, 0], zas: 23 };
}

/** Szeroki chodnik alei po słonecznej stronie: ludzie i roboty przemieszani przy jezdni, ciężkie za nimi. Szuka kawałka w słońcu z dala od skrzyżowań. */
export function tlumNaChodniku({ U, kierunek, hum, ciez, ziarno = 5, ludzi = 13, robotow = 7, ciezkich = 3 }) {
  const g = U.grunt, zas = U.zasieg.X - 340, sloneczne = (x, y) => { const z = U.wysokosc(x, y) + 0.5; for (let e = 2; e < 140; e += 2) if (g.wysokoscPod(x + kierunek.x * e, y + kierunek.y * e) > z + kierunek.z * e) return 0; return 1; };
  // środek między dwiema latarniami, żeby słup nie zasłaniał tłumu
  const slupy = U.lat.filter((l) => Math.abs(l[1] - 16.6) < 1).map((l) => l[0]).sort((p, q) => p - q), srodki = slupy.slice(1).map((x, i) => (x + slupy[i]) / 2);
  let naj = 0, ocena = -1; for (const x of srodki) { if (Math.abs(x) > zas - 30) continue; if (Math.abs(((x + 84 + 84) % 168 + 168) % 168 - 84) < 30) continue; let s = 0; for (let v = -15; v <= 15; v += 5) for (const y of [18, 21, 25]) s += sloneczne(x + v, y); if (s > ocena) { ocena = s; naj = x; } }
  const x0 = naj, los = losowe(ziarno), lista = [], daj = (model, x, y, kurs, pola = {}) => lista.push({ model, x, y, z: U.wysokosc(x, y) + 0.17, kurs, ...pola });
  const n = ludzi + (hum ? robotow : 0), idx = [...Array(n).keys()].map((i) => [los(), i]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
  idx.forEach((k, i) => { const x = x0 - 12.8 + (i + 0.5) * 25.6 / n + (los() - 0.5) * 0.8, y = 17.6 + los() * 3.6, robot = k >= ludzi, idzie = los() < 0.75, wLewo = los() < 0.5, kurs = idzie ? (wLewo ? Math.PI : 0) + (los() - 0.5) * 0.3 : los() * 6.28; if (robot) daj(`${hum}-${idzie ? (los() < 0.45 ? 'niesie' : 'idzie') : 'stoi'}`, x, y, kurs, { lakier: 0xe6e4de, dach: 0xe6e4de, ziarno: los() }); else daj(idzie ? 'czl-idzie-' + Math.floor(los() * 6) : 'czl-stoi-' + Math.floor(los() * 3), x, y, kurs, ubior(Math.floor(los() * 90))); });
  if (ciez) for (let i = 0; i < ciezkich; i++) daj(`${ciez}-${i % 2 ? 'pusty' : 'pelny'}`, x0 - 8.6 + i * 8.6, 24.6, i % 2 ? 0.1 : Math.PI - 0.1, { lakier: 0xe6e4de, dach: 0xe6e4de, ziarno: los() });
  return { lista, x: x0, y: 21, z: U.wysokosc(x0, 21) + 0.8, slonce: ocena };
}
