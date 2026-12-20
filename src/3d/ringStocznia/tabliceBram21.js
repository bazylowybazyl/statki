// Tablica G0001 … G0952 jest zbudowana z krótkich prętów LED. Wszystkie
// tablice cyfr korzystają z dwóch rysunków bez tekstury i bez Canvas2D.
import * as T from 'three/webgpu';
import { celZaBrama21 } from '../../game/ringStocznia/bramy21.js';

// Kolejność jak w wyświetlaczu siedmiosegmentowym, od góry w prawo.
const cyfry=[63,6,91,79,102,109,125,7,127,111];
const segmenty=[[0,84],[42,42],[42,-42],[0,-84],[-42,-42],[-42,42],[0,0]];
function segment(pion,material) {
  const pos=[], nor=[], rgb=[];
  for(const [x,z] of [[-41,0],[-32,-9],[32,-9],[41,0],[32,9],[-32,9]]) {
    pos.push(pion?-z:x,0,pion?x:z);
    nor.push(0,-1,0);
    rgb.push(1,.714,.379,.86);
  }
  return lampka(pion?'pion':'poziom',material,[0,1,2,0,2,3,0,3,4,0,4,5],pos,nor,rgb,460);
}

function lampka(id,material,ind,pos,nor,rgb,ile) {
  const g=new T.InstancedBufferGeometry();
  g.setIndex(ind);
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,4));
  const osie=new T.InstancedBufferAttribute(new Float32Array(ile*4),4);
  osie.setUsage(T.DynamicDrawUsage);
  g.setAttribute('osadzenie',osie);
  g.instanceCount=0;
  const mesh=new T.Mesh(g,material);
  mesh.name='RingStocznia:21:ruch:LED-'+id;
  mesh.frustumCulled=false;
  return {mesh,osie,n:0,t:ind.length/3};
}

// Jedna partia dla każdego używanego kształtu litery. Tylko litera G
// jest potrzebna na całym obwodzie. Pozostałe wskazują miejscowe doki.
const lukP=[[-47,-84],[-47,84],[24,84],[46,65],[46,20],[25,2],[-47,2]];
const lukC=[[51,52],[51,65],[30,84],[-28,84],[-52,62],[-52,-62],[-28,-84],[30,-84],[51,-65],[51,-53]];
const litery={
  C:[lukC], P:[lukP],
  R:[lukP,[[0,2],[49,-84]]],
  H:[[[-47,-84],[-47,84]],[[47,-84],[47,84]],[[-47,0],[47,0]]],
  G:[[...lukC,[51,-16],[2,-16]]]
};

function litera(id,material) {
  const pos=[], n=[], k=[], ind=[];
  for(const tor of litery[id]) for(let i=1;i<tor.length;i++) {
    const [x,z]=tor[i-1],[u,v]=tor[i], j=pos.length/3, a=10/Math.hypot(u-x,v-z);
    const dx=(v-z)*a, dz=(x-u)*a;
    const px=x+dz*.46, pz=z-dx*.46, qx=u-dz*.46, qz=v+dx*.46;
    pos.push(px+dx,0,pz+dz,qx+dx,0,qz+dz,qx-dx,0,qz-dz,px-dx,0,pz-dz);
    for(let b=0;b<4;b++) {
      n.push(0,-1,0);
      k.push(1,.714,.379,.86);
    }
    ind.push(j,j+1,j+2,j,j+2,j+3);
  }
  return lampka(id,material,ind,pos,n,k,12);
}

export function numeryBram21(material,o) {
  const lampy=[segment(false,material),segment(true,material)];
  const alfabet={};
  for(const id of Object.keys(litery)) {
    const znak=litera(id,material);
    alfabet[id]=znak;
    lampy.push(znak);
  }
  const siatki=lampy.map(p=>p.mesh);
  function odnow() { for(const p of lampy) p.n=0; }

  // Lokalne +Y jest skierowane w kosmos. Napis na przednim ekranie
  // czytamy od strony większego X. Na tylnym kolejność jest odwrotna.
  function napis(kod,dx,dy,z,d,x,y,kat,c,s,drogowskaz) {
    const obrot=d>0?kat+Math.PI:kat;
    for(let j=0;j<kod.length;j++) {
      const od=(j-(kod.length-1)*.5)*116;
      if(j===0) {
        if(drogowskaz) {
          const X=dx-d*(od-6), p=alfabet[kod[0]];
          p.osie.setXYZW(p.n++,x+c*X-s*dy,y+s*X+c*dy,z,obrot);
        } // Pierwsze G na słupach portalu jest osadzone już w modelu.
        continue;
      }
      const cyfra=Number(kod[j]), maska=cyfry[cyfra];
      for(let l=0;l<7;l++) {
        if(!(maska&(1<<l))) continue;
        const [u,h]=segmenty[l];
        const X=dx-d*(od+u+(cyfra===1?-31:11));
        const p=lampy[+(u!==0)];
        p.osie.setXYZW(p.n++,x+c*X-s*dy,y+s*X+c*dy,z+h,obrot);
      }
    }
  }
  function wpisz(nr,x,y,kat,podwieszone) {
    const c=Math.cos(kat), s=Math.sin(kat), kod='G'+nr.toString().padStart(4,'0');
    for(let d=-1;d<=1;d+=2) for(let k=-1;k<=1;k+=2) {
      napis(kod,k*2390,d>0?12946:1654,275,d,x,y,kat,c,s,false);
    }
    if(podwieszone) for(let k=-1;k<=1;k+=2)
      napis(celZaBrama21(o,nr,k),454*k,3567,1355,1,x,y,kat,c,s,true);
  }
  function wyslij(x,y) {
    let n=0;
    for(const p of lampy) {
      if(p.n>p.osie.count) throw new RangeError('Zbyt wiele tablic portów');
      p.mesh.position.set(x,y,0);
      p.mesh.updateMatrix();
      p.mesh.geometry.instanceCount=p.n;
      p.osie.needsUpdate=p.n>0;
      n+=p.t*p.n;
    }
    return n;
  }
  return {siatki,odnow,wpisz,wyslij};
}
