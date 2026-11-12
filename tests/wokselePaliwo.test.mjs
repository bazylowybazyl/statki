// Paliwo z rozbitych zbiorników bazy piratów, które nie zapłonęły (src/3d/woksele/paliwoModel.js, paliwo.js; prośba użytkownika 2026-11-12).
// Wzorzec CPU: płyn ma pęd zbiornika (prędkość i obrót sprzed uderzenia), wycieka do wysokości wyrwy, wylatuje szybciej pod słupem płynu, rozbryzguje się.
// WGSL kerneli i siatek z Node (bez GPU): budują się, najwyżej 8 buforów storage, wierzchołki tylko do odczytu, bez nieprzypisanych zmiennych.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PALIWO, ruchSztywny, nowyStanZbiornika, krokZbiornika, wylot, predkoscPorcji, szansaWylotu, utrataWiazan, masaPorcji, rozlot, rozbryzg, paraUderzenia,
  symulujWyciek, objetoscWnetrza, budzetPorcji,
} from '../src/3d/woksele/paliwoModel.js';

/** Próbki walca (oś z) w ruchu sztywnym: v = v0 + ω × (x − c). */
function walec({ c = [0, 0, 0], v0 = [0, 0, 0], om = [0, 0, 0], r = 280, h = 880, n = 128 } = {}) {
  const pos = [], vel = [];
  for (let q = 0; q < n; q++) {
    const a = (q * 2.399963) % (2 * Math.PI), z = -h / 2 + (h * (q + 0.5)) / n;
    const x = [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a), c[2] + z];
    const d = [x[0] - c[0], x[1] - c[1], x[2] - c[2]];
    pos.push(...x);
    vel.push(v0[0] + om[1] * d[2] - om[2] * d[1], v0[1] + om[2] * d[0] - om[0] * d[2], v0[2] + om[0] * d[1] - om[1] * d[0]);
  }
  return { pos, vel, zywe: Array.from({ length: n }, (_, i) => i) };
}

test('ruch sztywny z próbek: środek, prędkość i obrót zbiornika', () => {
  const om = [0.3, -0.7, 1.1], v0 = [120, -40, -900], c = [7360, 400, -180];
  const { pos, vel, zywe } = walec({ c, v0, om });
  const r = ruchSztywny(pos, vel, zywe);
  // Środek próbek leży o ułamek jednostki obok środka walca, więc jego prędkość to v0 + ω × (c̄ − c).
  const d = [r.c[0] - c[0], r.c[1] - c[1], r.c[2] - c[2]];
  const vOcz = [v0[0] + om[1] * d[2] - om[2] * d[1], v0[1] + om[2] * d[0] - om[0] * d[2], v0[2] + om[0] * d[1] - om[1] * d[0]];
  for (let a = 0; a < 3; a++) {
    assert.ok(Math.abs(r.c[a] - c[a]) < 2, `c[${a}] ${r.c[a]}`);
    assert.ok(Math.abs(r.v[a] - vOcz[a]) < 1e-6, `v[${a}] ${r.v[a]}`);
    assert.ok(Math.abs(r.om[a] - om[a]) < 1e-3, `ω[${a}] ${r.om[a]} zamiast ${om[a]}`);
  }
  // Próbki w jednej linii: regularyzacja, bez NaN.
  const l = ruchSztywny([0, 0, 0, 0, 0, 100], [0, 0, 0, 1, 0, 0], [0, 1]);
  assert.ok(l.om.every(Number.isFinite));
});

test('budżet: wnętrze zbiornika B1R (r 300, z −636…296) to około 3100 porcji', () => {
  const zb = { r: 300, z0: -636, z1: 296 };
  const V = objetoscWnetrza(zb, 40);
  assert.ok(Math.abs(V - Math.PI * 220 * 220 * 772) < 1);
  const b = budzetPorcji(zb, 40);
  assert.ok(b > 2500 && b < 3500, `budżet ${b}`);
});

