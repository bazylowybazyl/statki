import test from 'node:test';
import assert from 'node:assert/strict';
import { daneModelu, uszkodzenia } from './helpers/aiScena.mjs';
import { DLUGI } from './helpers/dlugie.mjs';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { zbierzKrok } from '../src/okrety-szkielet/migawka.js';
import { orientacjaStartu, strefaPlanety } from '../src/okrety-szkielet/lotPlanetarny.js';
import { oplyw, rozkazLotu } from '../src/okrety-szkielet/aerodynamika.js';
import { KLAPY, spodPrzyGruncie } from '../src/okrety-szkielet/klapy.js';
import { stanPodejscia } from '../src/gra/planeta21/wskazniki.js';
import { utworzStanPasa, wypelnijStanPasa } from '../src/gra/interfejs/stanPasa.js';
import { odczytHud } from '../src/gra/hud.js';
import { akcjaZbocza } from '../src/gra/akcje.js';
import { przygotujPole } from '../src/game/planeta21/pole.js';

const R = 5675000, szer = 32, wys = 16, dt = 1/60;
const d = await daneModelu('atlas');
function teren(h) {
  return przygotujPole({width:szer, height:wys, data:new Uint8Array(szer*wys*4),
    heightM:new Int16Array(szer*wys).fill(h), temp:new Uint8Array(szer*wys),
    moist:new Uint8Array(szer*wys)}, R, 21);
}
const lad = teren(210), woda = teren(-1400);

// Prawdziwy szkielet, punkt styku, stery i uszkodzenia z workera.
// Kontrolujemy tylko rozkazy i warunki początkowe.
function start(h, pole = lad) {
  const sc = new ScenaSzkieletu({atlas:d},{gracz:'atlas', kukly:[], szkielet:'rzadki',
    masy:'gra', zgniot:'wgryzanie', trybKukiel:'dzialajace'});
  sc.wnetrznosci.ustaw(true);
  const g = sc.gracz, b = g.model.bodies[0];
  const p = sc.planeta21 = pole && strefaPlanety({x:0, y:0, R},pole);
  const m = orientacjaStartu(p, R+h, 0, 0, Math.PI/2);
  g.ustawPoze(p ? R+h : 0,0,0,Math.PI/2,0,0,0,m);
  sc.krok();
  function lec(sekundy, stery = '') {
    for (const [k, akcja] of [['K','klapy'],[' ','poziom']]) {
      if (stery.includes(k)) assert.ok(rozkazLotu(p, akcja, sc.lot));
    }
    const w = sc.wejscie;
    w.naprzod = stery.includes('W'); w.wstecz = stery.includes('S'); w.dopalacz = stery.includes('+');
    w.gora = stery.includes('R'); w.dol = stery.includes('F');
    w.dziobGora = stery.includes('↑'); w.dziobDol = stery.includes('↓');
    w.beczkaL = stery.includes('←'); w.beczkaP = stery.includes('→');
    w.lewo = stery.includes('A'); w.prawo = stery.includes('D');
    for (let n = 0; n < Math.round(sekundy/dt); n++) sc.krok();
  }
  return { sc, g, b, p, a:p?.stan, lec };
}

test('akcje atmosfery nie zastępują pionu bojowego, w próżni nie można wysunąć klap', () => {
  // L nie jest już „lotem ręcznym / zawisem” atmosfery — od 2026-12-21 przełącza stabilizację obrotu (decyzja użytkownika:
  // „klawisz l + kokpit”), w kosmosie i nad planetą tak samo
  assert.equal(akcjaZbocza('KeyL'), 'naped.stabilizacja');
  assert.equal(akcjaZbocza('KeyK'), 'planeta.klapy');
  assert.equal(akcjaZbocza('Space'), 'lot.wyrownaj');
  assert.equal(rozkazLotu(null,'klapy'), false);
  const p = strefaPlanety({x:0,y:0,R},lad);
  p.aktywna = true;
  p.stan.h = 280000;
  assert.equal(rozkazLotu(p,'klapy'), false);
  for (const [x,y,z] of [[R,0,0],[0,-R,0],[0,0,-R],[R/3,-2*R/3,2*R/3]]) {
    const m = orientacjaStartu(p,x,y,z,0.75);
    assert.ok(Math.abs((x*m[2]+y*m[5]+z*m[8])/R-1) < 1e-8);
  }
  assert.equal(orientacjaStartu(p,2*R,0,0,0),null);
});

