// ============================================================
// RADAR 3D KOKPITU — PODKŁAD NA DYSKU: Słońce i planety jako koła, ring jako łuk (z kanałem lotu), pas jako blade pasmo,
// fala skanu X jako rosnący pierścień. Wszystko w płaszczyźnie dysku, przycięte do niego rachunkiem (`koloWDysku`), bez
// `clip` i bez pamięci podręcznej: podkład obraca się z kamerą, a kształtów w zasięgu jest kilka.
// ============================================================
import { RADAR_RGB } from '../radar/radarConfig.js';
import { radarColor } from '../radar/radarSymbols.js';
import { czoloFali, zRadaru } from './wejscie.js';
import { koloWDysku, rzutuj } from './rzut.js';

/** Najdłuższy odcinek łamanej [promienie dysku] i najwięcej odcinków na łuk. */
const KROK = 0.05, MAX_ODC = 128;

const k = { stan: 0, a0: 0, a1: 0, b0: 0, b1: 0 }, p = { X: 0, Y: 0, Z: 0 }, q = { x: 0, y: 0, s: 1 }, czolo = { r: 0, alfa: 0 };

/** Łuk okręgu (środek X, Y, promień ro) od kąta a0 do a1 jako łamana w bieżącej ścieżce; `od` — pierwszy punkt: moveTo. */
function luk(ctx, r, X, Y, ro, a0, a1, od) {
  const n = Math.max(3, Math.min(MAX_ODC, Math.ceil(Math.abs(a1 - a0) * ro / KROK)));
  for (let i = 0; i <= n; i++) {
    const a = a0 + (a1 - a0) * i / n;
    rzutuj(r, X + Math.cos(a) * ro, Y + Math.sin(a) * ro, 0, q);
    if (i === 0 && od) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
  }
}

/** Koło ∩ dysk jako obszar bieżącej ścieżki. */
function obszar(ctx, r, X, Y, ro) {
  koloWDysku(X, Y, ro, k);
  if (k.stan === 0) return false;
  if (k.stan === 1) luk(ctx, r, X, Y, ro, 0, Math.PI * 2, true);
  else if (k.stan === 2) luk(ctx, r, 0, 0, 1, 0, Math.PI * 2, true);
  else { luk(ctx, r, X, Y, ro, k.a0, k.a1, true); luk(ctx, r, 0, 0, 1, k.b0, k.b1, false); }
  ctx.closePath();
  return true;
}

/** Sam brzeg koła w dysku (bez odcinka po skraju dysku). */
function brzeg(ctx, r, X, Y, ro) {
  koloWDysku(X, Y, ro, k);
  if (k.stan !== 1 && k.stan !== 3) return false;
  luk(ctx, r, X, Y, ro, k.a0, k.a1, true);
  return true;
}

function kreska(ctx, rgb, alfa, lw) {
  ctx.lineWidth = lw;
  ctx.strokeStyle = radarColor(rgb, alfa);
  ctx.stroke();
}

/** Ring albo pas. Kanał lotu ringu zostaje czysty (jak droga), jego ściany są jaśniejsze. */
function pierscien(ctx, r, we, o, c, s, pokladRgb, wyp, rgb, kraw, lw) {
  const K = 1 / we.zasieg, kanal = o.kanal && o.kanal.pol * K > 0.02 ? o.kanal : null;
  zRadaru((o.x - we.okret.x) * K, (o.y - we.okret.y) * K, 0, c, s, p);
  const X = p.X, Y = p.Y;
  ctx.beginPath();
  if (!obszar(ctx, r, X, Y, o.rZew * K)) return;
  obszar(ctx, r, X, Y, o.rWew * K);
  if (kanal) { obszar(ctx, r, X, Y, (kanal.r + kanal.pol) * K); obszar(ctx, r, X, Y, (kanal.r - kanal.pol) * K); }
  ctx.fillStyle = radarColor(pokladRgb, wyp);
  ctx.fill('evenodd');
  ctx.beginPath();
  brzeg(ctx, r, X, Y, o.rZew * K);
  brzeg(ctx, r, X, Y, o.rWew * K);
  kreska(ctx, rgb, kraw, lw);
  if (!kanal) return;
  ctx.beginPath();
  brzeg(ctx, r, X, Y, (kanal.r + kanal.pol) * K);
  brzeg(ctx, r, X, Y, (kanal.r - kanal.pol) * K);
  kreska(ctx, rgb, Math.min(1, kraw * 1.5), lw);
}

