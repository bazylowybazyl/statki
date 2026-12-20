// Rzut nawierzchni jest wspólny dla otwartych ogrodów i pionowej dzielnicy.
// W kierunku s przechodzimy przez te same przekroje co domy i tory.
// W kierunku t docieramy od kanału aż do podsufitki, okapu, dachu i pancerza.
import * as T from 'three/webgpu';
import { Fn, If, abs, attribute, clamp, cross, dFdx, dFdy, dot, float, floor, fract, fwidth, log2,
  length, max, min, mix, normalize, positionGeometry, smoothstep, step, texture, vec2, vec3, vec4 } from 'three/tsl';
import { PLAN_TN as P, przekrojMiasta21, wPorcie21, pasmo21, krawedzTarasu21 } from '../../game/ringStocznia/dzielnice21.js';
import { cienDzielnicy, pasekTN, wysokoscDachu } from './cienDzielnicy.js';
import { swiatloPortu } from '../swiatloKanalu.js';
import { pozycjaWzglOka } from '../slonce/cienCial.js';

// Odległy stok zajmuje od kilku do kilkudziesięciu pikseli na kwartał.
// Standardowa pochodna UV przy obserwacji wzdłuż drogi scalała całe
// kwartały. Ograniczony poziom mipmap i kilka próbek w stronę oka
// zachowują krawędzie dachów oraz osłonięte przez nie okna.
function dalszeUlice(mapa,uv,odl,V,N,X,Y,E,kolor) {
  const dal=smoothstep(7100,18600,odl);
  If(odl.greaterThan(7100),()=>{
    const pole=texture(mapa,vec2(0));
    const lod=clamp(log2(odl.mul(1/9340)),.33,2.95).toVar();
    const tex=pole.sample(uv).level(lod).toVar();
    // Niebieski kanał jest nocnym rzutem ulic oraz elewacji. Główne
    // jezdnie mają pas 55–62, dachy nie przekraczają 43 (skala 0–255).
    // Po odfiltrowaniu dachów zostaje przebieg dróg z rzeczywistego
    // planu miasta. Druga próbka obejmuje cały kwartał przy tym samym UV.
    const rejon=pole.sample(uv).level(lod.add(2.6)).toVar();
    const jezdnia=float(1).sub(smoothstep(.04,.185,tex.a));
    const szlak=smoothstep(.073,.181,tex.b).mul(jezdnia).toVar();
    const gestosc=smoothstep(.039,.167,rejon.a).toVar();
    const kuOku=normalize(V).toVar();
    const poziom=vec2(dot(kuOku,X),dot(kuOku,Y).negate()).toVar();
    const kat=max(.115,dot(kuOku,N)).toVar();
    const krok=poziom.div(vec2(P.L,P.W)).toVar();
    const budynek=wysokoscDachu(tex.a).toVar();
    const sciana=float(0).toVar(), okna=float(0).toVar();
    const rzut=max(0,dot(poziom,poziom));
    const swieci=tex.b.toVar();
    for(const d of [14,33,61,97,145,204]) {
      const t=pole.sample(uv.add(krok.mul(d))).level(lod).toVar();
      const h=wysokoscDachu(t.a).toVar();
      const wys=kat.mul(d);
      const widac=smoothstep(-3,6,h.sub(wys)).mul(smoothstep(7,22,h));
      const fasada=widac.mul(smoothstep(0,32,h.sub(budynek)));
      sciana.assign(max(sciana,fasada));
      const m=fract(h.mul(.137).add(t.r.mul(7)).add(d*.037));
      okna.assign(mix(okna,m,fasada));
      swieci.assign(max(swieci,t.b.mul(widac).mul(.81)));
    }
    const brzeg=sciana.mul(smoothstep(.03,.61,rzut)).toVar();
    const ulica=vec3(.104,.129,.15).mul(E.mul(.27).add(.11));
    const dach=vec3(.214,.245,.27).mul(E.mul(.42).add(.16));
    const grunt=mix(ulica,dach,smoothstep(7,67,budynek)).mul(tex.r.mul(2.03).add(.47));
    const drzewo=vec3(.026,.073,.035).mul(E.add(.18));
    const szyby=vec3(.013,.026,.043).mul(E.mul(.24).add(.29));
    const cieple=vec3(1,.486,.193);
    // Na ukośnym stoku jasne piętra tworzą ciągi wzdłuż zabudowy.
    // Wysokość zgrupowanych dachów odróżnia osiedla od parków i placów.
    const przeswit=float(1).sub(brzeg.mul(.79));
    const arteria=szlak.mul(przeswit).mul(.43);
    const okiennice=brzeg.mul(smoothstep(.28,.92,okna)).mul(.137);
    const lampy=swieci.mul(.56).mul(przeswit).add(okiennice)
      .mul(gestosc.mul(.74).add(.56)).add(arteria);
    const miasto=mix(mix(grunt,drzewo,tex.g),szyby,brzeg)
      .mul(gestosc.mul(.53).add(.87));
    const mgla=smoothstep(16000,125000,odl).mul(.36);
    const horyzont=mix(miasto.add(cieple.mul(lampy)),vec3(.026,.041,.067),mgla);
    kolor.assign(mix(kolor,horyzont,dal));
  });
}

