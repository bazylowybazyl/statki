// R01 · oświetlenie w układzie pochylni. COLOR_0.rgb zawiera AO z Blendera,
// alfa rozróżnia stopy, szkło, farbę i oprawy. Wspólny materiał doku oraz kanału.
import * as THREE from 'three/webgpu';
import { Fn, attribute, dot, float, max, mix, normalGeometry, vec4, vec3, vec2, abs, fract, pow, fwidth,
  step, smoothstep, sin, normalize, positionLocal, clamp, texture, floor, length, uniform } from 'three/tsl';
import { widocznoscSlonca3D, pozycjaWzglOka } from '../slonce/cienCial.js';
import { RZUT, blachaTN, cienSlonecznyTN } from './mapyStoczni.js';

// Zasilanie reflektorów i opraw jest niezależne od zaćmienia.
const SKUPIONE=.84, REFLEKTORY=.13, OPRAWY=.9;

const odw = x => float(1).sub(x);
const pasmo = (a,b,x) => step(a,x).mul(odw(step(b,x)));
const gasnie = (a,b,x) => odw(smoothstep(a,b,x));
const kroki = (x,k) => abs(fract(x.div(k).add(.5)).sub(.5)).mul(k);
const szum = t => fract(sin(t).mul(3157.355));
const profil = (x,y,w,h) => {
  const d=vec2(x.div(w),y.div(h)).toVar();
  return float(1).div(dot(d,d).add(1));
};

function przeslona(p,n,tex,rzut) {
  // 9 próbek PCF ze stałych kierunków, z przesunięciem punktu po normalnej,
  // ograniczającym samozacienienie na krzywiźnie portalu.
  const {y,bok,n:roz}=RZUT;
  const q=rzut.mul(p.add(n.mul(13)).sub(vec3(0,y,0))).toVar();
  const uv=q.xy.div(bok).add(.5).toVar();
  const widocznosc=float(0).toVar();
  for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++){
    const a=texture(tex,uv.add(vec2(i/roz,j/roz))).rg;
    const h=dot(a,vec2(16320,63.75)).sub(8192);
    widocznosc.addAssign(gasnie(3,15.5,h.sub(q.z)).mul((i?1:2)*(j?1:2)/16));
  }
  return widocznosc;
}

// Rzut kadłuba jest miękki. Obrót i wysokość pochodzą z interpolowanej ramy gracza.
function cienOkretu(p,statek,kurs,kierunek) {
  const dz=statek.z.sub(p.z).toVar(), h=max(0,dz);
  const r=p.xy.sub(statek.xy).add(kierunek.mul(h)).toVar();
  const l=dot(r,kurs).toVar(), b=abs(dot(r,vec2(kurs.y,kurs.x.negate())));
  const szer=mix(305,85,smoothstep(80,1004,l));
  const granica=max(b.sub(szer),abs(l.sub(152)).sub(852));
  const polcien=h.mul(.18).add(44);
  return gasnie(polcien.negate(),polcien,granica).mul(smoothstep(32,153,dz)).mul(gasnie(690,2850,h)).toVar();
}

// Przeszklenia z podziałami wnętrz i nierówną temperaturą światła na piętrach.
function biura(p,n,v,F,detal,wypelnienie) {
  // Paralaksa między słupkami osłony i tylną ścianą biura.
  const u=p.x.add(p.y.mul(.962)), oko=v.x.add(v.y.mul(.92));
  const okno=vec2(u,p.z).div(vec2(64,68)).toVar();
  const glebia=okno.add(vec2(oko,v.z).mul(.42)).toVar();
  const pole=fract(okno), id=floor(glebia);
  const jasnosc=szum(dot(id,vec2(5.347,13.245))).toVar();
  const slup=smoothstep(.02,.068,pole.x).mul(gasnie(.941,.996,pole.x));
  const pietro=smoothstep(.01,.105,pole.y).mul(gasnie(.895,.991,pole.y));
  const szyba=slup.mul(pietro);
  const forma=szum(dot(floor(glebia.mul(vec2(7,1))),vec2(12.567,83.5)));
  const cieple=smoothstep(.39,.82,jasnosc).mul(mix(.014,.56,jasnosc));
  const zasieg=gasnie(.35,.76,abs(n.z));
  const zaslona=mix(.059,1,smoothstep(forma.mul(.58),forma.mul(.58).add(.097),pole.y));
  const sufit=smoothstep(.635,.685,pole.y).mul(gasnie(.746,.8,pole.y)).mul(1.81);
  const sala=szyba.mul(cieple).mul(zaslona.add(sufit)).mul(detal).mul(zasieg);
  const rz=v.z.negate().add(n.z.mul(dot(v,n)).mul(2));
  const horyzont=smoothstep(-.24,.12,rz);
  const pas=gasnie(.03,.17,abs(rz.sub(.073))).mul(smoothstep(.4,.75,F.add(.39)));
  const przeswit=vec3(.004,.012,.014).add(vec3(.006,.026,.032).mul(horyzont));
  return przeswit.add(vec3(.078,.158,.176).mul(F)).add(vec3(.057,.092,.127).mul(pas)).mul(wypelnienie)
    .add(vec3(1,.423,.127).mul(sala.add(odw(detal).mul(.053))));
}

