// Dane dzielnicy są niezależne od pozycji kamery. Tablice zapisane w porządku
// s pozwalają wybrać pas lotu bez kopiowania planu ani sortowania co klatkę.
import * as T from 'three/webgpu';
import katalog from '../haloRing/terraNova/katalog.json' with { type: 'json' };
import { maybeGunzip } from '../planetGen/planetGenFiles.js';
import { PLAN_TN, zgiecie21, przekrojMiasta21 } from '../../game/ringStocznia/dzielnice21.js';
import { planUlic21, rozkladKolei21, planSwiatel21 } from '../../game/ringStocznia/ruchUlic21.js';
import { zbierzZakres } from '../zakresyWysylki.js';

export async function wczytajDzielnice21(plik) {
  if (!plik) {
    const odp = await fetch(new URL('../../../assets/terra-nova/miasto-21.bin',import.meta.url));
    if (!odp.ok) throw new Error('Dzielnice TN ' + odp.status);
    plik = new Uint8Array(await odp.arrayBuffer());
  }
  const b = await maybeGunzip(plik);
  const [kod,x,y,n,k,L,W,m] = new Uint32Array(b.buffer,b.byteOffset,8);
  const o = 32 + n*32 + k*48;
  if (kod!==0x544e3205 || b.byteLength!==o+x*y*4 || m!==katalog.length || L!==PLAN_TN.L || W!==PLAN_TN.W)
    throw new Error('Niezgodny wypiek urbanistyki na orbicie');
  // Kopie: widoki trzymałyby cały plik (43 MB), także po wysłaniu mapy na kartę.
  const domy = new Float32Array(b.buffer,b.byteOffset+32,n*8).slice();
  const drogi = new Float32Array(b.buffer,b.byteOffset+32+n*32,k*12).slice();
  const mapa = new T.DataTexture(b.subarray(o),x,y);
  mapa.wrapS = T.RepeatWrapping;
  mapa.generateMipmaps = true;
  mapa.magFilter = T.LinearFilter;
  mapa.minFilter = T.LinearMipmapLinearFilter;
  mapa.name = 'Terra Nova / place, zieleń, światło, wysokość';
  mapa.needsUpdate = true;

  // Współrzędne punktu odcięcia pętli mogą być ujemne, np. przy
  // rondzie przecinającym początek planu. Rozwijamy je w jeden ciąg.
  const ciagi = [];
  for (let pas=0; pas<8; ++pas) {
    const km = [], odcinki = [];
    let dl = 0;
    for (let j=0; j<drogi.length; j+=12) {
      if (drogi[j+9]!==pas) continue;
      km.push(dl);
      odcinki.push(j);
      dl += Math.hypot(drogi[j+3]-drogi[j],drogi[j+4]-drogi[j+1]);
    }
    km.push(dl);
    ciagi.push({km,odcinki,dl});
  }
  const ulice = planUlic21(drogi);
  const kolej = rozkladKolei21(domy,drogi,ciagi[1]);
  const swiatla = planSwiatel21(drogi,ciagi,ulice);
  return { domy,drogi,mapa,n,k,ciagi,ulice,kolej,swiatla };
}

const { cos,sin } = Math;
// Osie X (wzdłuż kanału), Y (ku promenadzie), Z (normalna) w układzie świata.
// Pochodna wzdłuż s jest istotna na przejściach między amfiteatrem a równiną.
// Obrót po rzucie na płaszczyznę styczną zachowuje skalę i piony kondygnacji.
export function ramaMiasta21(o,u) {
  const p={}, a={}, b={};
  let x0=0, y0=0;
  // `wersja` rośnie tylko przy zmianie początku: po niej poznają się pamięci pozycji liczonych względem (x0, y0).
  const rama={poczatek,punkt,wersja:0};
  function poczatek(x,y) {
    if (x!==x0 || y!==y0) rama.wersja++;
    x0=x; y0=y;
  }
  function punkt(s,t,h,cel,kat=0) {
    const th = o.kat-s/o.r, cy=cos(th), sy=sin(th);
    const f = t<=PLAN_TN.zalom ? 0 : zgiecie21(u,s);
    przekrojMiasta21(p,f,t);
    let g=0, w=0;
    if (f>0 && f<1) {
      przekrojMiasta21(a,zgiecie21(u,s-2),t);
      przekrojMiasta21(b,zgiecie21(u,s+2),t);
      g=((b.y-a.y)*p.s + (b.z-a.z)*p.c) / (4+4*p.y/o.r);
      w=((b.y-a.y)*p.c - (b.z-a.z)*p.s)*.25;
    }
    const l=1/Math.sqrt(1+g*g);
    const ex=(sy+cy*p.s*g)*l, ey=(-cy+sy*p.s*g)*l, ez=p.c*g*l;
    const nx=(cy*p.s-g*sy)*l, ny=(sy*p.s+g*cy)*l, nz=p.c*l;
    let c=cos(kat), d=sin(kat);
    // Przy domykaniu tarasu kierunek +s ma również rzut na styczną
    // poprzeczną. Sam obrót wokół normalnej przesuwał krawędź peronu
    // nawet o cztery metry względem osi przejeżdżającego ekspresu.
    if (g!==0) {
      d-=w*c*u.skala;
      c*=(1+p.y/o.r)*u.skala/l;
      const norm=1/Math.sqrt(c*c+d*d);
      c*=norm; d*=norm;
    }
    cel.x=cy*(o.r+p.y)-x0+nx*h; cel.y=sy*(o.r+p.y)-y0+ny*h; cel.z=p.z+nz*h;
    cel.ax=ex*c-cy*p.c*d; cel.ay=ey*c-sy*p.c*d; cel.az=ez*c+p.s*d;
    cel.nx=nx; cel.ny=ny; cel.nz=nz;
    return cel;
  }
  return rama;
}

