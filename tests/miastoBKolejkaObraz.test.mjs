// Obraz wielkiej kolejki (src/3d/miastoB/kolejka.js, materialKolejki.js) bez karty: pliki modeli, budżet kadrów, WGSL z budowy three policzony w JS
// wobec trasy na procesorze, smuga za składem, cień belki, pudła rozmycia, zero pipeline'ów w biegu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { kadrGry, wgslSiatek } from '../scripts/miastoB-scena.mjs';
import { plikiKolejki, scenaKolejki, shaderNaJs } from '../scripts/miastoB-kolejka-rysunek.mjs';
import { utworzRameToru } from '../src/game/miastoB/kolejka.js';
import { CZESCI, REKORD, RZECZ } from '../src/3d/miastoB/kolejkaListy.js';
import { cienBelki } from '../src/3d/miastoB/kolejka.js';
import { CIEN_B, cienCpu } from '../src/3d/miastoB/cienMiastaB.js';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const S = await scenaKolejki(), { k, uklad, W } = S, K = k.kolejka, L = k.listy.wynik, Z = plikiKolejki(), naRame = utworzRameToru(uklad), R = new Float64Array(12);
const klatka = (q, czas) => { W.oko.value.set(q.oko.x, q.oko.y, q.oko.z); W.czas.value = czas % 3600; k.klatka(q.oko, czas, q.widok); };
/** Oko w osiach wagonu w metrze drogi `s` w chwili `t`: przód, bok, góra. */
const przy = (s, a, b, c, tor = -1) => { K.ramka(s, R, tor); naRame(R); const o = [0, 1, 2].map((i) => R[i] + R[3 + i] * a + R[6 + i] * b + R[9 + i] * c), f = [0, 1, 2].map((i) => R[i] - o[i]), l = Math.hypot(...f); return { oko: { x: o[0], y: o[1], z: o[2] }, widok: { przod: f.map((v) => v / l), fov: 50, aspect: 16 / 9, wiersze: 1080, gotowe: true } }; };

test('pliki: normalne zgodne z nawinięciem, indeksy w zakresie, barwy i kody z umowy', () => {
  const { opis, modele } = Z, U = new Uint16Array(modele, 0, opis.wierzcholki * 8), B = new Uint8Array(modele, 0, opis.wierzcholki * 16), I = new Uint16Array(modele, opis.wierzcholki * 16, opis.indeksy); assert.equal(modele.byteLength, Math.ceil((opis.wierzcholki * 16 + opis.indeksy * 2) / 4) * 4);
  for (const [id, poz] of Object.entries(opis.modele)) for (const [p, g] of poz.entries()) {
    let zle = 0; const b = g.pudlo, P = (i) => [0, 1, 2].map((c) => b[c] + (b[c + 3] - b[c]) * U[(g.baza + i) * 8 + c] / 65535);
    for (let t = g.od; t < g.od + g.ile; t += 3) {
      const [i, j, m] = [I[t], I[t + 1], I[t + 2]]; assert.ok(Math.max(i, j, m) < g.n, id); const A = P(i), e = P(j).map((v, c) => v - A[c]), f = P(m).map((v, c) => v - A[c]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], w = U[(g.baza + i) * 8 + 3], ox = (w >> 8) / 127.5 - 1, oy = (w & 255) / 127.5 - 1, nz = 1 - Math.abs(ox) - Math.abs(oy), s = Math.max(-nz, 0), N = [ox - (ox >= 0 ? s : -s), oy - (oy >= 0 ? s : -s), nz];
      if (n[0] * N[0] + n[1] * N[1] + n[2] * N[2] < 0) zle++;
    }
    if (id !== 'pioropusz') assert.ok(zle <= g.ile / 3 * .01, `${id}/${p}: ${zle} trójkątów tyłem`);      // piana to arkusz widoczny z obu stron
    for (let i = g.baza; i < g.baza + g.n; i++) { const kod = B[i * 16 + 11] / 255; assert.ok(Math.abs(kod - .28) > .004 && Math.abs(kod - .7) > .004, `${id}: zajęty kod ${kod}`); }
  }
});

