// Po utracie okrętu każde ciało szkieletu zderza się z podłożem osobno.
// Silnik belek liczy moment, zgniot i tarcie. Nie rejestrujemy planety
// globalnie w D.terrains, wspólnej dla wszystkich modeli i scen.
import { geografia } from '../game/planeta21/uklad.js';
import { probka } from '../game/planeta21/pole.js';
import { czyWoda } from './przyziemienie.js';

const BOK=128, MASKA=BOK-1, KROK=32;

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
      probka(pole,geo.lon,geo.lat,g);
      mokre[i]=Number(czyWoda(g));
      wysokosc[i]=mokre[i]?g.teren:g.h;
      klucz[i]=id;
    }
    return wysokosc[i];
  }
  return {
    cx:k.x, cy:k.y, cz:0, rMax:R+18000, friction:0.66, restAngDamp:5.6,
    normalna:{x:0,y:0,z:0},
    morze:R, zanurzenie:0, moment:{x:0,y:0,z:0},
    x0:0, y0:0, z0:0, x1:0, y1:0, z1:0,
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
      return R+h00+a*(h10-h00)+b*(h01-h00)+a*b*xy;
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

export function rozpad(p, s) {
  const a=p.stan;
  p.wrak.start();
  a.czasWraku=0;
  a.wrakX0=a.wrakY0=a.wrakZ0=a.wrakX1=a.wrakY1=a.wrakZ1=0;
  a.kontaktX=p.podwozie.wx; a.kontaktY=p.podwozie.wy; a.kontaktZ=p.podwozie.wz;
  a.kontaktWoda=p.podwozie.woda;
  // Pierwszy zgniot dziobu pochłania część energii. Pozostały pęd
  // trafia do solvera także wtedy, gdy dziób już odpadł od reszty stępki.
  const strata=1/(1+a.uderzenie/174+a.poslizg/375);
  s.vx*=strata; s.vy*=strata; s.vz*=strata;
  s.ciagGlowny=0; s.dopalacz=false;
}

// Oderwana płyta leci między aktualizacjami z istniejącego rekordu lotu.
// Rozkładamy poprawki oporu i ciężaru na kroki (15 Hz na płytę). Styk
// z okrętami, odrzut eksplozji i powrót fali nadal mają pierwszeństwo.
export function krokPlytWraku(p, s, czas, dt, nr) {
  const T=p.wrak, k=p.k, co=Math.max(1,Math.round(1/(15*dt)));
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
    if (Math.abs(r-k.R)>20000) continue;
    const nx=x/r, ny=y/r, nz=z/r;
    const d=Math.min(co*dt,wiek), opor=1/(1+0.00145*Math.sqrt(v2)*d);
    const g=9.80665*d;
    let ux=vx*opor-g*nx, uy=vy*opor-g*ny, uz=vz*opor-g*nz;
    const luz=Math.max(0.65,Math.min(7,s.M.rozmiar[o]*0.095));
    const podloze=T.radius(nx,ny,nz), glebokosc=podloze+luz-r;
    if (r<k.R && T.mokro()) {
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
  const t=Math.min(1,czas/46), wypor=9.80665*(2.65-2.03*t*t*(3-2*t));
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
  for(let i=0;i<ciala.length;i++) {
    const b=ciala[i];
    if (b.dead || b.static || b.anchored || b.activeNodes<=0) continue;
    const x=b.pos.x-k.x, y=b.pos.y-k.y, z=b.pos.z;
    const r=Math.sqrt(x*x+y*y+z*z);
    const v=b.vel, w=b.angVel;
    const v2=v.x*v.x+v.y*v.y+v.z*v.z;
    if (b.isSleeping && v2<0.0001 && a.czasWraku>4) continue;
    const f=1/(1+0.00029*Math.sqrt(v2)*dt), c=9.80665*dt/r;
    v.x=v.x*f-c*x; v.y=v.y*f-c*y; v.z=v.z*f-c*z;
    T.zacznijStyk();
    wodaWraku(b,D,T,x,y,z,r,a.czasWraku,dt);
    const styk=D._collideTerrain(b,T,dt,true);
    if (!styk && b.isSleeping) D.wake(b,1);
    const woda=styk && T.zanurzony();
    const gaszenie=Math.exp(-dt*(woda?2.45:styk?0.093:0.017));
    w.x*=gaszenie; w.y*=gaszenie; w.z*=gaszenie;
    if (styk) {
      const opor=Math.exp(-dt*(woda?1.87:0.085));
      v.x*=opor; v.y*=opor; v.z*=opor;
    }
    if (i===0) {
      const R=D._refreshRot(b);
      a.h=r-k.R;
      a.nad=r-T.radius(x/r,y/r,z/r);
      a.woda=T.mokro();
      if (a.woda) a.nad=Math.min(a.h,a.nad);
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
  }
}
