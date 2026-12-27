import test from 'node:test';
import assert from 'node:assert/strict';
import { saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';
import { HIPER_RECZNY, HYPERCRUISE_TUNE } from '../src/data/driveModes.js';
import { utworzNapedSceny } from '../src/okrety-szkielet/naped/wpiecie.js';
import { duchSceny, wybierzCel } from '../src/okrety-szkielet/ai/mozg.js';
import { blokadaNapedu, indeksBroni } from '../src/okrety-szkielet/walka/walka.js';
import { DT } from '../src/okrety-szkielet/stale.js';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów' };
const ZASIEG = HYPERCRUISE_TUNE.massLockRange;
const HAMOWANIE = HIPER_RECZNY.hamowanie * HYPERCRUISE_TUNE.interruptDecelMul;

async function scena(v = 0) {
  const sc = await scenaAi();
  sc.naped = utworzNapedSceny(sc);
  sc.gracz.ustawPoze(0, 0, 0, 0, v);
  return sc;
}

function bellator(sc, z, strona = 'piraci', ai = true) {
  const id = sc.dodajOkret('bellator', { x: 0, y: 0, z, kurs: Math.PI, strona, ai });
  return sc.okrety.find(ok => ok.id === id);
}

test('blokada masy działa w 3D, wróg widzi szybki okręt także w czasie przechwytu', BEZ, async () => {
  const sc = await scena(20000), n = sc.naped;
  const wrog = bellator(sc, ZASIEG + 500);
  n.przelaczHiper();
  sc.krok();
  assert.equal(n.hc.state, 'active');
  assert.ok(n.wyj.duch && n.wyj.reczny3D && blokadaNapedu(n));
  assert.equal(duchSceny(sc), null);
  wrog.ustawPoze(0, 0, 3000, Math.PI);
  sc.krok();
  assert.equal(n.hc.state, 'drop');
  assert.equal(n.hc.speed, 20000 - DT * HAMOWANIE);
  assert.ok(n.wyj.duch && n.hc.interrupted);
  assert.equal(wybierzCel(sc, wrog, duchSceny(sc)), sc.gracz);
  assert.match(n.komunikat.tekst, /wróg.*12 km/);
  for (let i = 0; i < 10; i++) sc.krok();
  assert.equal(n.hc.state, 'idle');
  assert.match(n.przelaczHiper(), /wróg/);
  n.przelaczHiper('dawny');
  sc.krok();
  assert.equal(n.hc.state, 'spool');
});

test('blokada sprawdzana przy starcie, także gdy wróg dołącza po rozkazie. Kukła, sojusznik i wrak przepuszczają', BEZ, async () => {
  const sc = await scena(), n = sc.naped;
  n.przelaczHiper();
  const wrog = bellator(sc, 5000);
  sc.krok();
  assert.equal(n.hc.state, 'idle');
  assert.match(n.komunikat.tekst, /wróg/);
  wrog.dzialajacy = false;
  bellator(sc, -5000, 'tn');
  bellator(sc, 8000, 'piraci', false);
  sc.krok();
  n.przelaczHiper();
  sc.krok();
  assert.equal(n.hc.state, 'active');
  assert.ok(n.hc.speed < HIPER_RECZNY.bezStyku && !n.wyj.duch);
  assert.equal(blokadaNapedu(n), true);
});

for (const tarcza of [true, false]) test(`okręt w ręcznym hipercruise przelatuje przez pocisk w jednym kroku. Przechwyt po trafieniu w ${tarcza ? 'tarczę' : 'kadłub'}`, BEZ, async () => {
  const sc = await scena(300000), n = sc.naped, W = sc.walka;
  sc.ustawTarcze(tarcza);
  n.przelaczHiper();
  for (let i = 0; i < 40; i++) sc.krok();
  assert.ok(n.wyj.duch);
  const p = sc.gracz.model.bodies[0].pos, i = W.n++;
  W.px[i] = p.x + 1550; W.py[i] = p.y; W.pz[i] = p.z; W.vx[i] = -3000;
  W.zycie[i] = 5; W.bron[i] = indeksBroni('railgun_mk2'); W.strzelec[i] = W.mocObj[i] = W.rak[i] = -1;
  W.serial[i] = W.nastSerial++;
  sc.krok();
  assert.equal(W.nTarcz, tarcza ? 1 : 0);
  assert.equal(W.nTrafien, tarcza ? 0 : 1);
  W.zerujZdarzenia();   // tak jak przy wydaniu rozkazu między krokami fizyki
  sc.krok();
  assert.equal(n.hc.state, 'drop');
  assert.equal(n.hc.speed, 300000 - DT * HAMOWANIE);
  assert.match(n.komunikat.tekst, /trafienie/);
});
