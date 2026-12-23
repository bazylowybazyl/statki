// Efekt pędu na torze: stan (`src/gra/tor/pedToru.js`), kamera w skrajni razem z nim, migawka przeciw stroboskopowi i obraz bez karty.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { wymiaryStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { SKRAJNIA_TORU, utworzTrase21 } from '../src/game/tor21/trasa21.js';
import { utworzKamere, krokKamery } from '../src/gra/kamera.js';
import { KAMERA_TORU, kadrStartuToru, utworzKadrToru } from '../src/gra/tor/kadrToru.js';
import { PRZELACZNIK_PEDU, SILA_PEDU, krokPedu, migawkaToru, utworzPed } from '../src/gra/tor/pedToru.js';
import { SMUGI_PEDU, utworzPedObraz } from '../src/3d/tor21/pedObraz21.js';
import { WARIANT_INSTANCJI } from '../src/3d/rozgrzewka.js';

globalThis.self ??= globalThis;
const M = wymiaryStoczni(undefined, 'C'), S = { x: 0, y: 0 };
const o = planOrbity21({ R: 6371000, x: 0, y: 0 }, { x: 1.5e8, y: 9.5e6, R: 7e6 }, M).orbita, trasa = utworzTrase21(o, { start: 195 }), K = o.krok;

/** Przejazd: stan jak z migawki rdzenia, efekt co klatkę. `co(P, st, dt)`. */
function przejazd(fps, sila, co, hamujOd = Infinity) {
  const P = utworzPed(), st = { s: trasa.sStart, v: 0, a: 0, trzyma: true, hamuje: false }, dt = 1 / fps; P.sila = sila;
  for (let i = 0; i < 100 * fps; i++) {
    const v = st.v; let koniec = false;
    if (st.s > hamujOd) { st.hamuje = true; st.v = Math.max(0, v - (5000 + .17 * v) * dt); st.s += (v + st.v) / 2 * dt; koniec = st.v === 0; } else koniec = trasa.krok(st, dt);
    st.a = (st.v - v) / dt; krokPedu(P, st, trasa, dt); co(P, st, dt); if (koniec) break;
  }
  return P;
}

test('przełącznik: na żywo, domyślnie mocny, trzy siły', () => {
  assert.equal(PRZELACZNIK_PEDU.tryb, 'naZywo'); assert.equal(PRZELACZNIK_PEDU.domyslna, 'mocny');
  assert.deepEqual(PRZELACZNIK_PEDU.opcje.map((q) => SILA_PEDU[q.wartosc]), [0, .5, 1]);
});

test('ładowanie poprzedza każdy kop, kop ma szczyt, hamowanie jest jedno, a w tunelu zostaje cisza', () => {
  const wynik = {};
  for (const fps of [60, 144, 240]) {
    let naj = {}, przed = [], skok = 0, poprz = null; const W = wynik[fps] = {};
    const P = przejazd(fps, 1, (P, st) => {
      const n = st.s / K;
      for (const k of ['ped', 'ladunek', 'pchniecie', 'hamulec']) { assert.ok(P[k] >= 0 && P[k] <= 1); naj[k] = Math.max(naj[k] ?? 0, P[k]); if (poprz) skok = Math.max(skok, Math.abs(P[k] - poprz[k]) * fps); }
      if (n > 238.5 && n < 239 || n > 508 && n < 509) przed.push(P.ladunek);
      if (n > 690 && n < 691) W.szybko = [P.ped, P.kadr.fov, P.kadr.cofniecie];
      if (n > 870 && n < 990) { assert.ok(P.ped < .05 && P.ladunek < .01 && P.pchniecie < .01, `tunel ${n}`); if (n > 890) assert.ok(P.hamulec < .02 && Math.abs(P.kadr.fov) < .6 && Math.abs(P.kadr.cofniecie) < 20, `kadr w tunelu ${n}: ${P.kadr.fov}`); }
      poprz = { ped: P.ped, ladunek: P.ladunek, pchniecie: P.pchniecie, hamulec: P.hamulec };
    });
    assert.equal(P.kopy, 2); assert.ok(przed.length > 0 && przed.every((q) => q > .8), `ładunek przed kopem ${Math.min(...przed)}`);
    assert.ok(naj.ped > .99 && naj.pchniecie > .85 && naj.hamulec > .85, JSON.stringify(naj));
    assert.ok(skok < 16, `nic nie wyskakuje: ${skok} na sekundę`);
  }
  for (const f of [144, 240]) wynik[60].szybko.forEach((v, i) => assert.ok(Math.abs(v - wynik[f].szybko[i]) < Math.max(.02, Math.abs(v) * .03), `ten sam kadr przy ${f} kl./s`));
});

