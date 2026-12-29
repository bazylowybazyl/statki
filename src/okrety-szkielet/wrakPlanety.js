// Po utracie okrętu każde ciało szkieletu zderza się z podłożem osobno.
// Silnik belek liczy moment, zgniot i tarcie. Nie rejestrujemy planety
// globalnie w D.terrains, wspólnej dla wszystkich modeli i scen.
import { geografia, grawitacja, szczyt, KRES, LOT_LOKALNY, ORBITA } from '../game/planeta21/uklad.js';
import { gestoscOdczuwalna, oporPrzyGruncie, powietrzeCiala } from '../game/planeta21/powietrzeCial.js';
import { teren } from '../game/planeta21/teren.js';
import { czyWoda, WBICIE } from './przyziemienie.js';
import { OsrodekPlanety, OSRODEK } from './osrodek/osrodek.js';

const BOK=128, MASKA=BOK-1, KROK=32;
/**
 * Rozbicie w zderzeniach „kruchych” (`ScenaSzkieletu.zderzenia`): `ped` — udział pędu, z którym wrak wchodzi w grunt;
 * `pancerzGruntu` — mnożnik granicy zgniotu styku z gruntem (mniej — wrak hamuje słabiej i zgniata się głębiej);
 * `oporGruntu` [1/s] — hamowanie wraku, który orze grunt (dawne 0,085: wrak sunął kilometrami);
 * `gaszenieObrotu` [1/s] — tłumienie obrotu ciała opartego o grunt (dawne 5,6 zatrzymywało kadłub stojący na dziobie —
 * nie przewracał się). Obiekt nie jest zamrożony: narzędzia prób (`.tmp/zderzenia/planeta.mjs`) stroją go w biegu.
 */
export const ROZBICIE_KRUCHE = { ped: 1, pancerzGruntu: 1, oporGruntu: 0.3, gaszenieObrotu: 0.8 };

// Wrak w powietrzu (`p.wPowietrzu`, `spadanie.js`): opór z gęstości na jego wysokości, w ziemskich. Bez tego powietrze przy ziemi
// hamowało go już na orbicie. Silnik belek tłumi prędkość każdego ciała o 2% na sekundę także w próżni, więc to oddajemy.
const _pow={ temp:0, rho:0, cis:0, dzwiek:0 };
const gestosc=(k,h)=>gestoscOdczuwalna(powietrzeCiala(k,h,_pow).rho)/1.225;
/** Ciążenie spadającego wraku w udziale pełnego: całe do orbity, wyżej słabnie, na granicy strefy planety znika. */
const ciagnie=(k,h)=>{ const t=Math.max(0,Math.min(1,(KRES-h)/(KRES-ORBITA))); return (k.R/(k.R+Math.max(0,h)))**2*t*t*(3-2*t); };
// Z orbity do powietrza spadałby półtorej minuty, w czasie której nic się nie dzieje, więc wysoko ciążenie jest jeszcze szybsze niż
// `OSRODEK.tempo`. W powietrzu wraca do niego, więc przy ziemi kadłub nie spada szybciej niż dotąd.
const TEMPO_WYSOKO=5;
const tempoSpadku=(k,h)=>{ const t=Math.max(0,Math.min(1,(h-25000)/40000)); return (OSRODEK.tempo+(TEMPO_WYSOKO-OSRODEK.tempo)*t*t*(3-2*t))*ciagnie(k,h); };

