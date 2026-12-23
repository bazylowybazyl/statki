// Osoby na deptakach i w hali przesiadkowej. Wspólny lekki model,
// lokalne osie pod stopami. Faza kroku jest funkcją przebytej drogi.
import * as T from 'three/webgpu';
import { Fn, abs, attribute, clamp, cross, float, mix, positionGeometry,
  smoothstep, step, vec3, vec4 } from 'three/tsl';
import { partia21, ustawOsie21 } from './daneDzielnic21.js';
import { OSIE_MIASTA } from './materialMetropolii.js';
import { normalnaSciany, swiatloUlicy } from './swiatloUlicy.js';
import { pozycjaWzglOka } from '../slonce/cienCial.js';
import { pieszyNaPrzejsciu21 } from '../../game/ringStocznia/ruchUlic21.js';
import { wPorcie21 } from '../../game/ringStocznia/dzielnice21.js';

function sylwetka() {
  const pos=[], dane=[], idx=[];
  // Bryła o przekroju czworokątnym. Znak rozróżnia przeciwne kończyny.
  // Ostatni parametr określa przesunięcie wzdłuż i w górę przy kroku.
  function czesc(x,y,h,z,rx,ry,r,R,kolor,a=0,b=0,w=0) {
    const j=pos.length/3;
    for(let i=0;i<2;++i) {
      for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
        pos.push(x+u*(i?r:rx),y+v*(i?R:ry),i?z:h);
        dane.push(kolor,i?b:a,i?0:w,v*.15+u*.14);
      }
    }
    for(let i=0;i<4;i++) {
      const k=j+i,l=j+(i+1)%4;
      idx.push(k,l,l+4,k,l+4,k+4);
    }
    idx.push(j+4,j+5,j+6,j+4,j+6,j+7);
  }
  for(const s of [-1,1]) {
    const y=s*.114;
    czesc(.077,y,.021,.124,.138,.074,.11,.07,0,s*.269,s*.259,s*.153);
    czesc(.016,y,.104,.504,.077,.068,.084,.085,1,s*.259,s*.13,s*.123);
    czesc(.016,y,.499,.976,.083,.086,.117,.103,1,s*.13,0);
    czesc(-.006,s*.261,1.148,1.473,.071,.061,.099,.063,2,-s*.13,0);
    czesc(.057,s*.26,.91,1.171,.066,.059,.079,.062,2,-s*.254,-s*.13);
    czesc(.075,s*.26,.833,.952,.051,.056,.054,.056,3,-s*.283,-s*.254);
  }
  czesc(0,0,.853,1.416,.149,.209,.154,.236,2);
  czesc(.003,0,1.411,1.514,.157,.239,.094,.116,2);
  czesc(.045,0,1.49,1.757,.097,.083,.124,.111,3);
  czesc(.015,0,1.687,1.803,.134,.12,.087,.078,4);
  return new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(pos,3))
    .setAttribute('krokTN',new T.Float32BufferAttribute(dane,4)).setIndex(idx);
}
function tkanina(L,mapa) {
  const mat=new T.MeshBasicNodeMaterial();
  mat.name='Terra Nova / piesi w pasażu';
  const ulica=swiatloUlicy(L,mapa);
  const a=attribute('miejsceTN','vec4'), b=attribute('osTN','vec4'), c=attribute('pionTN','vec4');
  const k=attribute('krokTN','vec4');
  mat.positionNode=Fn(()=>{
    ulica.ustaw(a.xyz,c.xyz);
    const p=positionGeometry;
    const stopa=clamp(k.z.mul(c.w).mul(8),0,1).mul(abs(k.z)).mul(float(1).sub(abs(b.w)));
    const biodra=b.w.mul(b.w).oneMinus().mul(.035).mul(smoothstep(.15,.83,p.z));
    const r=vec3(p.x.add(b.w.mul(k.y)),p.y,p.z.add(stopa).add(biodra));
    const h=a.w.mul(.119).add(.937);
    return a.xyz.add(b.xyz.mul(r.x).add(cross(c.xyz,b.xyz).mul(r.y)).add(c.xyz.mul(r.z)).mul(h));
  })();
  mat.colorNode=Fn(()=>{
    const z=positionGeometry.z;
    const kolor=mix(vec3(.029,.058,.081),vec3(.641,.429,.227),step(.74,a.w));
    const plaszcz=mix(kolor,vec3(.394,.083,.032),step(.91,a.w));
    const nogi=mix(vec3(.013,.014,.017),vec3(.034,.043,.066),step(.5,k.x));
    const skora=mix(vec3(.119,.067,.039),vec3(.493,.304,.168),a.w);
    const glowa=mix(skora,vec3(.055,.029,.017),step(3.5,k.x));
    const albedo=mix(mix(nogi,plaszcz,step(1.5,k.x)),glowa,step(2.5,k.x));
    const obrys=k.w.add(.39).add(z.mul(.21));
    // `obrys` przyciemnia nogi i pachy, a dawniej był też całym światłem przechodnia, w dzień i w nocy.
    // Nocą dostaje większą stałą, bo na wąskich ulicach nie ma latarni, a sylwetka nie może być czarna na jasnym chodniku.
    const swiatlo=ulica.swiatlo({ Z:c.xyz, n:normalnaSciany(pozycjaWzglOka()), K:.72, odblask:.36*.105, h:z, nocna:1, lampy:{ dal:.15 } });
    return vec4(albedo.mul(mix(obrys,swiatlo.natezenie(swiatlo.dzien.mul(-.25).add(.38)).mul(obrys.div(.6)),swiatlo.gi).add(swiatlo.walka)),1);
  })();
  return mat;
}

