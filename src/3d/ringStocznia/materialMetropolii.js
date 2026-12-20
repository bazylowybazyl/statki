// Instancje osadzone w lokalnej ramie przy ulicy. Budynki małej skali
// korzystają z tych samych trzech siatek i powierzchni co Terra Nova TN2.
import * as T from 'three/webgpu';
import { Fn, If, abs, attribute, clamp, cross, dFdx, dFdy, dot, float, floor, fract, int, length, sin,
  max, mix, normalGeometry, normalize, positionGeometry, pow, smoothstep, step, storage,
  texture, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { luminancjaWidocznosci, pozycjaWzglOka, widocznoscSlonca3D } from '../slonce/cienCial.js';
import { POCZATKI, TROJKATY, odpakujTN } from '../haloRing/terraNova/modele.js';
import { fasada } from '../haloRing/terraNova/elewacja.js';
import { powierzchniaDrzewa, wierzcholekDrzewa } from '../haloRing/terraNova/drzewa.js';
import { biuraTN, mapaBiurTN } from './biuraTN.js';
import { cienDzielnicy, pasekTN } from './cienDzielnicy.js';
import { PLAN_TN } from '../../game/ringStocznia/dzielnice21.js';
import { blachaTN } from './mapyStoczni.js';

export const OSIE_MIASTA = ['miejsceTN','osTN','pionTN'];
export const OSIE_PARCELI = [...OSIE_MIASTA,'adresPlanu'];

export function geometriaTN2(lod) {
  const n = TROJKATY[lod]*3, a = new Float32Array(3*n);
  for (let i=0;i<n;++i) {
    a[3*i]=POCZATKI[lod]+i;
    a[3*i+1]=n;
  }
  return new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(a,3));
}