function materialDzielnicy(slonce,mapa) {
  const mat = new T.MeshBasicNodeMaterial();
  mat.name='Terra Nova / zabudowa odległa i zagięty taras';
  mat.addEventListener('dispose',()=>mapa.dispose());
  mat.colorNode=Fn(()=>{
    const a=attribute('ulice','vec4'), p=positionGeometry;
    const V=pozycjaWzglOka().negate().toVar(), odl=length(V).toVar();
    const N=normalize(cross(dFdx(p),dFdy(p))).toVar();
    N.mulAssign(mix(float(-1),1,step(0,dot(N,V))));
    const E=swiatloPortu(N,slonce,.72,float(.47),false).toVar();
    // Wysoka półka ma przesunięty plan. Ten sam wybór XY obowiązuje
    // wypiek ulic, rzucanie cienia i dalekie sylwety.
    const goraDachu=step(6.5,a.z).mul(step(a.z,7.5));
    const ulica=a.xy.div(vec2(P.L,P.W));
    const balkon=vec2(ulica.x.add(.29),a.w.mul(.47).add(.044));
    const uv=mix(ulica,balkon,goraDachu).toVar();
    const rzut=texture(mapa,uv).toVar();
    const miara=mix(a.xy,vec2(a.x,a.w.mul(11236)),goraDachu).toVar();
    const wektor=attribute('styczna','vec2');
    const Y=normalize(cross(N,vec3(wektor,0))).toVar();
    const X=cross(Y,N).toVar();
    const panorama=smoothstep(10300,25500,odl).toVar();
    const dach=step(.02,rzut.a).mul(panorama);
    const cien=cienDzielnicy(mapa,uv,slonce,X,Y,N,panorama.mul(wysokoscDachu(rzut.a))).toVar();
    const pokrycie=smoothstep(.015,.23,rzut.a).mul(panorama.oneMinus());
    // Krawędzie płyt i terasy, przy drogach wąski pas kostki. Strefa
    // zieleni przechodzi w obszary niskiego parku i ogrody kieszonkowe.
    const spoinaPlyt=max(pasekTN(miara.x,5.7,.075),pasekTN(miara.y,2.85,.074));
    const dylatacje=max(pasekTN(miara.x,39.9,.26),pasekTN(miara.y,39.9,.25));
    const plyta=floor(miara.div(vec2(5.7,2.85)));
    const rnd=fract(plyta.xyx.mul(vec3(.1031,.103,.0973))).toVar();
    rnd.addAssign(dot(rnd,rnd.yzx.add(33.33)));
    const gora=fract(rnd.x.add(rnd.y).mul(rnd.z));
    const haldy=mix(gora,float(.5),smoothstep(310,1310,odl));
    const rozeta=haldy.sub(.5).mul(.24);
    const luz=step(.02,rzut.a).mul(panorama.oneMinus());
    const plyty=rzut.r.mul(float(1).sub(luz.mul(.46))).add(luz.mul(.056));
    const fuga=spoinaPlyt.mul(.44).add(dylatacje.mul(.22));
    const zielen=smoothstep(.15,.83,rzut.g);
    const siec=vec3(.817,.794,.742).mul(plyty).mul(float(1).add(dach.mul(.23)))
      .mul(float(1).sub(fuga).add(rozeta));
    const rosliny=vec3(.033,.095,.044).mul(haldy.mul(.47).add(.81));
    const podloze=mix(siec,rosliny,zielen);
    const swieci=rzut.b.mul(mix(float(.72),float(.119).add(panorama.mul(1.02)),step(.058,rzut.a)));
    const cieply=vec3(1,.476,.152);
    const kolor=podloze.mul(E.mul(cien.mul(-.816).add(1)).add(vec3(.092,.123,.155)))
      .mul(pokrycie.mul(-.69).add(1))
      .add(cieply.mul(swieci.mul(.79))).toVar();
    If(a.z.lessThan(.5).or(goraDachu.greaterThan(.5)),()=>{
      dalszeUlice(mapa,uv,odl,V,N,X,Y,E,kolor);
    });
    // Szerokie kasetony, pasy fasad i oświetlenie skierowane w dół.
    // Szerokość szczelin maleje razem ze śladem piksela.
    const d=abs(fract(a.x.div(473).add(.5)).sub(.5)).mul(473);
    const x=abs(fract(a.x.div(27.8).add(.5)).sub(.5)).mul(27.8);
    const px=max(.3,fwidth(a.x)).toVar();
    const spoina=clamp(float(3.2).sub(d).div(px).add(.5),0,min(1,float(6).div(px)));
    const szyba=smoothstep(.04,.19,a.w).mul(float(1).sub(smoothstep(.76,.94,a.w)));
    const okna=szyba.mul(smoothstep(.67,2.7,x)).mul(float(1).sub(spoina));
    const pas=vec3(.15,.128,.10).mul(E.add(.095));
    const panel=vec3(.49,.456,.366).mul(E.add(.056)).mul(spoina.mul(-.61).add(.93));
    const pasy=pasekTN(a.w,1/6,.021);
    // W pobliżu attyki zostaje plac wejściowy Korony. Pokrycie
    // dolnych pięter nie może przyciemniać otwartych promenad na dachu.
    const tyl=smoothstep(.81,.928,a.w);
    const plaza=smoothstep(.053,.151,a.w).oneMinus().max(tyl);
    const ogrod=mix(vec3(.142,.144,.139),vec3(.043,.106,.056),smoothstep(.19,.89,rzut.g));
    const faktura=ogrod.mul(float(1).sub(fuga).add(rozeta));
    const plac=faktura.mul(E.mul(cien.mul(-.29).add(1)).add(.18)).add(cieply.mul(rzut.b).mul(.28));
    const gornyTaras=mix(kolor,plac,plaza.mul(.997)).toVar();
    If(a.z.greaterThan(.5),()=>{
      // 1 gzyms, 2 szkło, 3 mosiądz, 4 światło, 5 linia turkusowa.
      kolor.assign(panel);
      If(a.z.greaterThan(1.5),()=>{
        kolor.assign(vec3(.018,.035,.041).mul(E.add(.15)).add(cieply.mul(okna.mul(.36))));
      });
      If(a.z.greaterThan(2.5),()=>{ kolor.assign(pas); });
      If(a.z.greaterThan(3.5),()=>{ kolor.assign(cieply.mul(spoina.mul(-.79).add(1.24))); });
      If(a.z.greaterThan(4.5),()=>{ kolor.assign(vec3(.027,.56,.81)); });
      If(a.z.greaterThan(5.5),()=>{
        // 6 strop. Wydłużone świetliki biegną w poprzek żeber.
        const podzial=fract(a.w.mul(6)), b=abs(podzial.sub(.5));
        const oprawa=smoothstep(48,55,d).mul(float(1).sub(smoothstep(108,118,d)))
          .mul(float(1).sub(smoothstep(.054,.115,b)));
        const ruszt=step(.93,podzial).mul(.17).add(spoina.mul(.29));
        kolor.assign(vec3(.056,.068,.093).mul(E.add(.25)).add(panel.mul(ruszt))
          .add(cieply.mul(oprawa.mul(1.75).add(max(0,float(.84).sub(a.w)).mul(.056)))));
      });
      If(a.z.greaterThan(6.5),()=>{
        // 7 ogród na dachu, ze szlakiem przesuniętym względem parteru.
        kolor.assign(gornyTaras);
        // Aleja po obu stronach szczytu i miękkie światło na krawędziach.
        const brzeg=abs(a.w.sub(.5));
        const spacer=smoothstep(.441,.462,brzeg);
        const promenada=vec3(.27,.247,.213).mul(E.add(.164));
        const tor=abs(brzeg.sub(.461));
        const mosiadz=smoothstep(.001,.0027,tor).oneMinus();
        const swiatla=smoothstep(.004,.006,tor).oneMinus().mul(step(d,23));
        kolor.assign(mix(kolor,promenada,spacer).add(cieply.mul(mosiadz.mul(.55).add(swiatla))));
      });
      If(a.z.greaterThan(7.5),()=>{
        // 8 zewnętrzna wręga od strony planety.
        const rytm=abs(fract(a.w.mul(13)).sub(.5));
        const rura=step(.39,rytm);
        kolor.assign(vec3(.065,.083,.115).mul(E.add(.075)).add(panel.mul(rura.mul(.31)))
          .add(pas.mul(spoina)).add(cieply.mul(okna.mul(step(rytm,.135)).mul(.19))));
      });
    });
    If(a.z.greaterThan(8.5),()=>{
      const ciag=vec3(.027,.047,.061).mul(E.add(.28));
      kolor.assign(ciag.add(pasy.mul(vec3(.64,.381,.128))).add(cieply.mul(spoina.mul(.49))));
    });
    // Zewnętrzny okap za balustradą. W przekroju pełnym stanowi
    // podstawę trzech loggii, dalej przechodzi w samą pokrywę lukarn.
    const lacznik=pasekTN(a.x,29.55,.65);
    const fugaStropu=pasekTN(a.w,1/12,.0037);
    const nawis=abs(a.w.sub(.5));
    const obwod=smoothstep(.328,.338,nawis).mul(smoothstep(.351,.367,nawis).oneMinus());
    const oprawa=pasekTN(a.x,59.135,33.48);
    If(a.z.greaterThan(9.5),()=>{
      const koryto=smoothstep(.22,.25,nawis).oneMinus();
      const laczenia=max(lacznik,fugaStropu).mul(.74);
      const szklo=vec3(.019,.063,.078).mul(E.add(.55)).add(vec3(.092,.165,.178)
        .mul(float(1).sub(clamp(dot(normalize(V),N),0,1))));
      const poszycie=mix(panel.mul(.694),szklo,koryto).mul(laczenia.oneMinus());
      const lokator=cieply.mul(obwod.mul(oprawa.mul(1.17).add(.27)));
      kolor.assign(poszycie.add(lokator).add(szklo.mul(spoina.mul(.36))));
    });
    return vec4(kolor,1);
  })();
  return mat;
}

