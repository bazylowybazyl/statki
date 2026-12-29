// Zasilanie okrętu na modelu 3D (2026-12-04; zgłoszenie użytkownika o wyłączonym Bellatorze: „dużo rzeczy jest
// włączone — biało-zielone światełka, rdzeń na środku świeci, działko Yamato, mostek też się pali”). Model z Blendera ma
// mostek, rdzeń i lampy w geometrii (światła palety E_*), a dawny model mostka i obudowa reaktora są przy nim schowane —
// materiał modelu gasi światła palety kanałami stanu zasilania (shipMaterials3D.tsl.js — SHIP_POWER_LOOK), wektory
// kanałów liczy syncEntityPower (shipModels3DGame.js) z tego samego stanu co gra (shipPowerLook).
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const THREE = await import('three/webgpu');
const { uniform } = await import('three/tsl');
const { createShipMaterial, SHIP_POWER_LOOK } = await import('../src/3d/ships3d/shipMaterials3D.tsl.js');
const { syncEntityPower, syncEngineGlow, ENGINE_GLOW_TUNE } = await import('../src/3d/ships3d/shipModels3DGame.js');
const { SHIP_GLB_MATERIAL_SLOT, SHIP_GLB_PALETTES } = await import('../src/3d/ships3d/ships/shipGlb.js');
const { SHIP3D_MAT: M } = await import('../src/3d/ships3d/meshBuilder3D.js');
const { ENGINE_OFF, ENGINE_RUNNING, ENGINE_SHUTDOWN, ENGINE_IGNITION_TUNE } = await import('../src/game/engineIgnition.js');
const { SHIP_POWER_TUNE, POWER_OFF, POWER_ON, POWER_STARTUP, POWER_SHUTDOWN } = await import('../src/game/shipPower.js');
const { TURRET_LAMP_TUNE } = await import('../src/data/turretReadyLamp.js');

function nodeRenderer() {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  return renderer;
}
function build(renderer, material, geometry) {
  const b = renderer.backend.createNodeBuilder(new THREE.Mesh(geometry, material), renderer);
  b.material = material; b.scene = new THREE.Scene(); b.camera = new THREE.OrthographicCamera(); b.context.material = material;
  b.lightsNode = renderer.lighting.createNode([]);
  b.build();
  return b;
}
function modelGeometry() {
  const g = new THREE.BoxGeometry(10, 4, 3);
  const n = g.attributes.position.count;
  g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(n), 1));
  const sh = new Float32Array(n * 2);
  for (let i = 1; i < sh.length; i += 2) sh[i] = 1;
  g.setAttribute('aShade', new THREE.BufferAttribute(sh, 2));
  return g;
}
const inst = () => ({ pwrA: new THREE.Vector4(0, 0, 0, 0), pwrB: new THREE.Vector4(0, 0, 0, 0), pwrBattle: -1, pwrAt: 0, pwrNav: true, pwrFlood: true });
const v4 = (v) => [v.x, v.y, v.z, v.w].map((x) => +x.toFixed(3));

test('materiał modelu z kanałami zasilania: WGSL się buduje, czyta położenie spoczynkowe i zegar; bez opcji — graf jak dawniej', () => {
  const r = nodeRenderer();
  const geo = modelGeometry();
  const power = { a: uniform(new THREE.Vector4(0, 0, 0, 0)), b: uniform(new THREE.Vector4(0, 0, 0, 0)), time: uniform(0) };
  const z = build(r, createShipMaterial({ shade: true, power }), geo);
  const bez = build(r, createShipMaterial({ shade: true }), geo);
  assert.notEqual(z.fragmentShader, bez.fragmentShader, 'kanały zasilania zmieniają shader fragmentu');
  assert.ok(z.fragmentShader.length > bez.fragmentShader.length);
  // ten sam graf dwa razy = ten sam kod (wspólny pipeline wszystkich modeli)
  const z2 = build(r, createShipMaterial({ shade: true, power }), geo);
  assert.equal(z2.fragmentShader, z.fragmentShader, 'ten sam graf — ten sam WGSL');
  assert.ok(SHIP_POWER_LOOK.emergencyShare > 0 && SHIP_POWER_LOOK.emergencyShare < 0.25);
});

