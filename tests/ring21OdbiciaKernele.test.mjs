// Światło odbite ringu 21 (`src/3d/ringStocznia/odbiciaRingu.js`): prawdziwy WGSL kerneli i odczytu uruchomiony w Node
// (`helpers/wgslNaJs.mjs`) na prawdziwym planie miasta. Rachunek procesora: `ring21OdbiciaPlan.test.mjs`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { Fn, textureStore, uniform, uvec2, vec3, vec4 } from 'three/tsl';
import { RING, U21, czytajGrunt, czytajTeksele, katy, kerneleWNode, miasto, mur, niebo, porownaj, rachunekCpu, wysokosc } from './helpers/giRinguCpu.mjs';
import { ALBEDO, G, kolumnaSlonca, sloncePlanu, tabelaTarasu, tarczaPlanety } from '../src/game/ringStocznia/odbiciaPlanu21.js';
import { PLAN_TN as P, zgiecie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { ramaMiasta21 } from '../src/3d/ringStocznia/daneDzielnic21.js';
import { GI } from '../src/3d/ringStocznia/odbiciaRingu.js';
import { swiatloRingu, ustawOdbiciaRingu } from '../src/3d/ringStocznia/swiatloRingu.js';

const WZ = JSON.parse(readFileSync(new URL('./helpers/giWzorzec.json', import.meta.url), 'utf8'));
const losowa = (z) => () => (z = (z * 16807) % 2147483647) / 2147483647;
const plan = await miasto(), K = await kerneleWNode(plan);
GI.planeta.value = 0;   // światło planety ma własne testy na końcu, reszta sprawdza odbicia zabudowy
const pamietaj = (f) => { const M = new Map(); return (...a) => { const k = a.join(); let v = M.get(k); if (!v) M.set(k, v = f(...a)); return v; }; };
// Kolumna bez obrotu osi: na płaskim mieście Słońce w osiach planu to (L·es, −L·er, L·z).
const plaska = (i, L) => [i, i % G.OKNO, 0, 0, L[0], -L[1], L[2], 0];

test('Odbicia ringu 21: nieskończony mur daje wartości wzorów', async () => {
  const wiersz = 1000, T0 = wiersz * G.KROK, M = await kerneleWNode(mur(wiersz, 75)), L = [0, -.6549, .7557];   // 50 m, Słońce od strony −t
  const st = pamietaj((i, j, l) => M.stala(i, j, l).niebo), ok = pamietaj((i, j, l) => M.okno(plaska(i, L), j, l));
  for (const h of [2, 20]) {
    const p = { s: 5000, t: T0 - .01, h, n: [0, -1, 0] }, v = czytajTeksele(st, p).wartosc, e = czytajTeksele(ok, p).wartosc;
    assert.ok(Math.abs(v - .5) <= .03, `ściana ${h} m: niebo ${v}`);
    const grunt = .5 * (75 / 255 + .16) * .795 * L[2];
    assert.ok(Math.abs(e / grunt - 1) <= .06, `ściana ${h} m: odbicie gruntu ${e} zamiast ${grunt}`);
  }
  for (const d of [10, 30, 120]) {
    const zasloniete = (1 - Math.cos(Math.atan(50 / d))) / 2, v = czytajGrunt((x, y) => M.grunt(x, y), 5000, T0 - d)[0];
    assert.ok(Math.abs(v - 1 + zasloniete) <= .03, `grunt ${d} m od ściany: niebo ${v} zamiast ${1 - zasloniete}`);
    if (d === 30) assert.ok(Math.abs(v - .757) <= .03);
  }
  const e = czytajTeksele(ok, { s: 5000, t: T0 - 30, h: .05, n: [0, 0, 1] }).wartosc, wzor = .2427 * .18 * .6549;
  assert.ok(Math.abs(e / wzor - 1) <= .1, `grunt 30 m: odbicie ściany ${e} zamiast ${wzor}`);
});

test('Odbicia ringu 21: kod karty liczy teksel tak samo jak niezależny rachunek procesora', () => {
  const cpu = rachunekCpu(plan), los = losowa(31), taras = tabelaTarasu(U21), S = [0, 0, 0], k = new Float64Array(8);
  const zb = { niebo: [[], []], noc: [[], []], slonce: [[], []] }, gladko = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const dodaj = (pole, karta, wzor) => { for (let e = 0; e < 4; e++) { zb[pole][0].push(wzor[e]); zb[pole][1].push(karta[e]); } };
  let zgiete = 0;
  for (let q = 0; q < 150; q++) {
    const cAbs = Math.floor(los() * U21.powtorzenia * G.NX), i = cAbs % G.NX, j = 2 + Math.floor(los() * 1020), l = Math.floor(los() * 6);
    const a = los() * 6.2832, e = .3 + los(), L = { x: Math.cos(e) * Math.cos(a), y: Math.cos(e) * Math.sin(a), z: Math.sin(e) };
    const c = K.stala(i, j, l), w = cpu(i, j, l);
    dodaj('niebo', c.niebo, w.niebo);
    if (c.noc) dodaj('noc', c.noc, w.noc);
    // odbicie z prawdziwą kolumną: obrót osi na tarasie i jego cień
    const t = (j + .5) * G.T;
    kolumnaSlonca(RING, U21, cAbs, L, k); sloncePlanu(k, t, S);
    const bezNachylenia = [0, 0, 0]; sloncePlanu([...k.subarray(0, 3), 0, ...k.subarray(4)], t, bezNachylenia);
    let kat = Math.atan2(bezNachylenia[2], bezNachylenia[1]); if (kat < -Math.PI / 2) kat += 2 * Math.PI;
    const [od, po] = katy(taras, t / P.W, (k[2] * 8 + .5) / 9), jasne = gladko(-.03, .06, S[2]) * gladko(-.03, .03, kat - od) * gladko(-.03, .03, po - kat);
    const o = cpu(i, j, l, S, G.PROMIENI_SLONCA, l ? G.W_GORE_WARSTWY : G.W_GORE).slonce;
    const otwarte = o[3] === .0033 && o[1] === 0;
    dodaj('slonce', K.okno(k, j, l), jasne < .002 ? [0, 0, 0, 0] : o.map((x, n) => otwarte && n === 3 ? x : x * jasne));
    if (k[2] > .1 && t > P.zalom) zgiete++;
  }
  assert.ok(zgiete > 15, `próby na tarasie: ${zgiete}`);
  for (const [pole, [wzor, karta]] of Object.entries(zb)) {
    const suma = wzor.reduce((x, y) => x + Math.abs(y), 0), blad = wzor.reduce((x, y, n) => x + Math.abs(y - karta[n]), 0) / suma;
    assert.ok(blad <= .02, `${pole}: średnia różnica ${(100 * blad).toFixed(2)}%`);
  }
});

test('Odbicia ringu 21: niebo, kierunek i odbicie Słońca wobec wzorca promieniowego', () => {
  const st = pamietaj((i, j, l) => K.stala(i, j, l)), gr = pamietaj((x, y) => K.grunt(x, y));
  const kier = WZ.slonce.map((L) => pamietaj((i, j, l) => K.okno(plaska(i, L), j, l)));
  const n = [[], []], o = [[], []], nocy = [[], []];
  K.O.U.okna.value = 0;   // wzorzec nocy nie zna okien
  for (const p of WZ.punkty) {
    const grunt = p.n[2] > .5 && p.klasa !== 'dach' ? czytajGrunt(gr, p.s, p.t) : null;
    n[0].push(p.niebo); n[1].push(grunt ? grunt[0] : niebo(p, czytajTeksele((i, j, l) => st(i, j, l).niebo, p)));
    kier.forEach((f, q) => { o[0].push(p.odbicie[q]); o[1].push(czytajTeksele(f, p).wartosc); });
    if (p.h < 50) { nocy[0].push(p.noc); nocy[1].push(grunt ? grunt[1] : czytajTeksele((i, j, l) => st(i, j, l).noc ?? [0, 0, 0, 0], p).wartosc); }
  }
  K.O.U.okna.value = ALBEDO.okna;
  const N = porownaj(...n), E = porownaj(...o), C = porownaj(...nocy);
  assert.ok(N.blad <= .13 && N.korelacja > .96, `niebo: błąd ${(100 * N.blad).toFixed(1)}%, korelacja ${N.korelacja.toFixed(3)}`);
  assert.ok(E.blad <= .38 && E.korelacja > .85, `odbicie: błąd ${(100 * E.blad).toFixed(1)}%, korelacja ${E.korelacja.toFixed(3)}`);
  assert.ok(C.blad <= .45 && C.korelacja > .85, `noc: błąd ${(100 * C.blad).toFixed(1)}%, korelacja ${C.korelacja.toFixed(3)}`);
});

// Odczyt materiału zbudowany jako kernel: ten sam graf, wynik do tekstury.
const PUNKT = { p: uniform(new T.Vector3()), n: uniform(new T.Vector3()), L: uniform(new T.Vector3(0, 0, 1)), dzien: uniform(1), f: uniform(0), odl: uniform(500) };
function odczyt(nazwa, O, grunt, plan = K) {
  const cel = new T.StorageTexture(4, 1); cel.name = nazwa; cel.type = T.FloatType;
  const kernel = Fn(() => {
    const w = { s: PUNKT.p.x, t: PUNKT.p.y, L: PUNKT.L, vis: vec3(1), dzien: PUNKT.dzien, f: PUNKT.f, odl: PUNKT.odl };
    const q = grunt ? O.posrednieGruntu({ ...w, lod: 0 }) : O.posrednie({ ...w, h: PUNKT.p.z, n: PUNKT.n });
    textureStore(cel, uvec2(0, 0), vec4(q.odbite, 1)); textureStore(cel, uvec2(1, 0), vec4(q.kierunek, q.v)); textureStore(cel, uvec2(2, 0), vec4(q.niebo, 0, 0, 1));
  })().compute(1);
  return (p, kolumna) => { PUNKT.p.value.set(p.s, p.t, p.h); PUNKT.n.value.set(...p.n); const [a, b, c] = plan.odczytaj(kernel, nazwa, kolumna); return { odbite: a.slice(0, 3), kierunek: b.slice(0, 3), v: b[3], niebo: c[0] }; };
}
const lum = (c) => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];

