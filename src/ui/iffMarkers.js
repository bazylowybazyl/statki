// src/ui/iffMarkers.js
//
// KWADRATY IFF okrętów w kadrze (2026-11-20, prośba użytkownika: „wrogowie — czerwona obramówka (kwadraty są ok),
// sojuszniczy — zielone, NPC neutralne (np. frachtowce) — niebieski, żeby to było bardziej czytelne”).
//
// Cienki, pełny kwadrat wokół kadłuba w barwie strony — te same barwy co radar kokpitu i skan X (`RADAR_RGB`).
// Bez podpisów (podpis daje skan X, kursor i cele misji). Kwadrat ma bok z DŁUGOŚCI kadłuba (stały przy obrocie
// okrętu) i gaśnie, gdy okręt wypełnia dużą część kadru (`fadeFrom` → `fadeTo` × krótszy bok ekranu) — nigdy nie
// rysuje ramki „na cały ekran”. Myśliwce i drony — mały kwadrat stałej wielkości.
//
// Kto dostaje kwadrat, rozstrzyga gra (blok „KWADRATY IFF” w index.html): okręty wyłączone z walki (hulk, w remoncie —
// src/game/outOfAction.js), cele misji (własna ramka — missionTargetMarkers.js), cele namierzone (celownik T),
// byty ukryte mgłą wojny i maskowaniem — bez kwadratu.
//
// Rzut dostarcza gra (`view.project(x, y, out, z)` → px kadru, `depth` ≤ 0 = za kamerą) — działa też z kamerą
// perspektywy. Myśliwiec na wysokości (myśliwce 3D, E5) — `add(…, z)`: kwadrat w rzucie z wysokością, tam gdzie widać
// bryłę maszyny (okręty z = 0). Bez alokacji w klatce: bufory typowane, dwa rysunki ścieżki na stronę.

import { RADAR_RGB } from './radar/radarConfig.js';

export const IFF_HOSTILE = 0;
export const IFF_FRIENDLY = 1;
export const IFF_NEUTRAL = 2;

/** Barwy stron (indeks = IFF_*). */
export const IFF_RGB = Object.freeze([RADAR_RGB.hostile, RADAR_RGB.friendly, RADAR_RGB.neutral]);

/** Strojenie (konsola: window.IffTune). Wymiary w px kadru. */
export const IFF_TUNE = {
  pad: 5,           // zapas wokół kadłuba
  minHalf: 9,       // najmniejszy półbok kwadratu okrętu (punkt z daleka)
  smallHalf: 5,     // myśliwiec, dron
  fadeFrom: 0.16,   // półbok ≥ fadeFrom × krótszy bok ekranu — kwadrat zaczyna gasnąć
  fadeTo: 0.26,     // … i znika (okręt wypełnia kadr, kwadrat by go tylko zasłaniał)
  alpha: 0.85,
  lineWidth: 1.25,
  shade: 0.45,      // ciemny obrys pod kreską (czytelność na jasnym tle)
  margin: 24        // poza kadrem o tyle px (plus półbok) — jeszcze liczony
};

const CAP = 1024;
// kolejność rysunku: neutralni pod spodem, wrogowie na wierzchu
const DRAW_ORDER = [IFF_NEUTRAL, IFF_FRIENDLY, IFF_HOSTILE];

