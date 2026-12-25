// Najdalsza bryła ma sześć trójkątów niezależnie od liczby balkonów.
// Wierzchołki wybierają dwie ściany zwrócone ku kamerze i dach. Obrys,
// środek, wysokość i adres pozostają te same przy podmianie z TN2.
import * as T from 'three/webgpu';
import { Fn, If, abs, attribute, cameraWorldMatrix, cross, dot, float, fract, length, max, mix, modelViewMatrix,
  normalGeometry, normalize, positionGeometry, smoothstep, step, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { luminancjaWidocznosci } from '../slonce/cienCial.js';
import { widocznoscMiasta } from './cienTarasu21.js';
import { zostawZrodla } from '../swiatloZrodel.js';
import { pasekTN } from './cienDzielnicy.js';
import { cienSloncaPoziom } from './cienSlonca21.js';
import { maskaLod, progBrylyTSL, przenikanie, ujemne, widocznoscLod, zanikKonca } from './lodDomow21.js';
import { MIASTO_ZE_ZRODEL, OKNA_NOCY, OKNA_NOCY_GI, stykSciany, swiatloOtoczenia, zmienna } from './materialMetropolii.js';
import { miejscePlanu, osiePlanu } from './miejscePlanu.js';
import { GI, PRZED_SCIANA, nocnySpadek } from './odbiciaRingu.js';
import { swiatloRingu } from './swiatloRingu.js';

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
// `mapa` — plan miasta (cień zabudowy). `przenika` — wariant dla brył w pasie progu szczegółowości i przy końcu zasięgu
// (odrzucanie pikseli; `lodDomow21.js`).
export function materialSylwet21(L, mapa, przenika = false) {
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
  // Światło nieba i zabudowy oraz (w) cień domów: liczone w czterech rogach ściany tymi samymi wzorami co na elewacji TN2.
  // Ściana ma na ekranie kilka pikseli, a jasność zmienia się na niej prawie liniowo.
  const otoczenie=varyingProperty('vec4','vSylwetaOtoczenie'), walka=varyingProperty('vec3','vSylwetaWalka'), wspolne=swiatloRingu(), gi=wspolne.gi;
  mat.positionNode=Fn(()=>{
    const wOku=modelViewMatrix.mul(vec4(dom.xyz,1)).xyz.toVar();
    const oko=cameraWorldMatrix.mul(vec4(wOku,0)).xyz.negate().toVar();
    const strona=vec3(step(0,dot(X,oko)),step(0,dot(Y,oko)),1).mul(2).sub(1).toVar();
    const g=positionGeometry.mul(strona), n=normalGeometry.mul(strona);
    const odl=length(wOku).toVar();
    // Widoczność Słońca raz na bryłę (środek podstawy względem oka), nie na piksel.
    cienPlanety.assign(widocznoscMiasta(oko.negate()));
    const p=vec3(g.xy.mul(vec2(szer,gleb)).mul(.484),g.z.add(1).mul(.5).mul(wys)).toVar();
    const nS=zmienna(X.mul(n.x).add(Y.mul(n.y)).add(Z.mul(n.z)));
    const dzien=zmienna(luminancjaWidocznosci(cienPlanety).mul(smoothstep(-.13,.19,dot(Z,L))),float(0)), gora=dot(nS,Z).mul(.5).add(.5);
    const rel=zmienna(oko.negate()), {es,et}=osiePlanu(Z,rel), srodek=zmienna(miejscePlanu(rel),vec4(0));
    const wPlanie=v=>vec3(dot(v,es),dot(v,et),dot(v,Z)), rog=X.mul(p.x).add(Y.mul(p.y));
    const punkt=zmienna(vec3(srodek.xy.add(vec2(dot(rog,es),dot(rog,et))),mix(mix(float(1),wys.mul(.97),step(.5,g.z)),wys,step(.7,n.z))));
    const nPlanu=zmienna(wPlanie(nS)), o=wspolne.posrednie({ s:punkt.x, t:punkt.y, h:punkt.z, n:nPlanu, L:zmienna(wPlanie(L)), vis:cienPlanety, dzien, f:srodek.w, odl });
    const cien=float(0).toVar();
    If(gi.greaterThan(.001).and(dot(nS,L).greaterThan(0)),()=>{ cien.assign(cienSloncaPoziom(mapa,punkt,L,es,et.negate(),Z,0,{ rel:rel.add(rog).add(Z.mul(punkt.z)), n:nS, odl, naDachu:srodek.w.lessThan(-.5) })); });
    otoczenie.assign(vec4(swiatloOtoczenia({ gora, dzien, noc:float(1).sub(dzien.mul(.57)), widokNieba:float(.95), h:punkt.z, o, gi }),cien));
    // Wybuchy: raz na róg ściany, tym samym rachunkiem co na modelach, żeby światło nie urywało się na granicy modeli i brył.
    walka.assign(wspolne.walka(nS,zmienna(rel.add(X.mul(p.x)).add(Y.mul(p.y)).add(Z.mul(p.z))),{ s:punkt.x, t:punkt.y, h:punkt.z, n:nPlanu, f:srodek.w, es, et, Z, o, gi, odsun:PRZED_SCIANA }).mul(gi));
    if (przenika) {
      zanik.assign(vec2(mix(float(1),przenikanie(odl,progBrylyTSL(wys)),ujemne(dom.w)),
        zanikKonca(odl,wys,ujemne(c.w),ujemne(b.w))));
      p.mulAssign(widocznoscLod(zanik));
    }
    N.assign(nS);
    P.assign(p);
    return dom.xyz.add(X.mul(p.x)).add(Y.mul(p.y)).add(Z.mul(p.z));
  })();
  mat.colorNode=Fn(()=>{
    if (zanik) maskaLod(zanik);
    const n=normalize(N).toVar(), dach=step(.7,dot(n,Z));
    const s=fract(szer.mul(.371).add(wys.mul(.196))).toVar();
    // Rachunek `swiatloPortu(n, L, .68, .42, false)` z widocznością Słońca pod ręką (dzień ↔ noc).
    const widocznosc=vec3(cienPlanety).toVar(), padanie=max(0,dot(n,L)).toVar(), slonce=otoczenie.w.mul(GI.reszta.oneMinus()).oneMinus();
    // Dzień jak w materiale domów TN2: Słońce widoczne i nad lokalnym horyzontem parceli.
    const dzien=luminancjaWidocznosci(widocznosc).mul(smoothstep(-.13,.19,dot(Z,L))).toVar();
    // Barwy nocne dobrano pod stałe otoczenie dwa razy jaśniejsze niż światło domów TN2 w cieniu planety, dzienne o jedną piątą.
    const E=mix(widocznosc.mul(padanie.mul(.68).add(.42*.105)).add(.064),
      widocznosc.mul(padanie).mul(.68).mul(slonce).add(otoczenie.xyz.mul(dzien.mul(-.9).add(2.1))),gi);
    const witryna=smoothstep(-1,8,P.z).mul(float(1).sub(smoothstep(8,19,P.z)));
    const kondygnacje=pasekTN(P.z,14,2.1);
    const rog=max(abs(P.x).div(szer),abs(P.y).div(gleb));
    const wysokosc=P.z.div(max(1,wys));
    const panel=vec3(.143,.174,.198).mul(s.mul(.8).add(.76));
    const szklo=vec3(.033,.063,.078).add(panel.mul(kondygnacje.mul(.74)));
    const korona=panel.mul(mix(float(.49),1.18,step(.32,rog)));
    const led=mix(vec3(1,.465,.143),vec3(1.09,.548,.224).mul(nocnySpadek(P.z)),gi).mul(s.mul(.104).add(.032))
      .mul(kondygnacje.add(.43).add(witryna.mul(.58)));
    // ZA DNIA bryła jest uśrednionym domem TN2 (`materialMetropolii.js` z elewacją w dali): średnia barwa ścian
    // i dachów atlasu modeli (liniowo: ściana .425 .393 .362, dach .434 .422 .379) × ton egzemplarza × to samo światło
    // nieba, Słońca i poświaty × przyciemnienie przy gruncie. Dom przenika wtedy w bryłę bez zmiany barwy okolicy
    // (`lodDomow21.js`). W cieniu planety zostaje ciemne szkło z ciepłymi piętrami.
    const noc=float(1).sub(dzien.mul(.57));
    const swiatlo=otoczenie.xyz.add(widocznosc.mul(padanie).mul(.66).mul(mix(float(.9),slonce,gi)));
    const ton=mix(vec3(.34,.36,.38),vec3(.69,.634,.56),s);
    const styk=mix(vec3(smoothstep(0,28,P.z).mul(.66).add(.34)),stykSciany(P.z,dzien),gi);
    const okna=mix(vec3(...OKNA_NOCY),vec3(...OKNA_NOCY_GI).mul(nocnySpadek(P.z)),gi).mul(noc.add(.26)).mul(.9).mul(zostawZrodla(MIASTO_ZE_ZRODEL.okna)).add(vec3(.1,.15,.2).mul(dzien).mul(.045));
    const sciana=vec3(.425,.393,.362).mul(.85).mul(kondygnacje.mul(-.12).add(1)).mul(ton), scianaDnia=sciana.mul(swiatlo).mul(styk).add(okna);
    const pokrycie=vec3(.434,.422,.379).mul(.97).mul(mix(float(.94),1.04,step(.32,rog))).mul(ton), dachDnia=pokrycie.mul(swiatlo).mul(styk);
    // Dominanta (ujemna głębokość) jest bryłą wysokiej pierzei z Blendera, nie domu TN2: ochrowa ściana z rzędami
    // okien i piaskowy dach, jak jej model daleki, który zastępuje ok. 20 km od oka.
    const scianaD=vec3(.42,.27,.12).mul(s.mul(.5).add(.75)).mul(kondygnacje.mul(-.35).add(1)).mul(wysokosc.mul(.3).add(.7)), scianaDominanty=scianaD.mul(E);
    const dachD=vec3(.52,.42,.29).mul(s.mul(.4).add(.8)).mul(mix(float(.8),1.1,step(.32,rog))), dachDominanty=dachD.mul(E);
    const dominanta=ujemne(b.w);
    const dzienna=mix(mix(scianaDnia,scianaDominanty,dominanta),mix(dachDnia,dachDominanty,dominanta),dach);
    const nocna=mix(szklo.mul(wysokosc.mul(.72).add(.28)).mul(E).add(led),korona.mul(E),dach);
    const barwa=mix(mix(sciana,scianaD,dominanta),mix(pokrycie,dachD,dominanta),dach);
    return vec4(mix(nocna,dzienna,dzien).add(barwa.mul(walka)),1);
  })();
  return mat;
}
