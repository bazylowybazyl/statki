// Strefa w grze (etap 1A): kontroler trybu strony — wylot (P1) bez przeładowania, powrót do układu strony (P2a),
// przylot do innego układu z przeładowaniem (P2b), mapa gwiezdna (P3), zaczep spotkania (src/game/zone/zoneMode.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSector } from '../src/game/sector/sectorGen.js';
import { jumpPointPosition, cornerAngle, ZONE } from '../src/game/sector/sectorZone.js';
import { createZoneState, setZoneAutopilotSystem } from '../src/game/zone/zoneState.js';
import { createZoneMode, ZONE_VIEW_WAIT_S } from '../src/game/zone/zoneMode.js';
import { createTransitionFx } from '../src/game/zone/zoneTransitions.js';

const sector = generateSector({ seed: 1 });
const OK = { massLocked: false, campaign: false };
/** Kąty rogów NE / NW wokół gwiazdy (granica układu: wylot pod tym samym kątem). */
const NE = cornerAngle(0);
const NW = cornerAngle(1);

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
/**
 * Atak gracza przez rozmowę (spotkania flot — src/game/zone/zoneContact.js): kontakt z najbliższą bandą w drodze i
 * wybór „Atakuj” (banda, która goni — „Walcz”). Zwraca true, gdy wybór ruszył bitwę.
 */
function attackViaContact(zm, fleet = null) {
  const st = zm.state;
  let best = fleet ? st.fleets.fleets.indexOf(fleet) : -1;
  let bd = Infinity;
  if (!fleet) st.fleets.fleets.forEach((f, i) => {
    if (f.kind !== 'pirate' || f.mode === 0 || f.mode === 6) return;
    const d = (f.x - st.ship.x) ** 2 + (f.y - st.ship.y) ** 2;
    if (d < bd) { bd = d; best = i; }
  });
  // banda mogła dopaść Atlasa sama (przechwycenie → rozmowa już otwarta) — wtedy „Walcz” w tej rozmowie
  if (!zm.contact && (best < 0 || !zm.openContact(best, 'player'))) return false;
  const r = zm.contactChoose(zm.contact.demands ? 'fight' : 'attack');
  return !!r && r.action === 'battle';
}

test('wylot P1 przez granicę: warunek twardy → odmowa; wylot — hold zamraża świat, tryb strefy za okręgiem pod tym samym kątem', () => {
  const { zm, log } = make('sol', { blockers: { massLocked: true } });
  assert.match(zm.requestDepart(NE, NE), /BLOKADA MASY/);
  assert.equal(zm.transitions.active, false);
  const m = make('sol');
  assert.equal(m.zm.requestDepart(NE, NE), null);
  assert.equal(m.zm.transitions.kind, 'depart');
  assert.deepEqual(m.log.slice(0, 2), ['charge', 'ui:false']);
  frames(m.zm, 0.5);
  assert.equal(m.zm.mode, 'zone');
  assert.ok(m.log.includes('freeze') && m.log.includes('view:true'));
  assert.equal(m.zm.state.player.active, true);
  const sol = sector.byId.get('sol');
  assert.ok(m.zm.state.ship.x > sol.x && m.zm.state.ship.y < sol.y, 'za granicą pod kątem NE');
  const dx = m.zm.state.ship.x - sol.x;
  const dy = m.zm.state.ship.y - sol.y;
  assert.ok(Math.abs(Math.atan2(dy, dx) - NE) < 1e-9, 'ten sam kąt θ');
  assert.ok(Math.hypot(dx, dy) > ZONE.jumpRadius, 'za okręgiem układu w strefie');
  assert.equal(m.zm.saveSystemId(), 'sol');
  assert.deepEqual(m.zm.saveLocation(), { kind: 'zone' });
  frames(m.zm, 0.5);
  assert.equal(m.zm.transitions.active, false);
  assert.ok(log.length > 0);
});

test('wylot czeka na powrót fregaty / eskadr na pokład (charge po powrocie)', () => {
  const m = make('sol');
  m.setAboard(false);
  assert.equal(m.zm.requestDepart(NW, NW), null);
  assert.ok(m.log.includes('recall'));
  assert.equal(m.zm.transitions.active, false);
  frames(m.zm, 0.2);
  assert.equal(m.zm.transitions.active, false);
  m.setAboard(true);
  frames(m.zm, 0.05);
  assert.equal(m.zm.transitions.kind, 'depart');
});

test('powrót P2a do układu strony BEZ KLAWISZA: wlot do okręgu Słońca → przylot, Atlas pod kątem wlotu, tryb system', () => {
  const m = make('sol');
  m.zm.requestDepart(NE, NE);
  frames(m.zm, 1);
  const st = m.zm.state;
  assert.equal(m.zm.mode, 'zone');
  setZoneAutopilotSystem(st, sector.indexOf.get('sol'));
  // autopilot (T) zawraca do okręgu Słońca: punkt w środku okręgu — lot przecina granicę i przylot rusza sam
  for (let i = 0; i < 60 * 60 && m.zm.mode !== 'system'; i++) m.zm.frame(1 / 60, 1 / 60, null);
  assert.equal(m.zm.mode, 'system');
  const u = m.log.find((l) => l.startsWith('unfreeze:'));
  assert.ok(u, 'odmrożenie świata strony');
  const th = Number(u.slice('unfreeze:'.length));
  assert.ok(Math.abs(Math.atan2(Math.sin(th - NE), Math.cos(th - NE))) < 0.35, `wlot przy kącie wylotu (${th})`);
  assert.equal(st.player.active, false);
  const loc = m.zm.saveLocation();
  assert.equal(loc.kind, 'system');
  assert.equal(loc.angle, th);
  assert.equal(m.zm.transition.params.angle, th);
  assert.ok(Math.cos(m.zm.transition.params.heading - th) <= 1e-9, 'kurs Atlasa do środka');
});

