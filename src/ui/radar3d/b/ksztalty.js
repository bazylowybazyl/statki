// ============================================================
// RADAR 3D · B — KSZTAŁTY KONTAKTÓW: grot jak papierowy samolot (bryła z grzbietem, dwa skrzydła, światło z góry i z lewej),
// ośmiościan stacji, drobnica (rakiety, wraki, paczki). Tylko ścieżki Canvas 2D, bez alokacji na wywołanie.
//
// GROT leży na płaszczyźnie lotu i celuje w stronę, w którą kontakt jedzie po tarczy, ale widać go bardziej z góry niż
// samą tarczę (KAT_GROTU): pod kątem tarczy statek lecący w głąb byłby płaską kreską bez czytelnego dziobu.
// ROZPOZNANY — pełny, dwutonowy; NIEROZPOZNANY — sam obrys z ciemnym środkiem. Barwa — strona, wielkość — klasa.
// ============================================================
import { RADAR_RGB } from '../../radar/radarConfig.js';
import { radarSymbolSize } from '../../radar/radarSymbols.js';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

/** Pochylenie samego grotu [od pionu]. */
const KAT_GROTU = 47 * DEG;
const COS = Math.cos(KAT_GROTU), SIN = Math.sin(KAT_GROTU);
/** Bryła grotu w półdługościach: dziób, ogon skrzydeł, rozpiętość, koniec grzbietu (wcięcie między skrzydłami) i jego wysokość. */
const DZIOB = 1.2, OGON = -0.84, SKRZYDLO = 0.68, GRZBIET = -0.4, WYS = 0.27;
/** Wysokość grzbietu tylko dla światła — skrzydła różnią się tonem mocniej, niż wynika z płaskiej bryły. */
const WYS_SWIATLA = 0.62;
/** Światło (X w prawo, Y w głąb, Z w górę; długość 1) i rozproszone: ciemniejsze skrzydło ma zostać barwą, nie czernią. */
const SX = -0.56, SY = 0.26, SZ = 0.786, ROZPROSZONE = 0.42;
/** Normalna prawego skrzydła w osiach (przód, prawo, góra) — z bryły wyżej; lewe ma przeciwny znak osi „prawo”. */
const N_P = (() => {
  const a = [GRZBIET - DZIOB, 0, WYS_SWIATLA], b = [OGON - DZIOB, SKRZYDLO, 0];
  const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) * (n[2] < 0 ? -1 : 1);
  return [n[0] / l, n[1] / l, n[2] / l];
})();

const STOPNI = 24;
/** Tony jednej barwy od cienia do blasku: napisy barw gotowe od startu. */
function rampa(rgb) {
  const [r, g, b] = rgb.split(',').map(Number), out = [];
  for (let i = 0; i <= STOPNI; i++) {
    const t = i / STOPNI;
    // 0 — cień (22% barwy), 0,6 — sama barwa, 1 — barwa rozjaśniona bielą
    const k = t < 0.6 ? 0.22 + 0.78 * t / 0.6 : 1, w = t < 0.6 ? 0 : (t - 0.6) / 0.4 * 0.62;
    const m = (v) => Math.round((v * k) * (1 - w) + 255 * w);
    out.push(`rgb(${m(r)}, ${m(g)}, ${m(b)})`);
  }
  return { rgb, tony: out };
}
export const RAMPY = Object.freeze({
  hostile: rampa(RADAR_RGB.hostile), friendly: rampa(RADAR_RGB.friendly), neutral: rampa(RADAR_RGB.neutral), unknown: rampa(RADAR_RGB.unknown),
  derelict: rampa(RADAR_RGB.derelict), wreck: rampa(RADAR_RGB.wreck), loot: rampa(RADAR_RGB.loot), pod: rampa(RADAR_RGB.pod), body: rampa(RADAR_RGB.body),
  missileHostile: rampa(RADAR_RGB.missileHostile), missileFriendly: rampa(RADAR_RGB.missileFriendly),
  own: rampa(RADAR_RGB.own), objective: rampa(RADAR_RGB.objective), nav: rampa(RADAR_RGB.nav),
  // neutralny, który leci inaczej niż ruch wokół: ten sam błękit, dużo jaśniejszy
  inny: rampa('176, 208, 255')
});

/** Barwa kontaktu: strona albo rodzaj (te same barwy co tarcza 2D i znaczniki w świecie). */
export function rampaSladu(slad) {
  switch (slad.kind) {
    case 'missile': return slad.aff === 'hostile' ? RAMPY.missileHostile : RAMPY.missileFriendly;
    case 'wreck': return RAMPY.wreck;
    case 'loot': return RAMPY.loot;
    case 'pod': return RAMPY.pod;
    case 'body': return RAMPY.body;
    default: return RAMPY[slad.aff] || RAMPY.unknown;
  }
}

/** Półdługość grotu [u] z klasy (nierozpoznany — tylko tyle, ile zdradza echo: okręt kapitałowy albo zwykły). */
export function wielkoscGrotu(slad) {
  return 1.4 * radarSymbolSize(slad.kind, slad.classified ? slad.cls : '', slad.capital);
}

const stopien = (s) => (s <= 0 ? 0 : s >= 1 ? STOPNI : Math.round(s * STOPNI));

export const OBWODKA = 'rgba(3, 5, 8, 0.9)';
const WNETRZE = 'rgba(6, 11, 18, 0.88)';

/**
 * Grot symbolu `i` z zestawu `S` (`rzut.js`): miejsce x, y, półdługość m [px], dziób w kierunku kx, ky na płótnie, jasność
 * jas (pod tarczą ciemniej) i blysk (rozjaśnienie 0–1). pusty — sam obrys, S.ob — obwódka [px], obw — jej barwa.
 */
