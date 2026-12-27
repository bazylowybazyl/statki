import test from 'node:test';
import assert from 'node:assert/strict';
import { ORBITA, KRES, geografia, osieGlobu, bazaLotu } from '../src/game/planeta21/uklad.js';
import { przygotujPole } from '../src/game/planeta21/pole.js';
import { strefaPlanety, przygotujLot, sterPionowy, zastosujLot } from '../src/okrety-szkielet/lotPlanetarny.js';
import { utworzLot, krokLotu, wejscieLotu } from '../src/okrety-szkielet/lot.js';
import { dodajPlanete, modulPlanety, ustawKamerePlanety, PRZELACZNIK_PLANETY, PRZELACZNIK_LASU } from '../src/gra/planeta21/modul.js';
import { wyborStoczni } from '../src/gra/stocznia/stanStoczni.js';
import { utworzKamere, krokKamery, rzutNaEkran } from '../src/gra/kamera.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { celePodrozy, kuleFizyki, odlegloscCelu, tekstOdleglosci } from '../src/gra/naped/kule.js';
import { punktPrzyCiele, planujTrase, trasaWolna } from '../src/okrety-szkielet/naped/trasa.js';
import { getOutermostBeltEdgeAu } from '../src/data/asteroidTypes.js';

const R = 5675000, geo = {}, m = new Float64Array(9);
const blisko = (x,y) => assert.ok(Math.abs(x-y) < 1e-6, x+' ≠ '+y);
test('F2 pozwala porównać las na żywo, F9 przywraca widok 400 m nad bukami', async () => {
  assert.ok(PRZELACZNIK_PLANETY.opcje.some(o => o.wartosc === 'las21'));
  assert.equal(PRZELACZNIK_LASU.domyslna, 'gesty');
  assert.equal(PRZELACZNIK_LASU.tryb, 'naZywo');
  assert.ok(PRZELACZNIK_LASU.opcje.some(o => o.wartosc === 'przestrzenny'));
  const mapa = zbudujUklad(21);
  dodajPlanete(mapa, R, 'las21');
  assert.equal(wyborStoczni({}, mapa), null);
  const k = mapa.planeta21, u = { X: 567, Y: -211 }, kam = utworzKamere();
  const obraz = { woda: { reset() {} }, bezOsrodka() {}, grunt: () => ({ h: 713 }) };
  let poza;
  const ctx = { u, kam, okno: { H: 1080 }, fiz: {}, lot21: { k, obraz },
    F: { reset: async () => {}, ustawGracza: (x, y, z) => { poza = [x + u.X - k.x, y + u.Y + k.y, z]; } } };
  assert.equal(modulPlanety.akcja('scena.reset', ctx), true);
  await Promise.resolve();
  blisko(geografia(...poza, geo), R + 713 + 400);
  blisko(geo.lon, 37.53119 * Math.PI / 180);
  blisko(geo.lat, 8.44285 * Math.PI / 180);
  assert.equal(kam.tryb, 'wolna');
  assert.equal(kam.katCel, 66);
});
test('Planeta 21 jest opcjonalnym celem poza orbitami i zachowuje skalę', () => {
  for (const orbity of [1,5,10]) {
    const u = zbudujUklad(21,{orbity});
    assert.ok(!celePodrozy(u).some(k=>k.id==='planeta21'));
    dodajPlanete(u,R,'sol');
    const kule = kuleFizyki(u,{X:0,Y:0}), p = kule.pop();
    assert.equal(p.R,R);
    assert.ok(p.rOmin > R + ORBITA);
    assert.equal(tekstOdleglosci(143473,p.id),'143,5 km');
    // Na biegunie i na równiku cel i wysokościomierz wskazują tę samą
    // wysokość n.p.m. Przy skoku rOmin wciąż chroni atmosferę.
    for (const z of [-1,0,1]) {
      const h=143500, x=p.x+(1-z*z)*(R+h);
      blisko(odlegloscCelu(p,[p],null,x,p.y,z*(R+h)),h);
    }
    const sun = kule.find(k => k.id === 'sun');
    assert.ok(Math.hypot(sun.x-p.x,sun.y-p.y)-p.rOmin > getOutermostBeltEdgeAu()*u.auInWorldUnits);
    assert.ok(celePodrozy(u).some(k=>k.id===p.id));
    for (const k of kule) assert.ok(Math.hypot(p.x-k.x,p.y-k.y) > p.rOmin+k.rOmin);
  }
});
test('TRAVEL TO omija glob w obie strony i oddaje sterowanie nad atmosferą', () => {
  for (const orbity of [1,5,10]) {
    const u = zbudujUklad(21, {orbity});
    dodajPlanete(u,R,'sol');
    const kule = kuleFizyki(u,{X:0,Y:0});
    const p = kule.find(k => k.id === 'planeta21'), ziemia = kule.find(k => k.id === 'earth');
    const start = punktPrzyCiele(ziemia, {x:ziemia.x - 1000, y:ziemia.y});
    const meta = punktPrzyCiele(p,start), powrot = punktPrzyCiele(ziemia,meta);
    const h = Math.hypot(meta.x-p.x,meta.y-p.y) - R;
    assert.ok(h > ORBITA && h < KRES);
    assert.ok(trasaWolna(start, planujTrase(start,meta,kule),kule));
    assert.ok(trasaWolna(meta, planujTrase(meta,powrot,kule),kule));
  }
});
test('Pion sterowania, promień terenu i oś kamery są zgodne również na drugiej półkuli', () => {
  const u = { X:0,Y:0 }, k = { x:0,y:0,R };
  for (const [lon,lat] of [[0,0],[1,1.56],[-1,-1.56],[2,0],[Math.PI,0.2]]) {
    osieGlobu(lon,lat,m);
    const pos = [m[6],m[7],m[8]].map(x=>x*(R+7000));
    blisko(geografia(...pos,geo),R+7000);
    blisko(geo.lat,lat); blisko(Math.cos(geo.lon-lon),1);
    bazaLotu(...pos,R,m);
    for(let i=0;i<3;i++) blisko(m[i+6],pos[i]/(R+7000));
    const cam = krokKamery(utworzKamere(),{dt:0,u,poza:pos,v:[0,0]});
    ustawKamerePlanety(cam,k,[],m,[0,0,0],pos,u);
    const px = rzutNaEkran(cam,...pos);
    blisko(px.x,800); blisko(px.y,450);
    blisko(cam.przod.reduce((s,n,i)=>s+n*m[i+6],0),-Math.cos(40*Math.PI/180));
  }
});
test('kamera podąża za tonącym Atlasem tylko do powierzchni oceanu', () => {
  const u = { X:256,Y:0 }, k = { x:8300000,y:4200000,R };
  const pos = [k.x-u.X,-k.y,R-1500];
  const cam = krokKamery(utworzKamere(),{dt:0,u,poza:pos,v:[0,0]});
  ustawKamerePlanety(cam,k,[],m,[0,0,0],pos,u);
  blisko(cam.cel[2],R);
  assert.ok(cam.position.z>R);
});
test('Przejęcie sterów po TRAVEL TO zachowuje pion i pozycję oka', () => {
  const pos = [0,-R-143000,0], k = { x:0, y:0, R };
  const ctx = { fiz:{}, u:{X:0,Y:0}, kule:[], lot21:{k,m,o:[0,0,0],obrazy:[{k}]},
    okr3d:{obrazGracza:()=>({rama:{pos}})} };
  function kadr() {
    const cam = krokKamery(utworzKamere(),{dt:0,u:ctx.u,poza:pos,v:[0,0]});
    modulPlanety.poKamerze(ctx,{cam});
    return cam;
  }
  const dolot = kadr();
  blisko(dolot.przod[1], Math.cos(40*Math.PI/180));
  ctx.fiz.atmosfera = {h:143000};
  const stery = kadr();
  assert.deepEqual(stery.position,dolot.position);
  assert.deepEqual(stery.quaternion,dolot.quaternion);
});
const w = 32, h = 16;
const pole = przygotujPole({ width:w, height:h, data:new Uint8Array(4*w*h),
  heightM:new Int16Array(w*h).fill(210), temp:new Uint8Array(w*h), moist:new Uint8Array(w*h) },R,21);