test('granica w strefie: w okręgu w ruchu od niego — bez przylotu; wlot do środka — przylot bez klawisza pod kątem wlotu', async () => {
  const { zoneBoundaryCrossing } = await import('../src/game/sector/sectorZone.js');
  const m = make(null);
  m.zm.startFreshVoid();
  const st = m.zm.state;
  const i = sector.systems.findIndex((s, k) => st.exploration.level[k] >= 1 && s.id !== 'sol');
  const s = sector.systems[i];
  const place = (inward) => {
    const r = ZONE.jumpRadius - 0.01;
    st.ship.x = s.x + r; st.ship.y = s.y; st.ship.heading = inward ? Math.PI : 0;
    st.ship.vx = inward ? -0.05 : 0.05; st.ship.vy = 0; st.ship.speed = 0.05; st.ship.drive = 0; st.autopilot = null;
  };
  // wykrywanie wlotu: w okręgu i w ruchu do środka; poza okręgiem albo od środka — nic (nieznany układ wlotu nie
  // daje — strefa sprawdza poziom eksploracji; w zasięgu okręgu czujniki i tak odsłaniają gwiazdę)
  const near = { index: i, dist: ZONE.jumpRadius - 0.01 };
  assert.ok(zoneBoundaryCrossing(sector, s.x + 0.59, s.y, -0.05, 0, Math.PI, near, {}));
  assert.equal(zoneBoundaryCrossing(sector, s.x + 0.59, s.y, 0.05, 0, 0, near, {}), null);
  assert.equal(zoneBoundaryCrossing(sector, s.x + 0.7, s.y, -0.05, 0, Math.PI, { index: i, dist: 0.7 }, {}), null);
  place(false);
  m.zm.frame(1 / 60, 1 / 60, null);
  assert.equal(m.zm.transitions.active, false, 'ruch od okręgu — bez przylotu');
  place(true);
  m.zm.frame(1 / 60, 1 / 60, null);
  assert.equal(m.zm.transitions.kind, 'arrive');
  const p = m.zm.transition.params;
  assert.equal(p.systemId, s.id);
  assert.ok(Math.abs(p.angle) < 1e-6, 'kąt wlotu θ = 0');
  assert.ok(Math.abs(Math.cos(p.heading) + 1) < 1e-9, 'kurs do środka');
  assert.equal(p.reload, true, 'strona pustki — przeładowanie');
});

test('przylot P2b do innego układu: hold → zapis i przeładowanie (bez odmrożenia), pełny bak w rdzeniu', () => {
  const m = make('sol');
  m.zm.requestDepart(NE, NE);
  frames(m.zm, 1);
  const st = m.zm.state;
  const ac = sector.byId.get('alfa-centauri');
  // statek strefy tuż za okręgiem Alfa Centauri pod kątem rogu NW, w ruchu do środka — przylot bez klawisza
  const r = ZONE.jumpRadius + 0.004;
  st.ship.x = ac.x + Math.cos(NW) * r; st.ship.y = ac.y + Math.sin(NW) * r;
  st.ship.heading = NW + Math.PI; st.ship.vx = Math.cos(NW + Math.PI) * 0.1; st.ship.vy = Math.sin(NW + Math.PI) * 0.1;
  st.ship.speed = 0.1; st.autopilot = null;
  st.ship.fuel = 30;
  m.zm.frame(1 / 60, 1 / 60, null);
  assert.ok(st.jumpActive, 'przy granicy układu');
  frames(m.zm, 0.8);
  const rl = m.log.find((l) => l.startsWith('reload:alfa-centauri:'));
  assert.ok(rl, 'przeładowanie w Alfa Centauri');
  assert.ok(Math.abs(Number(rl.split(':')[2]) - NW) < 0.05, 'kąt wlotu ≈ NW');
  assert.ok(!m.log.some((l) => l.startsWith('unfreeze')));
  assert.equal(m.zm.transitions.phase, 'hold', 'hold trwa do przeładowania');
  assert.equal(st.ship.fuel, 100);
  assert.equal(st.lastSystemId, 'alfa-centauri');
});

test('strona po przeładowaniu: przejście od hold, `in` po pierwszych klatkach, podpis przylotu', () => {
  const m = make('alfa-centauri');
  m.zm.resumeTransition({ kind: 'arrive', seed: 3, params: { systemId: 'alfa-centauri', angle: 2.3, heading: -0.8, reload: true, targetName: 'Alfa Centauri' } });
  assert.equal(m.zm.transitions.phase, 'hold');
  assert.equal(m.zm.transitions.cover, 1);
  frames(m.zm, 1);
  assert.equal(m.zm.transitions.active, false);
  assert.ok(m.log.includes('arrived:alfa-centauri'));
  assert.equal(m.zm.entryAngle, 2.3);
  assert.equal(m.zm.saveLocation().angle, 2.3);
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

test('zaczep bitwy: atak gracza na bandę → przejście intercept (P4), na stronie pustki hold buduje bitwę', () => {
  const calls = [];
  const m = make(null, { hooks: { battleBegin: (b) => { calls.push(b); return true; } } });
  m.zm.startFreshVoid();
  assert.equal(m.zm.mode, 'zone');
  assert.equal(m.zm.saveSystemId(), 'sol');
  const f = m.zm.state.fleets.fleets.find((x) => x.kind === 'pirate');
  f.mode = 2; f.x = m.zm.state.ship.x + 0.1; f.y = m.zm.state.ship.y;
  assert.ok(attackViaContact(m.zm));
  assert.equal(m.zm.transitions.kind, 'intercept');
  const tr = m.zm.transitions.current;
  assert.ok(tr.dirX > 0.99 && Math.abs(tr.dirY) < 1e-6, 'kierunek bandy od Atlasa');
  assert.ok(tr.tintR > 0.9 && tr.tintG < 0.4, 'barwa bandy');
  assert.equal(tr.reload, 0);
  frames(m.zm, 1);
  assert.equal(m.zm.mode, 'battle');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].fleetId, f.id);
  assert.equal(calls[0].initiator, 'player');
  assert.equal(m.zm.worldFrozen, false);
  assert.equal(m.zm.state.player.active, false, 'gracz poza strefą — banda go nie goni');
  assert.ok(m.log.includes('view:false'));
  const loc = m.zm.saveLocation();
  assert.equal(loc.kind, 'battle');
  assert.equal(loc.fleetId, f.id);
  assert.equal(loc.x, calls[0].x);
  assert.equal(m.zm.transitions.active, false);
});

test('przechwycenie na stronie UKŁADU: hold zapisuje spotkanie i przeładowuje (świat strony stoi)', () => {
  const reloads = [];
  const m = make('sol', { hooks: { reloadIntoBattle: (b, tr) => reloads.push({ b, kind: tr.kind }) } });
  m.zm.requestDepart(NE, NE);
  frames(m.zm, 1);
  assert.equal(m.zm.mode, 'zone');
  const f = m.zm.state.fleets.fleets.find((x) => x.kind === 'pirate');
  f.mode = 2; f.x = m.zm.state.ship.x; f.y = m.zm.state.ship.y - 0.05;
  assert.equal(m.zm.beginEncounter(f.id, 'pirate'), true);
  assert.equal(m.zm.transitions.current.reload, 1);
  frames(m.zm, 1);
  assert.equal(reloads.length, 1);
  assert.equal(reloads[0].kind, 'intercept');
  assert.equal(reloads[0].b.initiator, 'pirate');
  assert.equal(m.zm.mode, 'zone', 'tryb strony bez zmian do przeładowania');
  assert.deepEqual(m.zm.battleLocation(reloads[0].b).kind, 'battle');
  // w trakcie przejścia drugi zaczep — odmowa
  assert.equal(m.zm.beginEncounter(f.id, 'pirate'), false);
});

