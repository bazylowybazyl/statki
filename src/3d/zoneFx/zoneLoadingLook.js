// src/3d/zoneFx/zoneLoadingLook.js
//
// Efekty przejść strefy międzygwiezdnej — EKRAN ŁADOWANIA w wyglądzie przejścia (faza `hold` z przeładowaniem strony:
// przylot do innego układu, bitwa zaczęta na stronie układu). Core3D wtedy jeszcze nie działa, więc obraz rysuje
// STRONA na kanwie 2D, którą podaje (moduł nie dotyka DOM): `drawZoneLoading(ctx, w, h, stan)`.
//
//   • 'arrive'    — TUNEL: smugi równoległe do kursu płyną przeciw niemu (barwy i kierunek jak koniec `out`:
//                   biel-błękit z udziałem barwy gwiazdy celu); nazwa celu, klasa gwiazdy, właściciel, postęp.
//   • 'intercept' — TUNEL ZERWANY: smugi połamane na odcinki przesunięte w bok, zwalniają i drgają, barwa bandy;
//                   „PRZECHWYCENIE”, nazwa bandy, postęp.
//
// Ciągłość z błyskiem: ekran zaczyna od barwy błysku (`reveal` 0 → 1 odsłania tunel) i kończy nią (`exit` 0 → 1),
// zanim gra odsłoni pierwszą klatkę fazą `in`. Barwa błysku dla tła strony: `zoneFxFlashCss`.
// Obraz jest funkcją stanu (czas ekranu `t`, ziarno) — bez `Math.random` i zegara.
import { ZONE_FX_STREAK_SPEED, ZONE_FX_TINT } from './zoneFxLook.js';

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const num = (x, d = 0) => (Number.isFinite(x) ? x : d);
const sm = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Hasz 0…1 z liczb całkowitych (lowbias32). */
function hash01(a, b = 0) {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const aces = (x) => clamp01((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14));
const srgb = (x) => Math.round(255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055));

/** Barwa błysku po poście gry (ACES + sRGB) jako [r, g, b] 0…255 — `flashTint` jak w rekordzie wyglądu. */
export function zoneFxFlashRgb(tint = ZONE_FX_TINT, flashTint = 0) {
  const base = [1.75, 2.0, 2.5];
  const k = clamp01(flashTint);
  return base.map((b, i) => srgb(aces(b + (num(tint[i], 1) * 2.4 + 0.16 - b) * k)));
}
export function zoneFxFlashCss(tint, flashTint) {
  const [r, g, b] = zoneFxFlashRgb(tint, flashTint);
  return `rgb(${r}, ${g}, ${b})`;
}

/** Wygląd na rodzaj przejścia (rejestr `ZoneLoadingLook[kind]` gry). */
export const ZoneLoadingLook = Object.freeze({
  arrive: Object.freeze({ broken: false, flashTint: 0.4, streaks: 150, bg: [4, 9, 20], bgHot: [16, 34, 66] }),
  intercept: Object.freeze({ broken: true, flashTint: 0.85, streaks: 120, bg: [14, 4, 5], bgHot: [58, 14, 12] })
});

const LAYERS = [
  { share: 0.5, width: 1, speed: 0.55, len: 0.28, alpha: 0.42 },
  { share: 0.33, width: 1.7, speed: 1.0, len: 0.42, alpha: 0.62 },
  { share: 0.17, width: 2.8, speed: 1.75, len: 0.6, alpha: 0.85 }
];

/**
 * Ekran ładowania przejścia.
 * @param {CanvasRenderingContext2D} ctx — kanwa strony (transformacja: 1 jednostka = 1 px CSS)
 * @param {number} w @param {number} h — rozmiar [px CSS]
 * @param {{ kind: string, t: number, progress: number, reveal?: number, exit?: number, seed?: number, dirX?: number,
 *   dirY?: number, tint?: number[], targetName?: string, starClass?: string, owner?: string, bandName?: string }} st
 */
