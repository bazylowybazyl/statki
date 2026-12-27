import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Vector3 } from 'three/webgpu';
import { torAtlasa } from '../src/gra/planeta21/sladAtlasa.js';
import { poleSladu, BOK, PION, PULA, WEKTORY } from '../src/gra/planeta21/poleSladu.js';
import { wirChmur } from '../src/gra/planeta21/wirChmur.js';
import { brylaOkretu } from '../src/gra/planeta21/oplywKadluba.js';
import { klapyModelu } from '../src/okrety-szkielet/klapy.js';
import { daneModelu } from './helpers/aiScena.mjs';
import { widokZGruntu } from '../src/gra/planeta21/widokZGruntu.js';
import { akcjaZbocza } from '../src/gra/akcje.js';
import { utworzKamere, obroc, przelaczTryb } from '../src/gra/kamera.js';
import { ZANIK, calkaImpulsu } from '../dema/planeta-seamless/pedChmur.js';

const obrys = { x0:-699,x1:1005,y0:-300,y1:300,z0:-123,z1:253 };
const R = 5675000;
const lot = { h:4000, klapy:0, predkosc:600, rho:0.72, q:129600, cd:1.178,
  przeplywX:0, przeplywY:0, przeplywZ:1 };
function poza(x,y,z) { return new Matrix4().makeTranslation(x,y,z).elements; }

test('Opór, przekrój kadłuba i uniesiony pancerz zmieniają impuls. Po odlocie wał rośnie i zarasta', () => {
  function po(sekundy, s) {
    const tor = torAtlasa();
    tor.aktualizuj(0,poza(0,0,4000),obrys,s);
    tor.przekroje(sekundy, () => {});
    return tor.odKonca(0);
  }
  const p = po(0,lot), q = po(1,lot);
  assert.equal(p.rx,852);
  assert.equal(p.ry,300);
  const r = p.promien;
  const calka = ((r+q.ry-p.ry)**3-r**3)/(3*p.ped);
  assert.ok(Math.abs(calka-calkaImpulsu(1)) < 1e-10);
  const nos = po(1,{...lot,cd:0.078,przeplywZ:0,przeplywX:-1});
  assert.ok(nos.ry < q.ry && nos.ped < q.ped/10);
  assert.ok(po(1,{...lot,klapy:1}).ry > q.ry+25);
  assert.ok(po(100,lot).ry < po(35,lot).ry);
  assert.equal(po(ZANIK,lot).ry,0);
});

test('Dysze główne i manewrowe dodają pęd na osiach czynnych wylotów, oderwana płyta go odcina', () => {
  const d = { lista:[{p:[450,-100,-50], d:[0,0,-1], r:15, stan:{power:0.9}, ster:0.1, plyta:0}],
    glowne:[{p:[-600,80,0], d:[-1,0,0], r:32, stan:{power:1}, plyta:1}],
    okret:{stan:{stan:[0,0]}}, zasilanie:{sterowanie:true} };
  const m = new Matrix4().makeRotationZ(Math.PI/2).setPosition(15,35,3200).elements;
  function zmierz(dysze) {
    const t = torAtlasa(), wyloty = [];
    t.aktualizuj(0,m,obrys,lot,dysze);
    t.przekroje(0,() => {}, (...p) => wyloty.push(p),m,dysze);
    return { ped:t.odKonca(0).ped, wyloty };
  }
  const oba = zmierz(d);
  assert.equal(oba.wyloty.length,2);
  assert.ok(Math.abs(oba.wyloty[0][0]-115)<1e-6 && oba.wyloty[0][5]<-100);
  assert.ok(oba.wyloty[1][4]<-100);
  d.okret.stan.stan[1] = 1;
  const bok = zmierz(d);
  assert.equal(bok.wyloty.length,1);
  assert.ok(bok.ped < oba.ped && bok.ped > zmierz(null).ped);
  const zawis = { ...lot, predkosc:0, ciagDol:0, q:0 };
  const tor = torAtlasa();
  tor.aktualizuj(1,m,obrys,zawis,d);
  assert.ok(tor.leci && tor.odKonca(0).ped>0);
  d.zasilanie.sterowanie = false;
  tor.aktualizuj(2,m,obrys,zawis,d);
  assert.ok(!tor.leci && tor.liczba===1,'po odcięciu pozostaje tylko ślad');
  assert.equal(zmierz(d).ped,zmierz(null).ped);
});

