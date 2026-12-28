// POŻAR NA ŚCIANACH BUDYNKU — osmalenie, żar w oknach, osmalony szkielet i odbudowa w materiale budowli Terra Novy (`materialTn.js`).
//
// Budynek czernieje tam, dokąd doszedł ogień. Ognisko i zasięg niesie sam rekord egzemplarza, a droga ognia liczy się tym samym wzorem,
// którym `ogienMiasta.js` wybiera płonące okna (`drogaOgnia`), więc sadza idzie razem z płomieniami.
//
// ZAPIS w rekordzie (pola, których gotowy budynek nie używa):
//   iBmB.y (stan)   8 + front (6 bitów) + ognisko x (6), y (5), z (6) co 4 m — pali się albo osmalony; od `RUINA`: szkielet, dalej postęp odbudowy
//   iBmC.z (druk)   ujemne: osmalony — zasięg ognia w budynku [m], część ,5 znaczy „jeszcze się pali”; szkielet — wysokość modelu [m]
// Stany 0–2 (`b.stan`) i numery druku (dodatnie) działają jak dotąd.
import { Fn, If, abs, clamp, cos, float, floor, fract, max, min, mix, sin, smoothstep, sqrt, step, vec3 } from 'three/tsl';
import { hasz31, szum3 } from '../budynki-miasta/material.js';

const OD = 8, FRONTU = 64, X = 64, Y = 32, Z = 64, OCZKO = 4;
export const RUINA = OD + FRONTU * X * Y * Z;
const odw = x => float(1).sub(x);
const klamra = (x, a, b) => Math.max(a, Math.min(b, x));

/** Stan osmalonego budynku: `zrodlo` — ognisko w układzie modelu [m], `front` 0…1, `zasieg` — najdłuższa droga ognia [m], `pali` — czy jeszcze płonie. Zwraca [iBmB.y, iBmC.z]. */
export function kodOsmalenia({ zrodlo, front, zasieg, pali }) {
  const f = klamra(Math.round(front * (FRONTU - 1)), 0, FRONTU - 1), x = klamra(Math.round(zrodlo[0] / OCZKO) + X / 2, 0, X - 1), y = klamra(Math.round(zrodlo[1] / OCZKO) + Y / 2, 0, Y - 1), z = klamra(Math.round(zrodlo[2] / OCZKO), 0, Z - 1);
  return [OD + f + FRONTU * (x + X * (y + Y * z)), -(Math.max(4, Math.round(zasieg)) + (pali ? 0.5 : 0))];
}
/** Stan osmalonego szkieletu: `postep` 0…1 — ile już odbudowały drukarki, `h` — wysokość modelu [m]. */
export const kodRuiny = (postep, h) => [RUINA + klamra(Math.round(postep * 255), 0, 255), -Math.max(3, Math.round(h))];
/** Odczyt na procesorze (testy, narzędzia). */
export function odczytajKod(stan, druk) {
  if (stan >= RUINA) return { ruina: true, postep: (stan - RUINA) / 255, h: -druk };
  if (stan < OD) return null;
  let q = stan - OD; const f = q % FRONTU; q = (q - f) / FRONTU; const x = q % X; q = (q - x) / X; const y = q % Y, z = (q - y) / Y;
  return { ruina: false, front: f / (FRONTU - 1), zrodlo: [(x - X / 2) * OCZKO, (y - Y / 2) * OCZKO, z * OCZKO], zasieg: Math.floor(-druk), pali: -druk % 1 > 0.25 };
}

/** Droga ognia między ogniskiem a punktem budynku [m]: w górę szybko, w bok wolniej, w dół najwolniej. */
export const drogaOgnia = (dx, dy, dz) => { const q = dz * (dz > 0 ? 0.55 : 1.8); return Math.sqrt(dx * dx + dy * dy + q * q); };

/** Wierzchołek szkieletu: góra budynku poszarpana, ściany stoją. `z` — wysokość w modelu, `p` — miejsce w modelu. Zwraca nową wysokość. */
export function wysokoscRuiny(stan, druk, p) {
  const jest = step(RUINA - 0.5, stan), h = max(abs(druk), 1), postep = stan.sub(RUINA).div(255);
  // Kwatery 7 m łamią się na różnej wysokości, a odbudowany dół ma już swój kształt.
  const zlamane = h.mul(hasz31(vec3(floor(p.x.div(7)), floor(p.y.div(7)), 3.7)).mul(0.5).add(0.42));
  const dokad = max(zlamane.add(sin(p.x.mul(1.9).add(p.y.mul(2.3))).mul(0.9)), h.mul(postep));
  return mix(p.z, min(p.z, dokad), jest);
}

