import test from 'node:test';
import assert from 'node:assert/strict';
import { HIPER_RECZNY, HYPERCRUISE_RING as P, HYPERCRUISE_TUNE } from '../src/data/driveModes.js';
import { planOrbity21, punktOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { wymiaryStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { bramaWPrzerwie21, lukBramy21 } from '../src/game/ringStocznia/bramy21.js';
import { ustawPrzerwe21 } from '../src/game/tor21/przerwa21.js';
import { nowePodejscieRingu, podejscieRingu } from '../src/okrety-szkielet/naped/podejscieRingu.js';
import { DLUGI } from './helpers/dlugie.mjs';
import { saDaneOkretow } from './helpers/aiScena.mjs';

const o = planOrbity21({ R: 6371000, x: 0, y: 0 }, { x: 1.5e8, y: 9.5e6 }, wymiaryStoczni(undefined, 'C')).orbita;
ustawPrzerwe21(o);
const pas = { bokOd: -22160, bokDo: 15200, zOd: -5540, zDo: 9900 };
const G = { x: -3e8, y: 1e9, r: o.r, orbita: o, pas };
const przod = { x: -1, y: 0, z: 0 }, wDol = { x: 0, y: 0, z: -1 }, wzdluz = { x: 0, y: 1, z: 0 };
const punkt = (bok, z = 0) => ({ x: G.x + G.r + bok, y: G.y, z });
const probuj = (s, D, orbita = false) => podejscieRingu(nowePodejscieRingu(), G, s, D, HIPER_RECZNY.hamowanie, 1/60, orbita);

test('oblot na 200 km i przelot obok miasta są wolne, odejście prosto w konstrukcję ma limit', () => {
  const s = punkt(-150000);
  assert.equal(probuj(s, wzdluz, true).limit, Infinity);
  assert.ok(Number.isFinite(probuj(s, wzdluz).droga), 'sama styczna trafia w ring');
  const odlot = probuj(s, { x: 1, y: 0, z: 0 });
  assert.ok(odlot.limit > 30000 && odlot.limit < 80000);
  assert.equal(probuj(punkt(30000), wzdluz).limit, Infinity);
  assert.equal(probuj(punkt(0, 40000), przod).limit, Infinity);
  assert.equal(probuj(punkt(P.przedBrama), { x: 1, y: 0, z: 0 }).wyjdz, false);
  assert.equal(probuj(punkt(P.przedBrama), przod).wyjdz, true);
});

test('łagodna redukcja w osi wlotu i pionie kończy się przed ringiem także przy 120 Hz', () => {
  for (const dt of [1/60, 1/120]) for (const D of [przod, wDol]) {
    const s = D === przod ? punkt(pas.bokDo + 250000) : punkt(0, pas.zDo + 250000);
    const r = nowePodejscieRingu();
    let v = Infinity, zblizenie = false, zabudowa = false;
    for (let i = 0; i < 30 / dt; i++) {
      podejscieRingu(r, G, s, D, HIPER_RECZNY.hamowanie, dt);
      assert.ok(r.limit <= v && (v === Infinity || v - r.limit <= HIPER_RECZNY.hamowanie * dt));
      v = r.limit;
      if (r.odstep >= 40000 && r.odstep < 41000) { assert.ok(v > 10000 && v < 30000); zblizenie = true; }
      if (r.odstep >= 9000 && r.odstep < 10000) { assert.ok(v > 2000 && v < 5000); zabudowa = true; }
      if (r.wyjdz) break;
      s.x += D.x * v * dt; s.z += D.z * v * dt;
    }
    assert.ok(zblizenie && zabudowa && r.wyjdz);
    assert.equal(v, HYPERCRUISE_TUNE.exitSpeed);
    assert.ok(r.odstep <= P.wyjscie && r.odstep > P.wyjscie - 20);
  }
});

test('najbliższa czynna brama po obu stronach przerwy i szwu kąta, z punktem po stronie kosmosu', () => {
  const r = nowePodejscieRingu();
  for (const sektor of [-10, 32, 159, 180, 640, 860, o.liczba - 10]) {
    const s = punktOrbity21(G, o, (sektor + .5) * o.krok, 60000, 70000);
    podejscieRingu(r, G, s, wDol, HIPER_RECZNY.hamowanie, 1/60);
    let nr = 0, d = Infinity;
    for (let i = 0; i < o.wloty.ile; i++) {
      if (bramaWPrzerwie21(o, i)) continue;
      const p = punktOrbity21(G, o, lukBramy21(o, i), P.przedBrama);
      const droga = Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z);
      if (droga < d) { nr = i+1; d = droga; }
    }
    assert.equal(r.brama, nr);
    assert.ok(Math.abs(r.odleglosc - d) < 1e-4);
    assert.ok(Math.abs(Math.hypot(r.x - G.x, r.y - G.y) - G.r - P.przedBrama) < 1e-4);
  }
  podejscieRingu(r, null, punkt(0), wDol, HIPER_RECZNY.hamowanie, 1/60);
  assert.equal(r.brama, 0); assert.equal(r.limit, Infinity);
  assert.deepEqual(structuredClone(r), nowePodejscieRingu());
});

test('Atlas i pełny ring z łukiem toru w scenie gry, od niskiej orbity do podejścia przed G0001',
  saDaneOkretow ? DLUGI : { skip: 'brak danych okrętów' }, async () => {
    const { ring, scenaPrzyRingu, naRingu, postaw, wRingu } = await import('./helpers/ringGry.mjs');
    const { utworzNapedSceny } = await import('../src/okrety-szkielet/naped/wpiecie.js');
    const w = ring('Ziemia', { przerwa: true }), sc = await scenaPrzyRingu('atlas', w), R = sc.ring;
    const r = nowePodejscieRingu(), luk = lukBramy21(w.o, 0);
    for (let i = 0; i < 720; i++) {
      const s = naRingu(w, i * w.o.obwod / 720, -150000);
      podejscieRingu(r, R, s, { x: Math.cos(s.kurs), y: Math.sin(s.kurs), z: 0 }, HIPER_RECZNY.hamowanie, 1/60, true);
      assert.ok(r.limit >= HIPER_RECZNY.orbita, 'łuk toru nie zamyka niskiej orbity');
    }
    const obwod = R.pole.zabudowa.kawalki.find(k => k.trasa)?.trasa.obwod;
    const q = obwod.poza(obwod.uPowrotu * .45, 0, 0, {});
    assert.ok(Math.hypot(q.x, q.y) < R.r - 100000);
    const nad = { x: R.x + q.x, y: R.y + q.y, z: q.z + 30000 };
    podejscieRingu(r, R, nad, wDol, HIPER_RECZNY.hamowanie, 1/60);
    assert.ok(r.droga > 15000 && r.droga < 30000, 'pion nad szyną ma limit');
    // Cofnij się od szyny po wielkim kole. O tyle samo powinna wzrosnąć droga do przeszkody.
    const promien = Math.hypot(q.x, q.y, q.z), rho = Math.hypot(q.x, q.y);
    const doSzyny = d => {
      const a = d / promien, c = Math.cos(a), s = Math.sin(a);
      const u = { x: R.x + q.x*c + promien*q.y*s/rho, y: R.y + q.y*c - promien*q.x*s/rho, z: q.z*c };
      const D = { x: q.x*s/promien - q.y*c/rho, y: q.y*s/promien + q.x*c/rho, z: q.z*s/promien };
      return podejscieRingu(r, R, u, D, HIPER_RECZNY.hamowanie, 1/60, true).droga;
    };
    assert.ok(Math.abs(doSzyny(750000) - doSzyny(75000) - 675000) < .1);
    postaw(w, sc.gracz, { luk, bok: 180000, kurs: -90 });
    sc.naped = utworzNapedSceny(sc);
    sc.wejscie.naprzod = true;
    sc.naped.przelaczHiper();
    let maks = 0;
    for (let i = 0; i < 30 * 60; i++) {
      sc.krok();
      maks = Math.max(maks, sc.naped.hc.speed);
      if (!sc.naped.zajety()) break;
    }
    const b = sc.gracz.model.bodies[0], bok = wRingu(w, b.pos).bok;
    assert.ok(maks > 20000 && !sc.naped.zajety());
    assert.ok(Math.hypot(b.vel.x, b.vel.y, b.vel.z) <= 1001);
    assert.ok(bok > P.przedBrama && bok < P.przedBrama + 2000, 'stery wracają przed bramą, bok ' + bok);
    assert.equal(sc.gracz.zniszczony, false);
  });
