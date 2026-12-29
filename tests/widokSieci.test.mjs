// Widok sieci prądu i wody: odcięta część, kierunek fali, znaki, stan po pociągnięciu linii; materiały budują się w Node.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { lights } from 'three/tsl';
import { strefaMiasta, utworzMiasto, wykonaj } from '../src/game/cityBuilder/miastoBudowy.js';
import { budynkiPoziomu, utworzWzrost, zastosujZmiany } from '../src/game/cityBuilder/wzrostBudowy.js';
import { ZABUDOWA_DOMYSLNA } from '../src/game/cityBuilder/katalogBudowy.js';
import { krokGospodarki, utworzGospodarke } from '../src/game/cityBuilder/gospodarkaBudowy.js';
import { dopasujBudowle } from '../src/game/cityBuilder/budowleBudowy.js';
import { dopasujKoniec } from '../src/game/cityBuilder/polaczeniaBudowy.js';
import { geometriaTrasy, nitkaTrasy } from '../src/game/cityBuilder/trasaPolaczen.js';
import { widokSieci } from '../src/game/cityBuilder/widokSieci.js';
import { utworzSiec3D } from '../dema/budowa-miasta/siec3D.js';

/** Miasto z ulicą przy cytadeli i osobnym osiedlem 1500 m dalej. */
function scena() {
  const m = utworzMiasto({ ziarno: 417, zabudowa: ZABUDOWA_DOMYSLNA }), W = utworzWzrost({ cytadela: m.stan.cytadela, ziarno: 417 }), G = utworzGospodarke(), E = m.stan.wezly.find((q) => q.wylot === 'E');
  const rob = (p) => { const r = wykonaj(m, p); assert.ok(r.ok, r.blad); const { dodane, usuniete } = r.zmiany.strefy; zastosujZmiany(W, { usuniete, dodane: dodane.map((k) => { const q = strefaMiasta(m, k); return { klucz: k, typ: q.strefa.typ, budynki: budynkiPoziomu(m, k, 1).map((b) => ({ x: b.x, y: b.y, obrot: b.obrot, dl: b.dl, gl: b.gl, h: 20, rzad: b.rzad, klocek: b.klocek, b })), sufit: q.strefa.poziom, gotowa: true, z: null }; }) }); };
  const krok = (n = 3) => { for (let i = 0; i < n; i++) krokGospodarki(G, 1, m, W, [], null); };
  rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[E.x, E.y], [E.x + 900, E.y]] });
  rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[200, 1500], [1200, 1500]] });
  const q = dopasujBudowle(m.stan, 'przychodnia', 500, 1480); rob({ typ: 'budowla', rodzaj: 'przychodnia', x: q.x, y: q.y, obrot: q.obrot });
  return { m, G, E, rob, krok };
}
const daleko = (n) => n.p[0][1] > 1000 && !n.id;

test('odcięte osiedle jest czerwone, a po pociągnięciu linii dostaje prąd i falę od miasta', () => {
  const { m, G, E, rob, krok } = scena(); krok();
  let W = widokSieci(G, m.stan, 'prad'); const zPrzed = W.podpis;
  assert.ok(W.nitki.filter(daleko).length && W.nitki.filter(daleko).every((n) => n.stan === 'brak' && n.d0 === Infinity));
  assert.ok(W.nitki.some((n) => !daleko(n) && n.stan === 'jest' && Number.isFinite(n.d0)));
  assert.ok(W.znaki.some((z) => z.typ === 'zrodlo')); assert.equal(W.znaki.filter((z) => z.typ === 'brak').length, 1); assert.match(W.opis, /Budynki bez prądu: 1\./);
  const a = dopasujKoniec(m.stan, 700, E.y + 20), b = dopasujKoniec(m.stan, 700, 1480), p = [[b.x, b.y], [760, 800], [a.x, a.y]];
  rob({ typ: 'polaczenie', rodzaj: 'linia', p }); krok();
  W = widokSieci(G, m.stan, 'prad'); assert.notEqual(W.podpis, zPrzed);
  assert.ok(W.nitki.filter(daleko).every((n) => n.stan === 'jest' && Number.isFinite(n.d0)));
  const l = W.nitki.find((n) => n.id); assert.ok(l.stan === 'jest' && l.d0 > l.d1, 'trasa narysowana od osiedla, a fala idzie od miasta'); assert.match(W.opis, /Każdy budynek ma prąd/);
  assert.equal(widokSieci(G, m.stan, 'woda').nitki.filter((n) => n.id).length, 0, 'linia nie jest w widoku wody'); assert.ok(widokSieci(G, m.stan, 'woda').nitki.filter(daleko).every((n) => n.stan === 'brak'));
});