test('kanały modelu: praca — zera (pułapka 46: wektor zerowany startuje od zer), wyłączony — ciemny z lampą awaryjną', () => {
  const s = inst();
  syncEntityPower(s, { shipPower: null }, 0);
  assert.deepEqual(v4(s.pwrA), [0, 0, 0, 0], 'bez stanu — praca');
  assert.deepEqual(v4(s.pwrB), [0, 0, 0, 0]);
  syncEntityPower(s, { shipPower: { state: POWER_ON, t: 3 } }, 16);
  assert.deepEqual(v4(s.pwrA), [0, 0, 0, 0], 'PRACA — zera');
  assert.equal(s.pwrNav && s.pwrFlood, true);
  syncEntityPower(s, { shipPower: { state: POWER_OFF, t: 9 } }, 32);
  assert.deepEqual(v4(s.pwrA), [1, 1, 1, 1], 'WYŁ.: reaktor, mostek, reflektory, nawigacyjne — ciemne');
  assert.equal(s.pwrB.x, 1, 'poziom fali 0');
  assert.equal(+s.pwrB.w.toFixed(3), +SHIP_POWER_TUNE.emergency.toFixed(3), 'lampa awaryjna');
  assert.equal(s.pwrNav || s.pwrFlood, false, 'kule lamp modelu gasną');
});

test('kanały modelu: rozruch — rdzeń pierwszy, potem okna i lampy; przy gaszeniu okna mostka ostatnie', () => {
  const s = inst();
  const T = SHIP_POWER_TUNE.startupTime;
  syncEntityPower(s, { shipPower: { state: POWER_STARTUP, t: T * 0.2 } }, 0);
  const early = v4(s.pwrA);
  syncEntityPower(s, { shipPower: { state: POWER_STARTUP, t: T * 0.95 } }, 16);
  const late = v4(s.pwrA);
  assert.ok(early[0] < early[1], `rdzeń jaśniejszy od okien na początku rozruchu (${early})`);
  assert.ok(late[1] <= early[1] && late[2] <= early[2], `okna i lampy rozjaśniają się (${early} → ${late})`);
  syncEntityPower(s, { shipPower: { state: POWER_SHUTDOWN, t: SHIP_POWER_TUNE.shutdownTime * 0.5 } }, 32);
  const half = v4(s.pwrA);
  // gaszenie (SHIP_POWER_TUNE): lampy pierwsze, okna mostka ostatnie (offBridgeAt) — w połowie okna jeszcze świecą
  assert.ok(half[2] > half[1], `przy gaszeniu lampy gasną przed oknami mostka (${half})`);
  assert.equal(half[1], 0, 'w połowie gaszenia okna mostka świecą');
});

test('kanały modelu: wrak ciemny cały, hulk mostka — okna gasną, tryb bojowy przechodzi w 1,2 s', () => {
  const s = inst();
  syncEntityPower(s, { isWreck: true, shipPower: { state: POWER_ON, t: 0 } }, 0);
  assert.deepEqual(v4(s.pwrA), [1, 1, 1, 1]);
  assert.deepEqual(v4(s.pwrB), [1, 0, 0, 0], 'wrak bez lampy awaryjnej');
  const h = inst();
  syncEntityPower(h, { isBridgeHulk: true }, 0);
  assert.equal(h.pwrA.y, 1, 'hulk: okna mostka ciemne');
  assert.equal(h.pwrA.x, 0, 'hulk: rdzeń dalej pracuje');
  assert.ok(h.pwrB.w > 0, 'hulk: lampa awaryjna');
  const b = inst();
  const e = { __battleLights: false };
  syncEntityPower(b, e, 0);
  assert.equal(b.pwrB.z, 0);
  e.__battleLights = true;
  for (let t = 16; t <= 600; t += 16) syncEntityPower(b, e, t);
  assert.ok(b.pwrB.z > 0.3 && b.pwrB.z < 0.7, `po 0,6 s w połowie przejścia (${b.pwrB.z})`);
  for (let t = 616; t <= 1400; t += 16) syncEntityPower(b, e, t);
  assert.equal(b.pwrB.z, 1, 'po 1,2 s światło bojowe');
});