test('granica lotu lokalnego zamyka klapy również przy wznoszeniu w stabilizacji', () => {
  const {a,lec}=start(159500);
  lec(1.5,'K');
  assert.ok(a.klapy===1 && !a.reczny);
  lec(5,'R+');
  assert.ok(a.h>160000 && a.klapy===0 && !a.klapyWl);
});

test('klapy zwiększają nośność i opór, nie dodają energii i nie otwierają się w locie hipersonicznym', () => {
  function szybowiec(klapy, hz, v = 248, sekundy = 2) {
    const p = strefaPlanety({},null);
    const a = p.stan, s = {vx:v,vy:0,vz:0};
    a.h = 1200; a.reczny = true; a.klapyWl = klapy;
    let v2 = v*v;
    for (let i=0; i<hz*sekundy; i++) {
      oplyw(p,s,1/hz);
      assert.ok(s.vx*s.vx+s.vz*s.vz <= v2);
      v2 = s.vx*s.vx+s.vz*s.vz;
    }
    return { a, ...s };
  }
  const bez = szybowiec(false,60), z = szybowiec(true,60), gesty = szybowiec(true,120);
  assert.ok(z.vz > bez.vz && z.vx < bez.vx && z.a.klapy === 1);
  assert.ok(Math.abs(z.vx-gesty.vx) < 0.6 && Math.abs(z.vz-gesty.vz) < 0.1);
  // przy gruncie opór zbija prędkość hipersoniczną w ułamku sekundy (`oporPowietrza.js`)
  const lot = szybowiec(true,60,4950,0.2);
  assert.ok(lot.a.klapy === 0 && lot.a.tempFali > 3000 && lot.a.elektrony > 0);
});

test('↑/↓ obracają kadłub bez przełączania trybu, Spacja wyprowadza z nurkowania, S oddaje zawis', () => {
  const { p, a, b, g, lec } = start(66000);
  lec(2,'↓W+');
  assert.ok(a.reczny && a.kat < -0.5 && b.vel.x < -90);
  const r = g.model.D._refreshRot(b);
  assert.ok(r[0] < -0.5 && p.dz < -0.5);
  // Obrót z momentu dysz (2026-12-21): zawrócenie dzioba trwa dłużej niż dawne 23°/s od razu.
  const k0 = a.kat;
  lec(2.5,'↑');
  assert.ok(a.zadanyKat > k0 + 0.05);
  lec(4,' ');
  assert.ok(Math.abs(a.kat)<0.02 && a.v>100 && a.vz>-30 && a.reczny);
  lec(5,'S');
  assert.ok(!a.reczny && a.v<1 && Math.abs(a.vz)<1);
});

for (const [gdzie,pole] of [['przy planecie',lad],['w kosmosie',null]]) {
  test('beczka obiema strzałkami bez zmiany kursu, pion na plecach i wyrównanie · '+gdzie, () => {
    const {sc,g,a,b,lec} = start(41000,pole);
    const rot = () => g.model.D._refreshRot(b);
    const roll = () => a ? a.przechyl : Math.atan2(rot()[7],rot()[8]);
    const nos = () => a ? a.kat : Math.asin(rot()[6]);
    const kurs = () => a ? a.kurs : g.kurs();
    const pion = () => a ? a.vz : b.vel.z;
    const startowy = kurs();
    // Obrót z momentu dysz (2026-12-21): beczka rozpędza się ~1,4 s do 90°/s i tyle samo hamuje — 2 s trzymania = 180°.
    lec(1,'←');
    assert.ok(roll() < -0.4 && Math.abs(nos()) < 0.002 && Math.abs(kurs()-startowy) < 0.001);
    lec(1,'←');
    lec(2);
    assert.ok(Math.cos(roll()) < -0.999 && Math.abs(pion()) < 0.1);
    const kat = nos();
    lec(0.7,'R');
    assert.ok(pion() > 80 && sc.sterDysz.pion < -0.9);
    lec(1.6,'F');
    assert.ok(pion() < -80 && sc.sterDysz.pion > 0.9);
    assert.ok(Math.abs(nos()-kat)<0.002 && Math.abs(kurs()-startowy)<0.001);
    // Dokończ lewą beczkę. Przejście przez ±π nie może zmienić jej kierunku.
    lec(1,'←');
    assert.ok(roll()>2.3 && roll()<2.9);
    lec(1,'←');
    lec(2);
    // pełny obrót momentem dysz: krok 60 Hz daje ~0,7° ponad 2 × 180° (potem regulator dochodzi do kąta zadanego)
    assert.ok(Math.abs(roll())<0.05 && Math.abs(kurs()-startowy)<0.001);
    lec(1,'→');
    assert.ok(roll() > 0.4);
    lec(1,'→');
    lec(2);
    lec(5,' ');
    assert.ok(Math.abs(nos())<0.002 && Math.abs(roll())<0.002 && Math.abs(kurs()-startowy)<0.001);
    lec(1,'A');
    assert.ok(kurs()>startowy+0.07);
    lec(1.2);
    const lewo=kurs();
    lec(1,'D');
    assert.ok(kurs()<lewo-0.07);
  });
}

