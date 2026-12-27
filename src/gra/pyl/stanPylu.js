// ============================================================
// NOWA GRA — PYŁ KOSMICZNY: stan po stronie gry (moduł czysty — bez three, DOM i okna; test `pylSwiata`).
//
// Wybór użytkownika (włączony / wyłączony, gęstość), widoczność pyłu z napędu (w skoku warp pył gaśnie płynnie — wygląd
// skoku należy do modułu napędu) i wpisy PRZEŁĄCZNIKÓW W GRZE (rejestr `ctx.przelaczniki`, panel F2 — decyzja
// użytkownika 2026-12-14: wariant do oceny = przełącznik w grze, nie parametr adresu).
// Strojenie obrazu (gęstość, jasność w spoczynku, długość smugi): JEDNO miejsce — `PYL_SWIATA_TUNE`
// w `src/3d/dust/pylSwiata.js`.
// ============================================================

/** Wybór bez rejestru przełączników (i wartości domyślne wpisów). */
export const PYL_DOMYSLNIE = Object.freeze({ wlaczony: true, gestosc: 'gesty' });

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

/**
 * Widoczność docelowa pyłu (0..1) z napędu: zwykły lot, dopalacz i hipercruise — 1; ładowanie skoku — gaśnie
 * z postępem ładowania; skok — 0; poza tym z prędkości okrętu (`tune.warpFade` × skala układu — rampa wyjścia ze skoku
 * oddaje pył, gdy okręt zwalnia). `naped` — migawka automatu napędu (`fiz.napedStan`) albo null.
 */
export function celWidocznosci(tune, naped, predkosc, skala = 1) {
  const s = Number(skala) > 0 ? Number(skala) : 1;
  const f = tune.warpFade;
  let k = 1 - smooth(f[0] * s, f[1] * s, Number.isFinite(predkosc) ? predkosc : 0);
  const w = naped && naped.warp;
  if (w) {
    if (w.state === 'active') k = 0;
    else if (w.state === 'charging') k *= 1 - clamp01((Number(w.charge) || 0) / Math.max(1e-3, Number(w.chargeTime) || 0));
  }
  return k;
}

/** Nad olbrzymem pył gaśnie, zanim okręt wejdzie w chmury: pełny od 120 km nad 1 barem, zero od 75 km w dół. `a` to migawka lotu. */
export const pylNadOlbrzymem = (a) => a?.gaz ? smooth(75000, 120000, a.h) : 1;

/** Wygładzenie widoczności (wykładniczo, stała `tau` [s]); dt ≤ 0 — bez zmiany. */
export function krokWidocznosci(vis, cel, dt, tau) {
  if (!(dt > 0)) return vis;
  if (!(tau > 0)) return cel;
  const v = vis + (cel - vis) * (1 - Math.exp(-dt / tau));
  return Math.abs(cel - v) < 1e-3 ? cel : v;
}
