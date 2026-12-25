// R01. Arkusz poszycia i mapa cienia architektury bez osobnego passu GPU.
import * as THREE from 'three/webgpu';
import { wspolnaTekstura } from '../tsl/kopiaCpu.js';

// Rzut bazowy wzdłuż Z. W grze płaszczyznę rzutu obracamy prostopadle do
// kierunku Słońca, także przy elewacji 0° (bez dzielenia przez składową Z).
export const RZUT = Object.freeze({ dx: 0, dy: 0, bok: 41984, y: 1200, n: 2048 });

function mapa(data, n, format, name) {
  const tex = new THREE.DataTexture(data, n, n, format);
  tex.name = 'R01 • ' + name;
  tex.needsUpdate = true;
  return tex;
}

function buforCienia(n) {
  // Po rasteryzacji zapisz RG w tym samym buforze co głębokość.
  const zBuf=new Uint16Array(n*n);
  const tekstura=mapa(new Uint8Array(zBuf.buffer),n,THREE.RGFormat,'cień architektury');
  return { tekstura, zBuf, rzut:new THREE.Matrix3() };
}

// Kierunek w osiach sceny (ten sam co dla kadłuba). Obie siatki korzystają
// z jednej tekstury i tej samej macierzy w CPU oraz TSL.
export function cienSlonecznyTN(geometrie, kurs, n = RZUT.n) {
  const bufor=buforCienia(n), { tekstura,rzut }=bufor;
  const c=Math.cos(kurs), s=Math.sin(kurs);
  let dx=0,dy=0,dz=0;
  function aktualizuj(slonce) {
    const x=slonce.x*c+slonce.y*s, y=slonce.y*c-slonce.x*s, z=slonce.z;
    // Mikroruchy kamery zmieniają azymut o ułamek piksela mapy. Poniżej
    // ~0,11° zachowujemy ostatni rzut, razem z odpowiadającymi mu próbkami.
    if ((x-dx)**2+(y-dy)**2+(z-dz)**2 < .002**2) return false;
    dx=x; dy=y; dz=z;
    // Ortonormalna baza płaszczyzny dla jednostkowego kierunku (Z >= 0).
    // Głębokość w połowie skali mieści również poziomy przekrój całego doku.
    const a=1/(1+z), b=-x*y*a;
    rzut.set(1-x*x*a,b,-x, b,1-y*y*a,-y, x*.5,y*.5,z*.5);
    mapaCieniaTN(geometrie,kurs,n,bufor);
    return true;
  }
  return { tekstura, rzut, aktualizuj };
}

// Rasteryzacja ortograficzna dwóch siatek statycznych. Każda próbka zachowuje
// głębokość najbliżej Słońca. Bez podanego bufora powstaje rzut pionowy.
export function mapaCieniaTN(geometrie, kurs, n = RZUT.n, bufor = buforCienia(n)) {
  const { bok, y:oy } = RZUT;
  const c=Math.cos(kurs), s=Math.sin(kurs), k=n/bok;
  const { tekstura, zBuf, rzut }=bufor, m=rzut.elements;
  // rzuty wierzchołków tylko na czas liczenia (11 MB): kierunek światła zmienia się rzadko
  let rozmiar=0;
  for (const geo of geometrie) rozmiar=Math.max(rozmiar,geo.attributes.position.count);
  const px=new Float32Array(rozmiar), py=new Float32Array(rozmiar), pz=new Float32Array(rozmiar);
  zBuf.fill(0);
  for (const geo of geometrie) {
    const pos=geo.attributes.position, t=geo.index.array;
    for(let i=0;i<pos.count;i++) {
      const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
      const u=x*c+y*s, v=y*c-x*s-oy;
      px[i]=(m[0]*u+m[3]*v+m[6]*z)*k+n*.5-.5;
      py[i]=(m[1]*u+m[4]*v+m[7]*z)*k+n*.5-.5;
      pz[i]=(m[2]*u+m[5]*v+m[8]*z)*4+32768;
    }
    for(let i=0;i<t.length;i+=3) {
      const a=t[i], b=t[i+1], d=t[i+2];
      const x=px[a],y=py[a],z=pz[a], u=px[b]-x,v=py[b]-y, r=px[d]-x,h=py[d]-y;
      const det=u*h-r*v;
      if (Math.abs(det)<.001) continue;
      const x0=Math.max(0,Math.ceil(Math.min(x,px[b],px[d]))), x1=Math.min(n-1,Math.floor(Math.max(x,px[b],px[d])));
      const y0=Math.max(0,Math.ceil(Math.min(y,py[b],py[d]))), y1=Math.min(n-1,Math.floor(Math.max(y,py[b],py[d])));
      const du=h/det,dv=-v/det, dz1=pz[b]-z,dz2=pz[d]-z;
      for(let j=y0;j<=y1;j++) {
        let w=(x0-x)*du-(j-y)*r/det, l=(x0-x)*dv+(j-y)*u/det;
        for(let q=x0, p=j*n+x0;q<=x1;q++,p++,w+=du,l+=dv) {
          if(w<-.00001 || l<-.00001 || w+l>1.00001) continue;
          const val=z+w*dz1+l*dz2;
          if(val>zBuf[p]) zBuf[p]=Math.min(65535,val);
        }
      }
    }
  }
  const bytes=tekstura.image.data;
  for(let i=0;i<zBuf.length;i++) {
    const z=zBuf[i];
    bytes[2*i]=z>>>8;
    bytes[2*i+1]=z&255;
  }
  tekstura.needsUpdate=true;
  return tekstura;
}

