// Odbiór strug i cienia w lokalnej ramie terenu. Ten sam węzeł
// wychylenia fali trafia do głębi planety i do powierzchni z kolorem.
import { Matrix4, Vector4 } from 'three/webgpu';
import {
  If, Loop, clamp, dot, float, length, max, min, mix, sin, smoothstep,
  uniform, uniformArray, vec2, vec3, vec4
} from 'three/tsl';

const sat = x => Math.min(1,Math.max(0,x));
const odw = x => float(1).sub(x);

// Odległość od promienia do obwiedni w metrach, po ściśnięciu
// elipsoidy do kuli. Pion i dziób zawsze pochodzą z ramy kadłuba.
function cienBryly(p, kier, x, y, z, rx, ry, rz, rozmycie) {
  const skala = vec3(1/rx,1/ry,1/rz);
  const a = p.sub(vec3(x,y,z)).mul(skala).toVar();
  const b = kier.mul(skala).toVar();
  const t = max(0, dot(a,b).negate().div(max(1e-10,dot(b,b))));
  const d = length(a.add(b.mul(t)));
  return odw(smoothstep(odw(rozmycie),rozmycie.add(1),d));
}

// Obwiednia przekroju zanurzonej części Atlasa. Współrzędna z punktu
// na fali jest już w układzie kadłuba. Kształt wynika z przekrojów P0.
function odBurty(p, srodekWraku, wymiarWraku) {
  const ster = smoothstep(-605,-367,p.x), dziob = smoothstep(285,997,p.x);
  const x = p.x.sub(clamp(p.x, -535, 929));
  const burta = ster.mul(55).add(150).sub(dziob.mul(142));
  const h = p.z.sub(dziob.mul(12));
  const r = mix(45,burta,smoothstep(-91,-50,h)).toVar();
  const bok = length(vec2(x,p.y)).sub(r);
  const dno = p.z.negate().sub(123).add(smoothstep(-216,9,p.x).mul(28))
    .add(smoothstep(358,712,p.x).mul(33));
  const poklad=p.z.sub(82).add(dziob.mul(40));
  const caly=max(bok,max(dno.mul(2.6),poklad.mul(1.65)));
  // Po złamaniu kadłuba tniemy obwiednię komórek na linii wody.
  // Wszystkie trzy osie mają znaczenie, także kiedy tonie pionowo.
  const q=p.sub(srodekWraku.xyz).abs().sub(wymiarWraku.xyz).add(wymiarWraku.w).toVar();
  const wrak=length(max(q,vec3(0))).add(min(0,max(q.x,max(q.y,q.z)))).sub(wymiarWraku.w);
  return wymiarWraku.w.greaterThan(0).select(wrak,caly);
}

// Barwy śladów na gruncie i cienia okrętu: ziemia z krateru po rozbiciu, popiół, ile światła zabiera cień i jego
// rozmycie [przyrost na metr wysokości, przy ziemi, najmniejsze, największe]. Inne ma `profil.slady` planety.
const SLADY = { ziemia: [0.18, 0.096, 0.052], popiol: [0.041, 0.028, 0.022], cien: [0.64, 0.61, 0.55], rozmycie: [0.000059, 0.13, 0.11, 0.54] };

