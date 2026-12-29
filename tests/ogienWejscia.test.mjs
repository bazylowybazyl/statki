// Ogień i powietrze wokół okrętu (`src/3d/okretySzkielet/ogienWejscia/`): pole odległości, sterowanie z migawki, żar płyt i grafy.
import './helpers/bezKarty.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { daneModelu } from './helpers/aiScena.mjs';
import { klapyModelu } from '../src/okrety-szkielet/klapy.js';
import { poleOdleglosci, siatkaPola } from '../src/3d/okretySzkielet/ogienWejscia/poleOdleglosci.js';
import { BOK_SZUMU, szumNiebieski } from '../src/3d/okretySzkielet/ogienWejscia/szumNiebieski.js';
import { krokZaru } from '../src/3d/okretySzkielet/ogienWejscia/stygniecie.js';
import { ogienOkretu, paraLotu } from '../src/3d/okretySzkielet/ogienWejscia/ogien.js';
import { PartiePlyt, ZasobyPlyt } from '../src/3d/okretySzkielet/partia.js';
import { wartosciDrgan } from '../src/3d/okretySzkielet/drganiaTSL.js';
import { OGIEN } from '../src/gra/planeta21/ogienF2.js';

const mars = await daneModelu('supercapital-mars');
const WEJSCIE = { predkosc: 4800, zar: 0.9, mach: 15, q: 7100, rho: 0.001, elektrony: 1e19, przeplywX: -0.99, przeplywY: 0, przeplywZ: 0.14,
  klapy: 0, zapas: 50000, nosna: 0, alfa: 0.1, naGruncie: false, rozbity: false };
const PRZY_ZIEMI = { ...WEJSCIE, predkosc: 540, zar: 0, mach: 1.6, q: 176000, rho: 1.2, elektrony: 0 };

function scena(d = mars) {
  const kroki = [], rozgrzewka = [], core = { warmup: { add: w => rozgrzewka.push(w) }, addFxStep: k => kroki.push(k) }, grupa = new THREE.Group();
  const plyty = { w: null, zar: 0, ogien: 0, zmian: 0, ustawZar(w, zar = 0, ogien = 0) { this.w = w; this.zar = zar; this.ogien = ogien; this.zmian++; } };
  const ustaw = ogienOkretu(core, grupa, d);
  let t = 0;
  return { ustaw, grupa, kroki, rozgrzewka, plyty, lec(s, sekundy) { for (const koniec = t + sekundy; t < koniec; t += 1 / 60) ustaw(s, t, 0.9, { partie: plyty }); } };
}

test('zmiana modelu podczas lotu zmienia podwozie, klapy i plazmę', async () => {
  const { czesciPrzyOkrecie } = await import('../src/gra/planeta21/efekty.js');
  const kroki = [], core = { warmup: { add() {} }, addFxStep: k => kroki.push(k) };
  const obraz = d => ({ d, partie: { grupa: new THREE.Group(), ustawZar() {}, ustawKlapy() {}, przygotujKlapy(model) { assert.equal(model, d); } } });
  const a = obraz(mars), b = obraz(await daneModelu('custos'));
  const okrety = { grupa: new THREE.Group(), fiz: { gracz: a }, obrazGracza: () => a };
  const cz = czesciPrzyOkrecie(core, okrety, {}, { wez: (_, utworz) => utworz() });
  const s = { ...WEJSCIE, klapy: 0, nogi: 0, zapas: 900 };
  assert.ok(cz.klatka(s, a, 1, .9));
  const podpory = [...cz.rozstaw];
  assert.ok(cz.klatka(s, b, 2, .9));
  assert.notDeepEqual([...cz.rozstaw], podpory);
  assert.ok(cz.klatka(s, a, 3, .9));
  assert.deepEqual([...cz.rozstaw], podpory);
  assert.equal(kroki.filter(q => q.name === 'ogień w atmosferze').length, 2);
});

