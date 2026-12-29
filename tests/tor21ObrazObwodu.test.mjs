// Obraz toru z rozjazdami (src/3d/tor21) bez karty: pasy od planety, obwód wygięty na łuku, wielkie okręty na pasie powrotnym, światła ruchu, iglica,
// budżet i zero pipeline'ów w biegu. Bez rozjazdów zestaw nie ma ani jednej nowej części. Warsztat jak w `tor21Obraz.test.mjs`.
import './helpers/bezKarty.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { uniform } from 'three/tsl';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { S_OBWODU, STATKI_WIELKIE, Z_TORU, naObwodzie, utworzTrase21 } from '../src/game/tor21/trasa21.js';
import { wczytajZestaw21 } from '../src/3d/tor21/zestaw21.js';
import { wczytajTor21 } from '../src/3d/tor21/tor21.js';
import { POLA, TRYB } from '../src/3d/tor21/rozklad21.js';
import { DROGA_OBWODU } from '../src/3d/tor21/luk21.js';
import { WARIANT_INSTANCJI } from '../src/3d/rozgrzewka.js';
import { osiePozy } from '../src/gra/tor/kadrObwodu.js';

globalThis.self ??= globalThis;
globalThis.fetch = async (u) => { try { return new Response(readFileSync(u)); } catch { return new Response('', { status: 404 }); } };
const HALA = { dlugosc: 1, gruboscBramy: 1, odRingu: 0, polowaObrysu: 1 }, SLONCE = { x: 5.9e7, y: 2.4e7 }, plan = planOrbity21({ x: 3e6, y: -2e6, R: 6371000 }, { x: SLONCE.x + 3e6, y: SLONCE.y + 2e6 }, HALA), S = plan.srodek, K = plan.orbita.krok;
async function tor(rozjazdy) {
  const trasa = utworzTrase21(plan.orbita, { rozjazdy }), kat = plan.orbita.kat - .18, e = .857, slonce = uniform(new T.Vector3(1, 0, 0)); slonce.value.set(Math.cos(kat + 1.1) * Math.cos(e), Math.sin(kat + 1.1) * Math.cos(e), Math.sin(e));
  const Z = await wczytajZestaw21({ obwod: rozjazdy }); return { Z, trasa, t: await wczytajTor21({ trasa, uklad: { srodekRingu: S, poczatek: { x: S.x + 9e5, y: S.y - 7e5 } }, slonce, tarcza: { x: SLONCE.x + 3e6, y: SLONCE.y + 2e6 }, zestaw: Z }) };
}
const { t, trasa, Z } = await tor(true), O = trasa.obwod, L = t.rozklad.L, LUK = t.rozklad.LUK;
/** Kadr gry za platformą w `s`, na obwodzie w ramie położonego toru. */
function kadr(s, { v = 0, czas = 20, obrot = 0 } = {}) {
  const g = trasa.poza(s, 0, 0, {}), o = trasa.poza(Math.max(naObwodzie(s) ? S_OBWODU : 0, s - 3235), 0, 620, {}), F = [0, 0, 0], L_ = [0, 0, 0], G = [0, 0, 0]; osiePozy(o, F, L_, G); const c = Math.cos(obrot), q = Math.sin(obrot), przod = F.map((f, i) => (f * c + L_[i] * q) * .985 - G[i] * .17);
  t.gracz(s, 1, g, true, v); t.pojazdy(czas); const oko = { x: o.x + S.x, y: o.y + S.y, z: o.z }; t.pozycja(oko, czas, true, { przod, fov: 50, aspect: 16 / 9, wiersze: 1080 }); return oko;
}
const przejazd = function* (krok = 1) { for (let n = trasa.start; n * K < trasa.sRozjazdu; n += krok) yield n * K; for (let u = 0; u < O.koniec; u += krok * K) yield S_OBWODU + u; };

