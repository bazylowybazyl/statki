// Klej strony reflektorów nowej gry (src/gra/reflektory/modul.js) na prawdziwej scenie rdzenia i prawdziwej kamerze gry: kursor →
// kąt lampy → stożek w siatce świateł trafia w miejsce pod kursorem; zasilanie i dok gaszą światła.
// node --test tests/reflektoryGra.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { scenaAi, saDaneOkretow } from './helpers/aiScena.mjs';

globalThis.window = globalThis.window || {};
globalThis.document = globalThis.document ?? { createElement: () => ({ width: 0, height: 0, getContext: () => null }) };

test('kursor prowadzi reflektor dziobowy, para i lampy idą z prawdziwych póz płyt', { skip: !saDaneOkretow }, async () => {
  const THREE = await import('three/webgpu');
  const { Core3D } = await import('../src/3d/core3d.js');
  const { LightGrid, LIGHT_FLOATS } = await import('../src/3d/fx/lightGrid.js');
  const { modulReflektorow } = await import('../src/gra/reflektory/modul.js');
  const { DZIOBOWY } = await import('../src/3d/snopy/reflektoryOkretow.js');
  const { ZasilanieObrazu } = await import('../src/3d/okretySzkielet/zasilanie.js');
  const { utworzKamere, krokKamery, rzutNaEkran } = await import('../src/gra/kamera.js');
  const { utworzUklad } = await import('../src/gra/uklad.js');
  const { AKCJE_GRY, akcjaZbocza, sciagaKlawiszy } = await import('../src/gra/akcje.js');
  const { createShipPower, POWER_OFF } = await import('../src/game/shipPower.js').then((m) => ({ createShipPower: m.createShipPower ?? (() => ({ state: m.POWER_ON, t: 0 })), POWER_OFF: m.POWER_OFF }));

  assert.equal(akcjaZbocza('Semicolon'), 'okret.reflektor');
  assert.equal(AKCJE_GRY.filter((a) => a.klawisze.includes('Semicolon')).length, 1, 'klawisz ; ma jedną akcję');
  assert.match(sciagaKlawiszy(), /; reflektor/);

  const fiz = await scenaAi('atlas', ['bellator']), u = utworzUklad(6e6, -5e6), W = 1600, H = 900, kam = utworzKamere(W, H);
  const obrazy = fiz.okrety.map((ok) => {
    const grupa = new THREE.Group(), r = ok.model.ramaM, R = r.R;
    grupa.matrixAutoUpdate = false;
    grupa.matrix.set(R[0], R[1], R[2], u.X + r.o[0], R[3], R[4], R[5], u.Y + r.o[1], R[6], R[7], R[8], r.o[2], 0, 0, 0, 1);
    grupa.updateMatrixWorld(true);
    const zasilanie = new ZasilanieObrazu(ok.d);
    zasilanie.ustaw(ok, 0);
    return { okret: ok, d: ok.d, partie: { poza: ok.stan.poza, lot: ok.stan.lot, grupa, zasilanie }, rama: { pos: r.o, R } };
  });
  const gracz = obrazy.find((o) => o.okret === fiz.gracz), grid = new LightGrid({ name: 'fxGrid' }), kamera = new THREE.PerspectiveCamera(40, W / H, 5, 2e5);
  const kroki = [];
  Core3D.isInitialized = true; Core3D.scene = new THREE.Scene(); Core3D.height = H;
  Core3D.fx = { grid, addStep: (s) => { kroki.push(s); return s; } }; Core3D.warmup = { add() {} };
  Core3D.getPassCamera = () => kamera; Core3D.frameNowMs = () => 0;
  const napisy = [], bledy = [];
  const ctx = { fiz, u, kam, S: { mysz: { x: W / 2, y: H / 2 } }, F: { naZmianeOkretow: [] }, stan: { ship: {} }, przelaczniki: null, komunikatWalki: (t) => napisy.push(t), zglos: (t) => bledy.push(t),
    okr3d: { obrazy, obrazGracza: () => gracz } };
  await modulReflektorow.start(ctx);
  assert.deepEqual(bledy, []);

  const p = gracz.rama.pos;
  krokKamery(kam, { dt: 0, u, poza: p, v: [0, 0] });
  const c = kam.cam;
  kamera.position.set(c.position.x, c.position.y, c.position.z); kamera.quaternion.set(c.quaternion.x, c.quaternion.y, c.quaternion.z, c.quaternion.w);
  kamera.updateMatrixWorld(true);
  const klatka = (n = 1) => {
    for (let i = 0; i < n; i++) modulReflektorow.przedRenderem(ctx, { dtK: 0.05 });
    grid.begin(u.X + p[0], u.Y + p[1]); kroki.find((k) => k.name === 'reflektory okrętów').lights({ grid });
    return Array.from({ length: grid.count }, (_, i) => grid.lights.slice(i * LIGHT_FLOATS, (i + 1) * LIGHT_FLOATS));
  };
  const cosD = Math.cos(DZIOBOWY.pol * Math.PI / 180), dziobowy = (L) => L.find((l) => Math.abs(l[11] - cosD) < 1e-6);
  assert.ok(klatka(80).filter((l) => l[11] > 0).length >= 3, 'para gracza i Bellator');
  assert.equal(dziobowy(klatka()), undefined, 'domyślnie wyłączony');
  assert.equal(modulReflektorow.akcja('okret.reflektor', ctx), true);
  // miejsce na wysokości okrętu, przed dziobem i w prawo (okręt patrzy na północ); kursor stoi na jego rzucie
  const cel = [p[0] + 900, p[1] + 2600, p[2]], e = rzutNaEkran(c, u.X + cel[0], u.Y + cel[1], cel[2]);
  ctx.S.mysz.x = e.x; ctx.S.mysz.y = e.y;
  const l = dziobowy(klatka(80));
  assert.ok(l, 'świeci');
  const k = [cel[0] - (l[0] + p[0]), cel[1] - (l[1] + p[1]), cel[2] - l[2]], dl = Math.hypot(...k), cos = (k[0] * l[8] + k[1] * l[9] + k[2] * l[10]) / dl;
  assert.ok(cos > Math.cos(0.6 * Math.PI / 180), `oś lampy mija cel o ${(Math.acos(Math.min(1, cos)) * 180 / Math.PI).toFixed(2)}°`);
  assert.equal(modulReflektorow.liniaHud(), 'reflektor dziobowy');
  // stały kąt narzędzi i powrót do kursora
  modulReflektorow.hak(ctx).kat(-30);
  const m = dziobowy(klatka(2)), R = gracz.rama.R;
  assert.ok(Math.abs(Math.atan2(-(m[8] * R[1] + m[9] * R[4] + m[10] * R[7]), m[8] * R[0] + m[9] * R[3] + m[10] * R[6]) * 180 / Math.PI - 30) < 0.5);
  modulReflektorow.hak(ctx).kat(null);
  // dok gasi światła gracza, zasilanie wyłącza lampę
  fiz.dokStan = { faza: 'stoi' };
  assert.equal(dziobowy(klatka(80)), undefined);
  fiz.dokStan = null;
  assert.ok(dziobowy(klatka(80)));
  fiz.gracz.shipPower = { ...(fiz.gracz.shipPower || createShipPower()), state: POWER_OFF, t: 0 };
  gracz.partie.zasilanie.ustaw(fiz.gracz, 0);
  assert.equal(dziobowy(klatka(2)), undefined);
  assert.equal(modulReflektorow.dziobowy, false);
  assert.deepEqual(napisy, ['REFLEKTOR DZIOBOWY: WŁ.']);
});