test('pole odległości: zero na poszyciu, ujemne w środku, rośnie na zewnątrz, klapy w drugim kanale', () => {
  const { klapy } = klapyModelu(mars), p = poleOdleglosci(mars.glb.trafienia, mars.obrys, klapy), s = siatkaPola(mars.obrys);
  assert.deepEqual([p.W, p.H, p.D, p.cell], [s.W, s.H, s.D, s.cell]);
  const w = (x, y, z, q = 0) => p.dane[2 * ((Math.floor((z - p.z0) / p.cell) * p.H + Math.floor((y - p.y0) / p.cell)) * p.W + Math.floor((x - p.x0) / p.cell)) + q] * p.cell;
  const T = mars.glb.trafienia, o = mars.obrys;
  for (let i = 0; i < T.pos.length; i += 3 * 997) assert.ok(w(T.pos[i], T.pos[i + 1], T.pos[i + 2]) <= 0, 'wierzchołek leży na bryle');
  let wnetrze = 0;
  for (let i = 0; i < p.dane.length; i += 2) if (p.dane[i] < -1.4) wnetrze++;
  assert.ok(wnetrze > 1000, 'kadłub ma środek: ' + wnetrze);
  assert.ok(Math.abs(w(o.x1 + 40, 0, 0) - w(o.x1 + 20, 0, 0) - 20) < 9, 'przed dziobem rośnie jak odległość');
  const k = klapy.reduce((a, b) => (b.dl > a.dl ? b : a)), c = Math.cos(k.kat) * k.dl * 0.9, q = Math.sin(k.kat) * k.dl * 0.9;
  assert.ok(w(...[0, 1, 2].map(i => k.h[i] - k.m[i] * c + k.n[i] * q), 1) <= 1.8 * p.cell, 'podniesiona klapa jest w drugim kanale');
});

test('dorobiona klapa wchodzi do pola jako osobna płyta i nie rusza kadłuba', () => {
  const o = mars.obrys, h = [0, 0, o.z1 + 8], k = { osobna: true, h, os: [0, 1, 0], m: [1, 0, 0], n: [0, 0, 1], dl: 50, szer: 80, kat: 1 };
  const T = mars.glb.trafienia, goly = poleOdleglosci(T, o), p = poleOdleglosci(T, o, [k]);
  const nr = (x, y, z) => 2 * ((Math.floor((z - p.z0) / p.cell) * p.H + Math.floor((y - p.y0) / p.cell)) * p.W + Math.floor((x - p.x0) / p.cell)) + 1;
  for (let i = 0; i < p.dane.length; i += 2) if (p.dane[i] !== goly.dane[i]) assert.fail('kanał kadłuba bez zmian');
  assert.ok(p.dane[nr(-45, 30, h[2])] >= 0.9, 'zamknięte położenie jest puste');
  assert.ok(p.dane[nr(-Math.cos(1) * 10, 0, h[2] + Math.sin(1) * 10)] <= 1);
});

test('ziarno marszu to szum niebieski: każda wartość po równo, sąsiedzi różni także przez szew kafelka', () => {
  const a = szumNiebieski(), n = BOK_SZUMU, ile = new Uint16Array(256);
  for (const v of a) ile[v]++;
  assert.ok(ile.every(v => v === n * n / 256));
  // grube plamy: średnia z okna 4 × 4 prawie stała (biały szum miałby odchylenie ok. 18)
  let s = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let m = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) m += a[((y + j) % n) * n + (x + i) % n]; s += (m / 16 - 127.5) ** 2; }
  assert.ok(Math.sqrt(s / (n * n)) < 9, 'odchylenie ' + Math.sqrt(s / (n * n)));
});

test('stygnięcie nie zależy od długości kroku', () => {
  const po = n => { let t = 0; for (let i = 0; i < n; i++) t = krokZaru(t, 1, 2 / n); for (let i = 0; i < n; i++) t = krokZaru(t, 0, 3 / n); return t; };
  assert.ok(Math.abs(po(1) - po(240)) < 1e-9 && po(1) > 0.4);
});

