// Spotkania flot w strefie (rozmowa z flotą — src/game/zone/zoneContact.js, kontroler src/game/zone/zoneMode.js):
// kontakt, wybory i ich skutki, determinizm, zapis w trakcie rozmowy, kolejka przechwyceń.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSector } from '../src/game/sector/sectorGen.js';
import { FLEET_MODE, TARGET_PLAYER, fleetBreakOffPlayer, fleetSizeOf } from '../src/game/sector/sectorFleets.js';
import { EXPLORE } from '../src/game/sector/sectorExploration.js';
import { createZoneState, zoneFleetVisible } from '../src/game/zone/zoneState.js';
import {
  ZONE_CONTACT, contactCandidate, openContact, applyContactChoice, contactRansom, contactEscape, contactEscapeRoll,
  contactSaveFleetPatch, contactDirection, pickContactLines, contactClasses
} from '../src/game/zone/zoneContact.js';
import { buildZoneSave } from '../src/game/zone/zoneSave.js';
import { CONTACT_LINES } from '../src/data/zone/contactLines.js';
import { createZoneMode } from '../src/game/zone/zoneMode.js';
import { createTransitionFx } from '../src/game/zone/zoneTransitions.js';

const sector = generateSector({ seed: 1 });

function fresh() {
  const st = createZoneState(sector, { lastSystemId: 'sol' });
  const sol = sector.byId.get('sol');
  st.ship.x = sol.x + 2; st.ship.y = sol.y - 2;
  st.ship.fuel = 100;
  return st;
}
/**
 * Flota rodzaju `kind` postawiona `d` ly od statku, indeks: banda — zasadzka (LOITER, ma kryjówkę), konwój i patrol —
 * flota już w drodze (TRANSIT z przystankiem trasy), przeniesiona. Pozostałe floty blisko — przesunięte o 40 ly.
 */
function clearAround(st, keep = null) {
  for (const g of st.fleets.fleets) if (g !== keep && (g.x - st.ship.x) ** 2 + (g.y - st.ship.y) ** 2 < 1) { g.x += 40; g.y += 40; }
}
function place(st, kind, d = 0.1, k = 0) {
  const list = st.fleets.fleets;
  const f = list.filter((x) => x.kind === kind && (kind === 'pirate' || (x.mode === FLEET_MODE.TRANSIT && x.hop >= 0)))[k];
  if (kind === 'pirate') f.mode = FLEET_MODE.LOITER;
  f.x = st.ship.x + d; f.y = st.ship.y; f.target = -1; f.losses = 0;
  clearAround(st, f);
  return list.indexOf(f);
}

test('kontakt: najbliższa flota w drodze bliżej niż 0,35 ly (widoczna); w porcie i rozbita — nie', () => {
  const st = fresh();
  const i = place(st, 'trade', 0.2);
  assert.equal(contactCandidate(st, (f) => zoneFleetVisible(st, f)), i);
  st.fleets.fleets[i].x = st.ship.x + ZONE_CONTACT.range + 0.01;
  assert.equal(contactCandidate(st), -1, 'za daleko');
  st.fleets.fleets[i].x = st.ship.x + 0.2;
  st.fleets.fleets[i].mode = FLEET_MODE.DOCKED;
  assert.equal(contactCandidate(st), -1, 'w porcie');
  st.fleets.fleets[i].mode = FLEET_MODE.TRANSIT;
  assert.equal(contactCandidate(st, () => false), -1, 'niewidoczna (mgła)');
});