// Lokalne próbki w stałej bazie z chwili zderzenia. Tysiące węzłów
// w jednej klatce mają zwykle te same cztery sąsiednie wysokości.
export function terenWraku(k, pole, m) {
  const geo={}, g={}, wysokosc=new Float64Array(BOK*BOK), klucz=new Int32Array(BOK*BOK);
  const R=k.R, mokre=new Uint8Array(BOK*BOK);
  let sx=0, sy=0, woda=false, punkt=0;
  function h(x,y) {
    const i=(x&MASKA)+BOK*(y&MASKA), id=(x+32768)*65536+y+32768|0;
    if (klucz[i]!==id) {
      const px=x*KROK, py=y*KROK;
      geografia(m[6]*R+m[0]*px+m[3]*py,m[7]*R+m[1]*px+m[4]*py,m[8]*R+m[2]*px+m[5]*py,geo);
      teren(pole,geo.lon,geo.lat,g);
      mokre[i]=Number(czyWoda(g));
      wysokosc[i]=mokre[i]?g.teren:g.h;
      klucz[i]=id;
    }
    return wysokosc[i];
  }
  return {
    cx:k.x, cy:k.y, cz:0, rMax:R+szczyt(k)+6000, g:grawitacja(k), friction:0.66, restAngDamp:5.6,
    armorMul:1, powietrze:oporPrzyGruncie(k),
    normalna:{x:0,y:0,z:0},
    morze:R, zanurzenie:0, moment:{x:0,y:0,z:0},
    x0:0, y0:0, z0:0, x1:0, y1:0, z1:0,
    tempo:1,                            // mnożnik ciążenia wraku i jego płyt (`OSRODEK.tempo`)
    osrodek:null,                       // grunt, który ustępuje (`osrodek/`): wykop i wał dochodzą do rzędnej terenu
    mokro() { return mokre[punkt]!==0; },
    start() { klucz.fill(0); woda=false; },
    radius(x,y,z) {
      const f=R/(KROK*(m[6]*x+m[7]*y+m[8]*z));
      const u=(m[0]*x+m[1]*y+m[2]*z)*f, v=(m[3]*x+m[4]*y+m[5]*z)*f;
      const i=Math.floor(u), j=Math.floor(v), a=u-i, b=v-j;
      const h00=h(i,j), h10=h(i+1,j), h01=h(i,j+1), h11=h(i+1,j+1);
      const xy=h00+h11-h01-h10;
      punkt=((i+(a>=0.5?1:0))&MASKA)+BOK*((j+(b>=0.5?1:0))&MASKA);
      sx=(h10-h00+xy*b)/KROK; sy=(h01-h00+xy*a)/KROK;
      return R+h00+a*(h10-h00)+b*(h01-h00)+a*b*xy+(this.osrodek ? this.osrodek.zmiana(x,y,z) : 0);
    },
    normal(x,y,z,r,out) {
      const f=1/Math.sqrt(1+sx*sx+sy*sy);
      out.x=(x-sx*m[0]-sy*m[3])*f;
      out.y=(y-sx*m[1]-sy*m[4])*f;
      out.z=(z-sx*m[2]-sy*m[5])*f;
      if (mokre[punkt]) woda=true;
    },
    zacznijStyk() { woda=false; },
    zanurzony() { return woda; }
  };
}

/** Grunt i woda ustępują przed kadłubem (`p.ustepuje`, wariant sceny): pole powstaje raz na planetę, przy pierwszym zejściu. */
export function osrodekStrefy(p) {
  if (p.pole.gaz) return p.wrak.osrodek=null;                  // olbrzym nie ma powierzchni, która mogłaby ustąpić
  // Zmiana wariantu w trakcie rozbicia działa od następnego zderzenia, inaczej wrak wyskoczyłby z wykopu. Obiekt zostaje, żeby
  // strona dostała pusty pakiet.
  if (!p.ustepuje && !(p.osrodek?.jest && (p.stan.rozbity || p.stan.wbity))) { p.osrodek?.wyczysc(); p.wrak.osrodek=null; return null; }
  if (!p.osrodek) p.osrodek=new OsrodekPlanety(p.k,p.pole,grawitacja(p.k));
  return p.wrak.osrodek=p.osrodek;
}

export function rozpad(p, s) {
  const a=p.stan;
  p.wrak.start();
  p.spada=false;
  a.czasWraku=0;
  a.wrakX0=a.wrakY0=a.wrakZ0=a.wrakX1=a.wrakY1=a.wrakZ1=0;
  a.kontaktX=p.podwozie.wx; a.kontaktY=p.podwozie.wy; a.kontaktZ=p.podwozie.wz;
  a.kontaktWoda=p.podwozie.woda;
  // Krater ma własne lustro wody, także parę kilometrów nad oceanem.
  p.wrak.morze = p.k.R + (a.kontaktWoda && p.grunt.jezioro < 0 ? p.grunt.h : 0);
  // Pierwszy zgniot dziobu pochłania część energii. Pozostały pęd
  // trafia do solvera także wtedy, gdy dziób już odpadł od reszty stępki.
  // AGENT: zderzenia „kruche” (`p.kruche`, scena): wrak zachowuje `ROZBICIE_KRUCHE.ped` pędu, resztę
  // odbiera mu grunt krok po kroku (`krokWraku`: zgniot węzłów, pękanie belek). Dawna strata ścinała
  // nurkowanie 1250 m/s do 150 m/s w jednym kroku: okręt stawał w powietrzu i osiadał w zwolnionym tempie.
  const strata=p.kruche ? ROZBICIE_KRUCHE.ped : 1/(1+a.uderzenie/174+a.poslizg/375);
  s.vx*=strata; s.vy*=strata; s.vz*=strata;
  const m=p.baza;
  osrodekStrefy(p)?.zakotwicz(a.kontaktX,a.kontaktY,a.kontaktZ,
    m[0]*s.vx+m[3]*s.vy+m[6]*s.vz, m[1]*s.vx+m[4]*s.vy+m[7]*s.vz, m[2]*s.vx+m[5]*s.vy+m[8]*s.vz);
  s.ciagGlowny=0; s.dopalacz=false;
}

