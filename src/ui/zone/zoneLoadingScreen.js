// src/ui/zone/zoneLoadingScreen.js
//
// EKRAN ŁADOWANIA PRZEJŚCIA STREFY po przeładowaniu strony w fazie `hold` (przylot do innego układu, bitwa zaczęta na
// stronie układu — SPEC § „Haki przejść (API)”): nowa strona zaczyna od `hold`, a Core3D jeszcze nie działa, więc
// obraz rysuje strona — kanwa 2D nad zwykłym ekranem ładowania, w wyglądzie efektu (`drawZoneLoading`,
// `src/3d/zoneFx/zoneLoadingLook.js`: 'arrive' — tunel, 'intercept' — tunel zerwany). Te same liczby co przejście
// sprzed przeładowania: ziarno, kierunek i barwa z rekordu sessionStorage (`{ kind, seed, params }`).
//
// Życie ekranu: start od barwy błysku (koniec `out` poprzedniej strony), tunel z napisami i postępem (pasek zwykłego
// ekranu ładowania — `#loading-fill`), a gdy gra wznowi przejście i wejdzie w `in` — błysk od dziobu i kanwa znika
// (pod nią gra ma wtedy kadr zakryty czołem błysku). Zabezpieczenia: brak rodzaju z wyglądem → nic; gra nie wznowiła
// przejścia → kanwa znika po schowaniu ekranu ładowania; limit awaryjny.
import { drawZoneLoading, ZoneLoadingLook, zoneFxFlashCss } from '../../3d/zoneFx/zoneLoadingLook.js';

export { zoneFxHoldCss } from '../../3d/zoneFx/zoneLoadingLook.js';

const EXIT_S = 0.4;
/** Wyjście przenikaniem w obraz gry (blask gwiazdy przylotu) — krótkie: zjada początek fazy `in`. */
const EXIT_GLOW_S = 0.3;
const HIDDEN_GRACE_S = 1.5;
const LIMIT_S = 180;

const hexLinear = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return null;
  const v = parseInt(m[1], 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255].map((c) => Math.pow(c, 2.2));
};

/**
 * @param {{ kind: string, seed: number, params: object } | null} rec — rekord przejścia z poprzedniej strony
 * @param {{ phase?: () => string | null, onStop?: () => void }} o — `phase()`: faza wznowionego przejścia gry ('hold',
 *   'in'…), null przed wznowieniem; po końcu przejścia cokolwiek innego niż 'hold'; `onStop()` — kanwa zdjęta (czasy
 *   startu strony, `podroz-gra.mjs --czasy`)
 * @returns {{ stop: Function } | null}
 */
export function startZoneLoadingScreen(rec, o = {}) {
  if (!rec || !ZoneLoadingLook[rec.kind] || typeof document === 'undefined') return null;
  const P = rec.params || {};
  const tint = hexLinear(P.tint) || undefined;
  const heading = Number.isFinite(P.heading) ? P.heading : null;
  const dirX = heading !== null ? Math.cos(heading) : Number(P.dirX) || 0;
  const dirY = heading !== null ? Math.sin(heading) : Number(P.dirY) || -1;
  const canvas = document.createElement('canvas');
  canvas.id = 'zone-loading';
  canvas.style.cssText = `position:fixed;inset:0;width:100%;height:100%;z-index:2147483000;pointer-events:none;background:${zoneFxFlashCss(tint, ZoneLoadingLook[rec.kind].flashTint, ZoneLoadingLook[rec.kind].soft)}`;
  (document.body || document.documentElement).appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const fill = () => document.getElementById('loading-fill');
  const loading = () => document.getElementById('loading');
  const st = {
    kind: rec.kind, t: 0, progress: 0, reveal: 0, exit: 0, seed: rec.seed >>> 0, dirX, dirY, tint,
    targetName: P.targetName ? String(P.targetName) : '', starClass: P.spectral ? `gwiazda ${P.spectral}` : '', owner: '',
    bandName: P.targetName ? String(P.targetName) : ''
  };
  let t0 = -1;
  let exitT0 = -1;
  let hiddenT0 = -1;
  let seenHold = false;
  let raf = 0;
  let alive = true;
  const stop = () => {
    if (!alive) return;
    alive = false;
    if (raf) cancelAnimationFrame(raf);
    canvas.remove();
    if (typeof o.onStop === 'function') { try { o.onStop(); } catch { /* znacznik czasu */ } }
  };
  const frame = (now) => {
    if (!alive) return;
    if (t0 < 0) t0 = now;
    const t = (now - t0) / 1000;
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const W = window.innerWidth;
    const H = window.innerHeight;
    const bw = Math.round(W * dpr);
    const bh = Math.round(H * dpr);
    if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
    // postęp: pasek zwykłego ekranu ładowania; koniec: gra weszła w `in` (albo ekran ładowania zniknął bez wznowienia)
    const f = fill();
    const pct = f ? parseFloat(f.style.width) : NaN;
    if (Number.isFinite(pct)) st.progress = Math.max(st.progress, pct / 100);
    const phase = typeof o.phase === 'function' ? o.phase() : null;
    if (phase === 'hold') seenHold = true;
    const le = loading();
    const hidden = !le || le.classList.contains('hidden');
    if (hidden && t > 1) { if (hiddenT0 < 0) hiddenT0 = t; } else hiddenT0 = -1;
    const ended = (seenHold && phase !== 'hold') || (phase && phase !== 'hold') || (hiddenT0 >= 0 && t - hiddenT0 > HIDDEN_GRACE_S) || t > LIMIT_S;
    if (ended && exitT0 < 0) {
      exitT0 = t;
      st.progress = 1;
      // wyjście przenikaniem (blask gwiazdy): tło kanwy nie może zostać barwą zakrycia — pod spodem ma być gra
      if (ZoneLoadingLook[rec.kind].glow) canvas.style.background = 'transparent';
    }
    st.t = t;
    st.reveal = Math.min(1, t / 0.5);
    st.exit = exitT0 >= 0 ? Math.min(1, (t - exitT0) / (ZoneLoadingLook[rec.kind].glow ? EXIT_GLOW_S : EXIT_S)) : 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawZoneLoading(ctx, W, H, st);
    if (st.exit >= 1) { stop(); return; }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return { stop };
}