test('budżet: najwyżej dwa rysunki i 0,3 mln trójkątów z kanału, z fotela i przy peronach', () => {
  let naj = 0; for (const x of [0, 3000, 6000, 9000, 12000, 16000, 21000, 27000]) for (const noga of [0, 17, 211]) { klatka(kadrGry(uklad, x), 100 + noga); assert.ok(k.stan.rysunki <= 2); assert.ok(k.stan.trojkaty < 120000, `x ${x}: ${k.stan.trojkaty}`); assert.equal(k.stan.brak, 0); assert.equal(k.stan.ludzi, 0, 'z kanału nikt nie jest osobną sylwetką'); }
  for (const [s, ...o] of [[21000, 0, 2, 1], [69560, 0, 40, 20], [320, 20, 30, 15], [320, -60, 0, 4]]) { klatka(przy(s, ...o), K.chwila(s) + (s > 330 ? K.opis.postoj : 5)); naj = Math.max(naj, k.stan.trojkaty); } assert.ok(naj > 1e5 && naj < 3e5, `z bliska ${naj}`);
});

const Q = await wgslSiatek(k.siatki, W, uklad), N = 'RingStocznia:B:kolejka:', kod = (n) => Q.wyn[N + n], V = shaderNaJs(kod('bryły'), 'v');
test('WGSL: jeden graf na siatkę, bez NaN, mieści się w limitach buforów i tekstur', () => {
  for (const [n, q] of Object.entries(Q.wyn)) { assert.ok(q.f.length > 800 && !/NaN|Infinity|undefined/.test(q.f + q.v), n); assert.ok((q.f.match(/texture_\w+/g) ?? []).length <= 16, n); assert.ok((q.v.match(/var<storage, read> \w+/g) ?? []).length <= 8, n); assert.doesNotMatch(q.f, /discard/); for (const m of (q.v + q.f).matchAll(/smoothstep\( (-?[\d.]+), (-?[\d.]+),/g)) assert.ok(+m[1] < +m[2], `${n}: odwrócone progi ${m[0]}`); }
  assert.match(kod('bryły').v, /kolLista\.value\[ instanceIndex \]/);
});

/** Wierzchołek `v` wzoru `w` egzemplarza listy `e` policzony przez WGSL. */
function wierzcholek(e, w, v) { const g = k.siatki[0].geometry, i = L.wzory[w].baza + v; for (const n of ['kolA', 'kolK', 'kolL', 'position']) if (V.we[n]) { const a = g.attributes[n]; V.we[n].x = a.getX(i); V.we[n].y = a.getY(i); V.we[n].z = a.getZ(i); V.we[n].w = a.getW(i); } V.licz(e); return V.wy; }
test('wierzchołek z WGSL: belka leży na trasie co do 2 cm, wagon w swojej ramie, człowiek na swoim miejscu, sąsiednie odcinki bez szpary', () => {
  const s0 = 21400, t = K.chwila(s0) + K.opis.postoj; klatka(przy(s0, 30, 90, 40), t); let belek = 0, wagonow = 0, ludzi = 0; const konce = new Map();
  for (let w = 0; w < L.wzory.length; w++) for (let q = 0; q < Math.min(6, L.rekordy[w * REKORD + 1]); q++) {
    const e = L.rekordy[w * REKORD + 4] + q, x = L.lista[e * 2], nr = x & 4095, co = x >>> 20 & 7, W0 = L.wzory[w]; if (W0.id === 'slad' || W0.id === 'pioropusz') continue;
    for (const v of [0, W0.n >> 2, W0.n >> 1, W0.n - 1]) {
      const wy = wierzcholek(e, w, v), P = wy.vKolR, p = wy.vKolP; assert.ok(Math.abs(Math.hypot(...wy.vKolNr.slice(0, 3)) - 1) < 1e-3);
      if (co === RZECZ.belka) { const o = k.listy.listaOdcinkow[nr], s = o.s0 + (o.s1 - o.s0) * Math.min(1, Math.max(0, p[0] / 120 + .5)); if (o.tor === -2) continue; K.ramka(s, R, o.tor); naRame(R); const d = Math.hypot(...[0, 1, 2].map((c) => P[c] - R[c] - R[6 + c] * p[1] - R[9 + c] * p[2])); assert.ok(d < .02, `${W0.id} w ${s.toFixed(0)}: ${d} m`); belek++; if (Math.abs(p[0]) > 59.99) konce.set(`${Math.round(s * 10)}:${p[1].toFixed(2)}:${p[2].toFixed(1)}`, [...(konce.get(`${Math.round(s * 10)}:${p[1].toFixed(2)}:${p[2].toFixed(1)}`) ?? []), P.slice(0, 3)]); }
      else { const o = nr * 12, d = Math.hypot(...[0, 1, 2].map((c) => P[c] - L.ramy[o + c] - L.ramy[o + 3 + c] * p[0] - L.ramy[o + 6 + c] * p[1] - L.ramy[o + 9 + c] * p[2])); assert.ok(d < .01, `${W0.id}: ${d} m`); if (co === RZECZ.czlowiek) { ludzi++; assert.ok(Math.abs(p[0]) < 11.2 && Math.abs(p[1]) < 11.2, `${W0.id} poza wagonem: ${p}`); } else wagonow++; }
    }
  }
  assert.ok(belek > 20 && wagonow > 12 && ludzi > 20, `${belek} ${wagonow} ${ludzi}`); for (const [n, q] of konce) for (const p of q) assert.ok(Math.hypot(p[0] - q[0][0], p[1] - q[0][1], p[2] - q[0][2]) < .006, `szpara ${n}`);
});

test('przeguby: końce sąsiednich wagonów spotykają się w jednym punkcie także w pętli', () => {
  const { wagony, ramy } = L, s0 = 21735; klatka(przy(s0, 0, 90, 40), K.chwila(s0) + K.opis.postoj); let ile = 0;
  for (let sk = 0; sk < K.skladow; sk++) if (L.jestSklad[sk]) for (let i = 0; i + 1 < K.wagonow; i++) {
    const kon = (n, z, p) => [0, 1, 2].map((c) => { const o = n * 12, w = n * 20 + p; return ramy[o + c] + ramy[o + 3 + c] * (13.5 * z + wagony[w]) + ramy[o + 6 + c] * wagony[w + 1] + ramy[o + 9 + c] * (wagony[w + 2] - 7); }), a = kon(sk * 10 + i, -1, 16), b = kon(sk * 10 + i + 1, 1, 12); assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < .01, `skład ${sk}, wagon ${i}`); ile++;
  } assert.ok(ile >= 9);
});

