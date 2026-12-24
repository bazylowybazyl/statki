#!/usr/bin/env node
// PODGLĄD ZESTAWU TORU 21 BEZ KARTY I BEZ CHROME: programowy obraz części z `assets/terra-nova/tor21/` do porównania poziomów szczegółów.
//   node scripts/tor21-podglad.mjs gra 528                 — kadr gry (okręt na środku przęsła 528), każdy poziom osobno i tak, jak dobierze go odległość
//   node scripts/tor21-podglad.mjs bok struna-przeslo      — jedna część z trzech stron, poziomy obok siebie
//   node scripts/tor21-podglad.mjs miara [id …]            — średnia barwa i obrys poziomów 1 i 2 wobec 0 z ośmiu kierunków (tabela)
// Parametry: --zestaw=<katalog> --wy=<katalog obrazów, domyślnie .tmp/tor21-podglad> --szer=1280 --ss=2 --progi=11500,70000
// Światło jest umowne (Słońce, niebo, emisja kodów, okna z atlasu biur), liczy się RÓŻNICA między poziomami, nie wygląd gry.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { encodePng } from './webgpu/png.mjs';
import { ZESTAW, jasnosc } from './tor21-gry.mjs';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const R_RINGU = 6025000;

// ── Wczytanie ──
const pamiec = new Map();
export async function wczytajCzesc(kat, id) {
  const klucz = `${kat}/${id}`;
  if (!pamiec.has(klucz)) {
    await MeshoptDecoder.ready;
    const b = fs.readFileSync(path.join(kat, `${id}.glb`)), l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder);
    const g = await new Promise((r, x) => l.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '', r, x)), wyn = {};
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const A = o.geometry.attributes, tab = (a, k) => { const t = new Float32Array(a.count * k); for (let i = 0; i < a.count; i++) for (let q = 0; q < k; q++) t[i * k + q] = a.getComponent(i, q); return t; };
      wyn[o.name] = { pos: tab(A.position, 3), nor: tab(A.normal, 3), kol: tab(A.color, 4), uv: A.uv ? tab(A.uv, 2) : null, idx: Uint32Array.from(o.geometry.index.array) };
    });
    pamiec.set(klucz, wyn);
  }
  return pamiec.get(klucz);
}

// ── Rysowanie: bufor widoczności, potem cieniowanie widocznych pikseli ──
const norm = (v) => { const d = Math.hypot(...v); return v.map((q) => q / d); };
const il = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const SLONCE = norm([-.603, .255, .756]);              // kierunek ze sceny koncepcji przy km 1000

/** Światło bez tekstur: Słońce, niebo i kody powierzchni (`jasnosc` z tor21-gry.mjs). */
export function cieniuj(r, g, b, kod, nx, ny, nz, wy) {
  const E = Math.max(0, nx * SLONCE[0] + ny * SLONCE[1] + nz * SLONCE[2]) * .8 + .10 + .05 * nz;
  wy[0] = jasnosc(r, kod, nz, E, 0); wy[1] = jasnosc(g, kod, nz, E, 1); wy[2] = jasnosc(b, kod, nz, E, 2);
}

/**
 * `sceny` = [{ g, x, y, z }] (x po łuku ringu; bez łuku, gdy `prosto`), `kam` = { oko, cel, fov } albo { oko, cel, orto: szerokość [m] }.
 * Oddaje { barwa: Float32Array liniowa (szer × wys × 3), maska }.
 */
