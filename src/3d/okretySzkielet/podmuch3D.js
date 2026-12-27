// Chmura unoszonego materiału. Krótkie bufory zapamiętują punkty trafień
// w osiach planety, nie przesuwają wyrzuconego pyłu wraz z kadłubem.
import * as THREE from 'three/webgpu';
import {
  Fn, If, attribute, float, fract, int, max, mix, modelViewMatrix, normalize, sin,
  smoothstep, texture3D, varyingProperty, uniform, uniformArray, vec2, vec3, vec4
} from 'three/tsl';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { geometriaObloczkow, obloczki } from '../tsl/obloczki.js';
import { widokWAtmosferze } from './atmosfera.js';
import { cloudNoiseTexture } from '../planetGen/planetGenNoise3D.js';

const N = 8, PROBEK = 24, OKRES = 2.4, KROK = OKRES/PROBEK;
const fract01 = a => a-Math.floor(a);

function pyl() {
  const ziarna=[], poczatki=[];
  for (let i=0;i<N;i++) {
    for(let j=0;j<288;j++) {
      const k=i*288+j;
      const a=2*Math.PI*fract01((k+1)*0.61803398875);
      const n=fract01(Math.sin(k*12.1384+31.7)*15921);
      const r=fract01(Math.sin(k*8.109+17)*14333);
      ziarna.push(Math.cos(a),Math.sin(a),n,r);
      poczatki.push(i,fract01(3.14*r+n*7),Number(j>=184),fract01(k*0.306399));
    }
  }
  return geometriaObloczkow([['dKier',ziarna,4],['dPunkt',poczatki,4]]);
}

// Pył zwykłego gruntu i piasku. Inny ma `profil.slady.pyl` planety, a `profil.slady.proznia` wyłącza powietrze: pył nie
// hamuje, nie kłębi się i nie wisi, tylko rozchodzi się prostymi, płaskimi smugami, a dym rozpręża się i znika.
const PYL = [[0.33, 0.193, 0.094], [0.69, 0.276, 0.104]];