test('listwa światła trzyma na ekranie co najmniej półtora piksela z sześciu kilometrów, z bliska ma swoje 3,9 m', () => {
  for (const d of [300, 6000]) {
    const q = przy(37000, 0, d * .9, d * .43); q.widok.wiersze = 1080; klatka(q, 50); const w = [...L.bryly.subarray(0, L.ileBryl)].find((i) => L.wzory[i].id === 'belka' && L.rekordy[i * REKORD + 1] > 0), e = L.rekordy[w * REKORD + 4], nr = (L.lista[e * 2] & 4095) * 3, m = k.listy.srodki, odl = Math.hypot(m[nr] - q.oko.x, m[nr + 1] - q.oko.y, m[nr + 2] - q.oko.z), ma = Math.max(3.95, odl * 2 * Math.tan(Math.PI * 25 / 180) / 1080 * 1.5); let lo = Infinity, hi = -Infinity;
    for (let v = 0; v < L.wzory[w].n; v++) { const wy = wierzcholek(e, w, v); if (Math.round(wy.vKolL[1]) === 2 && Math.abs(wy.vKolP[1]) > 7) { lo = Math.min(lo, wy.vKolP[2]); hi = Math.max(hi, wy.vKolP[2]); } } assert.ok(Math.abs(hi - lo - ma) < .35, `z ${odl.toFixed(0)} m listwa ma ${(hi - lo).toFixed(1)} m zamiast ${ma.toFixed(1)}`);
  }
});