test('Odbicia ringu 21: `posrednie` i `posrednieGruntu` czytają teksele spod właściwych adresów', () => {
  const sciany = odczyt('wynik scian', K.O, false), ziemia = odczyt('wynik gruntu', K.O, true), L = WZ.slonce[3], st = pamietaj((i, j, l) => K.stala(i, j, l).niebo), gr = pamietaj((x, y) => K.grunt(x, y));
  PUNKT.L.value.set(...L); PUNKT.dzien.value = 1; PUNKT.f.value = 0; PUNKT.odl.value = 500;
  const bent = { grunt: [], sciana: [] }, okno = [[], []], dal = { grunt: [[], []], zabudowa: [[], []] };
  for (const p of WZ.punkty) {
    const grunt = p.n[2] > .5 && p.klasa !== 'dach', f = grunt ? ziemia : sciany, kolumna = (i) => { const c = Math.floor(p.s / G.T); return plaska(i + G.OKNO * Math.round((c - i) / G.OKNO), L); };
    GI.okno.value.set(p.s, 9000, 9000, 1);
    const q = f(p, kolumna), V = grunt ? czytajGrunt(gr, p.s, p.t)[0] : niebo(p, czytajTeksele(st, p));
    assert.ok(Math.abs(q.v - V) < 2e-3, `${p.klasa}: niebo ${q.v} zamiast ${V}`);
    assert.ok(q.niebo > q.v * GI.niebo.value - 1e-6 && q.niebo < (q.v + .04) * GI.niebo.value);
    const kat = Math.acos(Math.min(1, q.kierunek.reduce((a, x, i) => a + x * p.bent[i], 0))) * 180 / Math.PI;
    bent[grunt || p.klasa === 'dach' ? 'grunt' : 'sciana'].push(kat);
    const drugie = p.n[2] > .5 ? 1.22 : 1.09, wzor = (e) => e * drugie * .69 * GI.odbicie.value;
    okno[0].push(wzor(p.odbicie[3])); okno[1].push(lum(q.odbite));
    GI.okno.value.set(p.s, 9000, 9000, 0);
    // Prosty wzór ma zgadzać się średnio, a nie dla jednego kierunku: Słońce na skos i wzdłuż ulic mylą go w różne strony.
    WZ.slonce.forEach((kier, n) => { PUNKT.L.value.set(...kier); const d = dal[grunt ? 'grunt' : 'zabudowa']; d[0].push(wzor(p.odbicie[n])); d[1].push(lum(f(p, kolumna).odbite)); });
    PUNKT.L.value.set(...L);
  }
  const sr = (x) => x.reduce((a, b) => a + b, 0) / x.length, E = porownaj(...okno);
  assert.ok(sr(bent.grunt) < 8 && sr(bent.sciana) < 16, `kierunek nieba: poziome ${sr(bent.grunt).toFixed(1)}°, ściany ${sr(bent.sciana).toFixed(1)}°`);
  assert.ok(E.blad <= .38, `odbicie z okna: ${(100 * E.blad).toFixed(1)}%`);
  for (const [n, d] of Object.entries(dal)) { const D = porownaj(...d); assert.ok(Math.abs(D.wynik / D.wzorzec - 1) < .2, `wzór z dali, ${n}: średnia ${(100 * D.wynik / D.wzorzec).toFixed(0)}% wzorca`); }
});

