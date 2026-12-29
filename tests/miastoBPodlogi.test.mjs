// Podłogi świetlne Palma Nova bez karty: barwa z prawdziwego WGSL (przełożonego na JS) wobec `swiatla.py` projektu w losowych punktach
// wszystkich jedenastu podłóg, jeden zegar 2 s, obrys siatki, granice świecenia i materiał w limitach karty.
import './helpers/bezKarty.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { Fn, uniform, varyingProperty, vec4 } from 'three/tsl';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { tlumaczRysunek } from './helpers/wgslPiksel.mjs';
import { OBRAZOW, barwaPodlogi, danePodlog, materialPodlog, wezlyPodlog, wczytajPodlogi } from '../src/3d/miastoB/podlogi.js';
import { daneMorza } from '../src/3d/miastoB/laguna.js';
import { X0, utworzUkladB } from '../src/game/miastoB/uklad.js';
import { utworzRameB } from '../src/3d/miastoB/ramaB.js';
import { rozpakuj } from '../src/gra/miastoB/stanMiasta.js';

globalThis.fetch = async (u) => { try { return new Response(readFileSync(u)); } catch { return new Response('', { status: 404 }); } };
const plik = (n) => readFileSync(new URL('../assets/terra-nova/miasto-b/' + n, import.meta.url)), PROBKI = JSON.parse(readFileSync(new URL('./helpers/miastoBPodlogi.json', import.meta.url)));
const { D } = await daneMorza(), P = D.podlogi, dane = danePodlog(P, X0), U = wezlyPodlog(dane, D.opis.stale.zapad, X0);
const uklad = utworzUkladB({ orbita: { r: 6025000, kat: 0, krok: 1892, obwod: 2 * Math.PI * 6025000, liczba: 20009 }, dane: JSON.parse(plik('uklad.json')), mapy: await rozpakuj(plik('uklad-mapy.bin')) }), W = utworzRameB(uklad);
const A = atrapaGpu(), renderer = new T.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }); await renderer.init();
const zbuduj = (mesh) => { const b = renderer.backend.createNodeBuilder(mesh, renderer); b.scene = new T.Scene(); b.camera = new T.PerspectiveCamera(); b.material = mesh.material; b.context.material = mesh.material; b.build(); return b; };

/** Funkcja (x, g, nr, w, t) → [r, g, b] z WGSL materiału gry. */
function barwaZWgsl() {
  const t = uniform(0).setName('probaCzas'), v = varyingProperty('vec4', 'vProba'), m = new T.MeshBasicNodeMaterial(); m.positionNode = Fn(() => { v.assign(vec4(0)); return vec4(0).xyz; })(); m.colorNode = Fn(() => vec4(barwaPodlogi(U, v.z, v.xy, t, v.w).barwa, 1))();
  const kod = zbuduj(new T.Mesh(new T.PlaneGeometry(), m)).fragmentShader, F = tlumaczRysunek(kod), I = new Float64Array(F.rozmiarWe), wy = new Float64Array(F.rozmiarWy), O = { g: new Float64Array(4), uniformy: new Proxy({}, { get: (_, n) => (n === 'probaCzas' ? O.t : 1) }), bufory: {}, tekstury: {}, t: 0 };
  const plasko = (a) => Float32Array.from(a.flatMap((q) => [q.x, q.y, q.z, q.w])); for (const [n, a] of Object.entries({ A: dane.A, B: dane.B, C: dane.C, D: dane.D, E: dane.E })) O.bufory['mbPodloga' + n] = plasko(a); O.bufory.mbPodlogaPola = dane.pola;
  const od = F.wejscia.find((q) => q.nazwa === 'vProba').od; return (x, g, nr, w, czas) => { O.t = czas; I[od] = Math.fround(x - X0); I[od + 1] = Math.fround(g); I[od + 2] = nr; I[od + 3] = w; F.f(I, O, wy, null); return [wy[0], wy[1], wy[2]]; };
}
const barwa = barwaZWgsl();

test('barwa podłóg jest ta sama co w projekcie: jedenaście podłóg, cztery chwile, losowe punkty', () => {
  let wszystkich = 0; const obrazy = new Set();
  for (const p of PROBKI) {
    dane.ustawTakt(Math.floor(p.t / 2)); obrazy.add(P[p.podloga].obraz); let zle = 0, suma = 0;
    p.x.forEach((x, i) => { const c = barwa(x, p.g[i], p.podloga, .001, p.t), b = Math.max(...c.map((v, k) => Math.abs(v - p.rgb[i][k]))); assert.ok(c.every(Number.isFinite), `${P[p.podloga].id} t ${p.t}: ${c}`); suma += Math.min(b, 1); if (b > .02) zle++; wszystkich++; });
    // punkt może wypaść o milimetr od granicy wzoru, gdzie obraz skacze; poza tym zgodność jest pełna
    assert.ok(zle <= Math.max(1, p.x.length * .05), `${P[p.podloga].id}, t = ${p.t}: ${zle} z ${p.x.length} punktów inaczej niż w projekcie (średnio ${(suma / p.x.length).toFixed(4)})`);
  }
  assert.equal(obrazy.size, OBRAZOW); assert.ok(wszystkich > 1500);
});