function lot() {
  const p = strefaPlanety({x:0,y:0,R},pole), s = utworzLot(), wej = wejscieLotu();
  const b = {pos:{x:R+141000,y:0,z:0}, vel:{x:0,y:0,z:0}, angVel:{x:0,y:0,z:0}};
  const rot = [0,0,1,1,0,0,0,1,0];
  const g = {model:{bodies:[b],D:{_refreshRot:()=>rot,config:{},wake(){}}}, d:{obrys:{x0:-600,x1:600,y0:-250,y1:250,z0:-160}}};
  return { p,s,wej,b,g };
}
test('Bez napędu w atmosferze zostają ciężar i opór, stery wracają po zasileniu', () => {
  const {p,s,wej,b,g} = lot(), dt = 1/60;
  b.pos.x = R + 4300;
  b.vel.y = 400;
  przygotujLot(p,g,s,null);
  zastosujLot(p,g,s,false,dt,2.5);
  assert.ok(b.vel.x < 0 && b.vel.y < 400 && p.stan.q > 0);
  blisko(b.vel.z,0);
  wej.gora = true;
  przygotujLot(p,g,s,null);
  krokLotu(s,wej,dt);
  sterPionowy(p,s,wej,dt);
  zastosujLot(p,g,s,true,dt,2.5);
  assert.ok(b.vel.x > 0);
  blisko(b.vel.z,0);
});
test('Lot od orbity do zawisu i z powrotem na ciągu Atlasa przy 60 i 120 Hz', () => {
  for (const hz of [60,120]) {
    const {p,s,wej,b,g} = lot(), dt = 1/hz;
    function kroki(n) {
      for (let i=0;i<n;i++) {
        assert.ok(przygotujLot(p,g,s,null));
        krokLotu(s,wej,dt);
        sterPionowy(p,s,wej,dt);
        zastosujLot(p,g,s,true,dt,2.5);
        b.pos.x += b.vel.x * dt;
        assert.ok(p.stan.zapas >= -0.02);
      }
    }
    wej.dol = wej.dopalacz = true;
    kroki(hz*65);
    assert.ok(p.stan.nad < 300 && p.stan.zapas < 1, JSON.stringify(p.stan));
    wej.dol = false;
    kroki(hz);
    blisko(b.vel.x,0);
    wej.gora = true;
    kroki(hz*60);
    assert.ok(p.stan.h > ORBITA);
    assert.equal(przygotujLot(p,g,s,{kinematyka:true}),null);
    b.pos.x = R+KRES;
    assert.equal(przygotujLot(p,g,s,null),null);
  }
});
