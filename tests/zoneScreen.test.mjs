// JEDNOSTKA EKRANU STREFY (zgłoszenie 2026-11-27: „na mapie gwiezdnej wszystko za małe, przybliżenie zablokowane”):
// wysokość okna / 720 → stałe kamery, rozmiary gwiazd i okrętów, linie i trafienia myszą w px logicznych × jednostka;
// napisy w skali HUD-u; najbliższe przybliżenie 4 × lot; kadr w ly zostaje przy zmianie okna.
// node --test tests/zoneScreen.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ZONE_SCREEN, zoneScreenUnit, zoneTextScale, ZONE_STAR_SIZE, zoneStarSize, zoneShipScale, zoneShipUp
} from '../src/render/zoneScreen.js';
import { generateSector } from '../src/game/sector/sectorGen.js';
import { createZoneState } from '../src/game/zone/zoneState.js';
import { createZoneMode, ZONE_CAMERA } from '../src/game/zone/zoneMode.js';
import { createTransitionFx } from '../src/game/zone/zoneTransitions.js';
import { fillZoneViewState } from '../src/game/zone/zoneViewFill.js';
import { createZoneViewState } from '../src/render/zoneFrame.js';
import { createZoneOverlay, ZONE_STAR_SIZE as OV_STAR } from '../src/ui/zone/zoneOverlay.js';

const sector = generateSector({ seed: 1 });
const star = (zLog) => zoneStarSize(zLog);

test('jednostka i skala napisów z wysokości okna', () => {
  assert.equal(zoneScreenUnit(720), 1);
  assert.equal(zoneScreenUnit(1440), 2);
  assert.equal(zoneScreenUnit(300), ZONE_SCREEN.unitMin);
  assert.equal(zoneScreenUnit(5000), ZONE_SCREEN.unitMax);
  assert.equal(zoneScreenUnit(NaN), 1);
  assert.equal(zoneTextScale(720), 1, 'klatka narzędzi bez zmian');
  const t1440 = zoneTextScale(1440);
  assert.ok(10 * t1440 >= 13.9, `najmniejszy napis (10 px) na 1440 px: ${(10 * t1440).toFixed(1)} px`);
  assert.ok(t1440 < zoneScreenUnit(1440), 'napisy nie rosną × jednostka (jak HUD gry, nie dwa razy)');
});

test('rozmiary docelowe na 1440 px wysokości (zgłoszenie 2026-11-27) i wzrost do końca przybliżenia', () => {
  const u = zoneScreenUnit(1440);
  const flight = ZONE_CAMERA.flight;            // zoom logiczny lotu
  const near = ZONE_CAMERA.zoomMaxUser;         // najbliżej
  assert.equal(near / flight, 4, 'najbliższe przybliżenie = 4 × lot');
  // gwiazda: lot ~28 px, najbliżej ~90 px
  assert.ok(Math.abs(star(flight) * u - 28) < 2, `gwiazda w locie ${star(flight) * u} px`);
  assert.ok(Math.abs(star(near) * u - 90) < 3, `gwiazda najbliżej ${star(near) * u} px`);
  // okręty: Atlas 24 px przy skali 1 (dawny lot na 1440), fregata 7 px — lot 50–60 / 15–18, najbliżej 160–200 / 45–55
  const atlasF = 24 * zoneShipScale(flight) * u;
  const atlasN = 24 * zoneShipScale(near) * u;
  const fregF = 7 * zoneShipScale(flight) * u;
  const fregN = 7 * zoneShipScale(near) * u;
  assert.ok(atlasF >= 50 && atlasF <= 60, `Atlas w locie ${atlasF.toFixed(1)} px`);
  assert.ok(atlasN >= 160 && atlasN <= 200, `Atlas najbliżej ${atlasN.toFixed(1)} px`);
  assert.ok(fregF >= 15 && fregF <= 18, `fregata w locie ${fregF.toFixed(1)} px`);
  assert.ok(fregN >= 45 && fregN <= 55, `fregata najbliżej ${fregN.toFixed(1)} px`);
  // promień granicy układu w locie (0,6 ly) ~228 px
  assert.ok(Math.abs(0.6 * flight * u - 228) < 1);
  // bez wczesnych sufitów: rośnie aż do najbliższego przybliżenia
  let prevS = 0;
  let prevStar = 0;
  for (let z = flight; z <= near; z += 10) {
    assert.ok(zoneShipScale(z) > prevS, `skala okrętów rośnie przy ${z}`);
    assert.ok(star(z) >= prevStar);
    prevS = zoneShipScale(z);
    prevStar = star(z);
  }
  assert.ok(star(near - 60) < star(near), 'gwiazda rośnie jeszcze tuż przed końcem przybliżenia');
  // do zoomu lotu krzywa okrętów jak dawniej (pierwiastek, podłoga 0,42) × wspólne wzmocnienie
  assert.ok(Math.abs(zoneShipScale(95) / zoneShipScale(190) - Math.sqrt(0.5)) < 1e-12);
  assert.equal(zoneShipUp(100), 1);
  assert.ok(Math.abs(zoneShipUp(380) - Math.pow(2, 0.85)) < 1e-12);
  assert.equal(OV_STAR, ZONE_STAR_SIZE, 'nakładka i obraz GPU liczą gwiazdę tą samą stałą');
});

