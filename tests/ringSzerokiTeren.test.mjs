// Ląd liczą dwa miejsca: rdzeń (kontakt okrętu) i kernel na karcie (obraz). Tu biegnie prawdziwy WGSL kernela w Node.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MIASTA_RINGU, PRZEJSCIE_MIASTA, doMiasta } from '../src/game/ringSzeroki/miasta.js';
import { KOLUMN, KRATKA, tabelaDrog } from '../src/game/ringSzeroki/drogi.js';
import * as THREE from 'three/webgpu';
import { MAPA_LADU } from './helpers/ladRingu.mjs';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { srodowisko, tlumacz } from './helpers/wgslNaJs.mjs';
import { utworzLad } from '../src/game/ringSzeroki/teren.js';
import { oknaLadu, BOK, L_DO } from '../src/game/ringSzeroki/okna.js';
import { ILE_JEDN } from '../src/game/ringSzeroki/mapa.js';
import { DOL } from '../src/game/ringSzeroki/wymiary.js';
import { NABRZEZE, S_WOJSKA, jestBasen, sciana } from '../src/game/ringSzeroki/doki.js';
import { miastoWojsko } from '../src/game/ringSzeroki/miastoWojsko.js';
import { wypiekLadu } from '../src/3d/ringSzeroki/wypiekLadu.js';

// Miejsca w dokach miasta wojskowego: ściana nabrzeża dolna i górna, grobla alei, koniec basenów, przejście do zwykłego tarasu.
const DOKI_PROBY = [[-30e3, 15e3], [5e3, 14.6e3], [-9.1e3, 9e3], [40e3, 13e3], [61.5e3, 6e3], [68e3, 3e3], [-20e3, 135e3], [35e3, 137e3], [12e3, 140e3]].map(([x, d]) => [S_WOJSKA + x, d]);
const O = { ladRingu: { r: 6721000, kat: 1.0044487790733476, seed: 20261213 } }, lad = utworzLad(O), JED = lad.jednostka;

async function karta() {
  const okna = oknaLadu(lad), W = wypiekLadu(lad, MAPA_LADU, okna, tabelaDrog(lad)), A = atrapaGpu({ szer: 64, wys: 64 });
  const renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst });
  await renderer.init();
  const m = MAPA_LADU, pas = 8192;
  const adres = (x, y) => (y % m.ny) * m.nx + Math.floor(y / m.ny) * pas + x;
  const lustra = new Map([
    [W.mapa.wys, { load: (x, y) => { const h = m.h[adres(x, y)]; return [(h >> 8) / 255, (h & 255) / 255, 0, 1]; } }],
    [W.mapa.bajt, { load: (x, y) => [m.bajt[adres(x, y)] / 255, 0, 0, 1] }]
  ]);
  const wynik = { wys: 0, ksztalt: null };
  lustra.set(W.T.wys, { store: (xy, v) => { wynik.wys = v[0]; } });
  lustra.set(W.T.nurt, { store: () => {} });
  lustra.set(W.T.ksztalt, { store: (xy, v) => { wynik.ksztalt = v; } });
  const K = W.kernele[0]; let f = null, S = null;
  return { okna, uruchom() {
    W.przygotuj(); renderer.compute(K);
    if (!f) { const s = srodowisko(renderer, K, lustra); f = tlumacz(s.kod); S = s.O; }
    return (i) => { f(i, S); return wynik; };
  } };
}

test('kernel karty i rdzeń dają tę samą wysokość i to samo lustro na górach, nizinie, rzekach i w morzu', async () => {
  const G = await karta(), miejsca = [[4720e3, 18e3], [4800e3, 60e3], [4938e3, 70e3], [5030e3, 76e3], [12345e3, 90e3], [2060e3, 9e3], [2050e3, 60e3], [0, 40e3], [33000e3, 5e3], ...DOKI_PROBY];
  let maks = 0, woda = 0, n = 0;
  for (const [s, d] of miejsca) for (const nad of [1500, 9000]) {
    const a = O.ladRingu.kat - s / lad.r, rho = lad.r - 6000 - nad - 3000;
    const S = G.okna.ustaw(rho * Math.cos(a), rho * Math.sin(a), DOL + d, 99), licz = G.uruchom();
    for (let k = 0; k < S.n; k++) {
      const [od, l, i0, j0, w, h] = S.prost.subarray(k * 6, k * 6 + 6), oczko = JED * 2 ** l;
      for (let q = 0; q < 24; q++) {
        const x = (q * 7919 + 13) % w, y = (q * 104729 + 57) % h, i = i0 + x, j = j0 + y;
        const D = j * oczko; if (D > lad.szerokosc) continue;
        const { wys: h1, ksztalt: k1 } = licz(od + y * w + x), p = lad.przekroj((((i * 2 ** l) % ILE_JEDN) + ILE_JEDN) % ILE_JEDN * JED), c = {};
        lad.q[0] = D; lad.probkaT(p, c, oczko);
        const r = Math.abs(h1 - c.h);
        maks = Math.max(maks, r); n++;
        if (c.woda > 0) woda++;
        if (Math.abs(c.woda) > .5 && c.rzeka > 2 * oczko) assert.equal(k1[0] > .5, c.woda > 0, `brzeg jeziora i morza w tym samym miejscu, s ${s} d ${D} poziom ${l} woda ${c.woda} rzeka ${c.rzeka} X ${(((i * 2 ** l) % ILE_JEDN) + ILE_JEDN) % ILE_JEDN} karta ${k1} ${h1} ${c.h}`);
        assert.ok(r < .6, `s ${s / 1000} km, X ${(((i * 2 ** l) % ILE_JEDN) + ILE_JEDN) % ILE_JEDN} D ${D}, poziom ${l}: karta ${h1}, rdzeń ${c.h}, rzeka ${c.rzeka}`);
      }
    }
  }
  assert.ok(n > 1500 && woda > 100, `${n} próbek, ${woda} w wodzie`);
});