function material(slady, typ, param, pylGruntu, proznia) {
  const bryla=obloczki();
  const szum=cloudNoiseTexture();
  const vStart=varyingProperty('vec4','vStartStrugi');
  const mat=new THREE.MeshBasicNodeMaterial({ transparent:true, depthWrite:false, toneMapped:false,
    side:THREE.DoubleSide, forceSinglePass:true });
  mat.name='Atlas – wyrzut pyłu, śniegu i wody';
  mat.vertexNode=Fn(()=>{
    const z=attribute('dKier','vec4'), a=attribute('dPunkt','vec4');
    const t=fract(param.x.div(OKRES).add(a.y)).toVar();
    const id=int(a.x).toVar();
    const przedzial=max(0,t.mul(PROBEK).sub(param.z)).min(PROBEK-1.001).toVar();
    const i=id.mul(PROBEK).add(int(przedzial)).toVar();
    const punkt=mix(slady.element(i),slady.element(i.add(1)),fract(przedzial)).toVar();
    const dane=mix(typ.element(i),typ.element(i.add(1)),fract(przedzial)).toVar();
    const woda=dane.x, piasek=dane.y, snieg=dane.z;
    const pyl=piasek.mul(0.57).add(0.39);
    const udar=smoothstep(42,160,dane.w).toVar();
    const skala=udar.mul(2.6).add(1).mul(dane.w.clamp(0.18,1));
    vStart.assign(vec4(modelViewMatrix.mul(vec4(punkt.xyz,1)).xyz,a.w));
    const czas=mix(t,t.mul(1.48),woda).saturate().toVar();
    const moc=punkt.w.saturate().toVar();
    const fala=mix(1,0.84,woda).mul(moc.mul(0.68).add(0.32)).mul(skala);
    const droga=(proznia ? czas.mul(z.z.mul(1250).add(560)) : czas.mul(czas.mul(-0.49).add(1)).mul(z.z.mul(670).add(625))).mul(fala).toVar();
    const wir=proznia ? float(0) : sin(droga.mul(0.016).add(z.z.mul(15))).mul(czas).mul(36);
    const kier=z.xy, pop=vec3(kier.y.negate(),kier.x,0);
    const r=czas.mul(czas.oneMinus()).mul(4).toVar();
    const balistyka=mix(czas,z.w.mul(0.79).add(0.21).mul(r),woda).toVar();
    const wysokosc=proznia ? droga.mul(z.w.pow3().mul(0.13).add(0.012)) : balistyka.mul(mix(z.w.mul(89).add(14),z.z.mul(81).add(64),woda))
      .mul(moc.mul(0.83).add(0.17)).mul(a.z.mul(0.85).add(1)).mul(skala);
    const p=punkt.xyz.add(vec3(kier.mul(droga.add(18)),wysokosc)).add(pop.mul(wir)).toVar();
    const spadek=czas.mul(-2).add(1).mul(woda.mul(2.15).add(0.25));
    const os=normalize(vec3(kier,spadek.mul(z.w))).toVar();
    const rozmiar=mix(czas.mul(54).add(12),r.mul(16).add(6),woda).mul(moc.mul(0.58).add(0.42)).mul(skala);
    const promien=mix(proznia ? rozmiar.mul(0.55) : rozmiar,a.w.mul(2.8).add(1.3).mul(skala),a.z).toVar();
    const dl=mix(rozmiar.mul(proznia ? 3.6 : 1.51),a.w.mul(14).add(8).mul(skala),a.z).toVar();
    const gestosc=smoothstep(0,0.11,czas).mul(smoothstep(0.13,1,czas).oneMinus());
    const tau=mix(pyl.mul(0.44),0.43,woda).mul(moc).mul(gestosc).mul(a.z.mul(1.1).add(1)).mul(udar.mul(4).add(1)).mul(z.w.mul(0.67).add(0.45)).toVar();
    const ziemia=mix(vec3(...pylGruntu[0]),vec3(...pylGruntu[1]),piasek);
    const biel=mix(vec3(0.48,0.72,0.86),vec3(1.14,1.31,1.51),z.z);
    const barwa=mix(ziemia,biel,max(snieg,woda)).mul(param.y).mul(z.w.mul(0.41).add(0.75));
    const kolor=barwa.add(vec3(0.046,0.167,0.37).mul(smoothstep(0,120,droga).oneMinus()).mul(moc)).toVar();
    // Przy rozbiciu część źródeł przejmują gorące fragmenty. Dym
    // unosi się w pionie planety i odpływa od miejsca wyrzutu z wiatrem.
    If(dane.w.lessThan(0),()=>{
      const u=t.mul(mix(1,2.1,a.z)).saturate().toVar();
      const f=u.mul(1.7).sub(u.mul(u).mul(0.7)).toVar();
      const b=dane.z.mul(moc.mul(0.67).add(0.33)).max(0.13).toVar();
      const wysokosc=f.mul(z.w.mul(273).add(362)).mul(proznia ? b.mul(0.5) : b);
      const podmuch=proznia ? float(0) : f.mul(f).mul(253);
      const wirowanie=kier.mul(f.mul(76).add(21).mul(z.z).mul(b)).add(
        pop.xy.mul(sin(f.mul(7).add(a.w.mul(3))).mul(41).mul(f)));
      const xy=wirowanie.add(vec2(podmuch,podmuch.mul(-0.49)));
      p.assign(punkt.xyz.add(vec3(xy,wysokosc)));
      os.assign(normalize(vec3(xy.mul(1.6),wysokosc.add(30))));
      const ziarno=z.w.mul(0.66).add(0.63);
      promien.assign(mix(f.mul(61).add(19).mul(ziarno).mul(b),ziarno.mul(2.4),a.z).max(0.9));
      dl.assign(promien.mul(mix(1.45,7,a.z)));
      const temp=smoothstep(0.025,0.27,u.add(z.z.mul(0.093))).oneMinus().mul(dane.y).mul(woda.oneMinus());
      const jasny=vec3(0.53,0.64,0.71);
      const sadza=mix(vec3(0.034,0.026,0.025),vec3(0.23,0.20,0.185),f).mul(ziarno);
      const tlo=mix(sadza,jasny,woda).mul(param.y);
      const ogien=vec3(5.2,0.74,0.025).mul(temp.pow2()).add(vec3(1.8,0.85,0.14).mul(temp.pow2().pow2()));
      kolor.assign(tlo.add(ogien.mul(a.z.mul(2).add(1))));
      tau.assign(smoothstep(0,0.038,u).mul(smoothstep(proznia ? 0.05 : 0.21,proznia ? 0.6 : 1,u).oneMinus()).mul(moc)
        .mul(ziarno).mul(mix(0.53,1.4,a.z)).mul(mix(1,0.4,woda)));
    });
    return bryla.rzut(modelViewMatrix.mul(vec4(p,1)).xyz.toVar(),modelViewMatrix.mul(vec4(os,0)).xyz.toVar(),
      promien,dl,kolor,tau);
  })();
  mat.fragmentNode=Fn(()=>{
    const gaz=bryla.calka().toVar();
    // Odległość od wylotu w osiach powierzchni. Rzut jest już w układzie
    // kamery, wystarcza obrót odwrotny. Szczegóły unoszą się z obłokiem.
    const delta=vec4(bryla.pozycja.sub(vStart.xyz),0).mul(modelViewMatrix).xyz;
    const q=(proznia ? delta.mul(0.0026).add(vStart.w) : delta.mul(0.0026).add(vStart.w).sub(vec3(0,0,param.x.mul(0.125)))).toVar();
    const n=texture3D(szum,q).level(0).toVar();
    const f=texture3D(szum,q.mul(4.625).add(n.agr.mul(0.22))).level(0).toVar();
    const r=smoothstep(0.31,0.69,n.g.mul(0.63).add(f.a.mul(0.37))).toVar();
    const a=gaz.w.mul(r.mul(1.49).add(0.15)).saturate();
    return vec4(gaz.rgb.mul(r.mul(0.34).add(0.78)),a);
  })();
  return widokWAtmosferze(mat,false,bryla.pozycja);
}