export function piesi21(o,rama,L,mapa) {
  const piesi=partia21('Piesi',sylwetka(),tkanina(L,mapa),1250,OSIE_MIASTA,true);
  const cel={};
  // Osie chodników z r01-palmiarnia.py i r01-orbita.py.
  const ciagi=[
    [332.8,1.35,1,16.9],[340.2,1.35,-1,15.91],[327.8,1.57,-1,19.7],
    [310.6,14.5,1,12.42],[318.06,14.5,-1,15.77],[448.4,.41,-1,18.89],[406,.64,1,13.07],
    [162.3,51.5,1,12.47],[143.7,51.5,-1,15.32]
  ].map(([t,h,znak,od],i)=>{
    const ile=Math.round(o.obwod/od);
    return {t,h,znak,ile,krok:o.obwod/ile,v:znak*(1.16+i*.051),i};
  });
  function ruch(sOka,oko,czas,montaz,poza) {
    if(Math.abs(oko.z+419)>684) return;
    const dx=oko.x,dy=oko.y;
    rama.punkt(sOka,-350,.4,cel);
    if((cel.x-dx)**2+(cel.y-dy)**2>805**2) return;
    for(const {t,h,znak,ile,krok,v,i} of ciagi) {
      const offset=czas*v, srodek=Math.floor((sOka-offset)/krok);
      const n=Math.ceil(565/krok);
      for(let j=srodek-n;j<=srodek+n;++j) {
        const indeks=j-Math.floor(j/ile)*ile;
        const hash=Math.imul(indeks^(11791*(i+1)),0x2c1b3c6d)>>>0;
        const los=(hash&1023)/1024;
        const s=j*krok+offset+los*krok*.62;
        if(wPorcie21(o,s,0)) continue;
        const sek=Math.floor(s/o.krok), x=s-(sek+.5)*o.krok;
        const k=Math.min(3,Math.max(0,Math.floor((x/o.krok+.5)*4)));
        const ogrod=montaz.adres(sek,montaz.pola.ogrod+k);
        const skraj=i===5 || i===6;
        if(!montaz.obecny(skraj?montaz.adres(sek,montaz.pola.pasaz):ogrod)) continue;
        if(i===3 || i===4 || i>=7) {
          const peron=((ogrod>>2)%3===0 && k===1) || ((ogrod>>2)%5===0 && k===3);
          if(Math.abs(x-(k-1.5)*.25*o.krok)>(i>=7?(peron?167:0):peron?91:207)) continue;
        }
        const t0=i===6 ? 406+18*Math.cos(Math.PI*x/236.5)+6*Math.sin(3*Math.PI*x/473) : t;
        const ileOsob=1+((hash>>>12)%4===1?2:los<.41?1:0);
        for(let l=0;l<ileOsob;l++) {
          const y=t0+(l-1)*.92+.19*Math.sin(hash%90+czas*.34);
          rama.punkt(s+l*.57,-y,h,cel,znak<0?Math.PI:0);
          if((cel.x-dx)**2+(cel.y-dy)**2+(cel.z-oko.z)**2>553**2 || poza(cel,25)) continue;
          const faza=czas*v*4.68+los*6.28+l*2.7;
          ustawOsie21(piesi,cel,0,(los+.278*l)%1,Math.sin(faza),Math.cos(faza)*znak);
        }
      }
    }
  }
  return {piesi,ruch};
}

