// Nakładka strefy: podpis, okrąg i linia pościgu floty z TYCH SAMYCH liczb co obraz klatki (`fillZoneViewState`:
// położenie z ekstrapolacją reszty kroku flot 10 Hz, kamera i zoom widoku). Zgłoszenie z gry (2026-11-25): podpisy
// „Konwój …” i kółka flot drżały — nakładka brała `f.x / f.y` z kroku 10 Hz, sylwetki obrazu szły płynnie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSector } from '../src/game/sector/sectorGen.js';
import { FLEET_MODE, FLEET_TICK } from '../src/game/sector/sectorFleets.js';
import { createZoneState } from '../src/game/zone/zoneState.js';
import { createZoneMode } from '../src/game/zone/zoneMode.js';
import { createTransitionFx } from '../src/game/zone/zoneTransitions.js';
import { fillZoneViewState } from '../src/game/zone/zoneViewFill.js';
import { createZoneViewState } from '../src/render/zoneFrame.js';
import { createZoneOverlay, zoneFleetCircleR } from '../src/ui/zone/zoneOverlay.js';

const sector = generateSector({ seed: 1 });
const W = 1600, H = 900, ZOOM = 400, HZ = 240;

function setup() {
  const noop = () => {};
  const hooks = {
    departBlockers: () => ({ atJumpPoint: true, stableFlight: true, massLocked: false, campaign: false }),
    craftAboard: () => true, recallCraft: noop, onDepartCharge: noop, freezeWorld: noop, unfreezeWorld: noop,
    reloadInto: noop, setZoneView: noop, showGameUi: noop, message: noop, encounter: noop, arrived: noop
  };
  const zm = createZoneMode({ sector, pageSystemId: null, voidPage: true, hooks, fx: createTransitionFx() });
  zm.setState(createZoneState(sector, { lastSystemId: 'sol' }));
  zm.startFreshVoid();
  const st = zm.state;
  const fl = st.fleets.fleets;
  // dwie floty w ruchu: A (konwój, lot prosty) i B (cel pościgu A) — reszta zadokowana (poza obrazem i nakładką)
  const ia = fl.findIndex((f) => f.kind === 'trade');
  const ib = fl.findIndex((f, i) => i !== ia);
  for (const f of fl) f.mode = FLEET_MODE.DOCKED;
  const A = fl[ia], B = fl[ib];
  A.mode = FLEET_MODE.TRANSIT; B.mode = FLEET_MODE.TRANSIT;
  A.x = 3.1; A.y = -2.2; A.vx = 0.13; A.vy = 0.041;
  B.x = 3.4; B.y = -2.0; B.vx = -0.07; B.vy = 0.09;
  // statek i kamera przy flotach, kamera stoi (drżenie mierzymy względem kadru), zoom podpisów
  st.ship.x = 3.2; st.ship.y = -2.1; st.ship.vx = 0; st.ship.vy = 0;
  zm.cam.x = 3.25; zm.cam.y = -2.1; zm.cam.zoom = ZOOM; zm.cam.view = ZOOM;
  st.fleets.acc = 0.0123;
  return { zm, st, A, B, ia, ib };
}

/** Krok flot 10 Hz jak `stepFleets` (sam ruch: stała prędkość) i reszta kroku `acc`. */
function advance(st, fleets, dt) {
  st.fleets.acc += dt;
  while (st.fleets.acc >= FLEET_TICK) {
    st.fleets.acc -= FLEET_TICK;
    for (const f of fleets) { f.x += f.vx * FLEET_TICK; f.y += f.vy * FLEET_TICK; }
  }
}

function recorder(names, circleR) {
  const noop = () => {};
  const rec = { label: null, circle: null, chaseTo: null, dash: null };
  const ctx = {
    save: noop, restore: noop, setTransform: noop, fillRect: noop, strokeRect: noop, drawImage: noop, beginPath: noop,
    moveTo: noop, closePath: noop, fill: noop, stroke: noop, clearRect: noop, measureText: () => ({ width: 80 }),
    setLineDash: (d) => { rec.dash = d; },
    lineTo: (x, y) => { if (rec.dash && rec.dash[0] === 4 && rec.dash[1] === 4) rec.chaseTo = { x, y }; },
    // kółko floty: promień z `zoneFleetCircleR` (znacznik, a od zoomu ~40 promień szyku ruchu okrętów — src/render/zoneFleetMotion.js)
    arc: (x, y, r) => { if (circleR.some((c) => Math.abs(r - c) < 1e-9) && rec.label === null) rec.circle = { x, y }; },
    fillText: (t, x, y) => { if (names.includes(t)) rec.label = { x, y }; }
  };
  return { ctx, rec };
}