test('Dwa przeloty na tej samej wysokości zachowują zakręt, a przestawienie okrętu nie wycina łącznika', () => {
  const tor = torAtlasa();
  let czas = 0;
  function lotDo(x,y) { tor.aktualizuj(czas+=0.25, poza(x,y,4200), obrys,lot); }
  for (let x=0; x<=6000; x+=150) lotDo(x,0);
  for (let y=150; y<=4500; y+=150) lotDo(6000,y);
  for (let x=5850; x>=0; x-=150) lotDo(x,4500);
  lotDo(38000,0);
  let odcinkow=0, dol=false, gora=false, pion=false;
  tor.przekroje(czas+6,(a,b) => {
    odcinkow++;
    assert.ok(Math.abs(b.x-a.x)<3700);
    if (b.y===0 && a.x<1500) dol=true;
    if (b.y===4500 && a.x<4000) gora=true;
    if (a.x===6153 && b.x===6153) pion=true;
  });
  assert.ok(dol && gora && pion);
  assert.ok(odcinkow < tor.liczba);
  assert.ok(tor.aktualizuj(czas+50,null,null,null)>0);
  assert.equal(tor.aktualizuj(czas+ZANIK,null,null,null),0);
});

test('Węzły całego śladu trafiają do właściwych kafli, również po starcie i zgaśnięciu', () => {
  const pole = poleSladu(), tor = torAtlasa();
  for(let i=0; i<=180; i++) {
    tor.aktualizuj(i/20,poza(0,0,12000-60*i),obrys,{...lot,predkosc:1200});
  }
  const n = pole.zbierz(tor,14);
  assert.ok(n>6 && n<PULA);
  assert.ok(pole.liczba<tor.liczba/2);
  const zbior = new Set(), a = pole.spis;
  for(let i=0; i<n*4; i+=4) {
    assert.ok(a[i]<BOK && a[i+1]<BOK && a[i+2]<PION);
    const id = a[i]+BOK*(a[i+1]+BOK*a[i+2]);
    assert.ok(!zbior.has(id));
    zbior.add(id);
    const j=a[i+3];
    assert.ok(j>=n*4 && a[j]>0 && j+a[j]<pole.wpisy);
    for(let k=1; k<=a[j]; k++) {
      const o=a[j+k];
      assert.ok(o<WEKTORY*pole.liczba && o%WEKTORY===0);
    }
  }
  assert.ok(pole.ksztalt.every(Number.isFinite));
  tor.wyczysc();
  assert.equal(pole.zbierz(tor,16),0);
  tor.aktualizuj(17,poza(0,0,4200),obrys,lot);
  assert.ok(pole.zbierz(tor,18)>0);
});

test('Siatka powietrza oddaje kształt poszycia Atlasa z modelu', async () => {
  const d = await daneModelu('atlas');
  const {data,width,height,depth} = brylaOkretu(d.mapa,klapyModelu(d).klapy).image;
  const wiersz = (x,y,z) => data[2*((z*height+y)*width+x)];
  let klapy=0;
  for(let i=0;i<data.length;i+=2) if(data[i+1] && !data[i]) klapy++;
  assert.ok(klapy>80,'otwarte klapy zajmują komórki poza kadłubem');
  assert.ok(data.some(v=>v>0));
  const zasieg = x => {
    let bok=0, gora=0, dol=0;
    for(let y=0;y<height;y++) for(let z=0;z<depth;z++) if(wiersz(x,y,z)) {
      bok=Math.max(bok,Math.abs(y-height/2));
      gora=Math.max(gora,z-depth/2);
      dol=Math.max(dol,depth/2-z);
    }
    return {bok,gora,dol};
  };
  const dziob=zasieg(52), rufa=zasieg(18), burta=zasieg(26);
  assert.ok(dziob.bok<burta.bok && dziob.bok>0);
  assert.ok(rufa.gora>dziob.gora && rufa.dol>0);
  assert.equal(zasieg(0).bok+zasieg(width-1).bok,0);
});

