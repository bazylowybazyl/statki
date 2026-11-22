// Modele URZĄDZEŃ w Bridge3D (bez strefy mostka — drawDevices): projektor studni grawitacyjnej drednota (moduł
// `grav_proj` kreatora). Rodzaj urządzenia: na końcu listy, osobny atlas wysokości (atlas floty bez zmian), bez kadłuba
// gry i bez wyboru po kadłubie (resolveBridgeModelKind go nie zwraca); instancja nietknięta (blok żywych komórek),
// skala = promień modułu / promień modelu, okna i lampa na emiterach.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

globalThis.window = globalThis.window || {};
window.wrecks = window.wrecks || [];
const { BRIDGE3D_KINDS, BRIDGE3D_KIND_ORDER, BRIDGE3D_DEVICE_R, bridgeDeviceKind, buildBridgeModel, resolveBridgeModelKind } = await import('../src/3d/bridge3DShapes.js');
const { Bridge3D } = await import('../src/3d/bridge3D.js');

test('rodzaj urządzenia: projektor studni na końcu listy, atlas 1, bez kadłuba; model w obrysie gniazda', () => {
  assert.equal(bridgeDeviceKind('grav_proj'), 'grav_proj');
  assert.equal(bridgeDeviceKind('reactor'), null);
  const k = BRIDGE3D_KINDS.grav_proj;
  assert.ok(k.device === 'grav_proj' && k.atlas === 1 && !k.level && !k.hull);
  assert.equal(BRIDGE3D_KIND_ORDER[BRIDGE3D_KIND_ORDER.length - 1], 'grav_proj', 'urządzenia na końcu — numery rodzajów floty bez zmian');
  // kadłub bez poziomu strefy nie dostaje modelu urządzenia
  assert.notEqual(resolveBridgeModelKind(null, { w: 176, h: 176 }), 'grav_proj');
  const m = buildBridgeModel('grav_proj');
  // podstawa w ramie gniazda kompozytora (~1,08 promienia modułu), iglica niższa od cytadeli VII
  assert.ok(m.bounds.x1 <= BRIDGE3D_DEVICE_R.grav_proj * 1.08 && m.bounds.y1 <= BRIDGE3D_DEVICE_R.grav_proj * 1.08);
  assert.ok(m.bounds.zMax > 100 && m.bounds.zMax < 150, `iglica ${m.bounds.zMax}`);
  assert.ok(m.modules.some((q) => q.name === 'cewki') && m.modules.some((q) => q.name === 'iglica'));
});

test('drawDevices: instancja na pozie i w skali modułu, cień i okna; raz na klatkę update', () => {
  const scene = new THREE.Scene();
  assert.ok(Bridge3D.attach(scene));
  try {
    const K = Bridge3D.kinds[BRIDGE3D_KINDS.grav_proj.index];
    const cam = { x: -760, y: 0, zoom: 1 };
    Bridge3D.update([], { nowSec: 1, dt: 1 / 60, zoom: 1, camera: cam, cull: null });
    Bridge3D.drawDevices([{ kind: 'grav_proj', x: -760, y: 0, angle: 0, scale: 80 / BRIDGE3D_DEVICE_R.grav_proj }, { kind: 'nieznany', x: 0, y: 0 }]);
    assert.equal(K.count, 1, 'jedna instancja projektora');
    assert.equal(Bridge3D.stats.devices, 1);
    assert.ok(Bridge3D.receiver.count >= 1, 'cień na kadłubie');
    assert.ok(Bridge3D.emitters.count > 0, 'okna sterowni i lampa');
    // instancja: środek modelu w pozie (scena: y = −y świata względem początku przy kamerze), skala 1
    const A = K.inst.array;
    assert.ok(Math.abs(A[0] - 1) < 1e-9 && Math.abs(A[3] - 1) < 1e-9, 'oś X i Y modelu bez obrotu');
    assert.ok(Math.abs(A[4]) < 1e-6 && Math.abs(A[5]) < 1e-6, 'początek w kamerze');
    // druga próba w tej samej klatce — bez podwójnego rysunku
    Bridge3D.drawDevices([{ kind: 'grav_proj', x: -760, y: 0 }]);
    assert.equal(K.count, 1);
    // skala modułu: promień 40 → model o połowę mniejszy
    Bridge3D.update([], { nowSec: 2, dt: 1 / 60, zoom: 1, camera: cam, cull: null });
    Bridge3D.drawDevices([{ kind: 'grav_proj', x: -760, y: 0, scale: 0.5 }]);
    assert.ok(Math.abs(K.inst.array[0] - 0.5) < 1e-9 && Math.abs(K.inst.array[6] - 0.5) < 1e-9, 'skala XY i wysokości');
  } finally {
    Bridge3D.dispose();
  }
});
