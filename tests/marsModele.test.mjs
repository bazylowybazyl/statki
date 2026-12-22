import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { MASTER_WEAPONS } from '../src/data/weapons.js';
import { RODZINA_BRONI, RODZINY_WIEZ, skalaWiezy } from '../src/okrety-szkielet/walka/bronie.js';
import { wiezeModelu } from '../src/okrety-szkielet/walka/gniazda.js';
import { POZA_FLOAT } from '../src/okrety-szkielet/plyty/plyty.js';
import { STRUGA_LOTU } from '../src/okrety-szkielet/lot.js';
import { WEAPON3D_FAMILY, buildWeapon3D, weapon3DScale } from '../src/3d/ships3d/weapons/weapons3D.js';
import { DyszeObraz, DyszeOkretu } from '../src/3d/okretySzkielet/dysze3D.js';
import { Turret2D } from '../src/vfx/turret2D.js';
import { daneModelu } from './helpers/aiScena.mjs';

const klucz = 'supercapital-mars';
const wieze = ['mars_phobos', 'mars_valkyrie', 'mars_hydra', 'mars_flak', 'mars_pd'];

test('Mars — geometria obu poziomów kończy się na wylotach rdzenia, skala jest wspólna z kadłubem', () => {
  for (const id of wieze) {
    const rodzina = WEAPON3D_FAMILY[id], def = MASTER_WEAPONS[id];
    assert.equal(rodzina, RODZINA_BRONI[id]);
    assert.equal(rodzina, def.model3D);
    for (const klasa of ['S', 'M', 'L', 'Capital']) {
      assert.equal(weapon3DScale(def, klasa), skalaWiezy(id, klasa));
      assert.equal(weapon3DScale(def, klasa), 1550 / 2449.6);
    }
    const R = RODZINY_WIEZ[rodzina], budzet = [];
    assert.deepEqual(Turret2D.resolveSpec(id, def.category).m, R.lufy.map(([y]) => [R.t[0] + R.wylot, y]));
    for (const typ of ['frigate', 'destroyer', 'battleship', 'supercapital']) {
      const statek = { type: typ }, p = {}, s = skalaWiezy(id);
      assert.equal(Turret2D.turretScaleFor(def, statek), s);
      for (let i = 0; i < R.lufy.length; i++) {
        Turret2D.writeMuzzleOffset(statek, def, i, p);
        assert.deepEqual(p, { x: (R.t[0] + R.wylot) * s, y: R.lufy[i][0] * s });
      }
    }
    for (const lod of [0, 1]) {
      const m = buildWeapon3D(rodzina, { lod });
      assert.equal(m.lod, lod);
      assert.equal(m, buildWeapon3D(rodzina, { lod }), 'geometria z pamięci podręcznej');
      assert.deepEqual(m.trunnion, R.t);
      assert.deepEqual(m.barrels, R.lufy);
      assert.deepEqual(m.pitch, R.pion);
      assert.equal(m.barrelShift, R.przes);
      assert.equal(m.launcher, !!R.wyrzutnia);
      const lufa = m.parts.barrel.build();
      // Na osi leży środek czoła lufy. Na tyle kaset Hydry są asymetryczne płyty.
      const p = lufa.position, y = [], z = [];
      for (let i = 0; i < p.length; i += 3) {
        assert.ok(p[i] <= R.wylot, id);
        if (p[i] === R.wylot) { y.push(p[i + 1]); z.push(p[i + 2]); }
      }
      for (const a of [y, z]) assert.ok(a.length > 2 && Math.abs(Math.max(...a) + Math.min(...a)) < 1e-4, id);
      budzet.push(m.parts.ring.build().triangleCount + m.parts.housing.build().triangleCount + lufa.triangleCount * R.lufy.length);
    }
    assert.ok(budzet[1] < budzet[0] * 0.2, id);
  }
  assert.equal(WEAPON3D_FAMILY.mars_deimos, null, 'Deimos jest częścią kadłuba');
});

