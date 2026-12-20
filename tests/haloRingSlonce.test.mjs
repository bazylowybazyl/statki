// CPU. Ten sam punkt ringu ma pozostać w cieniu po zmianie elewacji oświetlenia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HaloRingGame } from '../src/3d/haloRing/haloRingGame.js';
import { createHaloRingLayout } from '../src/3d/haloRing/haloRingLayout.js';
import { createHaloUniforms } from '../src/3d/haloRing/haloRingUniforms.js';
import { SWIATLO_SLONCA, ustawElewacjeSwiatla } from '../src/data/kierunekSwiatlaSlonca.js';
import { cienCial3DWlaczony, ustawTrybCieniCial3D } from '../src/3d/sunShadowMask.js';
import { STAN_CIENIA, ustawCienCial } from '../src/3d/slonce/cienCial.js';

function ziemia() {
  const layout = createHaloRingLayout({ profile: 'earth', planetRadius: 37800, flightLevel: 0.5 });
  const uniforms = createHaloUniforms(layout);
  const ring = {
    uniforms, layout,
    setSun(az, el) {
      const c = Math.cos(el);
      uniforms.uSunDir.value.set(Math.cos(az)*c, Math.sin(az)*c, Math.sin(el));
    }
  };
  const e = { ring, place: { x: 6500000, y: 1200000, rot: Math.PI / 2 }, sunAz: NaN, sunEl: NaN };
  const sun = { x: 6500000, y: -2800000, r: 16000 };
  return { e, sun, uniforms };
}

test('elewacja zmienia normalne i cienie budynków, tarcza i cień Ziemi pozostają w płaszczyźnie', (t) => {
  const tryb = cienCial3DWlaczony(), cien = STAN_CIENIA.wlaczony, el = SWIATLO_SLONCA.elewacja;
  t.after(() => { ustawTrybCieniCial3D(tryb); ustawCienCial(cien); ustawElewacjeSwiatla(el); });
  const gra = HaloRingGame.prototype;
  ustawTrybCieniCial3D(true);
  ustawCienCial(true);
  const { e, sun, uniforms: u } = ziemia();
  for (const kat of ['49', '30', '0']) {
    const stopnie = ustawElewacjeSwiatla(kat);
    gra._applySun(e, sun);
    assert.ok(Math.abs(u.uSunDir.value.z - Math.sin(stopnie * Math.PI / 180)) < 1e-10);
    assert.deepEqual(u.uSunDisc.value.toArray(), [1, 0, 1/4000000, 1]);
    assert.equal(u.uNightAmbient.value, 0);
    assert.equal(u.uNightLights.value, 1);
    assert.equal(gra._daylight(e, -32000, 31000), 0);
    assert.equal(gra._daylight(e, 32000, 31000), 1);
  }
  ustawCienCial(false);
  sun.y -= 4000000;
  gra._applySun(e, sun);
  assert.equal(gra._daylight(e, -32000, 31000), 1);
  assert.equal(u.uSunAngular.value, Math.asin(16000 / 8000000));
  // Demo nawet w scenie 3D zachowuje profil ringu i stały kąt 49°.
  ustawTrybCieniCial3D(false);
  const demo = ziemia();
  gra._applySun(demo.e, demo.sun);
  assert.equal(demo.uniforms.uSunDisc.value.z, 0);
  assert.equal(demo.uniforms.uNightAmbient.value, 0.004);
  assert.equal(demo.e.sunEl, 49 * Math.PI / 180);
});