test('Odbicia ringu 21: okno działa tylko przy oku, taras i noc wchodzą płynnie, bramka zeruje człon', () => {
  const sciany = odczyt('wynik bramek', K.O, false), p = WZ.punkty.find((q) => q.klasa === 'fasada8'), kolumna = () => [0, 0, 0, 0, 0, 0, -1, 0];   // okno czarne: Słońce pod horyzontem
  const przy = (o) => { PUNKT.odl.value = o.odl ?? 500; PUNKT.f.value = o.f ?? 0; PUNKT.dzien.value = o.dzien ?? 1; GI.okno.value.set((p.s + (o.ds ?? 0) + P.L) % P.L, 9000, 9000, o.moc ?? 1); return sciany(p, kolumna); };
  PUNKT.L.value.set(...WZ.slonce[4]);
  const dal = lum(przy({ moc: 0 }).odbite);
  assert.ok(dal > 0);
  assert.equal(lum(przy({}).odbite), 0, 'przy oku pełne okno');
  for (const o of [{ odl: 9000 }, { ds: 9200 }, { ds: -9200 }, { ds: P.L / 2 }]) assert.ok(Math.abs(lum(przy(o).odbite) - dal) < 1e-6, 'poza oknem wzór z dali');
  assert.ok(Math.abs(lum(przy({ ds: 8550 }).odbite) - dal / 2) < 1e-4, 'połowa rampy');
  assert.ok(przy({ f: 1 }).v < przy({ f: 0 }).v + 1e-9);
  assert.ok(lum(przy({ dzien: 0, moc: 0 }).odbite) > dal, 'nocą dochodzi łuna ulic');
  GI.gi.value = 0;
  const bez = przy({});
  GI.gi.value = 1;
  assert.deepEqual([bez.niebo, bez.v, lum(bez.odbite)], [1, 1, 0]);
});