export function rysuj(sceny, kam, { szer = 1280, wys = 720, ss = 2, prosto = false, tylko = false } = {}) {
  const W = szer * ss, H = wys * ss, gl = new Float32Array(W * H).fill(Infinity), kto = new Int32Array(W * H).fill(-1), co = new Uint16Array(W * H);
  const f = norm(kam.cel.map((q, i) => q - kam.oko[i])), pr = norm(il(f, kam.gora ?? [0, 0, 1])), go = il(pr, f), sk = kam.orto ? W / kam.orto : H / 2 / Math.tan(kam.fov * Math.PI / 360);
  const obr = sceny.map((s) => { const a = prosto ? 0 : s.x / R_RINGU, c = Math.cos(a), n = Math.sin(a); return { c, n, tx: prosto ? s.x : (R_RINGU + (s.y ?? 0)) * n, ty: prosto ? (s.y ?? 0) : -2 * R_RINGU * Math.sin(a / 2) ** 2 + (s.y ?? 0) * c, tz: s.z ?? 0 }; });
  sceny.forEach(({ g }, nr) => {
    const { c, n, tx, ty, tz } = obr[nr], ile = g.pos.length / 3, S = new Float32Array(ile * 3);
    for (let i = 0; i < ile; i++) {
      const x = g.pos[i * 3], y = g.pos[i * 3 + 1], X = x * c + y * n + tx - kam.oko[0], Y = -x * n + y * c + ty - kam.oko[1], Z = g.pos[i * 3 + 2] + tz - kam.oko[2];
      const d = X * f[0] + Y * f[1] + Z * f[2], w = kam.orto ? 1 : 1 / d;
      S[i * 3] = W / 2 + (X * pr[0] + Y * pr[1] + Z * pr[2]) * sk * w; S[i * 3 + 1] = H / 2 - (X * go[0] + Y * go[1] + Z * go[2]) * sk * w; S[i * 3 + 2] = d;
    }
    for (let t = 0; t < g.idx.length; t += 3) {
      const a = g.idx[t] * 3, b = g.idx[t + 1] * 3, e = g.idx[t + 2] * 3, za = S[a + 2], zb = S[b + 2], zc = S[e + 2];
      if (za < 20 || zb < 20 || zc < 20) continue;                          // bez przycinania bliską płaszczyzną: podgląd nie wjeżdża w bryły
      const ax = S[a], ay = S[a + 1], bx = S[b], by = S[b + 1], cx = S[e], cy = S[e + 1], pole = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (pole >= 0) continue;                                              // tyłem (Y ekranu w dół)
      const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - .5)), x1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx) - .5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - .5)), y1 = Math.min(H - 1, Math.floor(Math.max(ay, by, cy) - .5));
      if (x0 > x1 || y0 > y1) continue;
      const o = 1 / pole, ia = kam.orto ? za : -1 / za, ib = kam.orto ? zb : -1 / zb, ic = kam.orto ? zc : -1 / zc;      // 1/z jest liniowe na ekranie
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + .5, py = y + .5, l0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) * o; if (l0 < 0) continue;
        const l1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) * o; if (l1 < 0) continue; const l2 = 1 - l0 - l1; if (l2 < 0) continue;
        const z = l0 * ia + l1 * ib + l2 * ic, p = y * W + x; if (z < gl[p]) { gl[p] = z; kto[p] = t; co[p] = nr; }
      }
    }
  });
  const barwa = new Float32Array(szer * wys * 3), maska = new Float32Array(szer * wys), wy = [0, 0, 0], q = 1 / (ss * ss);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x, t = kto[p]; if (t < 0) continue;
    const { g } = sceny[co[p]], o = obr[co[p]], P = [];
    for (let k = 0; k < 3; k++) { const v = g.idx[t + k] * 3, X = g.pos[v] * o.c + g.pos[v + 1] * o.n + o.tx - kam.oko[0], Y = -g.pos[v] * o.n + g.pos[v + 1] * o.c + o.ty - kam.oko[1], Z = g.pos[v + 2] + o.tz - kam.oko[2], d = X * f[0] + Y * f[1] + Z * f[2], w = kam.orto ? 1 : 1 / d; P.push([W / 2 + (X * pr[0] + Y * pr[1] + Z * pr[2]) * sk * w, H / 2 - (X * go[0] + Y * go[1] + Z * go[2]) * sk * w, w]); }
    const px = x + .5, py = y + .5; let l0 = ((P[1][0] - px) * (P[2][1] - py) - (P[1][1] - py) * (P[2][0] - px)) * P[0][2], l1 = ((P[2][0] - px) * (P[0][1] - py) - (P[2][1] - py) * (P[0][0] - px)) * P[1][2], l2 = ((P[0][0] - px) * (P[1][1] - py) - (P[0][1] - py) * (P[1][0] - px)) * P[2][2];
    const s = l0 + l1 + l2; l0 /= s; l1 /= s; l2 /= s;
    const a = g.idx[t], b = g.idx[t + 1], c = g.idx[t + 2], w3 = (T, k, r) => l0 * T[a * r + k] + l1 * T[b * r + k] + l2 * T[c * r + k];
    let nx = w3(g.nor, 0, 3), ny = w3(g.nor, 1, 3), nz = w3(g.nor, 2, 3); const dn = Math.hypot(nx, ny, nz) || 1; nx /= dn; ny /= dn; nz /= dn;
    cieniuj(w3(g.kol, 0, 4), w3(g.kol, 1, 4), w3(g.kol, 2, 4), w3(g.kol, 3, 4), nx * o.c + ny * o.n, -nx * o.n + ny * o.c, nz, wy);
    const m = Math.floor(y / ss) * szer + Math.floor(x / ss); for (let k = 0; k < 3; k++) barwa[m * 3 + k] += wy[k] * q; maska[m] += q;
  }
  return { barwa, maska, szer, wys };
}

