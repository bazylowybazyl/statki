// Cień styku ruchu ulicznego ringu 21 (`cienStyku21.js`) bez karty: kto dostaje cień, czy leży na swojej jezdni (ulica, estakada,
// zjazd, łuk tarasu), siła cienia, lista słupów z przebudowy, brak alokacji w klatce i shader partii.
import './helpers/bezKarty.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { Fn, float, textureStore, uniform, uvec2, vec3, vec4 } from 'three/tsl';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { srodowisko, tlumacz } from './helpers/wgslNaJs.mjs';
import { describePlanet } from '../src/3d/planetGen/planetGenSpec.js';
import { STYK_21, ZASIEG_STYKU, cienStyku21, nadJezdnia, silaStyku } from '../src/3d/ringStocznia/cienStyku21.js';
import { ustawOdbiciaRingu } from '../src/3d/ringStocznia/swiatloRingu.js';
import { wczytajPrzesla21 } from '../src/3d/ringStocznia/przesla21.js';
import { ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { punktOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { przekrojMiasta21, rozwiniecie21, zgiecie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { dodajPlanete } from '../src/gra/planeta21/modul.js';
import { wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';

const glb = nazwa => {
  const b = readFileSync(new URL('../assets/' + nazwa + '.glb', import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};
const L = uniform(new T.Vector3(.3, .2, .93).normalize());
const mapa = new T.DataTexture(new Uint8Array(4), 1, 1);
const dl = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), il = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

test('Ring 21, cień styku: jeden na każdy bliski pojazd, pieszego i słup, na jezdni ulicy, estakady i zjazdu', async t => {
  t.mock.method(globalThis, 'fetch', async url => new Response(readFileSync(url)));
  const uk = zbudujUklad(undefined, { orbity: 10 });
  dodajPlanete(uk, describePlanet({ type: 'terran', seed: 21 }).rKm * 1000, 'ring');
  const a = ukladStoczni(wejscieStoczni(uk, [], 'C')), o = a.droga.orbita;
  const P = await wczytajPrzesla21(a, L, glb('terra-nova/orbita-21'), glb('terra-nova/frachtowiec-m03/M03-pokaz'), (plik, lod) => glb('ships3d/' + plik + '_lod' + lod));
  t.after(() => { for (const m of P.siatki) m.geometry.dispose(); for (const m of new Set(P.siatki.map(m => m.material))) m.dispose(); });
  const siatka = nazwa => P.siatki.find(m => m.name === 'RingStocznia:21:' + nazwa), styk = siatka('Styk');
  assert.ok(styk, 'partia jest wśród siatek, które rozgrzewa wpis „stocznia ringu”');
  let oko = null;
  const ustaw = (luk, bok, z, czas) => {
    const p = punktOrbity21(a.srodekRingu, o, luk, bok, z);
    a.droga.pula.luk = luk;
    P.pozycja(p.x, p.y, p.z, czas, true);
    oko = [p.x - a.poczatek.x, p.y - a.poczatek.y, p.z];
  };
  /** Rekordy siatki w układzie grupy stoczni. */
  const rekordy = nazwa => {
    const m = siatka(nazwa), at = Object.values(m.geometry.attributes).find(x => x.isInterleavedBufferAttribute && x.data.isInstancedInterleavedBuffer).data, w = [];
    for (let i = 0; i < m.geometry.instanceCount; i++) {
      const r = at.array.subarray(i * at.stride, (i + 1) * at.stride);
      w.push({ p: [r[0] + m.position.x, r[1] + m.position.y, r[2]], w: r[3], x: [...r.subarray(4, 7)], v: r[7], z: [...r.subarray(8, 11)], h: r[11], r });
    }
    return w;
  };
  const klucz = q => q.p.map(v => v.toFixed(2)).join();
  const wZasiegu = (lista, m) => lista.filter(q => dl(q.p, oko) < m);
  const odcinki = () => ['Ulice', 'Estakady'].flatMap(n => rekordy(n).map(q => {
    const m = siatka(n).position, r = q.r, A = q.p, B = [r[4] + m.x, r[5] + m.y, r[6]], os = minus(B, A), bok = [r[8] + r[12], r[9] + r[13], r[10] + r[14]];
    const N = [os[1] * bok[2] - os[2] * bok[1], os[2] * bok[0] - os[0] * bok[2], os[0] * bok[1] - os[1] * bok[0]], d = Math.hypot(...N);
    return { most: n === 'Estakady', A, os, len: Math.hypot(...os), w: r[3], N: N.map(v => v / d) };
  }));
  /** Najbliższa jezdnia pod punktem: wysokość punktu nad jej płaszczyzną. */
  const wysokoscNad = (q, drogi) => {
    let naj = null;
    for (const D of drogi) {
      const r = minus(q.p, D.A), f = il(r, D.os) / D.len;
      if (f < 0 || f > D.len || dl(r, D.os.map(v => v * f / D.len)) > D.w + 1) continue;
      const h = il(r, D.N);
      if (!naj || Math.abs(h) < Math.abs(naj.h)) naj = { h, N: D.N, most: D.most, spad: Math.abs(D.os[2]) / D.len };
    }
    return naj;
  };

  const kolejno = [];
  let naMoscie = 0, naZjezdzie = 0, naUlicy = 0, naLuku = 0, pojazdow = 0, bezJezdni = 0;
  // Skrzyżowanie przy dworcu, estakada z poziomu ulicy, węzeł ze zjazdami, ulice w połowie zawiniętego tarasu.
  const u = rozwiniecie21(o), taras = przekrojMiasta21({}, 1, 10600, 90), LUK = 3000;
  assert.equal(zgiecie21(u, LUK), 1);
  for (const [luk, bok, z] of [[32628, -17360, -411], [31830, -15307, -330], [32350, -15300, -330], [LUK, taras.y, taras.z]]) {
    ustaw(luk, bok, z, 4);
    const S = rekordy('Styk'), auta = wZasiegu(rekordy('Auta'), ZASIEG_STYKU.auto), ludzie = wZasiegu(rekordy('Piesi'), ZASIEG_STYKU.pieszy);
    const slupy = wZasiegu(rekordy('Latarnie'), ZASIEG_STYKU.slup), sygnaly = wZasiegu(rekordy('Sygnal'), ZASIEG_STYKU.slup);
    kolejno.push([auta.length, ludzie.length, slupy.length, sygnaly.length]);
    const typ = (...t) => S.filter(q => t.includes(q.w));
    assert.equal(P.stan.miasto.cieni, S.length);
    for (const [co, wzor, cienie] of [['auta', auta, typ(0, 1, 2)], ['piesi', ludzie, typ(3)], ['latarnie', slupy, typ(4)], ['sygnalizatory', sygnaly, typ(5)]])
      assert.deepEqual(cienie.map(klucz).sort(), wzor.map(klucz).sort(), co);
    // Rodzaj cienia to model, który stoi w tym miejscu, a rama jest ta sama co pojazdu.
    const poMiejscu = new Map(S.map(q => [klucz(q), q]));
    for (const [nazwa, nr] of [['Taksowka', STYK_21.TAKSOWKA], ['Kurier', STYK_21.KURIER], ['Omnibus', STYK_21.OMNIBUS]]) for (const m of rekordy(nazwa)) {
      const c = poMiejscu.get(klucz(m));
      assert.ok(c && c.w === nr, nazwa); assert.deepEqual([c.x, c.z], [m.x, m.z]);
    }
    for (const c of typ(3)) assert.ok(c.h > .93 && c.h < 1.06 && Math.abs(c.v) <= 1, 'wzrost i krok pieszego');
    const drogi = odcinki();
    for (const c of typ(0, 1, 2)) {
      const j = wysokoscNad(c, drogi);
      pojazdow++;
      if (!j || Math.abs(j.h) > 1) { bezJezdni++; continue; }   // rondo i pasaż mają nawierzchnię spoza tych dwóch siatek
      assert.ok(j.h > -.15 && j.h < .25, `cień ${j.h.toFixed(2)} m nad jezdnią`);
      // Końce autobusu mają leżeć przy nawierzchni także na zjeździe: rama z planu stała tam poziomo.
      assert.ok(il(c.z, j.N) > .9998, `normalna ${il(c.z, j.N)} przy spadku ${j.spad.toFixed(3)}`);
      if (luk === LUK) naLuku++; else if (j.most) naMoscie++; else naUlicy++;
      if (j.spad > .03) naZjezdzie++;
    }
    // Słup w połowie odcinka stoi na jezdni, nie pod nią.
    for (const c of typ(4)) { const j = wysokoscNad(c, drogi); if (j && Math.abs(j.h) < 1) assert.ok(j.h > -.15 && j.h < .25, `latarnia ${j.h.toFixed(2)} m nad jezdnią`); }
  }
  assert.ok(bezJezdni < .1 * pojazdow, `${bezJezdni} z ${pojazdow} pojazdów bez jezdni`);
  assert.ok(kolejno[0][0] > 20 && kolejno[0][1] > 40 && kolejno[0][2] > 10 && kolejno[0][3] === 4, JSON.stringify(kolejno));
  assert.ok(naUlicy > 40 && naMoscie > 40 && naZjezdzie > 3 && naLuku > 20, JSON.stringify({ naUlicy, naMoscie, naZjezdzie, naLuku }));

  // Przebudowa miasta po 190 m lotu nie przebiera ludzi, którzy czekają na przejściach (zegar stoi).
  const ludzie = () => new Map(rekordy('Piesi').map(q => [q.p.map(v => v.toFixed(1)).join(), q.w]));
  ustaw(32628, -17360, -330, 4);
  const przed = ludzie(), przebudow = P.miasto.stan.przebudow;
  ustaw(32818, -17360, -330, 4);
  assert.ok(P.miasto.stan.przebudow > przebudow && P.miasto.stan.naPrzejsciach > 8);
  let tychSamych = 0;
  for (const [k, los] of ludzie()) if (przed.has(k)) { tychSamych++; assert.ok(Math.abs(przed.get(k) - los) < .005, 'przechodzień zmienił ubranie'); }
  assert.ok(tychSamych > 60, `${tychSamych} tych samych ludzi`);

  // Poza zasięgiem ruchu partia jest pusta i ukryta.
  ustaw(24600, -1784, 60000, 5);
  assert.equal(styk.geometry.instanceCount, 0);
  assert.equal(styk.visible, false);
});

test('Ring 21, cień styku: zapis klatki bez alokacji, słupy z zatwierdzonej przebudowy jadą z początkiem ramy, pełna partia nie rzuca', async () => {
  const S = cienStyku21(L, mapa), p = S.partia, ludzie = { n: 1200, d: new Float32Array(12 * 1200) }, oko = { x: 0, y: 0, z: 0 };
  const auta = new Float32Array(12 * 400);
  for (let i = 0; i < 400; i++) auta.set([i % 90, i % 70, 0, 1, 1, 0, 0, .4, 0, 0, 1, 0], 12 * i);
  for (let i = 0; i < 1200; i++) ludzie.d.set([i % 210, i % 190, 0, .5, 1, 0, 0, .3, 0, 0, 1, .9], 12 * i);
  const q = { x: 30, y: 0, z: 0, ax: 1, ay: 0, az: 0, nx: 0, ny: 0, nz: 1 };
  S.odnow();
  S.postaw(q, STYK_21.LATARNIA, 1.32, oko);
  S.postaw({ ...q, x: 900 }, STYK_21.LATARNIA, 1, oko);   // za daleko nawet z zapasem na lot do następnej przebudowy
  const klatka = () => {
    p.n = 0;
    for (let i = 0; i < 400; i++) S.auto(auta, 12 * i, i % 3, 100);
    S.piesi(ludzie, oko); S.slupy(oko);
  };
  klatka();
  const ile = p.n;
  assert.ok(ile > 1300, 'przed zatwierdzeniem same auta i ludzie');
  S.zatwierdz();
  klatka();
  assert.equal(p.n, ile + 1, 'doszedł jeden słup');
  assert.deepEqual([...p.d.subarray(12 * ile, 12 * ile + 12)].map(v => +v.toFixed(3)), [30, 0, 0, STYK_21.LATARNIA, 1, 0, 0, 0, 0, 0, 1, 1.32]);
  S.przesun(-10, 5); klatka();
  assert.deepEqual([p.d[12 * ile], p.d[12 * ile + 1]], [20, 5]);
  // Sam odczyt statystyk sterty to ok. 2,5 KB.
  const B = await untilSteady(() => allocatedBytes(klatka, 600), v => v < 4096, { warm: () => { for (let i = 0; i < 300; i++) klatka(); } });
  assert.ok(B < 4096, `${B} B na 600 klatek`);
  p.n = 0;
  for (let k = 0; k < 9; k++) for (let i = 0; i < 400; i++) S.auto(auta, 12 * i, 0, 1);
  assert.equal(p.n, p.ile);
  p.wyslij(0, 0);
});

test('Ring 21, cień styku: Słońce, cień domu i noc ważą styk i rzut', async () => {
  const A = atrapaGpu({ szer: 64, wys: 64 }), renderer = new T.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst });
  await renderer.init();
  const we = Object.fromEntries(['styk', 'cien', 'slonce', 'wDomu'].map((n) => [n, uniform(0)])), odl = uniform(0), cel = new T.StorageTexture(4, 1);
  cel.type = T.FloatType;
  const k = Fn(() => { textureStore(cel, uvec2(0, 0), vec4(silaStyku(we), nadJezdnia(odl), 0, 1)); })().compute(1);
  let wynik = null, f = null;
  const licz = (o, d = 0) => {
    for (const n in we) we[n].value = o[n] ?? 0; odl.value = d; renderer.compute(k);
    f ??= srodowisko(renderer, k, { get: () => ({ store: (id, v) => { wynik = v; } }) }); f.licz ??= tlumacz(f.kod); f.licz(0, f.O); return wynik;
  };
  const sila = (o) => licz(o)[0], blisko = (a, b, co) => assert.ok(Math.abs(a - b) < .02, `${co}: ${a}`);
  assert.equal(sila({}), 0); assert.equal(sila({ slonce: .8 }), 0);
  blisko(sila({ styk: .5 }), .5, 'noc: styk zabiera tyle światła, ile zasłania nieba');
  blisko(sila({ cien: 1 }), 0, 'noc: rzutu nie ma');
  assert.ok(sila({ slonce: .8, cien: 1 }) > .7 && sila({ slonce: .8, cien: 1 }) < .85, 'dzień: rzut zabiera Słońce, niebo zostaje');
  assert.ok(sila({ slonce: .8, cien: 1, wDomu: 1 }) < .2, 'w cieniu domu rzutu prawie nie widać');
  assert.ok(sila({ slonce: .8, styk: .5, wDomu: 1 }) > sila({ slonce: .8, styk: .5 }) + .08, 'w cieniu domu sam styk jest mocniejszy niż w Słońcu');
  assert.ok(sila({ slonce: 1, cien: 1, styk: 1 }) < 1);
  assert.ok(licz({}, 0)[1] === Math.fround(.04) && licz({}, ZASIEG_STYKU.auto)[1] < .5, 'prostokąt leży przy jezdni');
});

test('Ring 21, cień styku: jeden rysunek i jeden pipeline, mnoży jezdnię pod plamami reflektorów', async (t) => {
  const pusty = () => ({ niebo: float(1), v: float(1), odbite: vec3(0), kierunek: vec3(0, 0, 1) });
  ustawOdbiciaRingu({ gi: uniform(1).setName('bramkaStyku'), posrednie: pusty, posrednieGruntu: pusty, wybuchy: null });
  t.after(() => ustawOdbiciaRingu(null));
  const S = cienStyku21(L, mapa), m = S.partia.mesh;
  assert.ok(m.material.transparent && !m.material.depthWrite && m.material.blending === T.NormalBlending);
  assert.ok(m.renderOrder > -2 && m.renderOrder < -1, 'po cieniach koron (−2), przed plamami reflektorów (−1)');
  assert.notEqual(m.geometry.attributes.miejsceTN.data.usage, T.DynamicDrawUsage);
  const A = atrapaGpu({ szer: 64, wys: 64 }), potoki = [], f = A.device.createRenderPipeline;
  A.device.createRenderPipeline = d => { potoki.push(d.label); return f(d); };
  const renderer = new T.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst });
  await renderer.init();
  const b = renderer.backend.createNodeBuilder(m, renderer);
  b.scene = new T.Scene(); b.camera = new T.PerspectiveCamera(); b.material = m.material; b.context.material = m.material; b.build();
  // Barwa zawsze czarna, siła w alfie: zebra i pasy ciemnieją razem z asfaltem, nic nie jaśnieje.
  assert.match(b.fragmentShader, /DiffuseColor = vec4<f32>\( vec3<f32>\( (0\.0, 0\.0, 0\.0|0\.0) \)/);
  for (const kod of [b.vertexShader, b.fragmentShader]) { assert.ok(!/\bpow\(/.test(kod)); assert.match(kod, /\* \w+\.bramkaStyku/, 'dawne światło nie ma cienia styku ani jego kosztu'); }
  // Cień domu liczy się wszędzie, gdzie jest styk albo rzut: z samym rzutem wokół auta zostawał jego obrys.
  assert.match(b.fragmentShader, /if \( \( \( \( max\( nodeVar\d+, nodeVar\d+ \) \* .*> 0\.004/);
  // Pochodne ekranowe tylko przed gałęziami (WGSL: w gałęzi są nieokreślone).
  let w = 0;
  for (const l of b.fragmentShader.slice(b.fragmentShader.indexOf('// flow')).split('\n')) {
    if (/dpd[xy]|fwidth/.test(l)) assert.equal(w, 0, l.trim());
    if (/\{\s*$/.test(l)) w++;
    if (/^\s*\}/.test(l)) w--;
  }
  const scena = new T.Scene(), kamera = new T.PerspectiveCamera();
  scena.add(m);
  m.geometry.instanceCount = 1; renderer.render(scena, kamera);
  const po = potoki.length;
  for (let k = 0; k < 6; k++) { m.geometry.instanceCount = 1 + k * 40; renderer.render(scena, kamera); }
  assert.equal(potoki.length, po);
  assert.deepEqual(A.zle, []);
});
