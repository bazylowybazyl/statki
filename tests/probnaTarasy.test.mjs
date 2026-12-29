// Kwartał na tarasach: układ domów i ulic buildera na stopniach miasta wojskowego, ściany z tunelami i windami, osadzenie w osiach dzielnicy, światło i pole zderzeń.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './helpers/ladRingu.mjs';
import './helpers/bezKarty.mjs';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { zbuduj } from './helpers/swiatlaProbne.mjs';
import { bledyPrzypisan } from './helpers/wgslPrzypisania.mjs';
import { DLUGI } from './helpers/dlugie.mjs';
import { ustawTrybCieniCial3D } from '../src/3d/sunShadowMask.js';
import { S_WOJSKA } from '../src/game/ringSzeroki/doki.js';
import { POW, miastoNaLadzie, siatkaStala } from '../src/game/ringSzeroki/miastoStale.js';
import { utworzMiastoWojskowe } from '../src/game/ringSzeroki/miastoZderzenia.js';
import { stopnieKwartalu } from '../src/game/ringSzeroki/miastoKwartal.js';
import { utworzLad } from '../src/game/ringSzeroki/teren.js';
import { KWARTAL_T, SRODEK, SRODEK_T, naUlicyProby, ustawProbe } from '../src/game/dzielnicaProbna/miejsce.js';
import { odKrawedzi, ukladTarasow, zbudujTarasy } from '../src/game/dzielnicaProbna/tarasy.js';
import { scianyTarasow } from '../src/game/dzielnicaProbna/scianyTarasow.js';
import { RODZAJE } from '../src/game/cityPlan/grunt/przekroje.js';
import { wygnijDoSwiata } from '../src/game/cityPlan/giecieBudynkow.js';
import { uniformyMiasta } from '../src/3d/ringSzeroki/miasto/swiatlo.js';
import { ARKUSZE, blokiSwiatla, osadzenie } from '../src/gra/dzielnicaProbna/osadzenie.js';
import { materialyDzielnicy } from '../src/gra/dzielnicaProbna/material.js';
import { scalModele, utworzRysunek } from '../src/gra/dzielnicaProbna/modele.js';
import { utworzSwiatloMiasta } from '../dema/budowa-miasta/swiatloMiasta.js';

ustawTrybCieniCial3D(true);
const o = { r: 6721000, kat: 1.0044487790733476, obwod: 2 * Math.PI * 6721000 }; o.ladRingu = { r: o.r, kat: o.kat, seed: 20261213 };
const lad = utworzLad(o), bez = miastoNaLadzie(lad, S_WOJSKA); ustawProbe({ tarasy: true }); const M = miastoNaLadzie(lad, S_WOJSKA), stala = siatkaStala(M); ustawProbe(null);
const k = M.kwartaly[KWARTAL_T], w = M.wieze[k.wieza], wieza = { x: w.x, y: w.z, r: w.r, h: w.h }, U = ukladTarasow({ k, wieza });
const wSrodku = (P, [x, y]) => { let t = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) t = !t; return t; };
/** Punkty rzutu domu, także wygiętego. */
const rzut = (b) => { const W = []; for (let i = 0; i <= 6; i++) for (const s of [-1, 1]) W.push(wygnijDoSwiata(-b.dl / 2 + b.dl * i / 6, s * b.gl / 2, { x: b.x, y: b.y, obrot: b.obrot, kappa: b.luk?.kappa || 0, yF: b.luk?.yF || 0 }).slice()); return W; };

test('bryła kwartału zostaje, a miasto wojskowe oddaje ściany, dachy i domy', () => {
  const dawne = stopnieKwartalu(bez.kwartaly[KWARTAL_T]); assert.deepEqual(U.stopnie.map((s) => [s.h0, s.h1]), dawne.map((s) => [s.h0, s.h1])); U.stopnie.forEach((s, i) => s.p.forEach(([x, y], n) => { assert.ok(Math.hypot(x + SRODEK_T[0] - dawne[i].p[n][0], y + SRODEK_T[1] - dawne[i].p[n][1]) < 1e-6); }));
  let n = 0; for (let v = 0; v < stala.n; v++) if (stala.d[2 * v] >>> 21 === KWARTAL_T && (stala.d[2 * v] >>> 16 & 31) !== POW.posadzka) n++; assert.equal(n, 0); assert.ok(Math.abs(M.posadzka(k.p[0][0], k.p[0][1]) - k.baza + .5) < 1e-6); assert.equal(M.posadzka(-20000, -40000), bez.posadzka(-20000, -40000));
  ustawProbe({ tarasy: true }); assert.ok(naUlicyProby(-1330, -63502) && naUlicyProby(-1428, -63000) && !naUlicyProby(-1428, -61000)); ustawProbe({}); assert.ok(!naUlicyProby(-1330, -63502)); ustawProbe(null);
});