export function materialMetropolii(L, typ, mapa, tn2) {
  const mat = new T.MeshBasicNodeMaterial();
  mat.name = 'Terra Nova / '+typ;
  const dom=typ==='TN2', las=typ==='drzewa', duzy=!dom && !las;
  const dane=dom ? new T.StorageBufferAttribute(tn2.dane,4) : null;
  const biblioteka=dom ? storage(dane,'vec4',dane.count).toReadOnly().setName('budynki21') : null;
  const lokale=duzy ? mapaBiurTN():null, metal=duzy ? blachaTN():null;
  mat.addEventListener('dispose',()=>{
    if (dom) tn2.atlas.dispose();
    if (duzy) { lokale.dispose(); metal.dispose(); }
  });
  const a=attribute('miejsceTN','vec4'), b=attribute('osTN','vec4'), c=attribute('pionTN','vec4');
  const P=varyingProperty('vec3','vMiastoLokalnie'), n=varyingProperty('vec3','vMiastoNormalna');
  const daneUV=varyingProperty('vec2','vMiastoProjekcja'), aux=varyingProperty('vec4','vMiastoParametry');
  const X=b.xyz, Z=c.xyz, Y=cross(Z,X);
  const danePlanu=attribute('adresPlanu','vec4');
  const plan=duzy ? mix(danePlanu,vec4(.5,.8,1,0),step(a.w,-1.5)) : danePlanu;
  mat.positionNode=Fn(()=>{
    const g=positionGeometry;
    if (dom) {
      const v=biblioteka.element(int(g.x.add(a.w.mul(g.y)))).toVar();
      const f=odpakujTN(v.w);
      P.assign(v.xyz);
      n.assign(f.normalna);
      daneUV.assign(f.uv);
      aux.assign(vec4(a.w,b.w,floor(c.w),fract(c.w).mul(1024)));
    } else if (las) {
      const r=wierzcholekDrzewa(g,normalGeometry,a,vec4(b.w,b.w.mul(.92),c.w,0));
      P.assign(r.p); n.assign(r.n);
      daneUV.assign(vec2(b.w,c.w));
      aux.assign(r.dane);
    } else {
      P.assign(g.mul(vec3(max(.03,b.w),max(.03,c.w),mix(float(1),a.w,step(.01,a.w))))); n.assign(normalGeometry);
    }
    let yz=P.yz;
    if (duzy) {
      // Lokalne pole UV jest wolne dla ekspresu. W nim są dwa wektory
      // przesunięć do osi toru w poprzek normalnej i wzdłuż normalnej.
      const t=P.x.mul(1/73).mul(step(a.w,-1.5));
      yz=yz.add(danePlanu.xy.mul(t)).add(danePlanu.zw.mul(t.mul(t)));
    }
    return a.xyz.add(X.mul(P.x)).add(Y.mul(yz.x)).add(Z.mul(yz.y));
  })();
  mat.colorNode=Fn(()=>{
    const N=normalize(X.mul(n.x).add(Y.mul(n.y)).add(Z.mul(n.z))).toVar();
    const rel=pozycjaWzglOka().toVar();
    const V=normalize(rel.negate()).toVar();
    const vis=widocznoscSlonca3D(rel).toVar();
    const dzien=luminancjaWidocznosci(vis).mul(smoothstep(-.13,.19,dot(Z,L))).toVar();
    const noc=float(1).sub(dzien.mul(.57)).toVar();
    const gora=dot(N,Z).mul(.5).add(.5).toVar();
    const Xs=X.mul(plan.z).add(Y.mul(plan.w)).toVar();
    const Ys=Y.mul(plan.z).sub(X.mul(plan.w)).toVar();
    const proj=vec2(dot(P.xy,vec2(plan.z,plan.w.negate())),dot(P.xy,plan.wz));
    const uv=plan.xy.add(proj.div(vec2(PLAN_TN.L,PLAN_TN.W)));
    const cien=cienDzielnicy(mapa,uv,L,Xs,Ys,Z,P.z,duzy).toVar();
    const widokNieba=float(1).sub(cien.mul(.45));
    const niebo=vec3(.056,.083,.123).mul(gora.mul(.61).add(.39)).mul(dzien).mul(widokNieba);
    const slonce=vis.mul(max(0,dot(N,L))).mul(.66).mul(cien.mul(-.87).add(1));
    const poswiata=vec3(.014,.019,.027).add(vec3(.039,.017,.007).mul(noc));
    const swiatlo=niebo.add(slonce).add(poswiata).toVar();
    if (duzy) {
      // Ogrody i ekspres są różnymi instancjami tej samej powierzchni metalu.
      // Wartość ujemna w polu skali oznacza foyer (-1) oraz tabor (-2).
      // Rozsył zgodny z rytmem latarni, podłużnych świetlików i świateł toru.
      const peron=step(-1.5,a.w).mul(step(a.w,-.5));
      const kolej=step(a.w,-1.5);
      const lampa=fract(P.x.add(202).mul(1/23.65).add(.5)).sub(.5);
      const kolo=vec2(lampa.mul(19),P.y.sub(78).mul(.61));
      const odblask=float(1).div(dot(kolo,kolo).mul(.054).add(1));
      const klosz=smoothstep(1,12,P.z).mul(smoothstep(23,51,P.z).oneMinus());
      const korona=smoothstep(-29,46,P.y);
      const podDachem=klosz.mul(korona.mul(.69).add(.5)).mul(odblask.mul(.83).add(.43));
      const sufit=smoothstep(8.6,11.4,P.z).oneMinus().mul(.15);
      const podswietlenie=smoothstep(14,17,P.z).mul(smoothstep(27,39,P.z).oneMinus())
        .mul(float(1).sub(smoothstep(44,55,abs(P.y.sub(39)))));
      const sciezka=pasekTN(P.x.add(202),23.65,7.36);
      swiatlo.addAssign(vec3(.27,.204,.089).mul(podswietlenie).mul(peron).mul(sciezka.add(.19)));
      const lampy=peron.mul(podDachem.mul(.61).add(sufit).add(.073));
      const sklad=kolej.mul(gora.mul(.71).add(.34));
      swiatlo.addAssign(vec3(1,.51,.167).mul(lampy).mul(noc.mul(.82).add(.45)));
      swiatlo.addAssign(vec3(.683,.466,.304).mul(sklad));
    }
    if (dom || las) {
      const f=dom ? fasada(P,n,texture(tn2.atlas,daneUV).toVar(),aux,noc,V,N,Z,dzien,L,vis)
        : powierzchniaDrzewa(P,n,daneUV,vec4(0,aux.z.mul(67).add(63),aux.z.mul(27).add(137),aux.z.mul(13).add(56)),aux,N,V,L,dzien,noc);
      const styk=smoothstep(0,dom?28:7,P.z).mul(.66).add(.34);
      const barwa=f.albedo.mul(swiatlo).mul(styk).toVar();
      if (dom) {
        // W panoramie ziemskiej elewacje matowieją od spodu. Z wysoka
        // zostają ciemne dachy z jaśniejszym obrzeżem i bursztynowe piętra.
        const front=step(n.z,.67);
        const ton=mix(vec3(.34,.36,.38),vec3(.69,.634,.56),fract(aux.w.mul(.021)));
        const pietro=smoothstep(1,11,P.z).mul(smoothstep(4,17,P.z).oneMinus());
        const okna=vec3(.044,.018,.006).mul(front).mul(pietro.add(.52)).mul(noc.add(.26));
        barwa.assign(barwa.mul(ton).add(f.emisja.mul(vec3(1.17,.943,.69))).add(okna));
      } else {
        const park=step(a.w,-.01);
        const cieplo=vec3(1,.76,.29).mul(.43).mul(smoothstep(0,5,P.z)).mul(park);
        barwa.assign(barwa.add(f.albedo.mul(cieplo)).mul(vec3(.81,1.03,.62)).add(f.emisja));
      }
      return vec4(barwa,1);
    }
    const kolor=attribute('color','vec4');
    const F=pow(clamp(dot(N,V),0,1).oneMinus(),4).toVar();
    const H=normalize(V.add(L)).toVar();
    const spojrzenie=vec3(dot(V,X),dot(V,Y),dot(V,Z));
    const dx=dFdx(P).toVar(),dy=dFdy(P).toVar();
    const u=mix(P.xz,P.yz,step(abs(n.y),abs(n.x)));
    const metalUV=mix(u,P.xy,step(.6,abs(n.z))).mul(1/382).toVar();
    const plyta=texture(metal,metalUV).toVar();
    const odbicie=pow(max(0,dot(N,H)),48).mul(.26);
    const wypelnienie=vec3(.018,.034,.056).mul(F).add(vis.mul(odbicie).mul(cien.oneMinus()));
    const r=kolor.rgb.mul(swiatlo).mul(plyta.r.mul(.68).add(.62)).add(wypelnienie).toVar();
    // Rzadsze listowie na brzegu korony i drobne plamki światła.
    // Z dala pokrycie wraca do ciągłej bryły.
    const plama=floor(P.mul(3.43)).toVar();
    const los=fract(sin(dot(plama,vec3(4.723,12.87,42.57))).mul(17329.381));
    const lisciasty=step(kolor.r.mul(1.18),kolor.g).mul(step(kolor.b.mul(1.38),kolor.g))
      .mul(step(kolor.a,.024)).mul(step(.064,kolor.g));
    const lisc=smoothstep(.145,.57,length(dx).min(length(dy))).oneMinus().mul(lisciasty);
    const podszyt=vec3(.036,.054,.009).mul(noc).mul(lisciasty);
    r.assign(r.mul(mix(float(1),los.mul(.41).add(.81),lisc)).add(podszyt));
    // Sklepy mają wysokie witryny z listwami wewnątrz i drugim planem
    // przesuwającym się za szybą w zależności od miejsca obserwacji.
    const witraz=vec2(P.x,P.z);
    const planWitryny=witraz.add(spojrzenie.xz.mul(2.36));
    const rama=max(pasekTN(P.x,2.38,.137),pasekTN(P.z.sub(1.34),4.39,.24));
    const poziom=fract(planWitryny.y.sub(1.48).div(4.31));
    const polki=pasekTN(planWitryny.y,1.93,.16).mul(pasekTN(planWitryny.x,7.3,4.78));
    const szyld=pasekTN(planWitryny.x,11.31,7.14).mul(pasekTN(planWitryny.y.sub(.32),4.2,.72));
    const sklep=vec3(1,.437,.116).mul(smoothstep(.03,.93,poziom).mul(.401).add(.116)
      .add(polki.mul(.31)).add(szyld.mul(.79))).mul(float(1).sub(rama.mul(.86)));
    If(abs(kolor.a.sub(.35)).lessThan(.03),()=>{
      const parter=step(-1.5,a.w).mul(step(a.w,-.5)).mul(smoothstep(13,17,P.z).oneMinus());
      const witryna=sklep.mul(parter);
      const okna=biuraTN(P,n,spojrzenie,F,swiatlo.add(.22),lokale,dx,dy).add(witryna)
        .add(wypelnienie.mul(.55)).add(vec3(.006,.017,.024).mul(gora));
      r.assign(mix(okna,vec3(.156,.124,.091).mul(swiatlo),smoothstep(.72,.96,n.z)));
    });
    const zebro=pasekTN(P.x,20.23,.62), listwa=pasekTN(P.z,5.75,.28);
    If(abs(kolor.a.sub(.47)).lessThan(.026),()=>{
      // Miedziane żebra oraz korony drzew za taflami oranżerii.
      const refleks=vec3(.18,.31,.375).mul(F).add(odbicie.mul(vis));
      const u=vec2(P.x,P.y.add(P.z.mul(.82))).mul(.028);
      const ogrod=texture(metal,vec2(0)).sample(u).grad(dx.xy.mul(.028),dy.xy.mul(.028)).toVar();
      const rach=fract(P.x.mul(.013)).toVar();
      const lampa=smoothstep(.22,.49,abs(rach.sub(.5))).mul(smoothstep(.34,.59,ogrod.r));
      const okap=smoothstep(.3,.98,abs(n.z)).oneMinus();
      const panele=max(listwa,zebro).mul(.69);
      const pomarancz=vec3(1,.466,.128);
      const sztuczne=lampa.mul(.81).add(ogrod.r.mul(.26)).add(.074).mul(okap.mul(.89).add(.11));
      const wyp=vec3(.017,.056,.075).mul(swiatlo.add(.28))
        .add(pomarancz.mul(sztuczne).mul(noc.add(.61)))
        .add(vec3(.076,.056,.028).mul(ogrod.r));
      r.assign(mix(wyp.add(refleks),vec3(.049,.04,.019),panele));
    });
    If(kolor.a.greaterThan(.55),()=>{
      const emisja=mix(float(.55),1.57,step(.77,kolor.a));
      r.assign(kolor.rgb.mul(emisja.add(step(.98,kolor.a).mul(1.09))));
    });
    return vec4(r,1);
  })();
  return mat;
}