test('cień belki: pod łukiem w kierunku od Słońca jest cień, na samej belce go nie ma', () => {
  const l = W.slonce.value, sx = l.x / l.z, sy = l.y / l.z, dane = new Uint16Array(CIEN_B.nx * CIEN_B.ny).fill(THREE.DataUtils.toHalfFloat(CIEN_B.pusto)); assert.ok(cienBelki(dane, k.listy, sx, sy) > 20000); const H = (o) => THREE.DataUtils.fromHalfFloat(dane[o]);
  for (const s of [27380, 7435, 36725]) { K.ramka(s, R); naRame(R); const [x, y, z] = R, w = -405; assert.ok(cienCpu(H, sx, sy, x - sx * (z - 14 - w), y - sy * (z - 14 - w), w, 0, 0, 1) < .3, `brak cienia pod ${s}`); assert.ok(cienCpu(H, sx, sy, x, y, z + 6, 0, 0, 1) > .95, `belka ${s} zacienia samą siebie`); assert.ok(cienCpu(H, sx, sy, x + 400, y - sy * (z - w) - 500, w, 0, 0, 1) > .9); }
});

test('rozmycie ruchu: najwyżej dziewięć pudeł, prędkość pudła to prawdziwy ruch wagonu w scenie', () => {
  const s0 = 25000, t = K.chwila(s0) + K.opis.postoj, zbierz = (czas) => { klatka(przy(s0, 0, 400, 200), czas); const w = []; k.bryly({ bryla: (x, y, z, M, a, b, c, vx, vy, vz) => w.push([x, y, z, vx, vy, vz, a, M[0], M[3], M[6]]) }); return w; }, a = zbierz(t), b = zbierz(t + .02); assert.ok(a.length > 3 && a.length <= 9);
  for (const q of a) { let r = b[0]; for (const w of b) if (Math.hypot(w[0] - q[0], w[1] - q[1], w[2] - q[2]) < Math.hypot(r[0] - q[0], r[1] - q[1], r[2] - q[2])) r = w; const v = [0, 1, 2].map((i) => (r[i] - q[i]) / .02), d = Math.hypot(v[0] - q[3], v[1] - q[4], v[2] - q[5]); assert.ok(d < 14, `prędkość ${v} i ${q.slice(3, 6)}`); }
});

test('biegiem: żadnych nowych pipeline’ów, klatka bez śmieci', async () => {
  const { renderer, scena, cam } = Q, pu = renderer.backend.pipelineUtils, buduj = pu.createRenderPipeline; let nowe = 0; pu.createRenderPipeline = function (...a) { nowe++; return buduj.apply(this, a); }; klatka(kadrGry(uklad, 3000), 10); for (const m of k.siatki) m.visible = true; renderer.render(scena, cam); const po = nowe; assert.ok(po > 0);
  for (let x = 0; x < 27000; x += 900) { klatka(kadrGry(uklad, x), 10 + x / 300); renderer.render(scena, cam); } klatka(przy(320, 0, 30, 10), 12); renderer.render(scena, cam); assert.equal(nowe, po, `nowe pipeline’y: ${nowe - po}`); pu.createRenderPipeline = buduj; assert.deepEqual(Q.A.zle, []);
  const q = kadrGry(uklad, 3000); let t = 40; const f = () => k.klatka(q.oko, t += 1 / 60, q.widok), ile = await untilSteady(() => allocatedBytes(f, 300), (v) => v < 240000); assert.ok(ile < 240000, `${ile} bajtów na 300 klatek`);      // mniej niż kilobajt na klatkę
  assert.equal(CZESCI, 24);
  k.dispose();
});
