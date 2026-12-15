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
//  • tarcza, która zeszła z kadru, oddaje slot (chyba że pęka);
//  • GRACZ i POLE POKAZANE mają pierwszeństwo bezwzględne (rozstrzygnięcie 2026-12-15): bez limitu przydziałów na klatkę,
//    bez zapasu i bez ochrony świeżo obudzonych — wypierają najlżejszą tarczę, która nie pęka i nie jest gracza / pokazana.
// `przydzielSlot` / `zwolnijSlot` to PRAWDZIWA ścieżka puli obrazu (`obraz.js` dokłada tylko skutki na GPU) — testy wołają je.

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

/** Kandydat z pierwszeństwem bezwzględnym (gracz, pole pokazane). */
export function pierwszy(r) { return !!r.gracz || r.show > 0; }

/**
 * Slot dla kandydata `r` przy zajętości `slotRek` (tablica: rekord albo null): wolny → jego numer; pełna pula → numer
 * slotu do wyparcia albo −1 (nikt nie jest dość lekki albo wszyscy chronieni). `wymus` (pęknięcie) i kandydat
 * z pierwszeństwem — bez zapasu i bez ochrony świeżo obudzonych (pękające dalej chronione; kandydat z pierwszeństwem nie
 * wypiera innego z pierwszeństwem).
 */
export function wybierzSlot(slotRek, r, czas, wymus = false, P = PRIORYTET_SLOTOW) {
  const wolny = slotRek.indexOf(null);
  if (wolny >= 0) return wolny;
  const pr = pierwszy(r), bezOchrony = wymus || pr;
  let najslabszy = -1, wMin = Infinity;
  for (let s = 0; s < slotRek.length; s++) {
    const o = slotRek[s];
    if (!o || o === r || pekaTrwa(o, czas)) continue;
    if (pr && pierwszy(o)) continue;
    if (!bezOchrony && (czas - o.budzonyT < P.ochrona || czas - o.slotT < P.ochronaPrzydzialu)) continue;
    const w = wagaSlotu(o, czas, P);
    if (w < wMin) { wMin = w; najslabszy = s; }
  }
  if (najslabszy < 0) return -1;
  if (!bezOchrony && !(wagaSlotu(r, czas, P) > wMin * P.zapas)) return -1;
  return najslabszy;
}

/** Stan puli slotów: zajętość, budżet przydziałów klatki, liczniki, dziennik ostatnich wyparć (stały pierścień rekordów). */
export function utworzPuleSlotow(n, dziennik = 24) {
  return {
    slotRek: new Array(n).fill(null), przydzialyKlatki: 0, przydzialy: 0, wyparte: 0, wyparty: null,
    dz: Array.from({ length: dziennik }, () => ({ t: 0, nowy: 0, wyparty: 0, wN: 0, wW: 0, pxN: 0, pxW: 0, wiekN: 0, wiekW: 0, wymus: false })),
    dzN: 0
  };
}

/**
 * PRZYDZIAŁ (prawdziwa ścieżka obrazu): `obudz` — prawdziwe obudzenie (trafienie, pęknięcie) ustawia `budzonyT` = teraz
 * PRZED wyborem; pętla budzenia tarczy już obudzonej podaje false (inaczej kandydat miał zawsze wiek 0 i ważył kilka razy
 * więcej niż tarcze w slotach). Warunek kadru (`moznaPrzydzielic`) — z bieżących `naEkranie` / `rPx` rekordu. Zwraca
 * numer slotu albo −1; wyparty rekord (albo null) w `P.wyparty` — wołający zwalnia jego zasoby.
 */
export function przydzielSlot(P, r, czas, wymus = false, obudz = true, PR = PRIORYTET_SLOTOW) {
  P.wyparty = null;
  if (obudz) r.budzonyT = czas;
  if (r.slot >= 0) return r.slot;
  if (!moznaPrzydzielic(r, PR)) return -1;
  if (!wymus && !pierwszy(r) && P.przydzialyKlatki >= PR.przydzialyNaKlatke) return -1;
  const s = wybierzSlot(P.slotRek, r, czas, wymus, PR);
  if (s < 0) return -1;
  const o = P.slotRek[s];
  if (o) {
    const d = P.dz[P.dzN++ % P.dz.length];
    d.t = czas; d.nowy = r.ok ? r.ok.id : -1; d.wyparty = o.ok ? o.ok.id : -1; d.wN = wagaSlotu(r, czas, PR); d.wW = wagaSlotu(o, czas, PR);
    d.pxN = r.rPx; d.pxW = o.rPx; d.wiekN = czas - r.budzonyT; d.wiekW = czas - o.budzonyT; d.wymus = wymus;
    o.slot = -1; P.wyparte++; P.wyparty = o;
  }
  P.przydzialyKlatki++; P.przydzialy++;
  P.slotRek[s] = r; r.slot = s; r.slotT = czas;
  return s;
}

/** Zwolnienie slotu rekordu (spokój, zejście z kadru, koniec okrętu). Zwraca numer zwolnionego slotu albo −1. */
export function zwolnijSlot(P, r) {
  if (r.slot < 0) return -1;
  const s = r.slot;
  if (P.slotRek[s] === r) P.slotRek[s] = null;
  r.slot = -1;
  return s;
}

/** Dziennik ostatnich wyparć (narzędzia) — kopia, od najstarszego. */
export function dziennikWyparc(P) {
  const n = Math.min(P.dzN, P.dz.length), o = [];
  for (let i = 0; i < n; i++) o.push({ ...P.dz[(P.dzN - n + i) % P.dz.length] });
  return o;
}