test('banda dopadła Atlasa: warunki (Walcz / Zapłać / Uciekaj), okup z liczby okrętów, kwestie z id floty, bez „Odleć”', () => {
  const st = fresh();
  const i = place(st, 'pirate');
  const f = st.fleets.fleets[i];
  const c = openContact(st, i, 'pirate', { credits: 0 });
  assert.equal(c.demands, true);
  assert.deepEqual(c.choices.map((x) => x.id), ['fight', 'pay', 'flee']);
  assert.equal(c.ransom, Math.ceil((300 * fleetSizeOf(f)) / 100) * 100);
  assert.equal(c.choices[1].enabled, false, 'bez kredytów — niedostępne');
  assert.match(c.choices[1].why, /masz 0 kr/);
  assert.match(c.choices[1].label, new RegExp(`Zapłać ${c.ransom} kr`));
  assert.match(c.choices[2].label, /szansa \d+%, paliwo −10/);
  assert.ok(c.lines.length >= 1 && c.lines.length <= 3);
  assert.ok(c.lines.some((l) => l.includes(String(c.ransom))), 'kwota w kwestii');
  assert.deepEqual(openContact(st, i, 'pirate').lines, c.lines, 'ten sam wariant dla tej samej floty');
  assert.ok(c.huntPatch && c.huntPatch.mode === FLEET_MODE.HUNT && c.huntPatch.target === TARGET_PLAYER);
  // straty zmniejszają okup i skład
  f.losses = 3;
  assert.equal(contactRansom(f), Math.ceil((300 * (fleetSizeOf(f) - 3)) / 100) * 100);
  assert.equal(contactClasses(f).ships, fleetSizeOf(f) - 3);
  // gracz zagaduje bandę, która go nie goni — Atakuj / Odleć; goniącą — warunki
  const h = openContact(st, i, 'player');
  assert.equal(h.demands, false);
  assert.deepEqual(h.choices.map((x) => x.id), ['attack', 'leave']);
  f.mode = FLEET_MODE.HUNT; f.target = TARGET_PLAYER;
  assert.equal(openContact(st, i, 'player').demands, true);
});

test('Walcz → bitwa (inicjator banda); Atakuj → bitwa (gracz); Odleć → koniec', () => {
  const st = fresh();
  const i = place(st, 'pirate');
  const c = openContact(st, i, 'pirate');
  assert.deepEqual(applyContactChoice(st, c, 'fight'), { action: 'battle', initiator: 'pirate', credits: 0 });
  const h = openContact(st, i, 'player');
  assert.equal(applyContactChoice(st, h, 'attack').initiator, 'player');
  assert.equal(applyContactChoice(st, h, 'leave').action, 'close');
  assert.equal(applyContactChoice(st, c, 'leave').action, 'none', 'banda stawia warunki — bez odlotu');
});

test('Zapłać: kredyty − okup, banda odpuszcza na 300 s (powrót do kryjówki), łatka zapisu zdjęta', () => {
  const st = fresh();
  const i = place(st, 'pirate');
  const f = st.fleets.fleets[i];
  const c = openContact(st, i, 'pirate', { credits: 1e6 });
  assert.equal(c.choices[1].enabled, true);
  assert.equal(applyContactChoice(st, c, 'pay', { credits: 10 }).action, 'none', 'kredyty sprawdzane przy wyborze');
  const r = applyContactChoice(st, c, 'pay', { credits: 1e6 });
  assert.equal(r.action, 'reply');
  assert.equal(r.credits, -c.ransom);
  assert.equal(f.mode, FLEET_MODE.RETURN);
  assert.ok(Math.abs(f.playerCooldown - (st.fleets.t + ZONE_CONTACT.ransomPeace)) < 1e-9);
  assert.equal(c.huntPatch, null);
  assert.deepEqual(c.choices.map((x) => x.id), ['leave'], 'po odpowiedzi — Odleć');
});

