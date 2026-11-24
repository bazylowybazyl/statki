// Strefa w grze (etap 1A): kontroler trybu strony — wylot (P1) bez przeładowania, powrót do układu strony (P2a),
// przylot do innego układu z przeładowaniem (P2b), mapa gwiezdna (P3), zaczep spotkania (src/game/zone/zoneMode.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSector } from '../src/game/sector/sectorGen.js';
import { jumpPointPosition } from '../src/game/sector/sectorZone.js';
import { createZoneState, setZoneAutopilotSystem } from '../src/game/zone/zoneState.js';
import { createZoneMode, ZONE_VIEW_WAIT_S } from '../src/game/zone/zoneMode.js';
import { createTransitionFx } from '../src/game/zone/zoneTransitions.js';

const sector = generateSector({ seed: 1 });
const OK = { atJumpPoint: true, stableFlight: true, massLocked: false, campaign: false };

function make(pageSystemId = 'sol', extra = {}) {
  const log = [];
  let aboard = true;
  const hooks = {
    departBlockers: () => ({ ...OK, ...(extra.blockers || {}) }),
    craftAboard: () => aboard,
    recallCraft: () => log.push('recall'),
    onDepartCharge: () => log.push('charge'),
    freezeWorld: () => log.push('freeze'),
    unfreezeWorld: (c) => log.push(`unfreeze:${c}`),
    reloadInto: (id, c) => log.push(`reload:${id}:${c}`),
    setZoneView: (on) => log.push(`view:${on}`),
    showGameUi: (on) => log.push(`ui:${on}`),
    message: (t) => log.push(`msg:${t}`),
    encounter: (id, who) => log.push(`enc:${id}:${who}`),
    arrived: (p) => log.push(`arrived:${p.systemId}`),
    ...(extra.hooks || {})
  };
  const zm = createZoneMode({ sector, pageSystemId, voidPage: !pageSystemId, hooks, fx: createTransitionFx() });
  zm.setState(createZoneState(sector, { lastSystemId: pageSystemId || 'sol' }));
  return { zm, log, setAboard: (v) => { aboard = v; } };
}
const frames = (zm, sec, input = null, dt = 1 / 60) => { for (let t = 0; t < sec; t += dt) zm.frame(dt, dt, input); };

test('wylot P1: odmowa poza punktem skoku; w punkcie — fade, hold zamraża świat, tryb strefy za rogiem', () => {
  const { zm, log } = make('sol', { blockers: { atJumpPoint: false } });
  assert.match(zm.requestDepart(0, { x: 5.75e6, y: -5.75e6 }), /PUNKCIE SKOKU/);
  assert.equal(zm.transitions.active, false);
  const m = make('sol');
  assert.equal(m.zm.requestDepart(0, { x: 5.75e6, y: -5.75e6 }), null);
  assert.equal(m.zm.transitions.kind, 'depart');
  assert.deepEqual(m.log.slice(0, 2), ['charge', 'ui:false']);
  frames(m.zm, 0.5);
  assert.equal(m.zm.mode, 'zone');
  assert.ok(m.log.includes('freeze') && m.log.includes('view:true'));
  assert.equal(m.zm.state.player.active, true);
  const sol = sector.byId.get('sol');
  assert.ok(m.zm.state.ship.x > sol.x && m.zm.state.ship.y < sol.y, 'za punktem NE');
  assert.equal(m.zm.saveSystemId(), 'sol');
  assert.deepEqual(m.zm.saveLocation(), { kind: 'zone' });
  frames(m.zm, 0.5);
  assert.equal(m.zm.transitions.active, false);
  assert.ok(log.length > 0);
});

test('wylot czeka na powrót fregaty / eskadr na pokład (charge po powrocie)', () => {
  const m = make('sol');
  m.setAboard(false);
  assert.equal(m.zm.requestDepart(1, { x: -5.75e6, y: -5.75e6 }), null);
  assert.ok(m.log.includes('recall'));
  assert.equal(m.zm.transitions.active, false);
  frames(m.zm, 0.2);
  assert.equal(m.zm.transitions.active, false);
  m.setAboard(true);
  frames(m.zm, 0.05);
  assert.equal(m.zm.transitions.kind, 'depart');
});

