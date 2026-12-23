// STANOWISKA DOKU (moduł czysty: bez three, DOM i okna): gdzie w porcie R01 staje okręt i którędy tam wlatuje.
//
// Dok to prosty, przelotowy korytarz. Osie doku: `d` — wzdłuż, od planety w kosmos (0 = początek posadzki od strony kanału), `b` — w bok od osi doku,
// `z` — wysokość nad płaszczyzną gry. Wymiary zmierzone na modelu portu (`assets/porty-c.glb`), oś wlotu i pochylnie w `scripts/blender/r01-stocznia.py`.

export const DOK_R01 = Object.freeze({
  os: 3110,             // [m] oś doku od osi portu (D01 w +X, D02 w −X)
  brama: 9850,          // [m] rygiel bramy od strony kosmosu
  wlot: 10620,          // [m] koniec posadzki
  kanal: -2060,         // [m] oś kanału ruchu po drugiej stronie doku
  polowa: 1166,         // [m] wolna połowa szerokości na wysokości okrętu
  postoj: 6000,         // [m] środek stanowiska: za suwnicą, pod otwartym niebem
  dno: -634             // [m] wierzch oznakowania posadzki
});
/** Okręt największy, jaki mieści się w doku z miejscem na ramiona [m]. */
export const NAJWIEKSZY = Object.freeze({ dl: 2300, szer: 1100 });

/** Wnęki w ścianach doku (`r01-stocznia.py`, co 1170 m): w połowie każdej, obok stałego manipulatora, stoi podajnik części. `u` — odległość jego wylotu od osi doku. */
export const WNEKI = Object.freeze({ od: 985, krok: 1170, bok: -250, z: 470, u: 1300, ile: 8 });
/** Miejsce podajnika wzdłuż doku, najbliższe punktowi `d`. */
export const wneka = (d) => WNEKI.od + WNEKI.bok + WNEKI.krok * Math.max(0, Math.min(WNEKI.ile - 1, Math.round((d - WNEKI.od - WNEKI.bok) / WNEKI.krok)));

/** Port R01 w scenie { x, y, kurs } → stanowiska { id, nazwa, x, y, kat } w scenie; `kat` — kierunek w kosmos (oś `d`). */
export function stanowiskaR01(port) {
  const c = Math.cos(port.kurs), s = Math.sin(port.kurs);
  return [['D01', 1], ['D02', -1]].map(([id, strona]) => ({ id, nazwa: `Dok ${id}`, x: port.x + strona * DOK_R01.os * c, y: port.y + strona * DOK_R01.os * s, kat: port.kurs + Math.PI / 2 }));
}
/** Te same stanowiska w układzie fizyki (`u` = początek fizyki { X, Y } w scenie): same liczby, dla rozkazu do rdzenia. */
export const daneDoku = (port, u) => stanowiskaR01(port).map((m) => ({ ...m, x: m.x - u.X, y: m.y - u.Y }));

/** Punkt świata → osie doku `m`, wy { d, b }. Bok dodatni leży na prawo od kierunku w kosmos (+X portu). */
export function doDoku(m, x, y, wy) {
  const c = Math.cos(m.kat), s = Math.sin(m.kat), dx = x - m.x, dy = y - m.y;
  wy.d = dx * c + dy * s; wy.b = dx * s - dy * c;
  return wy;
}
/** Osie doku → świat, wy { x, y }. */
export function zDoku(m, d, b, wy) {
  const c = Math.cos(m.kat), s = Math.sin(m.kat);
  wy.x = m.x + d * c + b * s; wy.y = m.y + d * s - b * c;
  return wy;
}

/** Ile czego obsługuje okręt tej wielkości: pary uchwytów, ramiona na burtę, przewody na burtę. */
export function obsluga(dl) {
  return dl < 300 ? { uchwyty: 2, ramiona: 1, przewody: 1 } : dl < 900 ? { uchwyty: 2, ramiona: 2, przewody: 1 } : { uchwyty: 3, ramiona: 3, przewody: 1 };
}