// Oderwana płyta leci między aktualizacjami z istniejącego rekordu lotu.
// Rozkładamy poprawki oporu i ciężaru na kroki (15 Hz na płytę). Styk
// z okrętami, odrzut eksplozji i powrót fali nadal mają pierwszeństwo.
export function krokPlytWraku(p, s, czas, dt, nr) {
  // Wysoko tor płyty prawie się nie zgina, a każda poprawka to rekord w migawce, więc tam starczy połowa z 15 na sekundę.
  const T=p.wrak, k=p.k, co=Math.max(1,Math.round(1/((p.wPowietrzu && p.stan.nad>5000 ? 7.5 : 15)*dt)));
  const P=s.wp, V=s.wv, W=s.ww, L=s.wolne;
  const od=czas-p.stan.czasWraku-10;
  const grupa=nr%co;
  for(let i=0;i<L.length;i++) {
    const o=L[i];
    if (s.stan[o]!==1 || s.lotT0[o]<od) continue;
    // Odbicie od kadłuba mogło właśnie wcisnąć płytę w stok.
    if (i%co!==grupa && s.lotT0[o]!==czas) continue;
    const j=o*3, wiek=czas-s.lotT0[o];
    const vx=V[j], vy=V[j+1], vz=V[j+2];
    const v2=vx*vx+vy*vy+vz*vz;
    if (wiek<0 || (wiek>0 && v2===0 && W[j]===0 && W[j+1]===0 && W[j+2]===0)) continue;
    s._wChwili(o,czas);
    const x=P[j]-k.x, y=P[j+1]-k.y, z=P[j+2];
    const r=Math.sqrt(x*x+y*y+z*z);
    if (r>(p.wPowietrzu ? k.R+KRES : T.rMax+2000) || r<k.R-20000) continue;
    const nx=x/r, ny=y/r, nz=z/r;
    const d=Math.min(co*dt,wiek), opor=1/(1+0.00145*(p.wPowietrzu ? gestosc(k,r-k.R) : T.powietrze)*Math.sqrt(v2)*d);
    const g=T.g*(p.wPowietrzu ? tempoSpadku(k,r-k.R) : T.tempo)*d;
    let ux=vx*opor-g*nx, uy=vy*opor-g*ny, uz=vz*opor-g*nz;
    const luz=Math.max(0.65,Math.min(7,s.M.rozmiar[o]*0.095));
    const podloze=r>T.rMax ? k.R : T.radius(nx,ny,nz), glebokosc=podloze+luz-r;      // ponad szczytami grunt nie ma znaczenia
    if (r<T.morze && r<=T.rMax && T.mokro()) {
      const tlumienie=1/(1+0.19*Math.sqrt(v2)*d);
      ux*=tlumienie; uy*=tlumienie; uz*=tlumienie;
    }
    if (!wiek && glebokosc<0) continue;
    if (glebokosc>=0) {
      T.zacznijStyk();
      const n=T.normalna;
      T.normal(nx,ny,nz,podloze,n);
      P[j]+=nx*glebokosc; P[j+1]+=ny*glebokosc; P[j+2]+=nz*glebokosc;
      const vn=ux*n.x+uy*n.y+uz*n.z;
      if (T.zanurzony() || (vn<2 && v2<22)) {
        ux=uy=uz=0;
        W[j]=W[j+1]=W[j+2]=0;
        for(let q=o*4;q<o*4+4;q++) s.lotQ0[q]=s.wq[q];
      } else if (vn<0) {
        const skok=vn*(1+0.22*Math.min(1,-vn/12));
        ux=(ux-skok*n.x)*0.63; uy=(uy-skok*n.y)*0.63; uz=(uz-skok*n.z)*0.63;
      }
    }
    V[j]=ux; V[j+1]=uy; V[j+2]=uz;
    // Nowa prosta przechodzi przez bieżący punkt. Korekta nie wznawia
    // sześciu sekund testów z innymi okrętami (lotT0 bez zmian).
    s.lotP0[j]=P[j]-ux*wiek; s.lotP0[j+1]=P[j+1]-uy*wiek; s.lotP0[j+2]=P[j+2]-uz*wiek;
    if (s.prog) s.prog[o]=0;
    s._zapiszLot(o);
  }
}