test('akcenty wież wyłączonego okrętu gasną do zera (w cieniu planety kadłub jest czarny)', () => {
  assert.equal(TURRET_LAMP_TUNE.darkGlow, 0);
});

// Żar dzwonów dysz (2026-12-04, prośba użytkownika: żar w dyszach flagowca świecił przy wyłączonych silnikach):
// materiał `zar` modeli z Blendera = wnętrze dyszy (E_ENGINE), jasność = żar silników okrętu z bezwładnością cieplną.
test('żar dysz modelu: `zar` na wnętrzu dyszy w barwie dawnego bursztynu; żar za silnikami, stygnie kilka sekund', () => {
  assert.equal(SHIP_GLB_MATERIAL_SLOT.zar, M.E_ENGINE);
  assert.deepEqual(SHIP_GLB_PALETTES.tn[M.E_ENGINE], SHIP_GLB_PALETTES.tn[M.E_AMBER], 'wygląd przy pracy bez zmian');
  assert.deepEqual(SHIP_GLB_PALETTES.reaver[M.E_ENGINE], SHIP_GLB_PALETTES.tn[M.E_ENGINE]);
  const g = () => ({ pwrE: { v: 0, heat: -1, at: 0 } });
  const s = g();
  syncEngineGlow(s, { engineIgn: null }, 0);
  assert.equal(s.pwrE.v, 0, 'bez automatu silników (NPC) — żar pełny');
  const off = g();
  syncEngineGlow(off, { engineIgn: { state: ENGINE_OFF, t: 0 } }, 0);
  assert.equal(off.pwrE.v, 1, 'silniki WYŁ. — dzwony zimne od razu (nowy egzemplarz bez rozjarzania)');
  // pracujące silniki gasną: żar stygnie wykładniczo ze stałą coolDown
  const run = g();
  const e = { engineIgn: { state: ENGINE_RUNNING, t: 0 } };
  syncEngineGlow(run, e, 0);
  assert.equal(run.pwrE.v, 0);
  e.engineIgn = { state: ENGINE_SHUTDOWN, t: ENGINE_IGNITION_TUNE.shutdownTime + 0.1 };
  e.engineIgn.state = ENGINE_OFF;
  for (let t = 16; t <= 1000; t += 16) syncEngineGlow(run, e, t);
  assert.ok(run.pwrE.heat > 0.6 && run.pwrE.heat < 0.8, `po 1 s żar ~e^(−1/${ENGINE_GLOW_TUNE.coolDown}) (${run.pwrE.heat.toFixed(3)})`);
  for (let t = 1016; t <= 15000; t += 16) syncEngineGlow(run, e, t);
  assert.equal(run.pwrE.v, 1, 'po kilkunastu sekundach zimne');
  // zapłon: rozgrzewa się szybko
  e.engineIgn = { state: ENGINE_RUNNING, t: 0 };
  for (let t = 15016; t <= 16000; t += 16) syncEngineGlow(run, e, t);
  assert.ok(run.pwrE.heat > 0.9, `po 1 s pracy żar (${run.pwrE.heat.toFixed(3)})`);
  // bez zasilania, hulk, wrak — dzwony stygną mimo stanu silników
  for (const ent of [{ engineIgn: { state: ENGINE_RUNNING, t: 0 }, shipPower: { state: POWER_OFF, t: 0 } },
    { engineIgn: null, isBridgeHulk: true }, { engineIgn: null, isWreck: true }]) {
    const k = g();
    syncEngineGlow(k, ent, 0);
    assert.equal(k.pwrE.v, 1, JSON.stringify(ent));
  }
});
