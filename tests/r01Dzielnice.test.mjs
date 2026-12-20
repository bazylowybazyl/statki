import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { zajetosc } from '../src/3d/haloRing/terraNova/plan.js';
import { PLAN_TN as P, rozwiniecie21, przekrojMiasta21, wPorcie21, zgiecie21, alejaKorony21, obiegKorony21 } from '../src/game/ringStocznia/dzielnice21.js';
import { montazOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { wczytajDzielnice21, ramaMiasta21 } from '../src/3d/ringStocznia/daneDzielnic21.js';

import { FAZA_21, pieszyNaPrzejsciu21, falaAut21, kmFali21, stanSwiatel21, kmEkspresu21, lukPociagu21, punktSzyny21, numerKm } from '../src/game/ringStocznia/ruchUlic21.js';

const obwod=6025000*2*Math.PI, liczba=Math.round(obwod/1892);
const o={r:6025000, kat:1.824, obwod, liczba, krok:obwod/liczba};
const u=rozwiniecie21(o);
const blisko=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<tol,a+' ≠ '+b);
const plan=await wczytajDzielnice21(readFileSync(new URL('../assets/terra-nova/miasto-21.bin',import.meta.url)));

test('Miasto jest jednym pasem. Przy R01 ściana ma lokalny pion skierowany w kanał. Za M03 widać planetę',()=>{
  assert.equal(zgiecie21(u,0),1);
  assert.equal(zgiecie21(u,34500),0);
  const c=przekrojMiasta21({},1,P.W);
  blisko(c.s,1);blisko(c.c,0);
  blisko(c.z-P.poziom,8262.057,.001);
  for(const s of [-26000,-171,0,14500,24400,43250,74523,3316240,obwod*.98]){
    const f=zgiecie21(u,s);
    blisko(f,zgiecie21(u,s-obwod));
    const a={}, b={};
    for (let t=0;t<P.W;t+=9) {
      przekrojMiasta21(a,f,t);
      przekrojMiasta21(b,f,t+.1);
      blisko(Math.hypot(a.y-b.y,a.z-b.z),.1);
      przekrojMiasta21(b,f,t,35);
      blisko(Math.hypot(a.y-b.y,a.z-b.z),35);
    }
  }
  assert.ok(wPorcie21(o,0,0) && wPorcie21(o,49000,3800));
  assert.ok(!wPorcie21(o,0,4000) && !wPorcie21(o,26500,0));
});

test('Ulice, domy i transport używają tej samej ortonormalnej ramy również w poprzek przewinięcia',()=>{
  const r=ramaMiasta21(o,u), a={}, b={}, c={};
  r.poczatek(12125,5362390);
  for (let s=-31100; s<31100; s+=2333) for(let t=0;t<P.W;t+=137) {
    r.punkt(s,t,0,a,t*.57);
    r.punkt(s+o.obwod,t,0,b,t*.57);
    for(const k of Object.keys(a))blisko(a[k],b[k]);
    blisko(Math.hypot(a.ax,a.ay,a.az),1);
    blisko(Math.hypot(a.nx,a.ny,a.nz),1);
    blisko(a.ax*a.nx+a.ay*a.ny+a.az*a.nz,0);
    r.punkt(s+.02,t,0,b);
    r.punkt(s,t+.02,0,c);
    for(const q of [b,c])blisko(a.nx*(q.x-a.x)+a.ny*(q.y-a.y)+a.nz*(q.z-a.z),0);
  }
});

test('Osiem tras przez dzielnicę łączy się na szwie, także w pionie, z zachowaniem stron',()=>{
  const r=plan.drogi;
  assert.equal(plan.ciagi.length,8);
  assert.ok(plan.n>125000 && plan.k>9000);
  for(const {km,odcinki,dl} of plan.ciagi){
    assert.ok(dl>P.L && dl<P.L*1.04);
    let droga=0;
    for(let i=0;i<odcinki.length;++i) {
      const j=odcinki[i],k=odcinki[(i+1)%odcinki.length];
      const ds=r[j+3]-r[k];
      blisko(ds-P.L*Math.round(ds/P.L),0,.005);
      blisko(r[j+4],r[k+1],.005);
      blisko(r[j+5],r[k+2],.01);
      assert.ok(km[i+1]>km[i]);
      droga+=r[j+3]-r[j];
    }
    blisko(droga,P.L,.02);
  }
  const m=montazOrbity21(o);
  m.zarejestrujDzielnice(plan.n+plan.k);
  const x=m.dzialka(0,plan.n-1), y=m.dzialka(-1,plan.n-1);
  m.ustaw(x,false);
  assert.ok(m.obecny(y) && !m.obecny(m.dzialka(u.powtorzenia,plan.n-1)));
  assert.ok(m.obecny(m.dzialka(0,plan.n)));
  assert.throws(()=>m.ustaw(m.dzialka(0,plan.n+plan.k),false));
  m.ustaw(x,true);
  assert.equal(m.brakujace().length,0);
});

