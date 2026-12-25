// Oprawy, plamy światła i cienie na drogach. Jedna partia latarni
// w promieniu widoku. Rozstaw wynika z planu jezdni także na zakrętach.
import * as T from 'three/webgpu';
import { Fn, abs, attribute, clamp, cross, dot, float, length, max, mix, modelViewMatrix, positionGeometry,
  smoothstep, step, vec2, vec3, vec4 } from 'three/tsl';
import { partia21 } from './daneDzielnic21.js';
import { OSIE_MIASTA } from './materialMetropolii.js';
import { pozycjaWzglOka, luminancjaWidocznosci } from '../slonce/cienCial.js';
import { widocznoscMiasta } from './cienTarasu21.js';

function bryla() {
  const pos=[], indeks=[], metal=[];
  // Odlew w kształcie litery Y z dwoma mlecznymi kloszami.
  function belka(y0,z0,y1,z1,w0,w1,d,barwa) {
    const n=pos.length/3, l=Math.hypot(y0-y1,z0-z1);
    const y=(z1-z0)/l, z=(y0-y1)/l;
    for(const [a,b,r] of [[y0,z0,w0],[y1,z1,w1]]) {
      for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
        pos.push(d*u,a+y*r*v,b+z*r*v);
        metal.push(barwa);
      }
    }
    for(let i=0;i<4;i++) {
      const a=n+i, b=n+(i+1)%4;
      indeks.push(a,b,b+4,a,b+4,a+4);
    }
    indeks.push(n+4,n+5,n+6,n+4,n+6,n+7);
  }
  belka(0,-.08,0,1.4,.512,.368,.39,0);
  belka(0,1.4,0,9.52,.207,.158,.155,1);
  for(const s of [-1,1]) {
    belka(0,8.35,s*1.83,10.5,.269,.18,.18,2);
    belka(s*1.72,10.48,s*4.46,10.48,.234,.137,.42,0);
    belka(s*1.69,10.22,s*4.31,10.22,.169,.113,.344,3);
  }
  return new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(pos,3))
    .setAttribute('oprawaTN',new T.Float32BufferAttribute(metal,1)).setIndex(indeks);
}

export function ustawOprawy21() {
  const mat=new T.MeshBasicNodeMaterial();
  mat.name='Terra Nova / aleje';
  const a=attribute('miejsceTN','vec4'), b=attribute('osTN','vec4'), c=attribute('pionTN','vec4');
  const typ=attribute('oprawaTN','float');
  mat.positionNode=Fn(()=>{
    const p=positionGeometry;
    return a.xyz.add(b.xyz.mul(p.x).add(cross(c.xyz,b.xyz).mul(p.y)).add(c.xyz.mul(p.z)).mul(a.w));
  })();
  mat.colorNode=Fn(()=>{
    const podstawa=vec3(.039,.052,.059);
    const slup=mix(podstawa,vec3(.485,.295,.118),step(.5,typ));
    const oprawa=mix(slup,vec3(.752,.703,.599),step(1.5,typ));
    const blask=vec3(3.21,1.85,.768).mul(float(1).add(b.w.mul(.4)));
    const gora=clamp(positionGeometry.z.mul(.067).add(.2),0,1);
    return vec4(mix(oprawa.mul(gora),blask,step(2.5,typ)),1);
  })();
  return partia21('Latarnie',bryla(),mat,3400,OSIE_MIASTA);
}

// Przylegają do nawierzchni w tej samej lokalnej ramie co pojazd.
// Zmiana koloru lub długości pojazdu nie wymaga następnego bufora.
export function swiatlaAut21(auta,L) {
  const mat=new T.MeshBasicNodeMaterial({ transparent:true, depthWrite:false });
  mat.name='Terra Nova / odbicia na asfalcie';
  const a=attribute('miejsceTN','vec4'), b=attribute('osTN','vec4'), c=attribute('pionTN','vec4');
  const punkt=positionGeometry;
  const p=vec2(punkt.x.mul(11.9).add(5.1),punkt.y.mul(4.5));
  mat.positionNode=Fn(()=>{
    const x=p.x.add(a.w.sub(1).mul(3).mul(smoothstep(-1,1,p.x).mul(2).sub(1)));
    const rozmiar=smoothstep(1370,1980,length(modelViewMatrix.mul(vec4(a.xyz,1)).xyz)).oneMinus();
    return a.xyz.add(b.xyz.mul(x).add(cross(c.xyz,b.xyz).mul(p.y)).mul(rozmiar)).add(c.xyz.mul(.098));
  })();
  mat.colorNode=Fn(()=>{
    const r=pozycjaWzglOka().toVar();
    const d=length(r);
    const noc=luminancjaWidocznosci(widocznoscMiasta(r)).mul(max(0,dot(L,c.xyz))).oneMinus();
    const aa=abs(p.y), przod=smoothstep(2.64,4.24,p.x);
    const reflektor=abs(aa.sub(.86));
    const promien=clamp(p.x.sub(2.72).mul(.16).add(.82),.2,3);
    const bialy=smoothstep(.07,1.3,reflektor.div(promien)).oneMinus()
      .mul(smoothstep(3,16.9,p.x).oneMinus()).mul(przod);
    const tylny=smoothstep(.09,1.22,reflektor).oneMinus().mul(smoothstep(-6.66,-3.47,p.x))
      .mul(smoothstep(-3.2,-2.61,p.x).oneMinus());
    const cien=smoothstep(2.51,3.8,abs(p.x)).oneMinus().mul(smoothstep(.99,1.93,aa).oneMinus());
    const moc=bialy.mul(.21).add(tylny.mul(.27)).mul(noc.mul(.76).add(.24));
    const odcien=vec3(.673,.826,.986).mul(bialy).add(vec3(.976,.055,.014).mul(tylny));
    const alfa=moc.add(cien.mul(.53)).mul(smoothstep(710,1760,d).oneMinus());
    return vec4(odcien,alfa);
  })();
  const lampy=partia21('Odbicia',new T.PlaneGeometry(2,2),mat,1,OSIE_MIASTA,true);
  for(const k of OSIE_MIASTA) lampy.mesh.geometry.setAttribute(k,auta.mesh.geometry.attributes[k]);
  lampy.mesh.renderOrder=-1;
  lampy.wyslij=(x,y)=>{
    lampy.mesh.position.set(x,y,0);
    lampy.mesh.updateMatrix();
    lampy.mesh.geometry.instanceCount=lampy.n=auta.n;
  };
  return lampy;
}
