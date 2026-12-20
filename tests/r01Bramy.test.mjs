import test from 'node:test';
import assert from 'node:assert/strict';
import { PROG_G, sygnalWlotu21, celZaBrama21, odbiorBramy21, STANOWISKA_G, planBram21, najblizszaBrama21, poleBramy21, lukBramy21, sektorBramy21,
  SZLAKI_BRAM_21, WLOT_21, odcinekBram21, pozycjaNaWlocie21, pozycjaKursu21 } from '../src/game/ringStocznia/bramy21.js';
import { montazOrbity21, planOrbity21, punktOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { ATLAS, ukladStoczni, wymiaryStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { typWiezy21, rozwiniecie21 } from '../src/game/ringStocznia/dzielnice21.js';

const u=ukladStoczni(planOrbity21({R:5675000,x:0,y:0},{x:120000000,y:9500000},wymiaryStoczni(ATLAS,'C')));
const o=u.droga.orbita;
const eps=(x,y,e=.002)=>assert.ok(Math.abs(x-y)<e,x+' ≠ '+y);

test('Wloty G trafiają w przęsła przemysłu, omijają cztery porty i trzy istniejące bramy hali C',()=>{
  assert.equal(o.wloty.ile,952);
  assert.deepEqual(o.wloty,planBram21(o));
  assert.equal(sektorBramy21(o,0),-10);
  assert.equal(sektorBramy21(o,1),32);
  const m=montazOrbity21(o);
  for(let i=0;i<o.wloty.ile;i++) {
    const k=sektorBramy21(o,i),s=lukBramy21(o,i);
    const odstep=lukBramy21(o,i+1)-s;
    assert.ok(odstep>26500 && odstep<80000);
    assert.equal(poleBramy21(o,k),i+1);
    assert.equal(poleBramy21(o,k-1),-i-1);
    assert.equal(poleBramy21(o,k+1),-i-1);
    for(const n of [-2,0,1]) {
      const j=i+n*o.wloty.ile;
      assert.equal(najblizszaBrama21(o,s+2000+n*o.obwod),j);
      assert.equal(m.adres(sektorBramy21(o,j),m.pola.zaklad),m.adres(k,m.pola.zaklad));
      eps(lukBramy21(o,j)-s,n*o.obwod);
    }
    for(const od of [-o.obwod,0]) {
      for(const p of Object.values(o.porty)) assert.ok(Math.abs(s+od-p)>8300+1.5*o.krok);
      assert.ok(Math.abs(s+od-o.hala)>9099+1.5*o.krok);
    }
  }
});

test('Atlas leci promieniowo w obu porach dnia i może obrócić się między pylonami w osi kanału',()=>{
  for (const id of ['BRAMA','WLOTNOC','SLUZA']) {
    const p=u.punkty.podejscia[id], c=u.srodekRingu;
    const dx=p.x-c.x,dy=p.y-c.y;
    const bok=Math.hypot(dx,dy)-o.r;
    const s=(o.kat-Math.atan2(dy,dx))*o.r;
    const i=najblizszaBrama21(o,s), q=punktOrbity21(c,o,lukBramy21(o,i));
    eps(q.x,p.x+bok*Math.cos(p.kurs));
    eps(q.y,p.y+bok*Math.sin(p.kurs));
    eps(p.z,0);
    if(id!=='SLUZA') assert.ok(bok-ATLAS.L/2>WLOT_21.koniec);
    assert.ok(ATLAS.W*.5+150<WLOT_21.polSzerokosci);
    assert.ok(p.z-ATLAS.H*.5-100>WLOT_21.dol && p.z+ATLAS.H*.5+100<WLOT_21.gora);
    assert.ok(Math.hypot(ATLAS.L,ATLAS.W)*.5+160<1120);
  }
  assert.equal(u.punkty.bramy.filter(b=>/^C0[1-3]$/.test(b.id)).length,3);
});

test('Jednostki wchodzą po prawej, płynnie skręcają w kanał i opuszczają sąsiednią bramę po prawej',()=>{
  const q={}, w={}, v={};
  for(let j=0;j<SZLAKI_BRAM_21.length;j++) {
    const pas=SZLAKI_BRAM_21[j];
    const obrys=j?35:260;
    assert.ok(pas.z-(j?11:40)>ATLAS.H/2+125);
    assert.ok(pas.z+(j?10:73)<740);
    assert.ok(pas.x-obrys>ATLAS.W/2+380);
    assert.ok(pas.x+obrys+24<WLOT_21.polSzerokosci);
    for(let i=-1;i<=o.wloty.ile;i++) {
      odcinekBram21(q,o,i,pas);
      for(const d of [-15400,-1,0,q.zakret/2,q.zakret,q.l/2,q.l-q.zakret,q.l,q.l+15500]) {
        pozycjaNaWlocie21(w,q,d);
        pozycjaNaWlocie21(v,q,d+.1);
        eps((v.s-w.s)*10,Math.cos(w.kat));
        eps((v.bok-w.bok)*10,Math.sin(w.kat));
        if(d<=0) eps(w.s,q.a-pas.x);
        if(d>=q.l) eps(w.s,q.b+pas.x);
        if(d>=q.zakret && d<=q.l-q.zakret) eps(w.bok,pas.bok);
      }
      for(let n=-23;n<23;n++) {
        const a=pozycjaKursu21(q,n,91);
        eps(pozycjaKursu21(q,n,92)-a,pas.v);
        assert.ok(pozycjaKursu21(q,n+1,91)-a>obrys*2+277);
      }
    }
  }
});

test('Nowe dominanty zmieniają panoramę, zachowują wysokość, po okrążeniu wracają te same modele',()=>{
  const u=rozwiniecie21(o);
  const wysokosci=[569,243.6,407,665.5,282.45,464.45,569,407,243.6,282.45,665.5,464.45];
  const rozne=new Set();
  for(let k=-15;k<15;k++) for(let i=0;i<6;i++) {
    const t=typWiezy21(u,k,31140,14530,256+i);
    assert.equal(typWiezy21(u,k+u.powtorzenia,31140,14530,256+i),t);
    assert.equal(wysokosci[t-256],wysokosci[i]);
    rozne.add(t);
  }
  assert.equal(rozne.size,12);
});

test('Promy i kontenerowiec mieszczą się między stanowiskami przy postoju, obrocie i pod torem pilota',()=>{
  const w={};
  for(let j=0;j<STANOWISKA_G.length;++j) {
    let lewo=false,prawo=false;
    const r=j===2?153:36;
    for(let i=0;i<1330;i++) {
      odbiorBramy21(w,0,j,i*.1);
      assert.ok(Math.abs(w.x)+r<2530 && Math.abs(w.y-STANOWISKA_G[j])+r<248);
      assert.ok(w.z-34>WLOT_21.dol && w.z+63<-300);
      lewo||=w.x===-2280;
      prawo||=w.x===2280;
    }
    assert.ok(lewo && prawo);
  }
});

test('Tablice nad bramą kierują do pierwszego portu w lewo i w prawo, w tym przez szew orbity',()=>{
  const para=nr=>[celZaBrama21(o,nr,1),celZaBrama21(o,nr,-1)];
  assert.deepEqual(para(1),['R01','H02']);
  assert.deepEqual(para(2),['P04','C02']);
  assert.deepEqual(para(3),['G0004','P04']);
  assert.deepEqual(para(o.wloty.ile),['H02','G0951']);
  for(let i=1;i<=o.wloty.ile;i++) {
    assert.deepEqual(para(i),para(i-o.wloty.ile));
    for(const cel of para(i)) assert.match(cel,/^(G\d{4}|[RHPC]\d{2})$/);
  }
});

test('Próg śluzy uprzedza, utrzymuje czerwone podczas hamowania i zwalnia wolny rozjazd',()=>{
  const {spoczynek,uwaga,hamuj,skrec}=PROG_G;
  assert.equal(sygnalWlotu21(2100,0,0,506.83),uwaga);
  assert.equal(sygnalWlotu21(920,0,0,506.83),hamuj);
  assert.equal(sygnalWlotu21(920,0,0,160),spoczynek);
  for(const [od,x,z,v] of [[15200,0,0,1000],[600,0,0,-200],[700,0,940,470],
    [1220,1750,0,502],[300,0,-451,488],[-1040,0,0,320]]) {
    assert.equal(sygnalWlotu21(od,x,z,v),spoczynek);
  }
  for(const v0 of [120,260,506.83]) for(const opoznienie of [.15,.45,.8]) {
    let v=v0, y=6200, sygnal=spoczynek, kl=-1;
    const zmiany=[];
    for(let i=0;i<2200;i++) {
      const ostatni=sygnal;
      sygnal=sygnalWlotu21(y,0,0,v,sygnal);
      if(ostatni!==sygnal) zmiany.push(sygnal);
      if(sygnal===hamuj && kl<0) kl=i;
      // Opór i hamowanie z pomiaru kolejnych migawek Atlasa w grze.
      if(kl>=0 && i-kl>=opoznienie*30) v=Math.max(0,v*.99863-200/30);
      if(v<.01) break;
      y-=v/30;
    }
    assert.deepEqual(zmiany,[uwaga,hamuj,skrec]);
    assert.ok(Math.abs(y)<380 && v<.01);
  }
});