test('jeden zegar: pola błyskają w takcie 2 s, błysk gaśnie, zanim zapali się następny, a hotele tylko oddychają', () => {
  const ile = (t) => { dane.ustawTakt(t); return P.map((q) => { let n = 0; for (let i = 0; i < q.pola; i++) n += dane.pola[(q.od + i) * 4 + 2]; return n / q.pola; }); };
  for (const t of [0, 1, 17, 900]) ile(t).forEach((u, i) => { if (P[i].cicha) assert.equal(u, 0, P[i].id); else assert.ok(u > .005 && u < .16, `${P[i].id}, takt ${t}: błyska ${u}`); });
  assert.equal(dane.ustawTakt(900), false, 'ten sam takt niczego nie zapisuje');
  // następny takt przychodzi bez skoku: koniec jednego i początek drugiego dają to samo
  dane.ustawTakt(40); const a = P.map((q, nr) => barwa(q.rodzaj === 'luk' ? 9900 : (q.s[0] + (q.r1 ?? 700) * .8), q.rodzaj === 'luk' ? 3420 : q.s[1], nr, .001, 81.9999)); dane.ustawTakt(41); P.forEach((q, nr) => { const b = barwa(q.rodzaj === 'luk' ? 9900 : (q.s[0] + (q.r1 ?? 700) * .8), q.rodzaj === 'luk' ? 3420 : q.s[1], nr, .001, 82.0001); assert.ok(Math.max(...b.map((v, k) => Math.abs(v - a[nr][k]))) < .02, q.id); });
});

test('światło nie zalewa kadru: najjaśniej 2,4, w spoczynku ponad połowę skali świeci najwyżej trzy czwarte podłogi, z daleka średnia zostaje', () => {
  let ziarno = 7; const los = () => { ziarno = (ziarno * 16807) % 2147483647; return ziarno / 2147483647; };
  P.forEach((q, nr) => {
    const T_ = q.T, V = q.V; let jasnych = 0, n = 0; const blisko = [0, 0, 0], daleko = [0, 0, 0];
    for (let i = 0; i < 260; i++) {
      const k = Math.floor(los() * T_.length / 3) * 3, [a, b, c] = [T_[k] * 4, T_[k + 1] * 4, T_[k + 2] * 4]; let u = los(), v = los(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const x = V[a] + (V[b] - V[a]) * u + (V[c] - V[a]) * v, g = V[a + 1] + (V[b + 1] - V[a + 1]) * u + (V[c + 1] - V[a + 1]) * v;
      const s = barwa(x, g, nr, .01, 6.6), d = barwa(x, g, nr, 9, 6.6); n++; if (Math.max(...s) > .5) jasnych++; for (let z = 0; z < 3; z++) { assert.ok(s[z] >= 0 && s[z] <= 2.4001, `${q.id}: ${s}`); blisko[z] += s[z]; daleko[z] += d[z]; }
    }
    assert.ok(jasnych / n < .80, `${q.id}: jasne ${jasnych / n}`); const j = (c) => (c[0] + c[1] + c[2]) / n; assert.ok(Math.abs(j(blisko) - j(daleko)) < .16 * j(blisko) + .05, `${q.id}: średnia z bliska ${j(blisko).toFixed(3)}, z daleka ${j(daleko).toFixed(3)}`);
  });
});

test('siatka: tylko obrys, licem w górę, bez zdegenerowanych trójkątów, do 50 tys. razem; materiał i klatka', async () => {
  const O = await wczytajPodlogi({ uklad, W }), g = O.siatki[0].geometry, p = g.attributes.position.array, ix = g.index.array; assert.equal(O.siatki.length, 1); assert.ok(ix.length / 3 < 50000 && ix.length / 3 > 20000, String(ix.length / 3));
  for (let t = 0; t < ix.length; t += 3) { const [a, b, c] = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3], pole = ((p[b] - p[a]) * -(p[c + 1] - p[a + 1]) + (p[b + 1] - p[a + 1]) * (p[c] - p[a])) / 2; assert.ok(pole > .2, `trójkąt ${t / 3}: ${pole}`); }      // w ramie Y = −g
  const b = zbuduj(O.siatki[0]); for (const kod of [b.vertexShader, b.fragmentShader]) { assert.ok(!/\bNaN\b|\bInfinity\b|undefined/.test(kod)); assert.ok((kod.match(/var<uniform>/g) || []).length <= 12, 'bufory uniformów'); assert.ok((kod.match(/: texture_\w+</g) || []).length <= 16, 'tekstury'); } assert.ok(b.getAttributesArray().length <= 8);
  const oko = { x: -9000, y: 0, z: 1200, px: 9400, g: -2160, h: 1619 }, widok = { przod: [1, 0, 0], fov: 50, aspect: 1.78, wiersze: 1080, gotowe: false, noc: 0 }; O.klatka(oko, 3, widok); assert.equal(O.siatki[0].visible, false); widok.gotowe = true; O.klatka(oko, 5, widok); assert.ok(O.siatki[0].visible && O.stan.rysunki === 1);
  O.alarm(true); for (let i = 0; i < 200; i++) O.klatka(oko, 5 + i / 60, widok); assert.equal(O.stan.alarm, 1); O.dispose();
});
void materialPodlog;