// Ciężar elementu szkieletu przybliża jego objętość. Liczymy opór
// i wypór w miejscu każdego zanurzonego elementu. Podczas wejścia
// dziobem w wodę środek tych sił leży daleko przed środkiem masy.
// Zalewanie uszkodzonych przedziałów stopniowo odbiera im wyporność.
function wodaWraku(b,D,T,x,y,z,r,czas,dt) {
  const R=T.morze, cs=b.cellSize;
  T.zanurzenie=0;
  T.x0=T.y0=T.z0=Infinity;
  T.x1=T.y1=T.z1=-Infinity;
  if (r-R>b.radius+(b._maxDisp||0)+cs) return;
  const s=b.nodeStore, m=D._refreshRot(b), v=b.vel, w=b.angVel;
  const nx=x/r, ny=y/r, nz=z/r;
  const t=Math.min(1,czas/46), wypor=T.g*(2.65-2.03*t*t*(3-2*t));
  let fx=0, fy=0, fz=0, mx=0, my=0, mz=0, zanurzone=0;
  for(let i=0;i<s.count;i++) {
    if (!s.active[i]) continue;
    const px=m[0]*s.x[i]+m[1]*s.y[i]+m[2]*s.z[i];
    const py=m[3]*s.x[i]+m[4]*s.y[i]+m[5]*s.z[i];
    const pz=m[6]*s.x[i]+m[7]*s.y[i]+m[8]*s.z[i];
    const d2=(x+px)*(x+px)+(y+py)*(y+py)+(z+pz)*(z+pz);
    if (d2>=(R+0.5*cs)**2) continue;
    const d=Math.sqrt(d2);
    T.radius((x+px)/d,(y+py)/d,(z+pz)/d);
    if (!T.mokro()) continue;
    T.zanurzenie=Math.max(T.zanurzenie,R-d+cs*0.5);
    // Tylko aktywne komórki przecięte lustrem wody. Po złamaniu
    // stępki ani zatopiony dziób, ani oderwana część nie pcha tej fali.
    if (R-d<cs*0.5) {
      T.x0=Math.min(T.x0,s.x[i]); T.x1=Math.max(T.x1,s.x[i]);
      T.y0=Math.min(T.y0,s.y[i]); T.y1=Math.max(T.y1,s.y[i]);
      T.z0=Math.min(T.z0,s.z[i]); T.z1=Math.max(T.z1,s.z[i]);
    }
    const udzial=s.mass[i]*Math.min(1,0.5+(R-d)/cs);
    zanurzone+=udzial;
    const ux=v.x+w.y*pz-w.z*py, uy=v.y+w.z*px-w.x*pz, uz=v.z+w.x*py-w.y*px;
    const vn=ux*nx+uy*ny+uz*nz;
    const opor=0.11+0.0045*Math.sqrt(ux*ux+uy*uy+uz*uz);
    const pion=wypor-0.014*vn*Math.abs(vn);
    const ax=(nx*pion-ux*opor)*udzial, ay=(ny*pion-uy*opor)*udzial, az=(nz*pion-uz*opor)*udzial;
    fx+=ax; fy+=ay; fz+=az;
    mx+=py*az-pz*ay; my+=pz*ax-px*az; mz+=px*ay-py*ax;
  }
  if (zanurzone<=0) return;
  const krok=dt*b.invMass;
  v.x+=fx*krok; v.y+=fy*krok; v.z+=fz*krok;
  const a=D._invInertiaWorld(b,m,mx,my,mz,T.moment);
  w.x+=a.x*dt; w.y+=a.y*dt; w.z+=a.z*dt;
}