test('Uciekaj: reguła jawna (nurt kontra pościg), paliwo −10, wynik z hasza stanu losowania floty — ten sam stan, ten sam wynik', () => {
  const st = fresh();
  const i = place(st, 'pirate');
  const f = st.fleets.fleets[i];
  const e = contactEscape(st, f);
  // otwarta przestrzeń (bez chmury przy obu): 0,32 / 0,2128 ≈ 1,5 → ~50%
  if (Math.abs(st.ship.zone.speedMul - 1) < 1e-9) assert.ok(e.chance >= 0.45 && e.chance <= 0.55, `szansa ${e.chance}`);
  assert.ok(e.chance >= ZONE_CONTACT.escapeMin && e.chance <= ZONE_CONTACT.escapeMax);
  assert.equal(e.fuel, 10);
  const roll = contactEscapeRoll(f);
  assert.equal(contactEscapeRoll(f), roll, 'rzut nie przesuwa strumienia');
  // oba wyniki: wymuszona szansa (stan floty bez zmian, rzut ten sam)
  const run = (chance) => {
    const s2 = fresh();
    const j = place(s2, 'pirate');
    s2.fleets.fleets[j].rng = f.rng;
    const c = openContact(s2, j, 'pirate');
    c.escape = { ...contactEscape(s2, s2.fleets.fleets[j]), chance };
    const r = applyContactChoice(s2, c, 'flee');
    return { r, s2, fj: s2.fleets.fleets[j] };
  };
  const ok = run(1);
  assert.equal(ok.r.action, 'reply');
  assert.equal(ok.s2.ship.fuel, 90);
  assert.ok(ok.s2.ship.vx < 0, 'nurt od bandy (banda na +x)');
  assert.equal(ok.fj.mode, FLEET_MODE.RETURN);
  assert.ok(Math.abs(ok.fj.playerCooldown - (ok.s2.fleets.t + ZONE_CONTACT.escapePeace)) < 1e-9);
  const bad = run(0);
  assert.equal(bad.r.action, 'battle');
  assert.equal(bad.r.escapeFailed, true);
  assert.equal(bad.s2.ship.fuel, 90, 'nurt poszedł także przy nieudanej');
  // za mało paliwa — niedostępne
  st.ship.fuel = 5;
  const c = openContact(st, i, 'pirate');
  assert.equal(c.choices[2].enabled, false);
  assert.equal(applyContactChoice(st, c, 'flee').action, 'none');
});

test('konwój: wieści — układ pogranicza przy konwoju o poziom wyżej albo banda (znacznik, dziennik); drugi raz — nic nowego', () => {
  const st = fresh();
  const i = place(st, 'trade');
  const f = st.fleets.fleets[i];
  // konwój przy układzie pogranicza poniżej skanu
  const S = sector.systems;
  const k = S.findIndex((s, j) => s.zone !== 'core' && st.exploration.level[j] < EXPLORE.SCANNED);
  f.x = S[k].x + 0.5; f.y = S[k].y; st.ship.x = f.x - 0.1; st.ship.y = f.y;
  const lv0 = st.exploration.level[k];
  const c = openContact(st, i, 'player');
  assert.deepEqual(c.choices.map((x) => x.id), ['news', 'leave']);
  const log = [];
  const r = applyContactChoice(st, c, 'news', {}, (t) => log.push(t));
  assert.equal(r.action, 'reply');
  assert.equal(r.info.kind, 'system');
  assert.equal(st.exploration.level[r.info.index], Math.min(EXPLORE.SCANNED, (r.info.index === k ? lv0 : st.exploration.level[r.info.index] - 1) + 1));
  assert.ok(st.contactMarks.length === 1 && log.length === 1);
  assert.deepEqual(c.choices.map((x) => x.id), ['leave']);
  const again = openContact(st, i, 'player');
  const r2 = applyContactChoice(st, again, 'news');
  assert.equal(r2.info.kind, 'none');
  assert.ok(CONTACT_LINES.repeat.some((v) => v[0] === again.lines[0]), 'nic nowego od ostatniej rozmowy');
});

