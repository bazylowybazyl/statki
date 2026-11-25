// src/3d/zoneFx/zoneLoadingLook.js
//
// Efekty przejść strefy międzygwiezdnej — EKRAN ŁADOWANIA w wyglądzie przejścia (faza `hold` z przeładowaniem strony:
// przylot do innego układu, bitwa zaczęta na stronie układu). Core3D wtedy jeszcze nie działa, więc obraz rysuje
// STRONA na kanwie 2D, którą podaje (moduł nie dotyka DOM): `drawZoneLoading(ctx, w, h, stan)`.
//
//   • 'arrive'    — BLASK GWIAZDY układu celu (przekroczenie granicy układu — ruch kamery między skalami, bez
//                   tunelu): ciemna toń w barwie gwiazdy, blask od strony kursu (tam jest gwiazda); nazwa celu,
//                   klasa gwiazdy, właściciel, postęp.
//   • 'intercept' — TUNEL ZERWANY: smugi połamane na odcinki przesunięte w bok, zwalniają i drgają, barwa bandy;
//                   „PRZECHWYCENIE”, nazwa bandy, postęp.
//
// Ciągłość z zakryciem: ekran zaczyna od barwy zakrycia (`reveal` 0 → 1 odsłania obraz) i kończy nią (`exit` 0 → 1;
// blask gwiazdy przylotu kończy przenikaniem w obraz gry — kanwa przezroczysta), gdy gra wchodzi w fazę `in`. Barwa zakrycia dla tła strony: `zoneFxFlashCss`.
// Obraz jest funkcją stanu (czas ekranu `t`, ziarno) — bez `Math.random` i zegara.
import { ZONE_FX_STREAK_SPEED, ZONE_FX_TINT, ZONE_FX_STAR_TINT, zoneFxLook, newZoneFxLook } from './zoneFxLook.js';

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

/**
 * Barwa PEŁNEGO zakrycia błyskiem PO POŚCIE gry jako [r, g, b] 0…255 — `flashTint` jak w rekordzie wyglądu. Wzór
 * wnętrza czoła z nakładki (`zoneFxOverlay.js`: biel-błękit ↔ barwa × 1,3 + (1,25; 1,1; 0,95)) + przybliżenie postu:
 * bloom całego kadru (próg luminancji 0,9) mniej więcej potraja jasną barwę, potem ACES gry i sRGB.
 */
export function zoneFxFlashRgb(tint = ZONE_FX_TINT, flashTint = 0, soft = 0) {
  const base = [1.75, 2.0, 2.5];
  const hot = [1.25, 1.1, 0.95];
  const k = clamp01(flashTint);
  const q = clamp01(soft);
  // `soft` — miękki blask nakładki: środek = barwa^p × 0,6 + barwa × 0,06, p = 1 + 2,7 × najsłabsza składowa, pod progiem
  // bloomu (`ZONE_FX_COLORS.softGain`, `softLift`, `softSat` — zmiana tam = zmiana tutaj)
  const p = 1 + 2.7 * Math.max(1e-4, Math.min(num(tint[0], 1), num(tint[1], 1), num(tint[2], 1), 1));
  const c = base.map((b, i) => {
    const v = Math.max(1e-4, num(tint[i], 1));
    const flash = b + (v * 1.3 + hot[i] - b) * k;
    return flash + (Math.pow(v, p) * 0.6 + v * 0.06 - flash) * q;
  });
  const lum = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const bloom = 1 + 2 * sm(0.9, 1.0, lum);
  return c.map((v) => srgb(aces(v * bloom)));
}
export function zoneFxFlashCss(tint, flashTint, soft) {
  const [r, g, b] = zoneFxFlashRgb(tint, flashTint, soft);
  return `rgb(${r}, ${g}, ${b})`;
}

const HOLD_LOOK = newZoneFxLook();
const HOLD_REC = { kind: 'none', phase: 'hold', u: 0, t: 0, seed: 0, cover: 1, dirX: 0, dirY: -1, tintR: 1, tintG: 1, tintB: 1, reload: 0, p6: 0, p7: 0 };
/**
 * Barwa pełnego zakrycia przejścia w fazie `hold` jako napis CSS — dla STRONY, gdy obraz efektu nie ma jeszcze czym
 * zakryć kadru (obraz strefy w workerze niegotowy przy pierwszym włączeniu: bez tego w `hold` widać obraz zastępczy).
 * `rec` — rekord przejścia gry (pola płaskie; barwa sRGB 0…1, biel albo brak = bez barwy).
 */