test('Odbicia ringu 21: nocna łuna na wieżach nie urywa się nad ostatnią warstwą', () => {
  const sciany = odczyt('wynik nocy', K.O, false), kolumna = () => [0, 0, 0, 0, 0, 0, -1, 0];
  PUNKT.dzien.value = 0; PUNKT.f.value = 0; PUNKT.odl.value = 500; GI.okno.value.set(0, 0, 0, 0);
  PUNKT.L.value.set(0, 0, -1);   // bez Słońca zostaje sama łuna
  for (const p of WZ.punkty.filter((q) => q.klasa === 'fasada50').slice(0, 6)) {
    const E = (h) => lum(sciany({ ...p, h }, kolumna).odbite), e = [60, 74, 76, 89, 91, 155].map(E);
    assert.ok(e[0] > .01, `łuna na 60 m: ${e[0]}`);
    for (const [a, b] of [[1, 2], [3, 4]]) assert.ok(Math.abs(e[a] / e[b] - 1) < .02, `${p.klasa}: ${e.map((x) => x.toFixed(4))}`);
    assert.ok(Math.abs(e[5] / e[1] - .81) < .03, `155 m: ${e[5] / e[1]} łuny z 74 m`);
  }
  PUNKT.dzien.value = 1;
});

test('Odbicia ringu 21: nocą łuna jest ciepła przy ścianach, a na otwartym gruncie i jezdni chłodna', () => {
  const ziemia = odczyt('noc gruntu', K.O, true), kolumna = () => [0, 0, 0, 0, 0, 0, -1, 0], cieplo = { ciasno: [], szeroko: [] };
  PUNKT.dzien.value = 0; PUNKT.f.value = 0; PUNKT.odl.value = 500; PUNKT.L.value.set(0, 0, -1); GI.okno.value.set(0, 0, 0, 0);
  const p0 = WZ.punkty.find((q) => q.n[2] > .5 && q.klasa !== 'dach');
  for (const p of [p0, ...Array.from({ length: 60 }, (_, i) => ({ ...p0, s: p0.s + 40 * i, t: p0.t + 23 * i }))]) {
    const { v, odbite: [r, , b] } = ziemia(p, kolumna);
    if (b > 0) { if (v < .35) cieplo.ciasno.push(r / b); else if (v > .65) cieplo.szeroko.push(r / b); }
  }
  PUNKT.dzien.value = 1;
  assert.ok(cieplo.ciasno.length && cieplo.szeroko.length, JSON.stringify(cieplo));
  for (const x of cieplo.ciasno) assert.ok(x > 2, `przy ścianie ${x}`);
  for (const x of cieplo.szeroko) assert.ok(x < .85, `na placu ${x}`);
});

