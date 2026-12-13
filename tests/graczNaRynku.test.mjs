import test from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_ACTIONS, KEYDOWN_ORDER, KEYBOARD_LAYOUT } from '../src/input/inputActions.js';
import { createCicTradeLayer, formatTons, CREW_COLOR } from '../src/ui/cicTradeLayer.js';

// Gracz na rynku (E7): klawisz komputera handlowego w CIC i sama warstwa handlu. Worker (zapis / wczytanie /
// oferta / agregat) — scripts/tests/economySave.test.mjs.

test('komputer handlowy: H w CIC przed zwiadem i dronem', () => {
  assert.ok(INPUT_ACTIONS.some(action => action.id === 'cic.trade' && action.ctx.includes('cic')));
  assert.deepEqual(KEYBOARD_LAYOUT['cic.trade'], ['KeyH']);
  const order = KEYDOWN_ORDER;
  assert.ok(order.indexOf('cic.trade') >= 0 && order.indexOf('cic.trade') < order.indexOf('ship.scout')
    && order.indexOf('cic.trade') < order.indexOf('tgt.drone'), 'H w CIC nie odpala zwiadu ani drona');
});

test('warstwa handlu: dane na żądanie, rysunek tras i portów, panel', async () => {
  assert.equal(formatTons(840), '840 t');
  assert.equal(formatTons(2400), '2,4 kt');
  let calls = 0;
  const summary = {
    routes: [{ from: 'mercury', to: 'earth', courses: 12, tons: 2400, value: 9000, main: 'iron_ore' }],
    ports: [
      { id: 'mercury', name: 'Merkury', x: 0, y: 0, buy: [{ id: 'iron_ore', price: 9, units: 500 }], sell: [] },
      { id: 'earth', name: 'Ziemia', x: 1000, y: 0, buy: [], sell: [{ id: 'iron_ore', price: 14, units: 300 }] }
    ],
    resources: [{ id: 'iron_ore', tons: 2400 }],
    opportunities: [{ id: 'iron_ore', from: 'mercury', to: 'earth', units: 100, buy: 9, sell: 14, gross: 500 }],
    mining: { courses: 3, tons: 300 },
    totals: { courses: 12, routes: 1, tons: 2400 }
  };
  const layer = createCicTradeLayer({ request: () => { calls++; return Promise.resolve(summary); } });
  layer.update(0);
  assert.equal(calls, 0, 'wyłączona warstwa nie pyta workera');
  layer.setEnabled(true);
  layer.update(0);
  await Promise.resolve();
  await Promise.resolve();
  layer.update(100);
  assert.equal(calls, 1, 'następne pytanie dopiero po refreshMs');
  assert.equal(layer.stats().routes, 1);
  const ops = [];
  const ctx = new Proxy({}, {
    get: (target, prop) => (prop in target ? target[prop] : (...args) => ops.push(prop)),
    set: (target, prop, value) => { target[prop] = value; return true; }
  });
  globalThis.OffscreenCanvas ??= class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return ctx; } };
  ctx.measureText = () => ({ width: 40 });
  layer.draw(ctx, 800, 600, (x, y) => ({ x: 100 + x * 0.5, y: 300 + y * 0.5 }));
  assert.ok(ops.includes('stroke') && ops.includes('drawImage'), 'trasa i podpisy');
  const bottom = layer.drawPanel(ctx, 800, 20, 430);
  assert.ok(bottom > 20, 'panel pod panelem CIC');
});

test('warstwa handlu (W5): trasy ludzi osobnym kolorem, obsada portów, zakładnicy pod mgłą wojny', async () => {
  const summary = {
    routes: [],
    ports: [
      { id: 'earth', name: 'Ziemia', x: 0, y: 0, buy: [], sell: [], crew: { need: 68000, stored: 70000, ratio: 1, source: true, hostages: 0 } },
      { id: 'venus', name: 'Wenus', x: 1000, y: 0, buy: [], sell: [], crew: { need: 20000, stored: 9000, ratio: 0.45, source: false, hostages: 0 } },
      { id: 'gniazdo', name: 'Gniazdo', x: 2000, y: 0, buy: [], sell: [], crew: { need: 1000, stored: 300, ratio: 0.3, hideout: true, hostages: 640 } }
    ],
    resources: [], opportunities: [], mining: { courses: 0, tons: 0 }, totals: { courses: 0, routes: 0, tons: 0 },
    crew: {
      courses: 3, people: 1500, returningCourses: 1, returningPeople: 600, hostages: 640,
      routes: [{ from: 'earth', to: 'venus', returning: false, courses: 3, people: 1500 },
        { from: 'venus', to: 'earth', returning: true, courses: 1, people: 600 }]
    }
  };
  const layer = createCicTradeLayer({ request: () => Promise.resolve(summary) });
  layer.setEnabled(true);
  layer.update(0);
  await Promise.resolve();
  await Promise.resolve();
  const stats = layer.stats();
  assert.equal(stats.crewRoutes, 2);
  assert.equal(stats.crewPeople, 1500);
  assert.equal(stats.lowCrewPorts, 1, 'kryjówka nie liczy się jako port z brakami');
  const strokes = [];
  const texts = [];
  const ctx = new Proxy({}, {
    get: (target, prop) => (prop in target ? target[prop] : (...args) => {
      if (prop === 'stroke') strokes.push(target.strokeStyle);
      if (prop === 'fillText') texts.push(args[0]);
    }),
    set: (target, prop, value) => { target[prop] = value; return true; }
  });
  // Stemple i panel piszą na własnych płótnach — tu wszystkie idą do jednego kontekstu z zapisem napisów.
  const previousCanvas = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return ctx; } };
  ctx.measureText = () => ({ width: 40 });
  layer.draw(ctx, 800, 600, (x, y) => ({ x: 100 + x * 0.2, y: 300 + y * 0.2 }));
  assert.ok(strokes.includes(CREW_COLOR), 'trasy ludzi własnym kolorem');
  assert.ok(strokes.includes('#f87171'), 'obsada < 50% — czerwony pierścień');
  assert.ok(texts.some(t => /⛓ 640/.test(t)), 'zakładnicy w rozpoznanej kryjówce');
  texts.length = 0;
  layer.setHiddenTest(id => id === 'gniazdo');
  layer.draw(ctx, 800, 600, (x, y) => ({ x: 100 + x * 0.2, y: 300 + y * 0.2 }));
  assert.ok(!texts.some(t => /⛓/.test(t)), 'kryjówka pod mgłą wojny bez znacznika');
  texts.length = 0;
  layer.drawPanel(ctx, 800, 20, 430);
  assert.ok(texts.some(t => /^LUDZIE W DRODZE 1500 os\./.test(t)), 'panel: ludzie w drodze');
  assert.ok(texts.some(t => /^OBSADA < 80%: Wenus 45%/.test(t)), 'panel: porty z brakami obsady');
  assert.ok(!texts.some(t => /ZAKŁADNICY/.test(t)), 'panel: zakładnicy tylko z rozpoznanych kryjówek');
  globalThis.OffscreenCanvas = previousCanvas;
});