test('odnoga od linii: druga linia podpięta w połowie trasy też dostaje falę', () => {
  const { m, G, E, rob, krok } = scena(); rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[1900, 700], [1900, 1100]] });
  const a = dopasujKoniec(m.stan, 700, E.y + 20), b = dopasujKoniec(m.stan, 700, 1480); rob({ typ: 'polaczenie', rodzaj: 'linia', p: [[a.x, a.y], [700, 800], [b.x, b.y]] });
  const c = dopasujKoniec(m.stan, 706, 850, 'linia'), d = dopasujKoniec(m.stan, 1880, 900); assert.equal(c.typ, 'polaczenie');
  rob({ typ: 'polaczenie', rodzaj: 'linia', p: [[d.x, d.y], [c.x, c.y]] }); krok();
  const W = widokSieci(G, m.stan, 'prad'), n = W.nitki.filter((q) => q.p[0][0] === 1900 || q.p.at(-1)[0] === 1900); assert.ok(n.length && n.every((q) => q.stan === 'jest' && Number.isFinite(q.d0)), JSON.stringify(n));
  const o = W.nitki.filter((q) => q.id)[1]; assert.ok(Number.isFinite(o.d0) && o.d0 > o.d1);
});

test('zbędna linia nie jest czerwona, a urwana jest', () => {
  const { m, G, E, rob, krok } = scena(), a = dopasujKoniec(m.stan, 700, E.y + 20), b = dopasujKoniec(m.stan, 700, 1480); rob({ typ: 'polaczenie', rodzaj: 'linia', p: [[a.x, a.y], [760, 800], [b.x, b.y]] });
  rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[E.x + 900, E.y], [1200, 1500]] }); krok();
  let l = widokSieci(G, m.stan, 'prad').nitki.find((q) => q.id); assert.equal(l.stan, 'jest'); assert.equal(l.d0, l.d1, 'nic nie płynie, więc fala stoi');
  rob({ typ: 'usun', x: 700, y: 1500 }); krok(); l = widokSieci(G, m.stan, 'prad').nitki.find((q) => q.id); assert.equal(l.stan, 'brak');
});

test('nitka połączenia idzie po przewodach bez przerw, także nad kablem w ziemi', () => {
  const p = [[0, 0], [900, 0]], g = geometriaTrasy({ id: 'a', rodzaj: 'linia', p }, { wys: () => 0, zajete: (x) => (x > 300 && x < 420 ? 'strefa' : '') }), N = nitkaTrasy(g, p, () => 0);
  assert.ok(g.odcinki.some((o) => o.pod)); assert.ok(N[0][3] < 1 && N.at(-1)[3] > 899);
  for (let i = 1; i < N.length; i++) assert.ok(N[i][3] - N[i - 1][3] < 45, `przerwa ${N[i - 1][3]}–${N[i][3]}`);
});

test('obraz: trzy materiały budują się, a przygaszenie nie rusza alfy celu', () => {
  const { m, G, krok } = scena(); krok();
  const O = utworzSiec3D(), r = new THREE.WebGPURenderer({ canvas: { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } } });
  r.hasFeature = () => false; const W = widokSieci(G, m.stan, 'prad'); assert.equal(O.ustaw(W), true); assert.equal(O.ustaw(W), false);
  O.pokaz('prad'); O.klatka(1, 0.1); assert.ok(O.grupa.visible); O.pokaz(null); O.klatka(2, 1); assert.equal(O.grupa.visible, false);
  for (const q of O.grupa.children) {
    for (const a of Object.values(q.geometry.attributes)) assert.ok(a.array.every(Number.isFinite));
    const w = r.backend.createNodeBuilder(q, r); w.material = w.context.material = q.material; w.scene = new THREE.Scene(); w.camera = new THREE.PerspectiveCamera(); w.lightsNode = lights([]); w.build();
    assert.doesNotMatch(w.vertexShader + w.fragmentShader, /\bNaN\b|undefined/); assert.equal(q.material.blendDstAlpha, THREE.OneFactor); assert.equal(q.material.depthTest, false);
  }
});