test('powrót P2a do układu strony: bez przeładowania, Atlas w rogu wejścia, tryb system', () => {
  const m = make('sol');
  m.zm.requestDepart(0, { x: 5.75e6, y: -5.75e6 });
  frames(m.zm, 1);
  const st = m.zm.state;
  setZoneAutopilotSystem(st, sector.indexOf.get('sol'));
  // statek już tuż przy punkcie NE (wylot) — autopilot zawraca do najbliższego punktu skoku
  for (let i = 0; i < 60 * 40 && !st.jumpActive; i++) m.zm.frame(1 / 60, 1 / 60, null);
  assert.ok(st.jumpActive && sector.systems[st.jump.index].id === 'sol');
  assert.equal(m.zm.requestArrive(), null);
  frames(m.zm, 0.5);
  assert.equal(m.zm.mode, 'system');
  assert.ok(m.log.some((l) => l.startsWith('unfreeze:')));
  assert.equal(m.zm.state.player.active, false);
  assert.equal(m.zm.saveLocation().kind, 'system');
  assert.equal(m.zm.saveLocation().corner, st.jump.corner);
});

test('przylot P2b do innego układu: hold → zapis i przeładowanie (bez odmrożenia), pełny bak w rdzeniu', () => {
  const m = make('sol');
  m.zm.requestDepart(0, { x: 5.75e6, y: -5.75e6 });
  frames(m.zm, 1);
  const st = m.zm.state;
  const ac = sector.byId.get('alfa-centauri');
  const p = jumpPointPosition(ac, 1, { x: 0, y: 0 });
  st.ship.x = p.x; st.ship.y = p.y; st.ship.vx = 0; st.ship.vy = 0;
  st.ship.fuel = 30;
  m.zm.frame(1 / 60, 1 / 60, null);
  assert.ok(st.jumpActive);
  m.zm.requestArrive();
  frames(m.zm, 0.6);
  assert.ok(m.log.includes('reload:alfa-centauri:1'));
  assert.ok(!m.log.some((l) => l.startsWith('unfreeze')));
  assert.equal(m.zm.transitions.phase, 'hold', 'hold trwa do przeładowania');
  assert.equal(st.ship.fuel, 100);
  assert.equal(st.lastSystemId, 'alfa-centauri');
});

test('strona po przeładowaniu: przejście od hold, `in` po pierwszych klatkach, podpis przylotu', () => {
  const m = make('alfa-centauri');
  m.zm.resumeTransition({ kind: 'arrive', seed: 3, params: { systemId: 'alfa-centauri', corner: 1, reload: true, targetName: 'Alfa Centauri' } });
  assert.equal(m.zm.transitions.phase, 'hold');
  assert.equal(m.zm.transitions.cover, 1);
  frames(m.zm, 1);
  assert.equal(m.zm.transitions.active, false);
  assert.ok(m.log.includes('arrived:alfa-centauri'));
  assert.equal(m.zm.entryCorner, 1);
  assert.equal(m.zm.mode, 'system');
});

test('mapa gwiezdna P3 z układu: mapOpen / mapClose przez fade, gra w trybie system; wyznacz kurs', () => {
  const m = make('sol');
  m.zm.toggleMap();
  frames(m.zm, 0.5);
  assert.equal(m.zm.map.open, true);
  assert.equal(m.zm.mode, 'system');
  assert.equal(m.zm.inputZone, true);
  m.zm.select(sector.indexOf.get('tau-ceti'));
  assert.equal(m.zm.plotRoute().targetId, 'tau-ceti');
  frames(m.zm, 0.5);
  m.zm.toggleMap();
  frames(m.zm, 1);
  assert.equal(m.zm.map.open, false);
  assert.equal(m.zm.state.route.targetId, 'tau-ceti');
});

test('zaczep bitwy: przechwycenie i atak gracza wołają encounter (etap 2)', () => {
  const m = make(null);
  m.zm.startFreshVoid();
  assert.equal(m.zm.mode, 'zone');
  assert.equal(m.zm.saveSystemId(), 'sol');
  const f = m.zm.state.fleets.fleets.find((x) => x.kind === 'pirate');
  f.mode = 2; f.x = m.zm.state.ship.x + 0.1; f.y = m.zm.state.ship.y;
  assert.ok(m.zm.attack());
  assert.ok(m.log.includes(`enc:${f.id}:player`));
});