test('Ekspres TN mija wszystkie 22 stacje, wznoszącą się szynę i szew bez podcinania krawędzi peronów',()=>{
  const { domy:d,drogi:r,kolej:{perony,tunele} }=plan, tor=plan.ciagi[1];
  assert.equal(perony.length,22);
  assert.ok(tunele.reduce((s,t)=>s+t)>100);
  const rama=ramaMiasta21(o,u), q={}, a={}, b={}, cel={}, st={}, z=new Float32Array(4);
  const pomoc={};
  function torW(m,s,p) {
    punktSzyny21(tor,r,m,u,s,cel);
    return rama.punkt(cel.s,cel.t,cel.h,p);
  }
  let szerokosc=0,wysokosc=0;
  for (const k of [0,1,-1,36,77,u.powtorzenia]) {
    const s0=k*u.okres;
    for(const {i,km,nr} of perony) {
      const s=s0+d[i]*u.skala,t=d[i+1];
      assert.equal(tunele[tor.odcinki[nr]/12],0);
      rama.punkt(s,t,d[i+6]+.16,st,d[i+2]);
      const lx=st.ny*st.az-st.nz*st.ay,ly=st.nz*st.ax-st.nx*st.az,lz=st.nx*st.ay-st.ny*st.ax;
      for(let m=km-122;m<=km+122;m+=2) {
        torW(m-73,s,a); torW(m+73,s,b);
        const j=tor.odcinki[numerKm(tor.km,(m+tor.dl)%tor.dl)];
        punktSzyny21(tor,r,m,u,s,pomoc);
        rama.punkt(pomoc.s,pomoc.t,pomoc.h,q,Math.atan2(r[j+4]-r[j+1],r[j+3]-r[j]));
        lukPociagu21(a,q,b,z,0);
        const px=q.ny*q.az-q.nz*q.ay, py=q.nz*q.ax-q.nx*q.az, pz=q.nx*q.ay-q.ny*q.ax;
        for(let x=-73;x<=73;x+=2) {
          const u=x/73, y=u*(z[0]+u*z[2]),h=u*(z[1]+u*z[3]);
          const dx=q.x-st.x+x*q.ax+y*px+h*q.nx;
          const dy=q.y-st.y+x*q.ay+y*py+h*q.ny;
          const dz=q.z-st.z+x*q.az+y*pz+h*q.nz;
          if(Math.abs(dx*st.ax+dy*st.ay+dz*st.az)>46)continue;
          szerokosc=Math.max(szerokosc,Math.abs(dx*lx+dy*ly+dz*lz)+4.26);
          wysokosc=Math.max(wysokosc,Math.abs(dx*st.nx+dy*st.ny+dz*st.nz)+9.5);
        }
      }
    }
  }
  assert.ok(szerokosc<6.2,'Skrajnia boczna '+szerokosc);
  assert.ok(wysokosc<13,'Skrajnia nad wagonem '+wysokosc);
});

test('Auta na dojazdach zachowują fazę przy dzieleniu ulicy na odcinki',()=>{
  const {ulice,drogi:r}=plan;
  let ciaglych=0,lacznic=0;
  for(let i=12;i<r.length;i+=12) {
    if(r[i+9]<8) continue;
    const j=i/3;
    assert.ok(ulice[j+1]>0 && ulice[j+2]>90 && ulice[j+3]>=6);
    if(r[i+9]===8) lacznic++;
    const ds=r[i]-r[i-9];
    if(r[i+9]===r[i-3] && Math.abs(ds-P.L*Math.round(ds/P.L))<.01 &&
        Math.abs(r[i+1]-r[i-8])<.01 && Math.abs(r[i+2]-r[i-7])<.05) {
      blisko(ulice[j],ulice[j-4]+ulice[j-3],.005);
      assert.equal(ulice[j+2],ulice[j-2]);
      assert.equal(ulice[j+3],ulice[j-1]);
      ++ciaglych;
    }
  }
  assert.ok(lacznic>1000 && ciaglych>50000);
});

