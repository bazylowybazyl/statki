// Próba kształtu nad dużą Ziemią. Płyta, domy, rzucające cień i ruch używają tego samego brzegu.
import { STOCZNIA_W } from '../src/game/ringSzeroki/stocznia.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, DataTexture } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { PLAN_TN, glebiaPlyty21, glebiaWyspy21, miejsceKorony21, rozwiniecie21, wPorcie21, zgiecie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { korpusOrbity21, liczbyOrbity21, montazOrbity21, PRZEKROJ_KADLUBA21 } from '../src/game/ringStocznia/orbita21.js';
import { Kadlub21 } from '../src/game/ringStocznia/bryly21/kadlub21.js';
import { PEWNE21 } from '../src/game/ringStocznia/bryly21/drzewo21.js';
import { nawierzchnia21 } from '../src/3d/ringStocznia/nawierzchnia21.js';
import { stoi21 } from '../src/3d/ringStocznia/rzucajacy21.js';
import { cofniecieLadu21 } from '../src/game/ringStocznia/wyspy21.js';
import { lukBramy21 } from '../src/game/ringStocznia/bramy21.js';
import { dworce21 } from '../src/game/dworzec21/miejsca21.js';
import { ustawPrzerwe21 } from '../src/game/tor21/przerwa21.js';
import { plikiRingu } from '../src/okrety-szkielet/ring/dane.js';
import { budowa } from './helpers/ringGry.mjs';

const plan = () => zbudujDuzyUklad(21).planets.find(p => p.id === 'earth').ringTN.plan;

test('tarasy: siedem wysp przy bramach, nieregularne obrzeża, bez zmiany kanału, stoczni i dworców', () => {
  const o = ustawPrzerwe21(plan().orbita), zwykly = ustawPrzerwe21({ ...plan().orbita, ladRingu: null }), u = rozwiniecie21(o);
  assert.deepEqual(dworce21(o), dworce21(zwykly));
  assert.equal(zgiecie21(rozwiniecie21(zwykly), 0), 1);
  assert.equal(Object.hasOwn(liczbyOrbity21(zwykly), 'ladRingu'), false);
  assert.equal(miejsceKorony21(u, 0), false);
  assert.ok(wPorcie21(o, 0, 1000) && !wPorcie21(o, 0, 5600));
  // Podejścia „Autostrada”, „Ulice”, „Dworzec” i „Aleja” z ukladStoczni.js.
  for (const [s, t] of [[31830, 13147], [32350, 4960], [32610, 15243]]) assert.ok(!wPorcie21(o, s, t, 240));
  for (let i = 0; i < 7; i++) assert.ok(!wPorcie21(o, lukBramy21(o, i), 1400), 'brama G' + (i + 1));
  for (const d of dworce21(o).filter(d => d.rodzaj === 'miejski')) {
    const t = PLAN_TN.brzeg - d.bok;
    for (const x of [-1500, 0, 1500]) {
      assert.ok(!wPorcie21(o, d.s + x, t - 120, 52) && !wPorcie21(o, d.s + x, t + 120, 52), d.id);
      assert.ok(glebiaPlyty21(o, d.s + x) > t + 120);
    }
  }
  assert.equal(glebiaPlyty21(plan().orbita, 550000), 0, 'po wyłączeniu toru zostaje sam ląd');
  let wysp = 0, byla = false, luki = 0, stoja = 0;
  for (let s = -60000; s <= 300000; s += 100) {
    const g = glebiaWyspy21(o, s);
    if (g > 0 && !byla) wysp++;
    byla = g > 0;
    assert.equal(zgiecie21(u, s), 0);
    assert.equal(wPorcie21(o, s, 0), wPorcie21(zwykly, s, 0));
    assert.equal(wPorcie21(o, s, 7200, 25), wPorcie21(o, s + o.obwod, 7200, 25));
    assert.ok(glebiaPlyty21(o, s) >= cofniecieLadu21(o, s));
    if (g > 8000) {
      if (wPorcie21(o, s, g - 900, 60)) luki++;
      else stoja++;
    }
  }
  assert.equal(wysp, 7);
  assert.ok(luki > 100 && stoja > 100, 'prześwity między kwartałami');
  for (const s of [-81000, 80300, 119000, 202000, 361000, 7e6, -8e6, .5 * o.obwod]) {
    assert.equal(glebiaWyspy21(o, s), 0);
    assert.ok(wPorcie21(o, s, 120) && wPorcie21(o, s, 12400) && wPorcie21(o, s, PLAN_TN.W));
  }
  assert.equal(wPorcie21(zwykly, 7e6, 12400), false);
});

test('tarasy: cień domu znika w tych samych lukach co zabudowa i ruch uliczny', () => {
  const o = plan().orbita, u = rozwiniecie21(o);
  const domy = [0, 0, 0, 1, 80, 60, 75, 0], rzuca = stoi21({ domy, orbita: o, u });
  let ile = 0;
  for (let k = -2; k <= 10; k++) for (let x = 0; x < PLAN_TN.L; x += 351) {
    const s = k * u.okres + x * u.skala, t = Math.max(100, glebiaWyspy21(o, s) - 850);
    domy[0] = x; domy[1] = t;
    assert.equal(rzuca(k, 0), !wPorcie21(o, s, t, domy[4] * .55));
    if (rzuca(k, 0)) ile++;
  }
  assert.ok(ile > 100 && ile < 900);
});

