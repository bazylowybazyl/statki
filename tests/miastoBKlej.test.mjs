// Palma Nova, klej strony: części wczytują się niezależnie (brak pliku i błąd jednej nie zatrzymują reszty), dostają oko i Słońce
// w ramie miasta, rozgrzewkę i zasięg; rdzeń dostaje dane lotu; bez miasta moduł nic nie robi. Rama w shaderze zgadza się z procesorem.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { X0, utworzUkladB } from '../src/game/miastoB/uklad.js';
import { LotMiasta } from '../src/game/miastoB/lot.js';
import { modulMiasta } from '../src/gra/miastoB/modul.js';
import { modulStoczni } from '../src/gra/stocznia/modul.js';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';
import { daneMiasta } from './helpers/miastoB.mjs';

const we = wejscieStoczni(zbudujDuzyUklad(), [], 'C'), U = utworzUkladB({ orbita: we.orbita, ...daneMiasta() }), S = we.srodek, P = { x: S.x + 6e6, y: S.y - 1e6 };
const czesc = (nazwa, wiecej = {}) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicNodeMaterial()); m.name = nazwa; const O = { siatki: [m], stan: { trojkaty: 5 }, wywolania: [], klatka(oko, czas, w) { this.wywolania.push([w.gotowe, oko.px, oko.g, oko.h, w.odleglosc]); m.visible = w.gotowe; }, dispose() {}, ...wiecej }; return O; };
const kamera = (x, g, h, naX, naG, naH) => { const a = U.naRing(x, g, h, {}), b = U.naRing(naX, naG, naH, {}), d = [b.x - a.x, b.y - a.y, b.z - a.z], l = Math.hypot(...d); return { position: { x: a.x + S.x, y: a.y + S.y, z: a.z }, przod: d.map((v) => v / l), fov: 50, aspect: 16 / 9 }; };

const kuSloncu = (kat) => ({ SUN: { x: S.x + 1e9 * Math.cos(kat), y: -(S.y + 1e9 * Math.sin(kat)) } });      // układ gry: y w dół
function srodowisko(slonce) {
  const wpisy = [], kroki = [], rozkazy = [], bledy = [], grupa = new THREE.Group(); grupa.position.set(P.x, P.y, 0); grupa.updateMatrixWorld(true); grupa.matrixAutoUpdate = false;
  modulStoczni.uklad = { droga: { orbita: we.orbita }, srodekRingu: S, poczatek: P }; modulStoczni.obraz = { grupa, U: { slonce: { value: slonce } } };
  const ctx = { kam: { cam: kamera(0, -2160, 419, 5000, -2160, 419) }, okno: { H: 1080 }, u: { X: S.x + 6.2e6, Y: S.y }, uklad: kuSloncu(U.kat0 + 1.2), zglos: (t) => bledy.push(t), F: { zdalna: { rozkaz: (...a) => { rozkazy.push(a); return Promise.resolve(true); } } },
    Core3D: { pxScale: 1, frameNowMs: () => 7200500, addFxStep: (k) => kroki.push(k), warmup: { add: (w) => { let ok; const promise = new Promise((r) => { ok = r; }); wpisy.push({ ...w, ok }); return { promise }; } } } };
  return { ctx, wpisy, kroki, rozkazy, bledy, grupa };
}