test('zapas szczegółu ogranicza grunt od góry, krawędź obręczy trzyma ląd i wodę poza przełęczami', () => {
  const Z = {}, c = {};
  for (let k = 0; k < 6000; k++) {
    const p = lad.przekroj(k * 7039.7), d = (k * 5381.3) % 145000;
    lad.zarys(p, d, Z); lad.probka(p, d, c);
    assert.ok(c.h <= Z.gora, `s ${k * 7.04}, d ${d}: ${c.h} ponad ${Z.gora}`);
    assert.ok(c.h > (Math.abs(d - 75000) < 7000 ? -2800 : -41) && c.h < 8100);      // pod miastami tor schodzi w wykop, dna górnych doków leżą na −40 m
  }
  // Przy dolnej ścianie leży równy taras, a morze kończy się przed nim brzegiem.
  for (let s = 0; s < lad.obwod; s += 41300) {
    if (Math.abs(s - S_WOJSKA) < 76000) continue; const p = lad.przekroj(s);
    for (const d of [0, 1500, 3200]) { lad.probka(p, d, c); assert.ok(Math.abs(c.h - 650) < 1e-6 && c.woda < 0, `taras na km ${s / 1000}, ${d} m: ${c.h}`); }
  }
});

test('lustra są poziome, a rzeki nigdzie nie płyną pod górę', () => {
  const { xy, wz, poziomy } = MAPA_LADU, n = xy.length / 4, koniec = new Map();
  for (let k = 0; k < n; k++) {
    assert.ok(wz[4 * k + 2] >= wz[4 * k + 3] - 1e-3, `odcinek ${k}: ${wz[4 * k + 2]} → ${wz[4 * k + 3]}`);
    koniec.set((xy[4 * k] + xy[4 * k + 2]) % ILE_JEDN + ':' + (xy[4 * k + 1] + xy[4 * k + 3]), wz[4 * k + 3]);
  }
  let styki = 0;
  for (let k = 0; k < n; k++) {
    const z = koniec.get(xy[4 * k] + ':' + xy[4 * k + 1]);
    if (z === undefined) continue;
    styki++; assert.ok(z >= wz[4 * k + 2] - 1e-3, 'próg pod górę na styku odcinków');
  }
  assert.ok(styki > n * .8);
  // W jeziorze każdy punkt ma to samo lustro.
  const c = {}; let mokre = 0;
  for (let k = 0; k < 20000; k++) {
    const p = lad.przekroj(4600e3 + (k * 7919.3) % 550e3); lad.probka(p, (k * 1237.7) % 145000, c);
    if (c.woda > 0 && c.rzeka > 0) { mokre++; assert.ok([...poziomy].some((q) => Math.abs(q - c.lustro) < 1e-3)); }
  }
  assert.ok(mokre > 1500);
});