test('Odbicia ringu 21: rozgrzewka tworzy pipeline’y, a klatki lotu i przełącznik już żadnego', async () => {
  const M = await kerneleWNode(mur(1000, 75)), { O, renderer, potoki, A } = M;
  O.krok.warm({ renderer });
  assert.deepEqual(potoki.splice(0), Array(12).fill('createComputePipeline'));
  // Limity WebGPU bez próśb o większe: atrapa ich nie sprawdza, a karta odrzuca cały rozkaz.
  for (const [n, k] of Object.entries(O.kernele)) for (const g of k.grupy.flat()) assert.ok(Number.isInteger(g[0]) && g[0] <= 65535, `${n}: ${g[0]} grup`);
  const zrob = (cialo) => { const m = new T.MeshBasicNodeMaterial(); m.colorNode = Fn(cialo)(); const s = new T.Mesh(new T.PlaneGeometry(), m); s.frustumCulled = false; return s; };
  const kod = [], modul = A.device.createShaderModule; A.device.createShaderModule = (d) => { kod.push(d.code); return modul(d); };
  const w = { s: uniform(100), t: uniform(9200), L: PUNKT.L, vis: vec3(1), dzien: PUNKT.dzien, f: PUNKT.f, odl: PUNKT.odl }, scena = new T.Scene(), kamera = new T.PerspectiveCamera();
  const swiatlo = (S) => [zrob(() => { const q = S.posrednie({ ...w, h: uniform(12), n: PUNKT.n }); return vec4(vec3(.1).mul(q.niebo).add(q.odbite).mul(S.gi).add(q.kierunek), 1); }),
    zrob(() => { const q = S.posrednieGruntu(w); return vec4(vec3(.1).mul(q.niebo).add(q.odbite).mul(S.gi).add(q.kierunek), 1); })];
  ustawOdbiciaRingu(O);
  const nowe = swiatlo(swiatloRingu());
  ustawOdbiciaRingu(null);
  const bez = swiatlo(swiatloRingu());
  scena.add(...nowe, ...bez);
  renderer.render(scena, kamera);
  const samplery = kod.filter((c) => c.includes('@fragment') && !c.includes('mipmap')).map((c) => (c.match(/: sampler;/g) || []).length).filter((x, i, a) => a.indexOf(x) === i).sort();
  assert.ok(Math.max(...samplery) === 3, `samplery odczytu: ${samplery}`);
  assert.ok(samplery.includes(0), 'bez ustawionych odbić materiał nie dostaje tekstur');
  renderer.backend.generateMipmaps(O.tekstury.grunt);

  potoki.length = 0;
  let s = 5e6;
  for (let k = 0; k < 100; k++) {
    const th = RING.kat - s / RING.r;
    O.ustawOko((RING.r - 5000) * Math.cos(th), (RING.r - 5000) * Math.sin(th), 300, { x: .5, y: .4, z: .76 });
    GI.gi.value = k % 30 < 20 ? 1 : 0; s += 10;
    O.krok.update({ renderer, dt: 1 / 60 });
    renderer.render(scena, kamera);
  }
  GI.gi.value = 1;
  assert.deepEqual(potoki, [], 'pipeline’y w klatkach');
  assert.deepEqual(A.zle, []);
  assert.ok(GI.okno.value.w > 0 && GI.okno.value.y > 1800, 'okno zebrało kolumny');
  O.ustawOko();
  const przed = O.okno.e; O.krok.update({ renderer, dt: 1 / 60 }); assert.equal(O.okno.e, przed, 'niewidoczny ring nie liczy');

  const czasy = await O.wypiecz(renderer);
  assert.ok(czasy.stala >= 0 && czasy.grunt >= 0 && czasy.okno === undefined, 'bez znanego oka okno czeka na krok');
  O.ustawOko((RING.r - 5000) * Math.cos(1), (RING.r - 5000) * Math.sin(1), 300, { x: 0, y: 0, z: 1 });
  assert.ok((await O.wypiecz(renderer)).okno >= 0);
  assert.equal(O.okno.B - O.okno.A, G.OKNO); assert.equal(GI.okno.value.w, 1);
  assert.deepEqual(potoki, []);
  O.dispose();
  assert.equal(GI.okno.value.w, 0);
});