test('zestaw: nowe pasy stoją na całej przerwie, obwód ma komplet przęseł, a bez rozjazdów nie ma ani jednej nowej części', async () => {
  const P = Z.opis.przesla; for (let n = 162; n < 856; n++) assert.ok(P[n].includes('szyny-powrot'), `przęsło ${n}`); assert.ok(P[161].includes('szyny-powrot-brama') && P[856].includes('szyny-powrot-klif') && [159, 160, 857, 858].every((n) => !P[n].some((id) => id.startsWith('szyny-powrot'))), 'szyny kończą się na kurtynach portali');
  assert.ok([752, 766, 780].every((n) => P[n].includes('znak-zapowiedz')) && P[792].includes('znak-ostatnia'), 'bramownice przed zwrotnicą');
  assert.ok(P[300].some((id) => id.startsWith('powrot-')), 'pasy ma co nieść'); assert.equal(LUK.elementy.filter((e) => !e.czesci.length).length, 0); assert.ok(LUK.elementy.filter((e) => e.czesci.length > 1).length > 250, 'łuk ma konstrukcję');
  for (const [id, c] of Object.entries(Z.opis.czesci)) if (c.obwod) for (const p of c.poziomy) assert.ok(p.trojkaty > 0 && p.trojkaty < 60000, `${id}: ${p.trojkaty}`);
  for (const n of STATKI_WIELKIE) assert.ok(Z.czesci.has('statek-' + n) && Z.czesci.has(`platforma-${n}-pod-prad`), n);
  const q = await wczytajZestaw21({ obwod: false }); for (const id of q.czesci.keys()) assert.ok(!Z.opis.czesci[id]?.obwod && !STATKI_WIELKIE.some((n) => id === 'statek-' + n), id);
});

test('budżet: na całym obwodzie i na trasie z nowymi pasami żadna lista się nie przepełnia', () => {
  let tr = 0, gdzie = 0, rys = 0; for (const s of przejazd(1.5)) for (const obrot of Math.round(s / K) % 30 ? [0] : [0, Math.PI, 1.2]) { kadr(s, { obrot, czas: s / 60000 }); assert.equal(t.stan.brak, 0, `brak miejsca przy ${s}`); if (t.stan.trojkaty > tr) { tr = t.stan.trojkaty; gdzie = s; } if (trasa.sRingu(s) > 200 * K) rys = Math.max(rys, t.stan.rysunki); }
  assert.ok(tr < 3.3e6, `najwięcej trójkątów ${tr} przy ${gdzie}`); assert.ok(rys <= 72, `rysunki ${rys}`);
});

test('ruch: z kadru gry widać statki na każdym pasie, wielkie okręty z naprzeciwka i światła, a przed graczem pas się opróżnia', () => {
  const pasy = new Set(); let ile = 0, n = 0, lamp = 0, naj = 0; for (let i = 0; i < 40; i++) { kadr((300 + i * 4) * K, { czas: 100 + i * 1.7, v: 60000 }); for (const p of t.rozklad.pojazdy.slice(0, t.rozklad.ilePojazdow())) if (p.widac) pasy.add(p.pas.nazwa); ile += t.stan.pojazdy; lamp += t.rozklad.LAMPY.ile; naj = Math.max(naj, t.rozklad.LAMPY.ile); n++; }
  assert.deepEqual([...pasy].sort(), ['dolny', 'maly', 'powrotny', 'wewnetrzny', 'zewnetrzny']); assert.ok(ile / n > 36, `średnio ${ile / n} statków w kadrze`); assert.ok(lamp / n > 50 && naj < 900, `średnio ${lamp / n}, najwięcej ${naj} lamp`);
  let naPasie = 0, blisko = 0; for (let i = 0; i < 60; i++) { const s = (420 + i) * K; kadr(s, { czas: 300 + i * .37, v: 60000 }); for (const p of t.rozklad.pojazdy.slice(0, t.rozklad.ilePojazdow())) if (Math.abs(p.y) < 700) { naPasie++; if (p.s - s < 14000 && p.s - s > -8000) blisko++; } } assert.ok(naPasie > 40 && blisko === 0, `na pasie gracza ${naPasie}, za blisko ${blisko}`);
  // gracz na obwodzie: cała droga wielkim pasem jest pusta, od wjazdu aż po zjazd, także gdy stanie; za nim i po puszczeniu nikt nie wyskakuje w zasięgu wzroku
  let czas = 500, widac = 0; const st = { s: S_OBWODU + 200000, v: 36000 }, wielkie = () => t.rozklad.pojazdy.slice(0, t.rozklad.ilePojazdow()).filter((p) => p.pas.wielki);
  for (let i = 0, postoj = 0; i < 4000; i++) {
    const stoi = st.s > S_OBWODU + O.uPowrotu + 300000 && postoj < 300; czas += .1; if (stoi) postoj++; else if (trasa.krok(st, .1)) break;
    kadr(st.s, { czas, v: stoi ? 0 : st.v }); const u = st.s - S_OBWODU, sG = u < O.uPowrotu ? O.sPowrotu + O.uPowrotu - u : O.naRing(u); if (u > 300000) for (const p of wielkie()) assert.ok(p.s > sG + 140000, `wielki okręt ${(p.s - sG) / 1000 | 0} km od gracza przy ${u / 1000 | 0} km`); widac++;
  }
  assert.ok(widac > 200); for (let i = 0; i < 20; i++) { czas += .1; t.gracz(null); t.pojazdy(czas); t.pozycja({ x: trasa.poza(trasa.sA + 9000, 0, 3600, {}).x + S.x, y: trasa.poza(trasa.sA + 9000, 0, 3600, {}).y + S.y, z: 0 }, czas, true, null); assert.equal(wielkie().filter((p) => p.s < trasa.sA + 100000).length, 0, 'po puszczeniu nikt nie wyskakuje'); }
  kadr(trasa.sStart, { czas: czas + 1 }); kadr(400 * K, { czas: czas + 2 }); assert.ok(wielkie().length > 3, 'od nowa na starcie pas znów jest pełny');
});

