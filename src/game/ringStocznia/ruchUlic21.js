// Kilometraż bocznych ulic i rozmieszczenie świetlików na wewnętrznej
// kolei. Plan liczy się raz, bez zależności od kamery i klatek renderera.
import { PLAN_TN } from './dzielnice21.js';

const modulo = x => x-PLAN_TN.L*Math.round(x/PLAN_TN.L);

// Jeden wiersz odpowiada jednemu odcinkowi planu. Początek w metrach,
// długość, rozstaw pojazdów i prędkość. Przecięcie ulicy w węźle nie
// wpływa na fazę, także gdy przechodzi on przez szew dzielnicy.
export function planUlic21(r) {
  const plan = new Float32Array(r.length/3);
  let baza = 0, krok = 0, v = 0;
  for (let j=0; j<r.length; j+=12) {
    const pas = r[j+9];
    if (pas<8) continue;
    if (!j || pas!==r[j-3] || Math.abs(modulo(r[j]-r[j-9]))>.01 ||
        Math.abs(r[j+1]-r[j-8])>.01 || Math.abs(r[j+2]-r[j-7])>.05) {
      const z = Math.imul((j/12)^0x9e3779b9,0x6bb9837b)>>>0;
      krok = (pas===8?122:pas===9?137:pas===10?199:318)+(z&63);
      v = (pas===8?22:pas===9?14:pas===10?10:6)+((z>>>6)&31)*.133;
      baza = (z>>>11)%krok;
    }
    const l = Math.hypot(r[j+3]-r[j],r[j+4]-r[j+1]);
    const i = j/3;
    plan[i] = baza;
    plan[i+1] = l;
    plan[i+2] = krok;
    plan[i+3] = v;
    baza += l;
  }
  return plan;
}

export function rozkladKolei21(domy,r,tor) {
  const perony=[], tunele=new Uint8Array(r.length/12), podstawa=new Uint8Array(r.length/12);
  for (let i=0;i<domy.length;i+=8) {
    if (domy[i+3]!==-2) continue;
    let wybrany = -1, od = Infinity;
    for (let nr=0;nr<tor.odcinki.length;++nr) {
      const j = tor.odcinki[nr];
      const d = modulo(r[j+11]-domy[i])**2 + ((r[j+1]+r[j+4])*.5-domy[i+1])**2;
      if (d<od) { od=d; wybrany=nr; }
    }
    if (wybrany<0 || od>.1) throw new RangeError('Przystanek poza szlakiem');
    perony.push({ i, nr:wybrany, km:(tor.km[wybrany]+tor.km[wybrany+1])*.5 });
  }
  perony.sort((a,b)=>a.km-b.km);
  // Czasy między stacjami wynikają z ich rozstawu. Na krótkim
  // odcinku maglev może od razu przejść z rozpędzania do hamowania.
  const a=1.84, postoj=9.5, vMax=54;
  let okres=0;
  for(let i=0;i<perony.length;++i) {
    const p=perony[i], q=perony[(i+1)%perony.length];
    const dl=q.km-p.km+(i+1===perony.length?tor.dl:0);
    const v=Math.min(vMax,Math.sqrt(dl*a));
    p.dl=dl;
    p.czas=okres;
    p.v=v;
    p.rozbieg=v/a;
    p.jazda=dl/v+p.rozbieg;
    okres+=postoj+p.jazda;
  }
  // Zachowujemy odkryte perspektywy na pociąg, zdecydowanie dłuższe
  // zadaszenia dostają odcinki między stacjami w gęstych kwartałach.
  const dlugosci=[565,1010,318,779];
  for (let i=0;i<tor.odcinki.length;++i) {
    const j=tor.odcinki[i], km=(tor.km[i]+tor.km[i+1])*.5;
    let zaznaczony=false;
    for (let a=0;a<perony.length;a++) {
      let m=km-perony[a].km;
      m-=tor.dl*Math.round(m/tor.dl);
      if (Math.abs(m)<64) {
        podstawa[j/12]=1;
        zaznaczony=false;
        break;
      }
      if (m>0 && m<dlugosci[a%4]) zaznaczony=true;
    }
    if (zaznaczony) tunele[j/12]=1;
  }
  return {perony,tunele,podstawa,okres,postoj,a,dl:tor.dl};
}