test('skok z pola bitwy (P5): odmowa przy wrogu < 30 km, czekanie na pokład, wynik do flot sektora, statek strefy nad miejscem bitwy', () => {
  let near = true;
  let aboard = true;
  let end = { outcome: 'escape', destroyed: 2, heading: 1.2 };
  const m = make(null, { hooks: {
    battleBegin: () => true, disengageBlockers: () => ({ dead: false, enemyNear: near }), battleResult: () => end,
    craftAboard: () => aboard
  } });
  m.zm.startFreshVoid();
  const f = m.zm.state.fleets.fleets.find((x) => x.kind === 'pirate');
  f.mode = 2; f.x = m.zm.state.ship.x + 0.1; f.y = m.zm.state.ship.y;
  const bx = m.zm.state.ship.x;
  const by = m.zm.state.ship.y;
  attackViaContact(m.zm);
  frames(m.zm, 1);
  assert.equal(m.zm.mode, 'battle');
  assert.match(m.zm.requestDisengage(), /30 KM/);
  assert.equal(m.zm.transitions.active, false);
  near = false;
  aboard = false;
  assert.equal(m.zm.requestDisengage(), null);
  assert.equal(m.zm.pendingDisengage, true);
  assert.ok(m.log.includes('recall'));
  frames(m.zm, 0.2);
  assert.equal(m.zm.transitions.active, false);
  aboard = true;
  frames(m.zm, 0.05);
  assert.equal(m.zm.transitions.kind, 'disengage');
  // wróg wraca bliżej niż 30 km w fazie out — skok przerwany
  near = true;
  frames(m.zm, 0.1);
  assert.equal(m.zm.transitions.active, false);
  assert.equal(m.zm.mode, 'battle');
  near = false;
  m.zm.requestDisengage();
  frames(m.zm, 1);
  assert.equal(m.zm.mode, 'zone');
  assert.equal(m.zm.battle, null);
  assert.equal(m.zm.worldFrozen, true);
  const sh = m.zm.state.ship;
  // po hold statek leci nurtem (≤ ~0,7 s × 0,19 ly/s) — start nad miejscem bitwy
  assert.ok(Math.hypot(sh.x - bx, sh.y - by) < 0.25, 'statek strefy nad miejscem bitwy');
  assert.ok(Math.abs(Math.atan2(sh.vy, sh.vx) - 1.2) < 1e-6, 'kurs Atlasa z pola');
  assert.equal(f.losses, 2, 'ucieczka: straty bandy');
  assert.ok(f.playerCooldown > m.zm.state.fleets.t, 'ucieczka: banda nie goni od razu');
  assert.ok(m.log.includes('freeze') && m.log.includes('view:true'));

  // zwycięstwo: banda GONE, straty 0
  const g = m.zm.state.fleets.fleets.find((x) => x.kind === 'pirate' && x !== f);
  g.mode = 2; g.x = m.zm.state.ship.x + 0.1; g.y = m.zm.state.ship.y;
  end = { outcome: 'victory', destroyed: 5, heading: 0 };
  frames(m.zm, 0.5);
  attackViaContact(m.zm, g);
  frames(m.zm, 1);
  assert.equal(m.zm.mode, 'battle');
  m.zm.requestDisengage();
  frames(m.zm, 1);
  assert.equal(m.zm.mode, 'zone');
  assert.equal(g.mode, 6, 'zwycięstwo: banda rozbita (GONE)');
  assert.equal(g.losses, 0);
});

