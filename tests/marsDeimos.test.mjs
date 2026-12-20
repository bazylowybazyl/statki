import test from 'node:test';
import assert from 'node:assert/strict';
import { scenaAi, saDaneOkretow } from './helpers/aiScena.mjs';
import { DT } from '../src/okrety-szkielet/stale.js';
import { DEIMOS, osDeimosa, wylotDeimosa } from '../src/okrety-szkielet/walka/deimos.js';
import { ID_BRONI, WALKA, ZD_STRZAL, ZD_TRAF } from '../src/okrety-szkielet/walka/walka.js';
import { zbierzKrok, zastosujKrok } from '../src/okrety-szkielet/migawka.js';
import { CelownikSuperbroni } from '../src/gra/walka/superbronie.js';
import { Dziala3D, profilDziala } from '../src/3d/weapons/dziala3D.js';
import * as THREE from 'three/webgpu';

const modele = { skip: !saDaneOkretow };
const mars = () => scenaAi('supercapital-mars');
const kroki = t => Math.round(t/DT);

test('Deimos na prawdziwym kadłubie strzela co 0,30 s parami z ośmiu wylotów, trafia w cel i cofa okręt', modele, async () => {
  const sc = await mars(), g = sc.gracz, S = sc.superbronie, s = g.deimos.stan, W = sc.walka;
  const [x,y,z] = osDeimosa(g, []);
  const id = sc.dodajOkret('bellator', { x, y:y+4100, z, kurs:0, ai:false });
  sc.krok();
  assert.equal(S.uruchom('deimos', {okret:id, lokalny:[0,0,0]}), 'ok');
  const czasy = [], lufy = [], trafione = [];
  for (let i=1; i<=kroki(4.3); i++) {
    sc.krok();
    for (let j=0; j<W.nStrzalow; j++) {
      const o = j*ZD_STRZAL, a = W.strzaly;
      if (ID_BRONI[a[o+9]] !== 'mars_deimos') continue;
      assert.equal(a[o+10], g.id);
      assert.equal(a[o+11], -1);
      const l = a[o+14], p = wylotDeimosa(g,l,[]);
      assert.ok(Math.hypot(p[0]-a[o],p[1]-a[o+1],p[2]-a[o+2]) < 1);
      assert.ok(a[o+4] > 0.99);
      czasy.push(i); lufy.push(l);
    }
    for (let j=0; j<W.nTrafien; j++) if (ID_BRONI[W.trafienia[j*ZD_TRAF+9]] === 'mars_deimos')
      trafione.push(W.trafienia[j*ZD_TRAF+10]);
  }
  assert.deepEqual(lufy, [0,1,2,3,4,5,6,7]);
  assert.deepEqual(czasy, [3,3,3.3,3.3,3.6,3.6,3.9,3.9].map(kroki));
  assert.ok(trafione.includes(id));
  assert.ok(!trafione.includes(g.id));
  assert.ok(g.model.bodies[0].vel.y < -10);
  assert.equal(s.faza, '');
  assert.equal(s.pary, 4);
  assert.equal(S.uruchom('deimos',{punkt:[x,y+4100,z]}), 'czekaj');
  for (let i=0; i<kroki(DEIMOS.karta.cooldown-1.3); i++) S.krok();
  assert.equal(s.deimos,0);
});

test('Deimos sprawdza stożek 3D i stan mocowania, przerwanie ładowania nie kosztuje przeładowania', modele, async () => {
  const sc = await mars(), g = sc.gracz, S = sc.superbronie, s = g.deimos.stan;
  const [x,y,z] = osDeimosa(g, []), cel = {punkt:[x,y+3000,z]};
  assert.equal(S.uruchom('hexlance',cel),'blokada');
  assert.equal(S.uruchom('deimos',{punkt:[x+430,y+3000,z]}),'os');
  assert.equal(S.uruchom('deimos',{punkt:[x,y+3000,z-430]}),'os');
  assert.equal(S.uruchom('deimos',{punkt:[x,y-3000,z]}),'os');
  assert.equal(S.uruchom('deimos',{punkt:[x,y+18001,z]}),'zasieg');
  assert.equal(S.uruchom('deimos',{punkt:[x+420,y+3000,z]}),'ok');
  assert.equal(S.uruchom('anuluj'),'anulowano');
  assert.equal(S.uruchom('deimos',cel),'ok');
  sc.naped = {warp:{state:'jump'}}; S.krok();
  assert.equal(s.wynik,'blokada');
  sc.naped = null;
  assert.equal(S.uruchom('deimos',cel),'ok');
  g.stan.stan[g.deimos.o] = 1; S.krok();
  assert.equal(s.wynik,'blokada');
  assert.equal(s.deimos,0);
  assert.equal(s.strzal,0);
});

