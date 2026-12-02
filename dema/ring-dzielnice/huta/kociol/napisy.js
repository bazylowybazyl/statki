// HUTA — KOCIOŁ: ATLAS NAPISÓW SZABLONOWYCH (jedna tekstura dla wszystkich kotłów).
//
// Napisy i numery maluje się szablonem: krój wąski, gruby, z mostkami (pionowe przerwy w literach z zamkniętym okiem).
// Atlas to jeden kanał krycia z miękkim brzegiem (rozmycie ~ pole odległości): materiał progiem z szumem robi ostry brzeg
// przy każdym zbliżeniu i wytarcia farby. Układ atlasu jest czystą tabelą (testy i bryła czytają prostokąty bez kanwy).
//
// EGZEMPLARZE: cyfry 0–9 leżą w jednym rzędzie o równej szerokości komórki, nazwy metali w kolumnie o równej wysokości —
// bryła wskazuje komórkę zerową, a materiał przesuwa ją o numer kotła albo o metal z uniformu obiektu
// (`NAPISY.digitStep`, `NAPISY.metalStep` w jednostkach uv). Jedna siatka, jeden graf, trzy różne kotły.
import * as THREE from 'three';
import { createCanvas2D } from '../../../../src/3d/canvas2d.js';

const W = 2048;
const H = 1024;
const DIGIT_W = 128;
const DIGIT_H = 256;
const WORD_H = 128;
const METAL_W = 512;

/** Nazwy metali w kolejności egzemplarzy baterii (uniform `egz.y`). */
export const METAL_NAMES = Object.freeze(['STAL', 'MIEDŹ', 'GLIN']);

const cells = {};
const put = (id, text, x, y, w, h, opts = {}) => { cells[id] = Object.freeze({ id, text, x, y, w, h, ...opts }); };
for (let d = 0; d < 10; d++) put(`d${d}`, String(d), d * DIGIT_W, 0, DIGIT_W, DIGIT_H);
METAL_NAMES.forEach((t, i) => put(`metal${i}`, t, 0, DIGIT_H + i * WORD_H, METAL_W, WORD_H));
put('piec', 'PIEC', 1280, 0, 512, 256);
put('strzalka', '>', 1792, 0, 256, 256, { arrow: true });
put('wsad', 'WSAD', 512, 256, 512, WORD_H);
put('ruda', 'RUDA', 1024, 256, 512, WORD_H);
put('odciag', 'ODCIĄG', 1536, 256, 512, WORD_H);
put('zerog', 'POLE 0 g', 512, 384, 512, WORD_H);
put('uwaga', 'UWAGA ŻAR', 1024, 384, 512, WORD_H);
put('serwis', 'SERWIS', 1536, 384, 512, WORD_H);
put('tlen', 'TLEN', 512, 512, 512, WORD_H);
put('chlodz', 'CHŁODZENIE', 1024, 512, 512, WORD_H);
put('zuzel', 'ŻUŻEL', 1536, 512, 512, WORD_H);
put('sektor', 'SEKTOR 7 · HUTA', 0, 640, 1024, WORD_H);
put('nosnosc', 'NOŚNOŚĆ 360 t', 1024, 640, 512, WORD_H);
put('gaz', 'GAZ', 1536, 640, 512, WORD_H);
put('kreski', '', 0, 768, 1024, WORD_H, { ticks: true });
put('ramka', '', 1024, 768, 256, 256, { frame: true });
put('wytop', 'KOMORA WYTOPU', 1280, 768, 768, WORD_H);
put('cewki', 'ZASILANIE CEWEK', 0, 896, 1024, WORD_H);

export const NAPISY = Object.freeze({
  W, H,
  cells: Object.freeze(cells),
  /** przesunięcie uv o jedną cyfrę (w poziomie) i o jeden metal (w pionie) */
  digitStep: DIGIT_W / W,
  metalStep: WORD_H / H
});

/** Prostokąt uv komórki: [u0, v0, u1, v1] (v = 0 u góry kanwy — jak próbkuje WGSL). */
export function cellUV(id) {
  const c = cells[id];
  if (!c) throw new Error(`napisy: brak komórki „${id}”`);
  return [c.x / W, c.y / H, (c.x + c.w) / W, (c.y + c.h) / H];
}
/** Stosunek szerokości do wysokości komórki. */
export const cellAspect = (id) => cells[id].w / cells[id].h;

const FONT = '"Bahnschrift Condensed", "Bahnschrift", "Arial Narrow", "Roboto Condensed", Impact, "Arial Black", Arial, sans-serif';

