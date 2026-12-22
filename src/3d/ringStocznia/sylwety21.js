// Najdalsza bryła ma sześć trójkątów niezależnie od liczby balkonów.
// Wierzchołki wybierają dwie ściany zwrócone ku kamerze i dach. Obrys,
// środek, wysokość i adres pozostają te same przy podmianie z TN2.
import * as T from 'three/webgpu';
import { Fn, abs, attribute, cameraWorldMatrix, cross, dot, float, fract, length, max, mix, modelViewMatrix,
  normalGeometry, normalize, positionGeometry, smoothstep, step, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { luminancjaWidocznosci, widocznoscSlonca3D } from '../slonce/cienCial.js';
import { pasekTN } from './cienDzielnicy.js';
import { maskaLod, progBrylyTSL, przenikanie, ujemne, widocznoscLod, zanikKonca } from './lodDomow21.js';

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
// `przenika` — wariant dla brył w pasie progu szczegółowości i przy końcu zasięgu (odrzucanie pikseli; `lodDomow21.js`).
export function materialSylwet21(L, przenika = false) {
  const mat=new T.MeshBasicNodeMaterial();
  mat.side=T.DoubleSide;
  mat.name='Terra Nova / odległe ulice'+(przenika?' · przenikanie':'');
  const dom=attribute('miejsceTN','vec4'), b=attribute('osTN','vec4'), c=attribute('pionTN','vec4');
  const X=b.xyz, Z=c.xyz, Y=cross(Z,X);
  const N=varyingProperty('vec3','vSylwetaN'), P=varyingProperty('vec3','vSylwetaP');
  // Wymiary bryły są w polach egzemplarza dodatnie; ZNAK niesie znaczniki przenikania (`lodDomow21.js`):
  // ujemna szerokość — dom ma bliźniaka z teksturą (TN2-0) w liście, ujemna głębokość — dominanta (zasięg z wysokości),
  // ujemna wysokość — dom na dachu tarasu (krótszy zasięg).
  const szer=abs(dom.w), gleb=abs(b.w), wys=abs(c.w);
  const zanik=przenika ? varyingProperty('vec2','vSylwetaZanik') : null, cienPlanety=varyingProperty('vec3','vSylwetaSlonce');
  mat.positionNode=Fn(()=>{
    const wOku=modelViewMatrix.mul(vec4(dom.xyz,1)).xyz.toVar();
    const oko=cameraWorldMatrix.mul(vec4(wOku,0)).xyz.negate().toVar();
    const strona=vec3(step(0,dot(X,oko)),step(0,dot(Y,oko)),1).mul(2).sub(1).toVar();
    const g=positionGeometry.mul(strona), n=normalGeometry.mul(strona);
    const odl=length(wOku).toVar();
    // Widoczność Słońca raz na bryłę (środek podstawy względem oka), nie na piksel.
    cienPlanety.assign(widocznoscSlonca3D(oko.negate()));
    const p=vec3(g.xy.mul(vec2(szer,gleb)).mul(.484),g.z.add(1).mul(.5).mul(wys)).toVar();
    if (przenika) {
      zanik.assign(vec2(mix(float(1),przenikanie(odl,progBrylyTSL(wys)),ujemne(dom.w)),
        zanikKonca(odl,wys,ujemne(c.w),ujemne(b.w))));
      p.mulAssign(widocznoscLod(zanik));
    }
    N.assign(X.mul(n.x).add(Y.mul(n.y)).add(Z.mul(n.z)));
    P.assign(p);
    return dom.xyz.add(X.mul(p.x)).add(Y.mul(p.y)).add(Z.mul(p.z));
  })();
  mat.colorNode=Fn(()=>{
    if (zanik) maskaLod(zanik);
    const n=normalize(N).toVar(), dach=step(.7,dot(n,Z));
    const s=fract(szer.mul(.371).add(wys.mul(.196))).toVar();
    // Rachunek `swiatloPortu(n, L, .68, .42, false)` z widocznością Słońca pod ręką (dzień ↔ noc).
    const widocznosc=vec3(cienPlanety).toVar();
    const E=widocznosc.mul(max(0,dot(n,L)).mul(.68).add(.42*.105)).add(.064);
    // Dzień jak w materiale domów TN2: Słońce widoczne i nad lokalnym horyzontem parceli.
    const dzien=luminancjaWidocznosci(widocznosc).mul(smoothstep(-.13,.19,dot(Z,L))).toVar();
    const witryna=smoothstep(-1,8,P.z).mul(float(1).sub(smoothstep(8,19,P.z)));
    const kondygnacje=pasekTN(P.z,14,2.1);
    const rog=max(abs(P.x).div(szer),abs(P.y).div(gleb));
    const wysokosc=P.z.div(max(1,wys));
    const panel=vec3(.143,.174,.198).mul(s.mul(.8).add(.76));
    const szklo=vec3(.033,.063,.078).add(panel.mul(kondygnacje.mul(.74)));
    const korona=panel.mul(mix(float(.49),1.18,step(.32,rog)));
    const led=vec3(1,.465,.143).mul(s.mul(.104).add(.032))
      .mul(kondygnacje.add(.43).add(witryna.mul(.58)));
    // ZA DNIA bryła jest uśrednionym domem TN2 (`materialMetropolii.js` z elewacją w dali): średnia barwa ścian
    // i dachów atlasu modeli (liniowo: ściana .425 .393 .362, dach .434 .422 .379) × ton egzemplarza × to samo światło
    // nieba, Słońca i poświaty × przyciemnienie przy gruncie. Dom przenika wtedy w bryłę bez zmiany barwy okolicy
    // (`lodDomow21.js`). W cieniu planety zostaje ciemne szkło z ciepłymi piętrami.
    const gora=dot(n,Z).mul(.5).add(.5);
    const noc=float(1).sub(dzien.mul(.57));
    const swiatlo=vec3(.056,.083,.123).mul(gora.mul(.61).add(.39)).mul(dzien).mul(.95)
      .add(widocznosc.mul(max(0,dot(n,L))).mul(.66*.9))
      .add(vec3(.014,.019,.027)).add(vec3(.039,.017,.007).mul(noc));
    const ton=mix(vec3(.34,.36,.38),vec3(.69,.634,.56),s);
    const styk=smoothstep(0,28,P.z).mul(.66).add(.34);
    const okna=vec3(.044,.018,.006).mul(noc.add(.26)).mul(.9).add(vec3(.1,.15,.2).mul(dzien).mul(.045));
    const scianaDnia=vec3(.425,.393,.362).mul(.85).mul(kondygnacje.mul(-.12).add(1)).mul(ton).mul(swiatlo).mul(styk).add(okna);
    const dachDnia=vec3(.434,.422,.379).mul(.97).mul(mix(float(.94),1.04,step(.32,rog))).mul(ton).mul(swiatlo).mul(styk);
    // Dominanta (ujemna głębokość) jest bryłą wysokiej pierzei z Blendera, nie domu TN2: ochrowa ściana z rzędami
    // okien i piaskowy dach, jak jej model daleki, który zastępuje ok. 20 km od oka.
    const scianaDominanty=vec3(.42,.27,.12).mul(s.mul(.5).add(.75)).mul(kondygnacje.mul(-.35).add(1)).mul(wysokosc.mul(.3).add(.7)).mul(E);
    const dachDominanty=vec3(.52,.42,.29).mul(s.mul(.4).add(.8)).mul(mix(float(.8),1.1,step(.32,rog))).mul(E);
    const dominanta=ujemne(b.w);
    const dzienna=mix(mix(scianaDnia,scianaDominanty,dominanta),mix(dachDnia,dachDominanty,dominanta),dach);
    const nocna=mix(szklo.mul(wysokosc.mul(.72).add(.28)).mul(E).add(led),korona.mul(E),dach);
    return vec4(mix(nocna,dzienna,dzien),1);
  })();
  return mat;
}