export function materialStoczniTN(slonce, czas, {p:port,geo,kanal}, statek, kurs) {
  const mat = new THREE.MeshBasicNodeMaterial();
  mat.name = 'ringStocznia/Terra Nova';
  const c=Math.cos(port.kurs),s=Math.sin(port.kurs);
  const cien=cienSlonecznyTN([geo,kanal],port.kurs), rzut=uniform(cien.rzut), arkusz=blachaTN();
  // Pierwszy rzeczywisty kierunek gry pojawia się po ustawieniu kamery,
  // w przedRenderem. W trakcie ładowania kierunek okrętu jest zastępczy.
  mat.aktualizujCienTN=(kierunek=slonce.value)=>cien.aktualizuj(kierunek);
  mat.addEventListener('dispose',()=>{cien.tekstura.dispose();arkusz.dispose();});
  const lokalnie=a=>vec3(a.x.mul(c).add(a.y.mul(s)),a.y.mul(c).sub(a.x.mul(s)),a.z).toVar();
  mat.colorNode = Fn(() => {
    const k=attribute('color','vec4'),p=lokalnie(positionLocal), n=lokalnie(normalGeometry);
    const v=lokalnie(normalize(pozycjaWzglOka().negate()));
    const loze=abs(abs(p.x).sub(3110)).toVar();
    const strefa=smoothstep(-490,180,p.y).mul(gasnie(10400,11000,p.y)).toVar();
    const rozmiar=length(fwidth(p)).toVar();
    const detal=gasnie(26,81,rozmiar);
    const podloga=pasmo(.03,.085,k.a);
    const zolty=pasmo(.085,.14,k.a);
    const zloto=pasmo(.14,.20,k.a);
    const szyby=pasmo(.29,.42,k.a);
    const a=abs(n).toVar();
    // Układ płyt zależy od osi powierzchni. Na posadzce mniejsza skala rys.
    const gora=step(max(a.x,a.y),a.z), bok=odw(gora).mul(step(a.y,a.x));
    const uv=mix(vec2(p.x,p.z),vec2(p.y,p.z),bok);
    const tc=mix(uv,p.xy,gora).mul(mix(1/1110,1/716,podloga));
    const blacha=texture(arkusz,tc).toVar();
    const d=blacha.gb.sub(.5).mul(mix(.51,1.43,podloga));
    const dn=mix(mix(vec3(d.x,0,d.y),vec3(0,d),bok),vec3(d,0),gora);
    const N=normalize(n.add(dn)).toVar();
    const F=pow(odw(clamp(dot(N,v),0,1)),4).toVar();
    const L=lokalnie(slonce);
    const widocznosc=vec3(widocznoscSlonca3D(pozycjaWzglOka())).toVar();
    const wypelnienie=widocznosc.mul(.105).toVar();
    const oslona=przeslona(p,n,cien.tekstura,rzut);
    const atlas=cienOkretu(p,statek,kurs,L.xy.div(max(.01,L.z)));
    const swiatlo=widocznosc.mul(oslona).mul(odw(atlas.mul(.96))).toVar();
    const lam=max(dot(N,L),0).toVar();
    const rough=blacha.a.mul(.55).add(.21).sub(zloto.mul(.13)).toVar();
    const polysk=pow(max(0,dot(N,normalize(v.add(L)))),mix(172,12,rough)).mul(lam).mul(swiatlo);

    // Dwa szeregi opraw na burtach, punkt spawania i pas lamp dolnej galerii.
    const odSciany=loze.sub(1233).toVar();
    const odZebra=kroki(p.y.sub(400),1170);
    const odOprawy=kroki(p.y.sub(583),694);
    const odDzwigu=abs(p.y.sub(mix(6640,3810,step(0,p.x)))).toVar();
    const gorne=profil(odSciany,odZebra,250,169).mul(profil(p.z.sub(378),odSciany,390,622));
    const dolne=profil(odSciany,odOprawy,239,183).mul(profil(p.z.add(492),odSciany,169,710));
    const biale=profil(odDzwigu,p.z.add(465),438,1680).mul(gasnie(900,1830,loze));
    const lod=profil(odSciany,p.z.add(268),180,128).mul(gasnie(0,367,odZebra));
    const plazma=sin(czas.mul(45)).mul(sin(czas.mul(63))).add(.44).max(0).toVar();
    const strona=step(3110,abs(p.x));
    const spaw=profil(loze.sub(1330),p.y.sub(mix(1230,7700,strona)),118,124)
      .mul(profil(p.z.sub(248),odSciany,149,300)).mul(plazma);
    const zrodla=vec3(1,.438,.137).mul(gorne.mul(1.19).add(dolne.mul(1.23)).add(biale.mul(.33)))
      .add(vec3(.041,.61,.92).mul(lod)).add(vec3(.67,1.68,3.8).mul(spaw)).mul(strefa);

    // Łuk nabrzeża i gazoszczelne galerie. Odsunięcie v względem osi drogi.
    const R=Math.hypot(43752+5300,(8*1698+620)/2);
    const promien=length(vec2(p.x,p.y.add(R+2060))).toVar();
    const luk=p.x.mul(R).div(max(promien,1)).toVar();
    const kanal=abs(promien.sub(R));
    const sygnal=profil(kanal.sub(1233),p.z.add(902),128,215).mul(gasnie(0,177,kroki(luk,946)));
    const nabrzeze=profil(kanal.sub(1320),p.z.add(1310),235,278).mul(gasnie(0,497,kroki(luk.add(473),946)));
    const chodnik=profil(kanal.sub(1720),p.z.add(523),296,178);
    const pas=vec3(1,.423,.127).mul(nabrzeze.mul(1.6).add(chodnik.mul(.73)))
      .add(vec3(.051,1,1.52).mul(sygnal)).mul(gasnie(-300,0,p.y));
    // Poświata na obudowach, podświetlenie obrzeża doków.
    const lico=smoothstep(9850,10740,p.y);
    const lukBramy=abs(length(vec2(abs(abs(p.x).sub(3110)),max(p.z.sub(345),0))).sub(1500));
    const wpust=profil(lukBramy,p.y.sub(10215),196,216).mul(smoothstep(-710,-125,p.z));
    const spod=profil(p.z.add(1234),kroki(abs(p.x).sub(803),1280),371,284);
    const linia=profil(kroki(p.x,640),p.z.add(924),117,226);
    const obwod=profil(abs(p.x).sub(808),p.z.sub(1111),127,1280);
    const front=vec3(1,.398,.129).mul(lico.mul(spod.mul(.49).add(linia.mul(1.43)).add(obwod.mul(1.07))).add(wpust.mul(.59)));
    const magazyn=zrodla.add(pas).add(front).mul(OPRAWY).toVar();

    // Reflektory na żebrach i bramach, po obu stronach łuku oraz pod suwnicami.
    const osiowo=gasnie(1270,1600,loze);
    const belka=profil(odDzwigu,p.z.add(490),370,1540).mul(osiowo).mul(strefa);
    const slup=profil(odZebra,odSciany,311,480).mul(profil(p.z.sub(245),odZebra,1440,470)).mul(strefa);
    const dolLamp=profil(odOprawy,odSciany,202,602).mul(profil(p.z.add(539),odSciany,446,1110)).mul(strefa);
    const brzeg=profil(kanal.sub(1362),kroki(luk.add(473),946),443,264).mul(gasnie(-300,0,p.y));
    const nisko=profil(kanal.sub(1085),kroki(luk,946),434,196).mul(gasnie(-300,0,p.y))
      .mul(profil(p.z.add(1313),kanal.sub(1210),505,795));
    const brama=profil(lukBramy,p.y.sub(10215),345,652).mul(smoothstep(-710,-125,p.z));
    const reflektory=vec3(1,.62,.31).mul(slup.mul(.83).add(dolLamp.mul(.58)).add(brzeg.mul(.49)).add(brama.mul(.85)))
      .add(vec3(.64,.83,1).mul(belka.mul(.39))).add(vec3(.048,.50,.92).mul(nisko.mul(.62))).mul(REFLEKTORY).toVar();

    // Odbicia od opraw nawigacyjnych i rzuty światła roboczego z bocznych galerii.
    const krawK=gasnie(-510,-80,p.y).mul(gasnie(1260,1470,kanal));
    const dno=gasnie(-1520,-360,p.z).mul(gora).mul(krawK);
    const met=profil(kanal.sub(812),kroki(luk.add(473),946),283,223);
    const osie=profil(kanal.sub(330),kroki(luk,1892),464,260);
    const jasny=profil(odDzwigu,p.z.add(750),354,372).mul(gasnie(1180,1490,loze)).mul(strefa).mul(gora);
    const galeria=profil(odZebra,p.z.add(46),222,726).mul(profil(odSciany,odZebra,373,290)).mul(strefa);
    const odbij=vec3(.26,.65,1).mul(met.mul(.42).add(osie.mul(.13))).add(vec3(1,.50,.23).mul(osie.mul(.38))).mul(dno)
      .add(vec3(.58,.78,1).mul(jasny.mul(.75).add(galeria.mul(.28)))).mul(SKUPIONE).toVar();

    // Kolor metalu i osad w zagłębieniach. Na zużytej farbie odsłania się podkład.
    const farba=zolty.mul(gasnie(.37,.52,blacha.r));
    const baza=mix(k.rgb,k.rgb.mul(.36).add(.061),farba).mul(mix(.196,1.297,blacha.r));
    const polkula=clamp(N.z.mul(.5).add(.5),0,1);
    const otoczenie=mix(vec3(.041,.032,.029),vec3(.146,.166,.201),polkula).mul(wypelnienie);
    const dzienne=vec3(.895,.858,.794).mul(swiatlo).mul(lam);
    const otoczenieBiura=vec3(.029,.013,.004).mul(smoothstep(-180,900,p.z));
    const dyfuzja=odbij.add(otoczenie).add(dzienne).add(magazyn).add(otoczenieBiura).add(reflektory);
    const poler=mix(vec3(.94,.797,.61),vec3(1,.53,.161),zloto);
    const odbite=poler.mul(polysk.mul(.51))
      .add(vec3(.085,.124,.159).mul(F).mul(.52).mul(wypelnienie))
      .add(odbij.mul(.45).add(magazyn).add(reflektory.mul(.56)).mul(.071).mul(odw(rough)));
    const matowy=baza.mul(dyfuzja).add(odbite);
    // Odbicia pasm na pokładzie. Przecięcie promienia odbitego z dwiema
    // wewnętrznymi ścianami i spodem suwnicy. Faktura rozprasza krawędzie lamp.
    const zw=N.mul(dot(N,v).mul(2)).sub(v).toVar();
    const osX=p.x.sub(mix(-3110,3110,step(0,p.x)));
    const rz=mix(-1,1,step(0,zw.x));
    const t=max(0,float(1240).sub(osX.mul(rz))).div(max(.055,abs(zw.x))).toVar();
    const traf=p.yz.add(zw.yz.mul(t)).toVar();
    const dol=profil(traf.y.add(456),kroki(traf.x.sub(583),694),84,232);
    const goraDoku=profil(traf.y.sub(360),kroki(traf.x.sub(400),1170),173,121);
    const swietlik=profil(traf.y.add(234),kroki(traf.x.sub(400),1170),71,137);
    const paleta=vec3(.91,.522,.211).mul(dol.add(goraDoku.mul(.72))).add(vec3(.07,.55,.88).mul(swietlik));
    const strefaLustra=gasnie(1170,1260,loze).mul(gasnie(-587,-502,p.z)).mul(gora)
      .mul(gasnie(3400,7200,t)).mul(strefa).mul(smoothstep(-300,0,traf.x)).mul(gasnie(10100,11100,traf.x));
    const smugi=paleta.mul(strefaLustra).mul(.235).mul(odw(blacha.a));
    // Odbicie szeregu świetlików na obrzeżach poszycia i stali.
    const krawedz=gasnie(.024,.093,abs(zw.z.sub(.17))).mul(gasnie(.24,.87,rough));
    const swietliki=vec3(.19,.109,.063).mul(krawedz).mul(F.add(.14)).mul(blacha.r);
    // Miejscowa okluzja pod kadłubem zostaje również w cieniu planety.
    const kontakt=cienOkretu(p,statek,kurs,vec2(0));
    const barwa=matowy.add(smugi.mul(OPRAWY)).add(swietliki.mul(widocznosc)).mul(odw(kontakt.mul(.65)));
    const szyba=biura(p,n,v,F,detal,wypelnienie).add(odbite.mul(1.4));
    const powloka=mix(barwa,szyba,szyby);
    // Lampy nawigacji, ostrzegawcze i rozbłyski łuku spawalniczego.
    const mig=pow(max(0,sin(czas.mul(4))),8).mul(2.4).add(.3);
    const ruch=smoothstep(.87,.998,fract(p.y.mul(1/3350).add(czas.mul(.32))));
    const moc=mix(float(.43),mig,step(.66,k.a));
    const oprawa=mix(moc,float(1.52),step(.77,k.a));
    const litera=mix(oprawa,float(1.64),step(.875,k.a));
    const lukIskry=mix(litera,plazma.mul(17).add(3.21),step(.913,k.a));
    const emisja=mix(lukIskry,float(1.24).add(ruch.mul(1.75)),step(.954,k.a));
    const sygnatura=pasmo(.875,.913,k.a);
    const opal=k.rgb.mul(emisja).mul(1+.35*REFLEKTORY).mul(mix(vec3(1),vec3(1,.84,.68),sygnatura));
    return vec4(mix(powloka,opal,step(.55,k.a)),1);
  })();
  return mat;
}
