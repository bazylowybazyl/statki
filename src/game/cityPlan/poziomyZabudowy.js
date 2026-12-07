// Plan miasta — POZIOMY ZABUDOWY (prośba użytkownika 2026-12-06: „rodzaje zabudowy: level 1 — niska, level 2 — średnia,
// level 3 — wysoka, level 4 — MEGA”). Jeden opis na strefę / dzielnicę: jakie klasy elementów pierzei giętej
// (`zabudowaLukow.js`) idą w kolejnych rzędach, czy w środku stoją wieże, czym zabudować pełne oczka siatki (kwartały
// z elementów albo budowle łączone `lz`) i czy wolno stawiać budowle wielkie (megabudynki, centra, landmarki).
// Klasy elementów: `n` kamienice 4–8 pięter, `w` 8–14 pięter z trzonem z ekranami, `h` smukłe wieże 22–40 pięter,
// `m` megaramiona 95–140 pięter. Czysty JS (przeglądarka i Node), bez three, DOM i Math.random.

import { zabudujStrefeLukami, ZABUDOWA_LUKOW } from './zabudowaLukow.js';
import { prostokat } from './ksztalty.js';

const z = (o) => Object.freeze(o);

/**
 * Poziomy: `nazwa`, `wysokosc` [m] (opis), `klasyRzedow` — wagi klas w rzędach zabudowy łukami (ostatni wpis — dalsze
 * rzędy), `zapasowe` — klasy, gdy żaden element wag nie wchodzi (tylko z poziomu: bez wyższych), `pas` — ulica wewnętrzna między
 * rzędami [m] (poziomy 1–2 węższa: gęstsze kwartały z kamienic), `rzedy` — najwięcej rzędów (poziomy 1–2 nie mają wież
 * w środku, więc rzędy idą aż do środka strefy — osiedle okrągłe bez pustego placu), `wieze` — wieże kupionego generatora (`ccg`) w środku strefy, `oczka` — pełne oczko siatki: `'pierzeja'`
 * (kwartał z elementów pierzei, `szablonKwartalu`) albo `'lz'` (budowla łączona — kwartał wieżowy), `wielkie` —
 * megabudynki, centra i landmarki na polach 2 × 1 / 2 × 2 / landmark (tylko MEGA).
 */
export const POZIOMY_ZABUDOWY = z({
  1: z({ nazwa: 'niska', wysokosc: '15–45 m', klasyRzedow: z([z({ n: 1 })]), zapasowe: z([]), pas: 8, rzedy: 9, wieze: false, oczka: 'pierzeja', wielkie: false }),
  2: z({ nazwa: 'średnia', wysokosc: '30–100 m', klasyRzedow: z([z({ w: 0.7, n: 0.3 }), z({ w: 1 })]), zapasowe: z(['n']), pas: 8, rzedy: 9, wieze: false, oczka: 'pierzeja', wielkie: false }),
  3: z({ nazwa: 'wysoka', wysokosc: '130–400 m', klasyRzedow: z([z({ h: 0.55, w: 0.45 }), z({ h: 1 })]), zapasowe: z(['w']), wieze: true, oczka: 'lz', wielkie: false }),
  4: z({ nazwa: 'MEGA', wysokosc: '350–650 m', klasyRzedow: z([z({ m: 0.65, h: 0.35 }), z({ m: 0.7, h: 0.3 }), z({ h: 0.6, m: 0.4 })]), zapasowe: z(['h']), wieze: true, oczka: 'lz', wielkie: true })
});
export const POZIOMY = z([1, 2, 3, 4]);

/**
 * Poziom miejsca w mieście — maleje od środka: MEGA (4) w centrum (koło placu planu do `centrum.r`) i w śródmieściu
 * (dawne megabudynki, centra i landmarki), wysoka (3) w dzielnicy mieszkaniowej (kwartały wieżowe), średnia (2) w
 * wewnętrznej części obrzeży (`rho` dzielnicy ≤ `rhoSrednia`), niska (1) na skraju miasta. `dz` = { typ: 'srodmiescie' |
 * 'mieszkaniowa' | 'obrzeza', rho } (dzielnica układu, `rho` — odległość jej punktu od środka miasta / promień).
 */
export function poziomMiejsca(dz, x, y, { centrum = null, rhoSrednia = 0.87 } = {}) {
  if (centrum && Math.hypot(x - centrum.x, y - centrum.y) <= centrum.r) return 4;
  const typ = dz?.typ;
  if (typ === 'srodmiescie') return 4;
  if (typ === 'mieszkaniowa') return 3;
  return (dz?.rho ?? 1) <= rhoSrednia ? 2 : 1;
}

/** Parametry zabudowy łukami dla poziomu (`zabudujStrefeLukami(…, { parametry })`): wagi klas w rzędach, ulica między rzędami, liczba rzędów. */
export function parametryPoziomu(poziom, baza = ZABUDOWA_LUKOW) {
  const p = POZIOMY_ZABUDOWY[poziom];
  return p ? { ...baza, klasyRzedow: p.klasyRzedow, klasyZapasowe: p.zapasowe, ...(p.pas ? { pas: p.pas } : {}), ...(p.rzedy ? { rzedyMaks: p.rzedy } : {}) } : baza;
}

/** Odmian kwartału z elementów na poziom (oczko wybiera z haszu) i pamięć szablonów (klucz: poziom, odmiana, wymiary, katalog). */
export const ODMIANY_KWARTALU = 6;
const _szablony = new Map();
const _kluczKatalogu = new WeakMap();

/**
 * KWARTAŁ Z ELEMENTÓW PIERZEI (pełne oczko siatki na poziomie 1 / 2): zabudowa łukami prostokąta `dl` × `gl` (rzut
 * kwartału oczka, 224 × 154 m) — pierzeja po obwodzie z zaokrąglonymi narożnikami, kolejne rzędy w głąb, bez wież.
 * `odmiana` (liczba całkowita) → jedna z `ODMIANY_KWARTALU` odmian. Wynik: budynki `zabudujStrefeLukami` w układzie oczka
 * (x wzdłuż u siatki, środek w (0, 0)) z polem `idx` elementu katalogu; liczone raz (pamięć).
 */
export function szablonKwartalu(poziom, odmiana, pierzeje, { dl = 224, gl = 154 } = {}) {
  let kk = _kluczKatalogu.get(pierzeje);
  if (!kk) { kk = pierzeje.map((e) => e.klocek).join(','); _kluczKatalogu.set(pierzeje, kk); }
  const o = ((odmiana % ODMIANY_KWARTALU) + ODMIANY_KWARTALU) % ODMIANY_KWARTALU;
  const klucz = `${poziom}|${o}|${dl}|${gl}|${kk}`;
  const gotowy = _szablony.get(klucz);
  if (gotowy) return gotowy;
  const idx = new Map(pierzeje.map((e) => [e.klocek, e.idx]));
  const w = zabudujStrefeLukami({ id: `kwartal-${poziom}-${o}`, ksztalt: prostokat(0, 0, 0, dl, gl) },
    { ziarno: 7919 * (o + 1) + poziom, pierzeje, wieze: [], parametry: parametryPoziomu(poziom), liczby: false });
  const wynik = Object.freeze(w.budynki.map((b) => Object.freeze({ ...b, idx: idx.get(b.klocek) ?? 0 })));
  _szablony.set(klucz, wynik);
  return wynik;
}