export function drawZoneLoading(ctx, w, h, st) {
  const L = ZoneLoadingLook[st.kind] || ZoneLoadingLook.arrive;
  const t = Math.max(0, num(st.t));
  const reveal = clamp01(num(st.reveal, 1));
  const exit = clamp01(num(st.exit));
  const progress = clamp01(num(st.progress));
  const seed = (num(st.seed) | 0) >>> 0;
  const tint = st.tint || ZONE_FX_TINT;
  let dx = num(st.dirX);
  let dy = num(st.dirY, -1);
  const dl = Math.sqrt(dx * dx + dy * dy);
  if (dl > 1e-6) { dx /= dl; dy /= dl; } else { dx = 0; dy = -1; }
  const px = -dy;
  const py = dx;
  const cx = w / 2;
  const cy = h / 2;
  const R = 0.5 * Math.sqrt(w * w + h * h) + 40;
  const tr = Math.round(255 * Math.pow(clamp01(num(tint[0], 1)), 1 / 2.2));
  const tg = Math.round(255 * Math.pow(clamp01(num(tint[1], 1)), 1 / 2.2));
  const tb = Math.round(255 * Math.pow(clamp01(num(tint[2], 1)), 1 / 2.2));

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  // Tło: ciemna toń z jaśniejszym pasem wzdłuż osi kursu (materia tunelu).
  ctx.fillStyle = `rgb(${L.bg[0]}, ${L.bg[1]}, ${L.bg[2]})`;
  ctx.fillRect(0, 0, w, h);
  const band = ctx.createLinearGradient(cx - px * R, cy - py * R, cx + px * R, cy + py * R);
  const hot = `rgba(${L.bgHot[0]}, ${L.bgHot[1]}, ${L.bgHot[2]}, `;
  band.addColorStop(0, hot + '0.75)');
  band.addColorStop(0.3, hot + '0.2)');
  band.addColorStop(0.5, hot + '0.06)');
  band.addColorStop(0.7, hot + '0.2)');
  band.addColorStop(1, hot + '0.75)');
  ctx.fillStyle = band;
  ctx.fillRect(0, 0, w, h);

  // Smugi: przepływ przeciw kursowi; w tunelu zerwanym zwalniają do dryfu i łamią się na odcinki.
  const flow = L.broken ? ZONE_FX_STREAK_SPEED * (0.06 * t + 0.5 * (1 - Math.exp(-t * 1.6))) : ZONE_FX_STREAK_SPEED * t;
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  let idx = 0;
  for (let li = 0; li < LAYERS.length; li++) {
    const Y = LAYERS[li];
    const n = Math.round(L.streaks * Y.share);
    const period = 2 * R + 900;
    for (let i = 0; i < n; i++, idx++) {
      const h0 = hash01(idx, seed + 1);
      const h1 = hash01(idx, seed + 2);
      const h2 = hash01(idx, seed + 3);
      const h3 = hash01(idx, seed + 4);
      // W poprzek: gęściej przy bokach kadru (oś kursu czytelna — tam tekst).
      const side = h0 < 0.5 ? -1 : 1;
      const v = side * (0.06 + 0.94 * Math.sqrt(h1)) * R;
      const len = Y.len * R * (0.5 + h2);
      let a = (h3 * period - flow * Y.speed * (0.8 + 0.4 * h2)) % period;
      if (a < 0) a += period;
      a -= period / 2;
      const warm = h2 * h2;
      const r = Math.round(150 + 105 * warm + (tr - 200) * 0.45);
      const g = Math.round(190 + 60 * warm + (tg - 200) * 0.45);
      const b = Math.round(255 - 20 * warm + (tb - 200) * 0.45);
      const flick = L.broken ? 0.55 + 0.45 * Math.sin(t * (9 + 14 * h1) + h3 * 40) : 1;
      ctx.strokeStyle = `rgb(${Math.max(0, Math.min(255, r))}, ${Math.max(0, Math.min(255, g))}, ${Math.max(0, Math.min(255, b))})`;
      ctx.lineWidth = Y.width;
      ctx.globalAlpha = Y.alpha * (0.35 + 0.65 * h2) * flick;
      const segs = L.broken ? 3 + Math.floor(h1 * 3) : 1;
      for (let s = 0; s < segs; s++) {
        const f0 = s / segs;
        const f1 = (s + (L.broken ? 0.72 : 1)) / segs;
        const off = L.broken ? (hash01(idx * 7 + s, seed + 9) - 0.5) * 46 * sm(0, 0.6, t + 0.2) : 0;
        const a0 = a - len / 2 + len * f0;
        const a1 = a - len / 2 + len * f1;
        ctx.beginPath();
        ctx.moveTo(cx + dx * a0 + px * (v + off), cy + dy * a0 + py * (v + off));
        ctx.lineTo(cx + dx * a1 + px * (v + off), cy + dy * a1 + py * (v + off));
        ctx.stroke();
      }
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;

  // Winieta pod napisy.
  const vg = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.08, cx, cy, Math.max(w, h) * 0.6);
  vg.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  vg.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);

  // Napisy: wchodzą po odsłonięciu tunelu, gasną przed błyskiem wyjścia.
  const ta = sm(0.35, 1, reveal) * (1 - sm(0, 0.5, exit));
  if (ta > 0.01) {
    const accent = `rgba(${Math.min(255, tr + 40)}, ${Math.min(255, tg + 40)}, ${Math.min(255, tb + 40)}, `;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const head = L.broken ? 'PRZECHWYCENIE' : 'SKOK DO UKŁADU';
    const title = L.broken ? (st.bandName || 'Nieznana banda') : (st.targetName || 'Nieznany układ');
    const sub = L.broken
      ? 'tunel zerwany — wyjście z warpa'
      : [st.starClass, st.owner].filter(Boolean).join('  ·  ');
    ctx.globalAlpha = ta;
    ctx.fillStyle = accent + '0.85)';
    ctx.font = '600 12px system-ui, "Segoe UI", sans-serif';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '4px';
    ctx.fillText(head, cx, cy - 34);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '1px';
    ctx.fillStyle = 'rgba(240, 246, 255, 0.97)';
    ctx.font = '300 44px system-ui, "Segoe UI", sans-serif';
    ctx.fillText(title, cx, cy + 14);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    if (sub) {
      ctx.fillStyle = 'rgba(190, 205, 228, 0.9)';
      ctx.font = '400 14px system-ui, "Segoe UI", sans-serif';
      ctx.fillText(sub, cx, cy + 42);
    }
    // Postęp: cienka linia + procent.
    const bw = Math.min(360, w * 0.4);
    const bx = cx - bw / 2;
    const by = cy + 74;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(bx, by, bw, 2);
    ctx.fillStyle = accent + '0.95)';
    ctx.fillRect(bx, by, bw * progress, 2);
    ctx.fillStyle = 'rgba(170, 186, 210, 0.85)';
    ctx.font = '400 11px system-ui, "Segoe UI", sans-serif';
    ctx.fillText(`${Math.round(progress * 100)}%`, cx, by + 20);
    ctx.globalAlpha = 1;
  }

  // Błysk: start ekranu (po błysku końca `out`) i wyjście (przed fazą `in`).
  const white = Math.max(1 - reveal, exit);
  if (white > 0.002) {
    ctx.globalAlpha = white;
    ctx.fillStyle = zoneFxFlashCss(tint, L.flashTint);
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