test('ogień idzie tylko z `zar`: przy ziemi go nie ma, a poszycie zostaje zimne', () => {
  const S = scena();
  S.lec(PRZY_ZIEMI, 2);
  assert.equal(S.ustaw.stan().ogien, 0); assert.equal(S.plyty.zmian, 0);
  assert.equal(S.ustaw.gaz.u.moc.value.x, 0); assert.ok(!S.ustaw.iskry.siatka.visible);
  S.lec({ ...WEJSCIE, zar: 0, rho: 0.0005 }, 1);
  assert.ok(!S.ustaw.gaz.siatka.visible, 'szybki lot bez żaru i bez wilgoci nic nie rysuje');
});

test('nowy okręt jest zimny, zanim ktokolwiek poda mu żar', () => {
  // `new Vector4()` ma w three w = 1, a w `zar.w` leży temperatura poszycia: wszystkie okręty żarzyły się od startu gry.
  const z = new ZasobyPlyt({ obiekty: 8192, wektoryPbr: 512, nowyWyglad: true });
  const P = new PartiePlyt(z, mars, wartosciDrgan(), null, { faza: false, naprawa: false });
  assert.equal(P.u.zar.value.w, 0); assert.equal(P.u.ogien.value.x, 0);
  assert.equal(z.u.zar.value.w, 0, 'także wartość zapasowa grafu, dla rysunku bez wartości okrętu');
  P.ustawZar({ x: -1, y: 0, z: 0 }, 0.7, 0.5); assert.equal(P.u.zar.value.w, 0.7);
  P.ustawZar(null); assert.equal(P.u.zar.value.w + P.u.ogien.value.x, 0);
  assert.equal(scena().ustaw.gaz.u.moc.value.length(), 0);
});

test('zimny okręt ma normalne światło: nic, co materiał płyt czyta później, nie powstaje tylko w gałęzi żaru', () => {
  const z = new ZasobyPlyt({ obiekty: 8192, wektoryPbr: 512, nowyWyglad: true });
  const P = new PartiePlyt(z, mars, wartosciDrgan(), null, { faza: false, naprawa: false });
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => null };
  const r = new THREE.WebGPURenderer({ canvas }); r.hasFeature = () => false;
  const b = r.backend.createNodeBuilder(P.siatki[0], r);
  b.material = b.context.material = P.siatki[0].material; b.camera = new THREE.PerspectiveCamera(); b.scene = new THREE.Scene(); b.build();
  const kod = b.fragmentShader, od = kod.search(/if \( \( max\( object\.\w+\.w, object\.\w+\.x \) > 0\.002 \) \) \{/);
  assert.ok(od > 0, 'gałąź żaru');
  let i = kod.indexOf('{', od), g = 0;
  do { if (kod[i] === '{') g++; else if (kod[i] === '}') g--; i++; } while (g);
  const przed = kod.slice(kod.indexOf('// flow'), od), w = kod.slice(od, i), po = kod.slice(i);
  const nadane = s => new Set([...s.matchAll(/^\s*(\w+)(?:\.\w+)? = /gm)].map(m => m[1])), wczesniej = nadane(przed);
  const zle = [...nadane(w)].filter(v => !wczesniej.has(v) && new RegExp(`\\b${v}\\b`).test(po.replace(new RegExp(`^\\s*${v} = .*$`, 'gm'), '')));
  assert.deepEqual(zle, [], 'przy zerowym żarze te zmienne są zerem, a kadłub czarny');
});