// Powtarzalny arkusz blachy 1024 × 1024 j. R = osad, GB = pochodne wysokości,
// A = chropowatość. Na szwach są otwory pod wkręty i otarcia od mocowań.
let arkuszBlachy = null;
/** Jeden arkusz na stronę: stocznia, przęsła, miasto, tor, dok i propaganda (było sześć kopii po 5,6 MB na karcie i 4 MB na stronie). */
export const blachaTN = () => arkuszBlachy ??= wspolnaTekstura(malujBlache());
function malujBlache() {
  const n=1024, mask=n-1, a=new Uint8Array(n*n*4), high=new Float32Array(n*n);
  let seed=24789;
  function los() {
    seed=Math.imul(seed,1664525)+1013904223|0;
    return (seed>>>0)/4294967296;
  }
  const szum=new Float32Array(n*n);
  for (let d=128;d>=2;d>>=1) {
    const side=n/d, m=side-1, b=Float32Array.from({length:side*side},()=>los()-.5);
    for(let j=0;j<n;j++){
      const y=j/d|0, v=j/d-y, y0=y*side,y1=((y+1)&m)*side;
      for(let i=0;i<n;i++) {
        const x=i/d|0, x1=(x+1)&m, u=i/d-x;
        szum[j*n+i]+=((b[y0+x]*(1-u)+b[y0+x1]*u)*(1-v)+(b[y1+x]*(1-u)+b[y1+x1]*u)*v);
      }
    }
  }
  for(let j=0;j<n;j++){
    const grain=(los()-.5)*8;
    for(let i=0;i<n;i++){
      const p=j*n+i, f=los(), g=szum[p];
      const x=(i+(j>>7)%2*128)&255, y=j&127;
      const bx=Math.min(x,255-x),by=Math.min(y,127-y),k=Math.min(bx,by);
      const bolt=(bx-8)**2+(by-8)**2<6;
      const ridge=by<3 && bx>81 && bx<112;
      const crack=(!k || bolt || ridge);
      const b=((i>>8)*367+(j>>7)*113)%17;
      let surface=181+b+g*35+grain+f*10;
      if (k<13) surface-=(13-k)*(g+1.6);
      if (k===1 || k===2) surface+=f*51;
      if(crack) surface*=.51;
      const patina=116+g*69+grain+b*2;
      a[p*4]=Math.min(255,Math.max(3,surface));
      a[p*4+3]=Math.min(255,Math.max(12,patina));
      high[p]=(crack?-.88:k<3?.139:0)+g*.15+f*.044;
    }
  }
  // Cienkie kierunkowe zarysowania. Te same współrzędne na styku sąsiednich płyt.
  for(let j=0;j<3900;j++) {
    const x=los()*n, y=los()*n, L=3+los()**4*80, d=los()*.92-.46;
    for(let i=0;i<L;i++) {
      const p=((y+d*i)&mask)*n+((x+i)&mask);
      high[p]-=.062;
      a[p*4]=Math.min(255,a[p*4]+33);
      a[p*4+3]=65;
    }
  }
  for(let j=0;j<n;j++) for(let i=0;i<n;i++) {
    const p=j*n+i;
    a[p*4+1]=128+Math.max(-120,Math.min(120,(high[p]-high[j*n+((i+1)&mask)])*98));
    a[p*4+2]=128+Math.max(-120,Math.min(120,(high[p]-high[((j+1)&mask)*n+i])*98));
  }
  const tex=mapa(a,n,THREE.RGBAFormat,'blacha i ceramika');
  tex.magFilter=THREE.LinearFilter;
  tex.minFilter=THREE.LinearMipmapLinearFilter;
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.generateMipmaps=true;
  tex.anisotropy=4;
  return tex;
}
