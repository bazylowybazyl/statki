// STANOWISKA DOKU (moduł czysty: bez three, DOM i okna): gdzie staje okręt i którędy tam wlatuje. Porty mają różne doki, więc każde stanowisko niesie swoje
// wymiary (`w`, kształt `WYMIARY_R01`); bez nich obowiązuje dok portu R01. Drugi rodzaj to gniazdo stoczni wojskowej (`GNIAZDO_W`): małe, z jednym wylotem.
//
// Dok R01 to prosty, przelotowy korytarz. Osie doku: `d` — wzdłuż, od planety w kosmos (0 = początek posadzki od strony kanału), `b` — w bok od osi doku,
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
export const wneka = (d, W = WNEKI) => W.od + W.bok + W.krok * Math.max(0, Math.min(W.ile - 1, Math.round((d - W.od - W.bok) / W.krok)));

/**
 * Wymiary i zasady stanowiska. `brama`, `wlot`, `kanal`, `polowa`, `postoj`, `dno` jak w `DOK_R01`; `pion` — pół wolnej wysokości; `tylem` — jeden wylot: okręt stoi dziobem na zewnątrz
 * i cofa się na miejsce; `zapas` — tyle za wylotem najpierw staje na osi; `naOsi`, `wysokosc` — tyle może się od niej różnić przy wlocie; `strefa` — skąd można prosić o dok
 * [przed bramą, za kanałem, w bok, w pionie], `widok` — skąd widać panel [przed bramą, w bok, w pionie]; `lot` — prędkości i przyspieszenia prowadzenia [m/s, m/s², °/s, °/s²];
 * `bron` — czy jest suwnica do wymiany broni.
 */
export const WYMIARY_R01 = Object.freeze({ ...DOK_R01, pion: 520, tylem: false, najwiekszy: NAJWIEKSZY, wneki: WNEKI, bron: true, zapas: 420, naOsi: 150, wysokosc: 110,
  strefa: Object.freeze([7600, 2300, 2100, 1500]), widok: Object.freeze([12000, 3200, 2600]), lot: Object.freeze({ vD: 460, aD: 150, vB: 230, aB: 95, vZ: 150, aZ: 80, obrot: 15, aObrot: 9 }) });
/** Gniazdo na okręt patrolowy albo niszczyciel w stoczni wojskowej. `d` = 0 to tylna ściana, wylot jest 520 m dalej. */
export const GNIAZDO_W = Object.freeze({ os: 0, brama: 520, wlot: 520, kanal: 520, polowa: 128, postoj: 345, dno: -95, pion: 84, tylem: true, najwiekszy: Object.freeze({ dl: 332, szer: 150 }),
  wneki: Object.freeze({ od: 117, krok: 152, bok: 0, z: 61, u: 169, ile: 3 }), bron: false, zapas: 170, naOsi: 26, wysokosc: 26,
  strefa: Object.freeze([2600, 0, 700, 500]), widok: Object.freeze([4200, 1300, 900]), lot: Object.freeze({ vD: 95, aD: 34, vB: 60, aB: 26, vZ: 44, aZ: 24, obrot: 26, aObrot: 17 }) });
export const wymiary = (m) => m?.w ?? WYMIARY_R01;

/** Port R01 w scenie { x, y, kurs } → stanowiska { id, nazwa, x, y, kat } w scenie; `kat` — kierunek w kosmos (oś `d`). */
export function stanowiskaR01(port) {
  const c = Math.cos(port.kurs), s = Math.sin(port.kurs);
  return [['D01', 1], ['D02', -1]].map(([id, strona]) => ({ id, nazwa: `Dok ${id}`, x: port.x + strona * DOK_R01.os * c, y: port.y + strona * DOK_R01.os * s, kat: port.kurs + Math.PI / 2 }));
}
/** Te same stanowiska w układzie fizyki (`u` = początek fizyki { X, Y } w scenie): same liczby, dla rozkazu do rdzenia. */
export const wFizyce = (miejsca, u) => miejsca.map((m) => ({ ...m, x: m.x - u.X, y: m.y - u.Y }));
export const daneDoku = (port, u) => wFizyce(stanowiskaR01(port), u);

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

/** Gniazdo gracza w stoczni wojskowej: `punkt(x, b)` → scena { x, y, kurs }, `kurs` — wzdłuż obwodu, z ruchem w kanale. `p` — `STOCZNIA_W.pirs`. */
export function gniazdaStoczni(p, punkt, ile = 1) {
  const w = GNIAZDO_W; return Array.from({ length: ile }, (_, i) => { const q = punkt(p.wylot - w.wlot, p.b - i * p.co); return { id: `N${i + 1}`, nazwa: `Gniazdo N${i + 1}`, x: q.x, y: q.y, kat: q.kurs, w }; });
}
/** Czy okręt o obrysie `ob` mieści się na stanowisku. */
export const miesciSie = (ob, m) => { const N = wymiary(m).najwiekszy; return ob.x1 - ob.x0 <= N.dl && ob.y1 - ob.y0 <= N.szer; };

/** Ile czego obsługuje okręt tej wielkości: pary uchwytów, ramiona na burtę, przewody na burtę. */
export function obsluga(dl) {
  return dl < 300 ? { uchwyty: 2, ramiona: 1, przewody: 1 } : dl < 900 ? { uchwyty: 2, ramiona: 2, przewody: 1 } : { uchwyty: 3, ramiona: 3, przewody: 1 };
}