test('okna: po dowolnym locie w pamięci leży ten sam ląd co po przeliczeniu od zera, płaty kryją go raz', () => {
  const A = oknaLadu(lad), tresc = A.okna.map(() => new Map());
  const adres = (q, i, j) => { const x = ((i % q.dl) + q.dl) % q.dl; return x + ':' + (q.l < 8 ? j % BOK : j); };
  function krok(s, d, nad) {
    const a = O.ladRingu.kat - s / lad.r, rho = lad.r - 6000 - nad, S = A.ustaw(rho * Math.cos(a), rho * Math.sin(a), DOL + d, 99);
    for (let k = 0; k < S.n; k++) { const [, l, i0, j0, w, h] = S.prost.subarray(k * 6, k * 6 + 6); if (l < 9) continue; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) tresc[l].set(adres(A.okna[l], i0 + x, j0 + y), (((i0 + x) % (ILE_JEDN / 2 ** l)) + ILE_JEDN / 2 ** l) % (ILE_JEDN / 2 ** l) + ':' + (j0 + y)); }
    return S;
  }
  let s = 42100e3;
  for (let k = 0; k < 40; k++) { s += 90000 / 6; krok(s, 75000 + 300 * k, 8800); }
  krok(s + 3e6, 20000, 12000); krok(s + 3e6 - 4000, 20000, 12000);
  for (let l = 9; l <= L_DO; l++) {
    const q = A.okna[l], ile = ILE_JEDN / 2 ** l, w = Math.min(q.dl, ile);
    for (let i = q.i0; i < q.i0 + w; i += 3) for (let j = 0; j < q.wierszy; j++) assert.equal(tresc[l].get(adres(q, i, j)), ((i % ile) + ile) % ile + ':' + j, `poziom ${l}`);
  }
  // Pole płatów gruntu = pole lądu, bez dziur i bez nakładania.
  A.stan.wszystkie = true;
  for (const [luk, d, nad] of [[0, 75e3, 8800], [300, 2e3, 3000], [21e6, 140e3, 900], [5e6, 70e3, 2e7]]) {
    krok(luk, d, nad); const n = A.platy({ przod: [1, 0, 0], polowa: 1 }), P = A.stan.platy; let pole = 0; const sciany = [0, 0, 0, 0];
    for (let k = 0; k < n; k++) {
      const bok = 64 * 2 ** P[4 * k], y0 = P[4 * k + 2] * bok, W = lad.szerokosc / JED;
      if (P[4 * k + 3] === 0) pole += bok * Math.max(0, Math.min(W, y0 + bok) - y0); else sciany[P[4 * k + 3]] += bok;
    }
    assert.ok(Math.abs(pole / (ILE_JEDN * lad.szerokosc / JED) - 1) < 1e-9, `pole ${pole / (ILE_JEDN * lad.szerokosc / JED)}`);
    for (const r of [1, 2, 3]) assert.equal(sciany[r], ILE_JEDN, `rodzaj ${r}`);
  }
});

test('pod czterema miastami i na całej ich szerokości ląd jest niski, bez jezior, morza i lokalnych dróg', () => {
  const q = {}, T = tabelaDrog(lad), km = lad.obwod / 1000;
  assert.deepEqual(MIASTA_RINGU.map((m) => m.s), [41329, 3000, 5500, 14900]);
  for (const m of MIASTA_RINGU) {
    let n = 0, stojacej = 0, naj = 0;
    for (let s = m.s - m.pol; s <= m.s + m.pol; s += 1.7) for (let d = .6; d < 145; d += 2.3) {
      const p = lad.przekroj(s * 1000); if (d * 1000 > p.do) continue;
      lad.probka(p, d * 1000, q); n++; naj = Math.max(naj, q.h); if (q.woda > 0 && q.rzeka > 0) stojacej++;
    }
    assert.ok(naj < 700, `${m.id}: najwyżej ${naj} m`);
    assert.ok(stojacej < n * .002, `${m.id}: ${stojacej} z ${n} punktów w stojącej wodzie`);
  }
  for (let k = 0; k < T.length; k += 8) if (T[k + 2]) { const s = ((k / 8 % KOLUMN) * KRATKA + T[k]) * lad.jednostka / 1000; assert.ok(doMiasta(s, km) >= 4, `skrzyżowanie na km ${s}`); }
});

test('doki miasta wojskowego: dno pod każdym pirsem i między nimi, równe nabrzeże przed ścianą, grobla pod aleją na wylot', () => {
  const c = {}, h = (x, d) => lad.probka(lad.przekroj(S_WOJSKA + x), d, c).h, M = miastoWojsko();
  for (const p of M.pirsy) {
    const n = p.gora ? NABRZEZE.gora : NABRZEZE.dol, dno = p.gora ? NABRZEZE.dnoGora : NABRZEZE.dnoDol, S = sciana(p.x, p.gora), zn = p.gora ? 1 : -1;
    for (const bok of [-p.sz / 2 - 300, 0, p.sz / 2 + 300]) for (const od of [200, 1500, 5000]) assert.ok(Math.abs(h(p.x + bok, S + zn * od) - dno) < 2, `${p.rodzaj} x ${p.x | 0} ${od} m za ścianą: ${h(p.x + bok, S + zn * od)}`);
    for (const od of [5, 200, 400]) assert.ok(Math.abs(h(p.x, S - zn * od) - n) < 1, `nabrzeże przed pirsem x ${p.x | 0}`);
  }
  for (const x of [-9100, -9600]) for (const d of [100, 3000, 8000, 14000]) assert.ok(Math.abs(h(x, d) - NABRZEZE.dol) < 2, `grobla x ${x} d ${d}: ${h(x, d)}`);
  assert.ok(!jestBasen(-9100, false) && jestBasen(-14000, false));
  for (const x of [-76000, 76000]) assert.ok(Math.abs(h(x, 2000) - 650) < 12, `taras przy kolumnie końcowej: ${h(x, 2000)}`);
});
