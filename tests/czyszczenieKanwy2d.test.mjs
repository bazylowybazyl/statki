// Czyszczenie po 2D (docs/PLAN-czyszczenie-po-2d.md § B, 2026-12-03): rakieta Osa i resztki CanvasVFX z kanwy 2D do 3D,
// src/vfx/canvasParticleSystem.js usunięty. Pilnuje: brak modułu i odwołań w modułach renderu, lekka rakieta
// (`bulletRocket`) w danych broni, obraz — WeaponFx (bełt + ogon po drodze),
// trafienie bez receptury (mały wybuch jak dawniej), błyski i fale w świecie — rekord GLINT.
// node --test tests/czyszczenieKanwy2d.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { MASTER_WEAPONS } from '../src/data/weapons.js';
import { projectileFamilyFor } from '../src/3d/weapons/weaponFxTable.js';
import { bulletRocketConf } from '../src/3d/weapons/weaponFx.js';
import { BULLET_ROCKET, glintFx } from '../src/3d/weapons/recipes.js';
import { PSTYLE } from '../src/3d/weapons/projectiles.js';
import { K } from '../src/3d/weapons/gpuFx.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
// kod bez komentarzy (komentarze mogą wspominać dawną kanwę)
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

// Atrapa puli paczek gpuFx: zapis rodzaju i liczby paczek, łańcuch budowniczego bez skutków.
function fakePool(log, name) {
  const b = new Proxy({}, { get: (t, k) => (k === 'emit' ? () => { log.push(name); } : () => b) });
  return { begin(kind) { log.push(`${name}:${kind}`); return b; } };
}

test('canvasParticleSystem.js usunięty; moduły renderu i bronie bez CanvasVFX i forceCanvas', () => {
  assert.equal(existsSync(new URL('../src/vfx/canvasParticleSystem.js', import.meta.url)), false);
  for (const p of ['src/3d/weapons/weaponFx.js', 'src/render/snapshotPack.js', 'src/render/render.worker.js', 'src/ui/devTools.js']) {
    assert.doesNotMatch(code(read(p)), /forceCanvas|CanvasVFX|FORCE_CANVAS/, p);
  }
  for (const [id, w] of Object.entries(MASTER_WEAPONS)) assert.equal('forceCanvas' in w, false, id);
});

test('Osa: lekka rakieta (`bulletRocket`) w danych broni', () => {
  const osa = MASTER_WEAPONS.osa_micro_missile;
  assert.equal(osa.bulletRocket, true);
  assert.equal(osa.category, 'rocket');
});

test('obraz lekkiej rakiety: bełt w barwie broni, rodzina null (trafienie — mały wybuch jak dawniej), inne bronie bez zmian', () => {
  const conf = bulletRocketConf('osa_micro_missile');
  assert.ok(conf);
  assert.equal(conf.style, PSTYLE.BOLT);
  assert.equal(conf.trail, -1, 'bez smugi gazu (tylko superbronie)');
  assert.ok(conf.color[2] > conf.color[0] && conf.color[1] > 1, 'cyjan HDR z vfxColor #7ef0ff');
  assert.equal(bulletRocketConf('osa_micro_missile'), conf, 'raz na id broni');
  assert.equal(bulletRocketConf('railgun_mk1'), null);
  assert.equal(bulletRocketConf('grad_launcher'), null);
  assert.equal(bulletRocketConf(undefined), null);
  assert.equal(projectileFamilyFor({ vfxKey: 'osa_micro_missile', type: 'rocket' }), null);
  const fx = read('src/3d/weapons/weaponFx.js');
  assert.match(fx, /else if \(\(conf = bulletRocketConf\(b\.vfxKey\)\) !== null\) recipe = BULLET_ROCKET;/);
  assert.match(fx, /if \(b\.type === 'torpedo' && ent\) family = 'armata';\s*else \{ droneBlast\(this\.ctx, x, y, 42/);
});

test('ogon lekkiej rakiety emitowany PO DRODZE (co 18 j. odcinka klatki), łeb raz na klatkę', () => {
  const log = [];
  const ctx = { fx: { add: fakePool(log, 'add'), spark: fakePool(log, 'spark') } };
  const p = { conf: { color: [0.4, 2.0, 2.2] }, rvx: 3000, rvy: 0, flyAcc: 0 };
  BULLET_ROCKET.fly(ctx, p, 0, 0, 180, 0);
  const glows = log.filter((e) => e === `add:${K.GLOW}`).length;
  assert.equal(glows, 10 + 1, '180 j. / 18 = 10 kłębów + łeb');
  log.length = 0;
  BULLET_ROCKET.fly(ctx, p, 180, 0, 190, 0);
  assert.equal(log.filter((e) => e === `add:${K.GLOW}`).length, 1, 'krótki odcinek (240 Hz) — sam łeb, reszta drogi w akumulatorze');
  assert.ok(p.flyAcc > 0 && p.flyAcc < 18);
});

test('GLINT: błysk (poświata + flara) i fala (pierścień refrakcji DIST + rozbłysk)', () => {
  const log = [];
  const ctx = { fx: { add: fakePool(log, 'add'), dist: fakePool(log, 'dist') } };
  glintFx(ctx, 0, 10, 20, 50, 0.3, 1.5, 2.0, 2.6);
  assert.deepEqual(log.filter((e) => e.includes(':')), [`add:${K.GLOW}`, `add:${K.FLARE}`]);
  log.length = 0;
  glintFx(ctx, 1, 10, 20, 1400, 0.6, 0.4, 1.4, 2.4);
  const ring = log.filter((e) => e.includes(':'));
  assert.equal(ring[0], `dist:${K.SHOCK}`, 'pierścień refrakcji');
  assert.equal(ring.filter((e) => e === `add:${K.GLOW}`).length, 1 + 64, 'rozbłysk w środku + krąg 64 kłębów');
});