test('ogień rośnie razem z ogonem, poszycie nagrzewa się później i stygnie z opóźnieniem', () => {
  const S = scena(), { u } = S.ustaw.gaz, { siatka } = S.ustaw.plazma;
  S.lec({ ...WEJSCIE, zar: 0.2 }, 0.1);
  const ogon = u.ogon.value.x;
  assert.ok(siatka.visible && S.plyty.zar < 0.05, 'poszycie jeszcze zimne');
  S.lec(WEJSCIE, 4);
  assert.ok(u.ogon.value.x > 3 * ogon, 'ogon dłuższy przy mocniejszym ogniu');
  assert.ok(S.plyty.zar > 0.8 && Math.abs(S.plyty.w.length() - 1) < 1e-9);
  S.lec({ ...WEJSCIE, zar: 0 }, 1);
  assert.ok(!siatka.visible && S.plyty.ogien === 0 && S.plyty.zar > 0.6, 'ognia już nie ma, a blacha się żarzy');
  S.lec({ ...WEJSCIE, zar: 0 }, 40);
  assert.equal(S.plyty.w, null, 'ostygła');
  S.lec(WEJSCIE, 1); S.ustaw.zgas();
  assert.ok(!siatka.visible && S.plyty.w === null, 'poza strefą lotu gaśnie od razu');
});

test('przełącznik F2 gasi nowy ogień i żar', () => {
  const S = scena();
  S.lec(WEJSCIE, 1); S.ustaw.wlacz(false); S.lec(WEJSCIE, 0.1);
  assert.ok(!S.ustaw.gaz.siatka.visible && !S.ustaw.plazma.siatka.visible && S.plyty.w === null);
  assert.deepEqual(OGIEN, { nowy: true, styl: 'plazma' });
});

test('w każdym wyglądzie świeci jeden gaz, a para przy ziemi jest w obu ta sama', () => {
  const S = scena(), { gaz, plazma, iskry } = S.ustaw, widac = () => [gaz.siatka.visible, plazma.siatka.visible];
  S.lec(WEJSCIE, 1);
  assert.deepEqual(widac(), [false, true]); const iskier = iskry.sila.value;
  S.ustaw.styl('ogien'); S.lec(WEJSCIE, 0.1);
  assert.deepEqual(widac(), [true, false]); assert.ok(gaz.u.plomien.value === 1 && iskry.sila.value > iskier);
  const dzwiek = { ...PRZY_ZIEMI, mach: 1.06, rho: 0.9, q: 50000 };
  for (const styl of ['ogien', 'plazma']) { S.ustaw.styl(styl); S.lec(dzwiek, 0.1); assert.deepEqual(widac(), [true, false], styl); assert.ok(gaz.u.moc.value.z > 0.9); }
  assert.equal(gaz.u.plomien.value, 0, 'przy plazmie materiał gazu daje samą parę');
});

test('pudło gazu obejmuje kadłub przy każdym kierunku strumienia, osie są prostopadłe', () => {
  const S = scena(), { u } = S.ustaw.gaz, o = mars.obrys, v = new THREE.Vector3();
  for (const [x, y, z] of [[-1, 0, 0], [-0.6, 0, 0.8], [0, 0, 1], [0.05, 0.99, 0], [-0.5, -0.5, 0.7], [1, 0, 0]]) {
    S.lec({ ...WEJSCIE, przeplywX: x, przeplywY: y, przeplywZ: z }, 0.05);
    const e = [u.e1.value, u.e2.value, u.e3.value], a = u.zasieg.value.toArray();
    for (let i = 0; i < 3; i++) { assert.ok(Math.abs(e[i].length() - 1) < 1e-6); assert.ok(Math.abs(e[i].dot(e[(i + 1) % 3])) < 1e-6); }
    assert.ok(v.crossVectors(e[0], e[1]).dot(e[2]) > 0.999, 'prawoskrętne');
    for (const X of [o.x0, o.x1]) for (const Y of [o.y0, o.y1]) for (const Z of [o.z0, o.z1]) {
      v.set(X, Y, Z).sub(u.srodek.value);
      for (let i = 0; i < 3; i++) assert.ok(Math.abs(v.dot(e[i])) < a[i], `róg poza pudłem: ${x},${y},${z}`);
    }
  }
});

