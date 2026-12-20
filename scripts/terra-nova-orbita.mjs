// Wypiek tylko przy zmianie urbanistyki. node scripts/terra-nova-orbita.mjs
// Ten sam planer, katalog i skala co w mieście na walcu. W grze odczytujemy
// rzut i listy działek, bez ponownego planowania dróg przy dolocie.
import { gzipSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { planTerraNova, zajetosc } from '../src/3d/haloRing/terraNova/plan.js';
import katalog from '../src/3d/haloRing/terraNova/katalog.json' with { type: 'json' };
import { PLAN_TN } from '../src/game/ringStocznia/dzielnice21.js';
import skala from '../src/3d/ringStocznia/skalaTN.json' with { type: 'json' };
const { L, W } = PLAN_TN;
const { abs, sin, cos, floor, round, max, min, atan2, hypot, PI } = Math;
const wrap = s => s - L * floor(s / L);
const delta = x => x - L * round(x / L);
const szum = i => {
  let a = Math.imul(i ^ (i >>> 16),0x7feb352d);
  a = Math.imul(a ^ (a >>> 15),0x846ca68b);
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
};
const sektory = [{name:'AURELIA',centerAngle:0,startAngle:0,span:0,type:'city'},
  {type:'landscape'}, {type:'port'}, {type:'agora'}];
const drogi = [], domy = [], parki = [], stacje = [], wieze = [], palace = [];
const teren = () => 6;
planTerraNova({ L,W,sektory,katalog,teren,wolne:(s,t,r) => t>=r && t<=W-r, emituj(o) {
  if (o.typ === 'dom') domy.push(o);
  else if (o.typ === 'droga') drogi.push(o);
  else if (o.typ === 'stacja') stacje.push(o);
  else parki.push(o);
}});


// Dodatkowe uliczki na przeciwnym brzegu magistrali. Drugi rozwinięty
// wycinek wypełnia tylko duże nieplanowane luki. Zostawiamy parki, ronda
// i wolne podejścia do węzłów, unikamy obrysu istniejących ulic.
const zajete = zajetosc(L,W);
function prostokat(indeks,o) {
  indeks.dodaj(o.s,o.t,cos(o.kat),sin(o.kat),o.dl/2+2,o.gl/2+2);
}
for (const o of domy) prostokat(zajete,o);
for (const o of stacje) prostokat(zajete,o);
for (const o of drogi) {
  const x = o.s2-o.s1, y = o.t2-o.t1, dl = hypot(x,y);
  zajete.dodaj(o.s,o.t,x/dl,y/dl,dl/2+.5,o.szer/2+4);
}
const boczne=[], luki=[];
const krokStrefy=144, kolumny=L/krokStrefy;
const siatka=new Uint16Array(kolumny*W/krokStrefy);
for (const o of domy) siatka[floor(o.s/krokStrefy)%kolumny+kolumny*floor(o.t/krokStrefy)]++;
function luka(s,t) {
  const x=floor(s/krokStrefy),y=floor(t/krokStrefy);
  let suma=0;
  for(let j=y-1;j<=y+1;++j) for(let i=x-1;i<=x+1;++i) {
    suma+=siatka[(i+kolumny)%kolumny+j*kolumny] ?? 0;
  }
  return suma<=9;
}
planTerraNova({L,W,sektory:[sektory[0]],katalog,teren,wolne:(s,t,r)=>t>=r&&t<=W-r,emituj(o) {
  if (o.typ!=='dom' && (o.typ!=='droga' || o.most)) return;
  o.s=wrap(5900-o.s); o.t=W-o.t;
  if (o.t<1200 || o.t>W-86 || !luka(o.s,o.t)) return;
  if (o.typ==='dom') {
    o.kat+=PI;
    if (!zajete.sprawdz(o.s,o.t,cos(o.kat),sin(o.kat),o.dl/2+4,o.gl/2+4)) {
      luki.push(o);
      prostokat(zajete,o);
    }
  } else {
    const ds=o.s2-o.s1,dt=o.t2-o.t1;
    o.s1=o.s+ds*.5; o.t1=o.t+dt*.5;
    o.s2=o.s-ds*.5; o.t2=o.t-dt*.5;
    o.a1+=PI; o.a2+=PI;
    if(o.klasa==='aleja') o.klasa='ulica';
    boczne.push(o);
  }
}});
// Odcinki dobierane z przeciwnej strony muszą też minąć zabudowę
// pierwszego planu. Łączniki mogą się spotkać z inną jezdnią.
domy.push(...luki);
const sciany=zajetosc(L,W);
for(const o of domy) prostokat(sciany,o);
for(const o of stacje) prostokat(sciany,o);
for(const o of boczne) {
  const x=o.s2-o.s1,y=o.t2-o.t1,dl=hypot(x,y);
  if(sciany.sprawdz(o.s,o.t,x/dl,y/dl,dl/2,o.szer/2)) continue;
  zajete.dodaj(o.s,o.t,x/dl,y/dl,dl/2+.5,o.szer/2+4);
  drogi.push(o);
}

// Place otwierają się w stronę kanału. Zachowujemy między nimi prześwity
// na daleką panoramę. Ulica dochodzi do atrium pod przeszkloną elewacją.
for (const [s,t,id] of [[1690,692,1],[4380,834,0],[7410,694,2],[12755,721,0],
  [19510,676,2],[22150,922,1],[24950,640,0],[27540,852,1],[32600,691,0]]) {
  palace.push({s,t,kat:0,dl:1800,gl:960,model:270+id,h:[445,554,686][id]});
}
const przyPalacu = (s,t,r) => t < 1690 && palace.some(p => abs(delta(s-p.s)) < 910+r && abs(t-p.t) < 497+r);
const ulice = zajetosc(L,W), wyrastanie = zajetosc(L,W);
let linia = -1, poprzedni;
for (const o of drogi) {
  const x = o.s2-o.s1, y = o.t2-o.t1, dl = hypot(x,y);
  o.kat = atan2(y,x);
  o.dl = dl;
  if (o.klasa !== 'lacznica') {
    if (!poprzedni || poprzedni.klasa !== o.klasa || abs(delta(poprzedni.s2-o.s1))+abs(poprzedni.t2-o.t1) > .05) linia++;
    poprzedni = o;
  }
  o.pas = o.klasa === 'lacznica' ? 8 : linia <= 7 ? linia : 9;
  ulice.dodaj(o.s,o.t,x/dl,y/dl,dl/2+.5,o.szer/2+2);
}
// Dominanty wybierają wolne wnętrza między ulicami. Planer pilnuje kolizji
// na skrzyżowaniach, rondach i po obu stronach szwu. Roślinność na obrysie.
for (const p of stacje) ulice.dodaj(p.s,p.t,cos(p.kat),sin(p.kat),48,18);
for (let i=0; i<drogi.length; ++i) {
  const o = drogi[i];
  if (o.most || o.dl<9 || o.t > W-500) continue;
  const tlo = .5*sin(o.s*PI*8/L - o.t*.00076) + .28*cos(o.t*.00216-o.s*PI*20/L)
    + .22*sin(o.s*PI*46/L+o.t*.0014);
  const ile = o.t<3860 ? .74 : .35;
  if (szum(i+746) > ile + tlo*.31) continue;
  const c = cos(o.kat), d = sin(o.kat);
  const znak = szum(i+932)<.5 ? -1 : 1;
  for (const z of [znak,-znak]) {
    const bok = z*(o.szer/2 + 95 + szum(i+2792)*79);
    const s = wrap(o.s-d*bok), t = o.t+c*bok;
    if (t<190 || t>W-680 || przyPalacu(s,t,168) || abs(t-3900)<165) continue;
    if (ulice.sprawdz(s,t,c,d,101,83) || wyrastanie.sprawdz(s,t,c,d,206,172)) continue;
    const id = floor(szum(i+41)*6);
    wieze.push({s,t,kat:o.kat+(z===1 ? 0 : PI),dl:192,gl:155,model:256+id,h:[569,243.6,407,665.5,282.45,464.45][id]});
    wyrastanie.dodaj(s,t,c,d,97,79);
    break;
  }
}

// Kliny między ulicami i podejścia od peronów. Rzut długiego założenia
// dzielimy w indeksie SAT na odcinki krótsze niż rozmiar kubełka.
const skwery=[];
function skwer(s,t,kat,i) {
  const c=cos(kat),d=sin(kat);
  if(t<235 || t>W-300 || t<300 && abs(d)>.29 || abs(t-3900)<235) return;
  if (ulice.sprawdz(s,t,c,d,212,105) || wyrastanie.sprawdz(s,t,c,d,213,106)) return;
  for (const p of palace) {
    const dx=abs(delta(p.s-s)), dy=abs(p.t-t);
    if(dx<916+210*abs(c)+103*abs(d) && dy<493+210*abs(d)+103*abs(c)) return;
  }
  skwery.push({s,t,kat,dl:420,gl:206,model:290+i,h:[75.51,50,127.81][i]});
  for(let a=-2;a<=2;a++) for(const b of [-1,1])
    wyrastanie.dodaj(wrap(s+84*a*c-52*b*d), t+84*a*d+52*b*c,c,d,43,53);
}
for (let i=0;i<89;++i) skwer(wrap((i+.24)*L/89),289+szum(i+19)*61,0,i%3);
for (let i=0;i<drogi.length;i+=7) {
  const o=drogi[i];
  const bok=(.5<szum(i)?1:-1)*(o.szer/2+135);
  skwer(wrap(o.s-bok*sin(o.kat)),o.t+bok*cos(o.kat),o.kat,floor(szum(i+756)*3));
}

// Narożniki przy ulicach. Najpierw węzły komunikacyjne i dworce,
// następnie lokale przy alejach oraz podrzędnych ulicach. Z frontu
// pawilonu (+Y) zawsze pozostaje kilka metrów dojścia do chodnika.
const pawilony=[];
function pawilon(i,o,znak) {
  const c=cos(o.kat),d=sin(o.kat);
  const x=znak*(o.szer*.5+39+17*szum(i+2018));
  const s=wrap(o.s-x*d), t=o.t+x*c;
  if(t<255 || t>W-86 || abs(t-3900)<85 || przyPalacu(s,t,69)) return;
  if (ulice.sprawdz(s,t,c,d,57,33) || wyrastanie.sprawdz(s,t,c,d,92,62)) return;
  const typ=floor(szum(i+2471)*3);
  pawilony.push({s,t,kat:o.kat+(znak===1?0:PI),dl:108,gl:62,model:300+typ,h:[32.82,17.84,26.23][typ]});
  wyrastanie.dodaj(s,t,c,d,56,33);
}
for (const [i,o] of drogi.entries()) {
  if(o.pas===8 || o.klasa==='nabrzeze' || o.klasa==='dojazd' || o.dl<32) continue;
  const centrum=.5+.3*cos(o.t*.002+o.s*PI*8/L)-.2*sin(o.s*PI*14/L);
  const ile=o.pas<2?.83:o.pas<8?.23:o.klasa==='aleja'?.17:.052;
  if(szum(i+299)>ile*(.64+.73*centrum)) continue;
  const znak=szum(i+351)<.5 ? -1:1;
  pawilon(i,o,znak);
  if(o.pas<=7) pawilon(i+20373,o,-znak);
}

function wolne(o) {
  return o.t>172+hypot(o.gl,o.dl)*.5 && !przyPalacu(o.s,o.t,hypot(o.gl,o.dl)*.5) &&
    !wyrastanie.sprawdz(o.s,o.t,cos(o.kat),sin(o.kat),o.dl/2+1,o.gl/2+1);
}
const dom = domy.filter(wolne);
const zielen = parki.filter(o=>wolne(o) && (o.typ==='plac' || !zajete.sprawdz(o.s,o.t,cos(o.kat),sin(o.kat),o.dl/2,o.gl/2)));
// Osobne zagajniki przy ulicach. Do indeksu trafia obrys dostępnej
// trawy, a nie pojedyncza korona rozciągnięta na całą szerokość skweru.
const szpalery=[], przyUlicy=[];
const zielony = zajetosc(L,W);
for(const o of zielen) prostokat(zielony,o);
for(let i=0;i<drogi.length;i++) {
  const o=drogi[i];
  if(o.most || o.klasa==='nabrzeze' || o.dl<27 || o.h1>9.6 || o.h2>9.6) continue;
  const dl=min(o.dl-12,54);
  const c=cos(o.kat), d=sin(o.kat);
  const od=o.szer*.5+12;
  if (o.szer>=24 && o.dl>44 && o.h1<8.4 && o.h2<8.4 && (szum(i+420)<(o.drzewa ? .5 : .16))) {
    const skraj=o.szer*.444;
    for(let k=-1;k<=1;k+=2) {
      const s=wrap(o.s-k*d*skraj),t=o.t+k*c*skraj;
      const dl=min(67,o.dl-(o.skrzyzowanie1||o.skrzyzowanie2?41:22));
      if(dl<18 || t>W-45 || !wolne({s,t,kat:o.kat,dl,gl:4})) continue;
      przyUlicy.push({s,t,dl,gl:4.7,kat:o.kat,typ:'chodnik'});
    }
  }
  for(let k=-1;k<=1;k+=2) {
    if(szum((i+1477)*2+k)>(o.drzewa ? .79 : .32)) continue;
    const s=wrap(o.s-k*d*od), t=o.t+k*c*od;
    if(t<W-54 && wolne({s,t,kat:o.kat,dl,gl:12}) &&
        !zajete.sprawdz(s,t,c,d,dl*.5,5) && !zielony.sprawdz(s,t,c,d,dl*.5,6)) {
      zielony.dodaj(s,t,c,d,dl*.5,7);
      szpalery.push({s,t,dl,gl:10.4,kat:o.kat,typ:'alejka'});
    }
  }
}
// Ogrody przy węzłach. Przyziemie estakady ma wolne miejsce obok słupa,
// na jezdniach pod estakadą pozostawiamy nieprzerwany przejazd.
// Przejście piesze biegnie zawsze po stronie ulicy (+Y w modelu).
const kliny=[];
const obrys=zajetosc(L,W);
const parcele=[...dom,...stacje,...zielen];
for (const o of parcele) prostokat(obrys,o);
for (const o of przyUlicy) prostokat(obrys,o);
for (const o of szpalery) prostokat(obrys,o);
for (const o of drogi) {
  const c=cos(o.kat),d=sin(o.kat);
  if (!o.most || min(o.h1,o.h2)<20 || o.klasa==='lacznica') {
    obrys.dodaj(o.s,o.t,c,d,o.dl*.5+3,o.szer*.5+2.7);
  } else if(o.filar) obrys.dodaj(o.s,o.t,c,d,6,9);
}
// Trzy grupy obiektów na tych samych współrzędnych szwu.
// Najpierw wejścia na stacje i obwodnice. Pozostałe place dostają
// pawilony i drzewa tylko za granicą pełnego obrysu budynków.
function wolnaDzialka(s,t,c,d,a,b,z) {
  const m=abs(d)*a+abs(c)*b;
  if (t-m<185 || t+m>W-86 || abs(t-3900)<m+6 || przyPalacu(s,t,a+b)) return false;
  return !z.sprawdz(s,t,c,d,a,b) && !wyrastanie.sprawdz(s,t,c,d,a,b);
}
function klin(o,strona,przesun) {
  const k=o.kat,c=cos(k),d=sin(k);
  const x=strona*(o.szer*.5+przesun);
  const s=wrap(o.s-x*d),t=o.t+x*c;
  // Wypełnienie wolnej działki od największej możliwej grupy roślin.
  for(const [a,b] of [[43,22],[27,14],[18,10],[14,6]]) {
    if(!wolnaDzialka(s,t,c,d,a,b,obrys)) continue;
    obrys.dodaj(s,t,c,d,a+1,b+1);
    kliny.push({s,t,kat:k,dl:2*a,gl:2*b,typ:'zagajnik'});
    return;
  }
}
for(const [i,o] of drogi.entries()) {
  const trasa=o.pas<=8;
  if(!trasa && o.klasa!=='aleja') continue;
  if (o.pas===8 && (i%2 || o.h1<o.h2-5)) continue;
  for(let z=-1;z<=1;z+=2) {
    if(o.pas>8 && szum(3*i+133+z)>.56) continue;
    klin(o,z,o.most ? 17+szum(i*9+z)*11 : 29+szum(9*i+z)*13);
    if(o.pas<=1) klin(o,z,67+szum(i*2+z)*15);
  }
}

// Większe przestrzenie między bocznymi ulicami, przy szczególnie
// szerokich węzłach oraz w głębi dzielnicy. Wielkość i ułożenie
// zieleńca mierzymy względem najbliższej jezdni.
for(const [i,o] of drogi.entries()) {
  if(o.klasa==='nabrzeze' || o.dl<21) continue;
  const v=szum(15741+i*2);
  if(o.pas>8 && v>(o.klasa==='dojazd'?.18:.61)) continue;
  const strona=szum(i+935)<.5?-1:1;
  klin(o,strona,o.szer>19 ? 49+szum(i+861)*68 : 31+szum(i+861)*26);
  if(o.pas<=1 || o.klasa==='aleja') klin(o,-strona,89+szum(i+132)*71);
}
const m = [];
const mieszkania=[81.97,122.79,106.99,115.7,203.5,169];
let nowePierzeje=0;
for (const o of dom) {
  const los=szum(round(o.s*7+o.t*27));
  const duzy=o.dl>=65 && o.gl>=50 && los<.86;
  if (duzy) {
    const j=floor(szum(round(o.t*23-o.s*7))*6);
    o.wys=mieszkania[j];
    m.push([o.s,o.t,o.kat,280+j,o.dl,o.gl,o.wys,0]);
    ++nowePierzeje;
  } else {
    const h=katalog[o.model].h;
    m.push([o.s,o.t,o.kat,o.model,o.dl,o.gl,h,o.strefa==='handel' || o.strefa==='centrum' ? 1:0]);
  }
}
for (const o of [...wieze,...palace,...skwery,...pawilony]) m.push([o.s,o.t,o.kat,o.model,o.dl,o.gl,o.h,0]);
for (const o of stacje) m.push([o.s,o.t,o.kat,-2,o.dl,o.gl,o.h-6,0]);
for (const o of [...zielen,...kliny,...szpalery,...przyUlicy]) if(o.typ!=='plac') {
  const h=skala.drzewoMin+szum(round(o.t*51-o.s*11))*(skala.drzewoMax-skala.drzewoMin);
  m.push([o.s,o.t,o.kat,-1,o.dl,o.gl,o.typ==='zagajnik'?9+h*.216:h,o.typ==='zagajnik'?4:o.typ==='chodnik'?3:o.typ==='alejka'?2:o.typ==='park'?1:0]);
}
m.sort((a,b)=>a[0]-b[0]);
const bryly = new Float32Array(m.length*8);
for (let i=0; i<m.length; ++i) bryly.set(m[i],8*i);

// Współrzędne załamań estakad są z jednego źródła z taborem.
// Zachowujemy też główne aleje, po których jadą miejskie pojazdy.
const linie = drogi.filter(o => o.klasa!=='nabrzeze' || o.most);
const jezdnie = new Float32Array(linie.length*12);
for (const [i,o] of linie.entries()) {
  jezdnie.set([o.s1,o.t1,o.h1-6,o.s2,o.t2,o.h2-6,o.a1,o.a2,o.szer,(o.pas===9 && o.klasa==='dojazd' ? 11 : o.pas===9 && o.klasa==='ulica' ? 10 : o.pas),
    (o.most?1:0)|(o.filar?2:0)|(o.zeroBariery?4:0)|(o.skrzyzowanie1?8:0)|(o.skrzyzowanie2?16:0),o.s],12*i);
}
for (let j=0; j<8; ++j) {
  const ciag = linie.filter(o=>o.pas===j);
  let ds = 0;
  for (let k=0;k<ciag.length;++k) {
    const a=ciag[k], b=ciag[(k+1)%ciag.length];
    if (abs(delta(a.s2-b.s1))+abs(a.t2-b.t1)>.05) throw new Error('Nieciągła arteria '+j);
    ds += a.s2-a.s1;
  }
  if (abs(ds-L)>.05) throw new Error('Brak obwodu '+j+' / '+ds);
}
console.log('TN', {kliny:kliny.length,pawilony:pawilony.length,domy:dom.length, dzialki:m.length, parki:zielen.length, szpalery:szpalery.length, chodniki:przyUlicy.length, nowePierzeje, skwery:skwery.length, perony:stacje.length, wieze:wieze.length, palace:palace.length, odcinki:drogi.length, arterie:linie.length});

// Rzut dzielnicy ma cztery niezależne kanały. Zachowujemy pasy światła,
// korony drzew i relief dachów przy przejściu od brył do odległej panoramy.
// 9 m na teksel, na bliskim planie dochodzą rzeczywiste szyby i jezdnie.
const X=4096, Y=2048, krok=L/X;
const mapa=new Uint8Array(X*Y*4);
for (let j=0;j<Y;j++) for (let i=0;i<X;i++) {
  const k=4*(i+j*X);
  const a = i * 2*PI/X;
  const z = .5*sin(a*37+.034*j)+.32*sin(a*18-.017*j)+.22*cos(a*71+.051*j);
  const las = z>.57 || (z>.42 && (j<265 || j>Y-110));
  mapa[k] = las ? 17 : z<-.42 ? 41:29;
  mapa[k+1] = las ? 157 : z>.2 ? 71 : 13;
  mapa[k+2] = z<-.3 ? 5 : 2;
}

function maluj(s,t,kat,dx,dy,margines,rysuj) {
  const c=cos(kat), d=sin(kat);
  const hx=abs(c)*dx+abs(d)*dy+margines, hy=abs(d)*dx+abs(c)*dy+margines;
  const i0=floor((s-hx)/krok),i1=floor((s+hx)/krok);
  const j0=max(0,floor((t-hy)/krok)),j1=min(Y-1,floor((t+hy)/krok));
  for (let j=j0; j<=j1; ++j) {
    const y = (j+.5)*krok-t;
    for (let i=i0;i<=i1;++i) {
      const x=(i+.5)*krok-s;
      const u=abs(c*x+d*y), v=abs(c*y-d*x);
      const q = max(u-dx,v-dy);
      if (q<margines) rysuj(4*((i & (X-1))+X*j),q,u,v);
    }
  }
}

for (const o of [...zielen,...kliny,...szpalery]) {
  const plac=o.typ==='plac';
  maluj(o.s,o.t,o.kat,o.dl*.55,o.gl*.55,4,(k,q,u,v)=>{
    // Środek korony jest wyższy od obrzeża, dzięki temu odległy park
    // zachowuje obły obrys po wyłączeniu drzew z pierwszego planu.
    if(!plac && (u/(o.dl*.56))**2+(v/(o.gl*.56))**2>1.17) return;
    const alejka=plac || (o.typ==='park' && (u<3 || v<3));
    mapa[k]=alejka ? 75:11; mapa[k+1]=alejka ? 8:215;
    mapa[k+2]=alejka ? 17:q>-4?5:0;
    mapa[k+3]=alejka ? 0 : q>-6 ? 9:19;
  });
}
for (const o of drogi) {
  const w=o.szer/2, glowna=o.pas<8 || o.klasa==='aleja';
  maluj(o.s,o.t,o.kat,o.dl/2+4,w,glowna?8:4,(k,q,u,v)=>{
    if (q < 0) {
      const linia=glowna && (v<2 || v>w-3);
      mapa[k]=linia?38:glowna?8:11;
      mapa[k+1]=0;
      mapa[k+2]=linia ? 62 : glowna ? 17 : 8;
      mapa[k+3]=0;
    } else {
      mapa[k]=max(mapa[k],glowna?48:32);
      mapa[k+2]=max(mapa[k+2],glowna?55:15);
    }
  });
}
for (const o of [...dom,...wieze,...palace,...skwery,...pawilony]) {
  const h=o.model>=256?o.h:(o.wys ?? katalog[o.model].h);
  const cieple=szum(round(o.s+171*o.t)), dx=o.dl/2, dy=o.gl/2;
  const dach=cieple<.12?23:cieple<.5?38:cieple<.8?47:69;
  const park=o.model>=290;
  const x=o.model>=256?dx*.91:dx, y=o.model>=256?dy*.81:dy;
  const wys=v=>min(255,round(v<120 ? 1.5*v : 180+(v-120)/7.6));
  const obrzeze=o.model>=256 && o.model<300 ? 43:13;
  maluj(o.s,o.t,o.kat,x,y,obrzeze,(k,q,u,v)=>{
    const r=park ? min(73,y*.75) : min(x,y)*(o.model>=256?.57:.19);
    const ex=max(0,u-x+r),ey=max(0,v-y+r);
    if((ex||ey) && q<0)q=hypot(ex,ey)-r;
    if (q>0) {
      if (mapa[k+3]<12 && mapa[k+2]<30) mapa[k]=q<3 ? 17 : max(mapa[k],q<9 ? 49:29);
      return;
    }
    const brzeg=q>-7, rdzen=u<x*.57 && v<y*.54;
    mapa[k]=brzeg?dach:rdzen?16:dach*.7;
    mapa[k+1]=park?147:cieple<.12 && rdzen?111:0;
    mapa[k+2]=brzeg ? h>60?43:19 : rdzen?2:6;
    mapa[k+3]=wys(h);
  });
}
const drogiDachu=linie.filter(o=>{
  const q=(o.t/W-.044)/.47;
  return o.klasa!=='dojazd' && q>=.058 && q<=.911;
}).length;
console.log('adresy',m.length*2+linie.length+34+drogiDachu,drogiDachu);
if(m.length*2+linie.length+34+drogiDachu>0x80000) throw new RangeError('Zbyt wiele adresów montażowych na okres');
const naglowek=new Uint32Array([0x544e3205,X,Y,m.length,linie.length,L,W,katalog.length]);
const bajty=Buffer.concat([naglowek,bryly,jezdnie,mapa].map(b=>Buffer.from(b.buffer)));
const plik=gzipSync(bajty,{level:6});
writeFileSync(process.argv[2] || new URL('../assets/terra-nova/miasto-21.bin',import.meta.url),plik);
console.log('TN',plik.byteLength,'bajtów po spakowaniu');