test('domy mieszczą się na tarasach: nie wystają poza krawędź, nie wchodzą w ścianę ani na siebie', () => {
  assert.equal(U.uwagi.length, 0); assert.equal(U.poziomy.length, 5); let razem = U.dol.domy.length; for (const p of U.poziomy) {
    razem += p.domy.length; assert.ok(p.domy.length > 150, `poziom ${p.nr}: ${p.domy.length}`); for (const b of p.domy) for (const q of rzut(b)) { assert.ok(wSrodku(p.krawedz, q) && odKrawedzi(p.krawedz, q) > 8, `poziom ${p.nr} krawędź`); if (p.sciana) assert.ok(!wSrodku(p.sciana, q) && odKrawedzi(p.sciana, q) > 4, `poziom ${p.nr} ściana`); }
    for (const [i, a] of p.domy.entries()) for (const b of p.domy.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > .65 * Math.min(a.gl, b.gl), 'dwa domy w jednym miejscu');
    // jedna ulica dookoła: wraca do początku
    const L = p.ulice[0].p; assert.deepEqual(L[0], L[L.length - 1]); assert.ok(p.skwery.length > 8 || !p.sciana);
  } assert.ok(razem > 1200, `${razem}`); for (const b of U.dol.domy) for (const q of rzut(b)) assert.ok(!wSrodku(U.poziomy[0].krawedz, q));
});

test('na każdym poziomie każdy pion ma windę i tunel, a ściany bez domów mają bramy towarowe', () => {
  const S = scianyTarasow(U); assert.equal(S.modele.length, 5); for (let nr = 0; nr < 5; nr++) assert.equal(S.bramy.filter((b) => b.nr === nr && !b.towarowa).length, U.piony.length); assert.ok(S.bramy.filter((b) => b.towarowa).length >= 6);
  for (const { geo, nr } of S.modele) { const p = geo.attributes.position.array, E = U.poziomy[nr].krawedz, H = U.poziomy[nr].h - (nr ? U.poziomy[nr - 1].h : 0); let zle = 0, naj = 0; for (let i = 0; i < p.length; i += 3) { if (!Number.isFinite(p[i] + p[i + 1] + p[i + 2]) || p[i + 2] < -.01 || p[i + 2] > H + 8) zle++; naj = Math.max(naj, odKrawedzi(E, [p[i], p[i + 1]])); if (i > 30000) break; } assert.equal(zle, 0); assert.ok(naj < 18, `${naj}`); for (const v of geo.index.array) if (v >= p.length / 3) assert.fail('indeks poza modelem'); }
});

const O = osadzenie({ r: 6715000, dz: k.baza - M.poziomDzielnicy, poziomy: [0, ...U.poziomy.map((p) => p.h)] });
test('osadzenie: łuk obręczy, arkusze światła osobno i to samo miejsce w shaderze', () => {
  const p = O.punkt({ x: 100, y: 50, z: 140 }), X = SRODEK_T[0] - SRODEK[0] + 100; assert.ok(Math.abs(p.z - (140 + O.dz + X * X / 2 / O.r)) < 1e-9 && Math.abs(p.x - X) < .2);
  // rachunek shadera (`arkusz` w material.js) na liczbach
  const wShaderze = (q, zBazy) => { const luk = q.x * q.x / (2 * O.r), h = zBazy - luk - O.dz; let d = O.arkusze[0].slice(); O.progi.forEach((pr, i) => { if (h >= pr) d = d.map((v, n) => v + O.arkusze[i + 1][n] - O.arkusze[i][n]); }); return [q.x + d[0], q.y + d[1], q.z + d[2] - luk]; };
  for (const [poziom, h] of [[-1, 0], [0, 140], [2, 420], [3, 560], [4, 630]]) for (const [x, y] of [[-900, 1000], [700, -800]]) { const q = { x, y, z: h + 12, poziom }, a = O.wSwietle(q), g = O.punkt(q), b = wShaderze(g, O.punkt({ x, y, z: h + .1 }).z); for (const [i, n] of ['x', 'y', 'z'].entries()) assert.ok(Math.abs(a[n] - b[i]) < .4, `poziom ${poziom} ${n}: ${a[n]} ${b[i]}`); }
  // arkusze nie zachodzą na siebie ani na dzielnicę i mieszczą się na mapie ±6144 m
  const ramki = [U.poziomy[0].krawedz, ...U.poziomy.map((q) => q.krawedz)].map((P, i) => { const X0 = P.map((q) => q[0]), Y0 = P.map((q) => q[1]), z = i ? 0 : 420; return [Math.min(...X0) + ARKUSZE[i][0] - z / 4, Math.min(...Y0) + ARKUSZE[i][1] - z / 4, Math.max(...X0) + ARKUSZE[i][0] + z, Math.max(...Y0) + ARKUSZE[i][1] + z / 4]; }); ramki.push([-1880, -2700, 1650, 1600]);
  for (const [i, a] of ramki.entries()) { assert.ok(a.every((v) => Math.abs(v) < 6144), `${i}: ${a}`); for (const b of ramki.slice(i + 1)) assert.ok(a[2] < b[0] || b[2] < a[0] || a[3] < b[1] || b[3] < a[1], `arkusz ${i} zachodzi`); }
  const B = blokiSwiatla([{ p: Float32Array.from([0, 0, 0, 400, 0, 0, 0, 400, 0]), idx: [0, 1, 2], poziom: 0 }], (x, y) => [x, y], { X0: 0, BLOK: 64, BLOKOW: 10 }); assert.ok(B.size >= 21 && B.has(22), `${B.size}`);
});