for (const [gdzie,pole] of [['przy planecie',lad],['w kosmosie',null]]) {
  // Prośba użytkownika 2026-12-21: „jak obrócę statek w lewo i kliknę strzałkę w dół (drążek — dziób ku dachowi),
  // to powinien iść w lewo, a idzie w dół”. '↑' tutaj = `dziobGora` (na klawiaturze ↓ — `src/gra/akcje.js`).
  test('dziób względem kadłuba: bez przechyłu pochyla, po przechyle w lewo skręca w lewo, na plecach opuszcza · '+gdzie, () => {
    const {g,a,b,lec} = start(41000,pole);
    const rot = () => g.model.D._refreshRot(b);
    const roll = () => a ? a.przechyl : Math.atan2(rot()[7],rot()[8]);
    const nos = () => a ? a.kat : Math.asin(rot()[6]);
    const kurs = () => a ? a.kurs : g.kurs();
    const k0 = kurs();
    // Obrót z momentu dysz (2026-12-21): Atlas pochyla ~19–20°/s², beczka 62,5°/s² — trzymanie dłuższe niż przy dawnych
    // tempach, po puszczeniu dysze hamują (stabilizacja) w czasie trzymania.
    lec(0.8,'↑');
    lec(1.5);
    assert.ok(nos() > 0.15 && Math.abs(kurs()-k0) < 0.001, 'bez przechyłu — czyste pochylenie');
    lec(5,' ');
    assert.ok(Math.abs(nos()) < 0.002);
    // przechył w lewo o 90° (1,2 s wciśnięcia + wyhamowanie: α · t² = 90°), potem „dziób ku dachowi”
    lec(1.2,'←');
    lec(1.5);
    assert.ok(Math.abs(roll() + Math.PI/2) < 0.05, `przechył ${roll()}`);
    const k1 = kurs(), n1 = nos();
    lec(1.2,'↑');
    lec(1.5);
    assert.ok(kurs() > k1 + 0.25, `po przechyle w lewo skręt w lewo (kurs +${(kurs()-k1).toFixed(3)})`);
    assert.ok(Math.abs(nos() - n1) < 0.05, `dziób nie idzie w górę świata (${(nos()-n1).toFixed(3)})`);
    // w prawo — skręt w prawo
    const k2 = kurs();
    lec(1.2,'↓');
    lec(1.5);
    assert.ok(kurs() < k2 - 0.25, 'drugi kierunek skręca w prawo');
    // na plecach „dziób ku dachowi” opuszcza dziób względem horyzontu
    lec(1.2,'←');
    lec(1.5);
    assert.ok(Math.cos(roll()) < -0.99, `na plecach ${roll()}`);
    const k3 = kurs(), n3 = nos();
    lec(0.8,'↑');
    lec(1.5);
    assert.ok(nos() < n3 - 0.15 && Math.abs(kurs()-k3) < 0.02, 'na plecach dziób w dół świata');
    lec(8,' ');
    assert.ok(Math.abs(nos()) < 0.002 && Math.abs(roll()) < 0.002);
  });
}

