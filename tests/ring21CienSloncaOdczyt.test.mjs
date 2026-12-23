// Cienie Słońca na ringu 21: odczyt w materiale (`cienSlonca` w `cienSlonca21.js`, `widocznosc` w `mapaSlonca.js`). Prawdziwy WGSL
// uruchomiony w Node na lustrze tekstury, w którym teksel niepoliczony przez harmonogram rzuca wyjątek.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import { Fn, instanceIndex, storage, uint, uniform, uv, vec2, vec3, vec4, vertexIndex } from 'three/tsl';
import { OKNA, mod } from '../src/game/slonce/oknaMapy.js';
import { gruntPlaski, mapaSlonca } from '../src/3d/slonce/mapaSlonca.js';
import { cienDzielnicy } from '../src/3d/ringStocznia/cienDzielnicy.js';
import { CIEN_NOWE, cienSlonca, cienSlonca21, cienSloncaPoziom, okoNadMiastem, ustawMapeSlonca } from '../src/3d/ringStocznia/cienSlonca21.js';
import { ramaMiasta21 } from '../src/3d/ringStocznia/daneDzielnic21.js';
import { przekrojMiasta21, zgiecie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { PRZELACZNIK_CIENI_SLONCA } from '../src/gra/stocznia/cienieSlonca.js';
import { utworzRejestr } from '../src/gra/przelaczniki.js';
import { daneMiasta, kernelJs, rendererAtrapy, ring } from './helpers/cienSlonca21.mjs';

const { BOK: N, PAS } = OKNA, R = ring(), dane = await daneMiasta(), rama = ramaMiasta21(R.orbita, R.u), G = await rendererAtrapy();
const plan = new T.DataTexture(new Uint8Array(4 * 16), 4, 4);
const wgsl = (material) => {
  const m = new T.Mesh(new T.PlaneGeometry(), material), b = G.renderer.backend.createNodeBuilder(m, G.renderer);
  b.scene = new T.Scene(); b.camera = new T.PerspectiveCamera(); b.material = m.material; b.context.material = m.material; b.build();
  return [b.vertexShader, b.fragmentShader];
};
const S30 = { x: .8, y: -.3, z: .52 }, L = uniform(new T.Vector3(.3, .2, .93)), X = vec3(1, 0, 0), Y = vec3(0, -1, 0), Z = vec3(0, 0, 1);
/** Materiał z cieniem `f(uv, wysokość, warunek)` we fragmencie. */
const zCieniem = (f) => { const m = new T.MeshBasicNodeMaterial(); m.colorNode = Fn(() => { const q = vec2(0).toVar(); q.assign(uv()); return vec4(vec3(f(q, uv().x.mul(9), uv().y.greaterThan(.2))), 1); })(); return m; };
const punkt = (reszta = {}) => ({ rel: vec3(uv().mul(500), -80), n: Z, odl: uv().x.mul(900), ...reszta });

test('Cienie Słońca ringu: bez mapy albo bez punktu zamiennik to co do znaku dawna funkcja', () => {
  // numery węzłów rosną między budowami, więc nazwy porównuję po kolejności pierwszego użycia
  const bezNumerow = (k) => { const n = new Map(); return k.replace(/\b(node(?:Uniform|Var|Varying|Const)|NodeBuffer_)\d+/g, (x) => n.get(x) ?? n.set(x, 'q' + n.size).get(x)); };
  const dawny = bezNumerow(wgsl(zCieniem((q, h, w) => cienDzielnicy(plan, q, L, X, Y, Z, h, true, w, .25)))[1]);
  ustawMapeSlonca(null);
  assert.equal(bezNumerow(wgsl(zCieniem((q, h, w) => cienSlonca(plan, q, L, X, Y, Z, h, true, w, .25, punkt())))[1]), dawny);
  const C = cienSlonca21({ orbita: R.orbita, alfa: .1175 });
  ustawMapeSlonca(C.mapa);
  assert.equal(bezNumerow(wgsl(zCieniem((q, h, w) => cienSlonca(plan, q, L, X, Y, Z, h, true, w, .25)))[1]), dawny);
  C.dispose();
  // zwolniona mapa nie zostaje w materiałach budowanych później
  assert.equal(bezNumerow(wgsl(zCieniem((q, h, w) => cienSlonca(plan, q, L, X, Y, Z, h, true, w, .25, punkt())))[1]), dawny);
});

test('Cienie Słońca ringu: materiały dostają dwie tekstury, pochodne zostają poza gałęziami, wierzchołek też umie czytać', () => {
  const C = cienSlonca21({ orbita: R.orbita, alfa: .1175 });
  ustawMapeSlonca(C.mapa);
  const tekstur = (k) => (k.match(/var \w+\s*:\s*texture_\w+/g) || []).length, dawnych = tekstur(wgsl(zCieniem((q, h, w) => cienDzielnicy(plan, q, L, X, Y, Z, h, true, w)))[1]);
  for (const [nazwa, reszta, ile] of [['grunt', { przyGruncie: true }, 1], ['ściana', {}, 2], ['ulica', { przyGruncie: uv().x.lessThan(.4) }, 2], ['dach tarasu', { naDachu: uv().x.greaterThan(.8) }, 2]]) {
    const k = wgsl(zCieniem((q, h, w) => cienSlonca(plan, q, L, X, Y, Z, h, true, w, 0, punkt(reszta))))[1], main = k.slice(k.indexOf('fn main'));
    assert.equal(tekstur(k) - dawnych, ile, nazwa);
    let poziom = 0;
    for (const w of main.split('\n')) { if (/dpd[xy]|textureSample\(/.test(w)) assert.equal(poziom, 1, `${nazwa}: pochodna w gałęzi: ${w.trim()}`); poziom += (w.match(/{/g) || []).length - (w.match(/}/g) || []).length; }
    // każda zmienna dostaje wartość na zewnątrz gałęzi, zanim ktoś ją tam przeczyta
    assert.doesNotMatch(main, /[^\w]NaN|undefined/);
  }
  const m = new T.MeshBasicNodeMaterial(), v = T.TSL.varyingProperty('float', 'vProba');
  m.positionNode = Fn(() => { v.assign(cienSloncaPoziom(plan, vec3(10, 20, 3), L, X, Y, Z, 0, punkt())); return vec3(uv(), 0); })(); m.colorNode = vec4(vec3(v), 1);
  const [w] = wgsl(m);
  assert.ok(/textureSampleLevel/.test(w) && !/textureSample\(/.test(w));
  C.dispose();
});

test('Cienie Słońca ringu: wieża za zasięgiem mapy nie wpada we własny obrys z planu, ale tylko przy „nowych” i poza dachem tarasu', async () => {
  const C = cienSlonca21({ orbita: R.orbita, alfa: .1175 }), G2 = await rendererAtrapy(), p = rama.punkt(32930, 6760, 150, {}, 0);
  ustawMapeSlonca(C.mapa);
  const kod = (reszta) => { const k = wgsl(zCieniem((q, h, w) => cienSlonca(plan, q, L, X, Y, Z, h, true, w, .25, punkt(reszta))))[1]; return k.slice(k.indexOf('fn main')); };
  assert.doesNotMatch(kod({}), /ring21CienNowe/);
  assert.match(kod({ dal: .1 }), /ring21CienNowe/); assert.match(kod({ dal: .1, naDachu: uv().x.greaterThan(.8) }), /ring21CienNowe/);
  // bramka: zero, dopóki mapa się nie zbierze, przy „dawne” i po zwolnieniu
  assert.equal(CIEN_NOWE.value, 0);
  C.ustawMiasto({ domy: dane.domy, montaz: null, tn2: dane.tn2, bloki: new Map() }); C.ustawOko(p.x, p.y, p.z, R.slonce(32930), {});
  await C.wypiecz(G2.renderer); assert.equal(CIEN_NOWE.value, 1);
  C.ustawNowe(false); assert.equal(CIEN_NOWE.value, 0);
  C.ustawNowe(true); assert.equal(CIEN_NOWE.value, 1);
  for (const [z, ma] of [[.05, 0], [.8, 1]]) { for (let k = 0; k < 2; k++) { C.ustawOko(p.x, p.y, p.z, { x: Math.sqrt(1 - z * z), y: 0, z }, {}); C.krok.update({ renderer: G2.renderer, dt: 1 / 240 }); } C.ustawOko(p.x, p.y, p.z, { x: Math.sqrt(1 - z * z), y: 0, z }, {}); assert.equal(CIEN_NOWE.value, ma, `Słońce ${z}`); }
  C.dispose(); assert.equal(CIEN_NOWE.value, 0);
});

test('Cienie Słońca ringu: materiał nie czyta ani jednego teksela spoza policzonych okien, a waga schodzi płynnie do dawnego cienia', async () => {
  const C = cienSlonca21({ orbita: R.orbita, alfa: .1175 }), M = C.mapa, S = R.slonce(32930), K = N / PAS;
  C.ustawMiasto({ domy: dane.domy, montaz: null, tn2: dane.tn2, bloki: new Map() });
  // Teksel gruntu niesie skrót swojego miejsca (blok 64 × 64 i kierunek osi), więc odczyt cudzego miejsca spod zawinięcia tekstury
  // daje złą liczbę. Pierwsza i druga powierzchnia mają inne wartości, żeby odczyt ściany wszedł w najdłuższą ścieżkę.
  const bloki = new Float32Array(OKNA.WARSTW * K * K).fill(NaN), skrot = (o, a, b) => (Math.imul(a * 7919 ^ b * 104729 ^ Math.round(o.osie[6] * 1e7), 0x9e3779b1) >>> 24) / 255;
  const wpisz = (z) => { for (let i = 0; i < z.dl; i += PAS) { const a = (z.a + i) / PAS, b = z.b / PAS, [u, v] = z.os ? [a, b] : [b, a]; bloki[(z.warstwa * K + mod(v, K)) * K + mod(u, K)] = skrot(z.okno, u, v); } };
  const blok = (x, y, l) => { const h = bloki[(l * K + Math.floor(mod(y, N) / PAS)) * K + Math.floor(mod(x, N) / PAS)]; if (Number.isNaN(h)) throw new Error(`odczyt niepoliczonego teksela ${x}, ${y}, warstwa ${l}`); return h; };
  const A = { load: (x, y, l) => { blok(x, y, l); return [.5, .1, .4, .2]; } };
  const B = {
    load: (x, y, l) => { const h = blok(x, y, l); return [1 - h, h / 2, h, 1]; },
    sample(u, v, l) { const x = u * N - .5, y = v * N - .5, i = Math.floor(x), j = Math.floor(y), c = [0, 0, 0, 0]; for (let q = 0; q < 4; q++) { const w = (q & 1 ? x - i : 1 - x + i) * (q & 2 ? y - j : 1 - y + j); if (w > 1e-6) B.load(i + (q & 1), j + (q >> 1), l).forEach((t, k) => { c[k] += w * t; }); } return c; }
  };
  /** Skróty, które wolno zobaczyć w punkcie gruntu `rel`: z poziomów czynnych w tym miejscu, z czterech sąsiednich teksli. */
  const dozwolone = (rel) => M.okna.stan.flatMap((s) => {
    const o = s.okno;
    if (!(s.moc > 0)) return [];
    const u = rel[0] * o.osie[0] + rel[1] * o.osie[1] + rel[2] * o.osie[2], v = rel[0] * o.osie[3] + rel[1] * o.osie[4] + rel[2] * o.osie[5], [u0, u1, v0, v1] = s.zakres;
    if (u < u0 - 1 || u > u1 + 1 || v < v0 - 1 || v > v1 + 1) return [];
    return [-.6, .6].flatMap((a) => [-.6, .6].map((b) => skrot(o, Math.floor(((u + o.u) / s.e + a) / PAS), Math.floor(((v + o.v) / s.e + b) / PAS))));
  });
  const krok = M.okna.krok, p = rama.punkt(32930, 6760, 120, {}, 0), oko = [p.x, p.y, p.z], przod = [.6, .1, -.5], Q = { wolno: true, wysokosc: 120, x: 3000, y: 500, z: -400, naraz: false };
  const klatka = (dt, naraz = false) => { Q.naraz = naraz; const z = krok({ x: oko[0], y: oko[1], z: oko[2] }, S, dt, Q); if (z) wpisz(z); return z; };
  C.ustawOko(...oko, S, { przod });
  await M.przygotuj(G.renderer);
  while (klatka(0, true));
  const n = 420, wej = new Float32Array(8 * n), wyj = new T.StorageBufferAttribute(new Float32Array(2 * n), 2), we = storage(new T.StorageBufferAttribute(wej, 4), 'vec4', 2 * n).toReadOnly().setName('punktyWe'), wy = storage(wyj, 'vec2', n).setName('punktyWy');
  const kernel = Fn(() => {
    const a = we.element(instanceIndex.mul(uint(2))).toVar(), b = we.element(instanceIndex.mul(uint(2)).add(uint(1))).toVar(), q = M.widocznosc({ rel: a.xyz, n: b.xyz, odl: b.w, przyGruncie: a.w.greaterThan(.5) });
    wy.element(instanceIndex).assign(vec2(q.v, q.waga));
  })().compute(n, [64]);
  let f = null, sprawdzone = 0;
  /** Punkty na prostej przez oko, w płaszczyźnie mapy, od −30 do 30 km (gęsto przy oku); `odl` 0 — wymusza gęste poziomy. */
  const przejrzyj = (kat, odl0) => {
    const O = M.okna.stan[3].okno.osie, dir = [0, 1, 2].map((i) => O[i] * Math.cos(kat) + O[3 + i] * Math.sin(kat));
    for (let i = 0; i < n; i++) { const u = 2 * i / (n - 1) - 1, d = 30000 * u * Math.abs(u); wej.set([...dir.map((x) => x * d), i % 3 === 0 ? 1 : 0, 0, 0, 1, odl0 ? 0 : Math.abs(d)], 8 * i); }
    M.podajUniformy();
    if (!f) { G.renderer.compute(kernel); f = kernelJs(G.renderer, kernel, new Map([[M.tekstury.powierzchnie, A], [M.tekstury.widocznosc, B]])); }
    for (let i = 0; i < n; i++) f(i);
    for (let i = 0; i < n; i += 3) {
      if (wyj.array[2 * i + 1] < .01) continue;
      const h = dozwolone([wej[8 * i], wej[8 * i + 1], wej[8 * i + 2]]), x = wyj.array[2 * i];
      assert.ok(h.length && x > Math.min(...h) - .02 && x < Math.max(...h) + .02, `cień z innego miejsca: ${x}, w tym miejscu ${h.map((q) => q.toFixed(2))}`);
      sprawdzone++;
    }
    return Array.from({ length: n }, (_, i) => wyj.array[2 * i + 1]);
  };
  const sprawdz = (opis, kat) => {
    for (const odl0 of [true, false]) {
      const waga = przejrzyj(kat, odl0);
      assert.ok(waga[0] < 1e-6 && waga[n - 1] < 1e-6, opis + ': za ostatnim poziomem zostaje dawny cień');
      waga.forEach((w, i) => { assert.ok(w >= 0 && w <= 1.001); if (i) assert.ok(Math.abs(w - waga[i - 1]) < .3, `${opis}: waga skacze o ${w - waga[i - 1]}`); });
    }
    return przejrzyj(kat, false);
  };
  for (const kat of [0, .8, 1.57, 2.4]) { const w = sprawdz('postój', kat); assert.ok(w[n >> 1] > .99); }
  // lot, przyspieszenie, skok i spóźnione okna: w każdej chwili tylko to, co policzone
  for (const [vx, vy, klatek] of [[300, 200, 160], [2500, -1200, 200], [-9000, 4000, 120]]) for (let k = 0; k < klatek; k++) { oko[0] += vx / 60; oko[1] += vy / 60; klatka(1 / 60); if (k % 60 === 0) sprawdz(`lot ${vx}`, k); }
  oko[0] += 40000; klatka(1 / 60);
  assert.ok(przejrzyj(.3, true).every((w) => w === 0), 'po skoku nic nie czyta starej mapy');
  for (let k = 0; k < 90; k++) { klatka(1 / 60); if (k % 15 === 0) przejrzyj(k, true); }
  assert.ok(sprawdzone > 1500, `punktów z porównanym miejscem ${sprawdzone}`);

  C.dispose();
});

test('Cienie Słońca ringu: wysokość oka nad miastem i miejsce, na które patrzy kamera', () => {
  const w = {}, u = R.u, blisko = (a, b, d, opis) => assert.ok(Math.abs(a - b) < d, `${opis}: ${a} zamiast ${b}`);
  okoNadMiastem(u, 32930, -8000, -419 + 250, 0, -1, w);
  blisko(w.wysokosc, 250, 1, 'nad ulicą'); blisko(w.droga, 250, 1, 'widok w dół');
  okoNadMiastem(u, 32930, -8000, -419 + 250, 0, 1, w);
  assert.equal(w.droga, 14000);   // patrzy w niebo
  // pionowa ściana tarasu: 300 m przed licem, 5 km nad ulicą, wzrok w głąb miasta
  const p = rama.punkt(0, 16000, 0, {}, 0), y = Math.hypot(p.x, p.y) - R.orbita.r;
  okoNadMiastem(u, 0, y + 300, p.z, -1, 0, w);
  blisko(w.wysokosc, 300, 1, 'przed ścianą'); blisko(w.droga, 300, 1, 'widok w ścianę');
  // na łuku tarasu próg 320 m poziomu .5 m wypada tam, gdzie na płaskim
  const q = {};
  for (let t = 8900; t < 12500; t += 130) for (const h of [100, 270, 320, 900]) { przekrojMiasta21(q, zgiecie21(u, 0), t, h); okoNadMiastem(u, 0, q.y, q.z, 0, 0, w); blisko(w.wysokosc, h, 3.2, `na łuku, t ${t}`); }
});

test('Mapa Słońca: moduł ogólny przyjmuje zabudowę spoza ringu (płaski grunt, własny wierzchołek i lista)', async () => {
  const M = mapaSlonca({ alfa: .02, nazwa: 'Miasto na planecie' }), H = await rendererAtrapy(), ziemia = uniform(-250), domow = uniform(new T.Vector3()), bryla = new T.BoxGeometry(30, 30, 60).toNonIndexed().attributes.position;
  const wierzcholki = storage(new T.StorageBufferAttribute(Float32Array.from({ length: 4 * bryla.count }, (_, i) => i % 4 === 3 ? 0 : bryla.array[3 * (i >> 2) + i % 4]), 4), 'vec4', bryla.count).toReadOnly().setName('probaBryla');
  let list = 0;
  M.ustawRzucajace({ wierzcholkow: bryla.count, najdalej: 90, punkt: () => wierzcholki.element(vertexIndex).xyz.add(domow), wypisz: () => { list++; return 1; }, grunt: gruntPlaski(ziemia) });
  M.ustawOko(1000, 2000, 250, S30, { wysokosc: 250, x: 0, y: 0, z: -250 });
  await M.przygotuj(H.renderer);
  const ile = H.potoki.length, w = await M.zbierz(H.renderer);
  assert.ok(w.paskow === 4 * N / PAS && list === w.paskow && M.okna.gotowe && H.potoki.length === ile);
  // grunt pod tekselem: punkt płaszczyzny, przez który przechodzi jego promień
  const o = M.okna.stan[1].okno, U = o.osie, z = { okno: o, poziom: 1, warstwa: o.warstwa, os: 0, a: o.v0, b: o.u0 + 640, dl: 128 };
  M.policz(H.renderer, z);
  const f = kernelJs(H.renderer, M.kernele.grunt, new Map()), D = M.robocze.D.grunt.value.array, wiersze = PAS + 2 * OKNA.MARGINES;
  for (const [i, j] of [[0, 0], [70, 30], [151, 87]]) {
    f(i * wiersze + j);
    const v = (z.a - OKNA.MARGINES + i + .5) * 1.5 - o.v, u = (z.b - OKNA.MARGINES + j + .5) * 1.5 - o.u, h = u * U[2] + v * U[5] + D[i * wiersze + j] * U[8];
    assert.ok(Math.abs(h + 250) < .05, `wysokość gruntu ${h}`);
  }
  assert.deepEqual(H.A.zle, []);
  M.dispose();
});

test('Cienie Słońca ringu: przełącznik F2 ma dwie opcje na żywo i domyślnie nowe cienie', () => {
  const rejestr = utworzRejestr(), zmiany = [];
  assert.equal(rejestr.dodaj({ ...PRZELACZNIK_CIENI_SLONCA, przyZmianie: (v) => zmiany.push(v) }), 'nowe');
  assert.ok(rejestr.ustaw(PRZELACZNIK_CIENI_SLONCA.id, 'dawne') && rejestr.ustaw(PRZELACZNIK_CIENI_SLONCA.id, 'nowe'));
  assert.deepEqual(zmiany, ['dawne', 'nowe']);

});
