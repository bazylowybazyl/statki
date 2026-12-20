// Najdalsza bryła ma sześć trójkątów niezależnie od liczby balkonów.
// Wierzchołki wybierają dwie ściany zwrócone ku kamerze i dach. Obrys,
// środek, wysokość i adres pozostają te same przy podmianie z TN2.
import * as T from 'three/webgpu';
import { Fn, abs, attribute, cameraWorldMatrix, cross, dot, float, fract, max, mix, modelViewMatrix,
  normalGeometry, normalize, positionGeometry, smoothstep, step, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { swiatloPortu } from '../swiatloKanalu.js';
import { pasekTN } from './cienDzielnicy.js';

export function geometriaSylwety21() {
  const pos=[],n=[],ix=[];
  for(let i=0;i<3;i++) {
    for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      const p=[1,x,y], m=[1,0,0];
      for(let j=0;j<3;j++) {
        pos.push(p[(j+3-i)%3]);
        n.push(m[(j+3-i)%3]);
      }
    }
    const a=4*i;
    ix.push(a,a+1,a+2,a,a+2,a+3);
  }
  return new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(pos,3))
    .setAttribute('normal',new T.Float32BufferAttribute(n,3)).setIndex(ix);
}
export function materialSylwet21(L) {
  const mat=new T.MeshBasicNodeMaterial();
  mat.side=T.DoubleSide;
  mat.name='Terra Nova / odległe ulice';
  const dom=attribute('miejsceTN','vec4'), b=attribute('osTN','vec4'), c=attribute('pionTN','vec4');
  const X=b.xyz, Z=c.xyz, Y=cross(Z,X);
  const N=varyingProperty('vec3','vSylwetaN'), P=varyingProperty('vec3','vSylwetaP');
  mat.positionNode=Fn(()=>{
    const oko=cameraWorldMatrix.mul(vec4(modelViewMatrix.mul(vec4(dom.xyz,1)).xyz,0)).xyz.negate().toVar();
    const strona=vec3(step(0,dot(X,oko)),step(0,dot(Y,oko)),1).mul(2).sub(1).toVar();
    const g=positionGeometry.mul(strona), n=normalGeometry.mul(strona);
    const p=vec3(g.xy.mul(vec2(dom.w,b.w)).mul(.484),g.z.add(1).mul(.5).mul(c.w)).toVar();
    N.assign(X.mul(n.x).add(Y.mul(n.y)).add(Z.mul(n.z)));
    P.assign(p);
    return dom.xyz.add(X.mul(p.x)).add(Y.mul(p.y)).add(Z.mul(p.z));
  })();
  mat.colorNode=Fn(()=>{
    const n=normalize(N), dach=step(.7,dot(n,Z));
    const s=fract(dom.w.mul(.371).add(c.w.mul(.196))).toVar();
    const E=swiatloPortu(n,L,.68,float(.42),false).add(.064);
    const witryna=smoothstep(-1,8,P.z).mul(float(1).sub(smoothstep(8,19,P.z)));
    const kondygnacje=pasekTN(P.z,14,2.1);
    const rog=max(abs(P.x).div(dom.w),abs(P.y).div(b.w));
    const wysokosc=P.z.div(max(1,c.w));
    const panel=vec3(.143,.174,.198).mul(s.mul(.8).add(.76));
    const szklo=vec3(.033,.063,.078).add(panel.mul(kondygnacje.mul(.74)));
    const korona=panel.mul(mix(float(.49),1.18,step(.32,rog)));
    const led=vec3(1,.465,.143).mul(s.mul(.104).add(.032))
      .mul(kondygnacje.add(.43).add(witryna.mul(.58)));
    const kolor=mix(szklo.mul(E).mul(wysokosc.mul(.72).add(.28)).add(led),korona.mul(E),dach);
    return vec4(kolor,1);
  })();
  return mat;
}