/** Osobny egzemplarz na widok; bufory zostają między klatkami. */
export function createIffMarkers(tune = IFF_TUNE) {
  const xs = new Float32Array(CAP);
  const ys = new Float32Array(CAP);
  const hs = new Float32Array(CAP);
  const as = new Float32Array(CAP);
  const affs = new Uint8Array(CAP);
  let n = 0;
  let view = null;
  let W = 0;
  let H = 0;
  let minWH = 1;
  const p = { x: 0, y: 0, depth: 1 };
  const q = { x: 0, y: 0, depth: 1 };

  function rectPath(ctx, i) {
    // brzegi na środku piksela — kreska 1 px ostra
    const h = hs[i];
    const x0 = Math.round(xs[i] - h) + 0.5;
    const y0 = Math.round(ys[i] - h) + 0.5;
    const s = Math.round(2 * h);
    ctx.rect(x0, y0, s, s);
  }

  function strokeSet(ctx, aff, full) {
    // full: kwadraty z pełną alfą (jedna ścieżka); inaczej — wygaszane, każdy osobno
    const rgb = IFF_RGB[aff];
    const lw = tune.lineWidth;
    if (full) {
      ctx.beginPath();
      let any = false;
      for (let i = 0; i < n; i++) {
        if (affs[i] !== aff || as[i] < 0.999) continue;
        rectPath(ctx, i);
        any = true;
      }
      if (!any) return;
      ctx.strokeStyle = `rgba(0, 0, 0, ${tune.shade})`;
      ctx.lineWidth = lw + 2;
      ctx.stroke();
      ctx.strokeStyle = `rgba(${rgb}, ${tune.alpha})`;
      ctx.lineWidth = lw;
      ctx.stroke();
      return;
    }
    for (let i = 0; i < n; i++) {
      if (affs[i] !== aff || as[i] >= 0.999) continue;
      const a = as[i];
      ctx.beginPath();
      rectPath(ctx, i);
      ctx.strokeStyle = `rgba(0, 0, 0, ${(tune.shade * a).toFixed(3)})`;
      ctx.lineWidth = lw + 2;
      ctx.stroke();
      ctx.strokeStyle = `rgba(${rgb}, ${(tune.alpha * a).toFixed(3)})`;
      ctx.lineWidth = lw;
      ctx.stroke();
    }
  }

  return {
    tune,
    /** view: { W, H, project(x, y, out, z) } — początek klatki. */
    begin(v) {
      view = v;
      n = 0;
      W = Number(v?.W) || 0;
      H = Number(v?.H) || 0;
      minWH = Math.max(1, Math.min(W, H));
    },
    /**
     * Okręt w pozie świata (x, y); `half` — półbok kwadratu w jednostkach świata (połowa długości kadłuba);
     * `aff` — IFF_*; `small` — myśliwiec / dron (stały mały kwadrat); `z` — wysokość nad płaszczyzną gry (myśliwiec
     * 3D; okręt 0). true — kwadrat będzie narysowany.
     */
    add(x, y, half, aff, small = false, z = 0) {
      if (!view || n >= CAP || !(W > 0 && H > 0)) return false;
      view.project(x, y, p, z);
      if (!(p.depth > 0) || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
      let hp = tune.smallHalf;
      if (!small) {
        view.project(x + (Number(half) > 0 ? half : 0), y, q, z);    // ta sama wysokość co środek — bok nie rośnie z różnicą z
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const r = Number.isFinite(dx) && Number.isFinite(dy) ? Math.sqrt(dx * dx + dy * dy) : 0;
        hp = Math.max(tune.minHalf, r + tune.pad);
      }
      const m = tune.margin + hp;
      if (p.x < -m || p.x > W + m || p.y < -m || p.y > H + m) return false;
      const k0 = tune.fadeFrom * minWH;
      const k1 = tune.fadeTo * minWH;
      if (hp >= k1) return false;
      xs[n] = p.x;
      ys[n] = p.y;
      hs[n] = hp;
      as[n] = hp > k0 ? 1 - (hp - k0) / Math.max(1e-6, k1 - k0) : 1;
      affs[n] = aff === IFF_HOSTILE || aff === IFF_FRIENDLY ? aff : IFF_NEUTRAL;
      n++;
      return true;
    },
    count() { return n; },
    /** Rysunek zebranych kwadratów; zwraca ich liczbę. */
    draw(ctx) {
      if (!n) return 0;
      ctx.save();
      ctx.setLineDash([]);
      ctx.lineJoin = 'miter';
      ctx.lineCap = 'butt';
      for (let k = 0; k < DRAW_ORDER.length; k++) {
        strokeSet(ctx, DRAW_ORDER[k], true);
        strokeSet(ctx, DRAW_ORDER[k], false);
      }
      ctx.restore();
      return n;
    }
  };
}
