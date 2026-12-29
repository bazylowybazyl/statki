// Próbna dzielnica z city buildera na lądzie ringu: miejsce w mieście wojskowym, materiały buildera w osiach ringu, rysunek pośredni i pole zderzeń. Wyłączona próba nie zmienia miasta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/ladRingu.mjs';
import './helpers/bezKarty.mjs';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { zbuduj } from './helpers/swiatlaProbne.mjs';
import { bledyPrzypisan } from './helpers/wgslPrzypisania.mjs';
import { ustawTrybCieniCial3D } from '../src/3d/sunShadowMask.js';
import { S_WOJSKA } from '../src/game/ringSzeroki/doki.js';
import { POW, miastoNaLadzie, siatkaStala } from '../src/game/ringSzeroki/miastoStale.js';
import { utworzMiastoWojskowe } from '../src/game/ringSzeroki/miastoZderzenia.js';
import { doPracy } from '../src/game/ringSzeroki/miastoPraca.js';
import { miejscaKwartalu } from '../src/game/ringSzeroki/miastoDomy.js';
import { utworzLad } from '../src/game/ringSzeroki/teren.js';
import { KWARTAL, OBRYS, SRODEK, doDzielnicy, ustawProbe, wWylocie } from '../src/game/dzielnicaProbna/miejsce.js';
import { RODZAJE } from '../src/game/cityPlan/grunt/przekroje.js';
import { uniformyMiasta } from '../src/3d/ringSzeroki/miasto/swiatlo.js';
import { polowka, spakujGrunt } from '../src/gra/dzielnicaProbna/pakowanie.js';
import { scalModele, utworzRysunek } from '../src/gra/dzielnicaProbna/modele.js';
import { materialyDzielnicy } from '../src/gra/dzielnicaProbna/material.js';
import { utworzSwiatloMiasta } from '../dema/budowa-miasta/swiatloMiasta.js';
import { brylaSzybyTn, brylaZastepczaTn } from '../dema/budowa-miasta/budowleTn.js';
import { GLEBOKIE_BIUR_TN, GLEBOKIE_TN } from '../src/game/cityBuilder/katalogBudowy.js';

ustawTrybCieniCial3D(true);
const o = { r: 6721000, kat: 1.0044487790733476, obwod: 2 * Math.PI * 6721000 }; o.ladRingu = { r: o.r, kat: o.kat, seed: 20261213 };
const lad = utworzLad(o), bez = miastoNaLadzie(lad, S_WOJSKA); ustawProbe({}); const M = miastoNaLadzie(lad, S_WOJSKA); ustawProbe(null);

test('kwartał oddaje miejsce, a ulice dookoła schodzą się z poziomem dzielnicy', () => {
  const k = M.kwartaly[KWARTAL]; assert.equal(k.wieza, undefined); assert.equal(miejscaKwartalu(doPracy(k), [], 0).length, 0, 'żadnego domu miasta wojskowego');
  for (const [x, y] of k.p) assert.ok(doDzielnicy(x, y) < 16, `narożnik ${x} ${y}`);
  const S = siatkaStala(M), ile = (q, id) => { let n = 0; for (let v = 0; v < q.n; v++) if (q.d[2 * v] >>> 21 === id && (q.d[2 * v] >>> 16 & 31) !== POW.posadzka) n++; return n; }; assert.equal(ile(S, KWARTAL), 0); assert.ok(ile(siatkaStala(bez), KWARTAL) > 100);
  for (let i = 0; i < 40; i++) { const x = OBRYS.x0 + (OBRYS.x1 - OBRYS.x0) * i / 39; assert.ok(Math.abs(M.posadzka(x, OBRYS.y1 + 200) - M.poziomDzielnicy + .5) < 1e-6); }
  assert.equal(M.posadzka(-20000, -40000), bez.posadzka(-20000, -40000)); let naj = 0; for (let y = -70000; y < -58000; y += 150) for (let x = -1500; x < 7000; x += 150) if (doDzielnicy(x, y) > 0) naj = Math.max(naj, Math.abs(M.posadzka(x + 50, y) - M.posadzka(x, y)) / 50); assert.ok(naj < .12, `najbardziej stromo ${naj}`);
  // sąsiednie niskie kwartały nie toną w podniesionej ulicy
  for (const q of M.kwartaly) if (q.id !== KWARTAL && q.p.some(([x, y]) => doDzielnicy(x, y) < 1400)) for (const [x, y] of q.p) assert.ok(M.posadzka(x, y) < q.baza + (q.tarasy ? 60 : 13), `kwartał ${q.id}`);
  assert.ok(wWylocie(1330, -63094) && !wWylocie(1330, -63500) && !wWylocie(-1330, -63094));
});

const D3 = new Map([['a', brylaZastepczaTn(GLEBOKIE_TN['tn-kw-78-n'])], ['b', brylaSzybyTn()], ['c', brylaZastepczaTn(GLEBOKIE_BIUR_TN['tn-bs-52'])]].map(([n, w]) => [n, w.geo])); D3.get('b').userData.szyby = { od: 3, ile: 3 };
const zero = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType), swiatlo = utworzSwiatloMiasta({ pole: { x0: 0, oczko: 1, N: 1 }, wysokosci: zero, doMiasta: uniform(new THREE.Matrix4()), slotow: 2112 });
const os = new THREE.Matrix4().makeBasis(new THREE.Vector3(.8, -.6, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-.6, -.8, 0)), W = materialyDzielnicy({ os, r: 6714800, poziom: 209, Umiasta: uniformyMiasta(), swiatlo, rodzaje: RODZAJE, ulica: null });