test('niewidoczny dialog fabuły nie zabiera kliknięć (karta mapy gwiezdnej na dole ekranu)', () => {
  // Strona pustki: warstwa fabuły nie dostaje `hidden` (strefa nie woła storyOverlay.update), a panel dialogu sceny
  // z pointer-events: auto przy opacity 0 zjadał klik w „WYZNACZ KURS” (pomiar `podroz-gra.mjs --skala 1`, 2026-11-27).
  const css = readFileSync(new URL('../assets/css/story.css', import.meta.url), 'utf8');
  const block = /\.st-dialogue\.scene\s*\{([^}]*)\}/.exec(css);
  assert.ok(block, 'reguła .st-dialogue.scene');
  assert.ok(!/pointer-events\s*:\s*auto/.test(block[1]), 'mysz tylko przy .on');
  assert.ok(/\.st-dialogue\.scene\.on\s*\{[^}]*pointer-events\s*:\s*auto/.test(css));
});

function makeMode() {
  const noop = () => {};
  const hooks = {
    departBlockers: () => ({ atJumpPoint: true, stableFlight: true, massLocked: false, campaign: false }),
    craftAboard: () => true, recallCraft: noop, onDepartCharge: noop, freezeWorld: noop, unfreezeWorld: noop,
    reloadInto: noop, setZoneView: noop, showGameUi: noop, message: noop, encounter: noop, arrived: noop
  };
  const zm = createZoneMode({ sector, pageSystemId: null, voidPage: true, hooks, fx: createTransitionFx() });
  zm.setState(createZoneState(sector, { lastSystemId: 'sol' }));
  zm.startFreshVoid();
  return zm;
}

test('kontroler: zoom lotu i najbliższy z jednostką, kadr w ly zostaje przy zmianie okna, P3 na nowej granicy', () => {
  const zm = makeMode();
  zm.setViewport(1280, 720);
  assert.equal(zm.unit, 1);
  zm.enterZoneDirect();
  assert.equal(zm.cam.zoom, ZONE_CAMERA.flight);
  const lyTall = zm.viewH / zm.cam.zoom;
  zm.setViewport(5120, 1440);
  assert.equal(zm.unit, 2);
  assert.equal(zm.cam.zoom, 2 * ZONE_CAMERA.flight, 'zoom [px CSS / ly] idzie za jednostką');
  assert.ok(Math.abs(zm.viewH / zm.cam.zoom - lyTall) < 1e-12, 'ten sam kadr w pionie (ly)');
  for (let i = 0; i < 40; i++) zm.zoomBy(1.3);
  assert.equal(zm.cam.zoomTarget, ZONE_CAMERA.zoomMaxUser * 2, 'najbliżej 4 × lot × jednostka');
  assert.ok(zm.atZoomMax());
  for (let i = 0; i < 6; i++) zm.zoomBy(1 / 1.3);
  assert.ok(!zm.atZoomMax());
  // oddalenie poniżej 0,5 × lotu otwiera mapę (próg z jednostką)
  zm.cam.zoomTarget = ZONE_CAMERA.flight * 2 * 0.55;
  zm.zoomBy(0.85);
  assert.equal(zm.map.open, true);
});

test('widok niesie jednostkę; nakładka rysuje mapę w px logicznych, mysz w px CSS trafia w ten sam układ', () => {
  const zm = makeMode();
  zm.enterZoneDirect();
  const view = createZoneViewState();
  const ov = createZoneOverlay(sector);
  ov.nebulaCanvas = {};
  ov._nebulaReady = true;
  const noop = () => {};
  const ctx = new Proxy({ measureText: () => ({ width: 80 }) }, { get: (t, k) => (k in t ? t[k] : noop), set: () => true });
  const S = sector.systems;
  for (const [W, H] of [[1280, 720], [5120, 1440]]) {
    zm.setViewport(W, H);
    zm.frame(0, 0, null);
    fillZoneViewState(view, zm, W, H);
    assert.equal(view.unit, zm.unit, `${W}×${H}: jednostka w widoku`);
    ov.draw(ctx, zm, { W, H, dpr: 1, gpuImage: true, mouseX: 0, mouseY: 0, keys: {}, view });
    // najbliższy znany układ kamery: jego punkt na ekranie [px CSS] = (x − cam) · zoom + W / 2
    let best = -1;
    let bd = Infinity;
    for (let i = 0; i < S.length; i++) {
      if (zm.state.exploration.level[i] < 1) continue;
      const d = (S[i].x - view.camX) ** 2 + (S[i].y - view.camY) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    assert.ok(best >= 0);
    const sx = (S[best].x - view.camX) * view.zoom + W / 2;
    const sy = (S[best].y - view.camY) * view.zoom + H / 2;
    // promień trafienia 4 px logicznych (× jednostka): 3 px logiczne obok trafia, 5 px — nie (bez sąsiada bliżej)
    const hit = ov.pickSystem(zm, sx + 3 * zm.unit, sy, 4);
    const miss = ov.pickSystem(zm, sx + 5 * zm.unit, sy, 4);
    assert.equal(hit, best, `${W}×${H}: 3 px logiczne od gwiazdy trafia`);
    assert.notEqual(miss, best, `${W}×${H}: 5 px logicznych obok — poza promieniem`);
    const w = ov.toWorld(sx, sy, { x: 0, y: 0 });
    assert.ok(Math.abs(w.x - S[best].x) < 1e-6 && Math.abs(w.y - S[best].y) < 1e-6, `${W}×${H}: toWorld z px CSS`);
  }
});