test('Sygnalizatory stoją przy 27 skrzyżowaniach w poziomie ulic na czterech bulwarach i siedmiu alejach',()=>{
  const {swiatla:g,drogi:r}=plan;
  assert.equal(g.wezly.length,27);
  assert.equal(g.slupy.length,4*g.wezly.length);
  assert.equal(g.boczne.length,7);
  assert.deepEqual(g.glowne.map(a=>a.length),[0,0,0,7,7,7,6,0]);
  for(let i=0;i<g.slupy.length;i++) {
    const s=g.slupy[i],w=g.wezly[Math.floor(i/4)],j=s.poprzeczna?w.j:w.k;
    // Odległość do osi drugiej jezdni uwzględnia skośne skrzyżowania.
    const dx=r[j+3]-r[j],dy=r[j+4]-r[j+1];
    const d=Math.abs((s.t-r[j+1])*dx-(s.s-r[j])*dy)/Math.hypot(dx,dy);
    assert.ok(d>r[j+8]/2+1);
    assert.ok(g.wygas[s.j/12]);
    assert.ok(r[s.j+8]===42 && !(r[s.j+10]&1));
    assert.equal(!!g.wybrane[s.j/12],s.poprzeczna);
  }
  for(const a of g.boczne) {
    assert.ok(a.dl>16000);
    assert.ok(a.wezly.length>=3);
    for(const j of a.odcinki)assert.ok(g.wybrane[j/12]);
  }
});

test('Na zebrze piesi ruszają przy czerwonym dla aut, czekają na środku i zawracają na chodniku',()=>{
  const zebry=plan.swiatla.zebry, p={};
  let ile=0;
  for(const z of zebry) ile+=(z&1)+(z>>1);
  assert.ok(ile>=76 && ile<=108);
  for(const bok of [false,true]) for(let i=0;i<4;i++) {
    let od=0, stop=0, ostatni=null;
    for(let n=0;n<=2560;n++) {
      const t=n*.05, q=pieszyNaPrzejsciu21(p,t,bok,i);
      if(ostatni!==null) {
        const ds=Math.abs(ostatni-q.bok)*21;
        od+=ds;
        assert.ok(ds<.081);
      }
      ostatni=q.bok;
      assert.ok(q.m>23.6 && q.m<27.43);
      if(stanSwiatel21(t,bok)!==0) {
        assert.ok(Math.abs(q.bok)>.902 || Math.abs(q.bok)<.0001);
        if(Math.abs(q.bok)<.0001)stop++;
      }
    }
    assert.ok(stop>450);
    blisko(od,4*21*.903,.001);
  }
});

test('Pełny cykl 5452 aut. Hamowanie, wolne przejście dla pieszych i bezpieczny przejazd przez wszystkie duże skrzyżowania',()=>{
  const {swiatla:g,ciagi}=plan, f=FAZA_21;
  const mod=(a,n)=>a-Math.floor(a/n)*n;
  const ulice=[];
  for(let i=3;i<=6;i++) for(const v of [19,-19,15,-15])
    ulice.push([ciagi[i],g.glowne[i],v,false]);
  for(const a of g.boczne)for(const v of [16,-16])ulice.push([a,a.wezly,v,true]);
  let ile=0;
  for(const [trasa,wezly,v,bok] of ulice) {
    const p=falaAut21(trasa,wezly,v,bok);
    ile+=p.n;
    const dl=trasa.dl;
    const odleglosc=(a,b)=>Math.abs(a-b-dl*Math.round((a-b)/dl));
    const gdzie=new Float64Array(p.n);
    let luka=dl, wolne=dl;
    for(let i=-1;i<=128;i++) {
      const t=i*.25;
      const kolor=stanSwiatel21(t,bok);
      assert.ok(!kolor || !stanSwiatel21(t,!bok));
      assert.equal(kolor,stanSwiatel21(t+f.okres,bok));
      for(let j=0;j<p.n;j++){
        const s=gdzie[j]=kmFali21(p,j,t);
        assert.ok(s>=0 && s<dl);
        if(kolor===0)for(const km of wezly) wolne=Math.min(wolne,odleglosc(km,s));
        if(i===0 || i===128) {
          const s1=kmFali21(p,j,t-.01), s2=kmFali21(p,j,t+.01);
          // Obie strony szwu i zmiany cyklu, łącznie z ostatnim autem.
          const krok=mod(p.znak*(s2-s1),dl);
          assert.ok(krok<.5 || dl-krok<1e-6);
        }
      }
      gdzie.sort();
      for(let j=0;j<p.n;j++)luka=Math.min(luka,mod(gdzie[(j+1)%p.n]-gdzie[j],dl));
    }
    assert.ok(luka>=f.odstep-.01 && luka>11.1,'odstęp '+luka);
    assert.ok(wolne>=34,'czerwone '+wolne);
    const okres=f.okres*p.cykle.length;
    for(const t of [-1,0,13,16,30.1,18377]) {
      blisko(kmFali21(p,0,t),kmFali21(p,0,t+okres),.0001);
      const s=kmFali21(p,0,t),s1=kmFali21(p,0,t+.1);
      assert.ok(odleglosc(s,s1)<2.06);
    }
    const faza=p.faza;
    const s=kmFali21(p,0,faza);
    blisko(odleglosc(s,kmFali21(p,0,faza-2)),0,.0001);
    blisko(odleglosc(s,wezly[0]),f.linia,.001);
    assert.ok(odleglosc(s,kmFali21(p,0,faza+3))>13);
  }
  assert.equal(ile,5452);
});