test('styk 1B: fillZoneViewState — płaskie tablice flot z ekstrapolacją reszty kroku, pola spoza widoku pominięte', async () => {
  const { fillZoneViewState } = await import('../src/game/zone/zoneViewFill.js');
  const m = make(null);
  m.zm.startFreshVoid();
  m.zm.frame(1 / 60, 1 / 60, { thrust: 1, turn: 0, burn: false, manual: true });
  const st = m.zm.state;
  const n = st.fleets.fleets.length;
  const view = {
    time: 0, camX: 0, camY: 0, zoom: 0, viewW: 0, viewH: 0, ship: { x: 0, y: 0, heading: 0, speed: 0, drive: 0, burn: 0, visible: 0 },
    fleetX: new Float32Array(n), fleetY: new Float32Array(n), fleetMode: new Uint8Array(n), fleetVisible: new Uint8Array(n),
    fleetChase: new Uint8Array(n), explore: new Uint8Array(sector.systems.length), routeTarget: -1, selected: -1
  };
  const keys = Object.keys(view).sort();
  fillZoneViewState(view, m.zm, 1600, 900);
  assert.deepEqual(Object.keys(view).sort(), keys, 'bez nowych pól');
  assert.equal(view.ship.visible, 1);
  assert.equal(view.viewW, 1600);
  const f = st.fleets.fleets.find((x) => x.vx !== 0) || st.fleets.fleets[3];
  const i = st.fleets.fleets.indexOf(f);
  assert.equal(view.fleetX[i], Math.fround(f.x + f.vx * st.fleets.acc));
  assert.equal(view.explore[sector.indexOf.get('sol')], 3);
});

test('rekord przejścia: pola płaskie dla obrazu (kierunek, barwa, przeładowanie)', () => {
  const m = make('sol');
  m.zm.requestDepart(0, { x: 5.75e6, y: -5.75e6 });
  const tr = m.zm.transition;
  assert.ok(Math.abs(tr.dirX - Math.SQRT1_2) < 1e-9 && Math.abs(tr.dirY + Math.SQRT1_2) < 1e-9);
  assert.deepEqual([tr.tintR, tr.tintG, tr.tintB, tr.reload], [1, 1, 1, 0]);
  assert.equal(typeof tr.cover, 'number');
});

test('przegląd 1A (1): warunki wylotu sprawdzane od nowa — w czekaniu na pokład i w fazie out; odmowa przerywa przejście', () => {
  let blockers = { ...OK };
  const m = make('sol', {});
  // podmiana warunków w biegu (hak czyta zmienną)
  const zm = createZoneMode({ sector, pageSystemId: 'sol', hooks: { departBlockers: () => blockers, craftAboard: () => aboard, message: (t) => msgs.push(t) }, fx: createTransitionFx() });
  const msgs = [];
  let aboard = false;
  zm.setState(createZoneState(sector));
  assert.equal(zm.requestDepart(0, { x: 5.75e6, y: -5.75e6 }), null);
  assert.ok(zm.pendingDepart, 'czeka na pokład');
  blockers = { ...OK, massLocked: true };
  zm.frame(1 / 60, 1 / 60, null);
  assert.equal(zm.pendingDepart, null);
  assert.ok(msgs.some((t) => /PRZERWANY — .*BLOKADA MASY/.test(t)));
  // w fazie out: start, potem zmiana warunków → abort, tryb układu
  blockers = { ...OK };
  aboard = true;
  zm.requestDepart(0, { x: 5.75e6, y: -5.75e6 });
  assert.equal(zm.transitions.phase, 'out');
  blockers = { ...OK, stableFlight: false };
  zm.frame(1 / 60, 1 / 60, null);
  assert.equal(zm.transitions.active, false);
  assert.equal(zm.mode, 'system');
  assert.ok(m);
});

test('przegląd 1A (2): wyjątek haka w hold — przejście przerwane, tryb sprzed przejścia, zakrycie zdjęte', () => {
  const log = [];
  const zm = createZoneMode({
    sector, pageSystemId: 'sol', fx: createTransitionFx(),
    hooks: {
      departBlockers: () => OK, craftAboard: () => true,
      freezeWorld: () => { throw new Error('atrapa: zamrożenie padło'); },
      setZoneView: (on) => log.push(`view:${on}`), showGameUi: (on) => log.push(`ui:${on}`), message: (t) => log.push(t)
    }
  });
  zm.setState(createZoneState(sector));
  const err = console.error;
  console.error = () => {};
  try {
    zm.requestDepart(0, { x: 5.75e6, y: -5.75e6 });
    frames(zm, 0.5);
  } finally { console.error = err; }
  assert.equal(zm.transitions.active, false);
  assert.equal(zm.transitions.cover, 0);
  assert.equal(zm.mode, 'system');
  assert.ok(log.includes('view:false') && log.includes('ui:true'));
  assert.ok(log.some((t) => /PRZEJŚCIE PRZERWANE/.test(t)));
});

