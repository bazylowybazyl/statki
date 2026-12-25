// Zasilanie i zapłon w rzeczywistych krokach 3D, także między workerem i lustrem.
import test from 'node:test';
import assert from 'node:assert/strict';
import { saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';
import { POWER_OFF, POWER_STARTUP, POWER_ON, POWER_SHUTDOWN, powerSignatureMul, powerStateOf } from '../src/game/shipPower.js';
import { ENGINE_OFF, ENGINE_IGNITION, ENGINE_RUNNING, ENGINE_SHUTDOWN, ignitionPhase } from '../src/game/engineIgnition.js';
import { rozkazZasilania } from '../src/okrety-szkielet/naped/zasilanie.js';
import { utworzNapedSceny } from '../src/okrety-szkielet/naped/wpiecie.js';
import { zbierzKrok, zastosujKrok } from '../src/okrety-szkielet/migawka.js';
import { WYNIK_BOMBY } from '../src/okrety-szkielet/walka/bomby.js';
import { WYNIK_Z } from '../src/okrety-szkielet/mysliwce/mysliwce.js';
import { DT } from '../src/okrety-szkielet/stale.js';
import { akcjaZbocza } from '../src/gra/akcje.js';
import { utworzUklad } from '../src/gra/uklad.js';
import { daneOkretu, utworzSwiatInterfejsu, odswiezSwiat } from '../src/gra/interfejs/encje.js';
import { utworzStanPasa, wypelnijStanPasa } from '../src/gra/interfejs/stanPasa.js';
import { impuls, utworzSkaner } from '../src/gra/interfejs/skaner.js';
import { wybierzCel } from '../src/okrety-szkielet/ai/mozg.js';

const BEZ = { skip: saDaneOkretow ? false : 'brak danych okrętów' };
const kroki = (sc, n) => { for (let i = 0; i < n; i++) sc.krok(); };
const po = (sc, sekundy) => kroki(sc, Math.round(sekundy / DT));

test('przełączniki zasilania i silników mają osobne klawisze, też na bloku numerycznym', () => {
  for (const k of ['Minus', 'NumpadSubtract']) assert.equal(akcjaZbocza(k), 'naped.zasilanie');
  for (const k of ['Digit0', 'Numpad0']) assert.equal(akcjaZbocza(k), 'naped.silniki');
});

test('Atlas wyłączony dryfuje, nie strzela i nie startuje. Zimny zapłon od 3,5 s, systemy od 5 s i ciąg od 5,6 s', BEZ, async () => {
  const sc = await scenaAi(), g = sc.gracz;
  sc.naped = utworzNapedSceny(sc);
  sc.ustawTarcze(true);
  sc.mysliwce.rozkaz('wl', true);
  sc.krok();
  assert.equal(g.shipPower.state, POWER_ON);
  assert.equal(g.engineIgn.state, ENGINE_RUNNING);
  assert.equal(sc.mysliwce.z(), WYNIK_Z.START);
  assert.ok(sc.walka.ogien(g.id, 1));
  assert.ok(rozkazZasilania(sc, 'okret'));
  assert.equal(g.shipPower.state, POWER_SHUTDOWN);
  assert.equal(g.engineIgn.state, ENGINE_SHUTDOWN);
  assert.equal(g.walka.ogien[1], 0);
  assert.equal(g.tarcza.wl, false);
  g.tarcza.val = 10;
  assert.equal(sc.walka.ogien(g.id, 1), false);
  assert.equal(sc.walka.salwaRakiet(g.id), 0);
  assert.equal(sc.bomby.zrzuc(g.id, 'atom', { punkt: [0, 0, 0] }), WYNIK_BOMBY.BLOKADA);
  assert.equal(sc.mysliwce.z(), WYNIK_Z.ZASILANIE);
  assert.equal(rozkazZasilania(sc, 'silniki', true), false);
  assert.match(sc.naped.przelaczWarp(), /bez zasilania/);
  assert.match(sc.naped.przelaczHiper(), /bez zasilania/);
  Object.assign(sc.wejscie, { naprzod: true, bokL: true, gora: true, dopalacz: true });
  po(sc, 1);
  assert.equal(g.engineIgn.state, ENGINE_OFF);
  assert.equal(sc.mysliwce.kolejka.length, 0);
  assert.equal(sc.mysliwce.licz.starty, 0);
  assert.equal(sc.lot.dopalacz, false);
  assert.ok(powerSignatureMul(g) < 1 && powerSignatureMul(g) > 0.3);
  po(sc, 1);
  assert.equal(g.shipPower.state, POWER_OFF);
  assert.equal(g.tarcza.val, 10, 'bez zasilania pole się nie odbudowuje');
  assert.equal(powerSignatureMul(g), 0.3);
  assert.ok(rozkazZasilania(sc, 'okret', true));
  assert.equal(g.shipPower.state, POWER_STARTUP);
  po(sc, 3.5 - DT);
  assert.equal(g.engineIgn.state, ENGINE_OFF);
  assert.equal(sc.sterDysz.bok, 0);
  assert.equal(sc.sterDysz.pion, 0);
  sc.krok();
  assert.equal(g.engineIgn.state, ENGINE_IGNITION);
  assert.equal(ignitionPhase(g), 0);
  assert.ok(sc.sterDysz.bok > 0 && sc.sterDysz.pion > 0);
  assert.equal(sc.lot.ciagGlowny, 0);
  po(sc, 1.5);
  assert.equal(g.shipPower.state, POWER_ON);
  assert.equal(g.tarcza.wl, true);
  assert.equal(ignitionPhase(g), 1);
  assert.equal(sc.lot.ciagGlowny, 0);
  po(sc, 0.6);
  assert.equal(g.engineIgn.state, ENGINE_RUNNING);
  assert.equal(sc.lot.ciagGlowny, 1);
  assert.equal(sc.lot.dopalacz, true);
  assert.equal(g.engineIgn.serial, 2);
});

test('ręczny zapłon na gorąco, osobno zgaszone silniki, stery boczne i autozapłon przy W/S', BEZ, async () => {
  const sc = await scenaAi(), g = sc.gracz;
  rozkazZasilania(sc, 'silniki');
  po(sc, 0.5);
  rozkazZasilania(sc, 'silniki');
  assert.equal(g.engineIgn.hot, true);
  assert.equal(ignitionPhase(g), 1);
  po(sc, 1);
  assert.equal(g.engineIgn.state, ENGINE_RUNNING);
  for (const klawisz of ['naprzod', 'wstecz']) {
    assert.ok(rozkazZasilania(sc, 'silniki', false));
    sc.wejscie.bokP = true;
    po(sc, 1);
    assert.equal(g.shipPower.state, POWER_ON);
    assert.equal(g.engineIgn.state, ENGINE_OFF);
    assert.equal(sc.sterDysz.bok, -1);
    sc.wejscie[klawisz] = true;
    sc.krok();
    assert.equal(g.engineIgn.state, ENGINE_IGNITION);
    assert.equal(sc.lot.ciag, 0);
    sc.wejscie[klawisz] = false;
    po(sc, 2.1);
    assert.equal(g.engineIgn.state, ENGINE_RUNNING);
  }
});

test('podróż czeka na zapłon, gaszenie usuwa zlecenie, aktywny napęd chroni przed przypadkowym wyłączeniem', BEZ, async () => {
  const sc = await scenaAi(), g = sc.gracz;
  const n = sc.naped = utworzNapedSceny(sc);
  rozkazZasilania(sc, 'silniki', false);
  po(sc, 1);
  n.lec({ x: 20000, y: 0 });
  assert.equal(g.engineIgn.state, ENGINE_IGNITION);
  sc.krok();
  assert.equal(n.podroz, null);
  rozkazZasilania(sc, 'silniki', false);
  assert.equal(n._startPodrozy, false);
  n.przelaczWarp();
  po(sc, 2.1 - DT);
  assert.equal(n.warp.state, 'idle');
  sc.krok();
  assert.equal(n.warp.state, 'charging');
  assert.equal(rozkazZasilania(sc, 'okret'), false);
  assert.equal(rozkazZasilania(sc, 'silniki'), false);
});

test('worker → lustro → kokpit, niezależne stany gracza i NPC, zachowane obiekty i gorący zapłon', BEZ, async () => {
  const sc = await scenaAi('atlas', ['bellator']), l = await scenaAi('atlas', ['bellator'], { lustro: true });
  const p = l.gracz.shipPower, e = l.gracz.engineIgn;
  assert.ok(rozkazZasilania(sc, 'okret', false, sc.kukly[0].id));
  assert.ok(rozkazZasilania(sc, 'silniki', false));
  po(sc, 0.4);
  rozkazZasilania(sc, 'silniki', true);
  zastosujKrok(l, zbierzKrok(sc, DT));
  assert.equal(l.gracz.shipPower, p);
  assert.equal(l.gracz.engineIgn, e);
  assert.equal(e.hot, true);
  assert.deepEqual(e, sc.gracz.engineIgn);
  assert.deepEqual(l.kukly[0].shipPower, sc.kukly[0].shipPower);
  const sw = utworzSwiatInterfejsu();
  odswiezSwiat(sw, { u: utworzUklad(0, 0), dane: [daneOkretu(l.gracz, null, true)], klasy: {} });
  assert.ok(wypelnijStanPasa(utworzStanPasa(), sw).uwagi.includes('Zapłon silników'));
  rozkazZasilania(sc, 'okret', false);
  po(sc, 0.5);
  rozkazZasilania(sc, 'okret', true);
  zastosujKrok(l, zbierzKrok(sc, DT));
  assert.equal(powerStateOf(sw.gracz), POWER_STARTUP);
  const pas = wypelnijStanPasa(utworzStanPasa(), sw); assert.equal(pas.tryb, 'Bez zasilania'); assert.match(pas.uwagi[0], /^Rozruch zasilania \d+%$/);
  assert.equal(impuls(utworzSkaner(), sw.gracz, [], 0), null);
  assert.deepEqual(p, sc.gracz.shipPower);
});

test('wyłączenie zmniejsza sygnaturę wykrywaną przez AI, bliski kontakt zostaje', BEZ, async () => {
  const sc = await scenaAi('atlas', ['bellator']), npc = sc.kukly[0], g = sc.gracz;
  npc.strona = 'piraci';
  const a = npc.model.bodies[0].pos, b = g.model.bodies[0].pos;
  const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  assert.equal(wybierzCel(sc, npc, null, 2 * d)?.id, g.id);
  rozkazZasilania(sc, 'okret', false);
  po(sc, 2);
  assert.equal(wybierzCel(sc, npc, null, 2 * d), null);
  assert.equal(wybierzCel(sc, npc, null, 4 * d)?.id, g.id);
});