export function krokWraku(p, g, dt) {
  const kadlub=g.model, D=kadlub.D, ciala=kadlub.bodies, T=p.wrak;
  const a=p.stan, m=p.baza, k=p.k;
  a.czasWraku+=dt;
  const O=osrodekStrefy(p), g0=ciala[0];
  if (O) {
    // Pole staje pod wrakiem, gdy ziemia jest blisko, i jedzie za nim, dopóki sunie.
    const x=g0.pos.x-k.x, y=g0.pos.y-k.y, z=g0.pos.z, r=Math.sqrt(x*x+y*y+z*z), v=g0.vel;
    if (r-T.radius(x/r,y/r,z/r)<g0.radius+900) {
      if (O.jest) O.prowadz(x,y,z,v.x,v.y,v.z,g0.radius); else O.zakotwicz(x,y,z,v.x,v.y,v.z);
    }
    if (a.czasWraku<=dt) O.poszycie(g.d,kadlub);
  }
  for(let i=0;i<ciala.length;i++) {
    const b=ciala[i];
    if (b.dead || b.static || b.anchored || b.activeNodes<=0) continue;
    const x=b.pos.x-k.x, y=b.pos.y-k.y, z=b.pos.z;
    const r=Math.sqrt(x*x+y*y+z*z);
    const v=b.vel, w=b.angVel;
    const v2=v.x*v.x+v.y*v.y+v.z*v.z;
    const wPolu=O?.jest && O.wPolu(x,y,z,Math.min(400,b.radius));
    if (wPolu ? O.stoi(b,dt) : b.isSleeping && v2<0.0001 && a.czasWraku>4) { if (wPolu && i===0) odczytWraku(p,kadlub,b,x,y,z,r); continue; }
    T.tempo=p.wPowietrzu ? tempoSpadku(k,r-k.R) : O ? OSRODEK.tempo*slabnie(k,r-k.R) : 1;
    // Lżejsza część ma więcej powierzchni na masę, więc hamuje mocniej i zostaje za kadłubem.
    const opor=p.wPowietrzu ? 0.00029*gestosc(k,r-k.R)*Math.min(5,Math.cbrt(g.d.masa/Math.max(1e-6,b.mass))) : 0.00029*T.powietrze;
    const f=(p.wPowietrzu ? Math.exp(D.config.linearDamping*dt) : 1)/(1+opor*Math.sqrt(v2)*dt), c=T.g*T.tempo*dt/r;
    v.x=v.x*f-c*x; v.y=v.y*f-c*y; v.z=v.z*f-c*z;
    if (wPolu) {
      O.ciazenie=T.g*T.tempo;
      wOsrodku(p,O,D,b,T,i===0,x,y,z,r,dt);
      if (i===0) odczytWraku(p,kadlub,b,x,y,z,r);
      continue;
    }
    // Dawny, sztywny grunt: wariant do porównania i odłamy, które wyleciały poza pole.
    T.zacznijStyk();
    wodaWraku(b,D,T,x,y,z,r,a.czasWraku,dt);
    T.armorMul=p.kruche?ROZBICIE_KRUCHE.pancerzGruntu:1;
    T.restAngDamp=p.kruche?ROZBICIE_KRUCHE.gaszenieObrotu:5.6;
    const styk=D._collideTerrain(b,T,dt,true);
    if (styk && i===0 && p.wPowietrzu && p.spada) {
      p.spada=false;
      const vn=(v.x*x+v.y*y+v.z*z)/r;
      a.uderzenie=Math.max(0,-vn); a.poslizg=Math.sqrt(Math.max(0,v.x*v.x+v.y*v.y+v.z*v.z-vn*vn)); a.powod='opadanie';
    }
    if (!styk && b.isSleeping) D.wake(b,1);
    const woda=styk && T.zanurzony();
    const gaszenie=Math.exp(-dt*(woda?2.45:styk?0.093:0.017*T.powietrze));
    w.x*=gaszenie; w.y*=gaszenie; w.z*=gaszenie;
    if (styk) {
      const opor=Math.exp(-dt*(woda?1.87:p.kruche?ROZBICIE_KRUCHE.oporGruntu:0.085));
      v.x*=opor; v.y*=opor; v.z*=opor;
    }
    if (i===0) odczytWraku(p,kadlub,b,x,y,z,r);
  }
  T.tempo=O ? OSRODEK.tempo : 1;
  if (O) O.wstrzas=false;
}