test('sam pion i ustawienie dziobu nie włączają swobodnego opadania', () => {
  const {a,lec}=start(7600);
  lec(0.8,'R↓');
  assert.ok(a.vz>80 && a.kat<0);
  lec(1,'↓');
  lec(1);
  assert.ok(!a.reczny && Math.abs(a.vz)<0.1 && a.kat< -0.5);
  lec(0.8,'W');
  assert.ok(a.reczny && a.vz< -40);
});

test('w kosmosie W przyspiesza wzdłuż pochylonego dziobu, a R zachowuje pion', () => {
  const {b,lec,sc}=start(0,null);
  lec(4,'↓');
  assert.ok(Math.abs(sc.lot.zadanyKat + 76*Math.PI/180)<1e-6);
  lec(1);
  lec(0.5,'W');
  assert.ok(b.vel.z< -40 && b.vel.y>0 && -b.vel.z>3*b.vel.y);
  lec(2,'R');
  assert.ok(b.vel.z>20 && sc.lot.zadanyKat< -1.3);
});

test('R/F sterują pionem również w nurkowaniu z ciągiem, bez zmiany kąta', () => {
  const {a,lec}=start(66000);
  lec(1,'↓W');
  const kat = a.zadanyKat;
  assert.ok(a.reczny && kat < -0.3);
  lec(1.5,'RW');
  assert.ok(a.vz>80 && a.zadanyKat===kat);
  lec(2.5,'FW');
  assert.ok(a.vz< -100 && a.zadanyKat===kat);
});

for (const [nazwa,pole] of [['ląd',lad],['ocean',woda]]) {
  test('pionowe podejście, bezpieczne przyziemienie i ponowny start · '+nazwa, () => {
    const { a, b, g, sc, lec } = start(1300,pole);
    lec(3,'F+');
    assert.ok(a.ciagDol > 0 && a.zapas > 0);
    lec(6,'F+');
    assert.ok(a.naGruncie && !a.rozbity && !a.twardo);
    assert.equal(a.woda,pole===woda);
    assert.equal(a.podwozie,pole===woda ? 0 : 1);
    assert.ok(a.uderzenie < 3 && a.poslizg < 1 && a.zapas < 0.1);
    assert.equal(a.ciagDol,0);
    assert.equal(uszkodzenia(g).belki,0);
    const K = zbierzKrok(sc,dt);
    assert.equal(K.atmosfera.naGruncie,true);
    if (pole === woda) {
      assert.ok(a.zanurzenie > 0 && a.zanurzenie < 36);
      lec(15);
      assert.ok(a.zanurzenie > 65 && a.zanurzenie < 75 && a.zapas === 0);
    }
    const x = b.pos.x;
    lec(1);
    assert.ok(Math.abs(x-b.pos.x)<0.01);
    lec(3,'R+');
    assert.ok(!a.naGruncie && a.zapas>500 && b.vel.x>0 && a.zanurzenie===0);
    assert.equal(K.atmosfera.naGruncie,true,'poprzednia migawka zostaje bez zmian');
  });
}

test('pilot najpierw wyrównuje i hamuje, dopiero wysunięte podpory oceniają nierówności', () => {
  const a={zapas:219,h:373,v:185,kat:0.19,przechyl:0,stok:0.025,podwozie:0,miejsce:false};
  assert.equal(stanPodejscia(a),'Wyrównaj');
  a.kat=0;
  assert.equal(stanPodejscia(a),'Zwolnij');
  a.v=7;
  assert.notEqual(stanPodejscia(a),'Nierówny grunt');
  a.podwozie=1;
  assert.equal(stanPodejscia(a),'Nierówny grunt');
  a.miejsce=true;
  a.stok=0.25;
  assert.equal(stanPodejscia(a),'Nierówny grunt');
});