test('Wybór pod 4, postęp, utrata celu i wyciszenie migawki Marsa', modele, async () => {
  const sc = await mars(), l = await mars(), S = sc.superbronie;
  const C = new CelownikSuperbroni({fiz:sc,S:{pauza:false}}, null);
  C.wybierz('hexlance');
  assert.equal(C.wybor,'deimos');
  assert.equal(zbierzKrok(sc,0).deimos,null);
  const [x,y,z] = osDeimosa(sc.gracz, []), id = sc.dodajOkret('bellator',{x,y:y+3000,z,kurs:0,ai:false});
  assert.equal(S.uruchom('deimos',{okret:id,lokalny:[0,0,0]}),'ok');
  sc.krok();
  const k = zbierzKrok(sc,0);
  assert.ok(k.deimos[1].u > 0);
  sc.usunOkret(id);
  sc.krok(); zastosujKrok(l,zbierzKrok(sc,0));
  assert.equal(l.gracz.deimos.stan.wynik,'utrata');
  assert.equal(l.gracz.deimos.stan.deimos,0);
  assert.equal(zbierzKrok(sc,0).deimos,null);
});

test('AI ma niezależną baterię, traci cel po wyłączeniu, a pełna pula nie rozdziela pary', modele, async () => {
  const sc = await mars(), g = sc.gracz, b = g.model.bodies[0].pos, S = sc.superbronie;
  const id = sc.dodajOkret('supercapital-mars', {x:b.x-4500, y:b.y, z:b.z, kurs:0, strona:'piraci', ai:true});
  const npc = sc.walka.okretId(id), s = npc.deimos.stan;
  sc.ai.rozkaz('wlacz', id, true);
  sc.krok();
  for (let i=0; i<30 && !s.faza; i++) sc.krok();
  assert.equal(s.celId, g.id);
  assert.equal(s.faza, 'ladowanie');
  assert.equal(g.deimos.stan.faza, '');
  sc.ai.rozkaz('wlacz', id, false);
  S.krok();
  assert.equal(s.faza, '');
  assert.equal(s.deimos, 0);
  sc.ai.rozkaz('wlacz', id, true);
  sc.krok();
  for (let i=0; i<30 && !s.faza; i++) sc.krok();
  for (let i=1; i<kroki(3); i++) S.krok();
  sc.walka.n = WALKA.maksPociskow - 1;
  S.krok();
  assert.equal(s.wynik, 'blokada');
  assert.equal(s.strzal, 0);
  assert.equal(sc.walka.n, WALKA.maksPociskow-1);
});

test('Efekty Marsa w jednej partii mają skończone dane, wiązki osiągają cel, po zaniku pula jest pusta', () => {
  const d = new Dziala3D(new THREE.Scene(), new THREE.Texture(), { point() {} });
  const x = 6600000, y = -8300000;
  for (const id of ['mars_phobos','mars_pd','mars_valkyrie','mars_flak','mars_deimos']) {
    const p = profilDziala('',id);
    d.poczatek(x,y);
    d.zdarzenie(p,'M',false,0, x,y,0, 0,0,2400, 0,0,0,true);
    d.koniec(0.03);
    assert.ok(d.ile > 1);
    if (p.wiazka) assert.ok(d.dane.some((v,i)=>i<d.ile*16 && i%16===2 && v+d.dane[i+1]>=2400));
    d.poczatek(x,y);
    if (!p.wiazka) d.pocisk(p,'M',x,y,5,15000,0,0,0.07,0.3);
    d.zdarzenie(p,'M',true,0.04,x,y,0,0,0,0,0,0,0,true);
    d.hydra(true,0.04,x,y,0,1,0,0,0,0,0);
    d.ladowanieMarsa({n:8,dane:[x,y,0,1,0,0,0.72,1]});
    d.koniec(0.1);
    assert.ok(d.ile > 10);
    assert.ok(d.dane.subarray(0,d.ile*16).every(Number.isFinite));
    d.poczatek(x,y); d.koniec(1);
    assert.equal(d.ile,0);
    assert.equal(d.mesh.visible,false);
  }
});