export function nawierzchnia21(o,u,slonce,mapa,montaz) {
  // Wysoka gęstość tylko w pobliżu oka. Wspólne krawędzie na wszystkich
  // zmianach podziału, również przy innej wysokości tarasu w kolejnym sektorze.
  const probki = [];
  for (let i=-177; i<177; ++i) {
    const d=Math.abs(i+.5);
    const n=d<6?16:d<12?6:d<21?2:1;
    if (d>=57 && (i+177)%3) continue;
    for (let j=0;j<n;++j) probki.push(i+j/n);
  }
  probki.push(177);

  const etapy=[], profil=[];
  function pasek(k,wiersze,front=false) {
    const i=profil.length;
    for (let j=0;j<wiersze.length;++j) profil.push({...wiersze[j],k,w:j/(wiersze.length-1)});
    etapy.push({i,n:wiersze.length-1,front});
  }
  function rant(y,z) { return {y,z}; }
  function nad(od,k,pion) { return { od,kraw:k,pion }; }
  // h = wysokość względem końca pionowej zabudowy. Współczynnik kraw
  // jest odległością od ściany w stronę światła kanału.
  pasek(2,[rant(P.brzeg,-854),rant(P.brzeg,P.poziom)],true);
  pasek(0,[{t:0},{t:P.zaplecze}],true);
  // Listwa na styku z fundamentem R01 i halą C.
  pasek(2,[rant(P.brzeg-P.zaplecze,-853),{t:P.zaplecze}]);
  const grunt=[{t:P.zaplecze},{t:P.zalom}];
  for (let i=1;i<=64;++i) grunt.push({t:P.zalom+P.dlugoscLuku*i/64});
  for (let i=1;i<=10;++i) grunt.push({t:P.zalom+P.dlugoscLuku+(P.W-P.zalom-P.dlugoscLuku)*i/10});
  pasek(0,grunt);
  const a=nad(0,0,0),b=nad(0,0,188),c=nad(0,.15,372),d=nad(0,.93,372);
  pasek(3,[a,b,c]);
  pasek(6,[c,d]);
  pasek(4,[d,nad(0,.935,390)]);
  pasek(1,[nad(0,.935,390),nad(4,1,440),nad(4,1,486)]);
  pasek(5,[nad(4,1,486),nad(4,1,512)]);
  pasek(2,[nad(4,1,512),nad(4,1,727)]);
  pasek(4,[nad(4,1,727),nad(4,1,741)]);
  pasek(1,[nad(4,1,741),nad(4,1,803),nad(-52,.986,841)]);
  pasek(10,[nad(-52,.986,841),nad(-190,.95,844)]);
  const fin={y:P.pancerz+192,pion:844};
  pasek(7,[nad(-190,.95,844),fin]);
  pasek(1,[fin,{y:P.pancerz,pion:700}]);
  pasek(8,[{y:P.pancerz,pion:700},rant(P.pancerz,-913)]);

  // Kolejne pasy łączą się krawędziami. Górna galeria jest szersza
  // i głębiej wysunięta. Trójkątny pas od spodu to żebrowana podpora.
  for (let nr=0;nr<2;++nr) {
    const p=(dt,q,dz=0)=>({nr,dt,q,dz});
    const g=(k,...tab)=>{
      pasek(k,tab);
      etapy[etapy.length-1].nr=nr;
    };
    g(8,p(-226,0,-12),p(-160,.42),p(-146,.68));
    g(3,p(-146,.68),p(-138,1,-29));
    g(4,p(-138,1,-29),p(-123,1,-12));
    g(1,p(-123,1,-12),p(-101,1,16),p(-69,1,21));
    g(2,p(-69,1,21),p(45,1,21));
    g(4,p(45,1,21),p(58,1,26));
    g(1,p(58,1,26),p(80,1,26),p(101,1,6));
    g(9,p(101,1,6),p(155,.24));
    g(5,p(155,.24),p(167,.235));
    g(8,p(167,.235),p(239,0,-12));
  }

  const g=new T.BufferGeometry(), kolumn=profil.length, n=probki.length*kolumn;
  const poz=new T.BufferAttribute(new Float32Array(3*n),3).setUsage(T.DynamicDrawUsage);
  const atrybut=new T.BufferAttribute(new Float32Array(4*n),4).setUsage(T.DynamicDrawUsage);
  const styczna=new T.BufferAttribute(new Float32Array(2*n),2).setUsage(T.DynamicDrawUsage);
  const indeks=new T.BufferAttribute(new Uint32Array(6*n),1).setUsage(T.DynamicDrawUsage);
  g.setAttribute('position',poz);
  g.setAttribute('ulice',atrybut);
  g.setAttribute('styczna',styczna);
  g.setIndex(indeks);
  g.boundingSphere=new T.Sphere(new T.Vector3(),360000);
  const mesh=new T.Mesh(g,materialDzielnicy(slonce,mapa));
  mesh.name='RingStocznia:21:Skorupa miasta';
  mesh.frustumCulled=false;
  const q={}, koniec={}, tory=[{},{}];
  let poprzedni=NaN, wersja=-1;
  function ustaw(sektor,x0,y0,pula) {
    if (poprzedni===sektor && wersja===montaz.rewizja) return;
    wersja=montaz.rewizja;
    poprzedni=sektor;
    const s0 = Math.round(sektor*o.krok/u.okres)*u.okres;
    let v=0,ix=0;
    for (let j=0;j<probki.length;++j) {
      const s=(sektor+probki[j])*o.krok, th=o.kat-s/o.r;
      const c=Math.cos(th), d=Math.sin(th);
      const {f,h,okap}=krawedzTarasu21(u,s,koniec);
      pasmo21(u,s,0,tory[0]); pasmo21(u,s,1,tory[1]);
      const m=(s-s0)/u.skala;
      for (let k=0;k<kolumn;++k) {
        const a=profil[k];
        let y=a.y, z=a.z;
        if (a.nr!==undefined) {
          const b=tory[a.nr];
          const skala=Math.max(0,Math.min(1,(f-.095)*3.2));
          const t=b.t+a.dt*b.w;
          const nad=(a.q*b.h+a.dz+11)*skala-11;
          przekrojMiasta21(q,f,t,nad);
          y=q.y; z=q.z;
        } else if (a.t!==undefined) {
          przekrojMiasta21(q,f,a.t);
          y=q.y; z=q.z;
        } else if (a.pion!==undefined) {
          if (y===undefined) y=koniec.y+a.od+a.kraw*okap;
          z=koniec.z+a.pion*h;
        }
        poz.setXYZ(v,(o.r+y)*c-x0,(o.r+y)*d-y0,z);
        styczna.setXY(v,d,-c);
        atrybut.setXYZW(v++,m,a.t ?? 0,a.k,a.w);
      }
      if (!j) continue;
      const port=wPorcie21(o,(sektor+(probki[j-1]+probki[j])*.5)*o.krok,0);
      for (const e of etapy) {
        if (port && e.front) continue;
        if (e.nr!==undefined) {
          const nr=sektor+Math.floor(probki[j-1]);
          if (f===0 || !montaz.obecny(montaz.adres(nr,montaz.pola.estakada+e.nr))) continue;
        }
        for (let k=0;k<e.n;++k) {
          const l=(j-1)*kolumn+e.i+k, r=l+kolumn;
          indeks.setX(ix++,l); indeks.setX(ix++,l+1); indeks.setX(ix++,r);
          indeks.setX(ix++,r); indeks.setX(ix++,l+1); indeks.setX(ix++,r+1);
        }
      }
    }
    g.setDrawRange(0,ix);
    styczna.needsUpdate=indeks.needsUpdate=poz.needsUpdate=atrybut.needsUpdate=true;
    mesh.position.set(x0+pula.cx,y0+pula.cy,0);
    mesh.updateMatrix();
  }
  return {mesh,ustaw};
}