// Oddzielne zamknięte poszycie z Blendera tylko dla widocznych ogrodów
// pierwszego planu. Wnętrza i łuki są nieprzezroczyste i zapisują głębię.
// W dalekim LOD przęsła dostają barwę zbiorczą, bez dodatkowego rysowania.
export function szkloGalerii21(L) {
  const mat=new T.MeshBasicNodeMaterial({ transparent:true, depthWrite:false });
  mat.name='Terra Nova / tafle nad aleją';
  const a=attribute('miejsceTN','vec4'), b=attribute('osTN','vec4'), c=attribute('pionTN','vec4');
  const X=b.xyz, Z=c.xyz, Y=cross(Z,X);
  mat.positionNode=Fn(()=>{
    const p=positionGeometry;
    return a.xyz.add(X.mul(p.x)).add(Y.mul(p.y)).add(Z.mul(p.z));
  })();
  mat.colorNode=Fn(()=>{
    const p=positionGeometry, n=normalGeometry;
    const N=normalize(X.mul(n.x).add(Y.mul(n.y)).add(Z.mul(n.z))).toVar();
    const rel=pozycjaWzglOka().toVar();
    const V=normalize(rel.negate()).toVar();
    const vis=widocznoscSlonca3D(rel).toVar();
    const nv=clamp(dot(N,V),0,1).toVar();
    const f=pow(nv.oneMinus(),3.4).toVar();
    const R=N.mul(nv.mul(2)).sub(V).toVar();
    const v=dot(R,Z).toVar(), u=dot(R,X).mul(270).add(p.x);
    const tafla=pasekTN(p.x,5.057,.173);
    const rygle=pasekTN(p.z.add(p.y.mul(.176)),5.08,.136);
    const portal=pasekTN(p.x,20.23,.52);
    const krokwie=max(rygle,tafla);
    const szkliwo=fract(sin(dot(floor(vec2(p.x,p.z).div(5.057)),vec2(17.81,31.29))).mul(5143.15));
    const odbityPas=pasekTN(v.mul(125).add(p.z),38,2.1);
    const odbitePiony=pasekTN(u,49,9.3);
    const arkady=smoothstep(-.77,.04,v).mul(smoothstep(.04,.31,v).oneMinus());
    const cieple=vec3(1,.477,.136);
    const srebro=vec3(.164,.298,.352).mul(smoothstep(.016,.86,v));
    const widok=srebro.add(cieple.mul(arkady).mul(odbityPas.mul(.39).add(odbitePiony.mul(.21))));
    const refleks=vis.mul(pow(max(0,dot(R,L)),405)).mul(4.5);
    const zlotyBrzeg=pasekTN(p.x.add(.21),20.23,.156);
    const slupki=max(portal,krokwie);
    const kolor=vec3(.013,.052,.069).add(widok.mul(f.mul(1.26).add(.67)))
      .mul(szkliwo.mul(.42).add(.79)).add(refleks);
    const nit=mix(vec3(.043,.037,.021),vec3(.418,.257,.111),zlotyBrzeg);
    const szklo=mix(kolor,nit,slupki);
    const alfa=clamp(f.mul(.62).add(.237).add(slupki.mul(.68)),.16,.96);
    return vec4(szklo,alfa);
  })();
  return mat;
}