test('bitwa od startu strony (zapis w bitwie) i przechwycenie wznowione po przeładowaniu; banda bez bitwy — lot dalej', () => {
  const m = make(null);
  const f = m.zm.state.fleets.fleets.find((x) => x.kind === 'pirate');
  const b = m.zm.enterBattleDirect({ kind: 'battle', x: 1, y: 2, heading: 0.5, fleetId: f.id, initiator: 'pirate', lastSystemId: 'sol' });
  assert.equal(m.zm.mode, 'battle');
  assert.equal(b.name, f.name);
  assert.deepEqual(m.zm.saveLocation(), { kind: 'battle', x: 1, y: 2, heading: 0.5, fleetId: f.id, initiator: 'pirate', lastSystemId: 'sol' });
  assert.ok(m.zm.resumeTransition({ kind: 'intercept', seed: 1, params: { fleetId: f.id } }));
  frames(m.zm, 1);
  assert.equal(m.zm.mode, 'battle', 'wznowione przechwycenie nie buduje bitwy drugi raz');
  assert.equal(m.zm.transitions.active, false);

  const n = make(null, { hooks: { battleBegin: () => false } });
  n.zm.startFreshVoid();
  const g = n.zm.state.fleets.fleets.find((x) => x.kind === 'pirate');
  g.mode = 2; g.x = n.zm.state.ship.x + 0.1; g.y = n.zm.state.ship.y;
  attackViaContact(n.zm);
  frames(n.zm, 1);
  assert.equal(n.zm.mode, 'zone');
  assert.equal(n.zm.battle, null);
  assert.ok(n.log.some((l) => /BEZ BITWY/.test(l)));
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

test('styk 1B: view.fleetFaction = fleetFactionIndex (indeks w CORE_FACTIONS, −1 bez frakcji) co klatkę', async () => {
  const { fillZoneViewState } = await import('../src/game/zone/zoneViewFill.js');
  const { fleetFactionIndex } = await import('../src/game/sector/sectorFleets.js');
  const { CORE_FACTIONS } = await import('../src/game/sector/sectorGen.js');
  const m = make(null);
  m.zm.startFreshVoid();
  const fl = m.zm.state.fleets.fleets;
  const pirate = fl.find((x) => x.kind === 'pirate');
  const trade = fl.find((x) => x.kind === 'trade' && CORE_FACTIONS.includes(x.faction));
  assert.equal(fleetFactionIndex(pirate), -1);
  assert.equal(fleetFactionIndex(null), -1);
  assert.equal(fleetFactionIndex(trade), CORE_FACTIONS.indexOf(trade.faction));
  const view = { fleetX: new Float32Array(fl.length), fleetFaction: new Int8Array(fl.length).fill(99) };
  fillZoneViewState(view, m.zm, 1600, 900);
  for (let i = 0; i < fl.length; i++) assert.equal(view.fleetFaction[i], fleetFactionIndex(fl[i]));
  // konwój zmienia frakcję z kursem — następna klatka widoku ma nową barwę
  const other = CORE_FACTIONS.find((x) => x !== trade.faction);
  trade.faction = other;
  fillZoneViewState(view, m.zm, 1600, 900);
  assert.equal(view.fleetFaction[fl.indexOf(trade)], CORE_FACTIONS.indexOf(other));
  // bez pola w widoku — nic nie dopisuje
  const bare = { fleetX: new Float32Array(fl.length) };
  fillZoneViewState(bare, m.zm, 1600, 900);
  assert.deepEqual(Object.keys(bare), ['fleetX']);
});

test('rekord przejścia: pola płaskie dla obrazu (kierunek, barwa gwiazdy układu, przeładowanie)', async () => {
  const { STAR_CLASSES } = await import('../src/game/sector/sectorStars.js');
  const { tintRgb } = await import('../src/game/zone/zoneTransitions.js');
  const m = make('sol');
  m.zm.requestDepart(NE, NE);
  const tr = m.zm.transition;
  assert.ok(Math.abs(tr.dirX - Math.SQRT1_2) < 1e-9 && Math.abs(tr.dirY + Math.SQRT1_2) < 1e-9);
  // wylot: barwa gwiazdy układu strony
  const sol = sector.byId.get('sol');
  assert.equal(tr.params.tint, STAR_CLASSES[sol.star].color);
  assert.deepEqual([tr.tintR, tr.tintG, tr.tintB], tintRgb(STAR_CLASSES[sol.star].color, [0, 0, 0]));
  assert.equal(tr.reload, 0);
  assert.equal(typeof tr.cover, 'number');
  // przylot do innego układu: barwa gwiazdy CELU (w parametrach — także w rekordzie sessionStorage)
  const z = make(null);
  z.zm.startFreshVoid();
  const ac = sector.byId.get('alfa-centauri');
  z.zm.state.ship.x = ac.x + ZONE.jumpRadius - 0.01; z.zm.state.ship.y = ac.y;
  z.zm.state.ship.vx = -0.05; z.zm.state.ship.vy = 0; z.zm.state.ship.heading = Math.PI; z.zm.state.autopilot = null;
  z.zm.frame(1 / 60, 1 / 60, null);
  assert.equal(z.zm.transitions.kind, 'arrive');
  assert.equal(z.zm.transition.params.tint, STAR_CLASSES[ac.star].color);
});

test('przegląd 1A (1): warunki wylotu sprawdzane od nowa — w czekaniu na pokład i w fazie out; odmowa przerywa przejście', () => {
  let blockers = { ...OK };
  const m = make('sol', {});
  // podmiana warunków w biegu (hak czyta zmienną)
  const zm = createZoneMode({ sector, pageSystemId: 'sol', hooks: { departBlockers: () => blockers, craftAboard: () => aboard, message: (t) => msgs.push(t) }, fx: createTransitionFx() });
  const msgs = [];
  let aboard = false;
  zm.setState(createZoneState(sector));
  assert.equal(zm.requestDepart(NE, NE), null);
  assert.ok(zm.pendingDepart, 'czeka na pokład');
  blockers = { ...OK, massLocked: true };
  zm.frame(1 / 60, 1 / 60, null);
  assert.equal(zm.pendingDepart, null);
  assert.ok(msgs.some((t) => /PRZERWANY — .*BLOKADA MASY/.test(t)));
  // w fazie out: start, potem zmiana warunków → abort, tryb układu
  blockers = { ...OK };
  aboard = true;
  zm.requestDepart(NE, NE);
  assert.equal(zm.transitions.phase, 'out');
  blockers = { ...OK, campaign: true };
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
    zm.requestDepart(NE, NE);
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
  assert.equal(m.zm.requestDepart(NE, NE), null);
  frames(m.zm, 1.5);
  // praca hold zrobiona (tryb strefy, scena włączona), zakrycie trzyma do gotowości obrazu
  assert.equal(m.zm.mode, 'zone');
  assert.ok(m.log.includes('view:true'));
  assert.equal(m.zm.transitions.phase, 'hold');
  assert.equal(m.zm.transitions.cover, 1);
  // statek strefy stoi pod zakryciem (bez dryfu od miejsca wylotu), zegar strefy idzie
  const sx = m.zm.state.ship.x;
  const ck = m.zm.state.clock;
  frames(m.zm, 1);
  assert.equal(m.zm.state.ship.x, sx);
  assert.ok(m.zm.state.clock > ck + 0.9);
  ready = true;
  frames(m.zm, 0.6);
  assert.equal(m.zm.transitions.active, false);
  assert.ok(m.zm.state.ship.x !== sx, 'po zwolnieniu lot dalej');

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
  q.zm.requestDepart(NE, NE);
  const warn = console.warn;
  let warned = 0;
  console.warn = () => { warned++; };
  try { frames(q.zm, ZONE_VIEW_WAIT_S + 1, null, 1 / 20); } finally { console.warn = warn; }
  assert.equal(q.zm.transitions.active, false);
  assert.equal(q.zm.mode, 'zone');
  assert.ok(warned >= 1);

  // bez haka (albo bez pola `ready`) — gotowy od razu, jak dotąd
  const r = make('sol', { hooks: { viewReady: undefined } });
  r.zm.requestDepart(NE, NE);
  frames(r.zm, 1);
  assert.equal(r.zm.transitions.active, false);
});

test('przegląd etapu 2 (5): wyjątek w hold skoku z pola — bitwa wraca w całości, sprzątnięcie nie ruszyło, wynik do flot raz', () => {
  let boom = true;
  let cleared = 0;
  const m = make(null, { hooks: {
    battleBegin: () => true, disengageBlockers: () => ({ dead: false, enemyNear: false }),
    battleResult: () => ({ outcome: 'escape', destroyed: 2, heading: 0.3 }),
    battleClear: () => { cleared++; },
    freezeWorld: () => { if (boom) throw new Error('hak zamrożenia'); }
  } });
  m.zm.startFreshVoid();
  const f = m.zm.state.fleets.fleets.find((x) => x.kind === 'pirate');
  f.mode = 2; f.x = m.zm.state.ship.x + 0.1; f.y = m.zm.state.ship.y;
  attackViaContact(m.zm);
  frames(m.zm, 1);
  assert.equal(m.zm.mode, 'battle');
  const battle = m.zm.battle;
  const err = console.error;
  console.error = () => {};
  try {
    m.zm.requestDisengage();
    frames(m.zm, 1);
  } finally { console.error = err; }
  assert.equal(m.zm.mode, 'battle', 'tryb bitwy wraca');
  assert.equal(m.zm.battle, battle, 'spotkanie w całości (skok do ponowienia)');
  assert.equal(cleared, 0, 'sprzątnięcie świata nie ruszyło (idzie na końcu)');
  assert.equal(m.zm.transitions.active, false);
  assert.equal(f.losses, 2, 'wynik zastosowany przed wyjątkiem');
  boom = false;
  assert.equal(m.zm.requestDisengage(), null);
  frames(m.zm, 1);
  assert.equal(m.zm.mode, 'zone');
  assert.equal(cleared, 1);
  assert.equal(f.losses, 2, 'wynik do flot tylko raz');
  assert.equal(m.zm.battle, null);
});

// Efekty etapu 3 wydłużą fazy (alarm ~1,2 s, ładowanie skoku ~2,5 s) — rejestr z dłuższymi fazami.
function longFx() {
  const fx = createTransitionFx();
  fx.register('intercept', { name: 'test-dlugi', durations: { charge: 1.2, out: 1.3, in: 0.5, settle: 0.5 } });
  fx.register('depart', { name: 'test-dlugi', durations: { charge: 2.5, out: 2.0, in: 0.5, settle: 0.5 } });
  fx.register('disengage', { name: 'test-dlugi', durations: { charge: 2.5, out: 1.5, in: 0.5, settle: 0.5 } });
  return fx;
}
function makeLong(pageSystemId, hooks = {}) {
  const log = [];
  const all = {
    departBlockers: () => ({ ...OK }), craftAboard: () => true, recallCraft: () => log.push('recall'),
    onDepartCharge: () => log.push('charge'), freezeWorld: () => log.push('freeze'), unfreezeWorld: () => log.push('unfreeze'),
    setZoneView: (on) => log.push(`view:${on}`), showGameUi: () => {}, message: (t) => log.push(`msg:${t}`),
    battleBegin: () => true, battleResult: () => ({ outcome: 'escape', destroyed: 0, heading: 0 }), battleClear: () => log.push('clear'),
    disengageBlockers: () => ({ dead: false, enemyNear: false }), ...hooks
  };
  const zm = createZoneMode({ sector, pageSystemId, voidPage: !pageSystemId, hooks: all, fx: longFx() });
  zm.setState(createZoneState(sector, { lastSystemId: pageSystemId || 'sol' }));
  return { zm, log };
}

test('przegląd etapu 2 (3): F5 w charge / out przechwycenia (długie fazy) — zapis `battle` z parametrów przejścia', () => {
  const m = makeLong(null);
  m.zm.startFreshVoid();
  const f = m.zm.state.fleets.fleets.find((x) => x.kind === 'pirate');
  f.mode = 2; f.x = m.zm.state.ship.x + 0.1; f.y = m.zm.state.ship.y;
  const sx = m.zm.state.ship.x;
  assert.ok(m.zm.beginEncounter(f.id, 'pirate'));
  frames(m.zm, 0.6);
  assert.equal(m.zm.transitions.phase, 'charge');
  let loc = m.zm.saveLocation();
  assert.equal(loc.kind, 'battle');
  assert.equal(loc.fleetId, f.id);
  assert.equal(loc.initiator, 'pirate');
  assert.equal(loc.x, sx);
  frames(m.zm, 1.0);
  assert.equal(m.zm.transitions.phase, 'out');
  loc = m.zm.saveLocation();
  assert.equal(loc.kind, 'battle');
  frames(m.zm, 1.5);
  assert.equal(m.zm.mode, 'battle');
  assert.equal(m.zm.saveLocation().kind, 'battle');
});

test('przegląd etapu 2 (6): POWRÓT skrzydła dopiero w hold (freezeWorld) — przerwany wylot / skok z pola w długim charge go nie wysyła', () => {
  let blocked = false;
  const a = makeLong('sol', { departBlockers: () => ({ ...OK, massLocked: blocked }) });
  assert.equal(a.zm.requestDepart(NE, NE), null);
  frames(a.zm, 1);
  assert.equal(a.zm.transitions.phase, 'charge');
  blocked = true;
  frames(a.zm, 0.2);
  assert.equal(a.zm.transitions.active, false, 'wylot przerwany w charge');
  assert.ok(!a.log.includes('freeze'), 'skrzydło nie dostało POWROTU');
  let near = false;
  const b = makeLong(null, { disengageBlockers: () => ({ dead: false, enemyNear: near }) });
  b.zm.startFreshVoid();
  const f = b.zm.state.fleets.fleets.find((x) => x.kind === 'pirate');
  f.mode = 2; f.x = b.zm.state.ship.x + 0.1; f.y = b.zm.state.ship.y;
  attackViaContact(b.zm);
  frames(b.zm, 4);
  assert.equal(b.zm.mode, 'battle');
  assert.equal(b.zm.requestDisengage(), null);
  frames(b.zm, 1.5);
  assert.equal(b.zm.transitions.phase, 'charge');
  near = true;
  frames(b.zm, 0.1);
  assert.equal(b.zm.transitions.active, false, 'skok przerwany w charge');
  assert.ok(!b.log.includes('freeze') && !b.log.includes('clear'), 'bitwa trwa ze skrzydłem');
  near = false;
  b.zm.requestDisengage();
  frames(b.zm, 6);
  assert.equal(b.zm.mode, 'zone');
  assert.ok(b.log.indexOf('freeze') >= 0 && b.log.indexOf('freeze') < b.log.indexOf('clear'), 'POWRÓT w hold, sprzątnięcie na końcu');
});

test('przegląd etapu 2 (7) + spotkania flot: przechwycenie w trakcie przejścia czeka do jego końca; dwie bandy naraz — pierwsza rozmowa, druga czeka na jej koniec; „Walcz” — bitwa, druga odpada jawnie', () => {
  const begun = [];
  const m = makeLong(null, { battleBegin: (b) => { begun.push(b.fleetId); return true; } });
  m.zm.startFreshVoid();
  const st = m.zm.state;
  const [f1, f2] = st.fleets.fleets.filter((x) => x.kind === 'pirate');
  for (const f of [f1, f2]) { f.mode = 2; f.x = st.ship.x + 0.1; f.y = st.ship.y; }
  // inne przejście w toku (mapa w strefie nie jest przejściem — przechwycenie przez atak gracza na trzecią bandę
  // zajmuje automat), w tej chwili zdarzenia floty dla dwóch band w jednym kroku
  m.zm.transitions.start('depart', { params: { corner: 0 }, from: 'settle' });
  assert.equal(m.zm.transitions.active, true);
  st.encounters.push({ fleetId: f1.id, initiator: 'pirate' }, { fleetId: f2.id, initiator: 'pirate' });
  frames(m.zm, 0.2);
  assert.equal(st.encounters.length, 2, 'czekają na koniec trwającego przejścia — bez cichej utraty');
  frames(m.zm, 0.6);
  // banda, która dopadła, otwiera ROZMOWĘ (bez „Odleć”); druga czeka w kolejce, czas strefy stoi
  assert.ok(m.zm.contact, 'rozmowa zamiast natychmiastowej bitwy');
  assert.equal(m.zm.contact.fleetId, f1.id);
  assert.equal(m.zm.contact.demands, true);
  assert.deepEqual(m.zm.contact.choices.map((c) => c.id), ['fight', 'pay', 'flee']);
  assert.equal(st.encounters.length, 1, 'druga banda czeka na koniec rozmowy');
  const clock = st.clock;
  frames(m.zm, 1);
  assert.equal(st.clock, clock, 'w rozmowie zegar strefy stoi');
  assert.equal(m.zm.transitions.active, false);
  assert.equal(m.zm.contactLeave(), null, 'banda stawia warunki — Esc nie odlatuje');
  m.zm.contactChoose('fight');
  assert.equal(m.zm.contact, null);
  assert.equal(m.zm.transitions.kind, 'intercept');
  assert.equal(m.zm.transitions.current.params.fleetId, f1.id, 'pierwsza banda — bitwa');
  frames(m.zm, 4);
  assert.equal(st.encounters.length, 0);
  assert.ok(st.log.some((l) => l.text.includes(f2.name) && /odpada/.test(l.text)), 'druga banda odpada jawnie po przejściu w bitwę (dziennik)');
  assert.deepEqual(begun, [f1.id]);
});

test('nakładka strefy gaśnie z 1 − cover przejścia: w hold bez podpisów i HUD-u, w in wchodzi z obrazem; obraz zastępczy zostaje', async () => {
  const { createZoneOverlay } = await import('../src/ui/zone/zoneOverlay.js');
  const m = makeLong(null);
  m.zm.startFreshVoid();
  const ov = createZoneOverlay(sector);
  ov.nebulaCanvas = {}; ov._nebulaReady = true;
  const noop = () => {};
  const texts = [];
  let maxTextAlpha = 0;
  let fills = 0;
  const ctx = {
    globalAlpha: 1,
    save: noop, restore: noop, setTransform: noop, fillRect: () => { fills++; }, strokeRect: noop, drawImage: noop, beginPath: noop,
    moveTo: noop, lineTo: noop, closePath: noop, arc: noop, fill: noop, stroke: noop, setLineDash: noop, clearRect: noop,
    fillText(t) { texts.push(t); if (this.globalAlpha > maxTextAlpha) maxTextAlpha = this.globalAlpha; },
    measureText: () => ({ width: 80 })
  };
  const o = { W: 1600, H: 900, dpr: 1, gpuImage: false, mouseX: 700, mouseY: 400, keys: { jump: 'Enter', map: 'M', scan: 'X', attack: 'F', route: 'R', autopilot: 'T' } };
  const draw = () => { texts.length = 0; maxTextAlpha = 0; fills = 0; ov.draw(ctx, m.zm, o); };
  draw();
  assert.ok(texts.length > 3 && maxTextAlpha > 0.99, 'bez przejścia — pełne krycie');
  // przejście w `hold` (cover 1): żadnego podpisu ani HUD-u, obraz zastępczy (tło) dalej rysowany
  m.zm.transitions.start('depart', { params: { corner: 0 }, from: 'hold' });
  assert.equal(m.zm.transition.cover, 1);
  draw();
  assert.equal(texts.length, 0, 'hold — podpisy niewidoczne');
  assert.ok(fills > 0, 'obraz zastępczy zostaje');
  assert.equal(ctx.globalAlpha, 1, 'krycie kontekstu przywrócone');
  // `in` w połowie: podpisy z kryciem ≈ 1 − cover
  m.zm.transitions.release();
  frames(m.zm, 0.35);
  const tr = m.zm.transition;
  assert.equal(tr.phase, 'in');
  draw();
  assert.ok(texts.length > 0);
  assert.ok(maxTextAlpha <= 1 - tr.cover + 1e-6 && maxTextAlpha > 0, `in — krycie podpisów ${maxTextAlpha} ≤ 1 − ${tr.cover}`);
  assert.equal(ctx.globalAlpha, 1);
});

test('wylot (długie fazy 2,5 / 2,0 s): przekroczenie granicy rusza wylot, po starcie okręgu się nie sprawdza (Atlas leci dalej); warunki twarde dalej przerywają', () => {
  let massLocked = false;
  const probe = (dist, vr) => ({ dist, vr, theta: NE, R: 5.9e6, belt: 120000, heading: NE });
  const m = makeLong('sol', { departBlockers: () => ({ ...OK, massLocked }) });
  assert.equal(m.zm.boundaryStep(probe(5.9e6 + 300, 500)), 'depart');
  frames(m.zm, 1);
  assert.equal(m.zm.transitions.phase, 'charge');
  assert.equal(m.zm.boundaryStep(probe(5.95e6, 500)), null, 'w trakcie wylotu — bez ściany');
  frames(m.zm, 2);
  assert.equal(m.zm.transitions.phase, 'out');
  frames(m.zm, 2.5);
  assert.equal(m.zm.mode, 'zone', 'wylot doszedł do strefy');
  // start z wnętrza okręgu — nic
  const n = makeLong('sol', { departBlockers: () => ({ ...OK }) });
  assert.equal(n.zm.boundaryStep(probe(5.8e6, 500)), null);
  assert.equal(n.zm.transitions.active, false);
  // blokada masy w `out` — przerywa
  const b = makeLong('sol', { departBlockers: () => ({ ...OK, massLocked }) });
  b.zm.requestDepart(NE, NE);
  frames(b.zm, 3);
  assert.equal(b.zm.transitions.phase, 'out');
  massLocked = true;
  frames(b.zm, 0.1);
  assert.equal(b.zm.transitions.active, false);
  assert.equal(b.zm.mode, 'system');
});

test('skok z pola (długie fazy 2,5 / 1,5 s): histereza — start ≥ 30 km, w charge / out wróg w 27 km nie przerywa, w 24 km przerywa', () => {
  let nearest = 31000;
  const m = makeLong(null, { disengageBlockers: () => ({ dead: false, enemyNear: nearest < 30000, nearest }) });
  m.zm.startFreshVoid();
  const f = m.zm.state.fleets.fleets.find((x) => x.kind === 'pirate');
  f.mode = 2; f.x = m.zm.state.ship.x + 0.1; f.y = m.zm.state.ship.y;
  attackViaContact(m.zm);
  frames(m.zm, 4);
  assert.equal(m.zm.mode, 'battle');
  // start: wróg w 29 km — odmowa (30 km)
  nearest = 29000;
  assert.match(m.zm.requestDisengage(), /30 KM/);
  nearest = 31000;
  assert.equal(m.zm.requestDisengage(), null);
  frames(m.zm, 1);
  assert.equal(m.zm.transitions.phase, 'charge');
  nearest = 27000;   // wróg dochodzi, ale ponad progiem przerwania 25 km
  frames(m.zm, 1);
  assert.equal(m.zm.transitions.kind, 'disengage', 'wróg w 27 km w charge — skok trwa');
  nearest = 24000;
  frames(m.zm, 0.1);
  assert.equal(m.zm.transitions.active, false, 'wróg w 24 km — skok przerwany');
  assert.equal(m.zm.mode, 'battle');
  assert.ok(m.log.some((l) => /PRZERWANY — SKOK W STREFĘ: WRÓG BLIŻEJ NIŻ 30 KM/.test(l)), 'komunikat bez zmian');
  // w `out` to samo: 27 km — skok dochodzi do strefy
  nearest = 31000;
  m.zm.requestDisengage();
  frames(m.zm, 3);
  assert.equal(m.zm.transitions.phase, 'out');
  nearest = 27000;
  frames(m.zm, 3);
  assert.equal(m.zm.mode, 'zone');
});

test('nakładka: w `in` / `settle` przejścia z wpisem efektu krycie podpisów = zoneFxLook.hudTo (nie 1 − cover); bez wpisu (fade) — 1 − cover', async () => {
  const { createZoneOverlay, zoneHudAlpha } = await import('../src/ui/zone/zoneOverlay.js');
  const { registerZoneFx, zoneFxLook, newZoneFxLook } = await import('../src/render/zoneFxLook.js');
  const run = (fx) => {
    const zm = createZoneMode({ sector, pageSystemId: null, voidPage: true, hooks: {}, fx });
    zm.setState(createZoneState(sector, { lastSystemId: 'sol' }));
    zm.startFreshVoid();
    zm.transitions.start('depart', { params: { corner: 0, dirX: 1, dirY: 0 }, from: 'hold' });
    zm.transitions.release();
    for (let i = 0; i < 600 && !(zm.transition?.phase === 'in' && zm.transition.u >= 0.3); i++) zm.transitions.step(1 / 60);
    return zm;
  };
  const fxReg = createTransitionFx();
  registerZoneFx(fxReg);
  const zm = run(fxReg);
  const tr = zm.transition;
  assert.equal(tr.phase, 'in');
  assert.equal(tr.fxCurve, 1, 'wpis efektu z własną krzywą');
  const look = zoneFxLook(tr, newZoneFxLook());
  const want = Math.max(0, Math.min(1, look.hudTo));
  assert.equal(zoneHudAlpha(tr), want);
  assert.ok(want < 1 - tr.cover - 0.05, `podpisy nie wyskakują nad błyskiem: hudTo ${want} < 1 − cover ${1 - tr.cover}`);
  const ov = createZoneOverlay(sector);
  ov.nebulaCanvas = {}; ov._nebulaReady = true;
  const noop = () => {};
  let maxTextAlpha = 0;
  const ctx = {
    globalAlpha: 1, save: noop, restore: noop, setTransform: noop, fillRect: noop, strokeRect: noop, drawImage: noop,
    beginPath: noop, moveTo: noop, lineTo: noop, closePath: noop, arc: noop, fill: noop, stroke: noop, setLineDash: noop,
    clearRect: noop, fillText() { if (this.globalAlpha > maxTextAlpha) maxTextAlpha = this.globalAlpha; }, measureText: () => ({ width: 80 })
  };
  zm.state.log.push({ t: 1, text: 'wpis', cls: '' });
  const o = { W: 1600, H: 900, dpr: 1, gpuImage: false, mouseX: 700, mouseY: 400, keys: { jump: 'Enter', map: 'M', scan: 'X', attack: 'F', route: 'R', autopilot: 'T' } };
  ov.draw(ctx, zm, o);
  assert.ok(maxTextAlpha <= want + 1e-6, `in: krycie podpisów ${maxTextAlpha} ≤ hudTo ${want}`);
  // `settle`: podpisy narastają z krzywą hudTo (bez skoku do pełnego krycia na starcie fazy)
  for (let i = 0; i < 600 && !(zm.transition?.phase === 'settle' && zm.transition.u >= 0.4); i++) zm.transitions.step(1 / 60);
  const ts = zm.transition;
  assert.equal(ts.phase, 'settle');
  const ws = Math.max(0, Math.min(1, zoneFxLook(ts, newZoneFxLook()).hudTo));
  assert.ok(ws > 0.05 && ws < 0.95, `settle w połowie — hudTo ${ws}`);
  assert.equal(zoneHudAlpha(ts), ws);
  maxTextAlpha = 0;
  ov.draw(ctx, zm, o);
  assert.ok(maxTextAlpha > 0 && maxTextAlpha <= ws + 1e-6, `settle: krycie podpisów ${maxTextAlpha} ≤ hudTo ${ws}`);
  // bez wpisu efektu (?przejscia=fade): 1 − cover
  const zf = run(createTransitionFx());
  const tf = zf.transition;
  assert.equal(tf.fxCurve, 0);
  assert.equal(zoneHudAlpha(tf), Math.max(0, Math.min(1, 1 - tf.cover)));
  assert.equal(zoneHudAlpha(null), 1);
});

test('granica układu: ściana przy warunku twardym (komunikat najwyżej co 2,5 s), odwołanie jednostek w pasie ostrzegawczym, otwarcie po powrocie', () => {
  let blockers = { ...OK, massLocked: true };
  let aboard = true;
  const msgs = [];
  let recalls = 0;
  const zm = createZoneMode({
    sector, pageSystemId: 'sol', fx: createTransitionFx(),
    hooks: { departBlockers: () => blockers, craftAboard: () => aboard, recallCraft: () => { recalls++; }, message: (t) => msgs.push(t) }
  });
  zm.setState(createZoneState(sector, { runUp: 0 }));
  const R = 5.9e6;
  const probe = (dist, vr) => ({ dist, vr, theta: NW, R, belt: 120000, heading: NW });
  // w środku — nic
  assert.equal(zm.boundaryStep(probe(5.0e6, 500)), null);
  // za okręgiem w ruchu na zewnątrz, blokada masy — ściana z komunikatem
  assert.equal(zm.boundaryStep(probe(R + 200, 500)), 'wall');
  assert.equal(zm.boundaryStep(probe(R + 200, 500)), 'wall');
  assert.equal(msgs.filter((t) => /BLOKADA MASY/.test(t)).length, 1, 'komunikat nie co krok');
  for (let i = 0; i < 160; i++) zm.frame(1 / 60, 1 / 60, null);
  zm.boundaryStep(probe(R + 200, 500));
  assert.equal(msgs.filter((t) => /BLOKADA MASY/.test(t)).length, 2, 'po 2,5 s znów');
  assert.equal(zm.transitions.active, false);
  // za okręgiem w ruchu do środka (przerwany wylot) — ściana bez komunikatu
  const n0 = msgs.length;
  assert.equal(zm.boundaryStep(probe(R + 200, -50)), 'wall');
  assert.equal(msgs.length, n0);
  // jednostki poza okrętem: pas ostrzegawczy — odwołanie raz, granica zamknięta do powrotu
  blockers = { ...OK };
  aboard = false;
  assert.equal(zm.boundaryStep(probe(R - 100000, 500)), null);
  assert.equal(recalls, 1);
  assert.ok(msgs.some((t) => /GRANICA UKŁADU BLISKO — JEDNOSTKI WRACAJĄ/.test(t)));
  assert.equal(zm.boundaryStep(probe(R - 90000, 500)), null);
  assert.equal(recalls, 1, 'odwołanie raz na wejście w pas');
  assert.equal(zm.boundaryStep(probe(R + 100, 500)), 'wall');
  assert.ok(msgs.some((t) => /GRANICA UKŁADU ZAMKNIĘTA — JEDNOSTKI WRACAJĄ/.test(t)));
  // powrót na pokład — przekroczenie rusza wylot pod kątem położenia, kurs Atlasa w parametrach
  aboard = true;
  assert.equal(zm.boundaryStep(probe(R + 100, 500)), 'depart');
  assert.equal(zm.transitions.kind, 'depart');
  const p = zm.transition.params;
  assert.equal(p.angle, NW);
  assert.ok(Math.abs(zm.transition.dirX - Math.cos(NW)) < 1e-9 && Math.abs(zm.transition.dirY - Math.sin(NW)) < 1e-9);
  // podgląd mapy otwarty / inne przejście — ściana bez komunikatu (wylot nie rusza z mapy)
  const z2 = createZoneMode({ sector, pageSystemId: 'sol', fx: createTransitionFx(), hooks: { departBlockers: () => ({ ...OK }), craftAboard: () => true, message: (t) => msgs.push(t) } });
  z2.setState(createZoneState(sector, { runUp: 0 }));
  z2.map.open = true;
  const n1 = msgs.length;
  assert.equal(z2.boundaryStep(probe(R + 100, 500)), 'wall');
  assert.equal(msgs.length, n1);
  // strona pustki i tryb strefy — granica świata strony nie działa
  const z3 = createZoneMode({ sector, pageSystemId: null, voidPage: true, fx: createTransitionFx(), hooks: {} });
  z3.setState(createZoneState(sector, { runUp: 0 }));
  assert.equal(z3.boundaryStep(probe(R + 100, 500)), null);
});

test('wylot przez granicę: kurs do środka przy przekroczeniu (dryf tyłem) — statek strefy odbity na zewnątrz, bez ponownego wlotu', () => {
  const m = make('sol');
  // Atlas przekracza granicę dryfem, dziobem do gwiazdy (kurs NW + π)
  assert.equal(m.zm.boundaryStep({ dist: 5.9e6 + 50, vr: 30, theta: NW, R: 5.9e6, belt: 120000, heading: NW + Math.PI }), 'depart');
  frames(m.zm, 0.5);
  assert.equal(m.zm.mode, 'zone');
  const st = m.zm.state;
  const sol = sector.byId.get('sol');
  const ux = Math.cos(NW), uy = Math.sin(NW);
  assert.ok(st.ship.vx * ux + st.ship.vy * uy > 0, 'statek strefy oddala się od okręgu');
  frames(m.zm, 2);
  assert.equal(m.zm.mode, 'zone', 'bez ponownego wlotu');
  assert.ok(Math.hypot(st.ship.x - sol.x, st.ship.y - sol.y) > ZONE.jumpRadius);
});

test('zoomFxLog: zoom kamery strefy (i view.zoom) × exp(zoomFxLog); zero na końcu i przy przerwaniu przejścia', async () => {
  const { fillZoneViewState } = await import('../src/game/zone/zoneViewFill.js');
  const { createZoneViewState } = await import('../src/render/zoneFrame.js');
  const m = make(null);
  m.zm.startFreshVoid();
  frames(m.zm, 1);
  const z0 = m.zm.cam.view;
  const view = createZoneViewState();
  // przejście z wpisem efektu nie jest potrzebne — człon działa zawsze, gdy niezerowy w trakcie przejścia
  m.zm.toggleMap();
  m.zm.toggleMap();
  const f = m.zm.state.fleets.fleets.find((x) => x.kind === 'pirate');
  f.mode = 2; f.x = m.zm.state.ship.x + 0.1; f.y = m.zm.state.ship.y;
  attackViaContact(m.zm);
  assert.ok(m.zm.transitions.active);
  m.zm.zoomFxLog = Math.log(0.5);
  m.zm.frame(1 / 60, 1 / 60, null);
  fillZoneViewState(view, m.zm, 1600, 900);
  assert.ok(Math.abs(view.zoom / m.zm.cam.view - 1) < 1e-12);
  assert.ok(m.zm.cam.view < z0 * 0.6, `człon zmniejsza zoom (${m.zm.cam.view} vs ${z0})`);
  m.zm.transitions.abort();
  assert.equal(m.zm.zoomFxLog, 0, 'przerwanie zeruje człon');
  // banda daleko, kolejka przechwyceń pusta — bez nowego przejścia
  f.x += 50; f.mode = 0;
  m.zm.state.encounters.length = 0;
  m.zm.zoomFxLog = 1;
  m.zm.frame(1 / 60, 1 / 60, null);
  assert.equal(m.zm.zoomFxLog, 0, 'bez przejścia — zero');
});

test('HUD układu w przejściu z wpisem efektu: wylot gaśnie w out (hudFrom), przylot wchodzi w settle (hudTo); fade — 1', async () => {
  const { zoneSystemHudAlpha } = await import('../src/ui/zone/zoneOverlay.js');
  const { installZoneFxSpecs } = await import('../src/game/zone/zoneFxSpecs.js');
  const fx = createTransitionFx();
  assert.equal(installZoneFxSpecs('', fx), true);
  const ui = [];
  const zm = createZoneMode({
    sector, pageSystemId: 'sol', fx,
    hooks: { departBlockers: () => ({ ...OK }), craftAboard: () => true, showGameUi: (on) => ui.push(on), setZoneView: () => {} }
  });
  zm.setState(createZoneState(sector, { runUp: 0 }));
  assert.equal(zoneSystemHudAlpha(null), 1);
  assert.equal(zm.requestDepart(NE, NE), null);
  assert.equal(zm.transition.fxCurve, 1);
  assert.ok(!ui.includes(false), 'kokpit nie znika skokiem w charge (wpis efektu)');
  let a0 = 2;
  for (let i = 0; i < 200 && zm.transition && zm.transition.phase !== 'hold'; i++) {
    const tr = zm.transition;
    if (tr.phase === 'out') {
      const a = zoneSystemHudAlpha(tr);
      const u = tr.u;
      const sm = (x) => { const t = Math.max(0, Math.min(1, x / 0.4)); return t * t * (3 - 2 * t); };
      assert.ok(Math.abs(a - (1 - sm(u))) < 1e-9, `out u=${u}: ${a}`);
      assert.ok(a <= a0 + 1e-12, 'krycie maleje');
      a0 = a;
    }
    zm.frame(1 / 60, 1 / 60, null);
  }
  assert.equal(zm.transition.phase, 'hold');
  assert.equal(zoneSystemHudAlpha(zm.transition), 0);
  assert.ok(ui.includes(false), 'kokpit schowany w hold');
  // przylot (wznowiony po przeładowaniu): 0 w `in`, w `settle` rośnie do 1
  const z2 = createZoneMode({ sector, pageSystemId: 'alfa-centauri', fx, hooks: { showGameUi: () => {}, setZoneView: () => {} } });
  z2.setState(createZoneState(sector, { runUp: 0 }));
  z2.resumeTransition({ kind: 'arrive', seed: 1, params: { systemId: 'alfa-centauri', angle: 1, heading: -2, reload: true } });
  let sawIn = false, sawSettle = 0;
  for (let i = 0; i < 400 && z2.transition; i++) {
    const tr = z2.transition;
    if (tr.phase === 'in') { sawIn = true; assert.equal(zoneSystemHudAlpha(tr), 0, 'in — HUD układu niewidoczny'); }
    if (tr.phase === 'settle') sawSettle = Math.max(sawSettle, zoneSystemHudAlpha(tr));
    z2.frame(1 / 60, 1 / 60, null);
  }
  assert.ok(sawIn && sawSettle > 0.5, `settle — HUD wchodzi (${sawSettle})`);
  // bez wpisu (fade) — 1
  const z3 = make('sol');
  z3.zm.requestDepart(NE, NE);
  assert.equal(zoneSystemHudAlpha(z3.zm.transition), 1);
});