test('po uderzeniu dziobem podpory i wypór wyrównują ocalały okręt bez powtarzania szkód', () => {
  for (const pole of [woda,lad]) {
    const {sc,a,b,g,lec}=start(690,pole);
    const w=sc.wnetrznosci, uderzenie=w.uderzenieWGrunt;
    let styki=0;
    w.uderzenieWGrunt=function(...argumenty) {
      styki++;
      return uderzenie.apply(this,argumenty);
    };
    // ~0,13 rad w dół: moment dysz (α · t²), przy gruncie o połowę słabszy przez powietrze
    lec(0.85,'↓');
    lec(1.4);
    b.pos.x-=a.zapas+0.35;
    b.vel.x=-1;
    lec(dt);
    assert.ok(a.naGruncie && a.twardo && a.kat< -0.12 && !a.rozbity);
    assert.equal(a.powod,'pochylenie');
    // Fala w szkielecie może zerwać belki kilka kroków po pierwszym
    // styku. Liczymy impulsy przekazane do solvera i sprawdzamy
    // trwałość szkód dopiero po przejściu fali.
    const h=a.h, u=a.uderzenie;
    lec(2.5);
    assert.ok(a.kat> -0.1 && a.kat< -0.06 && a.h<h-10 && a.naGruncie);
    const szkoda=uszkodzenia(g);
    assert.ok(szkoda.plyty>0);
    lec(12);
    assert.ok(Math.abs(a.kat)<0.001 && a.naGruncie && a.miejsce);
    assert.equal(a.uderzenie,u);
    assert.equal(styki,1);
    assert.deepEqual(uszkodzenia(g),szkoda);
  }
});

test('dobieg zachowuje pęd i kierunek, wytraca go tarciem albo oporem wody', () => {
  for (const [pole,pr] of [[lad,24],[woda,47]]) {
    const {a,b,lec,g}=start(410,pole);
    b.pos.x-=a.zapas-0.1;
    b.vel.x=-4; b.vel.y=pr;
    const y=b.pos.y;
    a.reczny=true; // Swobodny dobieg bez korekty kąta tuż przed kontaktem.
    lec(0.15);
    assert.ok(a.naGruncie && a.twardo && !a.rozbity && a.v>pr*0.75 && a.v<pr);
    const szkoda=uszkodzenia(g), styk=a.poslizg;
    lec(1,'W');
    assert.ok(a.v>0 && a.v<pr*0.83 && b.pos.y-y>14);
    lec(7,'W');
    assert.ok(a.naGruncie && a.v<0.01 && b.pos.y-y>35 && b.pos.y-y<85);
    assert.deepEqual(uszkodzenia(g),szkoda);
    assert.equal(a.poslizg,styk,'uderzenie nie jest powtarzane');
    assert.equal(a.udar,0);
  }
});

test('wypór zostaje po przerwanym starcie, mielizna ogranicza zanurzenie', () => {
  const { p, a, g, lec } = start(1300,teren(-25));
  lec(16,'F+');
  assert.ok(a.naGruncie && a.woda && a.zanurzenie>0 && a.zanurzenie < 45 && p.podwozie.dno >= -0.02);
  assert.ok(a.podStepka===p.podwozie.dno && a.podStepka<1);
  lec(12);
  assert.ok(a.podStepka<0.03,'widoczny brak miejsca pod stępką na mieliźnie');
  const postoj = a.zanurzenie;
  lec(0.13,'R');
  assert.ok(!a.naGruncie && a.zanurzenie>0 && a.zanurzenie<postoj);
  lec(2);
  assert.ok(a.naGruncie && a.zanurzenie>0 && !a.rozbity && !a.twardo);
  assert.equal(uszkodzenia(g).belki,0);
});

test('po dolocie na dziób W włącza nurkowanie, Spacja wybiera poziom i zapamiętuje wybór', () => {
  for (const nurkuj of [true,false]) {
    const { sc, g, b, p, a, lec } = start(143000);
    g.ustawPoze(R+143000,0,0,Math.PI-0.1,0,0,0);
    // Stub oddaje stery tak jak automat w ostatnim kroku podróży.
    // Pełną trasę sprawdza --ladowanie --podroz w przeglądarce.
    sc.naped = { _gracz:g, przeszkody:[], wyj:{}, krok() {return this.wyj;},
      ostatniaPodroz:{id:'planeta21'} };
    sc.krok();
    assert.ok(a.przylot && a.kat < -1.4);
    assert.equal(stanPodejscia(a),'Dziób na planetę');
    lec(4);
    assert.ok(a.przylot && a.kat < -1.4 && Math.abs(a.vz)<1);
    const kurs = a.kurs;
    if (nurkuj) {
      lec(3,'W+');
      assert.ok(a.reczny && !a.przylot && a.kat < -1 && a.vz < -500 && b.vel.x < -500);
      assert.ok(Math.cos(a.kurs-kurs)>0.995,'przechył w pionowym locie nie zadaje skrętu');
    } else {
      // z pionu do poziomu momentem dysz (~4,5 s)
      lec(7,' ');
      assert.ok(!a.reczny && !a.przylot && Math.abs(a.kat)<0.01);
      lec(1,'W');
      assert.ok(a.v>100 && Math.abs(a.vz)<1);
    }
  }
});