// Łagodny cień kontaktowy pod koroną. Bufor współdzielony z roślinami,
// więc zmiana LOD albo demontaż nie zostawia śladów bez drzew.
export function cienRoslin21(L) {
  const mat=new T.MeshBasicNodeMaterial({ transparent:true, depthWrite:false });
  mat.name='Terra Nova / cienie koron';
  const a=attribute('miejsceTN','vec4'), b=attribute('osTN','vec4'), c=attribute('pionTN','vec4');
  const q=positionGeometry;
  const X=b.xyz, Z=c.xyz, Y=cross(Z,X);
  mat.positionNode=Fn(()=>{
    const przesuniecie=vec2(dot(L,X),dot(L,Y)).mul(-.36).mul(smoothstep(.04,.44,dot(L,Z)));
    const rozmiar=q.xy.add(przesuniecie).mul(b.w);
    const h=mix(float(.698),.12,step(a.w,-.02));
    return a.xyz.add(X.mul(rozmiar.x)).add(Y.mul(rozmiar.y)).add(Z.mul(h));
  })();
  mat.colorNode=Fn(()=>{
    const l=length(q.xy).toVar();
    const cieply=step(a.w,-.02);
    const maska=smoothstep(.075,.81,l).oneMinus().mul(.48).add(smoothstep(.01,.29,l).oneMinus().mul(.21));
    return vec4(vec3(.006,.009,.012),maska.mul(cieply.mul(.26).add(.72)));
  })();
  return mat;
}
