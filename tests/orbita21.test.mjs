// Układ, rzeczywiste GLB i grafy WGSL w Node. Bez inicjowania urządzenia GPU.
import './helpers/bezKarty.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { uniform } from 'three/tsl';
import { describePlanet } from '../src/3d/planetGen/planetGenSpec.js';
import { wczytajPortyC } from '../src/3d/ringStocznia/portyC.js';
import { wczytajPrzesla21 } from '../src/3d/ringStocznia/przesla21.js';
import { daneInstancji, ustawRuchDrogi } from '../src/3d/ringStocznia/klockiStoczni3D.js';
import { widocznoscSloncaCpu, luminancjaCpu } from '../src/3d/slonce/cienCial.js';
import { ATLAS, ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { planPromow21, kilometrPromu21 } from '../src/game/ringStocznia/ruchPromow21.js';
import { SZLAKI_BRAM_21, STANOWISKA_G, najblizszaBrama21, lukBramy21, sektorBramy21 } from '../src/game/ringStocznia/bramy21.js';
import { CO_LEWA } from '../src/game/ringStocznia/lewa21.js';
import { punktOrbity21, zakladOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { KRES } from '../src/game/planeta21/uklad.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { dodajPlanete, PRZELACZNIK_PLANETY } from '../src/gra/planeta21/modul.js';
import { utworzRejestr } from '../src/gra/przelaczniki.js';
import { wejscieStoczni, wyborStoczni, PODEJSCIE_C, PODEJSCIE_21 } from '../src/gra/stocznia/stanStoczni.js';
import { modulStoczni } from '../src/gra/stocznia/modul.js';
import { utworzKamere, krokKamery } from '../src/gra/kamera.js';
import { daneCialZKul } from '../src/gra/swiatlo/modul.js';
import { kuleSwiata } from '../src/gra/cialaNiebieskie.js';

const promien = describePlanet({ type: 'terran', seed: 21 }).rKm * 1000;
const blisko = (x, y, eps = .00001) => assert.ok(Math.abs(x - y) < eps, x + ' ≠ ' + y);
const glb = nazwa => {
  const b = readFileSync(new URL('../assets/' + nazwa + '.glb', import.meta.url));
  return b.buffer.slice(b.byteOffset,b.byteOffset + b.byteLength);
};
function swiat(orbity = 10, R = promien) {
  const m = zbudujUklad(undefined, { orbity });
  dodajPlanete(m, R, 'ring');
  return m;
}
function stocznia(m = swiat()) {
  return ukladStoczni(wejscieStoczni(m, [], 'C'));
}
const u = stocznia(), o = u.droga.orbita, { podejscia, zatoka } = u.punkty;

test('F2 rozróżnia tunel na Ziemi, lot planetarny i orbitalną Terra Novę. F9 powtarza wybrane podejście', () => {
  const mapa = swiat(), R = utworzRejestr({ magazyn: null, adres: '?planeta21=ring' });
  assert.equal(R.dodaj(PRZELACZNIK_PLANETY), 'ring');
  assert.equal(wyborStoczni(R, mapa), 'C');
  assert.equal(R.dodaj(PODEJSCIE_21), 'TUNEL');
  assert.notEqual(PODEJSCIE_C.poleZapisu, PODEJSCIE_21.poleZapisu);
  mapa.planeta21.tryb = 'orbita';
  assert.equal(wyborStoczni(R, mapa), null);
  const sol = zbudujUklad();
  assert.equal(wyborStoczni(R, sol), 'C');
  assert.ok(!stocznia(sol).droga.orbita);
  const mod = { ...modulStoczni, uklad: u, dok: null };
  const komendy = [], com = [-141.62, -.269, 6.745];
  const ctx = { przelaczniki: R, kam: utworzKamere(1920,1080), u: { X: 9871234, Y: -7680991 },
    fiz: { gracz: { d: { com } } },
    F: { reset() { komendy.push('reset'); }, ustawGracza(...args) { komendy.push(args); } } };
  for (const { wartosc } of PODEJSCIE_21.opcje) {
    assert.ok(R.ustaw('podejscieC', wartosc));
    assert.ok(mod.akcja('scena.reset', ctx));
    const [reset, poza] = komendy.splice(0), p = podejscia[wartosc];
    assert.equal(reset, 'reset');
    assert.deepEqual(poza, [p.x - ctx.u.X, p.y - ctx.u.Y, p.z, p.kurs]);
    assert.ok(poza.every(Number.isFinite));
    if (wartosc === 'PRZELADUNEK') {
      const c = Math.cos(p.kurs), s = Math.sin(p.kurs);
      const cam = krokKamery(ctx.kam, { dt: 0, u: ctx.u, v: [0,0],
        poza: [poza[0] + c*com[0] - s*com[1], poza[1] + s*com[0] + c*com[1], poza[2] + com[2]] });
      // Cel leży między osią windy i środkiem ładowni, oko przed pasem ruchu.
      const dx = cam.cel[0]-zatoka.x, dy = cam.cel[1]-zatoka.y;
      blisko(dy*c - dx*s,0);
      assert.ok(dx*c + dy*s >= -62 && dx*c + dy*s <= 0);
      const odPomostu = (cam.position.y-zatoka.y)*c - (cam.position.x-zatoka.x)*s;
      assert.ok(odPomostu > 320 && odPomostu < 515);
      assert.ok(Math.abs(cam.cel[2] - zatoka.z) < 70);
    }
  }
});

test('Wlot G śledzi oba skręty w kanale, utrzymuje oko wewnątrz prześwitu i ustępuje ręcznej kamerze',()=>{
  const mod={...modulStoczni,uklad:u,dok:null}, R=new Float64Array(9);
  const rama={pos:[0,0,0],R};
  const ctx={kam:utworzKamere(1360,765), u:{X:10000,Y:20000}, F:{ustawGracza(){}},
    okr3d:{obrazGracza:()=>({rama})}};
  const k=ctx.kam;
  for(const id of ['BRAMA','SLUZA','WLOTNOC']) for(const strona of [-1,1]) {
    const p=podejscia[id], c=Math.cos(p.kurs), s=Math.sin(p.kurs);
    ctx.przelaczniki={wartosc:()=>id};
    mod.podejscie(ctx);
    const start=k.az;
    const od=Math.hypot(p.x-u.srodekRingu.x,p.y-u.srodekRingu.y)-o.r;
    function kadr(bok,kat) {
      R[0]=Math.cos(kat);R[3]=Math.sin(kat);
      rama.pos[0]=p.x+c*(od-bok)-ctx.u.X;
      rama.pos[1]=p.y+s*(od-bok)-ctx.u.Y;
      mod.przedKrokiem(ctx);
      return krokKamery(k,{dt:1/60,u:ctx.u,poza:rama.pos,v:[0,0]});
    }
    kadr(od-2000,p.kurs+1.6);
    assert.ok(!mod.lotBrama.gotowe && k.az===start);
    kadr(od+141,p.kurs);
    let stary=start;
    for(let i=0;i<=90;i++) {
      const cam=kadr(380,p.kurs+i*strona*Math.PI/180), v=cam.position;
      const dx=v.x-p.x, dy=v.y-p.y, x=-s*dx+c*dy, y=od-c*dx-s*dy;
      assert.ok(Math.abs((k.az-stary))<1.01 && Math.abs(k.az-start-i*strona)<1e-5);
      assert.ok(y<1180 || (Math.abs(x)<1830 && v.z<1050),id+' / '+[x,y,v.z,i]);
      stary=k.az;
    }
    assert.ok(Math.abs(k.az-start-90*strona)<1e-4);
    k.azCel+=7;
    kadr(150,p.kurs+1);
    assert.ok(!mod.lotBrama);
    assert.ok(Math.abs(k.azCel-stary-7)<1e-6);
  }
  ctx.przelaczniki={wartosc:()=>'TUNEL'};
  mod.podejscie(ctx);
  assert.equal(mod.lotBrama,null);
});

test('Oś leży 350 km nad powierzchnią przy zmianie promienia planety. Atlas i dok mają te same wymiary', () => {
  assert.equal(promien, 5675000);
  for (const R of [promien, promien * 1.15]) {
    const a = stocznia(swiat(10, R)), { orbita, przekroj, korpus } = a.droga;
    assert.equal(orbita.r, R + 350000);
    assert.equal(orbita.r - R - KRES, 40000);
    blisko(a.rim + przekroj.os, orbita.r);
    blisko(a.droga.dlugosc, Math.PI * 2 * orbita.r);
    assert.equal(przekroj.polKanalu * 2, 3080);
    assert.equal(a.wymiary.dlugosc, 8 * ATLAS.L);
    const od = p => Math.hypot(p.x - a.srodekRingu.x, p.y - a.srodekRingu.y);
    for (const p of a.punkty.bramy.slice(0,2)) blisko(od(p), orbita.r);
    for (const p of a.punkty.porty) blisko(od(p) - orbita.r, 2060);
    const { profil, punkty, n } = korpus;
    assert.ok(n * profil.length * 2 < 400000);
    const cx = a.srodekRingu.x - a.poczatek.x, cy = a.srodekRingu.y - a.poczatek.y;
    for (let i = 0; i < n; i++) {
      const k = i * profil.length * 3, j = (i+1) % n * profil.length * 3;
      blisko(Math.hypot(punkty[k]-cx,punkty[k+1]-cy), orbita.r + profil[0][0], 1);
      const dl = Math.hypot(punkty[k]-punkty[j],punkty[k+1]-punkty[j+1]);
      assert.ok(dl > 250 && dl < 15500);
    }
  }
});

test('Lot do zaćmienia przecina tarczę Słońca i mieści się w kanale również na różnych skalach Sol', () => {
  for (const orbity of [1,5,10,20]) {
    const m = swiat(orbity), a = stocznia(m), p = a.punkty.podejscia.CIEN;
    const stan = { slonce: { x: m.SUN.x, y: -m.SUN.y, R: m.SUN.r }, ciala: daneCialZKul(kuleSwiata(m)) };
    const f = [];
    for (let i = 0; i <= 100; i++) {
      const d = p.dlugosc * i / 100;
      const x = p.x + Math.cos(p.kurs) * d, y = p.y + Math.sin(p.kurs) * d;
      const r = Math.hypot(x - a.srodekRingu.x, y - a.srodekRingu.y);
      assert.ok(Math.abs(r - o.r) + ATLAS.W / 2 + 25 < a.droga.przekroj.polKanalu);
      f.push(luminancjaCpu(widocznoscSloncaCpu(x,y,p.z,stan)));
    }
    assert.ok(f[0] > .94 && f[50] > .44 && f[50] < .54 && f[100] === 0);
    assert.ok(f.every((v,i) => !i || v <= f[i-1] + 1e-5));
  }
});

test('Ruch w obu kierunkach ma stałą pulę. Przejście na drugą stronę szwu nie przestawia statków', () => {
  const { droga, ruchome, poczatek } = stocznia();
  assert.ok(ruchome.length < 2100);
  const statki = ruchome.filter(r => r.rola === 'ruch');
  assert.equal(statki.length,144);
  const { data } = daneInstancji([], statki, poczatek);
  for (const luk of [0, 33000, 8321500, o.obwod*.49]) {
    droga.pula.luk = luk;
    ustawRuchDrogi(data,statki,droga,911.5);
    const zapis = data.slice();
    droga.pula.luk -= o.obwod;
    ustawRuchDrogi(data,statki,droga,911.5);
    for (let i=0; i<statki.length; i++) {
      const j = 16*i;
      blisko(zapis[j],data[j],1.2); blisko(zapis[j+1],data[j+1],1.2);
      const x = data[j] - droga.pula.cx, y = data[j+1] - droga.pula.cy;
      blisko(Math.hypot(x,y), o.r + statki[i].pas, 1.2);
      assert.equal(data[j+2], droga.przekroj.ruch);
      assert.ok(Math.abs(x*Math.cos(data[j+3])+y*Math.sin(data[j+3])) < 6);
    }
  }
});

test('Cztery kierunki zmian pracowniczych na dwóch piętrach zachowują odstępy po zamknięciu orbity',()=>{
  const linie=planPromow21(o);
  assert.equal(linie.length,4);
  for(const linia of linie) {
    assert.ok(Math.abs(linia.bok)>ATLAS.W*.5+150);
    assert.ok(Math.abs(linia.bok)<945 && Math.abs(Math.abs(linia.bok)-705)>140);
    assert.ok(linia.z<-705 && linia.z>-1290 && linia.v*linia.bok>0);
    for(const i of [-linia.n,-3,0,1,39,linia.n-1]) {
      const km=kilometrPromu21(linia,i,427);
      const nastepny=kilometrPromu21(linia,i+1,427);
      assert.ok(nastepny-km>190);
      blisko(kilometrPromu21(linia,i+linia.n,427),km+o.obwod);
      blisko(kilometrPromu21(linia,i,428)-km,linia.v);
    }
  }
  for(const i of [-408,-1,0,289,8000]) assert.equal(zakladOrbity21(o,i),zakladOrbity21(o,i+o.liczba));
});

test('Rzeczywiste wręgi R01 na dużym promieniu przepuszczają Atlasa, sześć dolnych torów i tranzyt z bram G', async t => {
  const port = u.punkty.porty.find(p => p.id === 'R01');
  const [m] = await wczytajPortyC([port],glb('porty-c'));
  const line = podejscia.MAGISTRALA;
  const toFrame = new T.Matrix4().makeRotationZ(-line.kurs)
    .multiply(new T.Matrix4().makeTranslation(port.x-line.x, port.y-line.y, -line.z));
  const l = ATLAS.L/2 + 160, w = ATLAS.W/2 + 60, h = ATLAS.H/2 + 100;
  const tor = new T.Box3(new T.Vector3(-l,-w,-h),new T.Vector3(68000+l,w,h));
  // Pozycja układu względem osi lotu MAGISTRALA (z = −350).
  // górny pas szybki ma z = 563, a transportowy 363.
  const wloty = new T.Box3(new T.Vector3(-1700,-464,620),new T.Vector3(27200,526,958));
  const cywile = new T.Box3(new T.Vector3(-1700,-1020,-1100),new T.Vector3(27200,1020,-220));
  const t1 = new T.Triangle(), proba = new T.Ray(new T.Vector3(20200,0,0), new T.Vector3(0,0,1));
  let dach = false;
  const cel = new T.Vector3();
  for (const g of [m.geo,m.kanal,m.tunel]) {
    t.after(() => g.dispose());
    g.applyMatrix4(toFrame);
    const p = g.attributes.position, n = g.attributes.normal;
    for (let j = 0; j < n.count; j+=101) {
      assert.ok(Number.isFinite(n.getX(j)+n.getY(j)+n.getZ(j)));
    }
    for (let i=0; i<g.index.count; i+=3) {
      t1.setFromAttributeAndIndices(p, g.index.getX(i),g.index.getX(i+1),g.index.getX(i+2));
      if (tor.intersectsTriangle(t1)) assert.fail('wręga na torze gracza przy x=' + t1.a.x);
      if (wloty.intersectsTriangle(t1)) assert.fail('wręga na trasie bram przy x='+t1.a.x);
      if (cywile.intersectsTriangle(t1)) assert.fail('kolizja z ruchem przy x=' + t1.a.x);
      if (g===m.tunel && !dach && proba.intersectTriangle(t1.a,t1.b,t1.c,false,cel)) dach=true;
    }
  }
  assert.ok(dach && cel.z > 1300);
  for (let s=0; s<=68000; s+=200) {
    const x = line.x+Math.cos(line.kurs)*s, y = line.y+Math.sin(line.kurs)*s;
    assert.ok(Math.abs(Math.hypot(x-u.srodekRingu.x, y-u.srodekRingu.y)-o.r)+w < 550);
  }
  // Wolny przelot pomiędzy urządzeniami w prostej hali C. Pola bram są przepuszczalne.
  const p = u.punkty.srodek, c = Math.cos(p.kurs), s = Math.sin(p.kurs);
  for (const b of u.bryly) {
    if (!b.kolizja || b.z - b.sz > line.z + h || b.z + b.sz < line.z - h) continue;
    const dy = (b.y-p.y)*c - (b.x-p.x)*s;
    const r = Math.abs(Math.sin(b.yaw-p.kurs))*b.sx + Math.abs(Math.cos(b.yaw-p.kurs))*b.sy;
    assert.ok(Math.abs(dy)-r > 525, b.rola);
  }
});

test('Przęsła i ruchomy M03 trzymają budżet, obieg i fazę suwnicy. Materiały tworzą kod WGSL na CPU', async t => {
  t.mock.method(globalThis, 'fetch', async url => new Response(readFileSync(url)));
  const a = stocznia();
  const P = await wczytajPrzesla21(a,uniform(new T.Vector3(0,0,1)),glb('terra-nova/orbita-21'),
    glb('terra-nova/frachtowiec-m03/M03-pokaz'), (plik,lod)=>glb('ships3d/'+plik+'_lod'+lod));
  const { siatki, stan, fracht } = P;
  t.after(() => {
    for (const m of siatki) m.geometry.dispose();
    for (const m of new Set(siatki.map(m => m.material))) m.dispose();
  });
  const przesla = siatki.filter(m=>m.userData.adresyTN);
  const atrybuty = przesla.map(m=>m.geometry.attributes.osadzenie.array);
  function ustaw(luk,czas) {
    const p = punktOrbity21(a.srodekRingu, o, luk);
    a.droga.pula.luk = luk;
    P.pozycja(p.x,p.y,p.z,czas,true,{
      position:p, fov:50, aspect:16/9, przod:[Math.cos(p.kurs),Math.sin(p.kurs),0]
    });
  }
  const { montaz } = a.droga;
  // Wyposażenie krawędzi i wnęk stoi na adresie swojego żebra (`wyposaz` w przesla21.js), reszta przęseł ma adresy tylko dla siebie.
  const wyposazenie = m => /:(Taras|Wneka)-/.test(m.name);
  const lista = m => [...m.userData.adresyTN.subarray(0,m.geometry.instanceCount)];
  const adresy = () => przesla.filter(m=>!wyposazenie(m)).flatMap(lista);
  // Najcięższy sektor wypadł daleko od ręcznie zbudowanych stoczni.
  // Przeliczamy wszystkie sektory przed aktywacją ruchu i geometrii ulic.
  // O ciągłości świadczy obsada przęseł, nie dolna granica kosztu siatki.
  const grupaLod=typ=>przesla.filter(m=>m.name.endsWith(':'+typ) || m.name.endsWith(':'+typ+'-LOD'));
  const wrota=grupaLod('Portal'), wnetrze=grupaLod('Przelot'), odprawy=grupaLod('Odprawa');
  const zebra=grupaLod('Pylon'), maszty=grupaLod('Kil');
  const ile=partie=>partie[0].geometry.instanceCount+partie[1].geometry.instanceCount;
  for(let sektor=0;sektor<o.liczba;sektor++) {
    const luk=sektor*o.krok, p=punktOrbity21(a.srodekRingu,o,luk);
    a.droga.pula.luk=luk;
    P.pozycja(p.x,p.y,0,0,false);
    // Budżet z zasięgiem 177 sektorów (ZASIEG_PRZESEL): głównie uproszczone przęsła dalekie. Pokład, keje i parkingi lewej strony mają
    // osobny budżet (`lewa21Obraz`).
    assert.ok(stan.trojkaty < 760000 && stan.instancje < 2400, 'Sektor '+sektor+' kosztuje '+stan.trojkaty);
    assert.ok(stan.bramy>=2);
    assert.equal(ile(wrota),stan.bramy);
    assert.equal(ile(wnetrze),stan.bramy);
    assert.equal(ile(odprawy),stan.bramy);
    assert.ok(ile(zebra)>75 && ile(maszty)>35, 'Brakuje elementów nośnych w sektorze '+sektor);
  }
  for (const sektor of [-10004,-44,-1,0,3,14,26,38,8001,10004,20009]) {
    ustaw(sektor*o.krok,1);
    // Budynki i ruch przy ulicach mają osobne bufory i budżet.
    assert.ok(stan.trojkaty < 760000 && stan.bramy===ile(wrota));
    // Domy mają model z teksturą do progu z wielkości na ekranie (`lodDomow21.js`), nie do stałych 1,4–7,6 km.
    assert.ok(stan.miasto.trojkaty > 190000 && stan.miasto.trojkaty < 640000, 'miasto '+stan.miasto.trojkaty);
    assert.equal(stan.miasto.lodBrak,0);
    assert.ok(stan.instancje < 2400);
    const stale = adresy(), dodatki = przesla.filter(wyposazenie);
    assert.equal(new Set(stale).size,stale.length);
    assert.equal(stale.length+dodatki.reduce((n,m)=>n+m.geometry.instanceCount,0),stan.instancje);
    // Każde wyposażenie ma pod sobą żebro, a na jednym żebrze stoi najwyżej jedna krawędź i jedna wnęka.
    const jest = new Set(stale);
    for (const rodzaj of [/:Taras-/,/:Wneka-/]) {
      const a = dodatki.filter(m=>rodzaj.test(m.name)).flatMap(lista);
      assert.ok(a.length>0 || Math.abs(sektor)>9000);
      assert.equal(new Set(a).size,a.length);
      assert.ok(a.every(id=>jest.has(id)));
    }
    const glowne=stan.trojkatyRuchu-stan.trojkatyPromow-stan.trojkatyLadowni-stan.trojkatyBram;
    assert.ok(stan.cywile > 20 && stan.cywile < 60 && glowne>15000 && glowne<85000);
    assert.ok(stan.promy>186 && stan.promy<200);
    assert.ok(stan.trojkatyPromow<61500 && stan.trojkatyRuchu<205000);
    let ileDoki=0, ilePromy=0, bramki=0, kontrole=0;
    for (const m of P.tabor.siatki) {
      const g = m.geometry, buf = g.attributes.osadzenie;
      assert.equal(m.visible,g.instanceCount > 0);
      assert.ok(g.attributes.color.array.every(Number.isFinite));
      for (let i=0; i<g.instanceCount; i++) {
        const x = m.position.x+buf.getX(i)-a.droga.pula.cx, y = m.position.y+buf.getY(i)-a.droga.pula.cy;
        const pas = Math.hypot(x,y) - o.r;
        const kat=buf.getW(i), z=buf.getZ(i);
        if(m.name.includes('frachtowiec-tn-l-')) {
          ileDoki++;
          blisko(pas,2890,.05);
          assert.equal(z,-331);
          assert.ok(Math.cos(kat)*x+Math.sin(kat)*y < -o.r);
          continue;
        }
        if(z===-460) {
          kontrole++;
          assert.ok(STANOWISKA_G.some(bok=>Math.abs(pas-bok)<.6));
          continue;
        }
        if(z>0) {
          const pasBramy=SZLAKI_BRAM_21.find(p=>p.z===z);
          assert.ok(pasBramy && pas>pasBramy.bok-.08);
          if(pas>1700) {
            const s=(o.kat-Math.atan2(y,x))*o.r;
            const i=najblizszaBrama21(o,s);
            const dx=s-lukBramy21(o,i);
            blisko(Math.abs(dx),pasBramy.x,.08);
            assert.ok(dx*(x*Math.cos(kat)+y*Math.sin(kat))>0);
          }
          bramki++;
          continue;
        }
        assert.ok((y*Math.cos(kat)-x*Math.sin(kat))*pas>0);
        if(z===a.droga.przekroj.ruch) blisko(Math.abs(pas),705,.05);
        else {
          assert.ok(m.name.includes('prom-tn') && (z===-794 || z===-1225));
          blisko(Math.abs(pas),z===-794 ? 902 : 503,.05);
          ilePromy++;
        }
      }
    }
    assert.ok(bramki>5 && stan.bramy>1);
    assert.equal(stan.wchodzace+stan.wychodzace+stan.tranzyt,bramki);
    assert.equal(stan.odprawa,kontrole);
    assert.equal(stan.wDoku,ileDoki);
    assert.equal(stan.promy,ilePromy);
    for (const [j,m] of przesla.entries()) {
      const buf = m.geometry.attributes.osadzenie;
      assert.equal(atrybuty[j],buf.array);
      assert.ok(m.geometry.instanceCount <= buf.count);
      for (let i=0;i<m.geometry.instanceCount;i++) {
        // Zasięg 177 sektorów od początku siatki: float32 trzyma tam 3 cm, a tak daleko stoją tylko modele uproszczone.
        assert.ok(Math.hypot(buf.getX(i),buf.getY(i)) < 340000);
      }
    }
  }
  // Port przechodzi od pełnego ruchu przez odłączenie do ponownego
  // uruchomienia. Tablice i linie są przypisane do właściwej bramy.
  ustaw(lukBramy21(o,0),3);
  assert.equal(stan.odprawa,4);
  const otwarty=stan.bramy;
  const litery=id=>siatki.find(m=>m.name.endsWith('LED-'+id)).geometry.instanceCount;
  const przelot=montaz.adres(sektorBramy21(o,0)+1,montaz.pola.zaklad);
  assert.equal(litery('R'),1);
  montaz.ustaw(przelot,false);
  ustaw(lukBramy21(o,0),3);
  assert.equal(litery('R'),0);
  assert.ok(!adresy().includes(przelot));
  montaz.ustaw(przelot,true);
  ustaw(lukBramy21(o,0),3);
  assert.equal(litery('R'),1);
  const portal=montaz.adres(sektorBramy21(o,0),montaz.pola.zaklad);
  const odprawa=montaz.adres(sektorBramy21(o,0)-1,montaz.pola.zaklad);
  assert.ok(adresy().includes(portal) && adresy().includes(odprawa));
  assert.ok(stan.wchodzace>0 && stan.wychodzace>0);
  montaz.ustaw(odprawa,false);
  ustaw(lukBramy21(o,0),3);
  assert.equal(stan.odprawa,0);
  assert.ok(adresy().includes(portal) && !adresy().includes(odprawa));
  montaz.ustaw(portal,false);
  ustaw(lukBramy21(o,0),3);
  assert.equal(stan.bramy,otwarty-1);
  assert.equal(stan.wchodzace+stan.wychodzace,0);
  montaz.ustaw(odprawa,true);
  montaz.ustaw(portal,true);
  ustaw(lukBramy21(o,0)+o.obwod,3);
  assert.equal(stan.bramy,otwarty);
  assert.equal(stan.odprawa,4);
  // Dok stoi tam, gdzie każe układ lewej strony, i nigdzie indziej. Pełny i daleki model mają ten sam adres po obiegu.
  const doki=grupaLod('Pochylnia'), zaklad=i=>montaz.adres(i,montaz.pola.zaklad), w={};
  const widac=(lod,id)=>doki.some(b=>b.name.endsWith('-LOD')===lod &&
    b.userData.adresyTN.subarray(0,b.geometry.instanceCount).includes(id));
  const bramaG=sektorBramy21(o,200);
  ustaw(bramaG*o.krok,3);
  for(let i=bramaG-12;i<=bramaG+12;i++)
    assert.equal(widac(false,zaklad(i)) || widac(true,zaklad(i)),P.lewa.uklad.przeslo(i,w).co===CO_LEWA.dok,'przęsło '+i);
  const idZ=zaklad(bramaG-2);
  assert.ok(widac(false,idZ));
  ustaw((bramaG+8)*o.krok,3);
  assert.ok(widac(true,idZ) && !widac(false,idZ));
  montaz.ustaw(idZ,false);
  ustaw((bramaG+8)*o.krok+o.obwod,3);
  assert.ok(!adresy().includes(idZ));
  ustaw(bramaG*o.krok,3);
  assert.ok(!adresy().includes(idZ));
  montaz.ustaw(idZ,true);
  ustaw(bramaG*o.krok,3);
  assert.ok(widac(false,idZ));
  // Część stanowisk jest wolna. W wybranym do podejścia mocowanie
  // i stojący na nim TN-L znikają i wracają razem z konstrukcją.
  const dok=podejscia.STANOWISKO;
  const lukDoku=(o.kat-Math.atan2(dok.y-a.srodekRingu.y,dok.x-a.srodekRingu.x))*o.r;
  const numer=Math.floor(lukDoku/o.krok);
  const stanowisko=montaz.adres(numer,montaz.pola.zaklad);
  ustaw(lukDoku,3);
  assert.equal(zakladOrbity21(o,numer),2);
  const obsada=stan.wDoku;
  assert.ok(obsada>=2 && adresy().includes(stanowisko));
  montaz.ustaw(stanowisko,false);
  ustaw(lukDoku,4);
  assert.equal(stan.wDoku,obsada-1);
  assert.ok(!adresy().includes(stanowisko));
  montaz.ustaw(stanowisko,true);
  ustaw(lukDoku,5);
  assert.equal(stan.wDoku,obsada);
  // Pozycja z R01 przełącza bliski model kila na odległą sylwetę.
  // Odłączenie nie może zniknąć przy zmianie wersji ani po okrążeniu.
  const pole = montaz.adres(-7,montaz.pola.kil);
  const obok = montaz.adres(-8,montaz.pola.kil);
  assert.equal(pole,montaz.adres(-7-o.liczba,montaz.pola.kil));
  for (const s of [0,19*o.krok]) {
    ustaw(s,2);
    assert.ok(adresy().includes(pole));
  }
  montaz.ustaw(pole,false);
  for (const s of [19*o.krok,0,o.obwod*.42,-o.obwod,o.obwod+19*o.krok]) {
    ustaw(s,2);
    assert.ok(!adresy().includes(pole));
    if (s !== o.obwod*.42) assert.ok(adresy().includes(obok));
    assert.deepEqual(montaz.brakujace(),[pole]);
  }
  montaz.ustaw(pole,true);
  ustaw(0,2);
  assert.ok(adresy().includes(pole));
  // Na zgięciu tarasu można usunąć jedną z galerii. Nie kasuje
  // to drugiej galerii, ani nie zostawia wyrwy obok adresu cięcia.
  const kadlub = P.miasto.siatki.find(m=>m.name.endsWith(':Skorupa miasta')).geometry;
  const cale = kadlub.drawRange.count;
  const balkon = montaz.adres(0,montaz.pola.estakada+1);
  montaz.ustaw(balkon,false);
  ustaw(0,2);
  assert.ok(kadlub.drawRange.count<cale);
  montaz.ustaw(balkon,true);
  ustaw(0,2);
  assert.equal(kadlub.drawRange.count,cale);

  // Stan kamienicy przetrwa podróż, powrót inną stroną orbity
  // i przełączenie siatki TN2 na sylwetę dalekiej zabudowy.
  function osiedle(s,bok,z,czas) {
    const p=punktOrbity21(a.srodekRingu,o,s,bok,z);
    a.droga.pula.luk=s;
    P.pozycja(p.x,p.y,p.z,czas,true);
  }
  const grupa = nazwa => P.miasto.siatki.find(m=>m.name.endsWith(':'+nazwa));
  const dzialki = m => m.userData.adresyMiasta?.subarray(0,m.geometry.instanceCount);
  const gdzie = id => P.miasto.siatki.filter(m=>dzialki(m)?.includes(id));
  osiedle(31830,-15307,-330,2);
  // Dom tuż przy oku stoi w pasie progu pełny / średni model: obie postacie są w listach przenikania („-P”).
  const bliska=grupa('TN2-2-P'), daleka=grupa('Daleka zabudowa'), dalekaP=grupa('Daleka zabudowa-P');
  const bryly = () => [...dzialki(daleka),...dzialki(dalekaP)];
  assert.ok(bliska.geometry.instanceCount>0);
  assert.ok(stan.miasto.aut>400 && stan.miasto.pociagow>2);
  const domy = [...dzialki(bliska)];
  osiedle(31830,-15307,9000,2);
  const dalekie = new Set(bryly());
  const dom = domy.find(id=>dalekie.has(id));
  assert.ok(dom);
  montaz.ustaw(dom,false);
  for (const [s,h] of [[31830,9000],[31830,4100],[31830,-330],[-o.obwod*.29,-330],[31830+o.obwod,-330]]) {
    osiedle(s,-15307,h,2);
    assert.equal(gdzie(dom).length,0);
  }
  montaz.ustaw(dom,true);
  osiedle(31830,-15307,-330,2);
  assert.ok(gdzie(dom).includes(bliska) && gdzie(dom).length<=2, gdzie(dom).map(m=>m.name).join());

  // Najwyższe pierzeje zostają widoczne na stoku za bramą. Ulica i drzewa
  // nie muszą wchodzić do puli, gdy kamera ogląda miasto z orbity.
  osiedle(31830,-15307,-330,2);
  const pierzeje=P.miasto.siatki.filter(m=>/:Pierzeja-[45](-LOD)?$/.test(m.name));
  const wysokie=pierzeje.flatMap(m=>[...dzialki(m)]);
  assert.ok(wysokie.length>200);
  osiedle(31830,27200,7800,2);
  const daleko=new Set(bryly());
  const wysoki=wysokie.find(id=>daleko.has(id));
  assert.ok(wysoki);
  assert.equal(stan.miasto.dominanty,daleko.size);
  assert.ok(daleko.size>1000);
  assert.equal(stan.miasto.domy,0);
  assert.equal(stan.miasto.aut,0);
  assert.equal(stan.miasto.gaje,0);
  assert.ok(gdzie(wysoki).length===1 && [daleka,dalekaP].includes(gdzie(wysoki)[0]));
  montaz.ustaw(wysoki,false);
  osiedle(31830,27200,7800,2);
  assert.equal(gdzie(wysoki).length,0);
  osiedle(31830,-15307,-330,2);
  assert.equal(gdzie(wysoki).length,0);
  montaz.ustaw(wysoki,true);
  osiedle(31830+o.obwod,-15307,-330,2);
  assert.equal(gdzie(wysoki).length,1);
  assert.ok(pierzeje.includes(gdzie(wysoki)[0]));

  // Zielony pasaż ma jeden adres pomimo osobnego szkła, drzew i szkieletu.
  osiedle(24600,-1784,-364,4.2);
  const domyOgrodu=grupa('Ogrod'), szklo=grupa('Ogrod-Szklo');
  assert.ok(domyOgrodu.geometry.instanceCount>0);
  assert.deepEqual(dzialki(domyOgrodu),dzialki(szklo));
  assert.equal(szklo.material.transparent,true);
  assert.equal(szklo.material.depthWrite,false);
  const drzewa=[grupa('Gaj-0'),grupa('Gaj-1')];
  const sad=dzialki(domyOgrodu).find(id=>drzewa.some(d=>dzialki(d).includes(id)));
  assert.ok(sad!==undefined);
  assert.ok(stan.miasto.piesi>120 && stan.miasto.piesi<1250);
  const piesi=grupa('Piesi').geometry;
  const przed=piesi.getAttribute('miejsceTN').data.array.slice(0,128);
  osiedle(24600,-1784,-364,4.6);
  assert.notDeepEqual(piesi.getAttribute('miejsceTN').data.array.slice(0,128),przed);
  montaz.ustaw(sad,false);
  osiedle(24600,-1784,-364,5);
  assert.equal(gdzie(sad).length,0);
  montaz.ustaw(sad,true);
  osiedle(24600,-1784,-364,5);
  assert.ok(gdzie(sad).includes(szklo) && gdzie(sad).some(d=>drzewa.includes(d)));
  // Budynek i jezdnia na górnym tarasie. Odrębny adres od miasta poniżej.
  osiedle(-3140,-10927,9050,2);
  const gora=grupa('Bulwar-Jezdnia');
  assert.ok(gora.geometry.instanceCount>0 && stan.miasto.dojazdy>10);
  // Na chodniku są piesi i loggia, z tego samego mocowania co ulica.
  osiedle(-3135,-10482,8763,2);
  assert.ok(stan.miasto.piesi>25);
  const segment=dzialki(gora).find(id=>gdzie(id).some(g=>/:Loggia-[0-2]$/.test(g.name)));
  assert.ok(segment!==undefined);
  assert.ok(gdzie(segment).some(g=>/:Bulwar-[0-2]/.test(g.name)));
  montaz.ustaw(segment,false);
  osiedle(-3140,-10927,9050,3);
  assert.equal(gdzie(segment).length,0);
  montaz.ustaw(segment,true);
  osiedle(31830,-15307,-330,4);
  const pawilon = P.miasto.siatki.find(g=>/:Pawilon-[0-2]$/.test(g.name) && g.geometry.instanceCount);
  assert.ok(pawilon);
  const lokal = dzialki(pawilon)[0];
  montaz.ustaw(lokal,false);
  for (const z of [-330,1250]) {
    osiedle(31830,-15307,z,4);
    assert.deepEqual(gdzie(lokal),[]);
  }
  montaz.ustaw(lokal,true);
  osiedle(31830,-15307,-330,4);
  assert.ok(gdzie(lokal).includes(pawilon));
  assert.ok(stan.miasto.latarnie>0);
  assert.equal(grupa('Odbicia').geometry.instanceCount,grupa('Auta').geometry.instanceCount);
  osiedle(32628,-17360,-411,4);
  const ileAut = ['Taksowka','Omnibus','Kurier'].reduce((n,k)=>n+grupa(k).geometry.instanceCount,0);
  assert.ok(ileAut>10 && stan.miasto.zBliska===ileAut);
  assert.equal(stan.miasto.sygnalizatory,4);
  assert.equal(grupa('Sygnal').geometry.instanceCount,4);
  assert.equal(stan.miasto.naPrzejsciach,16);
  assert.ok(stan.miasto.naUlicach>90 && stan.miasto.naUlicach<=stan.miasto.piesi);
  const lekkie=grupa('Auta').geometry;
  let zastapione=0;
  for(let i=0;i<lekkie.instanceCount;i++) zastapione+=Number(lekkie.attributes.pionTN.getW(i)>0);
  assert.equal(zastapione,ileAut);
  // Spoza strefy zbliżeniowej nie wysyłamy ludzi do renderera.
  osiedle(24600,-1784,960,5.1);
  assert.equal(stan.miasto.piesi,0);
  assert.equal(stan.miasto.naUlicach,0);
  assert.equal(stan.miasto.zBliska,0);
  assert.equal(stan.miasto.naPrzejsciach,0);
  assert.equal(grupa('Piesi').visible,false);

  // Ekspres przemieszcza się po zewnętrznym torze (49 m nad
  // podstawą ogrodów), a reset podejścia przywraca ten sam skład.
  const kolej=grupa('Kolej');
  const ekspres=czas=>{
    osiedle(24600,-1654,-323,czas);
    const os=kolej.geometry.attributes.miejsceTN;
    const kat=o.kat-24600/o.r;
    let x=Infinity;
    for(let i=0;i<kolej.geometry.instanceCount;i++) {
      if(Math.abs(os.getZ(i)+370)>.01) continue;
      const s=(os.getX(i)+kolej.position.x-a.droga.pula.cx)*Math.sin(kat)
        -(os.getY(i)+kolej.position.y-a.droga.pula.cy)*Math.cos(kat);
      if(Math.abs(s)<Math.abs(x)) x=s;
    }
    return x;
  };
  P.restart();
  const xStart=ekspres(2);
  blisko(xStart,370,.3);
  blisko(ekspres(3)-xStart,47,.1);
  P.restart();
  blisko(ekspres(19),xStart,.03);
  P.restart();
  ustaw(o.przeladunek,3);
  assert.ok(stan.przeladunek && fracht.mesh.visible);
  const sklad = przesla.find(m=>m.name.endsWith(':Zatoka'));
  const punkt = sklad.geometry.getAttribute('osadzenie');
  blisko(sklad.position.x+punkt.getX(0),fracht.mesh.position.x,.05);
  blisko(sklad.position.y+punkt.getY(0),fracht.mesh.position.y,.05);
  const wezel = nazwa => [...fracht.wezly.keys()].find(w=>w.name===nazwa);
  const chwyt = wezel('TN_STOPIEN_2'), dz = wezel('TN_DZIOB_G'), skrzynia = wezel('detal__kontener-21-P-G');
  const x = chwyt.matrixWorld.elements[12], q = dz.quaternion.clone(), z = skrzynia.matrixWorld.elements[14];
  ustaw(o.przeladunek,13);
  assert.ok(dz.quaternion.angleTo(q) > .19);
  assert.ok(chwyt.matrixWorld.elements[12] < x-30);
  assert.ok(skrzynia.matrixWorld.elements[14] > z+30);
  assert.equal(siatki.filter(m=>m.geometry.attributes.mechanizm).length,1);
  P.restart();
  ustaw(o.przeladunek,15);
  blisko(chwyt.matrixWorld.elements[12],x,.001);
  blisko(skrzynia.matrixWorld.elements[14],z,.001);
  assert.ok(dz.quaternion.angleTo(q) < .001);
  ustaw(o.przeladunek+15000,16);
  assert.equal(fracht.mesh.visible,false);
  const canvas = { width:1, height:1, style:{}, addEventListener(){}, removeEventListener(){}, getContext(){return null;} };
  const renderer = new T.WebGPURenderer({canvas});
  renderer.hasFeature = () => false;
  const miasta = new Map(P.miasto.siatki.concat(przesla).map(m => [m.material,m]));
  for (const m of [sklad,fracht.mesh,...miasta.values()]) {
    const b = renderer.backend.createNodeBuilder(m,renderer);
    b.material=m.material; b.context.material=m.material; b.scene=new T.Scene(); b.camera=new T.PerspectiveCamera();
    b.build();
    assert.match(b.vertexShader,/fn main/);
    assert.match(b.fragmentShader,/fn main/);
    assert.doesNotMatch(b.vertexShader+b.fragmentShader,/NaN|undefined/);
  }
});