/** Wieże na brzegu ringu: `W` — po trzy liczby [x, y w układzie gry, 1 wielka albo 0 na murze]. Małe kropki w barwie sojusznika, bez podpisów i bez namiaru; przy zasięgu ponad `MUR_DO` same wielkie. */
const MUR_DO = 20000, KROPKA = [0.95, 1.6];
function wieze(ctx, r, we, W, c, s) {
  const K = 1 / we.zasieg, u = we.kadr.u, od = we.zasieg > MUR_DO ? 1 : 0;
  for (let duza = od; duza < 2; duza++) {
    let ile = 0; ctx.beginPath();
    for (let i = 0; i < W.length; i += 3) {
      if (W[i + 2] !== duza) continue;
      zRadaru((W[i] - we.okret.x) * K, (W[i + 1] - we.okret.y) * K, 0, c, s, p);
      if (p.X * p.X + p.Y * p.Y > 0.96) continue;
      rzutuj(r, p.X, p.Y, 0, q);
      const b = Math.max(1, KROPKA[duza] * u * q.s);
      ctx.moveTo(q.x + b, q.y); ctx.arc(q.x, q.y, b, 0, Math.PI * 2); ile++;
    }
    if (!ile) continue;
    ctx.fillStyle = radarColor(RADAR_RGB.friendly, duza ? 0.8 : 0.6);
    ctx.fill();
  }
}

/** Podkład dysku. c, s — cosinus i sinus `we.theta`, lw — grubość cienkiej linii [px]. */
export function rysujPodklad(ctx, r, we, c, s, lw) {
  const T = we.teren, O = we.okret, K = 1 / we.zasieg;
  for (let i = 0; i < T.pasy.length; i++) pierscien(ctx, r, we, T.pasy[i], c, s, RADAR_RGB.rock, 0.1, RADAR_RGB.rock, 0.22, lw);
  for (let i = 0; i < T.kule.length; i++) {
    const o = T.kule[i];
    zRadaru((o.x - O.x) * K, (o.y - O.y) * K, 0, c, s, p);
    const X = p.X, Y = p.Y, ro = o.r * K, slonce = o.rodzaj === 'slonce', rgb = slonce ? RADAR_RGB.structure : RADAR_RGB.body;
    ctx.beginPath();
    if (!obszar(ctx, r, X, Y, ro)) continue;
    ctx.fillStyle = radarColor(rgb, slonce ? 0.4 : 0.24);
    ctx.fill();
    ctx.beginPath();
    if (brzeg(ctx, r, X, Y, ro)) kreska(ctx, rgb, slonce ? 0.9 : 0.7, lw);
  }
  for (let i = 0; i < T.pierscienie.length; i++) {
    const o = T.pierscienie[i];
    pierscien(ctx, r, we, o, c, s, RADAR_RGB.grid, 0.1, RADAR_RGB.structure, 0.5, lw);
    if (o.wieze) wieze(ctx, r, we, o.wieze, c, s);
  }
}

/** Fala skanu X: pas za czołem i ostre czoło. u — px na jednostkę projektu. */
export function rysujFale(ctx, r, we, c, s, u) {
  czoloFali(we.fala, czolo);
  if (!(czolo.alfa > 0) || !(czolo.r > 0)) return;
  const K = 1 / we.zasieg, F = we.fala;
  zRadaru((F.x - we.okret.x) * K, (F.y - we.okret.y) * K, 0, c, s, p);
  const X = p.X, Y = p.Y, ro = czolo.r * K;
  ctx.beginPath();
  if (obszar(ctx, r, X, Y, ro)) {
    if (ro > 0.12) obszar(ctx, r, X, Y, ro - 0.12);
    ctx.fillStyle = radarColor(RADAR_RGB.ping, 0.1 * czolo.alfa);
    ctx.fill('evenodd');
  }
  ctx.beginPath();
  if (!brzeg(ctx, r, X, Y, ro)) return;
  kreska(ctx, RADAR_RGB.ping, 0.28 * czolo.alfa, 3 * u);
  kreska(ctx, RADAR_RGB.ping, 0.95 * czolo.alfa, Math.max(1, 1.1 * u));
}