// Rozkład dla pełnej pętli. Czas liczony od początku postoju na
// pierwszej stacji. Spójność dla ujemnych czasów pozwala ustawić
// początkową fazę kilku składów bez integrowania symulacji na CPU.
export function kmEkspresu21(kolej, czas) {
  const {perony,okres,postoj,a,dl}=kolej;
  const t=czas-okres*Math.floor(czas/okres);
  let i=perony.length-1;
  while (i>0 && perony[i].czas>t) --i;
  const p=perony[i], x=t-p.czas-postoj;
  const hamowanie=p.jazda-x;
  const m=p.km+(x<=0?0:x<p.rozbieg?.5*a*x*x:
    hamowanie<p.rozbieg?p.dl-.5*a*hamowanie*hamowanie:p.v*(x-.5*p.rozbieg));
  return m>=dl?m-dl:m;
}

// Próba punktu szyny w metrach, także przy przejeździe przez początek
// planu. Końce długiego składu próbkujemy osobno, po dwóch stronach
// środka. Pozwala to skręcić przejścia między wagonami w materiale.
export function numerKm(km,x) {
  let i=0,j=km.length-1;
  while (j>i+1) {
    const k=(i+j)>>>1;
    if (km[k]>x) j=k;
    else i=k;
  }
  return i;
}

export function punktSzyny21(trasa,r,km,u,sOdniesienia,wynik) {
  const m=km-trasa.dl*Math.floor(km/trasa.dl);
  const a=numerKm(trasa.km,m), j=trasa.odcinki[a];
  const f=(m-trasa.km[a])/(trasa.km[a+1]-trasa.km[a]);
  const s=(r[j]+(r[j+3]-r[j])*f)*u.skala;
  wynik.s=s+u.okres*Math.round((sOdniesienia-s)/u.okres);
  wynik.t=r[j+1]+(r[j+4]-r[j+1])*f;
  wynik.h=r[j+2]+(r[j+5]-r[j+2])*f+.16;
  return wynik;
}

// Współczynniki odchylenia toru od osi X środkowego wagonu.
// Pion i poprzeczną liczymy w jego układzie, także na pionowej skarpie.
export function lukPociagu21(a,q,b,d,i) {
  const x=q.ny*q.az-q.nz*q.ay, y=q.nz*q.ax-q.nx*q.az, z=q.nx*q.ay-q.ny*q.ax;
  const dx=(b.x-a.x)*.5, dy=(b.y-a.y)*.5, dz=(b.z-a.z)*.5;
  const ex=(b.x+a.x)*.5-q.x, ey=(b.y+a.y)*.5-q.y, ez=(b.z+a.z)*.5-q.z;
  d[i]=dx*x+dy*y+dz*z; d[i+1]=dx*q.nx+dy*q.ny+dz*q.nz;
  d[i+2]=ex*x+ey*y+ez*z; d[i+3]=ex*q.nx+ey*q.ny+ez*q.nz;
}

// Dwa kierunki ruchu spotykają się na poziomie jezdni. Wypiek zawiera
// odrębne punkty obu osi (zaokrąglenie na łukach dochodzi do 35 cm).
// Węzły liczymy z geometrii raz, również w części miasta na pionowej ścianie.
export const FAZA_21=Object.freeze({okres:32, zielone:12.5, zolte:2, linia:40, odstep:15});
const mod=(a,n)=>a-Math.floor(a/n)*n;

export function stanSwiatel21(t,poprzeczna=false) {
  const f=FAZA_21;
  const s=mod(t-(poprzeczna?f.okres*.5:0),f.okres);
  return s<f.zielone ? 2 : s<f.zielone+f.zolte ? 1 : 0;
}