test('Pociągi hamują do każdego peronu, ruszają z postoju i zachowują odstęp na szwie miasta',()=>{
  const {kolej:q}=plan;
  const delta=x=>x-q.dl*Math.round(x/q.dl);
  const km=t=>kmEkspresu21(q,t);
  const n=Math.round(q.dl/4100);
  for(const p of q.perony) {
    for(const offset of [-q.okres,0,9*q.okres]) {
      const t=p.czas+offset;
      blisko(km(t),p.km);
      blisko(km(t+q.postoj),p.km);
      blisko(delta(km(t-.5)-p.km),-.125*q.a);
      blisko(delta(km(t+q.postoj+.5)-p.km),.125*q.a);
    }
  }
  for(let t=0;t<q.okres;t+=.25) {
    const s=km(t);
    const v=delta(km(t+.05)-s)/.05;
    const po=km(t+q.okres/n);
    assert.ok(v>=-1e-6 && v<=54.00001);
    assert.ok(delta(po-s)>320);
    blisko(delta(km(t+q.okres)-s),0);
  }
});

test('Pętla bulwaru wraca do własnej nitki i nie zjeżdża z tarasu ani z jezdni na nawrotach',()=>{
  const plan={dach:{}}, p={}, q={};
  let ile=0;
  for(let i=0;i<u.zespoly;++i) {
    alejaKorony21(u,o,u.zespol*i,plan);
    if(!plan.n) continue;
    ile++;
    for(const r of [6.14,16.8]) {
      const L=4*plan.polowa+2*Math.PI*r;
      for(let m=-111;m<L;m+=41.2) {
        obiegKorony21(plan,m,r,p);
        obiegKorony21(plan,m+L,r,q);
        blisko(p.s,q.s);
        blisko(p.q,q.q);
        assert.equal(zgiecie21(u,p.s),1);
        assert.ok(p.i>=-plan.n && p.i<plan.n);
        const y=p.q*(plan.dach.tyl-plan.dach.przod);
        assert.ok(y>=-451 && y<=-402);
        obiegKorony21(plan,m+.03,r,q);
        const x=(q.s-p.s)*plan.skala, dy=(q.q-p.q)*(plan.dach.tyl-plan.dach.przod);
        blisko(Math.hypot(x,dy),.03,1e-6);
        blisko(Math.cos(p.kat)*x-Math.sin(p.kat)*dy,.03,1e-6);
      }
    }
  }
  assert.ok(ile>96 && ile<u.zespoly-36);
});

test('Pawilony stoją przy drogach z rezerwą na chodnik. Zieleńce i taras mają oddzielne miejsca montażowe',()=>{
  const ul=zajetosc(P.L,P.W), r=plan.drogi, d=plan.domy;
  let gora=0, parki=0;
  const pawilony=[0,0,0];
  for(let j=0;j<r.length;j+=12) {
    const dx=r[j+3]-r[j], dy=r[j+4]-r[j+1], dl=Math.hypot(dx,dy);
    assert.ok(dl>0);
    ul.dodaj(r[j+11],(r[j+1]+r[j+4])/2,dx/dl,dy/dl,dl/2,r[j+8]/2+1);
    const q=((r[j+1]+r[j+4])/(2*P.W)-.044)/.47;
    if (r[j+9]!==11 && q>=.058 && q<=.911) ++gora;
  }
  for (let j=0;j<d.length;j+=8) {
    const nr=d[j+3];
    if(nr===-1 && d[j+7]===4) ++parki;
    if(nr<300 || nr>302) continue;
    assert.ok(!ul.sprawdz(d[j],d[j+1],Math.cos(d[j+2]),Math.sin(d[j+2]),d[j+4]/2,d[j+5]/2),'zajęta jezdnia na '+d[j]);
    ++pawilony[nr-300];
  }
  assert.ok(pawilony.every(n=>n>260));
  assert.ok(parki>8000 && gora>14000);
  assert.ok(2*plan.n+plan.k+34+gora<0x80000);
});