test('obwód: przęsła, platforma i fala światła jadą w tej samej mierze drogi, liczby na karcie są małe', () => {
  const u = 160000; kadr(S_OBWODU + u, { v: 36000 }); const szyna = [L.pelne.get('wiraz-szyna'), L.pelneP.get('wiraz-szyna')].flatMap((l) => Array.from({ length: l.ile }, (_, i) => l.d.subarray(i * POLA, i * POLA + POLA)));
  assert.ok(szyna.length > 8 && szyna.every((d) => d[13] >= TRYB.wiraz && Math.abs(d[4] - DROGA_OBWODU) < 9e5 && Math.hypot(d[0], d[1]) < 3e5), 'wygięte przęsła'); assert.ok(Math.abs(t.uniformy.gracz.value.x - DROGA_OBWODU) <= K && t.uniformy.gracz.value.y === 1);
  const pl = [L.pelne.get('platforma-atlas'), L.pelneP.get('platforma-atlas')].find((l) => l.ile); assert.ok(pl && pl.d[13] === TRYB.wiraz, 'platforma leży na burcie'); assert.ok(Math.abs(LUK.bufor[0] - Math.PI / 2) < .01, `przechył platformy ${LUK.bufor[0]}`);
  const fala = Array.from({ length: L.swiatlo.ile }, (_, i) => L.swiatlo.d.subarray(i * POLA, i * POLA + POLA)).filter((d) => d[13] >= TRYB.wiraz); assert.ok(fala.length >= 4 && fala.every((d) => Math.abs(d[5]) < 9000), 'cewki świecą pod okrętem');
  // na pasie powrotnym świeci szyna przęseł ringu
  kadr(S_OBWODU + O.uPowrotu + 200000, { v: 60000 }); assert.ok(Array.from({ length: L.swiatlo.ile }, (_, i) => L.swiatlo.d.subarray(i * POLA, i * POLA + POLA)).some((d) => d[13] === 0 && d[15] === 0 && d[14] === 0 && Math.abs(d[5]) < 3000));
});

test('światła prowadzące: wybrany kierunek świeci mocno, drugi słabo, zapalają się przed zwrotnicą, a na końcu obwodu prowadzą do miasta A', () => {
  const moc = (s) => { kadr(s, { czas: 700 }); const w = { bursztyn: 0, turkus: 0, ile: 0 }, A = t.rozklad.LAMPY; for (let i = 0; i < A.ile; i++) { const d = A.d.subarray(i * 8, i * 8 + 8); if (d[3] !== 24) continue; w.ile++; assert.ok(d.every(Number.isFinite) && Math.hypot(d[0], d[1]) < 5e5); if (d[4] > .5) w.bursztyn = Math.max(w.bursztyn, d[7]); else w.turkus = Math.max(w.turkus, d[7]); } return w; };
  t.iglica(1); const a = moc(trasa.sRozjazdu - 150000); t.iglica(0); const b = moc(trasa.sRozjazdu - 150000); t.iglica(1); assert.ok(a.ile > 150 && a.bursztyn > .9 && a.turkus < .35, JSON.stringify(a)); assert.ok(b.turkus > .9 && b.bursztyn < .35, JSON.stringify(b));
  assert.equal(moc(trasa.sRozjazdu - 460000).ile, 0, 'daleko przed zwrotnicą ciemno'); assert.equal(moc(S_OBWODU + 200000).ile, 0, 'na łuku ciemno'); const z = moc(S_OBWODU + O.uZjazdu - 60000); assert.ok(z.turkus > .8 && z.bursztyn === 0, JSON.stringify(z));
});