export function planSwiatel21(r,ciagi,ulice) {
  const glowne=ciagi.map(()=>[]),aleje=[],wezly=[],slupy=[];
  const wybrane=new Uint8Array(r.length/12);
  const bok=new Map(), wygas=new Uint8Array(r.length/12), zebry=new Uint8Array(r.length/12);
  const arteria=j=>r[j+8]===42 && (r[j+10]&9)===8;
  const pole=(x,y)=>(x>>2)*8192+(y>>2);
  let trasa;
  for(let j=0;j<r.length;j+=12) {
    if(r[j+9]!==9 || r[j+8]!==42) continue;
    const i=j/3;
    if(!trasa || trasa.koniec!==j || Math.abs(ulice[i]-ulice[i-4]-ulice[i-3])>.03) {
      trasa={odcinki:[],km:[0],dl:0,wezly:[],smin:Infinity,smax:-Infinity};
      aleje.push(trasa);
    }
    trasa.smin=Math.min(trasa.smin,r[j],r[j+3]);
    trasa.smax=Math.max(trasa.smax,r[j],r[j+3]);
    trasa.koniec=j+12;
    if(arteria(j)) bok.set(pole(r[j],r[j+1]),{j,trasa,m:trasa.dl});
    trasa.odcinki.push(j);
    trasa.dl+=ulice[i+1];
    trasa.km.push(trasa.dl);
  }
  function para(t,m,poprzeczna,inna) {
    // Po jednej bramownicy na obu dojazdach, odliczone po kilometrażu
    // od środka skrzyżowania. Czasem wcześniejsza łata ma tylko 3 m.
    for(const znak of [-1,1]) {
      const km=mod(m-znak*38,t.dl), i=numerKm(t.km,km), j=t.odcinki[i];
      const f=(km-t.km[i])/(t.km[i+1]-t.km[i]);
      const ds=r[j+3]-r[j],dt=r[j+4]-r[j+1], bok=znak*19.68/Math.hypot(ds,dt);
      const s=r[j]+ds*f-bok*dt, y=r[j+1]+dt*f+bok*ds;
      slupy.push({j,s,t:y,h:r[j+2]+(r[j+5]-r[j+2])*f+(poprzeczna?.36:.45),
        kat:Math.atan2(dt,ds)+(znak<0?Math.PI:0),poprzeczna});
      wygas[j/12]=1;
      // Najbardziej skośne zbiegi zostawiamy bez przechodniów. Sprawdzamy
      // obie strony zebry z zapasem na szerokość jadącego obok autobusu.
      const k=numerKm(t.km,mod(m-znak*.5,t.dl));
      const b=t.odcinki[k], L=t.km[k+1]-t.km[k];
      const koniec=znak>0;
      if(L>27.4 && (r[b+10]&(koniec?16:8))) {
        const u=(r[b+3]-r[b])/L, v=(r[b+4]-r[b+1])/L;
        const x=r[b+(koniec?3:0)]-znak*23.4*u-r[inna];
        const z=r[b+(koniec?4:1)]-znak*23.4*v-r[inna+1];
        const dx=r[inna+3]-r[inna],dy=r[inna+4]-r[inna+1];
        const odleglosc=(Math.abs(dx*z-dy*x)-19.5*Math.abs(dx*u+dy*v))/Math.hypot(dx,dy);
        if(odleglosc>(poprzeczna?14.2:10.9)) zebry[b/12]|=koniec?2:1;
      }
      // Nie stawiamy zwykłej latarni na zebrze ani tuż obok semafora.
      for(let l=Math.max(0,i-5);l<Math.min(t.odcinki.length,i+6);l++)
        if(Math.abs((t.km[l]+t.km[l+1])*.5-m)<53) wygas[t.odcinki[l]/12]=1;
    }
  }
  for(let nr=3;nr<=6;nr++) {
    const t=ciagi[nr];
    for(let i=0;i<t.odcinki.length;i++) {
      const j=t.odcinki[i];
      if(!arteria(j))continue;
      let traf;
      const klucz=pole(r[j],r[j+1]);
      for(let dx=-1;dx<=1 && !traf;dx++) for(let dy=-1;dy<=1;dy++) {
        const k=bok.get(klucz+8192*dx+dy);
        if(k && Math.abs(r[j+2]-r[k.j+2])<.1 &&
          Math.hypot(r[j]-r[k.j],r[j+1]-r[k.j+1])<.6) { traf=k; break; }
      }
      if(!traf)continue;
      const m=t.km[i];
      glowne[nr].push(m);
      traf.trasa.wezly.push(traf.m);
      wezly.push({j,k:traf.j,nr,m,aleja:traf.trasa,bok:traf.m});
      para(t,m,false,traf.j);
      para(traf.trasa,traf.m,true,j);
    }
  }
  const boczne=aleje.filter(t=>t.wezly.length>0);
  for(const t of boczne) {
    t.wezly.sort((a,b)=>a-b);
    for(const j of t.odcinki)wybrane[j/12]=1;
  }
  return {glowne,boczne,wybrane,wezly,slupy,wygas,zebry};
}