export function zoneFxHoldCss(rec) {
  if (!rec) return 'rgb(0, 0, 0)';
  HOLD_REC.kind = rec.kind;
  const L = zoneFxLook(HOLD_REC, HOLD_LOOK);
  const white = rec.tintR > 0.995 && rec.tintG > 0.995 && rec.tintB > 0.995;
  const none = !(rec.tintR > 0 || rec.tintG > 0 || rec.tintB > 0);
  const tint = white || none
    ? (L.soft > 0 ? ZONE_FX_STAR_TINT : ZONE_FX_TINT)
    : [Math.pow(rec.tintR, 2.2), Math.pow(rec.tintG, 2.2), Math.pow(rec.tintB, 2.2)];
  if (L.tone > 0.5) return 'rgb(2, 4, 9)';
  return zoneFxFlashCss(tint, L.flashTint, L.soft);
}

/** Napisy ekranu ładowania przejścia (kanwa `drawZoneLoading` i zakrycie strony przed modułami — `zoneLoadingCoverCss`). */
export function zoneLoadingTexts(st) {
  const L = ZoneLoadingLook[st?.kind] || ZoneLoadingLook.arrive;
  return {
    head: L.broken ? 'PRZECHWYCENIE' : 'PRZYLOT DO UKŁADU',
    title: L.broken ? (st.bandName || 'Nieznana banda') : (st.targetName || 'Nieznany układ'),
    sub: L.broken ? 'tunel zerwany — wyjście z warpa' : [st.starClass, st.owner].filter(Boolean).join('  ·  ')
  };
}

/**
 * Tło ekranu ładowania przejścia jako napisy CSS — dla ZAKRYCIA strony po przeładowaniu (skrypt inline `index.html`,
 * od pierwszej klatki dokumentu, zanim moduły ruszą; liczy stara strona): `flash` — barwa błysku (początek ekranu,
 * koniec `out` starej strony), `tone` — to, co kanwa rysuje po odsłonięciu (winieta pod napisy, blask gwiazdy albo pas
 * tunelu, toń — bez smug), `base` — sama toń, `accent` — barwa napisu nagłówka i paska (przedrostek `rgba(r, g, b, `).
 * Te same liczby co `drawZoneLoading` przy `reveal` = 1 (`w`, `h` — rozmiar kadru [px CSS]).
 */
export function zoneLoadingCoverCss(st, w, h) {
  const L = ZoneLoadingLook[st?.kind] || ZoneLoadingLook.arrive;
  const tint = st.tint || (L.glow ? ZONE_FX_STAR_TINT : ZONE_FX_TINT);
  const [fr, fg, fb] = zoneFxFlashRgb(tint, L.flashTint, L.soft);
  const tr = Math.round(255 * Math.pow(clamp01(num(tint[0], 1)), 1 / 2.2));
  const tg = Math.round(255 * Math.pow(clamp01(num(tint[1], 1)), 1 / 2.2));
  const tb = Math.round(255 * Math.pow(clamp01(num(tint[2], 1)), 1 / 2.2));
  let dx = num(st.dirX);
  let dy = num(st.dirY, -1);
  const dl = Math.sqrt(dx * dx + dy * dy);
  if (dl > 1e-6) { dx /= dl; dy /= dl; } else { dx = 0; dy = -1; }
  const W = Math.max(1, num(w, 1280));
  const H = Math.max(1, num(h, 720));
  const cx = W / 2;
  const cy = H / 2;
  const R = 0.5 * Math.sqrt(W * W + H * H) + 40;
  const px = (v) => `${Math.round(v)}px`;
  const vig = `radial-gradient(circle ${px(Math.max(W, H) * 0.6)} at 50% 50%, rgba(0, 0, 0, 0.55) ${px(Math.min(W, H) * 0.08)}, rgba(0, 0, 0, 0) ${px(Math.max(W, H) * 0.6)})`;
  let base;
  let layer;
  if (L.glow) {
    base = `rgb(${Math.round(fr * 0.07 + 2)}, ${Math.round(fg * 0.07 + 2)}, ${Math.round(fb * 0.08 + 4)})`;
    const core = (v) => Math.round(v + (255 - v) * 0.55);
    const g = `rgba(${fr}, ${fg}, ${fb}, `;
    layer = `radial-gradient(circle ${px(R * 2.05)} at ${px(cx + dx * R * 1.05)} ${px(cy + dy * R * 1.05)}, rgba(${core(fr)}, ${core(fg)}, ${core(fb)}, 1) 0%, ${g}0.9) 16%, ${g}0.34) 40%, ${g}0.1) 70%, ${g}0) 100%)`;
  } else {
    base = `rgb(${L.bg[0]}, ${L.bg[1]}, ${L.bg[2]})`;
    // pas wzdłuż osi kursu: gradient w poprzek kursu, wzdłuż (−dy, dx) jak na kanwie (kąt CSS: 0deg = w górę, 90deg = w prawo)
    const deg = Math.round(Math.atan2(-dy, -dx) * 180 / Math.PI);
    const hot = `rgba(${L.bgHot[0]}, ${L.bgHot[1]}, ${L.bgHot[2]}, `;
    layer = `linear-gradient(${deg}deg, ${hot}0.75) 0%, ${hot}0.2) 30%, ${hot}0.06) 50%, ${hot}0.2) 70%, ${hot}0.75) 100%)`;
  }
  return {
    flash: `rgb(${fr}, ${fg}, ${fb})`,
    tone: `${vig}, ${layer}, ${base}`,
    base,
    accent: `rgba(${Math.min(255, tr + 40)}, ${Math.min(255, tg + 40)}, ${Math.min(255, tb + 40)}, `
  };
}