test('patrol: zgłoszenie — banda w rejonie (znacznik) albo kryjówka piratów (odsłonięta co najmniej do GWIAZDA)', () => {
  const st = fresh();
  const i = place(st, 'patrol');
  const p = st.fleets.fleets[i];
  for (const f of st.fleets.fleets) if (f.kind === 'pirate') { f.mode = FLEET_MODE.GONE; f.timer = 1e9; }
  const c = openContact(st, i, 'player');
  assert.deepEqual(c.choices.map((x) => x.id), ['report', 'leave']);
  const r = applyContactChoice(st, c, 'report');
  assert.equal(r.info.kind, 'hideout');
  assert.ok(sector.pirateBases.includes(r.info.index));
  assert.ok(st.exploration.level[r.info.index] >= EXPLORE.SEEN);
  assert.equal(st.contactMarks.at(-1).kind, 'hideout');
  // banda w rejonie patrolu, poza czujnikami Atlasa i przekaźnikami rdzenia (na pograniczu) — informacja nowa
  const st2 = fresh();
  const base = sector.systems[sector.pirateBases[0]];
  st2.ship.x = base.x + 1.5; st2.ship.y = base.y;
  const j = place(st2, 'patrol');
  const band = st2.fleets.fleets.find((x) => x.kind === 'pirate');
  for (const g of st2.fleets.fleets) if (g.kind === 'pirate' && g !== band) { g.mode = FLEET_MODE.GONE; g.timer = 1e9; }
  band.mode = FLEET_MODE.LOITER; band.x = st2.ship.x + 10; band.y = st2.ship.y;
  assert.equal(zoneFleetVisible(st2, band), false, 'banda poza czujnikami');
  const r2 = applyContactChoice(st2, openContact(st2, j, 'player'), 'report');
  assert.equal(r2.info.kind, 'band');
  assert.equal(r2.info.fleetId, band.id);
  assert.equal(st2.contactMarks.at(-1).kind, 'band');
  // banda, którą gracz i tak widzi — nie jest informacją (kryjówka zamiast niej)
  band.x = st2.ship.x + 2;
  st2.contactAsked = {};
  assert.equal(applyContactChoice(st2, openContact(st2, j, 'player'), 'report').info.kind, 'hideout');
  void p;
});