/**
 * Piksel ściany: { sadza 0…1, zar 0…1 (ogień za oknem), linia 0…1 (świeża warstwa odbudowy) }. `stan`, `druk` — pola rekordu,
 * `p` — miejsce w modelu, `gora` — składowa pionowa normalnej, `czas` [s]. Budynek bez pożaru omija cały rachunek.
 */
export function ogienTn(wejscie) {
  const w = Fn(() => { const o = vec3(0).toVar(); o.assign(vec3(0)); If(wejscie.stan.greaterThan(OD - 0.5), () => { o.assign(sciana(wejscie)); }); return o; })().toVar('tnPozarSciany');
  return { sadza: w.x, zar: w.y, linia: w.z };
}
function sciana({ stan, druk, p, gora, ziarno, czas }) {
  const ruina = step(RUINA - 0.5, stan), kod = max(stan.sub(OD), 0);
  const f = kod.mod(FRONTU), q1 = floor(kod.div(FRONTU)), x = q1.mod(X), q2 = floor(q1.div(X)), y = q2.mod(Y), z = floor(q2.div(Y));
  const d = p.sub(vec3(x.sub(X / 2), y.sub(Y / 2), z).mul(OCZKO)).toVar(), zasieg = max(floor(abs(druk)), 1);
  const pion = d.z.mul(mix(1.8, 0.55, step(0, d.z))), droga = sqrt(d.x.mul(d.x).add(d.y.mul(d.y)).add(pion.mul(pion))).div(zasieg).toVar();
  // Te same progi co przy wyborze płomieni: okna 0,86 · droga, dach 0,3 + 0,5 · droga.
  const kiedy = mix(droga.mul(0.86), droga.mul(0.5).add(0.3), step(0.7, gora)), plama = szum3(p.mul(vec3(0.17, 0.17, 0.09)).add(ziarno.mul(31)));
  const po = f.div(FRONTU - 1).sub(kiedy).add(plama.sub(0.5).mul(0.14)).toVar();
  // Smugi sadzy i języki za szybą liczą się tylko tam, gdzie je widać: szum bryłowy to większość ceny tego miejsca.
  const sadza = float(0).toVar(); sadza.assign(smoothstep(-0.03, 0.2, po));
  If(sadza.greaterThan(0.002).and(ruina.lessThan(0.5)), () => { sadza.assign(sadza.mul(szum3(p.mul(vec3(0.62, 0.62, 0.07)).add(ziarno.mul(17))).mul(0.55).add(0.6)).min(1)); });
  // Ogień za szybą świeci tam, gdzie niedawno doszedł, i dogasa, zanim budynek ostygnie. Każdy pokój pali się inaczej, a w środku widać języki.
  const pokoj = hasz31(floor(p.mul(vec3(1 / 3.6, 1 / 3.6, 1 / 3.3)).add(ziarno.mul(29)))).toVar(), swoje = po.add(pokoj.sub(0.5).mul(0.16));
  const pali = step(0.25, fract(abs(druk))).mul(odw(ruina)), migot = sin(czas.mul(9.1).add(pokoj.mul(60))).mul(cos(czas.mul(5.7).add(pokoj.mul(140)))).mul(0.22).add(0.85);
  const zar = float(0).toVar(); zar.assign(smoothstep(0, 0.05, swoje).mul(odw(smoothstep(0.28, 0.7, swoje))).mul(pali).mul(pokoj.mul(pokoj).mul(0.94).add(0.06)));
  If(zar.greaterThan(0.002), () => { zar.mulAssign(migot.mul(smoothstep(0.3, 0.72, szum3(vec3(p.x.add(p.y).mul(0.85), p.z.mul(0.4).sub(czas.mul(1.6)), pokoj.mul(40)))).mul(0.8).add(0.3))); });
  // Szkielet jest czarny, a drukarki odsłaniają od dołu nowe ściany.
  const gotowe = p.z.sub(abs(druk).mul(stan.sub(RUINA).div(255))), stare = smoothstep(-0.05, 0.05, gotowe);
  return vec3(mix(sadza, stare.mul(plama.mul(0.25).add(0.8)), ruina), zar,
    ruina.mul(step(0.004, stan.sub(RUINA).div(255))).mul(odw(smoothstep(0.05, 0.5, abs(gotowe)))));
}
/** Blask ognia za szybą: słaby jest ciemnoczerwony, mocny pomarańczowy. */
export const blaskOkna = zar => vec3(1, zar.mul(0.2).add(0.2), zar.mul(0.06).add(0.025)).mul(zar.mul(1.9));
/** Barwa osmalonej powierzchni. */
export const sadzaNa = (barwa, sadza) => mix(barwa, mix(vec3(0.021, 0.0185, 0.0165), barwa.mul(0.07), 0.3), clamp(sadza, 0, 1).mul(0.94));
