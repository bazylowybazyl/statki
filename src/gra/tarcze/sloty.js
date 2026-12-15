// NOWA GRA — PRZYDZIAŁ SLOTÓW PULI TARCZ (moduł czysty: bez three, DOM i Core3D; test `tests/tarczeObraz.test.mjs`).
//
// Dawne priorytety (`shield3D.js`: `acquireSlot`, `releaseSlot`, `processEntity`) + rozstrzygnięcia prowadzącej (2026-12-15):
//  • slot dostaje tarcza OBUDZONA, widoczna w kadrze i nie mniejsza niż `minPx` promienia na ekranie (dawne 9 px);
//  • najwyżej `przydzialyNaKlatke` nowych przydziałów na klatkę (pęknięcie — poza limitem, jak dawne `acquireSlot(rec, true)`);
//  • pełna pula wypiera tarczę o NAJMNIEJSZEJ wadze: waga = promień na ekranie / (1 + czas od obudzenia), a nad nią
//    pierwszeństwo GRACZA i POLA POKAZANEGO; wyparcie tylko, gdy kandydat waży wyraźnie więcej (× `zapas`, dawne 1,5);
//  • nie wypiera się tarczy, która pęka (do końca animacji), była obudzona w ostatnich `ochrona` s albo dostała slot
//    w ostatnich `ochronaPrzydzialu` s — bez tego tarcze obudzone ponad pojemność puli wypierały się nawzajem co klatkę
//    i każdy przydział zerował stan płytek (żar, fala, ciało miękkie);
//  • tarcza, która zeszła z kadru, oddaje slot (chyba że pęka).

export const PRIORYTET_SLOTOW = Object.freeze({
  minPx: 9,                  // px — promień pola na ekranie, poniżej którego tarcza nie dostaje slotu
  zapas: 1.5,                // wyparcie tylko przez tarczę ważącą × zapas więcej
  ochrona: 0.35,             // s — tarcza obudzona tak niedawno nie jest wypierana
  ochronaPrzydzialu: 0.5,    // s — świeżo przydzielony slot nie jest odbierany
  przydzialyNaKlatke: 3,
  wagaGracza: 1e9,
  wagaPokazanej: 1e8
});

/** Pęknięcie w toku (animacja trwa). */
export function pekaTrwa(r, czas) { return r.pekT >= 0 && czas < r.pekKoniec; }

/** Waga tarczy w puli (większa — ważniejsza). Rekord: { gracz, show, naEkranie, rPx, budzonyT }. */
export function wagaSlotu(r, czas, P = PRIORYTET_SLOTOW) {
  const ekran = r.naEkranie ? r.rPx / (1 + Math.max(0, czas - r.budzonyT)) : 0;
  return (r.gracz ? P.wagaGracza : 0) + (r.show > 0 ? P.wagaPokazanej : 0) + ekran;
}

/** Tarcza może w ogóle dostać slot (w kadrze i dość duża; gracz i pole pokazane — w kadrze). */
export function moznaPrzydzielic(r, P = PRIORYTET_SLOTOW) {
  return !!r.naEkranie && (r.rPx >= P.minPx || r.gracz || r.show > 0);
}

/**
 * Slot dla kandydata `r` przy zajętości `slotRek` (tablica: rekord albo null): wolny → jego numer; pełna pula → numer
 * slotu do wyparcia albo −1 (nikt nie jest dość lekki albo wszyscy chronieni). `wymus` (pęknięcie) — bez zapasu
 * i bez ochrony świeżo obudzonych (pękające dalej chronione).
 */
export function wybierzSlot(slotRek, r, czas, wymus = false, P = PRIORYTET_SLOTOW) {
  const wolny = slotRek.indexOf(null);
  if (wolny >= 0) return wolny;
  let najslabszy = -1, wMin = Infinity;
  for (let s = 0; s < slotRek.length; s++) {
    const o = slotRek[s];
    if (!o || o === r || pekaTrwa(o, czas)) continue;
    if (!wymus && (czas - o.budzonyT < P.ochrona || czas - o.slotT < P.ochronaPrzydzialu)) continue;
    const w = wagaSlotu(o, czas, P);
    if (w < wMin) { wMin = w; najslabszy = s; }
  }
  if (najslabszy < 0) return -1;
  if (!wymus && !(wagaSlotu(r, czas, P) > wMin * P.zapas)) return -1;
  return najslabszy;
}