test('pionowy lot ma tę samą prędkość w kokpicie i nad okrętem', () => {
  const {a,lec}=start(12900);
  lec(2,'F+');
  assert.ok(a.predkosc>200 && a.v<2);
  const gracz={vx:11,vy:5,vz:3,kurs:0,wys:0,hp:1,maxHp:1};
  const d=wypelnijStanPasa(utworzStanPasa(),{gracz,atmosfera:a});
  assert.equal(odczytHud(null,null,0,a).v, Math.round(a.predkosc));
  assert.equal(d.predkosc,String(Math.round(a.predkosc)));
  wypelnijStanPasa(d,{gracz});
  assert.equal(d.predkosc,'12');
});

test('S trzymane z F do końca podejścia nie rozpędza statku z powrotem', () => {
  const {a,b,lec,g}=start(900);
  b.vel.z=120;
  lec(8,'SF');
  assert.ok(a.naGruncie && !a.rozbity && !a.twardo);
  assert.ok(a.poslizg<1 && !g.zniszczony);
  lec(1,'R');
  lec(1);
  lec(0.5,'S');
  assert.ok(a.v>10,'po puszczeniu hamulca z zawisu można włączyć wsteczny');
});

test('przy ziemi spodnie klapy się chowają, więc otwarty pancerz nie zawadza w beczce ani przy lądowaniu', () => {
  assert.equal(spodPrzyGruncie(KLAPY.spodDo),1);
  assert.equal(spodPrzyGruncie(KLAPY.spodOd),0);
  const {a,g,lec}=start(550);
  lec(1.7,'K');
  lec(5,'→');
  assert.ok(a.klapy===1 && !a.rozbity && !g.zniszczony);
  assert.equal(uszkodzenia(g).plyty,0);
});

test('S zamyka silniki, puszcza gaz do przodu i podnosi pancerz, W otwiera je z powrotem', () => {
  const {sc,a,b,lec}=start(9000);
  a.reczny=true; b.vel.y=520;
  const v0=a.predkosc;
  lec(0.3,'S');
  assert.ok(a.rewers>0.3 && a.rewers<0.5 && sc.lot.ciagWstecz===0,'najpierw domykają się osłony');
  lec(0.9,'S');
  const K=zbierzKrok(sc,dt).sterDysz;
  assert.ok(a.rewers===1 && K.rewers===1 && K.wstecz>0.9 && a.klapy>0.5);
  assert.ok(a.predkosc<520 && v0<=520);
  lec(0.6,'W');
  assert.ok(a.rewers===0 && sc.lot.ciagWstecz===0 && zbierzKrok(sc,dt).sterDysz.glowny>0);
  lec(2);
  assert.equal(a.klapy,0,'po puszczeniu S pancerz się domyka');
});

test('przy ziemi kadłub się nie pali, przy wejściu z orbity tak', () => {
  const zar=(h,v)=>{
    const p=strefaPlanety({},null), a=p.stan; a.h=h;
    for (let i=0;i<600;i++) oplyw(p,{vx:v,vy:0,vz:0},dt);
    return a.zar;
  };
  for (const v of [640,1550,2400,5100]) for (const h of [200,2000,8000]) assert.equal(zar(h,v),0,`${h} m, ${v} m/s`);
  for (const h of [15000,30000,60000]) assert.ok(zar(h,1550)<0.01,'zwykły ciąg nie grzeje na żadnej wysokości');
  assert.ok(zar(40000,5000)>0.9 && zar(65000,5000)>0.4);
});