export function podmuch(core, strugi, { pyl: pylGruntu = PYL, proznia = false } = {}) {
  // Materiał i impuls należą do chwili wyrzutu. Po przelocie nad brzegiem
  // istniejący rozbryzg opada dalej, nawet gdy dysze już podrywają piasek.
  const probki=()=>Array.from({length:PROBEK*N},()=>new THREE.Vector4(0,0,0,0));
  const typ=uniformArray(probki(),'vec4');
  const bufor=probki(), podloze=probki();
  const slady=uniformArray(probki(),'vec4');
  const param=uniform(new THREE.Vector4()), p=new THREE.Vector3();
  const mesh=new THREE.Mesh(pyl(),material(slady,typ,param,pylGruntu,proznia));
  mesh.name=mesh.material.name;
  mesh.frustumCulled=false;
  mesh.visible=false;
  core.scene.add(mesh);
  core.warmup.add({name:mesh.name,objects:()=>[mesh],layer:0,phase:'loading',variant:WARIANT_INSTANCJI});

  const piasek=new Uint8Array(PROBEK*N);
  let krok=-1, doKiedy=0, ostatnie=0;
  function zgas() {
    mesh.visible=false;
    doKiedy=0;
    ostatnie=0;
    krok=-1;
  }
  function ustaw(moc, czas, slonce, planeta, doTerenu, przejete = null) {
    if (moc>0.008) doKiedy=czas+OKRES;
    if (czas>=doKiedy) return zgas();
    mesh.visible=true;
    mesh.position.copy(planeta.position);
    mesh.quaternion.copy(planeta.quaternion);
    const teraz=Math.floor(czas/KROK);
    // W razie pominięcia klatek nie nadrabiamy więcej niż długość śladu.
    if (krok<0 || krok>teraz || teraz-krok>PROBEK) {
      for(let i=0;i<bufor.length;i++) bufor[i].w=0;
      krok=teraz-1;
    }
    for (;krok<teraz;krok++) {
      const zapis=(krok+1+PROBEK)%PROBEK;
      for(let i=0;i<N;i++) {
        const indeks=i*PROBEK+zapis;
        bufor[indeks].copy(strugi.trafienia[i]);
        podloze[indeks].copy(strugi.rodzaj[i]);
        // Pamiętaj przejęcie przy konkretnej próbce, także przez wygaszanie
        // nacisku po odcięciu ciągu. Woda, ślizg i udar mają własne próbki.
        const bit=1<<i;
        if (przejete===null || strugi.cele[i].w>0 || bufor[indeks].w<0.008) {
          ostatnie=(ostatnie & ~bit) | (przejete & bit);
        }
        piasek[indeks]=ostatnie & bit;
      }
    }
    let sila=0;
    for(let i=0;i<N;i++) {
      const podstawa=i*PROBEK;
      for(let j=0;j<PROBEK;j++) {
        const indeks=podstawa+(krok+PROBEK-j)%PROBEK, a=bufor[indeks];
        const w=slady.array[podstawa+j], rodzaj=typ.array[podstawa+j];
        if (a.w<0.008 || (przejete!==null && piasek[indeks])) {
          w.copy(j>0 ? slady.array[podstawa+j-1] : strugi.miejsca[i]);
          rodzaj.copy(j>0 ? typ.array[podstawa+j-1] : strugi.rodzaj[i]);
          w.w=0;
          continue;
        }
        rodzaj.copy(podloze[indeks]);
        p.set(a.x,a.y,a.z).applyMatrix4(doTerenu);
        w.set(p.x,p.y,p.z,a.w);
        sila=Math.max(sila,a.w);
      }
    }
    mesh.visible=sila>0;
    param.value.set(czas%(OKRES*640),0.09+0.91*THREE.MathUtils.smoothstep(slonce,-0.17,0.42),czas/KROK-teraz,0);
  }
  return { ustaw, zgas };
}