test('iglica: opuszczona leży w szynie głównej, podniesiona prowadzi na obwód; zmiana idzie na kartę', () => {
  t.iglica(1); kadr(790 * K); const e = LUK.elementy[8], z1 = e.z; t.iglica(0); kadr(790 * K); assert.ok(z1 - e.z > 500 && Math.abs(e.z - Z_TORU) < 1e-6); t.iglica(1); kadr(790 * K); assert.ok(Math.abs(e.z - z1) < 1e-6); assert.ok(LUK.ileIglicy > 15 && LUK.ileIglicy < 24);
});

test('rozmycie ruchu: pudło platformy na łuku ma osie położonego toru', () => {
  kadr(S_OBWODU + 160000, { v: 36000 }); const w = []; t.bryly({ bryla: (x, y, z, M, hx, hy, hz, vx, vy, vz, ja) => w.push({ M: [...M], v: Math.hypot(vx, vy, vz), ja }) }, 36000); assert.ok(w[0].ja && Math.abs(w[0].v - 36000) < 1 && Math.abs(w[0].M[7]) > .98, JSON.stringify(w[0]));
});

test('klatka na obwodzie bez alokacji', async () => {
  let czas = 50; const s = S_OBWODU + 200000, oko = kadr(s, { v: 36000 }), cam = { przod: [0, 1, 0], fov: 50, aspect: 1.7, wiersze: 1080 }, g = trasa.poza(s, 0, 0, {}), klatka = () => { czas += 1 / 60; t.gracz(s, 1, g, true, 36000); t.pojazdy(czas); t.pozycja(oko, czas, true, cam); }; for (let i = 0; i < 300; i++) klatka();
  const b = await untilSteady(() => allocatedBytes(klatka, 200) / 200, (x) => x < 1500, { warm: () => { for (let i = 0; i < 200; i++) klatka(); } }); assert.ok(b < 1500, `${b | 0} B na klatkę`);
});

test('karta: WGSL się buduje, limity buforów trzymają, żaden kadr trasy z obwodem nie tworzy pipeline’u po rozgrzewce', async () => {
  const A = atrapaGpu(), renderer = new T.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }); await renderer.init(); renderer.highPrecision = true; const potoki = []; for (const k of ['createRenderPipeline', 'createRenderPipelineAsync']) { const f = A.device[k]; A.device[k] = (d) => { potoki.push(d); return f(d); }; }
  for (const m of new Map(t.siatki.map((q) => [q.material, q])).values()) {
    const b = renderer.backend.createNodeBuilder(m, renderer); b.scene = new T.Scene(); b.camera = new T.PerspectiveCamera(); b.material = m.material; b.context.material = m.material; b.build(); const v = b.vertexShader, f = b.fragmentShader;
    for (const kod of [v, f]) { assert.ok(!/\bNaN\b|\bInfinity\b|undefined/.test(kod), m.material.name); assert.ok((kod.match(/var<uniform>/g) || []).length <= 12 && (kod.match(/var<storage/g) || []).length <= 8, m.material.name + ': bufory'); }
    if (m.material.name.startsWith('Tor TN /') && !/światła ruchu/.test(m.material.name)) assert.ok(/torWiraz/.test(v), m.material.name + ' umie się wygiąć');
  }
  const scena = new T.Scene(), grupa = new T.Group(), kam = new T.PerspectiveCamera(50, 16 / 9, 300, 1e7); grupa.position.set(S.x + 9e5, S.y - 7e5, 0); grupa.add(...t.siatki); scena.add(grupa); kam.up.set(0, 0, 1);
  for (const m of t.siatki) { m.visible = true; WARIANT_INSTANCJI.apply(m); } kam.position.set(S.x + 6e6, S.y, 0); kam.updateMatrixWorld(true); renderer.render(scena, kam); const po = potoki.length; assert.ok(po > 0 && po < 22, 'pipeline’y rozgrzewki ' + po);
  for (const s of [195 * K, 300 * K, 430 * K, 790 * K, S_OBWODU + 9000, S_OBWODU + 90000, S_OBWODU + 250000, S_OBWODU + 600000, S_OBWODU + O.uPowrotu + 90000, S_OBWODU + O.koniec - 20000]) { const o = kadr(s, { czas: s / 50000 }); kam.position.set(o.x, o.y, o.z); kam.updateMatrixWorld(true); grupa.updateMatrixWorld(true); renderer.render(scena, kam); }
  assert.equal(potoki.length, po, 'pipeline w biegu'); assert.deepEqual(A.zle, []);
});