/** Bieg jasnego odcinka po pasku postępu [okresów na sekundę] — pasek nigdy nie stoi (postęp skacze rzadko: pas workera
 *  ~20 s na jednym procencie); zakrycie strony (`index.html`, `hf-wz-bieg`) biegnie w tym samym tempie. */
export const ZONE_LOADING_BAR_RUN_HZ = 0.45;

/** Wygląd na rodzaj przejścia (rejestr `ZoneLoadingLook[kind]` gry). */
export const ZoneLoadingLook = Object.freeze({
  arrive: Object.freeze({ glow: true, soft: 1, broken: false, flashTint: 1, streaks: 0, tintMix: 0.45, bg: [4, 9, 20], bgHot: [18, 38, 74] }),
  intercept: Object.freeze({ glow: false, soft: 0, broken: true, flashTint: 1, streaks: 170, tintMix: 0.85, bg: [14, 4, 5], bgHot: [70, 16, 12] })
});

const LAYERS = [
  { share: 0.5, width: 1, speed: 0.55, len: 0.3, alpha: 0.55, glow: 0 },
  { share: 0.33, width: 1.7, speed: 1.0, len: 0.46, alpha: 0.78, glow: 5 },
  { share: 0.17, width: 2.8, speed: 1.75, len: 0.66, alpha: 1, glow: 9 }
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
  const tint = st.tint || (L.glow ? ZONE_FX_STAR_TINT : ZONE_FX_TINT);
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
  const [fr, fg, fb] = zoneFxFlashRgb(tint, L.flashTint, L.soft);
  if (L.glow) {
    // Blask gwiazdy układu: ciemna toń w jej barwie, światło od strony kursu (gwiazda jest przed dziobem, daleko poza
    // kadrem), wolny oddech — obraz „pod blaskiem”, w który wjechała kamera strefy.
    ctx.fillStyle = `rgb(${Math.round(fr * 0.07 + 2)}, ${Math.round(fg * 0.07 + 2)}, ${Math.round(fb * 0.08 + 4)})`;
    ctx.fillRect(0, 0, w, h);
    const breath = 1 + 0.035 * Math.sin(t * 0.9);
    const gx = cx + dx * R * 1.05;
    const gy = cy + dy * R * 1.05;
    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, R * 2.05 * breath);
    const glow = `rgba(${fr}, ${fg}, ${fb}, `;
    const core = (v) => Math.round(v + (255 - v) * 0.55);
    g.addColorStop(0, `rgba(${core(fr)}, ${core(fg)}, ${core(fb)}, 1)`);
    g.addColorStop(0.16, glow + '0.9)');
    g.addColorStop(0.4, glow + '0.34)');
    g.addColorStop(0.7, glow + '0.1)');
    g.addColorStop(1, glow + '0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else {
    // Tło: ciemna toń z jaśniejszym pasem wzdłuż osi kursu (materia tunelu).
    ctx.fillStyle = `rgb(${L.bg[0]}, ${L.bg[1]}, ${L.bg[2]})`;
    ctx.fillRect(0, 0, w, h);
  }
  const band = ctx.createLinearGradient(cx - px * R, cy - py * R, cx + px * R, cy + py * R);
  const hot = `rgba(${L.bgHot[0]}, ${L.bgHot[1]}, ${L.bgHot[2]}, `;
  band.addColorStop(0, hot + '0.75)');
  band.addColorStop(0.3, hot + '0.2)');
  band.addColorStop(0.5, hot + '0.06)');
  band.addColorStop(0.7, hot + '0.2)');
  band.addColorStop(1, hot + '0.75)');
  if (!L.glow) {
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, w, h);
  }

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
      // Barwa smugi: biel-błękit (cieplejsza dla jasnych) z udziałem barwy celu.
      const warm = h2 * h2;
      const m = L.tintMix;
      const r = Math.round((150 + 105 * warm) * (1 - m) + Math.min(255, tr + 60 * warm) * m);
      const g = Math.round((190 + 60 * warm) * (1 - m) + Math.min(255, tg + 70 * warm) * m);
      const b = Math.round((255 - 20 * warm) * (1 - m) + Math.min(255, tb + 60 * warm) * m);
      const flick = L.broken ? 0.6 + 0.4 * Math.sin(t * (9 + 14 * h1) + h3 * 40) : 1;
      const style = `rgb(${Math.max(0, Math.min(255, r))}, ${Math.max(0, Math.min(255, g))}, ${Math.max(0, Math.min(255, b))})`;
      const alpha = Y.alpha * (0.4 + 0.6 * h2) * flick;
      const segs = L.broken ? 3 + Math.floor(h1 * 3) : 1;
      for (let s = 0; s < segs; s++) {
        const f0 = s / segs;
        const f1 = (s + (L.broken ? 0.7 : 1)) / segs;
        const off = L.broken ? (hash01(idx * 7 + s, seed + 9) - 0.5) * 64 * sm(0, 0.6, t + 0.2) : 0;
        const a0 = a - len / 2 + len * f0;
        const a1 = a - len / 2 + len * f1;
        const x0 = cx + dx * a0 + px * (v + off);
        const y0 = cy + dy * a0 + py * (v + off);
        const x1 = cx + dx * a1 + px * (v + off);
        const y1 = cy + dy * a1 + py * (v + off);
        ctx.strokeStyle = style;
        // poświata (szeroka, słaba) pod jasnymi smugami + rdzeń
        if (Y.glow > 0 && h2 > 0.45) {
          ctx.lineWidth = Y.glow;
          ctx.globalAlpha = alpha * 0.13;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
        }
        ctx.lineWidth = Y.width;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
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
    const { head, title, sub } = zoneLoadingTexts(st);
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
    // bieg: jasny odcinek przez cały tor (także nad wypełnieniem) — postęp stoi długo w jednym miejscu
    const run = (t * ZONE_LOADING_BAR_RUN_HZ) % 1;
    const rw = bw * 0.18;
    const r0 = Math.max(bx, bx - rw + run * (bw + rw));
    const r1 = Math.min(bx + bw, bx + run * (bw + rw));
    if (r1 > r0) {
      ctx.fillStyle = accent + '0.6)';
      ctx.fillRect(r0, by, r1 - r0, 2);
    }
    ctx.fillStyle = 'rgba(170, 186, 210, 0.85)';
    ctx.font = '400 11px system-ui, "Segoe UI", sans-serif';
    ctx.fillText(`${Math.round(progress * 100)}%`, cx, by + 20);
    ctx.globalAlpha = 1;
  }

  // Zakrycie jako CZOŁO wzdłuż kursu (nie przenikanie przez szarość): na starcie ekranu barwa zakrycia spływa za rufę
  // (`reveal`), przed fazą `in` nadchodzi od dziobu (`exit`). Blask gwiazdy (przylot): w obie strony od dziobu — tam
  // jest gwiazda (`reveal` — blask cofa się ku niej, `exit` — znów zalewa kadr).
  const soft = 0.7;
  const sweep = (front, behind) => {
    // `front` — położenie czoła wzdłuż kursu w jednostkach R (−1 rufa … +1 dziób); `behind`: błysk za czołem / przed nim
    const ax = cx + dx * (front - soft) * R;
    const ay = cy + dy * (front - soft) * R;
    const bx = cx + dx * front * R;
    const by = cy + dy * front * R;
    const gr = ctx.createLinearGradient(ax, ay, bx, by);
    gr.addColorStop(0, `rgba(${fr}, ${fg}, ${fb}, ${behind ? 1 : 0})`);
    gr.addColorStop(1, `rgba(${fr}, ${fg}, ${fb}, ${behind ? 0 : 1})`);
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, w, h);
  };
  if (reveal < 1) { if (L.glow) sweep(reveal * (2 + soft) - 1, false); else sweep(1 + soft - reveal * (2 + soft), true); }
  if (exit > 0) {
    if (L.glow) {
      // Blask gwiazdy: wyjście to PRZENIKANIE w obraz gry (kanwa robi się przezroczysta) — gra jest już w fazie `in`
      // i sama rysuje blask schodzący ku gwieździe; zalanie kadru barwą, a potem zdjęcie kanwy dawało przeskok obrazu.
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = sm(0, 1, exit);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
    } else sweep(1 + soft - exit * (2 + soft), false);
  }
  ctx.restore();
}