export function przyGruncie(strugi, slady = SLADY) {
  const dysze = uniformArray(strugi.miejsca,'vec4');
  const stopy = uniformArray(Array.from({length:4},()=>new Vector4()),'vec4');
  const doStatku = uniform(new Matrix4());
  const srodek = uniform(new Vector4());
  const stan = uniform(new Vector4()); // czas, nacisk, wysunięcie skrzydeł, siła zacienienia
  const zanurzenie = uniform(0);
  const srodekWraku = uniform(new Vector4());
  const wymiarWraku = uniform(new Vector4(0,0,0,0));
  const wplyw = (p, r) => dot(p.xy.sub(srodek.xy),p.xy.sub(srodek.xy)).lessThan(r*r);
  // xy to faktyczny punkt uderzenia w ruchomym układzie planety.
  // Znak promienia odróżnia rozbicie na wodzie, w to czas od kontaktu.
  const uderzenie = uniform(new Vector4(0,0,0,0));
  const zasieg = p=>uderzenie.z.greaterThan(0).and(wplyw(p,2600));
  function sladWraku(lok) {
    const d=lok.xy.sub(uderzenie.xy).toVar();
    const p=doStatku.mul(vec4(lok,1)).xyz.toVar();
    const czas=smoothstep(0,1.3,uderzenie.w);
    const burta=vec3(p.x.sub(clamp(p.x,-580,832)),p.y,p.z.mul(0.78));
    const slad=length(burta).sub(uderzenie.z.mul(0.81).add(93));
    const wyrwa=length(d).sub(uderzenie.z.mul(czas).mul(1.37));
    const brzeg=sin(d.x.mul(0.047).add(d.y.mul(0.009))).mul(sin(d.y.mul(0.031))).mul(34)
      .add(sin(d.x.mul(0.011).sub(d.y.mul(0.019))).mul(26));
    return min(wyrwa,slad).add(brzeg);
  }
  const poWodzie = w=>uderzenie.z.lessThan(0).and(uderzenie.w.lessThan(12)).and(w.greaterThan(0));
  function falaUdaru(lok) {
    const d=length(lok.xy.sub(uderzenie.xy));
    return d.sub(uderzenie.w.mul(128).add(30));
  }
  const mocFali=()=>odw(smoothstep(0.24,12,uderzenie.w)).mul(uderzenie.z.mul(-1/330));
  const kod = {
    grunt(lok, v) {
      const p=lok.toVar(), w=v.warunki;
      const woda=max(smoothstep(0,1.8,w.x.negate()),smoothstep(0,0.0007,w.w.negate()));
      If(stan.y.greaterThan(0).and(woda.greaterThan(0)).and(wplyw(p,2100)),()=>{
        const z=float(0).toVar();
        Loop(8,({i})=>{
          const cel=dysze.element(i);
          const d=length(p.xy.sub(cel.xy)).toVar();
          If(cel.w.greaterThan(0).and(d.lessThan(447)),()=>{
            // Niecka pod osią, wał spiętrzonej wody i biegnące na zewnątrz grzbiety.
            const wal=smoothstep(27,88,d).mul(odw(smoothstep(92,167,d)));
            const fala=sin(d.mul(0.083).sub(stan.x.mul(4.5))).mul(2.4)
              .mul(smoothstep(45,109,d)).mul(odw(smoothstep(108,447,d)));
            z.addAssign(wal.mul(4.1).sub(odw(smoothstep(13,79,d)).mul(8.5)).add(fala).mul(cel.w));
          });
        });
        const dno = min(w.x.add(0.25),smoothstep(0,0.003,w.w.negate()).mul(-3));
        const dz=clamp(z.mul(woda), max(-10,min(0,dno)), 9).toVar();
        p.z.addAssign(dz);
        v.przyboj.addAssign(dz);
      });
      If(poWodzie(woda),()=>{
        const d=falaUdaru(p).toVar();
        const wal=odw(smoothstep(0,118,d.abs())).mul(17);
        const dol=odw(smoothstep(0,155,d.add(126).abs())).mul(9);
        const z=wal.sub(dol).mul(mocFali()).mul(woda).toVar();
        p.z.addAssign(z);
        v.przyboj.addAssign(z);
      });
      If(zanurzenie.greaterThan(0).and(woda.greaterThan(0)).and(wplyw(p,1720)),()=>{
        const d=odBurty(doStatku.mul(vec4(p,1)).xyz.toVar(),srodekWraku,wymiarWraku).toVar();
        const korona=odw(smoothstep(3,62,d)).mul(1.35);
        const slad=sin(d.mul(0.092).sub(stan.x.mul(3.2))).mul(0.75).mul(odw(smoothstep(0,310,d)));
        const z=korona.add(slad).mul(woda).mul(smoothstep(0,40,zanurzenie)).toVar();
        p.z.addAssign(z);
        v.przyboj.addAssign(z);
      });
      return p;
    },

    rosliny(lok) {
      If(zasieg(lok),()=>{
        lok.z.subAssign(odw(smoothstep(-42,65,sladWraku(lok))).mul(99));
      });
      If(srodek.w.greaterThan(0.01).and(wplyw(lok,1320)),()=>{
        const p=doStatku.mul(vec4(lok,1)).xyz.toVar();
        const d=float(0).toVar();
        Loop(4,({i})=>{
          const stopa=stopy.element(i);
          const r=length(p.xy.sub(stopa.xy).mul(vec2(0.014,0.022)));
          d.assign(max(d,odw(smoothstep(0.91,1.4,r)).mul(odw(smoothstep(0,46,stopa.z.sub(p.z)))).mul(stopa.w)));
        });
        lok.z.subAssign(d.mul(68));
      });
    },

    barwa(lok, barwa, slonce, woda, mikro, cienChmur) {
      const grunt=barwa.toVar();
      If(zasieg(lok),()=>{
        const d=sladWraku(lok).add(mikro.mul(73)).toVar();
        const odkryte=odw(smoothstep(-63,127,d)).mul(odw(woda)).toVar();
        const zar=odw(smoothstep(1,21,uderzenie.w)).mul(uderzenie.z.mul(1/330));
        const sucho=smoothstep(-0.15,0.42,slonce.z).mul(cienChmur.mul(0.66).add(0.34));
        const q=lok.xy.sub(uderzenie.xy);
        const koleiny=sin(q.x.mul(0.036).sub(q.y.mul(0.071)).add(sin(q.y.mul(0.022)).mul(3)));
        const ziarno=mikro.mul(1.88).add(koleiny.mul(0.15)).add(1).max(0.17);
        const barwaZiemi=vec3(...slady.ziemia).mul(sucho).mul(ziarno);
        const popiol=mix(grunt.mul(0.26).add(vec3(...slady.popiol).mul(sucho).mul(ziarno)),barwaZiemi,smoothstep(-212,58,d));
        const ogien=smoothstep(0.21,0.55,mikro.add(koleiny.mul(0.12))).mul(zar).mul(vec3(1.7,0.155,0.021));
        grunt.assign(mix(grunt,popiol.add(ogien),odkryte));
      });
      If(poWodzie(woda),()=>{
        const wal=odw(smoothstep(0,133,falaUdaru(lok).add(mikro.mul(126)).abs()));
        const piana=wal.mul(mocFali()).mul(mikro.mul(2.1).add(0.88)).mul(woda).saturate();
        const swiatlo=smoothstep(-0.15,0.42,slonce.z).mul(cienChmur.mul(0.66).add(0.34));
        grunt.assign(mix(grunt,vec3(0.78,1.05,1.18).mul(swiatlo),piana));
      });
      If(stan.w.greaterThan(0),()=>{
        const p=doStatku.mul(vec4(lok,1)).xyz.toVar();
        const kier=doStatku.mul(vec4(slonce,0)).xyz.toVar();
        const [naMetr,przyZiemi,odR,doR]=slady.rozmycie;
        const rozmycie=clamp(srodek.z.sub(lok.z).mul(naMetr).add(przyZiemi),odR,doR).toVar();
        const rzut=cienBryly(p,kier,-280,0,15,470,310,151,rozmycie).toVar();
        rzut.assign(max(rzut,cienBryly(p,kier,266,0,0,599,214,106,rozmycie)));
        rzut.assign(max(rzut,cienBryly(p,kier,726,0,-6,314,140,68,rozmycie)));
        If(stan.z.greaterThan(0.04),()=>{
          for (const znak of [-1,1]) {
            const y=stan.z.mul(289).add(127).mul(znak);
            rzut.assign(max(rzut,cienBryly(p,kier,-290,y,-20,212,218,58,rozmycie).mul(stan.z)));
          }
        });
        const mu=smoothstep(-0.02,0.15,slonce.z).mul(cienChmur);
        const ao=odw(smoothstep(120,620,srodek.z.sub(lok.z)))
          .mul(odw(smoothstep(0.66,1.85,length(p.xy.sub(vec2(97,0)).mul(vec2(1/930,1/288))))));
        const kontakt=float(0).toVar();
        If(srodek.w.greaterThan(0),()=>{
          Loop(4,({i})=>{
            const stopa=stopy.element(i);
            const r=length(p.xy.sub(stopa.xy).mul(vec2(1/72,1/47)));
            const docisk=odw(smoothstep(0,70,stopa.z.sub(p.z))).mul(stopa.w);
            kontakt.assign(max(kontakt,odw(smoothstep(0.45,1.95,r)).mul(docisk)));
            const przyNodze = cienBryly(p,kier,stopa.x,stopa.y,stopa.z.mul(0.5),39,28,114,rozmycie);
            rzut.assign(max(rzut,przyNodze.mul(stopa.w)));
          });
        });
        const cien=rzut.mul(mu).mul(stan.w).toVar();
        grunt.mulAssign(odw(cien.mul(vec3(...slady.cien))).mul(odw(ao.mul(0.29).mul(stan.w))).mul(odw(kontakt.mul(0.73))));
      });
      If(stan.y.greaterThan(0).and(wplyw(lok,2100)),()=>{
        const wyrzut=float(0).toVar(), srodekStrugi=float(0).toVar();
        Loop(8,({i})=>{
          const cel=dysze.element(i);
          const d=length(lok.xy.sub(cel.xy)).toVar();
          If(cel.w.greaterThan(0).and(d.lessThan(415)),()=>{
            const q=lok.xy.sub(cel.xy).toVar();
            const pofalowanie=sin(q.x.mul(0.049).add(q.y.mul(0.065)).add(stan.x.mul(2)))
              .add(sin(q.y.mul(0.12).sub(q.x.mul(0.027)).sub(stan.x.mul(3))).mul(0.55));
            const r=d.add(mikro.mul(94)).add(pofalowanie.mul(14)).toVar();
            const fala=sin(r.mul(0.083).sub(stan.x.mul(4.5))).mul(0.37).add(0.49);
            const wal=smoothstep(39,81,r).mul(odw(smoothstep(91,181,r)));
            const slad=odw(smoothstep(58,410,d)).mul(fala).mul(smoothstep(47,86,d));
            wyrzut.addAssign(wal.add(slad.mul(0.52)).mul(cel.w).mul(pofalowanie.mul(0.34).add(0.82)));
            srodekStrugi.addAssign(odw(smoothstep(9,110,d)).mul(cel.w));
          });
        });
        const dzien=smoothstep(-0.15,0.42,slonce.z).mul(cienChmur.mul(0.66).add(0.34));
        const wir=smoothstep(0.047,1.12,wyrzut.add(mikro.mul(1.27).mul(min(1,wyrzut.mul(8)))));
        const piana=mix(vec3(0.135,0.52,0.67),vec3(0.96,1.05,1.16),wir).mul(dzien);
        grunt.assign(mix(grunt,piana,wir.mul(woda).mul(0.91)));
        grunt.mulAssign(odw(srodekStrugi.mul(0.31).saturate()).add(wir.mul(0.15).mul(odw(woda))));
        grunt.addAssign(vec3(0.063,0.205,0.40).mul(srodekStrugi.pow2()));
      });
      If(zanurzenie.greaterThan(0).and(woda.greaterThan(0)).and(wplyw(lok,1500)),()=>{
        const p=doStatku.mul(vec4(lok,1)).xyz.toVar();
        const d=odBurty(p,srodekWraku,wymiarWraku).toVar();
        const wir=sin(p.x.mul(0.091).add(p.y.mul(0.106)).sub(stan.x.mul(2.3))).mul(5)
          .add(sin(p.x.mul(0.036).sub(p.y.mul(0.05)).add(stan.x.mul(1.63))).mul(12)).add(mikro.mul(61));
        const r=max(0,d.add(wir)).toVar();
        const ruch=sin(r.mul(0.092).sub(stan.x.mul(3.2))).mul(0.36).add(0.45);
        const piana=odw(smoothstep(0,31,r)).mul(0.79).add(odw(smoothstep(0,142,r)).mul(ruch).mul(0.32))
          .mul(smoothstep(-40,-6,d)).mul(smoothstep(0,28,zanurzenie)).mul(woda);
        const dzien=smoothstep(-0.15,0.42,slonce.z).mul(cienChmur.mul(0.59).add(0.41));
        grunt.assign(mix(grunt,vec3(0.62,0.88,1.04).mul(dzien),piana.saturate()));
      });
      return grunt;
    }
  };

  function ustaw(s, czas, macierz, rozstaw, moc, doTeren) {
    const punkt=uderzenie.value;
    // Falę po rozbiciu na wodzie bierze plusk (`src/3d/plusk/tafla.js`), gdy klej go włączy.
    // Krater i fale z rdzenia (`src/3d/osrodek/`) zastępują oba ślady.
    if (s?.rozbity && doTeren && s.nad<8400 && !strugi.ustawienia?.pole && !(s.kontaktWoda && strugi.ustawienia?.bezWody)) {
      punkt.set(s.kontaktX,s.kontaktY,s.kontaktZ,1).applyMatrix4(doTeren);
      const v=Math.sqrt(s.uderzenie*s.uderzenie+s.poslizg*s.poslizg*0.27);
      punkt.z=(s.kontaktWoda?-1:1)*(57+273*sat(v/420));
      punkt.w=s.czasWraku;
    } else punkt.z=0;
    // W trakcie tonięcia położenie fali wynika z pozy rzeczywistego
    // przekroju wraku. Piana gaśnie, gdy pokład schodzi pod wodę.
    const wymiar=wymiarWraku.value;
    if (s?.rozbity && s.wrakX1>s.wrakX0) {
      srodekWraku.value.set((s.wrakX0+s.wrakX1)/2,(s.wrakY0+s.wrakY1)/2,(s.wrakZ0+s.wrakZ1)/2,0);
      wymiar.set((s.wrakX1-s.wrakX0)/2,(s.wrakY1-s.wrakY0)/2,(s.wrakZ1-s.wrakZ0)/2,0);
      wymiar.w=Math.min(64,wymiar.x,wymiar.y,wymiar.z);
      zanurzenie.value=Math.min(18,s.zanurzenie)*sat((s.h+116)/50);
    } else {
      wymiar.w=0;
      zanurzenie.value=s?.rozbity ? 0 : s?.zanurzenie || 0;
    }
    if (!s || s.nad>=8400) {
      stan.value.set(0,0,0,0);
      srodek.value.w=0;
      return;
    }
    const e=macierz.elements;
    srodek.value.set(e[12],e[13],e[14],s.rozbity ? 0 : s.podwozie);
    if (s.rozbity) for (let i=0;i<4;i++) stopy.array[i].w=0;
    doStatku.value.copy(macierz).invert();
    // Cień jest bryłą całego kadłuba (1704 m): z odłamu, który z niego został, nie może padać pełny owal.
    const zostalo=s.rozbity && s.wrakX1>s.wrakX0 ? sat(((s.wrakX1-s.wrakX0)/1704-0.45)/0.35) : 1;
    const cien=(s.rozbity && s.woda ? sat((s.h+155)/165) : 1)*zostalo;
    stan.value.set(czas%(Math.PI*512),moc,s.rozbity ? 0 : s.klapy,sat((8400-s.nad)/5300)*cien);
    if (s.podwozie>0 && !s.rozbity) {
      for (let i=0;i<4;i++) {
        const d=i===0?s.noga0:i===1?s.noga1:i===2?s.noga2:s.noga3;
        stopy.array[i].set(rozstaw[i*3],rozstaw[i*3+1],rozstaw[i*3+2]*s.podwozie-d,s.podwozie);
      }
    }
  }
  return { kod, ustaw, dysze };
}