test('wyciek ze stojącego zbiornika: płyn schodzi do wysokości wyrwy i staje, wyrwa przy dnie opróżnia prawie wszystko', () => {
  const wys = symulujWyciek({ zW: 400 });
  assert.ok(Math.abs(wys.poziomNadDnem - 400) < 60, `poziom ${wys.poziomNadDnem}`);
  assert.ok(wys.pozostalo > 0.4 * wys.budzet, 'nad wyrwą płyn zostaje');
  const nisko = symulujWyciek({ zW: 20 });
  assert.ok(nisko.pozostalo < 0.12 * nisko.budzet, `zostało ${nisko.pozostalo} z ${nisko.budzet}`);
  // Torricelli: im głębiej pod lustrem, tym szybciej.
  assert.ok(nisko.vPierwszy > wys.vPierwszy * 1.3, `${nisko.vPierwszy} vs ${wys.vPierwszy}`);
  assert.ok(nisko.vPierwszy < PALIWO.vWylotMax);
  // Wyrwa nad lustrem: sama para, płynu nie ma.
  const sucha = symulujWyciek({ zW: 740 });
  assert.equal(sucha.pozostalo, sucha.budzet);
});

test('bezwładność: zbiornik staje na uderzeniu, a płyn leci dalej z prędkością sprzed niego, potem zwalnia z tauPlynu', () => {
  const dt = 1 / 60, g = [0, 0, 0];
  const s = nowyStanZbiornika();
  const v0 = [0, 0, -3000];
  let p = walec({ v0 });
  for (let k = 0; k < 120; k++) krokZbiornika(s, ruchSztywny(p.pos, p.vel, p.zywe), g, dt, 1000, 1000, p.pos, p.zywe);
  assert.ok(Math.abs(s.vf[2] + 3000) < 1, `płyn leci ze zbiornikiem: ${s.vf[2]}`);
  p = walec({ v0: [0, 0, 0] });
  krokZbiornika(s, ruchSztywny(p.pos, p.vel, p.zywe), g, dt, 1000, 1000, p.pos, p.zywe);
  assert.ok(s.vf[2] < -2500, `tuż po uderzeniu płyn leci dalej: ${s.vf[2]}`);
  // Pozorne ciążenie wskazuje kierunek uderzenia (płyn napiera na przód zbiornika).
  assert.ok(s.kier[2] < -0.99, `kierunek ${s.kier}`);
  const w = wylot(s, [0, 0, -440], 400, 40);
  assert.ok(w.mokro > 0.99 && w.v > 1000, `przód mokry i wylot szybki: ${JSON.stringify(w)}`);
  const wTyl = wylot(s, [0, 0, 440], 400, 40);
  assert.ok(wTyl.mokro < 0.01, 'tył suchy');
  for (let k = 0; k < 60; k++) krokZbiornika(s, ruchSztywny(p.pos, p.vel, p.zywe), g, dt, 1000, 1000, p.pos, p.zywe);
  assert.ok(Math.abs(s.vf[2]) < 3000 * Math.exp(-1 / PALIWO.tauPlynu) * 1.2, `po sekundzie płyn prawie stoi: ${s.vf[2]}`);
});

test('obrót: porcja z wirującego zbiornika dostaje ω × r (spirala), w spadku swobodnym płyn nie ma dna', () => {
  const dt = 1 / 60, om = [0, 0, 2], g = [0, 0, -400];
  const s = nowyStanZbiornika();
  for (let k = 0; k < 90; k++) {
    const t = k * dt;
    const p = walec({ v0: [0, 0, -400 * t], om });
    krokZbiornika(s, ruchSztywny(p.pos, p.vel, p.zywe), g, dt, 1000, 1000, p.pos, p.zywe);
  }
  assert.ok(Math.abs(s.omf[2] - 2) < 0.01, `ω płynu ${s.omf}`);
  assert.ok(s.gAppL < 0.25 * 400 * PALIWO.niewazkosc, `nieważkość: |g poz.| ${s.gAppL}`);
  const x = [280, 0, 0];
  const w = wylot(s, x, 400, 40);
  assert.ok(Math.abs(w.mokro - s.wyp) < 0.05, 'w nieważkości mokro = wypełnienie');
  const v = predkoscPorcji(s, x, w);
  assert.ok(Math.abs(v[1] - 2 * 280) < 15, `styczna ω r: ${v[1]}`);
  assert.ok(v[0] > PALIWO.vPary * 0.9, 'wylot na zewnątrz');
});