test('Mars — widoczne podstawy wież oraz dwie strugi ARES przypięte do silników',
  { skip: !existsSync('assets/statki-szkielet/supercapital-mars/plyty.json') }, async () => {
    const d = await daneModelu(klucz), M = d.M;
    const gniazda = wiezeModelu(d).filter(w => w.rodzinaObrazu);
    assert.deepEqual(new Set(gniazda.map(w => w.bron)), new Set(wieze));
    const dolne = gniazda.filter(w => w.gora === -1);
    assert.deepEqual(dolne.map(w => w.bron).sort(),
      ['mars_flak', 'mars_pd', 'mars_pd', 'mars_phobos', 'mars_phobos', 'mars_valkyrie']);
    for (const w of gniazda) {
      assert.equal(w.ukryjCzesc, false);
      assert.equal(w.gora, Math.sign(w.p[2] + d.com[2]));
      assert.equal(w.skala, weapon3DScale(MASTER_WEAPONS[w.bron]));
    }
    const poza = new Float32Array(M.n * POZA_FLOAT);
    for (let b = 0; b < poza.length; b += POZA_FLOAT) poza[b] = poza[b + 5] = poza[b + 10] = 1;
    const ok = { d, stan: { M, poza, stan: new Uint8Array(M.n) } };
    const dy = new DyszeOkretu(ok, {}, { struga: 1, blysk: 0 }), obraz = new DyszeObraz(4);
    assert.equal(dy.glowne.length, 2);
    for (const g of dy.glowne) {
      assert.match(M.nazwa[g.plyta], /^czesc__silnik-/);
      const [x, y, z] = g.p.map((v, i) => v + d.com[i]);
      assert.ok(Math.abs(x + 775) < 0.1 && Math.abs(Math.abs(y) - 103.77) < 0.1 && Math.abs(z - 12.655) < 0.1);
      assert.ok(Math.abs(g.r - 17.717) < 0.01);
      assert.equal(g.proporcja, 74 / 28);
      // Ramka przy krawędzi wylotu ma proste boki i łuk w każdym narożu.
      const P = d.glb.partie.find(p => p.material.name === 'Mars • lod');
      let ry = 0, rz = 0, narozniki = 0;
      for (let i = 0; i < P.obj.length; i++) {
        if (P.obj[i] !== g.plyta || P.pos[i * 3] > g.p[0] + 5) continue;
        const u = P.pos[i * 3 + 1] - g.p[1], v = P.pos[i * 3 + 2] - g.p[2];
        ry = Math.max(ry, Math.abs(u));
        rz = Math.max(rz, Math.abs(v));
        if (Math.abs(u) > 0.88 * g.r && Math.abs(v) > 0.94 * g.r * g.proporcja)
          narozniki |= 1 << ((u > 0 ? 1 : 0) + (v > 0 ? 2 : 0));
      }
      assert.ok(Math.abs(ry - g.r) < 0.1 && Math.abs(rz - g.r * g.proporcja) < 0.1);
      assert.equal(narozniki, 15, 'wszystkie rogi ramki wychodzą poza elipsę wpisaną w wylot');
    }
    function klatka(R = [1, 0, 0, 0, 1, 0, 0, 0, 1]) {
      obraz.poczatek();
      obraz.dodaj(dy, { pos: [0, 0, 0], R });
      obraz.koniec();
    }
    klatka();
    assert.equal(obraz.n, 2);
    const a = obraz.dane;
    const G = obraz.geo.getAttribute('iJetG');
    const przekroj = i => [G.getX(i), G.getY(i), G.getZ(i), G.getW(i)];
    const proporcja = Math.fround(74 / 28);
    for (let i = 0; i < 2; i++) assert.deepEqual(przekroj(i), [0, 0, 1, proporcja]);
    assert.equal(a[4], -1, 'obie dysze kierują strugę ku rufie');
    assert.ok(a[14] > a[12] && a[20] > a[21] && a[21] > a[22], 'fioletowy rdzeń i pomarańczowy brzeg');
    dy.ciag = STRUGA_LOTU.pelny;
    klatka();
    const dlugosc = a[3], szerokosc = a[6];
    assert.ok(szerokosc >= a[7] && szerokosc < 1.65 * a[7], 'wąski płaszcz wokół wylotu Marsa');
    dy.ciag = STRUGA_LOTU.dopalacz;
    klatka();
    assert.ok(a[3] > dlugosc, 'dopalacz wydłuża strugę');
    assert.equal(a[6], szerokosc, 'dopalacz zachowuje przekrój');
    const b = POZA_FLOAT * dy.glowne[0].plyta;
    poza[b + 5] = poza[b + 10] = 0;
    poza[b + 6] = -1; poza[b + 9] = 1;
    klatka([0, -1, 0, 1, 0, 0, 0, 0, 1]);
    assert.deepEqual(przekroj(0), [1, 0, 0, proporcja], 'obrót płyty i okrętu przenosi pion szczeliny');
    assert.deepEqual(przekroj(1), [0, 0, 1, proporcja], 'przechył jednej dyszy nie obraca drugiej');
    ok.stan.stan[dy.glowne[0].plyta] = 1;
    klatka();
    assert.equal(obraz.n, 1, 'oderwanie gasi tylko własną strugę');
  });
