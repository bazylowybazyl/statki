// PODGLĄD KSZTAŁTU BEZ KARTY I BEZ CHROME: prawdziwy generator lądu, cieniowanie Słońcem z właściwego miejsca obręczy.
//   node scripts/ring-teren/podglad.mjs mapa=.tmp/teren-ringu/wycinek.bin z=.tmp/x.png rzut=1 s=4760 d=20 oczko=40 szer=1400 wys=900
//   ... kamera=1 s=4700 d=75 nad=8800 kurs=30 kat=-12 fov=50   (s, d w km; kurs od +s ku dolnej krawędzi)
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import v8 from 'node:v8';
import { cpus } from 'node:os';
import { utworzLad } from '../../src/game/ringSzeroki/teren.js';
import { ustawMapeLadu } from '../../src/game/ringSzeroki/mapa.js';
import { zapiszPng } from './png.mjs';

const O = 2 * Math.PI * 6721000, KAT = 1.0044487790733476;
const sab = (t, n) => new t(new SharedArrayBuffer(n * t.BYTES_PER_ELEMENT));
let ELEW = null;
const elewacja = (s) => (ELEW ?? (s / 1000 - 4302) / 117.3) * Math.PI / 180;      // Słońce od strony −s

if (!isMainThread) {
  const { m, kaf, wy, op } = workerData;
  ustawMapeLadu(m); ELEW = op.elew;
  const L = utworzLad({ ladRingu: { r: 6721000, kat: KAT, seed: 20261213 } }), out = {};
  parentPort.on('message', (z) => {
    if (z.kafel !== undefined) {
      const K = kaf[z.kafel];
      for (let y = z.od; y < z.do; y++) for (let x = 0; x < K.n; x++) {
        const s = K.s + x * K.o, d = K.d + y * K.o, k = y * K.n + x;
        if (d < 0 || d > 145670) { K.h[k] = -9000; K.w[k] = -1; continue; }
        const p = L.przekroj(s); L.q[0] = d; L.probkaT(p, out, K.o);
        K.h[k] = out.h; K.w[k] = out.woda; K.str[k] = out.strome;
      }
    } else obraz(z);
    parentPort.postMessage(0);
  });
  const lin = (K, t, s, d) => { const x = (s - K.s) / K.o, y = (d - K.d) / K.o, i = Math.floor(x), j = Math.floor(y); if (i < 0 || j < 0 || i >= K.n - 1 || j >= K.n - 1) return NaN; const a = x - i, b = y - j, k = j * K.n + i; return (t[k] * (1 - a) + t[k + 1] * a) * (1 - b) + (t[k + K.n] * (1 - a) + t[k + K.n + 1] * a) * b; };
  const poziom = (s, d) => { for (let q = 0; q < kaf.length; q++) { const K = kaf[q], x = (s - K.s) / K.o, y = (d - K.d) / K.o; if (x > 3 && y > 3 && x < K.n - 4 && y < K.n - 4) return q; } return -1; };
  function cien(s, d, h) {
    const e = Math.max(.003, elewacja(s)), t = Math.tan(e); let w = 1;
    for (let l = 60; l < 90000; l *= 1.18) { const x = s - l, q = poziom(x, d); if (q < 0) break; const g = lin(kaf[q], kaf[q].h, x, d) + l * l / 2 / 6721000, wys = h + l * t; w = Math.min(w, .5 + (wys - g) / (l * .03)); if (w <= 0) return 0; }
    return w;
  }
  function barwa(s, d, odl, c) {
    let q = poziom(s, d); if (q < 0) { c[0] = c[1] = c[2] = 0; return; }
    while (q + 1 < kaf.length && kaf[q].o < odl * op.px * .8) q++;
    const K = kaf[q], o = K.o, h = lin(K, K.h, s, d), w = lin(K, K.w, s, d);
    let gx = (lin(K, K.h, s + o, d) - lin(K, K.h, s - o, d)) / (2 * o), gy = (lin(K, K.h, s, d + o) - lin(K, K.h, s, d - o)) / (2 * o);
    const wodaTu = w > 0; if (wodaTu) gx = gy = 0;
    const n = 1 / Math.sqrt(1 + gx * gx + gy * gy), e = elewacja(s), sl = Math.max(0, (gx * Math.cos(e) + Math.sin(e)) * n) * cien(s, d, h) * 1.48, st = Math.sqrt(gx * gx + gy * gy);
    let r = .10, g = .14, b = .055;
    const sk = Math.min(1, Math.max(0, (st - .38) / .3)), wys = Math.min(1, Math.max(0, (h - 1500) / 900)), sn = Math.min(1, Math.max(0, (h - 3300 - st * 900) / 700));
    const m = (R, G, B, a) => { r += (R - r) * a; g += (G - g) * a; b += (B - b) * a; };
    m(.20, .19, .12, wys); m(.21, .195, .175, Math.max(sk, wys * .4)); m(.8, .83, .88, sn * (1 - .75 * Math.max(0, (st - .8) / .6)));
    if (wodaTu) { r = .012; g = .05; b = .085; }
    const am = .10 + .06 * n, ziemia = .10 * n;
    c[0] = r * (sl + am * .8 + ziemia); c[1] = g * (sl * .96 + am + ziemia); c[2] = b * (sl * .88 + am * 1.35 + ziemia * 1.1);
  }
  const ton = (x) => { x = Math.max(0, x * op.eks); x = x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14); return Math.min(255, 255 * Math.pow(Math.min(1, x), 1 / 2.2)); };
  function obraz(z) {
    const c = [0, 0, 0], { W, H } = op;
    for (let y = z.od; y < z.do; y++) for (let x = 0; x < W; x++) {
      c[0] = c[1] = c[2] = 0;
      if (op.rzut) barwa(op.s + (x - W / 2) * op.oczko, op.d + (H / 2 - y) * op.oczko, 0, c);
      else {
        const u = (x + .5 - W / 2) * op.px, v = (H / 2 - y - .5) * op.px, R = 6721000;
        // Osie: styczna (+s), w głąb (+d), pion (ku Ziemi).
        let dx = op.P[0] + u * op.Q[0] + v * op.G[0], dy = op.P[1] + u * op.Q[1] + v * op.G[1], dz = op.P[2] + u * op.Q[2] + v * op.G[2];
        const l = Math.sqrt(dx * dx + dy * dy + dz * dz); dx /= l; dy /= l; dz /= l;
        let t = 0, pop = 0, jest = false, H0 = op.nad;
        for (let k = 0; k < 900; k++) {
          const s = op.s + t * dx, d = op.d + t * dy, h = op.nad + t * dz - (t * dx) ** 2 / (2 * R);
          const q = poziom(s, d); let g = q < 0 ? -9000 : lin(kaf[q], kaf[q].h, s, d);
          if (d > 0 && d < 145670 && h < g) { jest = true; break; }
          if (h > 9000 && dz >= 0 && dx * dx < .01) break;
          if (t > op.dal || h < -8000) break;
          pop = t; t += Math.max(6, Math.max((h - g) * .32, t * .0016));
        }
        if (jest) {
          let a = pop, b = t;
          for (let k = 0; k < 9; k++) { const m2 = (a + b) / 2, s = op.s + m2 * dx, d = op.d + m2 * dy, q = poziom(s, d); if (op.nad + m2 * dz - (m2 * dx) ** 2 / (2 * R) < lin(kaf[q], kaf[q].h, s, d)) b = m2; else a = m2; }
          barwa(op.s + b * dx, op.d + b * dy, b, c);
          const mg = 1 - Math.exp(-b / 260000); c[0] += (.012 - c[0]) * mg; c[1] += (.018 - c[1]) * mg; c[2] += (.028 - c[2]) * mg;
        }
      }
      const k = 3 * (y * W + x); for (let i = 0; i < 3; i++) wy[k + i] = ton(c[i]);
    }
  }
} else {
  const a = Object.fromEntries(process.argv.slice(2).map((q) => q.split('='))), l = (n, d) => a[n] === undefined ? d : Number(a[n]);
  const m = v8.deserialize(readFileSync(a.mapa ?? '.tmp/teren-ringu/wycinek.bin'));
  for (const k of Object.keys(m)) if (ArrayBuffer.isView(m[k])) { const b = sab(m[k].constructor, m[k].length); b.set(m[k]); m[k] = b; }
  const W = l('szer', 1400), H = l('wys', 800), rad = Math.PI / 180, s = l('s', 4760) * 1000, d = l('d', 30) * 1000, eks = l('eks', 2.2);
  const op = { W, H, s, d, eks, elew: a.elew === undefined ? null : Number(a.elew) };
  let poz;
  if (a.rzut) { op.rzut = true; op.oczko = l('oczko', 60); op.px = 0; const n = Math.ceil(Math.max(W, H) * op.oczko / 1000 / 2) + 6; poz = [{ o: op.oczko, n: Math.max(W, H) + 12 }, { o: op.oczko * 4, n: Math.max(W, H) / 2 | 0 }]; } else {
    const k = l('kurs', 0) * rad, p = l('kat', -10) * rad, fov = l('fov', 50) * rad; op.px = 2 * Math.tan(fov / 2) / H; op.nad = l('nad', 8800); op.dal = l('dal', 600) * 1000;
    op.P = [Math.cos(k) * Math.cos(p), -Math.sin(k) * Math.cos(p), Math.sin(p)]; op.Q = [-Math.sin(k), -Math.cos(k), 0]; op.G = [-Math.cos(k) * Math.sin(p), Math.sin(k) * Math.sin(p), Math.cos(p)];
    const o0 = l('drobne', 20); poz = [0, 1, 2, 3, 4, 5].map((q) => ({ o: o0 * 2 ** q, n: 1100 }));
  }
  const kaf = poz.map(({ o, n }) => ({ o, n, s: s - n / 2 * o, d: d - n / 2 * o, h: sab(Float32Array, n * n), w: sab(Float32Array, n * n), str: sab(Float32Array, n * n) }));
  const wy = sab(Uint8Array, 3 * W * H), t0 = performance.now(), ile = Math.min(14, cpus().length);
  const watki = Array.from({ length: ile }, () => new Worker(new URL(import.meta.url), { workerData: { m, kaf, wy, op } }));
  const zadania = async (lista) => { let k = 0; await Promise.all(watki.map((w) => new Promise((ok, zle) => { const dalej = () => { if (k >= lista.length) { w.off('message', dalej); ok(); } else w.postMessage(lista[k++]); }; w.on('message', dalej); w.once('error', zle); dalej(); }))); };
  const porcje = (n, x, krok = 24) => Array.from({ length: Math.ceil(n / krok) }, (_, i) => ({ ...x, od: i * krok, do: Math.min(n, (i + 1) * krok) }));
  await zadania(kaf.flatMap((K, i) => porcje(K.n, { kafel: i })));
  const t1 = performance.now(); await zadania(porcje(H, {}, 8));
  zapiszPng(a.z ?? '.tmp/teren-ringu/podglad.png', wy, W, H); console.log(a.z, `kafle ${(t1 - t0 | 0)} ms, obraz ${(performance.now() - t1 | 0)} ms`);
  for (const w of watki) w.terminate();
}