test('wylot, krawędź, krople, rozbryzg', () => {
  assert.equal(utrataWiazan(0b111111, 0b111111), 0);
  assert.equal(utrataWiazan(0b111111, 0b100101), 3);
  assert.equal(utrataWiazan(0b0011, 0b1100), 2, 'nowe bity spoza spoczynku się nie liczą');
  assert.ok(szansaWylotu(300, 1, 40, 1 / 60) > 0.2 && szansaWylotu(300, 1, 40, 1 / 60) < 0.3);
  assert.equal(szansaWylotu(1e5, 1, 40, 1 / 60), 1);
  assert.equal(masaPorcji(0), 1);
  assert.ok(Math.abs(masaPorcji(100) - (1 - PALIWO.odparowanie)) < 1e-9);
  assert.equal(rozlot(0), 0);
  assert.ok(rozlot(100) <= PALIWO.vRozlotu * PALIWO.tauRozlotu + 1e-9);
  const r = rozbryzg([300, 0, -2000], [0, 0, 1]);
  assert.equal(r.vS, 2000);
  assert.ok(Math.abs(r.v[0] - 300 * PALIWO.poslizg) < 1e-9 && r.v[2] > 0 && r.v[2] < 200);
  assert.equal(paraUderzenia(100), 0);
  assert.equal(paraUderzenia(5000), 1);
});

// ── WGSL z Node ──
import * as THREE from 'three/webgpu';
import { createWokseleSolver } from '../src/3d/woksele/solver.js';
import { createWokseleObraz } from '../src/3d/woksele/obraz.js';
import { createPaliwo, czyZbiornik } from '../src/3d/woksele/paliwo.js';

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
const camera = new THREE.PerspectiveCamera(32, 1, 20, 4e6);

/** Zmienna WGSL czytana przed pierwszym przypisaniem (pułapki 36, 39). */
function nieprzypisane(kod) {
  const zle = [];
  for (const nazwa of new Set([...kod.matchAll(/var (nodeVar\d+)\b/g)].map((m) => m[1]))) {
    const zapis = kod.search(new RegExp(`\\b${nazwa}\\s*(\\.[xyzw]+\\s*)?=[^=]`));
    const odczyt = kod.search(new RegExp(`(?<!var )\\b${nazwa}\\b(?!\\s*(\\.[xyzw]+\\s*)?=[^=])`));
    if (odczyt >= 0 && (zapis < 0 || odczyt < zapis)) zle.push(nazwa);
  }
  return zle;
}
function zbudujSiatke(mesh, scena) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.scene = scena;
  b.camera = camera;
  b.material = mesh.material;
  b.lightsNode = renderer.lighting.getNode(scena);
  b.build();
  return b;
}
const kodKernela = (k) => { const b = renderer.backend.createNodeBuilder(k, renderer); b.build(); return b.computeShader; };

test('nazwy zbiorników: P-1…P-3 tak, kolektor P-M i pomosty nie', () => {
  assert.ok(czyZbiornik('P-1') && czyZbiornik('P-3'));
  assert.ok(!czyZbiornik('P-M') && !czyZbiornik('P-P') && !czyZbiornik('P-S') && !czyZbiornik(undefined));
});

test('paliwo: kernele i siatki budują się, najwyżej 8 buforów storage, wierzchołki tylko do odczytu, bez nieprzypisanych zmiennych', () => {
  const s = createWokseleSolver({ ciagliwe: true });
  const o = createWokseleObraz({ solver: s, camera, kawalki: true, skora: true });
  const pal = createPaliwo({ solver: s });
  pal.polacz(o.scene);
  for (const [nazwa, k] of Object.entries(pal.kernele)) {
    const kod = kodKernela(k);
    assert.ok((kod.match(/var<storage/g) || []).length <= 8, `${nazwa}: ${kod.match(/var<storage[^;]*/g)?.join('\n')}`);
    const nazwy = [...kod.matchAll(/var<storage[^>]*> (\w+)/g)].map((m) => m[1]);
    assert.equal(new Set(nazwy).size, nazwy.length, `${nazwa}: podwójna deklaracja bufora: ${nazwy.join(', ')}`);
    assert.deepEqual(nieprzypisane(kod), [], nazwa);
  }
  for (const mesh of pal.siatki()) {
    const b = zbudujSiatke(mesh, o.scene);
    assert.ok((b.vertexShader.match(/var<storage/g) || []).length <= 8, mesh.name);
    assert.doesNotMatch(b.vertexShader, /var<storage, read_write>/, mesh.name);
    assert.deepEqual(nieprzypisane(b.vertexShader), [], `${mesh.name}: wierzchołek`);
    assert.deepEqual(nieprzypisane(b.fragmentShader), [], `${mesh.name}: fragment`);
  }
});

