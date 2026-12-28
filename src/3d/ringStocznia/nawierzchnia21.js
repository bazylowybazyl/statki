// Rzut nawierzchni jest wspólny dla otwartych ogrodów i pionowej dzielnicy.
// W kierunku s przechodzimy przez te same przekroje co domy i tory.
// W kierunku t docieramy od kanału aż do podsufitki, okapu, dachu i pancerza.
import * as T from 'three/webgpu';
import { Fn, If, abs, attribute, clamp, cross, dFdx, dFdy, dot, float, floor, fract, fwidth, log2,
  length, max, min, mix, normalize, positionGeometry, smoothstep, step, texture, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { PLAN_TN as P, przekrojMiasta21, wPorcie21, pasmo21, krawedzTarasu21, glebiaPlyty21 } from '../../game/ringStocznia/dzielnice21.js';
import { sektorWPrzerwie21 } from '../../game/tor21/przerwa21.js';
import { pasekTN, wysokoscDachu } from './cienDzielnicy.js';
import { cienSlonca } from './cienSlonca21.js';
import { luminancjaWidocznosci, pozycjaWzglOka } from '../slonce/cienCial.js';
import { widocznoscMiasta } from './cienTarasu21.js';
import { zostawZrodla } from '../swiatloZrodel.js';
import { zbierzZakres } from '../zakresyWysylki.js';
import { zmienna } from './materialMetropolii.js';
import { wzgledemOka, zgieciePrzyOku } from './miejscePlanu.js';
import { swiatloRingu } from './swiatloRingu.js';
import { brzegDachu, natezenieUlicy } from './swiatloUlicy.js';

const KONTAKT=.6;   // o tyle ciemnieje grunt przy samej ścianie domu
const KONTAKT_W_SWIETLE=.35*KONTAKT;   // w Słońcu i w błysku: styk zabiera światło odbite, nie bezpośrednie. Nocą połowa, bo pod ścianą świecą okna
const GZYMSY=.3;   // tyle dawnego „światła w cieniu” zostaje gzymsom, stropom i dachowi tarasu przy świetle tylko ze źródeł (planeta, miasto pod nimi)
const NIEBO_ODBITE=.47*.105;   // stała część `E`: odbicie nieba, gaśnie razem ze Słońcem
// Natężenie na gruncie, wspólne dla bliskiej nawierzchni i dalekiej panoramy (inaczej spotykałyby się skokiem). `o` — odczyt
// `posrednieGruntu`.
function swiatloGruntu({ E, vis, cien, dzien, o, gi }) {
  const stala=vec3(.092,.123,.155), dawne=E.mul(cien.mul(-.816).add(1)).add(stala);
  return mix(dawne,natezenieUlicy({ slonce:E.sub(vis.mul(NIEBO_ODBITE)), odblask:vis.mul(NIEBO_ODBITE), stala, cien, dzien, o }),gi);
}

// Odległy stok zajmuje od kilku do kilkudziesięciu pikseli na kwartał.
// Standardowa pochodna UV przy obserwacji wzdłuż drogi scalała całe
// kwartały. Ograniczony poziom mipmap i kilka próbek w stronę oka
// zachowują krawędzie dachów oraz osłonięte przez nie okna.
function dalszeUlice(mapa,uv,odl,V,N,X,Y,E,dzien,swiatlo,kolor) {
  const dal=smoothstep(7100,18600,odl);
  If(odl.greaterThan(7100),()=>{
    const pole=texture(mapa,vec2(0));
    // Do ~300 km poziom mipmap jest ograniczony (ostre krawędzie dachów); dalej rośnie z odległością, bo piksel
    // obejmuje już kilka tekseli tego poziomu i obraz iskrzyłby w ruchu (siatka sięga 4 tys. km).
    const lod=max(clamp(log2(odl.mul(1/9340)),.33,2.95),log2(odl.mul(1/40000))).toVar();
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
    const {gi,o}=swiatlo, niebo=mix(float(1),o.niebo,gi).toVar();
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
    const brzeg=sciana.mul(smoothstep(.03,.61,rzut)).toVar(), z=zostawZrodla(GZYMSY).toVar();
    const luna=o.odbite.mul(gi);
    const ulica=vec3(.104,.129,.15).mul(E.mul(.27).add(z.mul(.11)).mul(niebo).add(luna));
    const dach=vec3(.214,.245,.27).mul(E.mul(.42).add(z.mul(.16)).mul(niebo).add(luna));
    const grunt=mix(ulica,dach,smoothstep(7,67,budynek)).mul(tex.r.mul(2.03).add(.47));
    const drzewo=vec3(.026,.073,.035).mul(E.add(z.mul(.18)).mul(niebo).add(luna));
    const szyby=vec3(.013,.026,.043).mul(E.mul(.24).add(z.mul(.29)));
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
    // DZIEŃ (zgłoszenie użytkownika 2026-12-20: daleka zabudowa wychodziła czarna). W słońcu daleka panorama ma
    // barwy bliskiej nawierzchni i zabudowy: jasne płyty placów, dachy i ściany domów, zieleń; światło jak dla
    // bliskiego gruntu (cień z pola wysokości, to samo otoczenie). Dachy i pierzeje to ŚREDNI DOM TN2 (barwy atlasu
    // modeli × ton egzemplarza, jak dalekie bryły w `sylwety21.js`), przeliczony na światło tej nawierzchni —
    // strefa domów z modeli (do ~10 km), strefa brył i ta panorama mają wtedy jedną barwę.
    // W cieniu planety (`dzien` → 0) zostaje obraz nocny: ciemne dachy i lampy.
    const sw=swiatloGruntu(swiatlo);
    const place=vec3(.817,.794,.742).mul(tex.r.add(.16));
    const dachy=vec3(.2,.182,.152).mul(tex.r.mul(.9).add(.55));
    const teren=mix(mix(place,dachy,smoothstep(4,24,budynek)),vec3(.03,.086,.04),smoothstep(.15,.83,tex.g));
    const pierzeje=mix(vec3(.15,.13,.11),vec3(.18,.156,.132),gi).mul(okna.mul(.5).add(.75));
    const zaDnia=mix(teren,pierzeje,brzeg).mul(sw);
    const obraz=mix(miasto,zaDnia,dzien);
    const mgla=smoothstep(16000,125000,odl).mul(mix(z.mul(.36),.2,dzien));
    const horyzont=mix(obraz.add(cieple.mul(lampy)),vec3(.026,.041,.067),mgla);
    kolor.assign(mix(kolor,horyzont,dal));
  });
}

function materialDzielnicy(slonce,mapa) {
  const mat = new T.MeshBasicNodeMaterial();
  mat.name='Terra Nova / zabudowa odległa i zagięty taras';
  const wspolne=swiatloRingu();
  mat.addEventListener('dispose',()=>mapa.dispose());
  const zgiecie=varyingProperty('float','vUliceZgiecie');
  mat.positionNode=Fn(()=>{
    zgiecie.assign(zgieciePrzyOku(wzgledemOka(positionGeometry)));
    return positionGeometry;
  })();
  mat.colorNode=Fn(()=>{
    const a=attribute('ulice','vec4'), p=positionGeometry;
    const wzglOka=pozycjaWzglOka().toVar();
    const V=wzglOka.negate().toVar(), odl=length(V).toVar();
    const N=normalize(cross(dFdx(p),dFdy(p))).toVar();
    N.mulAssign(mix(float(-1),1,step(0,dot(N,V))));
    // Ten sam rachunek co `swiatloPortu(N, slonce, .72, .47, false)`, z widocznością Słońca pod ręką:
    // daleka panorama przechodzi po niej między obrazem dnia i nocy.
    const widocznosc=zmienna(widocznoscMiasta(wzglOka));
    const E=widocznosc.mul(max(0,dot(N,slonce)).mul(.72).add(.47*.105)).toVar();
    const dzien=luminancjaWidocznosci(widocznosc).toVar();
    // Wysoka półka ma przesunięty plan. Ten sam wybór XY obowiązuje
    // wypiek ulic, rzucanie cienia i dalekie sylwety.
    const goraDachu=step(6.5,a.z).mul(step(a.z,7.5));
    const ulica=a.xy.div(vec2(P.L,P.W));
    const balkon=vec2(ulica.x.add(.29),a.w.mul(.47).add(.044));
    const uv=zmienna(mix(ulica,balkon,goraDachu),vec2(0));
    const rzut=texture(mapa,uv).toVar();
    const miara=mix(a.xy,vec2(a.x,a.w.mul(11236)),goraDachu).toVar();
    const wektor=attribute('styczna','vec2');
    const Y=zmienna(normalize(cross(N,vec3(wektor,0))));
    const X=zmienna(cross(Y,N));
    const panorama=smoothstep(10300,25500,odl).toVar();
    const dach=step(.02,rzut.a).mul(panorama);
    const wysDachu=zmienna(panorama.mul(wysokoscDachu(rzut.a)),float(0));
    const cien=cienSlonca(mapa,uv,slonce,X,Y,N,wysDachu,true,dzien.greaterThan(.001).and(dot(N,slonce).greaterThan(-.03)),0,
      { rel:wzglOka.add(N.mul(wysDachu)), n:N, odl, przyGruncie:wysDachu.lessThan(1), naDachu:a.z.greaterThan(.5) });
    // Dach tarasu ma plan przesunięty względem ulicy, dla której liczy się okno odbicia Słońca: bierze wzór z dali.
    const gi=wspolne.gi, o=wspolne.posrednieGruntu({ s:zmienna(uv.x.mul(P.L),float(0)), t:zmienna(uv.y.mul(P.W),float(0)), vis:widocznosc, dzien, f:zgiecie,
      L:zmienna(vec3(dot(slonce,X),dot(slonce,Y).negate(),dot(slonce,N))), odl:zmienna(mix(odl,1e5,goraDachu),float(0)) });
    const swiatlo={ E, vis:widocznosc, cien, dzien, o, gi };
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
    // PRZY DOMU. Plan ma wokół obrysu jasny pas (.19 wobec .11 reszty), a pod obrysem barwę dachu, którą filtr rozlewa na
    // zewnątrz: dom stał na jasnej podkładce, najjaśniejszej przy samej ścianie. Pas (bez nocnych świateł, więc nie krawężnik)
    // schodzi do barwy placu, a grunt ciemnieje na ostatnich metrach przed ścianą. Teksel planu ma 9 m, z dala średnia
    // z całego kwartału nie mówi już, gdzie jest ściana.
    const slad=vec2(P.L,P.W).div(9), zblizenie=smoothstep(.8,2.2,length(dFdx(uv).mul(slad)).max(length(dFdy(uv).mul(slad)))).oneMinus();
    const przyScianie=float(0).toVar(), podDachem=float(0).toVar(), wGlebi=smoothstep(.06,.12,rzut.a).mul(smoothstep(.3,.45,rzut.a).oneMinus()).mul(smoothstep(.02,.034,rzut.b).oneMinus()).toVar();
    If(gi.mul(zblizenie).greaterThan(.001),()=>{
      // Iloraz dwóch rozmyć obrysu to odległość od ściany (0 — 4,5 m i 9 m przed nią), taka sama przy domu i przy wieży.
      const dachu=l=>{ const q=texture(mapa,vec2(0)).sample(uv).level(l).toVar(); return q.a.mul(step(q.a,.085).mul(smoothstep(.25,.4,q.g)).oneMinus()); };
      const a0=dachu(0).toVar(), a1=dachu(1).toVar(), a2=dachu(2).toVar();
      podDachem.assign(clamp(a0.div(a1.add(.006)),0,1));
      const dalej=smoothstep(.1,1,a1.div(a2.add(.006)));
      przyScianie.assign(podDachem.mul(podDachem).mul(.9).add(dalej.mul(dalej).mul(.1)).mul(zblizenie));
    });
    const bezPasa=rzut.r.sub(max(0,rzut.r.sub(.125)).mul(smoothstep(.035,.065,rzut.b).oneMinus()));
    const dawnePlyty=rzut.r.mul(float(1).sub(luz.mul(.46))).add(luz.mul(.056));
    // Dziedzińce leżą w planie wewnątrz obrysu i nie mają swojej barwy: bez domieszki zostawały czarne (w Słońcu jest zbędna). Domy powyżej 60 m ich nie
    // mają, za to wieże bywają węższe od obrysu i domieszka świeciła przy nich płytkami.
    const plyty=mix(dawnePlyty,mix(bezPasa,wGlebi.mul(.13).mul(max(cien,dzien.oneMinus())).add(.12),podDachem.mul(zblizenie)),gi);
    const fuga=spoinaPlyt.mul(.44).add(dylatacje.mul(.22));
    const zielen=smoothstep(.15,.83,rzut.g);
    const siec=vec3(.817,.794,.742).mul(plyty).mul(float(1).add(dach.mul(.23)))
      .mul(float(1).sub(fuga).add(rozeta));
    const rosliny=vec3(.033,.095,.044).mul(haldy.mul(.47).add(.81));
    const podloze=mix(siec,rosliny,zielen);
    const swieci=rzut.b.mul(mix(float(.72),float(.119).add(panorama.mul(1.02)),mix(step(.058,rzut.a),smoothstep(0,.03,rzut.a),gi)));
    const cieply=vec3(1,.476,.152);
    const kolor=podloze.mul(swiatloGruntu(swiatlo))
      .mul(mix(pokrycie.mul(.69).oneMinus(),mix(pokrycie.mul(.6),przyScianie.mul(mix(KONTAKT,KONTAKT_W_SWIETLE,max(dzien.mul(cien.oneMinus()),dzien.oneMinus().mul(.5)))),zblizenie).oneMinus(),gi))
      .add(cieply.mul(swieci.mul(.79))).toVar();
    If(a.z.lessThan(.5).or(goraDachu.greaterThan(.5)),()=>{
      dalszeUlice(mapa,uv,odl,V,N,X,Y,E,dzien,swiatlo,kolor);
    });
    // Szerokie kasetony, pasy fasad i oświetlenie skierowane w dół.
    // Szerokość szczelin maleje razem ze śladem piksela.
    const d=abs(fract(a.x.div(473).add(.5)).sub(.5)).mul(473);
    const x=abs(fract(a.x.div(27.8).add(.5)).sub(.5)).mul(27.8);
    const px=max(.3,fwidth(a.x)).toVar();
    const spoina=clamp(float(3.2).sub(d).div(px).add(.5),0,min(1,float(6).div(px)));
    const szyba=smoothstep(.04,.19,a.w).mul(float(1).sub(smoothstep(.76,.94,a.w)));
    const okna=szyba.mul(smoothstep(.67,2.7,x)).mul(float(1).sub(spoina));
    const zk=zmienna(zostawZrodla(GZYMSY),float(0));
    const pas=vec3(.15,.128,.10).mul(E.add(zk.mul(.095)));
    const panel=vec3(.49,.456,.366).mul(E.add(zk.mul(.056))).mul(spoina.mul(-.61).add(.93));
    const pasy=pasekTN(a.w,1/6,.021);
    // W pobliżu attyki zostaje plac wejściowy Korony. Pokrycie
    // dolnych pięter nie może przyciemniać otwartych promenad na dachu.
    const plaza=brzegDachu(a.w);
    const ogrod=mix(vec3(.142,.144,.139),vec3(.043,.106,.056),smoothstep(.19,.89,rzut.g));
    const faktura=ogrod.mul(float(1).sub(fuga).add(rozeta));
    // Plac i promenada nie biorą światła odbitego: plan ma tu domy, których na dachu nie ma, i rzucałyby widmowe cienie.
    const plac=faktura.mul(E.mul(cien.mul(-.29).add(1)).add(zk.mul(.18))).add(cieply.mul(rzut.b).mul(.28));
    const gornyTaras=mix(kolor,plac,plaza.mul(.997)).toVar();
    If(a.z.greaterThan(.5),()=>{
      // 1 gzyms, 2 szkło, 3 mosiądz, 4 światło, 5 linia turkusowa.
      kolor.assign(panel);
      If(a.z.greaterThan(1.5),()=>{
        kolor.assign(vec3(.018,.035,.041).mul(E.add(zk.mul(.15))).add(cieply.mul(okna.mul(.36))));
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
        kolor.assign(vec3(.056,.068,.093).mul(E.add(zk.mul(.25))).add(panel.mul(ruszt))
          .add(cieply.mul(oprawa.mul(1.75).add(max(0,float(.84).sub(a.w)).mul(.056)))));
      });
      If(a.z.greaterThan(6.5),()=>{
        // 7 ogród na dachu, ze szlakiem przesuniętym względem parteru.
        kolor.assign(gornyTaras);
        // Aleja po obu stronach szczytu i miękkie światło na krawędziach.
        const brzeg=abs(a.w.sub(.5));
        const spacer=smoothstep(.441,.462,brzeg);
        const promenada=vec3(.27,.247,.213).mul(E.add(zk.mul(.164)));
        const tor=abs(brzeg.sub(.461));
        const mosiadz=smoothstep(.001,.0027,tor).oneMinus();
        const swiatla=smoothstep(.004,.006,tor).oneMinus().mul(step(d,23));
        kolor.assign(mix(kolor,promenada,spacer).add(cieply.mul(mosiadz.mul(.55).add(swiatla))));
      });
      If(a.z.greaterThan(7.5),()=>{
        // 8 zewnętrzna wręga od strony planety.
        const rytm=abs(fract(a.w.mul(13)).sub(.5));
        const rura=step(.39,rytm);
        kolor.assign(vec3(.065,.083,.115).mul(E.add(zk.mul(.075))).add(panel.mul(rura.mul(.31)))
          .add(pas.mul(spoina)).add(cieply.mul(okna.mul(step(rytm,.135)).mul(.19))));
      });
    });
    If(a.z.greaterThan(8.5),()=>{
      const ciag=vec3(.027,.047,.061).mul(E.add(zk.mul(.28)));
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
      const szklo=vec3(.019,.063,.078).mul(E.add(zk.mul(.55))).add(vec3(.092,.165,.178).mul(mix(zk,1,dzien))
        .mul(float(1).sub(clamp(dot(normalize(V),N),0,1))));
      const poszycie=mix(panel.mul(.694),szklo,koryto).mul(laczenia.oneMinus());
      const lokator=cieply.mul(obwod.mul(oprawa.mul(1.17).add(.27)));
      kolor.assign(poszycie.add(lokator).add(szklo.mul(spoina.mul(.36))));
    });
    // Gzymsy, okapy i plac na dachu nie leżą w planie miasta.
    const wPlanie=zmienna(gi.mul(mix(step(a.z,.5),plaza.oneMinus(),goraDachu)),float(0));
    const walka=wspolne.walka(N,wzglOka,{ s:uv.x.mul(P.L), t:uv.y.mul(P.W), h:float(0), n:vec3(0,0,1), f:zgiecie, es:X, et:zmienna(Y.negate()), Z:N, o, gi:wPlanie });
    kolor.addAssign(mix(podloze.mul(przyScianie.mul(KONTAKT_W_SWIETLE).mul(wPlanie).oneMinus()),vec3(.33,.31,.26),step(.5,a.z).mul(goraDachu.oneMinus())).mul(walka));
    return vec4(kolor,1);
  })();
  return mat;
}

export function nawierzchnia21(o,u,slonce,mapa,montaz) {
  const etapy=[], profil=[];
  function pasek(k,wiersze,front=false) {
    const i=profil.length;
    for (let j=0;j<wiersze.length;++j) profil.push({...wiersze[j],k,w:j/(wiersze.length-1)});
    const etap={i,n:wiersze.length-1,front};
    etapy.push(etap);
    return etap;
  }
  function rant(y,z) { return {y,z}; }
  function nad(od,k,pion) { return { od,kraw:k,pion }; }
  // h = wysokość względem końca pionowej zabudowy. Współczynnik kraw
  // jest odległością od ściany w stronę światła kanału.
  const lico=pasek(2,[rant(P.brzeg,-854),rant(P.brzeg,P.poziom)],true);
  pasek(0,[{t:0},{t:P.zaplecze}],true);
  // Listwa na styku z fundamentem R01 i halą C.
  const listwa=pasek(2,[rant(P.brzeg-P.zaplecze,-853),{t:P.zaplecze}]);
  const grunt=[{t:P.zaplecze},{t:P.zalom}];
  if (u.plaski) grunt.push({t:P.W});
  else {
    for (let i=1;i<=64;++i) grunt.push({t:P.zalom+P.dlugoscLuku*i/64});
    for (let i=1;i<=10;++i) grunt.push({t:P.zalom+P.dlugoscLuku+(P.W-P.zalom-P.dlugoscLuku)*i/10});
  }
  pasek(0,grunt);
  const koniecGruntu=profil.length-1;
  if (u.plaski) {
    // Wąski cokół między gruntem ulic a lądem. Zostają lico kanału i ściany przy portach.
    pasek(8,[{t:P.W},{t:P.W,h:-450}]);
  } else {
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
  }

  // WIERSZE SIATKI — położenia wzdłuż orbity w sektorach, rosnąco. Przy oku gęsto i względem sektora oka (do 16 na
  // sektor); dalej na SIATCE BEZWZGLĘDNEJ numerów sektorów: co 3 do 177 sektorów od oka, co 6 do 357, co 12 do 717,
  // co 24 do ZASIEG (ring znika za tarczą planety: 4130 km dalej po łuku nad Planetą 21, 4360 km nad Ziemią). Wiersz dalekiej strefy nie
  // przesuwa się więc z okiem (kształt stoi w miejscu), a jego przekrój czeka w pamięci. Granice portów mają własne
  // wiersze: front miasta kończy się na nich dokładnie także przy rzadkim podziale.
  const ZA_TARCZE=2*Math.acos(1-o.wysokosc/o.r)*o.r/o.krok;
  const BLISKO=57, DALEKIE=Math.ceil((ZA_TARCZE-717)/24), ZASIEG=717+24*DALEKIE;
  const bliskie=[];
  for (let i=-BLISKO; i<BLISKO; ++i) {
    const d=Math.abs(i+.5);
    const ile=d<6?16:d<12?6:d<21?2:1;
    for (let j=0;j<ile;++j) bliskie.push(i+j/ile, i*48+j*48/ile);
  }
  const PORTY=[-5,10,21,31];   // granice `wPorcie21` (t = 0) w sektorach
  if (o.przerwa) PORTY.push(o.przerwa.od,o.przerwa.do);   // i krawędzie miast przy torze szybkiego ruchu
  // Daleki wiersz co 24 przęsła połknąłby całą wyspę. Podział brzegu i luk między wyspami
  // trzymamy również na dalekim planie. W zasięgu oka mieści się najwyżej jedna kopia wysp.
  const wyspy=u.plaski && new Set(PORTY);
  if (wyspy) {
    for (let i=-Math.floor(o.liczba/2);i<o.liczba/2;++i) {
      if (sektorWPrzerwie21(o,i) || !glebiaPlyty21(o,i*o.krok)) continue;
      wyspy.add(i-1); wyspy.add(i); wyspy.add(i+1);
    }
  }
  const MAXW=bliskie.length/2+2*(40+30+30+DALEKIE+PORTY.length+4)+2+(wyspy ? wyspy.size : 0);
  const wRel=new Float64Array(MAXW), wKlucz=new Float64Array(MAXW), wMiejsce=new Int32Array(MAXW);
  function wiersze(sektor) {
    let w=0;
    const daleki=a=>{
      const od=Math.abs(a-sektor), krok=od<177?3:od<357?6:od<717?12:24;
      if (a-krok*Math.floor(a/krok)!==0) {
        const i=a-o.liczba*Math.floor(a/o.liczba+.5);
        if (!(wyspy ? wyspy.has(i) : PORTY.includes(i))) return;
      }
      wRel[w]=a-sektor; wKlucz[w++]=a*48;
    };
    for (let a=sektor-ZASIEG;a<sektor-BLISKO;++a) daleki(a);
    for (let j=0;j<bliskie.length;j+=2) { wRel[w]=bliskie[j]; wKlucz[w++]=sektor*48+bliskie[j+1]; }
    for (let a=sektor+BLISKO;a<=sektor+ZASIEG;++a) daleki(a);
    if (w>MAXW) throw new RangeError('Wiersze nawierzchni '+w);
    return w;
  }

  const g=new T.BufferGeometry(), kolumn=profil.length, n=MAXW*kolumn;
  let naWiersz=0;
  for (const e of etapy) naWiersz+=6*e.n;
  // AGENT: bez DynamicDrawUsage (three r183 wysyła taki atrybut w całości przy każdym rysunku) — wysyłka po `needsUpdate`.
  const poz=new T.BufferAttribute(new Float32Array(3*n),3);
  const atrybut=new T.BufferAttribute(new Float32Array(4*n),4);
  const styczna=new T.BufferAttribute(new Float32Array(2*n),2);
  const indeks=new T.BufferAttribute(new Uint32Array(naWiersz*MAXW),1);
  g.setAttribute('position',poz);
  g.setAttribute('ulice',atrybut);
  g.setAttribute('styczna',styczna);
  g.setIndex(indeks);
  g.boundingSphere=new T.Sphere(new T.Vector3(),ZASIEG*o.krok*1.1);
  const mesh=new T.Mesh(g,materialDzielnicy(slonce,mapa));
  mesh.name='RingStocznia:21:Skorupa miasta';
  mesh.frustumCulled=false;

  // PAMIĘĆ PRZEKROJÓW: wiersz zależy tylko od położenia na orbicie (kąt, zgięcie tarasu, pasaże), nie od oka ani
  // początku siatki — przy zmianie sektora niemal wszystkie wiersze już w niej są (liczone są tylko nowe sektory),
  // a przebudowa to przepisanie liczb z nowym początkiem. Klucz = położenie × 48 (całkowite dla każdego podziału).
  // Miejsce wiersza użytego w bieżącej przebudowie nie jest oddawane (zegar po `pamUzyty`).
  const PAMIEC=Math.max(1024,MAXW);
  const pamYZ=new Float64Array(PAMIEC*kolumn*2), pamCDF=new Float64Array(PAMIEC*3);
  const pamKlucz=new Float64Array(PAMIEC).fill(NaN), pamUzyty=new Int32Array(PAMIEC), miejsca=new Map();
  const q={}, koniec={}, tory=[{},{}];
  let wolne=0, epoka=0;
  function przekroj(klucz,s) {
    while (pamUzyty[wolne]===epoka) wolne=(wolne+1)%PAMIEC;
    const m=wolne;
    wolne=(wolne+1)%PAMIEC;
    if (pamKlucz[m]===pamKlucz[m]) miejsca.delete(pamKlucz[m]);
    pamKlucz[m]=klucz; pamUzyty[m]=epoka;
    miejsca.set(klucz,m);
    const th=o.kat-s/o.r;
    const {f,h,okap}=krawedzTarasu21(u,s,koniec);
    const glab=u.plaski ? glebiaPlyty21(o,s) : P.W;
    pasmo21(u,s,0,tory[0]); pasmo21(u,s,1,tory[1]);
    pamCDF[3*m]=Math.cos(th); pamCDF[3*m+1]=Math.sin(th); pamCDF[3*m+2]=f;
    for (let k=0,i=m*kolumn*2;k<kolumn;++k,i+=2) {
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
        przekrojMiasta21(q,f,Math.min(a.t,glab),a.h);
        y=q.y; z=q.z;
      } else if (a.pion!==undefined) {
        if (y===undefined) y=koniec.y+a.od+a.kraw*okap;
        z=koniec.z+a.pion*h;
      }
      pamYZ[i]=y; pamYZ[i+1]=z;
    }
    return m;
  }
  const gruntT=Float32Array.from(profil,a=>a.t ?? NaN), stalaT=Float32Array.from(profil,a=>a.t ?? 0), stalaK=Float32Array.from(profil,a=>a.k), stalaW=Float32Array.from(profil,a=>a.w);
  // PRZEPISANIE W PORCJACH: `zacznij` ustala wiersze, `krok(n)` przepisuje kolejnych n i zwraca true po ostatnim
  // (wtedy dopiero zmienia się zakres rysowania, położenie siatki i idzie wysyłka na kartę — w trakcie karta rysuje
  // poprzedni stan). `ustaw` robi to samo naraz. Porcje woła przebudowa miasta (`metropolia21.js: przebudowa`).
  let poprzedni=NaN, wersja=-1;
  const tok={sektor:0,x0:0,y0:0,pula:null,s0:0,ile:0,j:0,v:0,ix:0};
  function zacznij(sektor,x0,y0,pula) {
    if (poprzedni===sektor && wersja===montaz.rewizja) return false;
    wersja=montaz.rewizja;
    poprzedni=sektor;
    tok.sektor=sektor; tok.x0=x0; tok.y0=y0; tok.pula=pula;
    tok.s0=Math.round(sektor*o.krok/u.okres)*u.okres;
    const ile=tok.ile=wiersze(sektor);
    tok.j=tok.v=tok.ix=0;
    epoka++;
    for (let j=0;j<ile;++j) {
      const m=miejsca.get(wKlucz[j]);
      wMiejsce[j]=m===undefined?-1:m;
      if (m!==undefined) pamUzyty[m]=epoka;
    }
    return true;
  }
  function ustaw(sektor,x0,y0,pula) {
    if (zacznij(sektor,x0,y0,pula)) krok(Infinity);
  }
  function krok(ileWierszy) {
    const {sektor,x0,y0,pula,s0,ile}=tok, P3=poz.array, A4=atrybut.array, S2=styczna.array, IX=indeks.array;
    const doWiersza=Math.min(ile,tok.j+ileWierszy);
    let v=tok.v,ix=tok.ix,j=tok.j;
    for (;j<doWiersza;++j) {
      const s=(sektor+wRel[j])*o.krok;
      const m=wMiejsce[j]<0?przekroj(wKlucz[j],s):wMiejsce[j];
      const c=pamCDF[3*m], d=pamCDF[3*m+1], f=pamCDF[3*m+2];
      const metry=(s-s0)/u.skala;
      for (let k=0,i=m*kolumn*2;k<kolumn;++k,i+=2,++v) {
        const r=o.r+pamYZ[i];
        P3[3*v]=r*c-x0; P3[3*v+1]=r*d-y0; P3[3*v+2]=pamYZ[i+1];
        S2[2*v]=d; S2[2*v+1]=-c;
        A4[4*v]=metry; A4[4*v+1]=u.plaski && stalaK[k]===0 ? P.brzeg-pamYZ[i] : stalaT[k]; A4[4*v+2]=stalaK[k]; A4[4*v+3]=stalaW[k];
      }
      if (!j) continue;
      // Odkryty tor zamiast miasta. Krawędzie mają własne wiersze, więc żaden pas nie leży po obu stronach.
      if (o.przerwa && sektorWPrzerwie21(o,sektor+Math.floor((wRel[j-1]+wRel[j])*.5))) continue;
      const port=wPorcie21(o,(sektor+(wRel[j-1]+wRel[j])*.5)*o.krok,0);
      const pusty=u.plaski && A4[4*((j-1)*kolumn+koniecGruntu)+1]===0 && A4[4*(j*kolumn+koniecGruntu)+1]===0;
      // Dalej niż 177 sektorów miasto rozrywki jest schowane, więc wraca tam cała dawna płyta.
      const dziury=o.miastoB && Math.abs(wRel[j])<=177 ? o.miastoB.pasPlyty(wKlucz[j-1],wKlucz[j],(sektor+wRel[j-1])*o.krok,(sektor+wRel[j])*o.krok,gruntT) : null;
      for (const e of etapy) {
        if (port && e.front) continue;
        // W przerwie między wyspami do samego lica kanału dochodzi ląd.
        if ((pusty && e!==lico) || (u.plaski && e===listwa && !port)) continue;
        if (e.nr!==undefined) {
          // Rzadki wiersz dalekiej strefy obejmuje wiele sektorów: obecność galerii czytamy z pierwszego.
          const nr=sektor+Math.floor(wRel[j-1]);
          if (f===0 || !montaz.obecny(montaz.adres(nr,montaz.pola.estakada+e.nr))) continue;
        }
        for (let k=0;k<e.n;++k) {
          const l=(j-1)*kolumn+e.i+k, r=l+kolumn;
          // Palma Nova: płat płyty tarasu pod nowym gruntem i nad Zapadliskiem.
          if (dziury!==null && dziury[e.i+k]===1) continue;
          IX[ix++]=l; IX[ix++]=l+1; IX[ix++]=r;
          IX[ix++]=r; IX[ix++]=l+1; IX[ix++]=r+1;
        }
      }
    }
    tok.j=j; tok.v=v; tok.ix=ix;
    if (j<ile) return false;
    g.setDrawRange(0,ix);
    // Na kartę idzie tylko zapisana część (wierszy bywa mniej niż miejsc).
    zbierzZakres(poz,0,3*v); zbierzZakres(atrybut,0,4*v); zbierzZakres(styczna,0,2*v); zbierzZakres(indeks,0,ix);
    mesh.position.set(x0+pula.cx,y0+pula.cy,0);
    mesh.updateMatrix();
    return true;
  }
  return {mesh,ustaw,zacznij,krok};
}