test('materiały czytają światło z arkusza tarasu', () => {
  const zero = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType), swiatlo = utworzSwiatloMiasta({ pole: { x0: 0, oczko: 1, N: 1 }, wysokosci: zero, doMiasta: uniform(new THREE.Matrix4()), slotow: 64 }), os = new THREE.Matrix4().makeBasis(new THREE.Vector3(.8, -.6, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-.6, -.8, 0));
  const W = materialyDzielnicy({ os, poziom: 209, Umiasta: uniformyMiasta(), swiatlo, rodzaje: RODZAJE, ulica: null, tarasy: O }), S = scalModele([scianyTarasow(U).modele[4]]), R = utworzRysunek(S, 1, W.mebel, null, 'ściana'), g = new THREE.BufferGeometry(); for (const [n, t, q] of [['position', Float32Array, 3], ['normal', Int8Array, 4], ['pow', Float32Array, 4], ['noc', Int8Array, 4]]) g.setAttribute(n, new THREE.BufferAttribute(new t(3 * q), q, t === Int8Array)); g.setIndex([0, 1, 2]);
  for (const s of [...R.siatki, new THREE.Mesh(g, W.grunt)]) { const b = zbuduj(s); assert.match(b.vertexShader, /vArkusz/); assert.deepEqual(bledyPrzypisan(b.vertexShader), []); assert.deepEqual(bledyPrzypisan(b.fragmentShader), []); const miedzy = new Set([...b.vertexShader.matchAll(/@location\(\s*(\d+)\s*\)/g)].map((m) => m[1])); assert.ok(miedzy.size <= 16, `${miedzy.size}`); }
});

test('ściany i domy na tarasach zatrzymują okręt, a nad ulicą tarasu jest wolno', () => {
  const x0 = SRODEK_T[0], y0 = SRODEK_T[1], b = U.poziomy[1].domy.find((q) => !q.luk?.kappa), domy = Float64Array.from([x0 + b.x, y0 + b.y, b.dl / 2 - 1, b.gl / 2 - 1, Math.cos(b.obrot), Math.sin(b.obrot), 40, k.baza + 280]); ustawProbe({ tarasy: true, domy }); const P = utworzMiastoWojskowe({ orbita: o }), Q = new Float64Array(8), odstep = (x, y, h, naj = 400) => { Q[0] = S_WOJSKA + x; Q[1] = -6000 - h; Q[2] = y; Q[3] = naj; Q[4] = Q[5] = Q[6] = Q[7] = 0; P.zbierz(Q); return Q[3]; }; ustawProbe(null);
  assert.ok(odstep(x0 + b.x, y0 + b.y, k.baza + 300) < 0, 'dom na drugim tarasie'); assert.ok(Math.abs(odstep(x0 + b.x, y0 + b.y, k.baza + 280 + 90) - 50) < 1e-6, 'nad jego dachem'); assert.ok(odstep(x0 + b.x, y0 + b.y, k.baza + 200) < 0, 'w środku stopnia'); const u = U.poziomy[1].ulice[0].p[3]; assert.ok(odstep(x0 + u[0], y0 + u[1], k.baza + 280 + 6) > 0, 'na ulicy tarasu');
});

test('grunt, meble i drzewa wszystkich poziomów', DLUGI, () => {
  const j = (f) => JSON.parse(readFileSync(new URL('../dema/propy-miasta/modele/' + f, import.meta.url))), G = zbudujTarasy({ k, wieza, propy: j('propy-neon.json'), drzewa: j('drzewa-neon.json'), rabata: 1.2 }); assert.deepEqual(G.uwagi, []); assert.ok(G.drzewa.length > 12000 && G.propy.length > 25000);
  for (let p = -1; p < 5; p++) assert.ok(G.kawalki.some((q) => q.poziom === p && q.h === G.poziomy[p + 1]), `poziom ${p}`); for (const q of G.kawalki) for (let i = 2; i < q.pozycje.length; i += 3) if (q.pozycje[i] > .5 || q.pozycje[i] < -.2) assert.fail(`grunt na ${q.pozycje[i]}`);
  // żadne drzewo nie stoi w powietrzu
  for (const d of G.drzewa) if (d.poziom >= 0) { const p = U.poziomy[d.poziom]; assert.ok(wSrodku(p.krawedz, [d.x, d.y]) && !(p.sciana && wSrodku(p.sciana, [d.x, d.y])), `drzewo ${d.x} ${d.y}`); }
});