export function grot(ctx, S, i, r, pusty, obw = OBWODKA) {
  const x = S.x[i], y = S.y[i], q = S.m[i], jas = S.jas[i], blysk = S.blysk[i], ob = S.ob;
  // kierunek płótna → kierunek w płaszczyźnie grotu widzianej pod KAT_GROTU
  let fx = S.kx[i], fy = -S.ky[i] / COS;
  const l = Math.sqrt(fx * fx + fy * fy);
  if (l > 1e-6) { fx /= l; fy /= l; } else { fx = 0; fy = 1; }
  // prawa burta = przód obrócony o −90°: (fy, −fx)
  const px = q * fx, py = -q * fy * COS, bx = q * SKRZYDLO * fy, by = q * SKRZYDLO * fx * COS;
  const nx = x + DZIOB * px, ny = y + DZIOB * py;
  const ox = x + OGON * px, oy = y + OGON * py;
  const gx = x + GRZBIET * px, gy = y + GRZBIET * py - q * WYS * SIN;
  ctx.beginPath();
  ctx.moveTo(nx, ny);
  ctx.lineTo(ox - bx, oy - by);
  ctx.lineTo(gx, gy);
  ctx.lineTo(ox + bx, oy + by);
  ctx.closePath();
  ctx.strokeStyle = obw;
  if (pusty) {
    ctx.lineWidth = 3.4 * ob;
    ctx.stroke();
    ctx.fillStyle = WNETRZE;
    ctx.fill();
    ctx.strokeStyle = r.tony[stopien(jas * 0.72 + blysk * 0.4)];
    ctx.lineWidth = 1.4 * ob;
    ctx.stroke();
    return;
  }
  ctx.lineWidth = 2 * ob;
  ctx.stroke();
  // światło na skrzydłach
  const a = N_P[0] * (fx * SX + fy * SY) + N_P[2] * SZ, b = N_P[1] * (fy * SX - fx * SY);
  const pr = r.tony[stopien((ROZPROSZONE + (1 - ROZPROSZONE) * Math.max(0, a + b)) * jas + blysk * 0.5)];
  const le = r.tony[stopien((ROZPROSZONE + (1 - ROZPROSZONE) * Math.max(0, a - b)) * jas + blysk * 0.5)];
  // dalsze skrzydło pierwsze (by < 0 — prawa burta wyżej na płótnie, czyli dalej)
  const p1 = by < 0 ? 1 : -1;
  ctx.fillStyle = p1 > 0 ? pr : le;
  ctx.beginPath();
  ctx.moveTo(nx, ny);
  ctx.lineTo(ox + p1 * bx, oy + p1 * by);
  ctx.lineTo(gx, gy);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = p1 > 0 ? le : pr;
  ctx.beginPath();
  ctx.moveTo(nx, ny);
  ctx.lineTo(ox - p1 * bx, oy - p1 * by);
  ctx.lineTo(gx, gy);
  ctx.closePath();
  ctx.fill();
}

/** Stacja `i`: ośmiościan — cztery widoczne ściany w czterech tonach. */
export function osmioscian(ctx, S, i, r) {
  const x = S.x[i], y = S.y[i], q = S.m[i], jas = S.jas[i], b = S.blysk[i] * 0.5, h = q * 1.05, w = q * 0.95, sx = x + q * 0.14, sy = y + q * 0.36;
  ctx.beginPath();
  ctx.moveTo(x, y - h); ctx.lineTo(x + w, y); ctx.lineTo(x, y + h); ctx.lineTo(x - w, y);
  ctx.closePath();
  ctx.strokeStyle = OBWODKA;
  ctx.lineWidth = 2 * S.ob;
  ctx.stroke();
  for (let k = 0; k < 4; k++) {
    ctx.fillStyle = r.tony[stopien(SCIANY[k] * jas + b)];
    ctx.beginPath();
    ctx.moveTo(x, k < 2 ? y - h : y + h); ctx.lineTo(k & 1 ? x + w : x - w, y); ctx.lineTo(sx, sy);
    ctx.closePath();
    ctx.fill();
  }
}
const SCIANY = [0.92, 0.6, 0.46, 0.26];

/** Drobnica `i`: rakieta — kreska wzdłuż lotu, wrak — ✕, paczka / kapsuła / dron / skała — kropka. */
export function drobnica(ctx, S, i, rodzaj, r) {
  const x = S.x[i], y = S.y[i], q = S.m[i], barwa = r.tony[stopien(0.62 * S.jas[i] + 0.5 * S.blysk[i])];
  if (rodzaj === 'missile') {
    const kx = S.kx[i], ky = S.ky[i], l = Math.sqrt(kx * kx + ky * ky) || 1, dx = kx / l * q, dy = ky / l * q;
    ctx.strokeStyle = barwa;
    ctx.lineWidth = Math.max(1, q * 0.42);
    ctx.beginPath();
    ctx.moveTo(x - dx, y - dy); ctx.lineTo(x + dx, y + dy);
    ctx.stroke();
  } else if (rodzaj === 'wreck') {
    const a = q * 0.6, b = a * 0.72;
    ctx.strokeStyle = barwa;
    ctx.lineWidth = Math.max(1, q * 0.3);
    ctx.beginPath();
    ctx.moveTo(x - a, y - b); ctx.lineTo(x + a, y + b);
    ctx.moveTo(x + a, y - b); ctx.lineTo(x - a, y + b);
    ctx.stroke();
  } else {
    ctx.fillStyle = barwa;
    ctx.beginPath();
    ctx.arc(x, y, q * 0.62, 0, TAU);
    ctx.fill();
  }
}
