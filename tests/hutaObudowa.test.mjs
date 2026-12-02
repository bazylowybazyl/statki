// Huta — obudowa kotła (etap O1, same bryły pod `?obudowa=1|2`): geometria czysta (`kociol/obudowa.js`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHousing, outsideBy, sectionAt, POZIOMY, PROFILE, APOTEMA, WIERZCH } from '../dema/ring-dzielnice/huta/kociol/obudowa.js';
import { buildVesselExterior } from '../dema/ring-dzielnice/huta/kociol/bryla.js';
import { KOLEKTOR, KOTLY, ROZSTAW } from '../dema/ring-dzielnice/huta/kompleks/ukladBaterii.js';
import { SPUST } from '../dema/ring-dzielnice/huta/formowanie/geometria.js';

test('obudowa: bryła bez NaN, porty i szwy', () => {
  for (const szew of [{}, { z1: true }, { z0: true, z1: true }]) {
    const B = buildHousing({ szew });
    assert.ok(B.n > 1000 && B.n % 3 === 0);
    for (let i = 0; i < B.n * 3; i++) assert.ok(Number.isFinite(B.pos[i]) && Number.isFinite(B.nor[i]));
    assert.ok(B.info.skipped > 0, 'port zatoki taśmy wycina komórki');
    assert.equal(B.info.seamFaces, 5 * ((szew.z0 ? 1 : 0) + (szew.z1 ? 1 : 0)));
  }
  assert.ok(buildHousing({ suwnica: true }).n > buildHousing({}).n);
});

test('obudowa: apotema przy pokładzie hali = pół rozstawu (D-24), wierzch pod koroną', () => {
  assert.equal(APOTEMA * 2, ROZSTAW);
  assert.equal(PROFILE.wolna[0], APOTEMA);
  for (const p of Object.values(PROFILE)) {
    assert.equal(p.length, POZIOMY.length);
    assert.ok(p[p.length - 1] > WIERZCH.r, 'kołnierz kończy się za koroną');
  }
  // cokół na szwie: ściany ±z na 900 aż do wierzchu cokołu — sąsiednie przekroje się pokrywają
  const a = sectionAt(3, { z1: true }); const b = sectionAt(3, { z0: true });
  const top = a.filter(([, z]) => Math.abs(z - 900) < 1e-6).map(([x]) => x).sort((p, q) => p - q);
  const bot = b.filter(([, z]) => Math.abs(z + 900) < 1e-6).map(([x]) => x).sort((p, q) => p - q);
  assert.equal(top.length, 2);
  assert.deepEqual(top.map((v) => v.toFixed(6)), bot.map((v) => v.toFixed(6)));
});

test('obudowa: kolektor i rury gałęzi przy ścianie ku linii zostają na zewnątrz (zasada G)', () => {
  const dx = -KOTLY[1].dx; // kocioł cofnięty o 250 j. od początku ramki linii
  assert.ok(KOLEKTOR.x0 + dx - PROFILE.linia[0] >= 20, 'kolektor za ścianą ku linii');
  assert.ok(KOLEKTOR.x + dx - SPUST.rOut - PROFILE.linia[0] >= 20, 'rura boczna wzdłuż x kolektora za ścianą');
  // wylewka i struga daleko za ścianą
  assert.ok(SPUST.xBend + dx > PROFILE.linia[0] + 150);
  // punkt na osi rury bocznej w płaszczyźnie y rury, z wzdłuż kolektora — poza obudową każdego kotła
  for (let z = -1500; z <= 1500; z += 50) {
    for (const K of KOTLY) {
      const s = { z0: K.i > 0, z1: K.i < 2 };
      assert.ok(outsideBy(KOLEKTOR.x + dx - SPUST.rOut, z - K.dz, 1, s) > 0);
    }
  }
});

test('obudowa: kocioł bez obudowy ma geometrię bez zmian, z obudową — bez nóg', () => {
  const A = buildVesselExterior({ bayInlet: true });
  const B = buildVesselExterior({ bayInlet: true, bezNog: false });
  assert.equal(A.n, B.n);
  for (let i = 0; i < A.n * 3; i += 97) assert.equal(A.pos[i], B.pos[i]);
  assert.ok(buildVesselExterior({ bayInlet: true, bezNog: true }).n < A.n);
});