test('tarasy: rzeczywista siatka nawierzchni kończy się razem z wyspami i nie ma stropu', () => {
  const o = ustawPrzerwe21(plan().orbita), u = rozwiniecie21(o), mapa = new DataTexture();
  const p = nawierzchnia21(o, u, uniform(new Vector3(0, 0, 1)), mapa, montazOrbity21(o));
  const g = p.mesh.geometry, a = g.attributes.ulice, xyz = g.attributes.position;
  for (const sektor of [0, 21, 132, 160, 858, 1010, 5600, -6]) {
    p.ustaw(sektor, 0, 0, { cx: 0, cy: 0 });
    const s0 = Math.round(sektor * o.krok / u.okres) * u.okres;
    let plyt = 0;
    for (let i = 0; i < g.drawRange.count; i++) {
      const j = g.index.array[i];
      assert.ok(xyz.getZ(j) <= PLAN_TN.poziom);
      if (a.getZ(j) !== 0) continue;
      const s = s0 + a.getX(j) * u.skala, t = a.getY(j);
      assert.ok(t <= glebiaPlyty21(o, s) + 1);
      assert.ok(Math.abs(Math.sqrt(xyz.getX(j) ** 2 + xyz.getY(j) ** 2) - o.r - (PLAN_TN.brzeg - t)) < 1);
      plyt++;
    }
    assert.equal(plyt > 0, sektor !== 5600);
  }
  g.dispose(); p.mesh.material.dispose(); mapa.dispose();
});

test('tarasy w workerze: bez dawnej fali, z domami i płytą na wyspach, czynne ściany kanału i brama', () => {
  const { orbita: o, srodek } = plan();
  assert.deepEqual(plikiRingu(o, true), ['dworce', 'lewa', 'miasto', 'kanal', 'stocznia']);
  const { pole } = budowa({ o, uklad: { srodekRingu: srodek }, u: { X: 0, Y: 0 }, dworce: true }).ring;
  // ta wieża stoi na pierwszej wyspie także w obrazie
  assert.ok(!wPorcie21(o, -26350, PLAN_TN.brzeg + 8500, 125));
  assert.ok(pole.odstep(-26350, -8500, 100) < -10, 'wieża z kolizjeRinguRdzen');
  assert.ok(pole.odstep(-26350, -8500, -500) < -50, 'płyta pod nią');
  assert.ok(pole.odstep(200000, -8500, -400) > 350, 'między wyspami pusto');
  assert.ok(pole.odstep(0, -13950, 7500) > 350, 'bez fali');
  assert.ok(pole.odstep(200000, 1600, -1300) < 60);
  assert.ok(pole.odstep(lukBramy21(o, 0) + 2300, 14000, 0) < 0);
  // stocznia wojskowa stoi na pokładzie od strony kosmosu, po stronie wysp i przy ich domach niczego nie dokłada
  assert.ok(pole.odstep(STOCZNIA_W.s - 2720, 4970, 0) < 0, 'Aquila przy nabrzeżu stoczni'); assert.ok(pole.odstep(STOCZNIA_W.s - 2720, -8500, 100) > 350, 'od strony lądu pusto');
});

test('wyspy: pole zgadza się z trójkątami lica między wierszami, przy grodziach, na skosach i przy R01', () => {
  const o = ustawPrzerwe21(plan().orbita);
  o.tunelA = true;
  const H = new Kadlub21(liczbyOrbity21(o)), C = korpusOrbity21(PRZEKROJ_KADLUBA21, 0, o, 0);
  const { luk, krawedzie: [A, B] } = C.przerwa;
  const odstep = (s, bok, z) => { H.Q.set([s, bok, z]); H.czytaj(); return H.Q[3]; };
  const brzeg = i => {
    const j = 3 * (i * C.profil.length + 2);
    return Math.hypot(C.punkty[j], C.punkty[j + 1]) - o.r;
  };
  const s = i => luk[i] > o.obwod / 2 ? luk[i] - o.obwod : luk[i];
  assert.equal(luk[0], o.przerwa.do * o.krok);
  assert.equal(luk.at(-1), A.s);
  assert.ok(luk.every(x => x <= A.s || x >= luk[0]));
  assert.ok(odstep(500000, -7000, -1800) > 0);
  assert.ok(odstep(A.s - 1500, 0, -3500) > 0 && odstep(B.s + 1500, 0, -3500) > 0);
  let ile = 0;
  for (let i = 1; i < luk.length; i++) {
    const a = s(i - 1), b = s(i);
    if (b < a || b < -62000 || a > 2000000) continue;
    const y0 = brzeg(i - 1), y1 = brzeg(i);
    for (const f of [.1, .5, .9]) {
      const x = a + (b - a) * f, y = y0 + (y1 - y0) * f;
      assert.ok(y <= PLAN_TN.brzeg - glebiaPlyty21(o, x), 'podparcie płyty przy ' + x);
      if (x >= luk[0] && x < B.s + 10) continue; // poszycie Klifu przed grodzią
      assert.ok(Math.abs(odstep(x, y, -1800)) < 1, 'lico przy ' + x);
      assert.ok(odstep(x, y - 10, -1800) > 0 && odstep(x, y + 10, -1800) < 0, 'strony przy ' + x);
      assert.ok(odstep(x, y - 7500, -1800) <= PEWNE21);
      ile++;
    }
  }
  assert.ok(ile > 1000);
});