test('siła: wyłączony nie rusza kamery, umiarkowany rusza o połowę', () => {
  const m = {};
  for (const [n, s] of Object.entries(SILA_PEDU)) { m[n] = 0; przejazd(60, s, (P) => { m[n] = Math.max(m[n], Math.abs(P.kadr.fov), Math.abs(P.kadr.cofniecie), Math.abs(P.kadr.bok)); }); }
  assert.equal(m.wylaczony, 0); assert.ok(Math.abs(m.umiarkowany / m.mocny - .5) < 1e-6 && m.mocny > 500);
});

test('S w biegu: hamulec bez kopa i bez ładowania, po zatrzymaniu wszystko gaśnie', () => {
  const P = przejazd(60, 1, (P, st) => { if (st.hamuje && st.v < 50000) assert.ok(P.ladunek < .05); }, 700 * K);
  assert.ok(P.hamulec > 0); for (let i = 0; i < 240; i++) krokPedu(P, { trzyma: true, v: 0, a: 0, s: 800 * K }, trasa, 1 / 60);
  for (const k of ['ped', 'ladunek', 'pchniecie', 'hamulec']) assert.ok(P[k] < .01, k);
  const przed = JSON.stringify(P); krokPedu(P, null, trasa, 0); assert.equal(JSON.stringify(P), przed, 'w pauzie stoi');
});

test('migawka: przy 60 kl./s i 90 km/s obejmuje całe przęsło, przy 144–240 prawie się nie zmienia', () => {
  for (const v of [60000, 90000]) assert.ok(migawkaToru(v, 1 / 60, K, v / 120) * v / 120 > .99 * K, `${v}`);
  for (const f of [144, 240]) assert.ok(migawkaToru(90000, 1 / f, K, 750) < 1.4);
  assert.equal(migawkaToru(30000, 1 / 60, K, 250), 1); assert.equal(migawkaToru(90000, 1 / 60, K, 0), 1); assert.equal(migawkaToru(0, 1 / 60, K, 250), 1);
});

for (const [opis, fps, plyta] of [['60 kl./s', 60, { dl: 1704, nad: 0 }], ['240 kl./s', 240, { dl: 1704, nad: 0 }], ['jacht', 60, { dl: 444, nad: -320 }]]) test(`kamera z pędem, ${opis}: oko w skrajni, okręt w kadrze, kop widać`, () => {
  const Kd = utworzKadrToru(trasa, plyta), k = utworzKamere(1920, 1080), R = new Float64Array(9), p = {}, w = {}, we = { u: { X: 0, Y: 0 }, dt: 1 / fps, poza: [0, 0, 0], v: [0, 0], R };
  k.ring = { u: { srodekRingu: S, droga: { orbita: o } }, sila: 0, ciasno: 0, skret: 0, sciana: 0, strop: 0, kierunek: 0, axis: 0, az: 0, kat: 68, nad: 0, w: 0, log: 0, logH: 0, tor: Kd, pochyl: 0, start: null };
  k.zoom = k.zoomCel = 1080 / kadrStartuToru(plyta.dl); Kd.trzyma = true;
  let nad = [1e9, -1e9], bok = 0, fov = [90, 0], odl = [1e9, 0], skok = 0, poprz = null;
  Kd.ped = przejazdKamery((P, st) => {
    Kd.ped = P; trasa.poza(st.s, 0, plyta.nad, p); const c = Math.cos(p.kurs), s = Math.sin(p.kurs), ck = Math.cos(p.kat), sk = Math.sin(p.kat);
    R.set([c * ck, -s, -c * sk, s * ck, c, -s * sk, sk, 0, ck]); we.poza[0] = p.x; we.poza[1] = p.y; we.poza[2] = p.z; we.v[0] = st.v * c; we.v[1] = st.v * s;
    const cam = krokKamery(k, we), e = cam.position; if (!Kd.prowadzi || st.s < trasa.sStart + 3000) return;
    let so = (o.kat - Math.atan2(e.y, e.x)) * o.r; so += o.obwod * Math.round((st.s - so) / o.obwod); trasa.os(so, w);
    const h = (e.z - w.z) * Math.cos(w.kat), b = Math.hypot(e.x, e.y) - o.r, d = Math.hypot(e.x - p.x, e.y - p.y, e.z - p.z);
    nad = [Math.min(nad[0], h), Math.max(nad[1], h)]; bok = Math.max(bok, Math.abs(b)); fov = [Math.min(fov[0], cam.fov), Math.max(fov[1], cam.fov)]; odl = [Math.min(odl[0], d), Math.max(odl[1], d)];
    if (poprz !== null) skok = Math.max(skok, Math.abs(cam.fov - poprz) * fps); poprz = cam.fov;
    if (so > trasa.sB - 400 && so < trasa.sRampy + 9000) assert.ok(h < KAMERA_TORU.odkryty, `pod stropem ${h}`);
  }, fps);
  assert.ok(nad[1] < SKRAJNIA_TORU.gora - 15 && nad[0] > (plyta.nad ? -330 : 60) && bok < 90, `nad ${nad.map(Math.round)}, w bok ${bok.toFixed(0)}`);
  assert.ok(fov[1] > 60 && fov[1] < 72 && fov[0] > 43, `pole widzenia ${fov}`); assert.ok(skok < 45, `tempo pola widzenia ${skok}°/s`);
  if (!plyta.nad) assert.ok(odl[1] - odl[0] > 500, `oko od okrętu ${odl.map(Math.round)}`);
});
function przejazdKamery(co, fps) { return przejazd(fps, 1, co); }