test('Odbicia ringu 21: kod kerneli nie ma warunku z wektora, latarnie czyta tylko noc', () => {
  for (const n of ['stala', 'grunt', 'okno']) for (const kod of K.kod(n)) {
    // three r183 buduje `select` z warunkiem wektorowym jako `if (all(…))` — wybór byłby wspólny dla składowych
    assert.doesNotMatch(kod, /if \( all\(/, n);
  }
  assert.match(K.kod('stala')[1], /latarnie21/); assert.match(K.kod('grunt')[1], /latarnie21/);
  assert.doesNotMatch(K.kod('okno').join(), /latarnie21/);
});

// ŚWIATŁO PLANETY 21. Wzorzec: całka po kierunkach wokół normalnej, trafienie w kulę o prawdziwym promieniu, Lambert w tym punkcie.
const { alfa: ALFA } = tarczaPlanety(RING), R_PLANETY = RING.r - 350000, D_PLANETY = R_PLANETY / Math.sin(ALFA), iloczyn = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** `prog` — kąt krawędzi tarasu nad +t, `wolny(d)` — czy zabudowa przepuszcza kierunek; Słońce L w osiach planu. */
function odPlanety(N, fi, prog, L, wolny = () => true, n = 3000) {
  const P = [0, Math.cos(fi), -Math.sin(fi)], w = Math.abs(N[2]) < .9 ? [0, 0, 1] : [1, 0, 0], X = [N[1] * w[2] - N[2] * w[1], N[2] * w[0] - N[0] * w[2], N[0] * w[1] - N[1] * w[0]], l = Math.hypot(...X);
  X.forEach((_, i) => { X[i] /= l; });
  const Y = [N[1] * X[2] - N[2] * X[1], N[2] * X[0] - N[0] * X[2], N[0] * X[1] - N[1] * X[0]];
  let E = 0;
  for (let i = 0; i < n; i++) {
    const u = (i + .5) / n, g = 2 * Math.PI * ((i * .6180339887) % 1), r = Math.sqrt(u), d = [0, 1, 2].map((k) => (X[k] * Math.cos(g) + Y[k] * Math.sin(g)) * r + N[k] * Math.sqrt(1 - u)), c = iloczyn(d, P), kat = Math.atan2(d[2], d[1]);
    if (c <= Math.cos(ALFA) || kat <= prog || !wolny(d)) continue;
    const b = D_PLANETY * c, od = b - Math.sqrt(Math.max(0, b * b - D_PLANETY ** 2 + R_PLANETY ** 2));
    E += Math.max(0, iloczyn(d.map((x, k) => (x * od - P[k] * D_PLANETY) / R_PLANETY), L)) / n;
  }
  return E * .69;
}
/** Sam człon planety z odczytu materiału, podzielony przez jasność tarczy. */
function samaPlaneta(f, p, L, zgiecie = 0) {
  PUNKT.L.value.set(...L); PUNKT.f.value = zgiecie; PUNKT.dzien.value = 1; PUNKT.odl.value = 1e5; GI.okno.value.set(0, 0, 0, 0);
  const kolumna = () => [0, 0, 0, 0, 0, 0, -1, 0], w = [1, 0].map((k) => { GI.planeta.value = k; return lum(f(p, kolumna).odbite); });
  return (w[0] - w[1]) / lum([.46, .48, .53]);
}

test('Światło planety: tarcza stoi po stronie +t na horyzoncie płaskiego miasta, a zawinięty taras jest do niej tyłem', () => {
  const rama = ramaMiasta21(RING, U21), p = {}, a = {};
  const doPlanety = (s, t) => {   // kierunek do środka ringu w osiach (wzdłuż t, w górę)
    rama.punkt(s, t, 0, p); rama.punkt(s, t + 1, 0, a);
    const l = -1 / Math.hypot(p.x, p.y, p.z), d = [p.x * l, p.y * l, p.z * l];
    return [iloczyn(d, [a.x - p.x, a.y - p.y, a.z - p.z]), iloczyn(d, [p.nx, p.ny, p.nz])];
  };
  const [t0, h0] = doPlanety(0, 4000), [t1, h1] = doPlanety(0, 15000);   // przy s = 0 taras jest zawinięty do pionu
  assert.equal(zgiecie21(U21, 0), 1);
  assert.ok(t0 > .999 && Math.abs(h0) < .01, `płaskie miasto: ${t0}, ${h0}`);
  assert.ok(h1 < -.99 && Math.abs(t1) < .01, `pionowa ściana: ${t1}, ${h1}`);
  assert.ok(Math.abs(ALFA * 180 / Math.PI - 70.7) < .3);
});

test('Światło planety: wzór zgadza się z całką po tarczy, gaśnie po nocnej stronie i za tarasem', async () => {
  const M = await kerneleWNode(mur(G.MY, 0)), taras = tabelaTarasu(U21), n0 = [[0, 1, 0], [0, 0, 1], [1, 0, 0], [0, -1, 0], [0, .7071, .7071], [.7071, .7071, 0], [-.5774, .5774, .5774]];
  const jasne = (x) => Math.max(x, .03), sciany = odczyt('planeta sciany', M.O, false, M), L = (faza, wys = 0) => [Math.sin(faza) * Math.cos(wys), -Math.cos(faza) * Math.cos(wys), Math.sin(wys)];
  for (const [t, f] of [[3000, 0], [3000, 1], [7000, 1], [10500, 1], [15000, 1], [12000, .49]]) {
    // wszystko w osiach miejsca: na tarasie Słońce i planeta obracają się razem z normalną
    const fi = Math.min(1, Math.max(0, t - G.ZALOM) / G.LUK) * f * Math.PI / 2, prog = f ? katy(taras, t / P.W, (f * 8 + .5) / 9)[0] : 0;
    const obrot = ([a, b, c]) => [a, b * Math.cos(fi) + c * Math.sin(fi), c * Math.cos(fi) - b * Math.sin(fi)], wz = [], wy = [];
    for (const faza of [0, .92, 1.4, 2.2]) for (const N of n0) {
      const e = odPlanety(N, fi, prog, obrot(L(faza))), w = samaPlaneta(sciany, { s: 9000, t, h: 60, n: N }, obrot(L(faza, .86)), f);
      if (faza > 2) assert.ok(e === 0 && w === 0, 'planeta nocą świeci');
      wz.push(e); wy.push(w);
    }
    // Bezwzględnie, bo pod wysokim tarasem ze światła zostaje jedna dziesiąta.
    const sr = (x) => x.reduce((a, b) => a + b, 0) / x.length, blad = sr(wz.map((x, i) => Math.abs(x - wy[i])));
    if (t > 5000 && f === 1) assert.ok(Math.max(...wz, ...wy) < 1e-3, `t ${t}: planeta za tarasem albo za plecami miasta`);
    else assert.ok(blad < .09 * jasne(sr(wz)) && Math.abs(sr(wy) - sr(wz)) < .07 * jasne(sr(wz)), `t ${t}, zgięcie ${f}: ${sr(wy).toFixed(4)} zamiast ${sr(wz).toFixed(4)}, błąd ${blad.toFixed(4)}`);
  }
  GI.planeta.value = 0;
});

test('Światło planety: zabudowa zasłania tarczę tak jak promienie po mapie wysokości', () => {
  const sciany = odczyt('planeta zaslona', K.O, false), ziemia = odczyt('planeta grunt', K.O, true), L = [Math.sin(.92), -Math.cos(.92), 0], wz = [], wy = [], bez = [];
  const H = new Float32Array(256).map((_, kod) => wysokosc(kod)), mapa = plan.mapa;
  const wolny = (p, wlasny) => (d) => {
    for (let x = 4; ; x += 4) {
      const z = p.h + d[2] * x, j = Math.floor((p.t + p.n[1] * .2 + d[1] * x) / G.KROK), i = Math.floor((p.s + p.n[0] * .2 + d[0] * x) / G.KROK), o = 4 * (j * G.MX + ((i % G.MX) + G.MX) % G.MX);
      if (z > G.SUFIT || j < 0 || j >= G.MY || x > 6000) return true;
      if (x > wlasny && z < H[mapa[o + 3]] && !(mapa[o + 3] < 21 && mapa[o + 1] > 89)) return false;
    }
  };
  for (const p of WZ.punkty) {
    const grunt = p.n[2] > .5 && p.klasa !== 'dach', pole = odPlanety(p.n, 0, 0, L, undefined, 1200);
    if (pole < .005) continue;
    wz.push(odPlanety(p.n, 0, 0, L, wolny(p, p.n[2] > .5 ? 0 : 12), 1200)); wy.push(samaPlaneta(grunt ? ziemia : sciany, p, L)); bez.push(pole);
  }
  GI.planeta.value = 0;
  const q = porownaj(wz, wy), b = porownaj(wz, bez);
  assert.ok(q.blad < .35 && q.korelacja > .9 && Math.abs(q.wynik / q.wzorzec - 1) < .15, `błąd ${(100 * q.blad).toFixed(1)}%, korelacja ${q.korelacja.toFixed(3)}, średnia ${(100 * q.wynik / q.wzorzec).toFixed(0)}%`);
  assert.ok(b.blad > 3 * q.blad, `bez zasłony ${(100 * b.blad).toFixed(0)}%`);
});