test('kierunek słownie (osie gry: y w dół), wstawki kwestii', () => {
  assert.equal(contactDirection(0, 0, 1, 0), 'na wschód');
  assert.equal(contactDirection(0, 0, 0, -1), 'na północ');
  assert.equal(contactDirection(0, 0, -1, 1), 'na południowy zachód');
  const l = pickContactLines('pirateCatch', 'pirate-1', { nazwa: 'Banda X', okup: 1200 });
  assert.ok(l.every((t) => !/\{/.test(t)));
});

test('zapis w rozmowie z bandą, która dopadła: w migawce banda w pościgu (stan gry bez zmian); fleetBreakOffPlayer z czasem', () => {
  const st = fresh();
  const i = place(st, 'pirate');
  const f = st.fleets.fleets[i];
  fleetBreakOffPlayer(st.fleets, sector, i);   // jak resolveContact: odskok z przerwą 60 s
  assert.ok(Math.abs(f.playerCooldown - (st.fleets.t + 60)) < 1e-9);
  const c = openContact(st, i, 'pirate');
  const save = buildZoneSave(st, { kind: 'zone' }, { fleetPatch: contactSaveFleetPatch(c) });
  const sf = save.fleets.fleets[i];
  assert.equal(sf.mode, FLEET_MODE.HUNT);
  assert.equal(sf.target, TARGET_PLAYER);
  assert.equal(sf.playerCooldown, 0);
  assert.equal(f.mode, FLEET_MODE.RETURN, 'stan gry bez zmian');
  assert.equal(contactSaveFleetPatch(openContact(st, i, 'player')), null, 'kontakt gracza — bez łatki');
  fleetBreakOffPlayer(st.fleets, sector, i, 300);
  assert.ok(Math.abs(f.playerCooldown - (st.fleets.t + 300)) < 1e-9);
});

test('kontroler: F otwiera rozmowę, czas strefy stoi, Esc odlatuje; okup przez hak kredytów; kolejka — następna banda po rozmowie', () => {
  let credits = 50000;
  const log = [];
  const zm = createZoneMode({
    sector, pageSystemId: null, voidPage: true, fx: createTransitionFx(),
    hooks: { credits: () => credits, addCredits: (d) => { credits += d; }, message: (t) => log.push(t), battleBegin: () => true, departBlockers: () => ({}) }
  });
  zm.setState(createZoneState(sector, { lastSystemId: 'sol' }));
  zm.startFreshVoid();
  const st = zm.state;
  const frames = (sec) => { for (let t = 0; t < sec; t += 1 / 60) zm.frame(1 / 60, 1 / 60, null); };
  clearAround(st);
  assert.equal(zm.hail(), null);
  assert.ok(log.some((t) => /KONTAKT: BRAK FLOTY/.test(t)));
  const i = place(st, 'trade', 0.2);
  frames(0.05);
  assert.equal(zm.contactNear, i, 'podpowiedź HUD-u');
  const c = zm.hail();
  assert.ok(c && zm.contact === c);
  const clock = st.clock;
  const fx = st.fleets.fleets[i].x;
  frames(1);
  assert.equal(st.clock, clock, 'zegar stoi');
  assert.equal(st.fleets.fleets[i].x, fx, 'floty stoją');
  assert.equal(zm.toggleMap(), false, 'mapa zablokowana w rozmowie');
  zm.contactLeave();
  assert.equal(zm.contact, null);
  frames(0.2);
  assert.ok(st.clock > clock, 'po rozmowie czas idzie');
  // dwie bandy dopadają naraz: pierwsza — rozmowa, okup, druga — swoja rozmowa
  const pir = st.fleets.fleets.filter((x) => x.kind === 'pirate');
  for (const f of pir.slice(0, 2)) { f.mode = FLEET_MODE.RETURN; f.x = st.ship.x + 0.1; f.y = st.ship.y; }
  st.encounters.push({ fleetId: pir[0].id, initiator: 'pirate' }, { fleetId: pir[1].id, initiator: 'pirate' });
  frames(0.05);
  assert.equal(zm.contact.fleetId, pir[0].id);
  const ransom = zm.contact.ransom;
  zm.contactChoose('pay');
  assert.equal(credits, 50000 - ransom);
  assert.ok(zm.contact, 'odpowiedź bandy — rozmowa trwa');
  zm.contactConfirm();   // Odleć
  assert.equal(zm.contact, null);
  frames(0.05);
  assert.equal(zm.contact?.fleetId, pir[1].id, 'druga banda dostaje swoją rozmowę');
  assert.ok(zm.saveFleetPatch()[pir[1].id], 'zapis w rozmowie — banda w pościgu');
  // strzałki pomijają niedostępne
  credits = 0;
  zm.contact.choices[1].enabled = false;
  zm.contact.selected = 0;
  assert.equal(zm.contactMove(1), 2);
});

test('nakładka: panel rozmowy (kto, skład, linie, wybory) zamiast HUD-u lotu; klik w wybór (px CSS ÷ skala napisów)', async () => {
  const { createZoneOverlay } = await import('../src/ui/zone/zoneOverlay.js');
  const zm = createZoneMode({ sector, pageSystemId: null, voidPage: true, fx: createTransitionFx(), hooks: { credits: () => 0, departBlockers: () => ({}) } });
  zm.setState(createZoneState(sector, { lastSystemId: 'sol' }));
  zm.startFreshVoid();
  const st = zm.state;
  const i = place(st, 'pirate');
  zm.frame(1 / 60, 1 / 60, null);
  assert.ok(zm.openContact(i, 'pirate'));
  const ov = createZoneOverlay(sector);
  ov.nebulaCanvas = {}; ov._nebulaReady = true;
  const noop = () => {};
  const texts = [];
  const ctx = {
    globalAlpha: 1, save: noop, restore: noop, setTransform: noop, fillRect: noop, strokeRect: noop, drawImage: noop, beginPath: noop,
    moveTo: noop, lineTo: noop, closePath: noop, arc: noop, fill: noop, stroke: noop, setLineDash: noop, clearRect: noop,
    fillText(t) { texts.push(t); }, measureText: (t) => ({ width: String(t).length * 7 })
  };
  const o = { W: 2560, H: 1440, dpr: 1, gpuImage: false, mouseX: 700, mouseY: 400, keys: { attack: 'F', map: 'M', scan: 'X', route: 'R' } };
  ov.draw(ctx, zm, o);
  assert.ok(texts.some((t) => t.startsWith('KONTAKT · ')), 'nagłówek');
  assert.ok(texts.some((t) => /nastawienie: wrogie/.test(t)));
  assert.ok(texts.some((t) => /^1 {2}Walcz/.test(t)) && texts.some((t) => /^3 {2}Uciekaj/.test(t)));
  assert.ok(!texts.some((t) => /^PALIWO/.test(t)), 'HUD lotu schowany w rozmowie');
  const hits = ov.contactHitRects();
  assert.equal(hits.length, 3);
  const h = hits[2];
  assert.equal(ov.hitContact(h.x + h.w / 2, h.y + h.h / 2), 2);
  assert.equal(ov.hitContact(1, 1), -1);
});