/** Rysuje jedną komórkę: tekst dopasowany do pola, mostki szablonu w każdym znaku. */
function drawCell(ctx, c) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(c.x, c.y, c.w, c.h);
  ctx.clip();
  ctx.fillStyle = '#fff';
  const pad = Math.round(c.h * 0.1);
  if (c.ticks) {
    // podziałka: kreski co 32 px, co czwarta dłuższa
    for (let i = 0; i * 32 < c.w; i++) ctx.fillRect(c.x + i * 32 + 12, c.y + pad, 8, (i % 4 === 0 ? c.h : c.h * 0.55) - 2 * pad);
  } else if (c.frame) {
    // narożniki pola (znacznik miejsca): cztery kątowniki
    const t = 18; const l = 84; const p = 26;
    for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const x = c.x + (sx ? c.w - p - l : p);
      const y = c.y + (sy ? c.h - p - t : p);
      ctx.fillRect(x, y, l, t);
      ctx.fillRect(c.x + (sx ? c.w - p - t : p), c.y + (sy ? c.h - p - l : p), t, l);
    }
  } else if (c.arrow) {
    // szewron kierunku (grot w +u)
    ctx.beginPath();
    const x0 = c.x + c.w * 0.2; const x1 = c.x + c.w * 0.8; const ym = c.y + c.h / 2; const hh = c.h * 0.36; const t = c.w * 0.2;
    ctx.moveTo(x0, ym - hh); ctx.lineTo(x0 + t, ym - hh); ctx.lineTo(x1, ym); ctx.lineTo(x0 + t, ym + hh); ctx.lineTo(x0, ym + hh); ctx.lineTo(x1 - t, ym);
    ctx.closePath();
    ctx.fill();
  } else {
    const size = c.h - 2 * pad;
    ctx.font = `700 ${size}px ${FONT}`;
    ctx.textBaseline = 'alphabetic';
    const chars = [...c.text];
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const gap = size * 0.07;
    const total = widths.reduce((a, b) => a + b, 0) + gap * (chars.length - 1);
    // znak wypełnia pole: wąski krój rozciąga się najwyżej × 1,3 (cyfry w polu 1 : 2)
    const sx = Math.min(1.3, (c.w - 2 * pad * 0.6) / total);
    const m = ctx.measureText('H');
    const asc = m.actualBoundingBoxAscent || size * 0.72;
    const baseY = c.y + c.h / 2 + asc / 2;
    let x = c.x + (c.w - total * sx) / 2;
    for (let i = 0; i < chars.length; i++) {
      const w = widths[i] * sx;
      ctx.save();
      ctx.translate(x, baseY);
      ctx.scale(sx, 1);
      ctx.fillText(chars[i], 0, 0);
      ctx.restore();
      // mostek szablonu: pionowa przerwa w środku znaku (nie w spacji, kropce i wąskich znakach)
      if (chars[i].trim() && widths[i] > size * 0.3) {
        const bw = Math.max(3, size * 0.045);
        ctx.clearRect(x + w / 2 - bw / 2, c.y, bw, c.h * 0.5);
        if ('0OQDB8'.includes(chars[i])) ctx.clearRect(x + w / 2 - bw / 2, c.y, bw, c.h);
      }
      x += w + gap * sx;
    }
  }
  ctx.restore();
}

/** Kanwa atlasu (albo null bez kanwy 2D — Node). */
export function drawAtlasCanvas() {
  let canvas = null;
  try { canvas = createCanvas2D(W, H); } catch { canvas = null; }
  const ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
  if (!ctx) return null;
  // rysunek ostry na kanwie pomocniczej, potem rozmycie na docelową (miękki brzeg = pseudo-pole odległości)
  const sharp = createCanvas2D(W, H);
  const sc = sharp.getContext('2d');
  sc.clearRect(0, 0, W, H);
  for (const c of Object.values(cells)) drawCell(sc, c);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.filter = 'blur(2.2px)';
  ctx.drawImage(sharp, 0, 0);
  ctx.filter = 'none';
  return canvas;
}

let _atlas = null;
/** Tekstura atlasu (jedna na stronę). Bez kanwy 2D: tekstura 2 × 2 zer (testy budowy grafu w Node). */
export function stencilAtlas() {
  if (_atlas) return _atlas;
  const canvas = drawAtlasCanvas();
  let tex;
  if (canvas) {
    tex = new THREE.CanvasTexture(canvas);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 8;
    tex.flipY = false;
  } else {
    tex = new THREE.DataTexture(new Uint8Array(16), 2, 2, THREE.RGBAFormat);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
  }
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.name = 'KociolNapisy';
  tex.needsUpdate = true;
  _atlas = tex;
  return tex;
}