test('obraz: WGSL smug w limitach, jeden rysunek, bez pipeline’u w biegu, pod dachem i bez pędu nic się nie rysuje', async () => {
  const A = atrapaGpu(), renderer = new T.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }); await renderer.init(); renderer.highPrecision = true;
  const O = utworzPedObraz({ r: o.r }), n = SMUGI_PEDU.ile.reduce((a, b) => a + b, 0);
  assert.equal(O.siatka.geometry.instanceCount, n); assert.ok(n < 2000);
  const P = utworzPed(), cam = { position: { x: 0, y: -3249, z: -3000 }, fov: 60 }, q = { x: 0, y: 0, z: -3600, kurs: Math.PI / 2 };
  O.klatka(q, P, 1, cam, 1080, true); assert.equal(O.siatka.visible, false); assert.equal(O.czynny, false);
  Object.assign(P, { ped: 1, v: 90000, kopWiek: .2, pchniecie: 1, bieg: 12345 });
  O.klatka(q, P, 1, cam, 1080, true); assert.ok(O.siatka.visible && O.czynny);
  const oko = O.uniformy.oko.value; assert.ok(Math.abs(oko.x + 3249) < 1e-6 && Math.abs(oko.y) < 1e-6 && oko.z === 600, 'oko w osiach toru');
  let ile = 0; const grid = { addWorld: (x, y, z, r, a, b, c) => { ile++; assert.ok([x, y, z, r, a, b, c].every(Number.isFinite) && r > 0 && Math.abs(x) < 5000 && Math.abs(y) < 5000); return 0; } };
  O.swiatla(grid); assert.ok(ile >= 5 && ile <= 12, `świateł ${ile}`);
  O.klatka(q, P, 0, cam, 1080, true); assert.ok(!O.siatka.visible && !O.czynny); ile = 0; O.swiatla(grid); assert.equal(ile, 0);
  O.klatka(q, P, 1, cam, 1080, false); assert.equal(O.siatka.visible, false, 'przed rozgrzewką');
  {
    WARIANT_INSTANCJI.apply(O.siatka); const b = renderer.backend.createNodeBuilder(O.siatka, renderer); b.scene = new T.Scene(); b.camera = new T.PerspectiveCamera(); b.material = O.siatka.material; b.context.material = O.siatka.material; b.build();
    assert.ok(!/\bNaN\b|\bInfinity\b|undefined/.test(b.vertexShader + b.fragmentShader)); assert.ok((b.vertexShader.match(/var<uniform>/g) || []).length <= 12);
  }
});