// Chodniki na płaszczyznach dróg. Cztery końce trójkątów bierzemy
// z tego samego bufora, który dostaje shader asfaltu. Na zakręcie
// przechodzień nie ścina łuku po cięciwie osi jezdni ani nie tonie w skosie.
export function piesiNaUlicach21(dane,ulice,piesi) {
  const {ciagi,drogi:r}=dane;
  const km=new Map();
  for(let pas=2;pas<8;pas++) {
    const trasa=ciagi[pas];
    for(let i=0;i<trasa.odcinki.length;i++) km.set(trasa.odcinki[i],trasa.km[i]);
  }
  // Zapamiętujemy tylko odcinki przecinające najbliższe otoczenie kamery.
  // DWA KOMPLETY list: przebudowa miasta idzie porcjami przez kilka klatek i pisze do kompletu BUDOWY, a ruch
  // co klatkę czyta komplet CZYNNY (stan ostatniej zatwierdzonej przebudowy) — `zatwierdz` zamienia je miejscami.
  // Przejścia trzymają własną kopię wiersza drogi: bufor ulic (`ulice.d`) jest w tym czasie zapisywany od nowa.
  const PRZEJSC=44;
  let brzegi=new Float32Array(2*2048*16), brzegiB=new Float32Array(2*2048*16);
  let uzyte=0, uzyteB=0;
  const cel={};
  let zebry=new Int32Array(3*PRZEJSC), zebryB=new Int32Array(3*PRZEJSC);
  let pasy=new Float32Array(16*PRZEJSC), pasyB=new Float32Array(16*PRZEJSC);
  let ilePrzejsc=0, ilePrzejscB=0;
  function odnow() { uzyteB=ilePrzejscB=0; }
  function zatwierdz() {
    let t=brzegi; brzegi=brzegiB; brzegiB=t; uzyte=uzyteB;
    t=zebry; zebry=zebryB; zebryB=t;
    t=pasy; pasy=pasyB; pasyB=t; ilePrzejsc=ilePrzejscB;
  }
  // Początek ramy przeszedł o (dx, dy) w trakcie przebudowy: komplet czynny jedzie razem z nim.
  function przesun(dx,dy) {
    for(let i=0;i<uzyte;i+=16) { brzegi[i]+=dx; brzegi[i+1]+=dy; }
    for(let k=0;k<ilePrzejsc;k+=3) {
      const i=16*(k/3);
      pasy[i]+=dx; pasy[i+1]+=dy; pasy[i+4]+=dx; pasy[i+5]+=dy;
    }
  }
  function dopisz(i,j) {
    const d=ulice.d, pas=r[j+9], znaki=r[j+10], w=r[j+8]/2;
    const maska=dane.swiatla.zebry[j/12];
    if(maska && ilePrzejscB<3*PRZEJSC) {
      const kopia=16*(ilePrzejscB/3);
      for(let l=0;l<16;l++) pasyB[kopia+l]=d[i+l];
      zebryB[ilePrzejscB++]=j/12; zebryB[ilePrzejscB++]=maska;
      zebryB[ilePrzejscB++]=pas===9 ? 1:0;
    }
    const dl=Math.hypot(r[j+3]-r[j],r[j+4]-r[j+1]);
    const a=znaki&8?w+1.5:0, b=znaki&16?w+1.5:0;
    if (dl<a+b+2 || w<11 || pas<2 || pas===8) return;
    const glowna=pas<8;
    const pocz=glowna?km.get(j):dane.ulice[j/3];
    const krok=glowna?ciagi[pas].dl/Math.round(ciagi[pas].dl/21.7):pas===9?25.7:32.3;
    const dx=d[i+4]-d[i],dy=d[i+5]-d[i+1],dz=d[i+6]-d[i+2];
    const bx=d[i+8]+d[i+12], by=d[i+9]+d[i+13], bz=d[i+10]+d[i+14];
    const nx=dy*bz-dz*by, ny=dz*bx-dx*bz, nz=dx*by-dy*bx;
    const l=1/Math.hypot(nx,ny,nz);
    for(let znak=-1;znak<=1;znak+=2) {
      const bok=-znak*.82;
      const x=d[i+0]+d[i+8]*bok,y=d[i+1]+d[i+9]*bok,z=d[i+2]+d[i+10]*bok;
      const ax=d[i+4]+d[i+12]*bok-x,ay=d[i+5]+d[i+13]*bok-y,az=d[i+6]+d[i+14]*bok-z;
      const h=znak/Math.hypot(ax,ay,az);
      const n=uzyteB, B=brzegiB;
      if(n+16>B.length) throw new RangeError('Chodniki przy kamerze');
      B[n]=x; B[n+1]=y; B[n+2]=z;
      B[n+3]=ax/dl; B[n+4]=ay/dl; B[n+5]=az/dl;
      B[n+6]=h*dl; B[n+7]=krok;
      B[n+8]=nx*l; B[n+9]=ny*l; B[n+10]=nz*l;
      B[n+11]=pocz;
      B[n+12]=a; B[n+13]=dl-b; B[n+14]=znak*(1.17+.034*pas);
      B[n+15]=pas;
      uzyteB+=16;
    }
  }
  function ruch(oko,czas,poza) {
    const d=brzegi;
    for(let i=0;i<uzyte;i+=16) {
      const krok=d[i+7], v=d[i+14], pas=d[i+15];
      const od=czas*v+(v>0?0:11.4)-d[i+11];
      const a=d[i+12],b=d[i+13];
      const nr0=Math.floor((a-od)/krok);
      const okres=pas<8?Math.round(ciagi[pas].dl/krok):0;
      for(let j=nr0;j<nr0+2+(b-a)/krok;j++) {
        const numer=okres?j-okres*Math.floor(j/okres):j;
        const hash=Math.imul(numer^(pas<<14),0x6bb9837b)>>>0;
        const sem=(hash&1023)/1024;
        const x=od+krok*(j+.53*sem);
        if(x<a || x>=b) continue;
        cel.x=d[i]+x*d[i+3]; cel.y=d[i+1]+x*d[i+4]; cel.z=d[i+2]+x*d[i+5];
        if((cel.x-oko.x)**2+(cel.y-oko.y)**2+(cel.z-oko.z)**2>330**2 || poza(cel,22)) continue;
        cel.ax=d[i+3]*d[i+6];cel.ay=d[i+4]*d[i+6];cel.az=d[i+5]*d[i+6];
        cel.nx=d[i+8];cel.ny=d[i+9];cel.nz=d[i+10];
        const faza=czas*Math.abs(v)*4.41+sem*6.28;
        ustawOsie21(piesi,cel,0,sem,Math.sin(faza),Math.cos(faza));
      }
    }
  }
  // Parametry wzięte z obu krawędzi tej samej siatki co oznakowanie.
  // Dzięki temu także na zagięciu miasta stopy pozostają na zebrze.
  const przechodzien={};
  function przejscia(oko,takt,poza) {
    const d=pasy;
    let n=0;
    for(let k=0;k<ilePrzejsc;k+=3) {
      // `i` — kopia wiersza drogi w `pasy`; `nrUlicy` — numer odcinka w planie (ziarno wyglądu przechodnia): miejsce w
      // buforze ulic zmienia się z przebudową miasta i ludzie przebieraliby się w biegu.
      const i=16*(k/3), nrUlicy=zebry[k], maska=zebry[k+1], bok=zebry[k+2]===1;
      const dx=d[i+4]-d[i],dy=d[i+5]-d[i+1],dz=d[i+6]-d[i+2];
      const dl=Math.hypot(dx,dy,dz);
      for(let str=0;str<=1;str++) {
        if(!(maska&(1<<str))) continue;
        for(let nr=0;nr<4;nr++) {
          const g=pieszyNaPrzejsciu21(przechodzien,takt,bok,nr);
          const f=str?1-g.m/dl:g.m/dl;
          const bx=d[i+8]*(1-f)+d[i+12]*f, by=d[i+9]*(1-f)+d[i+13]*f, bz=d[i+10]*(1-f)+d[i+14]*f;
          cel.x=d[i]+dx*f+bx*g.bok;
          cel.y=d[i+1]+dy*f+by*g.bok;
          cel.z=d[i+2]+dz*f+bz*g.bok;
          if((cel.x-oko.x)**2+(cel.y-oko.y)**2+(cel.z-oko.z)**2>330**2 || poza(cel,22))continue;
          const nx=dy*bz-dz*by, ny=dz*bx-dx*bz, nz=dx*by-dy*bx;
          const l=1/Math.hypot(nx,ny,nz);
          cel.nx=nx*l;cel.ny=ny*l;cel.nz=nz*l;
          const b=Math.cos(g.kat)/Math.hypot(bx,by,bz), a=Math.sin(g.kat)/dl;
          cel.ax=bx*b-dx*a;cel.ay=by*b-dy*a;cel.az=bz*b-dz*a;
          ustawOsie21(piesi,cel,0,(.37+nrUlicy*.017+nr*.613+str*.408)%1,Math.sin(g.faza)*g.krok,Math.cos(g.faza)*g.krok);
          n++;
        }
      }
    }
    return n;
  }
  return {odnow,dopisz,ruch,przejscia,zatwierdz,przesun};
}