// Ciążenie maleje z wysokością jak w locie (`ciezar`): nad strefą lądowania wrak dryfuje.
const slabnie=(k,h)=>(k.R/(k.R+Math.max(0,h)))**2*Math.max(0,Math.min(1,(LOT_LOKALNY-h)/(LOT_LOKALNY-ORBITA)));

/**
 * Zaryty, ale żywy okręt: stery i silniki działają dalej, a ziemia i woda stawiają opór tym samym prawem co wrakowi. Koniec, gdy
 * kadłub wyjdzie nad powierzchnię albo gdy pilot rozpędzi go w ziemi ponad to, co zniósłby przy uderzeniu. `ster` — pilot daje ciąg.
 */
export function krokWbity(p, g, dt, ster) {
  const kadlub=g.model, D=kadlub.D, a=p.stan, O=osrodekStrefy(p), k=p.k;
  if (!O) { a.wbity=a.twardo=false; return; }
  const b=kadlub.bodies[0], u=p.podwozie, v=b.vel, x=b.pos.x-k.x, y=b.pos.y-k.y, z=b.pos.z;
  if (!p.zaryty) {
    p.zaryty=true; p.nadZiemia=p.zaSzybko=0;
    O.zakotwicz(u.wx,u.wy,u.wz,v.x,v.y,v.z);
    O.poszycie(g.d,kadlub);
  }
  O.prowadz(x,y,z,v.x,v.y,v.z,b.radius);
  O.ciazenie=O.g;
  if (ster) O.akt(b).ile=0;
  const stoi=O.stoi(b,dt) && !ster;
  if (!stoi) {
    O.akt(b).stoi=false;
    const styk=O.cialo(D,b,dt,true);
    O.oparty=styk && (O.styk.ziemia>2 || O.styk.woda>2);
    a.zanurzenie=O.styk.zanurzenie;
    p.nadZiemia=styk ? 0 : p.nadZiemia+dt;
  }
  const szybko=O.oparty && Math.sqrt(v.x*v.x+v.y*v.y+v.z*v.z)>1.25*WBICIE.poslizg;
  p.zaSzybko=szybko ? p.zaSzybko+dt : 0;
  for(let i=1;i<kadlub.bodies.length;i++) {
    const c=kadlub.bodies[i];
    if (c.dead || c.static || c.anchored || c.activeNodes<=0) continue;
    const X=c.pos.x-k.x, Y=c.pos.y-k.y, Z=c.pos.z;
    if (!O.wPolu(X,Y,Z,Math.min(400,c.radius)) || O.stoi(c,dt)) continue;
    const f=O.g*dt/Math.sqrt(X*X+Y*Y+Z*Z);
    c.vel.x-=f*X; c.vel.y-=f*Y; c.vel.z-=f*Z;
    O.cialo(D,c,dt,false);
  }
  O.wstrzas=false;
  if (p.zaSzybko>0.5) {
    // To samo uderzenie zadane wprost zabija od razu, więc rozpędzanie się w ziemi nie może być darmowe.
    a.uderzenie=0; a.poslizg=Math.sqrt(v.x*v.x+v.y*v.y+v.z*v.z); a.powod='poslizg';
    naWrak(p,u.wx,u.wy,u.wz,a.woda);
    p.nowaKolizja=true;
  } else if (p.nadZiemia>0.6 && a.zapas>18) {
    a.wbity=a.twardo=p.zaryty=O.oparty=false;
    a.zanurzenie=a.uderzenie=a.poslizg=0; a.powod='';
  }
}

function naWrak(p, x, y, z, woda) {
  const a=p.stan;
  p.wrak.start();
  a.rozbity=true; a.wbity=a.naGruncie=a.twardo=p.zaryty=false;
  a.czasWraku=a.mach=a.q=a.zar=0; a.hamuj=a.przylot=a.klapyWl=false;
  a.wrakX0=a.wrakY0=a.wrakZ0=a.wrakX1=a.wrakY1=a.wrakZ1=0;
  a.kontaktX=x; a.kontaktY=y; a.kontaktZ=z; a.kontaktWoda=woda;
  const lustro=p.osrodek?.jest && p.osrodek.wPolu(x,y,z,0) ? (p.osrodek.grunt.probkaW(p.osrodek._u,p.osrodek._v),p.osrodek.grunt.lustro[p.osrodek.grunt.c]) : -1e9;
  p.wrak.morze=p.k.R+(woda && lustro>-1e8 ? lustro : 0);
}