const aces = (c) => Math.min(1, Math.max(0, c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14))), srgb = (c) => c <= .0031308 ? c * 12.92 : 1.055 * c ** .41666 - .055;
/** Obrazy obok siebie (kolumny) i pod sobą (wiersze) → PNG. */
export function zapiszPng(plik, wiersze) {
  const szer = Math.max(...wiersze.map((w) => w.reduce((s, o) => s + o.szer, 0))), wys = wiersze.reduce((s, w) => s + w[0].wys, 0), d = new Uint8Array(szer * wys * 4); let y0 = 0;
  for (const w of wiersze) { let x0 = 0; for (const o of w) { for (let y = 0; y < o.wys; y++) for (let x = 0; x < o.szer; x++) { const p = ((y0 + y) * szer + x0 + x) * 4, m = (y * o.szer + x) * 3; for (let k = 0; k < 3; k++) d[p + k] = Math.round(255 * srgb(aces(o.barwa[m + k] + (o.maska[y * o.szer + x] > 0 ? 0 : .004)))); d[p + 3] = 255; } x0 += o.szer; } y0 += w[0].wys; }
  fs.mkdirSync(path.dirname(plik), { recursive: true }); fs.writeFileSync(plik, encodePng({ width: szer, height: wys, data: d })); console.log(plik);
}

// ── Kadry ──
async function przesla(kat, zestaw, n0, ile, poziom) {
  const S = [];
  for (let i = ile[0]; i <= ile[1]; i++) {
    const n = n0 + i, x = i * zestaw.przeslo, k = typeof poziom === 'function' ? poziom(Math.abs(x)) : poziom;
    for (const id of zestaw.przesla[n] ?? []) { const c = await wczytajCzesc(kat, id); S.push({ g: c[`poziom${k}`], x }); }
  }
  return S;
}
export const kadrGry = (nad = 650) => ({ oko: [-3185, 0, nad], cel: [0, 0, 0], fov: 50 });

const KIERUNKI = [[-1, 0, .35], [-1, .6, .4], [-1, -.6, .4], [-.3, 1, .3], [-.3, -1, .3], [0, 0, 1], [-1, .2, .08], [-.5, .4, -.6]].map(norm);
/** Średnia barwa i pole obrysu części z ośmiu kierunków w rzucie równoległym: [[r, g, b, pole], …]. */
export function pomiar(g, pud, szer = 256) {
  const sr = [0, 1, 2].map((k) => (pud[k] + pud[k + 3]) / 2), rozm = Math.hypot(pud[3] - pud[0], pud[4] - pud[1], pud[5] - pud[2]);
  return KIERUNKI.map((k) => { const { barwa, maska } = rysuj([{ g, x: 0 }], { oko: sr.map((q, i) => q + k[i] * rozm * 2), cel: sr, orto: rozm, gora: Math.abs(k[2]) > .99 ? [1, 0, 0] : undefined }, { szer, wys: szer, ss: 3, prosto: true }); const s = [0, 0, 0, 0]; for (let i = 0; i < maska.length; i++) { for (let q = 0; q < 3; q++) s[q] += barwa[i * 3 + q]; s[3] += maska[i]; } return s; });
}