test('przegląd 1A (9): nakładka strefy w ustalonej klatce nie formatuje liczb ani nie buduje tablic i napisów (HUD, karta mapy, dziennik)', async () => {
  const { createZoneOverlay } = await import('../src/ui/zone/zoneOverlay.js');
  const m = make(null);
  m.zm.startFreshVoid();
  m.zm.state.route = { targetId: 'alfa-centauri' };
  m.zm.state.log.push({ t: 95, text: 'wpis', cls: '' });
  const ov = createZoneOverlay(sector);
  ov.nebulaCanvas = {}; ov._nebulaReady = true;
  const noop = () => {};
  const metrics = { width: 80 };
  const texts = [];
  const ctx = {
    save: noop, restore: noop, setTransform: noop, fillRect: noop, strokeRect: noop, drawImage: noop, beginPath: noop,
    moveTo: noop, lineTo: noop, closePath: noop, arc: noop, fill: noop, stroke: noop, setLineDash: noop, clearRect: noop,
    fillText: (t) => { texts.push(t); }, measureText: () => metrics
  };
  const o = { W: 1600, H: 900, dpr: 1, gpuImage: false, mouseX: 700, mouseY: 400, keys: { jump: 'Enter', map: 'M', scan: 'X', attack: 'F', route: 'R', autopilot: 'T' } };
  m.zm.state.ship.vx = 0; m.zm.state.ship.vy = 0;
  // liczniki metod, które tworzą napisy i tablice (formatowanie, map / slice / join, padStart)
  const counted = [[Number.prototype, 'toFixed'], [Number.prototype, 'toLocaleString'], [String.prototype, 'padStart'],
    [String.prototype, 'replace'], [Array.prototype, 'map'], [Array.prototype, 'slice'], [Array.prototype, 'join']];
  const steady = (label) => {
    ov.draw(ctx, m.zm, o);   // klatka pieczenia
    const calls = {};
    const saved = counted.map(([obj, k]) => { const f = obj[k]; obj[k] = function (...a) { calls[k] = (calls[k] || 0) + 1; return f.apply(this, a); }; return f; });
    try {
      texts.length = 0;
      for (let i = 0; i < 5; i++) ov.draw(ctx, m.zm, o);
    } finally { counted.forEach(([obj, k], j) => { obj[k] = saved[j]; }); }
    assert.deepEqual(calls, {}, `${label}: ${JSON.stringify(calls)}`);
    assert.ok(texts.length > 5, `${label}: coś narysowano`);
  };
  steady('lot');
  m.zm.toggleMap();
  m.zm.select(sector.indexOf.get('tau-ceti'));
  steady('mapa');
});

test('obraz strefy niegotowy (ZoneView.ready === false): hold wylotu i otwarcia mapy trzyma zakrycie, limit awaryjny', () => {
  let ready = false;
  const m = make('sol', { hooks: { viewReady: () => ready } });
  assert.equal(m.zm.requestDepart(0, { x: 5.75e6, y: -5.75e6 }), null);
  frames(m.zm, 1.5);
  // praca hold zrobiona (tryb strefy, scena włączona), zakrycie trzyma do gotowości obrazu
  assert.equal(m.zm.mode, 'zone');
  assert.ok(m.log.includes('view:true'));
  assert.equal(m.zm.transitions.phase, 'hold');
  assert.equal(m.zm.transitions.cover, 1);
  ready = true;
  frames(m.zm, 0.6);
  assert.equal(m.zm.transitions.active, false);

  // podgląd mapy z układu (mapOpen) — to samo
  ready = false;
  const p = make('sol', { hooks: { viewReady: () => ready } });
  p.zm.toggleMap();
  frames(p.zm, 1);
  assert.equal(p.zm.map.open, true);
  assert.equal(p.zm.transitions.kind, 'mapOpen');
  assert.equal(p.zm.transitions.phase, 'hold');
  ready = true;
  frames(p.zm, 0.6);
  assert.equal(p.zm.transitions.active, false);

  // obraz nie wstaje wcale: po limicie zwolnienie (gra nie zostaje pod zakryciem)
  const q = make('sol', { hooks: { viewReady: () => false } });
  q.zm.requestDepart(0, { x: 5.75e6, y: -5.75e6 });
  const warn = console.warn;
  let warned = 0;
  console.warn = () => { warned++; };
  try { frames(q.zm, ZONE_VIEW_WAIT_S + 1, null, 1 / 20); } finally { console.warn = warn; }
  assert.equal(q.zm.transitions.active, false);
  assert.equal(q.zm.mode, 'zone');
  assert.ok(warned >= 1);

  // bez haka (albo bez pola `ready`) — gotowy od razu, jak dotąd
  const r = make('sol', { hooks: { viewReady: undefined } });
  r.zm.requestDepart(0, { x: 5.75e6, y: -5.75e6 });
  frames(r.zm, 1);
  assert.equal(r.zm.transitions.active, false);
});