/** Okręt zginął nad planetą, zanim się rozbił (ostrzał, rozpad po zaryciu): od tej chwili spada jako wrak. */
export function zacznijSpadek(p) {
  const a=p.stan;
  if (!p.ustepuje && !p.wPowietrzu || a.rozbity || !p.aktywna || a.h>=(p.wPowietrzu ? KRES : ORBITA)) return;
  const u=p.podwozie, wZiemi=a.wbity || a.naGruncie;
  if (!wZiemi) { a.uderzenie=a.poslizg=0; a.powod=''; }
  naWrak(p,u.wx,u.wy,u.wz,wZiemi && a.woda);
  p.spada=!wZiemi;
}

// Ciało w ustępującym gruncie i wodzie. Opór obrotu wychodzi z samych węzłów, więc nie ma osobnego tłumienia.
function wOsrodku(p, O, D, b, T, glowne, x, y, z, r, dt) {
  const S=O.styk, v=b.vel, w=b.angVel, vx=v.x, vy=v.y, vz=v.z, styk=O.cialo(D,b,dt,false);
  if (!styk && b.isSleeping) D.wake(b,1);
  T.zanurzenie=styk?S.zanurzenie:0;
  T.x0=S.x0; T.y0=S.y0; T.z0=S.z0; T.x1=S.x1; T.y1=S.y1; T.z1=S.z1;
  const f=Math.exp(-dt*0.017*T.powietrze);
  w.x*=f; w.y*=f; w.z*=f;
  if (glowne && p.spada && styk) {
    // Zestrzelony okręt doleciał: chwila i miejsce uderzenia dla obrazu i panelu.
    const a=p.stan, vn=(vx*x+vy*y+vz*z)/r, h=(p.k.R+O.grunt.probkaW((O._rzut(x,y,z),O._u),O._v))/r;
    p.spada=false;
    naWrak(p,x*h,y*h,z*h,S.woda>0 && S.ziemia===0);
    a.uderzenie=Math.max(0,-vn); a.poslizg=Math.sqrt(Math.max(0,vx*vx+vy*vy+vz*vz-vn*vn)); a.powod='opadanie';
  }
}

// Stan ciała głównego dla kamery, kokpitu i obrazu.
function odczytWraku(p, kadlub, b, x, y, z, r) {
  const a=p.stan, m=p.baza, k=p.k, T=p.wrak, D=kadlub.D, v=b.vel;
  const R=D._refreshRot(b);
  a.h=r-k.R;
  a.nad=r-T.radius(x/r,y/r,z/r);
  a.woda=T.mokro();
  if (a.woda) a.nad=Math.min(r-T.morze,a.nad);
  a.zapas=Math.max(0,a.nad);                                     // przyrządy wraku: odległość do gruntu z tego kroku
  a.teren=a.h-a.nad-(a.woda || !p.osrodek?.jest ? 0 : p.osrodek.zmiana(x,y,z));
  a.zanurzenie=T.zanurzenie;
  if (T.x0<=T.x1) {
    const sh=kadlub.ramaM.sh, c=b.cellSize*0.5;
    a.wrakX0=T.x0-sh[0]-c; a.wrakX1=T.x1-sh[0]+c;
    a.wrakY0=T.y0-sh[1]-c; a.wrakY1=T.y1-sh[1]+c;
    a.wrakZ0=T.z0-sh[2]-c; a.wrakZ1=T.z1-sh[2]+c;
  } else a.wrakX0=a.wrakY0=a.wrakZ0=a.wrakX1=a.wrakY1=a.wrakZ1=0;
  a.kat=Math.asin(Math.max(-1,Math.min(1,m[6]*R[0]+m[7]*R[3]+m[8]*R[6])));
  a.vx=m[0]*v.x+m[1]*v.y+m[2]*v.z;
  a.vy=m[3]*v.x+m[4]*v.y+m[5]*v.z;
  a.vz=m[6]*v.x+m[7]*v.y+m[8]*v.z;
  a.predkosc=Math.sqrt(v.x*v.x+v.y*v.y+v.z*v.z);
  a.v=Math.sqrt(Math.max(0,a.predkosc*a.predkosc-a.vz*a.vz));
}
