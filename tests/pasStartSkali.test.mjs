// Start pasa przy skali układu ×10 (decyzja użytkownika 2026-12-14): kopia pola przejmuje szczyty pól z pola gry
// (bez drugiego wspinania po szumie) bit w bit; okna cienia pól odłożone do tła dają te same liczby co liczone od razu,
// pętla w budżecie robi co najmniej jeden kawałek przy zegarze, który już minął.
import test from 'node:test';
import assert from 'node:assert/strict';
import { zbudujUklad, ZIARNO_STARTU } from '../src/gra/mapaUkladu.js';
import { createBeltWorld } from '../src/game/beltWorld.js';
import { AsteroidBeltField } from '../src/game/asteroidBeltField.js';
import { FieldSunOcclusion } from '../src/game/asteroidFieldLight.js';

const uklad = zbudujUklad(ZIARNO_STARTU);
const swiat = () => createBeltWorld({ planets: uklad.planets, sun: uklad.SUN, auToWorld: uklad.auInWorldUnits });

test('szczyty pól: kopia pola przejmuje położenia z pola gry — ten sam wynik co własne liczenie', () => {
  const bw = swiat();
  bw.familyPeaks();
  const kopia = bw.createFieldReplica();
  assert.ok(kopia._famPeaks, 'kopia ma szczyty z operacji');
  const wlasne = new AsteroidBeltField(bw.fieldArgs).familyPeaks();
  assert.ok(wlasne.length > 10);
  assert.deepEqual(kopia._famPeaks, wlasne);
  // operacja niesie położenia, nie null (kopie nie liczą drugi raz)
  const op = bw._fieldOps.find((e) => e[0] === 'peaks');
  assert.ok(op[1] instanceof Float64Array && op[1].length === wlasne.length * 2);
});

test('cień pól: okna odłożone do tła = liczone od razu; budżet — co najmniej kawałek na wywołanie', async () => {
  const bw = swiat();
  const cfg = { dTheta: 1 / 40, sectorColumns: 8 };            // rzadka siatka — test w ułamku sekundy
  const od = new FieldSunOcclusion(bw.field, cfg);
  const odl = new FieldSunOcclusion(bw.field, cfg);
  assert.ok(od.windows.length >= 2, 'pas główny i Kuiper w osobnych oknach');
  await od.precomputeAll();
  await odl.precomputeAll({ odlozOknaOd: 1 });
  assert.equal(odl.deferredPending, true);
  const w1 = odl.windows[1];
  // przed dokończeniem: okno Kuipera jasne (T = 1), pas główny już jak w pełnym
  const s0 = odl._sectors.get(0).data, p0 = od._sectors.get(0).data;
  assert.equal(s0[w1.row0 + 3], 1);
  assert.equal(s0[5], p0[5]);
  // zegar, który już minął budżet: każde wywołanie i tak robi jeden kawałek (128 wierszy)
  let t = 0;
  const zegar = () => (t += 1000);
  const n0 = odl.stats.deferredSamples;
  assert.equal(odl.krokOdlozonych(1, zegar), false);
  assert.equal(odl.stats.deferredSamples - n0, Math.min(128, w1.rows));
  let k = 0;
  while (!odl.krokOdlozonych(1, zegar)) if (++k > 1e6) throw new Error('nie kończy');
  assert.equal(odl.deferredPending, false);
  let maxRoz = 0;
  for (const [i, s] of od._sectors) {
    const a = s.data, b = odl._sectors.get(i).data;
    for (let j = 0; j < a.length; j++) maxRoz = Math.max(maxRoz, Math.abs(a[j] - b[j]));
  }
  assert.ok(maxRoz < 1e-6, `różnica ${maxRoz}`);
  assert.equal(odl.krokOdlozonych(1, zegar), true, 'po końcu — nic nie robi');
});

test('nowa gra: start świata odkłada okna cienia, klatka je dokańcza w budżecie', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/gra/swiat.js', import.meta.url), 'utf8');
  assert.match(src, /precompute\(\(\) => \{\}, \{ odlozOknaOd: 1 \}\)/);
  assert.match(src, /dokonczCien\(BUDZET_CIENIA_MS\)/);
});
