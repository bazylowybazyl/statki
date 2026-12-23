// Zieleńce klinowe i obramienia śródmiejskich skwerów. Oś X podąża
// za ulicą, Z jest normalną chodnika. Podłużny profil przy węźle
// obraca się razem z ulicą również na przewinięciu dzielnicy.
import { BufferGeometry, Float32BufferAttribute, MeshBasicNodeMaterial } from 'three/webgpu';
import { Fn, abs, attribute, clamp, cross, float, length, max,
  min, mix, positionGeometry, sin, smoothstep, step, vec3, vec4 } from 'three/tsl';
import { pasekTN } from './cienDzielnicy.js';
import { OSIE_MIASTA } from './materialMetropolii.js';
import { partia21 } from './daneDzielnic21.js';
import { zanikTrawnika } from './lodDomow21.js';
import { swiatloUlicy } from './swiatloUlicy.js';

function klomb() {
  const pos=[], indeks=[];
  // Dwa końce po łuku, od spodu zamknięte dopiero poniżej gruntu.
  for(let i=0;i<12;i++) {
    const kat=Math.PI*((i+.5)/6-.5), c=Math.cos(kat), s=Math.sin(kat);
    for(const z of [-1.4,0]) pos.push(c,s,z);
    const j=i*2, k=(j+2)%24;
    indeks.push(j,k,k+1,j,k+1,j+1);
    if(i>0 && i<11) indeks.push(1,j+1,k+1);
  }
  return new BufferGeometry().setAttribute('position',new Float32BufferAttribute(pos,3)).setIndex(indeks);
}

export function zielence21(L,mapa) {
  const mat=new MeshBasicNodeMaterial(), ulica=swiatloUlicy(L,mapa);
  mat.name='Terra Nova / rabaty i kamienne obrzeża parków';
  const a=attribute('miejsceTN','vec4'), b=attribute('osTN','vec4'), c=attribute('pionTN','vec4');
  const p=positionGeometry;
  mat.positionNode=Fn(()=>{
    ulica.ustaw(a.xyz,c.xyz);
    const x=p.x.mul(.66).add(step(0,p.x).sub(.5).mul(.68));
    const y=p.y.mul(.92).add(sin(x.mul(3.14)).mul(a.w.sub(.5)).mul(.153));
    const h=p.z.add(1.09);
    // Trawnik rośnie od środka na ostatnim odcinku swojego zasięgu, zamiast wyskakiwać cały (`lodDomow21.js`).
    const k=zanikTrawnika(a.xyz).oneMinus();
    return a.xyz.add(b.xyz.mul(x.mul(b.w).mul(k))).add(cross(c.xyz,b.xyz).mul(y.mul(c.w).mul(k))).add(c.xyz.mul(h));
  })();
  mat.colorNode=Fn(()=>{
    const swiatlo=ulica.swiatlo({ Z:c.xyz, n:c.xyz, K:.72, odblask:.36*.105, dawne:{ K:1, odblask:0 }, lampy:{ dal:.15 } });
    const jasnosc=swiatlo.natezenie(.19).add(swiatlo.walka), d=length(swiatlo.rel);
    const w=min(c.w,b.w.mul(.61));
    const dist=float(1).sub(length(p.xy)).mul(w);
    const brzeg=smoothstep(.35,1.04,dist).mul(smoothstep(-.04,0,p.z));
    const aleja=abs(p.x.add(p.y.mul(a.w.sub(.5)).mul(.41))).mul(b.w);
    const sciezka=smoothstep(1.12,1.36,aleja).oneMinus().mul(step(8,w));
    const szew=max(pasekTN(p.x.mul(b.w),1.46,.052),pasekTN(p.y.mul(c.w),.78,.057));
    const kamien=vec3(.373,.347,.297).mul(szew.mul(-.65).add(.89));
    const zielen=mix(vec3(.021,.082,.037),vec3(.106,.195,.054),a.w);
    const ton=sin(p.x.mul(14).add(p.y.mul(6))).mul(.092).mul(smoothstep(320,544,d).oneMinus());
    const trawa=zielen.mul(ton.add(.87)).mul(clamp(dist.mul(.137).add(.67),.4,1));
    const grunt=mix(kamien,trawa,brzeg.mul(sciezka.oneMinus()));
    const mosiadz=smoothstep(-.36,-.18,p.z).mul(smoothstep(-.16,-.05,p.z).oneMinus());
    const oprawa=pasekTN(p.x.mul(b.w),8,2.1).mul(mosiadz);
    const lampa=vec3(1,.468,.123).mul(oprawa.mul(.84).add(mosiadz.mul(.058)));
    return vec4(grunt.mul(jasnosc).add(lampa),1);
  })();
  return partia21('Zieleńce',klomb(),mat,2800,OSIE_MIASTA);
}
