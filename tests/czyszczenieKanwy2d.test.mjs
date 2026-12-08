// Czyszczenie po 2D (docs/PLAN-czyszczenie-po-2d.md § B, 2026-12-03): rakieta Osa i resztki CanvasVFX z kanwy 2D do 3D,
// src/vfx/canvasParticleSystem.js usunięty. Pilnuje: brak modułu i odwołań w grze, lekka rakieta (`bulletRocket`) leci
// ścieżką pocisku jak dawniej (naprowadzanie niezależne od ścieżki rysunku), obraz — WeaponFx (bełt + ogon po drodze),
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
import { readIndexHtml, sliceFunction } from './helpers/indexSource.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
// kod bez komentarzy (komentarze mogą wspominać dawną kanwę)
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
const html = readIndexHtml();

// Atrapa puli paczek gpuFx: zapis rodzaju i liczby paczek, łańcuch budowniczego bez skutków.
function fakePool(log, name) {
  const b = new Proxy({}, { get: (t, k) => (k === 'emit' ? () => { log.push(name); } : () => b) });
  return { begin(kind) { log.push(`${name}:${kind}`); return b; } };
}

test('canvasParticleSystem.js usunięty; gra bez CanvasVFX, spawnParticle i forceCanvas', () => {
  assert.equal(existsSync(new URL('../src/vfx/canvasParticleSystem.js', import.meta.url)), false);
  const c = code(html);
  assert.doesNotMatch(c, /\bCanvasVFX\b/);
  assert.doesNotMatch(c, /canvasParticleSystem/);
  assert.doesNotMatch(c, /\bspawnParticle\b/);
  assert.doesNotMatch(c, /forceCanvas/);
  assert.doesNotMatch(c, /function spawnBulletTrail\(/);
  for (const p of ['src/3d/weapons/weaponFx.js', 'src/render/snapshotPack.js', 'src/render/render.worker.js', 'src/ui/devTools.js']) {
    assert.doesNotMatch(code(read(p)), /forceCanvas|CanvasVFX|FORCE_CANVAS/, p);
  }
  for (const [id, w] of Object.entries(MASTER_WEAPONS)) assert.equal('forceCanvas' in w, false, id);
});

test('Osa: lekka rakieta (`bulletRocket`) — ścieżka pocisku zamiast rocketSystem3D, dźwięk ze strzału szyny', () => {
  const osa = MASTER_WEAPONS.osa_micro_missile;
  assert.equal(osa.bulletRocket, true);
  assert.equal(osa.category, 'rocket');
  assert.match(html, /const rocket3D = weapon\.category === 'rocket' && !!window\.rocketSystem3D && !weapon\.bulletRocket;/);
  assert.match(html, /bulletRocket: !!weapon\.bulletRocket,/);
  assert.match(html, /if \(def && def\.category === 'rocket' && !def\.bulletRocket && window\.rocketSystem3D\) return;/);
  // każdy żywy pocisk rysuje render 3D (gdy pule gotowe)
  assert.match(sliceFunction(html, 'function markThreeRenderedBullets(list) {'), /b\.__renderedByThree = true;/);
});

test('naprowadzanie w pętli pocisków nie zależy od ścieżki rysunku: lekka rakieta zawsze jak dawniej (zapas celu z namiaru)', () => {
  const step = sliceFunction(html, 'function bulletsAndCollisionsStep(dt, emitTrails = true, trailDt = dt) {');
  assert.match(step, /const lightHoming = b\.bulletRocket === true \|\| !threeVisual;/);
  // rakieta maszyny z rozgrywką 3D (`missile3D`, myśliwce 3D) naprowadza się w 3D — poza obiema gałęziami 2D
  assert.match(step, /const missile3D = b\.z3 === true && b\.type === 'rocket';/);
  const iLight = step.indexOf("if (lightHoming && (b.type === 'rocket' || b.type === 'torpedo') && b.homingDelay <= 0 && !missile3D) {");
  const iThree = step.indexOf("if (!lightHoming && (b.type === 'torpedo' || b.type === 'rocket') && b.homingDelay <= 0 && b.turnRate > 0");
  assert.ok(iLight > 0 && iThree > iLight, 'dwie gałęzie naprowadzania, wykluczające się');
  const light = step.slice(iLight, iThree);
  assert.match(light, /b\.lockOwner === 'player' && isTargetAlive\(lockedTarget\)/);
  assert.match(light, /steerHomingBullet\(b, target, b\.turnRate \|\| SIDE_ROCKET_TURN_RATE, dt\)/);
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

test('GLINT: błysk (poświata + flara) i fala (pierścień refrakcji DIST + rozbłysk); wołający w grze', () => {
  const log = [];
  const ctx = { fx: { add: fakePool(log, 'add'), dist: fakePool(log, 'dist') } };
  glintFx(ctx, 0, 10, 20, 50, 0.3, 1.5, 2.0, 2.6);
  assert.deepEqual(log.filter((e) => e.includes(':')), [`add:${K.GLOW}`, `add:${K.FLARE}`]);
  log.length = 0;
  glintFx(ctx, 1, 10, 20, 1400, 0.6, 0.4, 1.4, 2.4);
  const ring = log.filter((e) => e.includes(':'));
  assert.equal(ring[0], `dist:${K.SHOCK}`, 'pierścień refrakcji');
  assert.equal(ring.filter((e) => e === `add:${K.GLOW}`).length, 1 + 64, 'rozbłysk w środku + krąg 64 kłębów');
  // gra: start i lądowanie myśliwca, wyrzutnia, fale (taran, teleport, panel dev) — przez rekord, z nośnikiem
  assert.match(html, /function spawnFxGlint\(x, y, size, life, r, g, b\) \{\s*if \(RenderCommands\.ready\) RenderCommands\.writer\.glint\(/);
  assert.match(html, /RenderCommands\.writer\.wave\(x, y, Number\(opts\.maxR\) \|\| 800, Number\(opts\.maxLife\) \|\| 0\.6/);
  assert.match(html, /window\.spawnShockwave = spawnShockwave;/);
  assert.match(sliceFunction(html, 'function ejectFighterFromTube(carrier, tube, fighter, halfBeam) {'),
    /ActiveCarrier\.set\(writeCarrier\(carrier, launch\.x, launch\.y, false, _glintCarrier\)\);\s*spawnFxGlint\(launch\.x, launch\.y,/);
  // wybuch drona przy śmierci myśliwca — rekord DRONE_BLAST tylko przy kadrze
  assert.match(sliceFunction(html, 'function spawnDroneDeathBlast(x, y, scale = 1) {'), /RenderCommands\.writer\.droneBlast\(x, y, \(Number\(ship\?\.h\) \|\| 250\) \* 0\.18/);
});
