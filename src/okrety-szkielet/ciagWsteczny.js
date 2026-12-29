// CIĄG WSTECZNY (prośba użytkownika 2026-12-23: „do silników ciąg wsteczny, zamykające się silniki”). Przy hamowaniu (S)
// osłony domykają wyloty silników głównych, a gaz uchodzi szczeliną przed nimi do przodu i na boki. Przy planecie to one
// hamują: dopóki silniki się nie zamkną, S działa słabo, więc hamowanie narasta i trwa kilka sekund razem z podnoszeniem
// pancerza, a nie jest szarpnięciem. W walce w próżni hamulec zostaje z tabeli lotu, bo z niego liczą drogę autopilot i AI. Czysty moduł, wspólny dla sterów pilota i automatu podróży.
export const REWERS = Object.freeze({
  zamyka: 0.8, otwiera: 0.5,   // [s] pełny ruch osłon
  odpala: 0.72,                // od tego domknięcia gaz idzie do przodu
  bezNich: 0.25, zNimi: 0.75,  // hamulec przy planecie w udziale tabeli: przed domknięciem i po nim
  pelnyOd: 40, pelnyDo: 100,   // [m/s] przy małej prędkości pełny hamulec, żeby okręt stawał w miejscu
  dobieg: 6                    // [m/s²] dodatek do hamowania stóp
});

/** Jeden krok osłon: `s` — stan lotu po `krokLotu`, `moze` — silniki pracują i ster ma pilot albo autopilot, `strefa` — planeta. */
export function krokRewersu(s, dt, moze, strefa = null) {
  const a = strefa?.stan, chce = moze && s.hamulec && !s.ciagGlowny && !a?.rozbity;
  s.rewers = Math.min(1, Math.max(0, s.rewers + (chce ? dt / REWERS.zamyka : -dt / REWERS.otwiera)));
  const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy + s.vz * s.vz), dziala = chce && s.rewers >= REWERS.odpala;
  // Prawie stojący okręt tylko się dotrzymuje, cofanie idzie na pół mocy.
  s.ciagWstecz = dziala ? s.ciag * (s.wsteczny ? 0.5 : Math.min(1, v / 45)) : 0;
  if (!a) return;
  a.rewers = s.rewers;
  // `krokLotu` zahamował już pełną siłą z tabeli, więc oddajemy nadwyżkę. Nigdy nie rozpędza ponad prędkość sprzed kroku.
  if (!s.hamulec || !(a.reczny || strefa.hamowanie) || a.naGruncie || a.wbity || v < REWERS.pelnyOd) return;
  const szybko = Math.min(1, (v - REWERS.pelnyOd) / (REWERS.pelnyDo - REWERS.pelnyOd));
  const udzial = REWERS.bezNich + (REWERS.zNimi - REWERS.bezNich) * (chce ? s.rewers : 0);
  const k = 1 + szybko * (1 - udzial) * s.naped.brakeAccel * s.ciag * dt / v;
  s.vx *= k; s.vy *= k; s.vz *= k;
}