test('symulacja wraku uwzględnia dno na płyciźnie', () => {
  const {p}=start(410,teren(-7));
  const T=p.wrak, n={};
  T.start();
  T.zacznijStyk();
  const r=T.radius(1,0,0);
  T.normal(1,0,0,r,n);
  assert.ok(r>R-20 && r<=R && T.zanurzony());
});

test('wrak wchodzi dziobem w wodę, traci prędkość, wypływa i nabiera wody',DLUGI,()=>{
  const {a,p,lec} = start(2800,woda);
  lec(4,'↓W+');
  lec(2.4,'W+');
  assert.ok(a.rozbity && a.kontaktWoda && a.kat < -1 && a.vz < -90);
  assert.ok(p.wrak.radius(1,0,0)<R-1200,'zderzenie dopiero na dnie');
  lec(16);
  assert.ok(a.zanurzenie>120 && Math.abs(a.kat)<0.2 && a.predkosc<40 && a.h<0);
  assert.ok(a.wrakX0<0 && a.wrakX1>0 && a.wrakX1<820 && a.wrakY0<a.wrakY1 &&
    a.wrakZ0<a.wrakZ1, 'fala obejmuje tylko zachowaną część wraku na powierzchni');
  const zanurzenie=a.zanurzenie;
  lec(8);
  assert.ok(a.h>0 && a.zanurzenie<zanurzenie);
  lec(32);
  assert.ok(a.zanurzenie>300 && a.h< -160 && a.vz< -4 && a.vz> -18);
  assert.equal(a.wrakX1-a.wrakX0,0,'zatopiony kadłub przestaje pienić powierzchnię');
});

test('ten sam udar może wgnieść goleń na równinie i rozbić okręt o wodę', () => {
  for (const pole of [lad,woda]) {
    const {a,b,g,sc,lec} = start(410,pole);
    b.pos.x -= a.zapas-0.18;
    b.vel.x = -13;
    a.reczny=true;
    lec(0.35);
    assert.ok(a.uderzenie>12 && a.uderzenie<16);
    assert.equal(a.rozbity,pole===woda);
    assert.equal(a.naGruncie,pole===lad);
    assert.equal(a.twardo,pole===lad);
    assert.equal(g.zniszczony,pole===woda);
    assert.equal(sc.wnetrznosci.licz.smierci,pole===woda?1:0);
    assert.equal(sc.wnetrznosci.licz.rdzenZniszczone,0);
  }
});

test('zbyt późne wyrównanie nie zeruje pędu, a wyłączenie wnętrzności nie ratuje przed rozbiciem', () => {
  const {a,b,g,sc,lec}=start(820);
  sc.wnetrznosci.ustaw(false);
  b.vel.x=-1300;
  a.reczny=true;
  lec(0.15);
  assert.ok(a.hamuj && a.vz < -600);
  lec(2,' S');
  assert.ok(g.zniszczony && a.rozbity && !a.naGruncie);
});

test('twardy kontakt niszczy lokalne płyty, można jeszcze wystartować', () => {
  const { p, a, g, b, lec } = start(412);
  // Ustawiamy prędkość tuż nad stopami po wyznaczeniu prześwitu.
  b.pos.x -= a.zapas - 1.5;
  b.vel.x = -11;
  a.reczny=true;
  lec(0.65);
  assert.ok(a.naGruncie && a.twardo && !g.zniszczony);
  assert.ok(a.uderzenie>10 && a.uderzenie<16);
  const ugiecie=p.podwozie.ugiecie;
  assert.ok(ugiecie>1.5 && ugiecie<5 && a.zapas===0);
  assert.ok(uszkodzenia(g).plyty > 0);
  const szkoda = uszkodzenia(g);
  lec(0.4,'F');
  assert.deepEqual(uszkodzenia(g),szkoda,'brak kolejnych uderzeń na postoju');
  lec(0.6);
  assert.ok(p.podwozie.ugiecie<ugiecie && a.zapas===0);
  lec(1,'R');
  assert.ok(!a.naGruncie && a.vz>0);
});