test('scalone modele: każdy model ma swój rozkaz, a szyby osobny rysunek', () => {
  const S = scalModele([...D3].map(([nazwa, geo]) => ({ nazwa, geo }))), R = utworzRysunek(S, 8, W.dom, W.szyby, 'próba'); assert.equal(R.siatki.length, 2); const m = S.modele.get('c'), g = D3.get('c'); assert.equal(m.ile, g.index.count); assert.equal(S.indeks.array[m.od], g.index.array[0]);
  R.zacznij(); R.licznik[0] = 2; R.licznik[2] = 3; assert.ok(R.rozloz()); const gdzie = [0, 2, 2, 0, 2].map((q) => R.miejsce(q) / 12); assert.deepEqual(gdzie, [0, 2, 3, 1, 4]); R.koniec(true); const r = R.siatki[0].geometry.indirect.array; assert.deepEqual([...r.slice(0, 5)], [S.modele.get('a').ile, 2, 0, 0, 0]); assert.deepEqual([...r.slice(10, 15)], [m.ile, 3, m.od, m.baza, 2]);
  assert.deepEqual(R.siatki[0].geometry.indirectOffset, [0, 40]); assert.equal(R.siatki[1].visible, false, 'model z szybami nie stoi');
});

test('materiały buildera budują się w osiach ringu: położenie i kierunki z dzielnicy, bez świateł sceny', () => {
  const S = scalModele([...D3].map(([nazwa, geo]) => ({ nazwa, geo }))), R = utworzRysunek(S, 8, W.dom, W.szyby, 'próba'), g = new THREE.BufferGeometry(); for (const [n, t, k] of [['position', Float32Array, 3], ['normal', Int8Array, 4], ['pow', Float32Array, 4], ['noc', Float32Array, 4]]) g.setAttribute(n, new THREE.BufferAttribute(new t(3 * k), k, t === Int8Array)); g.setIndex([0, 1, 2]);
  for (const s of [...R.siatki, new THREE.Mesh(g, W.grunt)]) {
    const b = zbuduj(s), f = b.fragmentShader; assert.match(b.vertexShader, /vDzielnica/, s.material.name); assert.ok(f.length > 8000, `${s.material.name}: ${f.length}`);
    assert.doesNotMatch(f, /v_positionWorld/, `${s.material.name}: położenie w scenie`); assert.deepEqual(bledyPrzypisan(f), [], s.material.name); assert.ok((f.match(/var<uniform>/g) ?? []).length <= 12); const probnikow = new Set(f.match(/: sampler\b/g) ? f.match(/var (\w+)\s*: sampler/g) : []); assert.ok(probnikow.size <= 16, `${s.material.name}: ${probnikow.size} próbników`);
  }
});

test('połówki i pakowanie gruntu trzymają liczby buildera', () => {
  for (const v of [0, 1, -1, .5, .95, 32, -28.25, 1064, -10032, 2.4]) { const h = new Uint16Array([polowka(v)]), e = h[0] >> 10 & 31, w = (h[0] & 0x8000 ? -1 : 1) * (e ? 2 ** (e - 15) * (1 + (h[0] & 1023) / 1024) : 0); assert.ok(Math.abs(w - v) <= Math.abs(v) * .0006, `${v} → ${w}`); }
  const k = { warstwa: 'grunt', ox: 1000, oy: -500, pozycje: Float32Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9]), normalne: Float32Array.from([0, 0, 1, 0, 0, 1, 1, 0, 0]), pow: new Float32Array(12), noc: new Float32Array(12), indeksy: Uint16Array.from([0, 1, 2]) }, g = spakujGrunt(k); assert.deepEqual([...g.p.slice(0, 3)], [1001, -498, 3]); assert.equal(g.n[2], 127);
});

test('domy są twarde: okręt nie przelatuje przez biurowiec, a nad dachem i na ulicy jest wolno', () => {
  const [x, y] = SRODEK, domy = Float64Array.from([x, y, 25, 25, 1, 0, 150, x + 300, y, 38, 12, Math.SQRT1_2, Math.SQRT1_2, 40]); ustawProbe({}); const P = utworzMiastoWojskowe({ orbita: o }), Q = new Float64Array(8), odstep = (a, b, h, naj = 400) => { Q[0] = S_WOJSKA + a; Q[1] = -6000 - h; Q[2] = b; Q[3] = naj; Q[4] = Q[5] = Q[6] = Q[7] = 0; P.zbierz(Q); return Q[3]; };
  const h0 = P.stan.M.poziomDzielnicy; assert.ok(Math.abs(odstep(x, y, h0 + 80) - 80) < 1e-6, 'bez domów sam grunt'); ustawProbe({ domy }); P.zProba(); assert.ok(odstep(x, y, h0 + 80) < -20); assert.ok(Math.abs(odstep(x, y, h0 + 200) - 50) < 1e-6); assert.ok(Math.abs(odstep(x + 125, y, h0 + 120) - 100) < 1e-6 && Q[4] === 1); assert.ok(odstep(x + 300, y, h0 + 20) < 0); assert.ok(Math.abs(odstep(x, y, h0 + 330) - 180) < 1e-6); ustawProbe(null);
});