// Stała liczba buforów. Każdy budynek ma jeden numer montażowy dla
// wszystkich LOD. Zmiana grupy odległości nie tworzy nowego obiektu.
export function partia21(nazwa, wzor, mat, ile, pola, dynamiczna = false) {
  const g = new T.InstancedBufferGeometry();
  if (wzor.index) g.setIndex(wzor.index);
  for (const [k,v] of Object.entries(wzor.attributes)) g.setAttribute(k,v);
  g.userData = { ...wzor.userData };
  // AGENT: bez DynamicDrawUsage — three r183 wysyła taki bufor W CAŁOŚCI przy każdym rysunku (partia dalekiej
  // zabudowy: 6,8 MB na klatkę). Na kartę idzie tylko zapisany początek bufora, przez `zbierzZakres`.
  const tab = new T.InstancedInterleavedBuffer(new Float32Array(ile*pola.length*4),pola.length*4);
  for (let i=0;i<pola.length;++i) g.setAttribute(pola[i],new T.InterleavedBufferAttribute(tab,4,4*i));
  g.boundingSphere = new T.Sphere(new T.Vector3(),110000);
  g.instanceCount = 0;
  const mesh = new T.Mesh(g,mat);
  mesh.name='RingStocznia:21:'+nazwa;
  mesh.frustumCulled=false;
  const adresy=dynamiczna ? null : new Uint32Array(ile);
  mesh.userData.adresyMiasta=adresy;
  const p = { mesh,tab,d:tab.array,adresy,n:0,ile, koszt:(g.index?.count ?? g.attributes.position.count)/3 };
  p.wyslij=(x,y)=>{
    if (p.n>p.ile) throw new Error('Przepełnienie '+nazwa+' '+p.n);
    mesh.position.set(x,y,0);
    mesh.updateMatrix();
    g.instanceCount=p.n;
    zbierzZakres(tab,0,tab.stride*p.n);
  };
  return p;
}

export function ustawOsie21(p,a,id,v=0,w=0,h=0,s=0,t=0,kat=0) {
  const d=p.d, k=p.n*p.tab.stride;
  if (p.adresy) p.adresy[p.n]=id;
  p.n++;
  d[k]=a.x; d[k+1]=a.y; d[k+2]=a.z; d[k+3]=v;
  d[k+4]=a.ax; d[k+5]=a.ay; d[k+6]=a.az; d[k+7]=w;
  d[k+8]=a.nx; d[k+9]=a.ny; d[k+10]=a.nz; d[k+11]=h;
  if (p.tab.stride===16) {
    d[k+12]=s/PLAN_TN.L; d[k+13]=t/PLAN_TN.W; d[k+14]=cos(kat); d[k+15]=sin(kat);
  }
}
// Ten sam rekord z gotowym cosinusem i sinusem obrotu w planie (rekord 16 pól): listy domów i drzew wypisują przy
// każdej przebudowie dziesiątki tysięcy rekordów, a kąt działki jest stały — liczy się go raz przy wczytaniu miasta.
export function ustawOsie21cs(p,a,id,v,w,h,s,t,c,sn) {
  const d=p.d, k=p.n*16;
  if (p.adresy) p.adresy[p.n]=id;
  p.n++;
  d[k]=a.x; d[k+1]=a.y; d[k+2]=a.z; d[k+3]=v;
  d[k+4]=a.ax; d[k+5]=a.ay; d[k+6]=a.az; d[k+7]=w;
  d[k+8]=a.nx; d[k+9]=a.ny; d[k+10]=a.nz; d[k+11]=h;
  d[k+12]=s/PLAN_TN.L; d[k+13]=t/PLAN_TN.W; d[k+14]=c; d[k+15]=sn;
}