test('paliwo nie zmienia solvera ani obrazu: WGSL kerneli i brył ten sam z modułem i bez', () => {
  const a = createWokseleSolver({ ciagliwe: true });
  const b = createWokseleSolver({ ciagliwe: true });
  createPaliwo({ solver: b });
  for (const k of Object.keys(a.kernele)) assert.equal(kodKernela(a.kernele[k]), kodKernela(b.kernele[k]), k);
  const oa = createWokseleObraz({ solver: a, camera, kawalki: true });
  const ob = createWokseleObraz({ solver: b, camera, kawalki: true });
  createPaliwo({ solver: b }).polacz(ob.scene);
  assert.equal(zbudujSiatke(oa.mesh, oa.scene).vertexShader, zbudujSiatke(ob.mesh, ob.scene).vertexShader);
});

test('paliwo w grze: hak światła z maski słońca (sunVisibility, sunFill) tylko we fragmencie, siatki się budują', async () => {
  const { sunVisibility, sunFill } = await import('../src/3d/sunShadowMask.js');
  const s = createWokseleSolver({ ciagliwe: false });
  const o = createWokseleObraz({ solver: s, camera, wGrze: true });
  const pal = createPaliwo({ solver: s, swiatlo: () => { const v = sunVisibility().toVar('palVis'); return { slonce: v, otoczenie: sunFill(v) }; } });
  pal.polacz(o.scene);
  for (const mesh of pal.siatki()) {
    const b = zbudujSiatke(mesh, o.scene);
    assert.deepEqual(nieprzypisane(b.fragmentShader), [], `${mesh.name}: fragment`);
    assert.doesNotMatch(b.vertexShader, /palVis/, `${mesh.name}: maska słońca w wierzchołku`);
    assert.match(b.fragmentShader, /palVis/, `${mesh.name}: maska słońca we fragmencie`);
  }
});

test('zapłon i trafienie: zbiornik zapalony nie wylewa nawet po włączeniu wszystkich, trafienie w rzut zbiornika włącza rysunek płynu', () => {
  const s = createWokseleSolver({ ciagliwe: false, maxNodes: 4000 });
  const pal = createPaliwo({ solver: s });
  // Dwa zbiorniki po 8 węzłów (walce 2 × 2 × 2 przy dx 40), reszta budynków pomijana.
  const n = 32, pos = new Float32Array(3 * n), maska = new Uint32Array(n).fill(0b111111);
  for (let i = 0; i < n; i++) { pos[3 * i] = (i % 2) * 40; pos[3 * i + 1] = ((i >> 1) % 2) * 40; pos[3 * i + 2] = ((i >> 2) % 2) * 40; }
  pal.wczytaj({ n, dx: 40, g: 400, pos, maska }, [{ start: 0, n: 8, nazwa: 'P-1' }, { start: 8, n: 8, nazwa: 'P-M' }, { start: 16, n: 8, nazwa: 'P-2' }]);
  assert.deepEqual(pal.zbiorniki.map((z) => z.nazwa), ['P-1', 'P-2']);
  assert.ok(pal.zbiorniki.every((z) => z.wl), 'po wczytaniu wylewają (przestrzelony cieknie także przed HP 0, decyzja użytkownika 2026-11-12)');
  assert.ok(pal.trafia(20, 20) && pal.trafia(-100, 20, 150), 'rzut zbiornika z zapasem');
  assert.ok(!pal.trafia(-100, 20) && !pal.trafia(5000, 0, 150));
  pal.wlaczWszystkie(false);
  assert.ok(pal.zapal('P-1'));
  assert.ok(!pal.zapal('P-M'), 'kolektor to nie zbiornik');
  pal.wlaczWszystkie(true);
  assert.deepEqual(pal.zbiorniki.map((z) => [z.nazwa, z.wl]), [['P-1', false], ['P-2', true]]);
  pal.wczytaj({ n, dx: 40, g: 400, pos, maska }, [{ start: 0, n: 8, nazwa: 'P-1' }]);
  assert.equal(pal.zbiorniki[0].zapalony, false, 'nowa gra: zbiorniki od nowa');
});