test('Klej: części, rozgrzewka, rama miasta, zasięg i rozkaz lotu', async () => {
  const s = new THREE.Vector3(.2, -.6, .77).normalize(), E = srodowisko(s);
  await modulMiasta.start(E.ctx); assert.equal(modulMiasta.grupa, null, 'ring bez miasta'); assert.equal(E.rozkazy.length, 0); modulMiasta.poKamerze(E.ctx, { cam: E.ctx.kam.cam }); assert.equal(modulMiasta.hak(E.ctx).stan(), null);

  we.orbita.miastoB = { uklad: U }; const lag = czesc('laguna', { kroki: [{ name: 'fala' }] }), zes = czesc('zestaw', { ekrany: [{ id: 'kolo' }] }); let dane = null;
  modulMiasta.pliki = { '../../3d/miastoB/zestaw.js': async () => ({ wczytajZestaw: async (q) => { dane = q; assert.ok(q.W.oko.value.length() > 1000, 'oko znane przy budowie'); return zes; } }), '../../3d/miastoB/laguna.js': async () => ({ wczytajLagune: async () => lag }), '../../3d/miastoB/podlogi.js': async () => { throw new Error('zły plik'); }, '../../3d/miastoB/kolejka.js': async () => ({}) };
  await modulMiasta.start(E.ctx);
  assert.deepEqual(modulMiasta.czesci.map((q) => q.id), ['zestaw', 'laguna']); assert.deepEqual(modulMiasta.braki, ['podlogi', 'kolejka', 'hologramy', 'zielen', 'ruch']); assert.ok(E.bledy.length === 1 && /podłogi świetlne: zły plik/.test(E.bledy[0]));
  assert.ok(dane.uklad === U && dane.slonce.value === s && dane.ctx === E.ctx && dane.W === modulMiasta.W); assert.equal(E.ctx.miastoB, modulMiasta); assert.deepEqual(modulMiasta.ekrany, [{ id: 'kolo' }]); assert.deepEqual(E.kroki, [{ name: 'fala' }]);
  assert.equal(E.rozkazy[0][0], 'miastoB'); assert.ok(new LotMiasta(structuredClone(E.rozkazy[0][1])).U.s0 === U.s0);
  // grupa stoi w ramie miasta: punkt ramy po macierzach three wypada na ringu
  const G = modulMiasta.grupa, w = U.rama(9900, 1000, -300, {}), q = new THREE.Vector3(w.x, w.y, w.z).applyMatrix4(G.matrixWorld), r = U.naRing(9900, 1000, -300, {}); assert.equal(G.parent, E.grupa);
  assert.ok(Math.hypot(q.x - r.x - S.x, q.y - r.y - S.y, q.z - r.z) < 1e-3);
  // przed rozgrzewką części milczą, po niej każda dostaje klatkę
  const t = { cam: kamera(3000, -2160, 1500, 9000, -1000, 0) }; modulMiasta.poKamerze(E.ctx, t); assert.equal(lag.wywolania.length + zes.wywolania.length, 0);
  assert.equal(E.wpisy.length, 2); assert.ok(E.wpisy.every((p) => p.ortho === false && p.variant && p.objects().length === 1)); for (const p of E.wpisy) p.ok(true); await new Promise((ok) => setImmediate(ok));
  modulMiasta.poKamerze(E.ctx, t); const [gotowe, px, g, h] = zes.wywolania[0]; assert.ok(gotowe && Math.abs(px - 3000) < .01 && Math.abs(g + 2160) < .01 && Math.abs(h - 1500) < 1e-6);
  const W = modulMiasta.W; assert.ok(Math.abs(W.czas.value - .5) < 1e-6); assert.equal(W.noc.value, 0);
  // kierunki w ramie: Słońce i dziób kamery
  const naScene = (v) => new THREE.Vector3(...v).applyAxisAngle(new THREE.Vector3(0, 0, 1), U.kurs0); const L = naScene(W.slonce.value.toArray()), e = Math.atan2(3000, 2600); assert.ok(Math.abs(L.z - Math.sin(e)) < 1e-6 && Math.abs(Math.atan2(L.y, L.x) - Math.atan2(Math.sin(U.kat0 + 1.2), Math.cos(U.kat0 + 1.2))) < .01, 'Słońce miasta'); assert.ok(naScene(modulMiasta.widok.przod).distanceTo(new THREE.Vector3(...t.cam.przod)) < 1e-6);
  // 100 km dalej zwykła część znika, morze zostaje; za 335 km znika wszystko
  modulMiasta.poKamerze(E.ctx, { cam: kamera(-101000, -2160, 1500, 0, -2160, 0) }); assert.ok(!zes.siatki[0].visible && lag.siatki[0].visible && zes.wywolania.at(-1)[0] === false); const ile = zes.wywolania.length;
  modulMiasta.poKamerze(E.ctx, { cam: kamera(-101000, -2160, 1500, 0, -2160, 0) }); assert.equal(zes.wywolania.length, ile, 'schowana część nic nie liczy');
  modulMiasta.poKamerze(E.ctx, { cam: kamera(-400000, -2160, 1500, 0, -2160, 0) }); assert.ok(!G.visible); modulMiasta.poKamerze(E.ctx, t); assert.ok(G.visible && zes.siatki[0].visible);
  // kopie danych z karty odchodzą także wtedy, gdy miasto jest daleko: na zwykłym miejscu startu gra odśmiecałaby bez przerwy
  let oddane = 0; zes.zwolnij = () => { oddane++; return 7e6; }; for (let i = 0; i < 100; i++) modulMiasta.poKamerze(E.ctx, { cam: kamera(-400000, -2160, 1500, 0, -2160, 0) }); assert.ok(oddane === 1 && !G.visible); assert.equal(modulMiasta.hak(E.ctx).stan().zwolnioneMB, 7); modulMiasta.poKamerze(E.ctx, t);
  // błąd klatki wyłącza tylko tę część
  zes.klatka = () => { throw new Error('klatka'); }; modulMiasta.poKamerze(E.ctx, t); modulMiasta.poKamerze(E.ctx, t); assert.equal(E.bledy.length, 2); assert.ok(lag.siatki[0].visible);
  // noc: Słońce za planetą i noc na życzenie narzędzi
  const dzien = modulMiasta.kuSloncu; modulMiasta.kuSloncu = [-Math.cos(U.kat0), -Math.sin(U.kat0)]; modulMiasta.poKamerze(E.ctx, t); assert.equal(W.noc.value, 1); modulMiasta.kuSloncu = dzien;
  const H = modulMiasta.hak(E.ctx); H.noc(true); modulMiasta.poKamerze(E.ctx, t); assert.equal(W.noc.value, 1); H.noc(); modulMiasta.poKamerze(E.ctx, t); assert.equal(W.noc.value, 0);
  delete we.orbita.miastoB;
});

test('Rama w shaderze: szereg krzywizny zgadza się z procesorem na całym mieście', () => {
  const r = Math.fround(U.r), k = Math.fround(1 / U.r), f = Math.fround, w = {}; let zle = 0;
  // ten sam rachunek co `zagnij` w `ramaB.js`, na liczbach float32
  for (const x of [-900, 0, 9900, X0, 30000, 37700]) for (const g of [-440, 0, 5000, 11300]) {
    U.rama(x, g, 100, w); const X = f(x - X0), Y = f(-2160 - g), a = f(X * k), a2 = f(a * a), bok = f(f(Y * k) + 1);
    zle = Math.max(zle, Math.abs(f(f(X * bok) * f(1 - f(a2 / 6))) - w.x), Math.abs(f(Y - f(f(f(f(X * a) * bok) * .5) * f(1 - f(a2 / 12)))) - w.y));
  }
  assert.ok(zle < .02 && r > 6e6, `błąd ${zle} m`);
});