function run(withView) {
  const { zm, st, A, B, ia, ib } = setup();
  A.mode = FLEET_MODE.HUNT; A.target = ib;
  const view = createZoneViewState();
  const ov = createZoneOverlay(sector);
  ov.nebulaCanvas = {}; ov._nebulaReady = true;
  const unit = zm.unit || 1;
  const { ctx, rec } = recorder([A.name, `${A.name} — pościg`], [zoneFleetCircleR(A, ZOOM), zoneFleetCircleR(A, ZOOM / unit)]);
  const o = { W, H, dpr: 1, gpuImage: true, mouseX: 700, mouseY: 400, keys: {}, view: null };
  const out = [];
  for (let k = 0; k < HZ; k++) {
    advance(st, [A, B], 1 / HZ);
    fillZoneViewState(view, zm, W, H);
    o.view = withView ? view : null;
    rec.label = null; rec.circle = null; rec.chaseTo = null; rec.dash = null;
    ov.draw(ctx, zm, o);
    assert.ok(rec.label, `klatka ${k}: podpis floty narysowany`);
    // położenie z obrazu klatki: (fleetX − camX) · zoom + W / 2
    const ex = (view.fleetX[ia] - view.camX) * view.zoom + W / 2;
    const ey = (view.fleetY[ia] - view.camY) * view.zoom + H / 2;
    const tx = (view.fleetX[ib] - view.camX) * view.zoom + W / 2;
    const ty = (view.fleetY[ib] - view.camY) * view.zoom + H / 2;
    out.push({ lx: rec.label.x, ly: rec.label.y, cx: rec.circle?.x, cy: rec.circle?.y, qx: rec.chaseTo?.x, qy: rec.chaseTo?.y, ex, ey, tx, ty });
  }
  return out;
}

function assertEven(series, key, label) {
  const d = [];
  for (let k = 1; k < series.length; k++) d.push(series[k][key] - series[k - 1][key]);
  const mean = d.reduce((a, b) => a + b, 0) / d.length;
  const worst = Math.max(...d.map((v) => Math.abs(v - mean)));
  assert.ok(Math.abs(mean) > 0.05, `${label}: flota się rusza (${mean.toFixed(4)} px na klatkę)`);
  assert.ok(worst < 0.01, `${label}: różnice między klatkami 240 Hz równe (najgorzej ${worst.toFixed(4)} px od średniej ${mean.toFixed(4)} — schodki co 0,1 s?)`);
}

test('podpis, okrąg i linia pościgu floty z widoku obrazu klatki: równy ruch w 240 Hz, położenie = view.fleetX / fleetY', () => {
  const s = run(true);
  for (const [k, p] of s.entries()) {
    assert.ok(Math.abs(p.lx - p.ex) < 1e-9, `klatka ${k}: podpis x = obraz (${p.lx} vs ${p.ex})`);
    assert.ok(Math.abs(p.cx - p.ex) < 1e-9 && Math.abs(p.cy - p.ey) < 1e-9, `klatka ${k}: okrąg = obraz`);
    assert.ok(Math.abs(p.qx - p.tx) < 1e-9 && Math.abs(p.qy - p.ty) < 1e-9, `klatka ${k}: koniec linii pościgu = obraz celu`);
    assert.ok(Math.abs((p.ey - p.ly) - (s[0].ey - s[0].ly)) < 1e-9, `klatka ${k}: podpis nad okręgiem w stałej odległości`);
  }
  assertEven(s, 'lx', 'podpis x');
  assertEven(s, 'ly', 'podpis y');
  assertEven(s, 'qx', 'linia pościgu x');
});

test('nakładka bez widoku obrazu (obraz zastępczy, brak ZoneView): ten sam wzór — równy ruch, położenie jak w obrazie', () => {
  const a = run(false);
  const b = run(true);
  for (let k = 0; k < a.length; k++) {
    // widok trzyma położenia we Float32Array — różnica poniżej setnej piksela
    assert.ok(Math.abs(a[k].lx - b[k].lx) < 0.01 && Math.abs(a[k].ly - b[k].ly) < 0.01, `klatka ${k}: podpis bez widoku = z widokiem`);
  }
  assertEven(a, 'lx', 'podpis x (bez widoku)');
  assertEven(a, 'ly', 'podpis y (bez widoku)');
});