// Ulicę o szerokości 42 m pieszy pokonuje na dwa zielone światła.
// W każdym z czterech torów idzie jedna osoba. Po drugiej stronie
// zawraca na chodniku i nie znika podczas zmiany fazy w centrum.
export function pieszyNaPrzejsciu21(p,t,poprzeczna,nr) {
  const T=FAZA_21.okres;
  const s=mod(t-(poprzeczna?0:T*.5)+nr*T,T*4);
  const odcinek=Math.floor(s/T), dt=s-odcinek*T;
  const znak=odcinek<2?1:-1;
  const u=Math.min(1,Math.max(0,(dt-.58-nr*.36)/12.92));
  const obr=(odcinek&1)?Math.min(1,Math.max(0,(dt-23)/2)):0;
  p.bok=znak*((odcinek&1)+u-1)*.903;
  p.m=23.96+nr*.806;
  p.kat=Math.PI*(obr*obr*(3-2*obr)+odcinek*.5-(odcinek&1)*.5);
  p.krok=Math.min(1,u*19,(1-u)*19);
  p.faza=u*83.7+nr*.944;
  return p;
}

// Między dwoma postojami dobieramy czas przejazdu do całkowitej
// liczby cykli. Auta osiągają docelową prędkość po ruszeniu i hamują
// przed następnym przejściem. Brak krokowej symulacji całej metropolii.
export function falaAut21(trasa,wezly,v,poprzeczna=false) {
  const f=FAZA_21, cykle=[], znak=Math.sign(v);
  const grupa=Math.abs(v)>17?4:3;
  const rozbieg=4.5;
  for(let l=0;l<wezly.length;l++) {
    const i=mod(l*znak,wezly.length);
    const start=wezly[i], koniec=wezly[mod(i+znak,wezly.length)];
    const d=mod(znak*(koniec-start),trasa.dl)||trasa.dl;
    const n=Math.max(1,Math.round((d/Math.abs(v)+rozbieg+6)/f.okres));
    const czas=n*f.okres-6, predkosc=d/(czas-rozbieg);
    for(let j=0;j<n;j++) cykle.push({start,d,czas,predkosc,t:j*f.okres});
  }
  const faza=poprzeczna?f.okres*.5:grupa===3?.43:0;
  // Kilometry, na których może stać grupa w danym cyklu (`kmFali21` przed zawinięciem): pętla ruchu pomija nimi grupy poza kadrem.
  const zakres=new Float64Array(2*cykle.length), ogon=f.linia+f.odstep*(grupa-1);
  cykle.forEach(({start,d},i)=>{ zakres[2*i]=znak>0?start-ogon:start-d+f.linia; zakres[2*i+1]=znak>0?start+d-f.linia:start+ogon; });
  return {dl:trasa.dl,cykle,grupa,znak,faza,rozbieg,zakres,n:cykle.length*grupa};
}

export function kmFali21(p,j,czas) {
  const f=FAZA_21, r=p.rozbieg;
  const g=Math.floor(j/p.grupa), k=j-g*p.grupa;
  const t=czas-p.faza-k, n=Math.floor(t/f.okres);
  const a=p.cykle[mod(g+n,p.cykle.length)];
  const dt=a.t+t-n*f.okres;
  let m;
  if(dt>=a.czas) m=a.d;
  else if(dt<r) m=a.predkosc*.5*dt*dt/r;
  else if(dt>a.czas-r) m=a.d-a.predkosc*.5*(a.czas-dt)**2/r;
  else m=a.predkosc*(dt-.5*r);
  return mod(a.start+p.znak*(m-f.linia-f.odstep*k),p.dl);
}
