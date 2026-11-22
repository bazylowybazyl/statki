// src/3d/tsl/pochylenieFg.js
//
// POCHYLENIE PERSPEKTYWY FG W KAMERZE ORTHO („widok gry” z przesadą — docs/OPIS-miasto-3d.md § 9–10): kamera FG gry
// patrzy prosto w dół z wysokości Hc = (h / 2) / tg(17,5°) / zoom = górna krawędź ortho / tg, więc punkt na wysokości
// z leży na ekranie w środku kadru + odstęp · Hc / (Hc − z). W passie ortho wierzchołek daje ten obraz wyjściem
// clip = (c.xy, c.z · s, c.w · s), s = 1 − g · z / Hc: xy jak w perspektywie z przesadą g, głębia bez zmian, varyingi
// poprawne perspektywicznie. Przesada „z oddaleniem”: 1× przy Hc ≤ nearHc, g przy Hc ≥ farHc, pomiędzy po log Hc.
//
// Ten sam wzór liczy miasto 3D (src/3d/hullCity3D/hullCity3D.tsl.js — leanParams / leanS, strojenie
// HULL_CITY3D_TUNE.lean*); mostek 3D (bridge3D.tsl.js) bierze go stąd z tymi samymi liczbami (LEAN_FG_DEFAULTS),
// a CPU (okna mostków na warstwie FG — kamera perspektywy, wysokość × g) — `leanFgGain`. Wyłączone (on = 0) — obraz
// dokładnie jak bez pochylenia (select, nie mnożenie przez 1).
import { cameraProjectionMatrix, clamp, float, log2, max, mix, step } from 'three/tsl';

/** Strojenie wspólne z miastem 3D (HULL_CITY3D_TUNE: leanGain, leanByZoom, leanNearHc, leanFarHc, leanMinS). */
export const LEAN_FG_DEFAULTS = Object.freeze({
  gain: 6, byZoom: true, nearHc: 1200, farHc: 7000, minS: 0.15, tanHalfFov: Math.tan(17.5 * Math.PI / 180)
});

/**
 * Przesada pochylenia przy wysokości kamery FG `hc` (CPU, lustro shadera): `lean` = { on, gain, byZoom, nearHc,
 * farHc } (brakujące — LEAN_FG_DEFAULTS); wyłączone — 1.
 */
export function leanFgGain(hc, lean) {
  if (!lean?.on) return 1;
  const D = LEAN_FG_DEFAULTS;
  const gain = Number.isFinite(lean.gain) ? Math.max(0, lean.gain) : D.gain;
  if (!(lean.byZoom ?? D.byZoom)) return gain;
  const near = lean.nearHc ?? D.nearHc, far = lean.farHc ?? D.farHc;
  const t = Math.max(0, Math.min(1, Math.log2(Math.max(hc, 1) / near) / Math.max(Math.log2(far / near), 1e-3)));
  return Math.max(0, 1 + (gain - 1) * t);
}

/** Wysokość kamery FG [j.] przy zoomie kamery gry i wysokości widoku [px CSS] (Core3D.syncCamera). */
export function leanFgCameraHeight(viewH, zoom) {
  return (viewH / 2) / LEAN_FG_DEFAULTS.tanHalfFov / Math.max(1e-6, zoom);
}

/**
 * Parametry pochylenia w Fn wierzchołka. `uLean` = (wł. 0 / 1, przesada g, z oddaleniem 0 / 1, najmniejsze s),
 * `uLeanZ` = (Hc bliskie, Hc dalekie, tg ½ FOV kamery FG, —). Zwraca { on, hcEff } (zmienne): on = wł. × kamera ortho,
 * hcEff = Hc / g (wysokość kamery „wirtualnej”).
 */
export function leanFgParams(uLean, uLeanZ) {
  const ortho = step(0.5, cameraProjectionMatrix.element(3).w);
  const on = float(0).toVar();
  on.assign(uLean.x.mul(ortho));
  // ortho: P[1][1] = 1 / górna krawędź → Hc = 1 / (P[1][1] · tg)
  const hc = float(1).toVar();
  hc.assign(float(1.0).div(max(cameraProjectionMatrix.element(1).y.mul(uLeanZ.z), 1e-6)));
  const t = clamp(log2(max(hc, 1.0).div(uLeanZ.x)).div(max(log2(uLeanZ.y.div(uLeanZ.x)), 1e-3)), 0.0, 1.0);
  const g = float(1).toVar();
  g.assign(max(mix(uLean.y, float(1.0).add(uLean.y.sub(1.0).mul(t)), uLean.z), 0.0));
  const hcEff = float(1).toVar();
  hcEff.assign(hc.div(max(g, 1e-4)));
  return { on, hcEff };
}

/** s pochylenia dla wysokości z nad płaszczyzną okrętu (1 — bez pochylenia; najmniejsze — uLean.w). */
export function leanFgS(lean, uLean, z) {
  return max(uLean.w, float(1.0).sub(z.div(lean.hcEff)));
}