test('para: stożek tylko przy prędkości dźwięku, smugi z klap, wysoko nic', () => {
  const out = {}, s = { ...PRZY_ZIEMI, klapy: 0, nosna: 0, alfa: 0, rho: 0.9, q: 50000 };
  assert.ok(paraLotu({ ...s, mach: 1.05 }, out).stozek > 0.95);
  assert.ok(paraLotu({ ...s, mach: 1.6 }, out).stozek < 0.01);
  assert.ok(paraLotu({ ...s, mach: 0.5 }, out).stozek < 0.01);
  const bez = paraLotu({ ...s, mach: 0.9 }, out).smugi;
  assert.ok(paraLotu({ ...s, mach: 0.9, klapy: 1, nosna: 8 }, out).smugi > 2 * bez);
  assert.equal(paraLotu({ ...WEJSCIE, rho: 0.001 }, out).smugi, 0);
});

test('grafy budują się w Node, rozgrzewka zna wszystkie siatki, krok liczy strumień tylko przy widocznym gazie', () => {
  const S = scena(), { gaz, plazma, iskry } = S.ustaw, [krok] = S.kroki;
  const zgloszone = S.rozgrzewka.flatMap(w => { assert.equal(w.phase, 'loading'); return w.objects(); });
  assert.deepEqual(new Set(zgloszone), new Set([gaz.siatka, plazma.siatka, iskry.siatka]));
  let policzone = 0;
  const ctx = { renderer: { compute: k => { assert.equal(k, gaz.kernel); policzone++; } }, grid: { originX: 0, originY: 0, dodane: 0, add(...a) { assert.ok(a.every(Number.isFinite)); this.dodane++; } } };
  krok.update(ctx); krok.lights(ctx);
  assert.equal(policzone + ctx.grid.dodane, 0);
  S.lec({ ...WEJSCIE, klapy: 1 }, 0.5); krok.update(ctx); krok.lights(ctx);
  assert.equal(policzone, 1); assert.ok(ctx.grid.dodane >= 4);
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  for (const o of [gaz.siatka, plazma.siatka, iskry.siatka]) {
    for (const a of Object.values(o.geometry.attributes)) assert.ok(a.array.every(Number.isFinite));
    const b = renderer.backend.createNodeBuilder(o, renderer);
    b.material = b.context.material = o.material; b.camera = new THREE.PerspectiveCamera(); b.scene = S.grupa;
    b.build();
    assert.doesNotMatch(b.vertexShader + b.fragmentShader, /\b(NaN|Infinity|undefined)\b/);
    if (o !== iskry.siatka) { assert.match(b.fragmentShader, /frag_depth/); assert.match(b.fragmentShader, /textureSampleLevel/); }
  }
  const b = renderer.backend.createNodeBuilder(gaz.kernel, renderer);
  b.build();
  assert.match(b.computeShader, /texture_storage_3d<rgba16float, write>/);
});

test('strumień gazu liczy się tylko po zmianie kierunku prądu albo klap, w równym locie karta go nie liczy', () => {
  const S = scena(), krok = S.kroki.find(k => k.name === 'ogień w atmosferze'), ctx = { n: 0, renderer: { compute() { ctx.n++; } } };
  const klatki = (s, ile) => { ctx.n = 0; for (let i = 0; i < ile; i++) { S.lec(s, 1 / 60); krok.update(ctx); } return ctx.n; };
  assert.equal(klatki(WEJSCIE, 30), 1, 'równy lot: raz');
  const zwrot = { ...WEJSCIE, przeplywY: 0.05 };
  assert.equal(klatki(zwrot, 10), 1, 'zwrot liczy strumień od nowa');
  assert.equal(klatki({ ...zwrot, klapy: 1 }, 10), 1, 'otwarcie klap też');
  assert.equal(klatki({ ...zwrot, klapy: 1, przeplywY: 0.0501 }, 10), 0, 'drgnięcie prądu nie');
});