test('Opływ 3D rozgrzewa cały krok, działa w stałym rytmie i gaśnie po przejściu kadłuba', () => {
  const w = wirChmur({x:0,y:0,R},new Matrix4(),{mapa:{W:0,H:0}});
  const m = new Matrix4().makeTranslation(0,0,R+lot.h);
  const u = { X:0,Y:0 };
  const g = { d:{klucz:'atlas',obrys}, partie:{grupa:{matrix:m}} };
  const kroki=[];
  const ctx = { renderer:{ compute(x) { kroki.push(...(Array.isArray(x)?x:[x])); } } };
  const licz = n => kroki.filter(k=>k.name==='atlasGaz'+n).length;
  function klatka(t,s=lot) {
    kroki.length=0;
    w.ustaw(s,g,u,t,t);
    w.krok.update(ctx);
  }
  w.krok.warm(ctx);
  const rozgrzane = new Set(kroki);
  assert.equal(licz('Projekcja'),1);
  assert.equal(licz('CisnienieAB'),licz('CisnienieBA')+1);
  klatka(1);
  assert.equal(licz('Start'),1);
  assert.equal(licz('Projekcja'),1);
  assert.ok(kroki.every(k=>rozgrzane.has(k)));
  klatka(1);
  assert.equal(kroki.length,0);
  klatka(1.05);
  assert.equal(licz('Start'),0);
  assert.equal(licz('Projekcja'),3);
  klatka(1.5,{...lot,h:100,naGruncie:true});
  assert.equal(licz('Projekcja'),0);
  assert.ok(w.tor.liczba && w.pole.kafle);
  klatka(1.6);
  assert.equal(licz('Start'),1);
  w.wyczysc();
  assert.equal(w.tor.liczba+w.pole.liczba+w.pole.kafle,0);
  klatka(2,null);
  assert.equal(kroki.length,0);
});

test('Poza warstwą i podczas pauzy nie ma obliczeń kilwateru, kamera i początek świata nie rozrywają śladu', () => {
  const k = { x:32000000, y:-7600000,R }, u = { X:9000000, Y:3400000 };
  const w = wirChmur(k,new Matrix4()), m = new Matrix4();
  const g = { d:{klucz:'atlas',obrys}, partie:{grupa:{matrix:m}} };
  let n = 0;
  const ctx = { renderer:{ compute(jadra) {
    assert.deepEqual(jadra.map(x=>x.name),['atlasAdresySladu','atlasTransportChmur']);
    n++;
  } } };
  w.krok.warm(ctx);
  w.ustaw({...lot,h:140000},g,u,0,0);
  w.krok.update(ctx);
  assert.equal(n,1);
  function klatka(t, h, widac=true, wZasiegu=true) {
    m.makeTranslation(k.x-u.X,-k.y-u.Y,R+h);
    w.ustaw({...lot,h},g,u,t,t,widac,wZasiegu);
    w.krok.update(ctx);
  }
  klatka(1,6200);
  assert.deepEqual(w.oknoOplywu.value.toArray(),[0,0,(R+6200)*0.001,1]);
  const x = w.tor.odKonca(0).x;
  klatka(1,6200,false);
  assert.equal(w.oknoOplywu.value.w,0);
  klatka(1,6200);
  assert.equal(w.oknoOplywu.value.w,1);
  assert.equal(n,2);
  u.X += 9800000;
  u.Y -= 1230000;
  klatka(1.5,5900);
  assert.deepEqual(w.oknoOplywu.value.toArray(),[0,0,(R+5900)*0.001,1]);
  assert.equal(n,3);
  assert.ok(w.tor.odKonca(0).laczy);
  assert.ok(Math.abs(w.tor.odKonca(0).x-x)<14);
  assert.ok(Math.abs(w.tor.odKonca(0).x-x)>1, 'tor przyrasta w układzie niesionym wiatrem');
  klatka(3,260000,true,false);
  klatka(12,4200000,true,false);
  assert.equal(n,3, 'poza kadrem i poniżej rozdzielczości piksela bez pracy karty');
  assert.ok(w.tor.liczba);
  klatka(12,4200000);
  assert.equal(w.oknoOplywu.value.w,0,'stary ślad nie wymaga dodatkowego kroku przy kadłubie');
  assert.equal(n,4, 'powrót w pauzie przywraca poprzednie wyrwy');
  klatka(2+ZANIK,300);
  assert.equal(n,4);
  assert.equal(w.tor.liczba,0);
});

