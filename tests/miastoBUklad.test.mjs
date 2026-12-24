// Palma Nova: miejsce miasta na ringu, przeliczenia osi, poziom wody i grunt wobec projektu (próbki policzył `uklad_gry.py`), granica
// z dawnym miastem bez ciętych osiedli. Planeta 21 i ring dużej Ziemi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { describePlanet } from '../src/3d/planetGen/planetGenSpec.js';
import { rozwiniecie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { punktOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { PRZESLA_UJSCIA, PRZESLO_UJSCIA, X0, utworzUkladB } from '../src/game/miastoB/uklad.js';
import { utworzTrase21 } from '../src/game/tor21/trasa21.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { dodajPlanete } from '../src/gra/planeta21/modul.js';
import { rozpakuj } from '../src/gra/miastoB/stanMiasta.js';
import { wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';
import { daneMiasta } from './helpers/miastoB.mjs';

const mapa21 = () => { const m = zbudujUklad(undefined, { orbity: 10 }); dodajPlanete(m, describePlanet({ type: 'terran', seed: 21 }).rKm * 1000, 'ring'); return m; };
const PLANETY = [['Planeta 21', mapa21, -86], ['Ziemia', () => zbudujDuzyUklad(), 480]], D = daneMiasta();
const uklad = (mapa) => { const o = wejscieStoczni(mapa(), [], 'C').orbita; return { o, U: utworzUkladB({ orbita: o, ...D }) }; };

for (const [nazwa, mapa, przesuniecie] of PLANETY) test(`Palma Nova, ${nazwa}: miejsce na ringu, osie i granica z dawnym miastem`, () => {
  const { o, U } = uklad(mapa), w = {}, q = {}, r = {};
  assert.ok(Math.abs(U.przesuniecie - przesuniecie) < 1.5, `przesunięcie ${U.przesuniecie}`);
  assert.ok(Math.abs(U.s0 - utworzTrase21(o).sKorony - U.przesuniecie) < 1e-6, 'x = 0 leży przy Koronie, końcu rampy');
  assert.ok(Math.abs(U.droga(U.dane.zapadlisko.x) - (PRZESLO_UJSCIA + .5) * o.krok) < 1e-6, 'środek ujścia w połowie przęsła');
  // ujście wystaje z trzech przęseł o tyle samo z obu stron, czyli o tyle, ile oddają bastiony
  const Z = U.dane.zapadlisko, od = U.miejsce(PRZESLA_UJSCIA[0] * o.krok) - (Z.x - Z.a), po = Z.x + Z.a - U.miejsce(PRZESLA_UJSCIA[1] * o.krok);
  assert.ok(Math.abs(od - po) < 1e-6 && od > 455 && od < 470, `${od}`);
  for (const [x, g, h] of [[0, 0, 0], [X0, 0, 0], [37000, 11000, 300], [-900, -440, -2175], [9900, -2160, 419]]) {
    U.rama(x, g, h, w); U.zRamy(w.x, w.y, w.z, q);
    assert.ok(Math.abs(q.x - x) < 1e-5 && Math.abs(q.g - g) < 1e-5 && Math.abs(q.h - h) < 1e-9);
    // to samo miejsce co wzór ringu: kąt maleje z drogą, planeta po prawej
    const p = punktOrbity21({ x: 0, y: 0 }, o, U.droga(x), -2160 - g, -419 + h);
    U.naRing(x, g, h, r);
    assert.ok(Math.hypot(r.x - p.x, r.y - p.y) < 1e-4 && r.z === p.z && Math.abs(Math.sin(r.kurs - p.kurs)) < 1e-9);
    U.naPlan(p.x, p.y, p.z, q); assert.ok(Math.abs(q.x - x) < 1e-4 && Math.abs(q.g - g) < 1e-4);
    U.zRingu(p.x, p.y, p.z, q); assert.ok(Math.hypot(q.x - w.x, q.y - w.y) < 1e-4);
  }
  // zero ramy w grupie sceny
  U.wScenie({ x: 5e6, y: -3e6 }, { x: 4e6, y: -1e6 }); U.naRing(X0, -2160, 419, r); assert.ok(Math.hypot(U.zero.x - (r.x + 1e6), U.zero.y - (r.y - 2e6)) < 1e-4);
  // granica: osiedle jest albo całe w mieście, albo całe poza nim
  const G = U.granica, u = rozwiniecie21(o); let wewnatrz = 0;
  for (let k = Math.floor(U.s0 / u.okres) - 1; k < Math.floor(U.s0 / u.okres) + 3; k++) for (const [s, t, a, b] of D.osiedla.osiedla) {
    const x = U.miejsce(k * u.okres + s * u.skala); if (x + a < -5000 || x - a > 42000) continue;
    let tak = 0, nie = 0;
    for (let i = 0; i < 400; i++) { const f = Math.sqrt((i + .5) / 400) * .97, q = i * 2.399963, d = G.odleglosc(x + a * f * Math.cos(q), t + b * f * Math.sin(q)); if (d < -30) tak++; else if (d > 30) nie++; }
    assert.ok(!tak || !nie, `osiedle przy x ${x.toFixed(0)}, t ${t} przecięte: ${tak} / ${nie}`); wewnatrz += tak > 0;
  }
  assert.ok(wewnatrz >= 3, `osiedli w mieście ${wewnatrz}`);
  // na krańcach miasto kończy się tam, gdzie w projekcie, a środek jest cały nowy
  for (const x of [1000, 5000, 9900, 16000, 25000, 36000]) for (const t of [200, 2000, 6000, 8600]) assert.ok(G.usuwa(x, t, 0), `${x} ${t}`);
  for (const [x, t] of [[-2500, 3000], [39500, 3000], [18000, 13500], [5000, 17000]]) assert.ok(!G.usuwa(x, t, 0), `${x} ${t}`);
});

test('Palma Nova: poziom wody, brzeg i grunt w JS zgadzają się z projektem', async () => {
  const { U } = uklad(mapa21), { dane } = D; let zlyPoziom = 0, zlyBrzeg = 0, zlyGrunt = 0, przyBrzegu = 0;
  for (const [x, g, brzeg, grunt, kod] of dane.proby) {
    const c = kod & 15, spodziewany = c === 0 ? null : c === 10 ? dane.lustroDna : dane.woda + dane.palma.dh * (c - 1);
    if (U.woda.poziom(x, g) !== spodziewany) zlyPoziom++;
    if (U.promienZapadu(x, g) > 1.01 && Math.abs(brzeg) < 600) { przyBrzegu++; if (Math.abs(U.woda.brzeg(x, g) - brzeg) > 8) zlyBrzeg++; }
    if (Math.abs(U.grunt(x, g) - (c === 10 ? dane.lustroDna : grunt)) > 6) zlyGrunt++;
  }
  // raster ma oczko 20 m, więc rozjazd zostaje tylko przy samych progach palmy, murach i cyplach
  assert.ok(dane.proby.length >= 700 && przyBrzegu > 250);
  assert.ok(zlyPoziom <= 7, `poziom wody: ${zlyPoziom}`); assert.ok(zlyBrzeg <= przyBrzegu * .03, `brzeg: ${zlyBrzeg} z ${przyBrzegu}`); assert.ok(zlyGrunt <= 28, `grunt: ${zlyGrunt}`);
  // miejsca z kontraktu
  const P = dane.palma.srodek;
  assert.equal(U.woda.poziom(1500, 2700), 14); assert.equal(U.woda.poziom(28400, 3400), 14); assert.equal(U.woda.poziom(9900, -300), dane.lustroDna);
  assert.equal(U.woda.poziom(17650, 1400), null, 'w leju parku wody nie ma'); assert.equal(U.woda.poziom(9900, 5000) !== null, true); assert.equal(U.woda.poziom(-2300, 5000), null);
  const poziomy = new Set(); for (let i = 0; i < 40000; i++) { const h = U.woda.poziom(P[0] - 3000 + (i % 200) * 30, P[1] - 3000 + Math.floor(i / 200) * 30); if (h !== null) poziomy.add(h); }
  const lustra = [...poziomy].filter((h) => h > 0).sort((a, b) => a - b); assert.ok(lustra.length >= 8, `${lustra}`); lustra.forEach((h, i) => assert.equal(h, dane.woda + i * dane.palma.dh));      // morze i zatoki palmy co 80 m, bez przerw
  // Zapadlisko: trzy półki i dno, rów pod Kołem
  for (const [q, h] of [[.95, -560], [.75, -1100], [.6, -1640], [.3, dane.lustroDna]]) assert.equal(U.grunt(dane.zapadlisko.x + dane.zapadlisko.a * q, -700), h);
  const K = dane.kolo; assert.ok(U.woda.dnoZapadu(K.s[0], K.s[1]) <= K.h - K.r, 'dolny łuk Koła ma rów');
  // plik rozpakowany po drodze przez serwer i spakowany dają to samo
  const a = await rozpakuj(readFileSync(new URL('../assets/terra-nova/miasto-b/uklad-mapy.bin', import.meta.url))), b = await rozpakuj(gzipSync(Buffer.from(D.mapy)));
  assert.equal(Buffer.compare(Buffer.from(a), Buffer.from(b)), 0); assert.equal(Buffer.compare(Buffer.from(await rozpakuj(D.mapy)), Buffer.from(a)), 0);
});