async function main() {
  const par = Object.fromEntries(process.argv.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('='))), [co, ...reszta] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const kat = path.resolve(KORZEN, par.zestaw ?? ZESTAW), wy = path.resolve(KORZEN, par.wy ?? '.tmp/tor21-podglad'), szer = Number(par.szer ?? 1280), ss = Number(par.ss ?? 2), wys = Math.round(szer * 9 / 16);
  const zestaw = JSON.parse(fs.readFileSync(path.join(kat, 'tor21.json'), 'utf8')), progi = (par.progi ?? '11500,70000').split(',').map(Number);
  if (co === 'gra') for (const q of reszta) {
    const n = Number(q), kam = kadrGry(n >= 858 ? 575 : 650), O = [];
    for (const p of [0, 1, 2, (d) => d < progi[0] ? 0 : d < progi[1] ? 1 : 2]) O.push(rysuj(await przesla(kat, zestaw, n, [-2, 60], p), kam, { szer, wys, ss }));
    zapiszPng(path.join(wy, `gra-${n}.png`), [[O[0], O[1]], [O[2], O[3]]]);
  }
  if (co === 'dal') for (const q of reszta) {                               // ten sam odcinek z odległości progów, powiększony: to widzi gracz w chwili przełączenia
    const n = Number(q), O = [];
    for (const [d, a, b] of [[progi[0], 0, 1], [progi[1], 1, 2]]) O.push(await Promise.all([a, b].map(async (p) => rysuj(await przesla(kat, zestaw, n, [0, 8], p), { oko: [-d, 0, 650], cel: [0, 0, -400], fov: 50 * Math.min(1, 9000 / d) }, { szer, wys, ss }))));
    zapiszPng(path.join(wy, `dal-${n}.png`), O);
  }
  if (co === 'bok') for (const id of reszta) {
    const c = await wczytajCzesc(kat, id), p = zestaw.czesci[id].poziomy[0].prostokat, sr = [0, 1, 2].map((k) => (p[k] + p[k + 3]) / 2), r = Math.hypot(p[3] - p[0], p[4] - p[1], p[5] - p[2]), O = [];
    for (const k of [[-.8, -.7, .5], [-.7, .8, .35], [-1, -.1, .25]].map(norm)) O.push([0, 1, 2].map((l) => rysuj([{ g: c[`poziom${l}`], x: 0 }], { oko: sr.map((q, i) => q + k[i] * r * 1.05), cel: sr, fov: 42 }, { szer: Math.round(szer * .6), wys: Math.round(szer * .45), ss, prosto: true })));
    zapiszPng(path.join(wy, `bok-${id}.png`), O);
  }
  if (co === 'miara') for (const id of Object.keys(zestaw.czesci).filter((k) => !reszta.length || reszta.some((q) => k.startsWith(q)))) {
    const c = await wczytajCzesc(kat, id), p = zestaw.czesci[id].poziomy[0].prostokat, M = [0, 1, 2].map((l) => pomiar(c[`poziom${l}`], p));
    const jas = (s) => s[0] * .2126 + s[1] * .7152 + s[2] * .0722, w = (l) => M[l].map((s, i) => `${((jas(s) / jas(M[0][i]) - 1) * 100).toFixed(0).padStart(4)}/${((s[3] / M[0][i][3] - 1) * 100).toFixed(0).padStart(3)}`).join(' ');
    console.log(`${id.padEnd(34)} 1: ${w(1)}\n${''.padEnd(34)} 2: ${w(2)}`);
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