test('Przelot ze zmianą płaszczyzny stycznej zachowuje położenie starszych przekrojów i ich osie', () => {
  const w = wirChmur({x:0,y:0,R},new Matrix4());
  const m = new Matrix4();
  const g = { d:{klucz:'atlas',obrys}, partie:{grupa:{matrix:m}} };
  const u = { X:0, Y:0 };
  const s = { ...lot, predkosc:1300, q:0.36*1300**2, cd:0.08, przeplywX:-1, przeplywZ:0 };
  const start = (obrys.x0+obrys.x1)/2;
  for (let i=0; i<=240; i++) {
    const k = i*320/R;
    m.makeRotationY(k).setPosition((R+s.h)*Math.sin(k),0,(R+s.h)*Math.cos(k));
    w.ustaw(s,g,u,i*320/1300,0);
  }
  const tor = w.tor;
  // Pierwszy punkt po przekroczeniu 72 km wypada przy 225 × 320 m.
  const a = tor.odKonca(tor.liczba-1);
  const k = 225*320/R;
  const z = R+s.h+(obrys.z0+obrys.z1)/2;
  assert.ok(Math.abs(a.x - (start*Math.cos(k)-z*Math.sin(k)))<1e-4);
  assert.ok(Math.abs(a.z - (start*Math.sin(k)+z*Math.cos(k)-R))<1e-4);
  assert.ok(Math.abs(a.R[2]-Math.sin(k))<1e-8);
  for(let i=0;i<tor.liczba-1;i++) assert.ok(tor.odKonca(i).laczy);
});

test('Y zakotwicza oko nad gruntem, po obrocie i powrocie przywraca oba tryby kamery', () => {
  assert.equal(akcjaZbocza('KeyY'),'planeta.niebo');
  const planeta = { x:9000000, y:6000000, R };
  const u = { X:12300, Y:-35000 };
  const rama = { pos:[planeta.x-u.X+R+350,-planeta.y-u.Y,0],R:[0,0,1,1,0,0,0,1,0] };
  const widok = widokZGruntu(planeta,()=>({h:127}));
  for (const tryb of ['zablokowana','wolna']) {
    const k=utworzKamere();
    przelaczTryb(k,tryb);
    const poprzedni = structuredClone(k);
    assert.ok(!widok.wlacz(k,{...lot,h:140000},rama,u));
    assert.ok(widok.wlacz(k,lot,rama,u));
    assert.ok(widok.ustaw(k,lot,[]));
    const {x,y,z} = k.cam.position;
    assert.ok(Math.abs(new Vector3(x-planeta.x,y+planeta.y,z).length()-R-132)<1e-6);
    assert.ok(k.cam.przod[0]>0.96);
    obroc(k,100,150);
    k.az=k.azCel; k.kat=k.katCel;
    assert.ok(widok.ustaw(k,lot,[]));
    assert.deepEqual(k.cam.position,{x,y,z});
    assert.ok(k.cam.przod[0]<0.82);
    widok.wylacz(k);
    for(const p of ['az','kat','zoom','zoomCel','przes','tryb','powrotT']) assert.deepEqual(k[p],poprzedni[p]);
  }
});
