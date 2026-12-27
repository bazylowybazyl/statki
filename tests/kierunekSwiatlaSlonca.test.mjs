// Słońce w nowej grze. Cel kamery ma wysokość okrętu, tarcza leży w z=0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import { przesuniecieSwiatla, swiatloKadru, RAMIE_SWIATLA, SWIATLO_SLONCA, ustawElewacjeSwiatla } from '../src/data/kierunekSwiatlaSlonca.js';
import { utworzRejestr } from '../src/gra/przelaczniki.js';
import { modulSwiatla } from '../src/gra/swiatlo/modul.js';
import { SWIATLO_KADLUBA } from '../src/3d/okretySzkielet/swiatloKadluba.js';

const blisko = (v, cel) => assert.ok(Math.abs(v - cel) < 1e-10, `${v} zamiast ${cel}`);
function stan(t) {
  const poprzedni = { ...SWIATLO_SLONCA }, k = SWIATLO_KADLUBA.kierunek3D.value;
  t.after(() => { Object.assign(SWIATLO_SLONCA, poprzedni); SWIATLO_KADLUBA.kierunek3D.value = k; });
  SWIATLO_SLONCA.przyCiele = 0;
  ustawElewacjeSwiatla('0');
}

test('F2 domyślnie świeci od tarczy. Przechył 30° wystawia na Słońce dno i zacienia pokład', async t => {
  stan(t);
  ustawElewacjeSwiatla('49');
  const r = utworzRejestr(), m = { ...modulSwiatla };
  await m.start({ przelaczniki: r, kule: [] });
  assert.equal(r.wartosc('swiatloSlonca'), '0');
  assert.equal(SWIATLO_KADLUBA.kierunek3D.value, 1);
  const N = new Vector3(0, -0.5, Math.sqrt(0.75));
  const padanie = () => N.dot(new Vector3(...swiatloKadru({ x: 65e6, y: -4e6 }, { x: 65e6, y: 1e6, cel: [65e6, -1e6, 0] })).normalize());
  blisko(padanie(), -0.5);
  r.ustaw('swiatloSlonca', '49');
  assert.equal(SWIATLO_KADLUBA.kierunek3D.value, 0);
  assert.ok(padanie() > 0.32);
  r.ustaw('swiatloSlonca', '30');
  blisko(padanie(), 0);
  r.ustaw('swiatloSlonca', '0');
  blisko(padanie(), -0.5);
  assert.equal(SWIATLO_KADLUBA.kierunek3D.value, 1);
});

test('światło z tarczy uwzględnia znak wysokości celu, także pionowo nad i pod Słońcem', t => {
  stan(t);
  const sun = { x: 6500000, y: -4300000 }, bufor = [NaN, NaN, NaN];
  for (const [x, y, z] of [[6e6, -3e6, 5e5], [6e6, -3e6, -5e5], [-80e6, 0, 0], [sun.x, sun.y, -1234], [sun.x, sun.y, 4567]]) {
    const cam = { x, y, cel: [x, -y, z], position: { x: 0, y: 0, z: 1e9 } };
    assert.equal(swiatloKadru(sun, cam, bufor), bufor);
    const L = new Vector3(...bufor);
    blisko(L.length(), RAMIE_SWIATLA);
    blisko(L.normalize().dot(new Vector3(sun.x-x, y-sun.y, -z).normalize()), 1);
  }
  assert.ok(przesuniecieSwiatla(0, 0).every(Number.isFinite));
});

test('przy gruncie przejście z uniesionego światła do prawdziwego kierunku jest ciągłe', t => {
  stan(t);
  ustawElewacjeSwiatla('30');
  for (const przyCiele of [0, 0.5, 0.99999, 1]) {
    const L = przesuniecieSwiatla(1, 0, [], przyCiele, -1);
    blisko(Math.atan2(L[2], L[0]), (30 - 75 * przyCiele) * Math.PI / 180);
  }
});