test('nurkowanie kończy się rozbiciem dziobu, utratą napędu i jednokrotną śmiercią', () => {
  const { sc, g, a, lec, p } = start(2600);
  lec(4.2,'↓W+');
  assert.ok(a.zapas > 0 && a.kat < -0.8);
  lec(1.4,'W+');
  assert.ok(a.rozbity && g.zniszczony && !a.naGruncie && a.uderzenie>110);
  assert.ok(p.podwozie.x > 0.94 * g.d.obrys.x1);
  assert.equal(a.powod,'opadanie');
  assert.ok(uszkodzenia(g).belki>0 && uszkodzenia(g).plyty>0);
  assert.equal(zbierzKrok(sc,dt).atmosfera.rozbity,true);
  assert.equal(stanPodejscia(a),'Katastrofa');
  assert.equal(rozkazLotu(p,'poziom',sc.lot),false);
  lec(0.2,'R+');
  assert.equal(sc.wnetrznosci.licz.rdzenZniszczone,1);
  assert.equal(sc.wnetrznosci.licz.smierci,0,'rdzeń ma własne zdarzenie, bez drugiego wybuchu');
  assert.equal(sc.sterDysz.pion,0);
  const poczatek = a.czasWraku, h0 = a.h, y = g.model.bodies[0].pos.y;
  lec(3.2,'R+');
  assert.ok(a.h < h0 - 150, 'uszkodzony kadłub opada zamiast wisieć na dziobie');
  assert.ok(Math.abs(g.model.bodies[0].pos.y-y)>60,'wrak zachowuje część pędu');
  assert.ok(Math.abs(a.czasWraku-poczatek-3.2)<1e-6 && a.rozbity && !a.naGruncie);
  assert.equal(sc.wnetrznosci.licz.rdzenZniszczone,1,'kolejne kontakty ze zboczem nie powtarzają śmierci');
  for(const c of g.model.bodies) if (!c.dead) {
    assert.ok(Number.isFinite(c.pos.x + c.pos.y + c.pos.z + c.angVel.x));
  }
  assert.equal(a.ciagDol,0);
  sc.reset();
  assert.ok(!sc.gracz.zniszczony && !p.aktywna && !a.rozbity);
});

test('oderwane płyty odbijają się od planety i osiadają mimo wygaśnięcia zderzeń okrętów',DLUGI,()=>{
  const {sc,p,g,lec}=start(2000);
  lec(2.8,'↓W+');
  lec(15,'W+');
  const s=g.stan;
  let osiadle=0, bezZderzen=0;
  for (const o of s.wolne) {
    if (s.stan[o]!==1) continue;
    const t=sc.czas-s.lotT0[o], j=o*3;
    const x=s.lotP0[j]+t*s.wv[j], y=s.lotP0[j+1]+t*s.wv[j+1], z=s.lotP0[j+2]+t*s.wv[j+2];
    const r=Math.sqrt(x*x+y*y+z*z);
    const h=r-p.wrak.radius(x/r,y/r,z/r);
    assert.ok(h>-7 && h<2300,'tor w metrach nad gruntem '+h);
    if (!s.lotAktywny(o)) bezZderzen++;
    if (s.wv[j]===0 && s.wv[j+1]===0 && s.wv[j+2]===0) {
      osiadle++;
      assert.ok(h<9 && h>=0);
    }
  }
  assert.ok(bezZderzen>50 && osiadle>50);
});

test('poślizg przy kontakcie może zniszczyć statek nawet bez dużego opadania', () => {
  const { a, b, g, lec } = start(470);
  b.pos.x -= a.zapas - 0.08;
  b.vel.x = -2; b.vel.y = 56;
  a.reczny=true;
  lec(0.4);
  assert.ok(a.rozbity && g.zniszczony && a.poslizg>40);
  assert.equal(a.powod,'poslizg');
});

test('od 141 km przez falę uderzeniową do lądowania na sterach gracza',DLUGI,() => {
  const { a, lec } = start(141000);
  lec(2);
  lec(3,'↓W+');
  lec(24,'W+');
  assert.ok(a.zar>0.6 && a.mach>10 && a.h<65000 && a.h>24000);
  lec(20,' K');
  assert.ok(Math.abs(a.kat) < 0.02 && a.klapy>0);
  lec(7,'S');
  assert.ok(!a.reczny);
  lec(40,'F+');
  assert.ok(a.naGruncie && !a.twardo && !a.rozbity);
});
