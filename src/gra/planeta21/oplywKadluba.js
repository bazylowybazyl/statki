// Oś X tunelu to dziób, Y to lewa burta, Z to góra w układzie P0.
// Siatka lokalna porusza się z Atlasem. Długi ślad żyje w układzie wiatru.
import {
  Data3DTexture, HalfFloatType, LinearFilter, Matrix3, RedFormat, Storage3DTexture,
  StorageBufferAttribute, Vector3, Vector4
} from 'three/webgpu';
import {
  Fn, If, Loop, clamp, dot, float, instanceIndex, ivec3, max, min, mix,
  smoothstep, step, storage, texture3D, textureStore, transpose, uniform, vec3, vec4
} from 'three/tsl';
import { SKRZYDLO, polozenieSkrzydla, dlugoscKlapy } from '../../okrety-szkielet/skrzydlaAtlasa.js';
import { ensureHalfRoundingProbe, rndF16, sroundF16 } from '../../3d/tsl/zapisF16.js';
import { zbierzZakres } from '../../3d/zakresyWysylki.js';
import { rzutCisnienia, wirowosc } from '../../../dema/planeta-seamless/rzutCisnienia.js';
import { aktywneDysze } from './sladAtlasa.js';

const X=64, Y=40, Z=36, DX=44, HZ=60, KROK=DX*HZ;
const OSIE = [[1,0,0],[0,1,0],[0,0,1]];
const n = () => vec3(X,Y,Z);
const indeks = () => ivec3(instanceIndex.mod(X),instanceIndex.div(X).mod(Y),instanceIndex.div(X*Y)).toVar();
const kernel = (nazwa, kod) => Fn(kod)().compute(X*Y*Z,[128]).setName('atlasGaz'+nazwa);
const pobierz = (tex,i) => texture3D(tex,clamp(i,ivec3(0),ivec3(X-1,Y-1,Z-1))).setSampler(false).toVar();
const sasiedzi = (tex,id,znak) => OSIE.map(os => pobierz(tex,id.add(ivec3(...os).mul(znak))));
const probka = (tex,p) => texture3D(tex,p.div(n()),float(0)).toVar();
const zaokraglij = (v,ziarno,sol) => sroundF16(v, rndF16(instanceIndex,ziarno,sol));

function pole(nazwa) {
  const t = new Storage3DTexture(X,Y,Z);
  t.name = 'Atlas — '+nazwa;
  t.type = HalfFloatType;
  t.minFilter = t.magFilter = LinearFilter;
  t.generateMipmaps = false;
  return t;
}

// Cały obrys z mapy okrętu. Puste komórki między sekcjami pozostają
// przepuszczalne. Klapy poruszają się niezależnie w kroku transportu.
export function brylaAtlasa(m) {
  const maska = new Uint8Array(X*Y*Z);
  if (m) {
    for(let j=0; j<m.H; j++) for(let i=0; i<m.W; i++) {
      const o=j*m.W+i;
      if (!Number.isFinite(m.top[o]) || !Number.isFinite(m.bot[o])) continue;
      const x=Math.floor(X/2+(m.x0+(i+0.5)*m.cell)/DX);
      const y=Math.floor(Y/2+(m.y0+(j+0.5)*m.cell)/DX);
      if (x<0 || y<0 || x>=X || y>=Y) continue;
      const lo=Math.max(0,Math.floor(Z/2+m.bot[o]/DX));
      const hi=Math.min(Z-1,Math.floor(Z/2+m.top[o]/DX));
      for(let z=lo; z<=hi; z++) maska[(z*Y+y)*X+x]=255;
    }
  }
  const t=new Data3DTexture(maska,X,Y,Z);
  t.name='Atlas — objętość kadłuba';
  t.format=RedFormat;
  t.needsUpdate=true;
  return t;
}

function skrzydla(m, klapa) {
  const y=m.y.abs().sub(klapa.x), z=m.z.sub(SKRZYDLO.poziom);
  const x=m.x.sub(SKRZYDLO.zawias).negate();
  const brzeg=float(-28).sub(clamp(y.div(SKRZYDLO.koniec),0,1).mul(264));
  const plat=max(max(float(-369).sub(m.x),m.x.sub(brzeg)),z.abs().sub(11));
  const dl=mix(dlugoscKlapy(0),dlugoscKlapy(2),clamp(y.div(SKRZYDLO.koniec),0,1));
  const s=clamp(x.mul(klapa.y).sub(z.mul(klapa.z)),0,dl).toVar();
  const dx=x.sub(s.mul(klapa.y)), dz=z.add(s.mul(klapa.z));
  const lotka=dx.pow2().add(dz.pow2()).sqrt().sub(SKRZYDLO.gruboscKlapy);
  const poza=max(y.negate(),y.sub(SKRZYDLO.koniec));
  return step(max(poza,min(plat,lotka)),DX*0.52).mul(klapa.w);
}

export function oplywKadluba(mapa) {
  const kadlub=brylaAtlasa(mapa);
  const v=pole('prędkość przelotu'), robocza=pole('unoszenie');
  const wir=pole('wirowość');
  const { rotacja, utrzymaj }=wirowosc({kernel,indeks,pobierz,sasiedzi,predkosc:v,wir});
  const a=pole('ciśnienie A'), b=pole('ciśnienie B');
  const d=pole('transport przy poszyciu'), cof=pole('stopa charakterystyki');
  const strumien=uniform(new Vector3()), klapa=uniform(new Vector4());
  const ostatni=new Vector3(), poprawka=uniform(new Vector3());
  const osie=uniform(new Matrix3()), polozenie=uniform(new Vector3());
  const ile=uniform(0,'int'), ziarno=uniform(0,'uint'), aktywny=uniform(0);
  const wyloty=new StorageBufferAttribute(2*128,4);
  const dysze=storage(wyloty,'vec4',wyloty.count).toReadOnly();
  const start=kernel('Start', () => {
    const id=indeks();
    textureStore(v,id,vec4(strumien,0));
    textureStore(b,id,vec4(0));
    textureStore(d,id,vec4(0));
  });
  const predkosc = p => vec3(...OSIE.map((os,i) => probka(v,p.sub(vec3(...os).mul(0.5)))[i])).add(poprawka).toVar();
  const adwekcja=kernel('Adwekcja', () => {
    const id=indeks(), p=vec3(id).add(0.5).toVar();
    const m=p.sub(n().mul(0.5)).mul(DX).toVar();
    const stala=max(pobierz(kadlub,id).r,skrzydla(m,klapa)).toVar();
    const ruch=vec3(0).toVar(), slad=vec4(0,0,0,1).toVar();
    If(stala.lessThan(0.5), () => {
      // Wsteczna adwekcja RK2. Nie przenosimy prędkości przez płytę.
      const polowa=p.sub(predkosc(p).mul(0.5)).toVar();
      const u=predkosc(polowa), skad=p.sub(u).toVar(), wej=probka(v,skad);
      const wolne=smoothstep(0.18,0.65,max(wej.w,probka(v,polowa).w)).oneMinus().toVar();
      const brzeg=n().sub(p).min(p).toVar();
      const w=smoothstep(0.5,4,min(brzeg.x,min(brzeg.y,brzeg.z))).toVar();
      const przed=wej.xyz.add(poprawka).mul(wolne).add(utrzymaj(id).mul(0.18));
      ruch.assign(mix(strumien,przed,w.mul(0.994)));
      const domieszka=float(0).toVar();
      Loop(ile, ({i}) => {
        const pos=dysze.element(i.mul(2)).toVar(), os=dysze.element(i.mul(2).add(1)).toVar();
        const q=m.sub(pos.xyz).toVar(), l=dot(q,os.xyz).toVar();
        If(l.greaterThan(0).and(l.lessThan(pos.w)), () => {
          const r=l.mul(0.16).add(DX*0.85);
          const f=smoothstep(0,r.pow2(),dot(q,q).sub(l.pow2())).oneMinus()
            .mul(smoothstep(0.1,1,l.div(pos.w)).oneMinus()).toVar();
          ruch.addAssign(os.xyz.mul(os.w.mul(f)));
          domieszka.assign(max(domieszka,f));
        });
      });
      // Adwekcja odwrotnej mapy w metrach. Odjęcie prądu swobodnego
      // zapobiega przesuwaniu chmury przez sam ruch okna za okrętem.
      const poprzedni=probka(d,skad).mul(wolne).toVar();
      const przes=poprzedni.xyz.mul(0.965).add(strumien.sub(u).mul(DX));
      const rozrzedzenie=max(poprzedni.w.mul(0.91),domieszka);
      slad.assign(vec4(clamp(przes,-190,190),rozrzedzenie).mul(w));
    });
    textureStore(robocza,id,vec4(zaokraglij(clamp(ruch,-3,3),ziarno,0),stala));
    textureStore(cof,id,zaokraglij(slad,ziarno,1));
  });
  const rzut=rzutCisnienia({
    rozmiar:[X,Y,Z], iteracje:7, kernel, indeks, pobierz, sasiedzi, robocza, a, b,
    zapisz(id, po, stala) {
      textureStore(v,id,vec4(zaokraglij(po,ziarno,2),stala));
      textureStore(d,id,pobierz(cof,id));
    }
  });
  const jadra=[rotacja,adwekcja,...rzut];

  function dodaj(n, pred, dl) {
    const i=ile.value*8, a=wyloty.array;
    if(i>=a.length) return;
    ile.value++;
    a[i]=n.p[0]; a[i+1]=n.p[1]; a[i+2]=n.p[2]; a[i+3]=dl;
    a[i+4]=n.d[0]; a[i+5]=n.d[1]; a[i+6]=n.d[2]; a[i+7]=0.32*pred/KROK;
  }
  let numer=-1, cel=-1;
  function ustaw(s, poza, t, wiatr, zespol, reset) {
    if (!s) { aktywny.value=0; numer=cel=-1; return; }
    aktywny.value=1;
    osie.value.setFromMatrix4(poza);
    polozenie.value.setFromMatrixPosition(poza).multiplyScalar(0.001);
    cel=Math.floor(t*HZ);
    if(reset || cel<numer-1 || cel-numer>6) numer=-1;
    if(cel<=numer) return;
    const k=s.klapy;
    klapa.value.set(polozenieSkrzydla(k),Math.cos(k*SKRZYDLO.kat),Math.sin(k*SKRZYDLO.kat),k>0.001 ? 1:0);
    const pred=s.predkosc;
    strumien.value.set(s.przeplywX*pred,s.przeplywY*pred,s.przeplywZ*pred).add(wiatr).multiplyScalar(1/KROK);
    ile.value=0;
    aktywneDysze(zespol,dodaj);
    if(ile.value) zbierzZakres(wyloty,0,ile.value*8);
  }
  function warm(renderer) {
    ensureHalfRoundingProbe(renderer);
    renderer.compute(start);
    renderer.compute(jadra);
  }
  function update(renderer) {
    if(cel<=numer) return false;
    if(numer<0) {
      renderer.compute(start);
      numer=cel-1;
      ostatni.copy(strumien.value);
    }
    while(numer<cel) {
      // Sama zmiana prędkości tunelu nie może pociągać całej chmury.
      poprawka.value.subVectors(strumien.value,ostatni);
      ostatni.copy(strumien.value);
      ziarno.value=++numer>>>0;
      renderer.compute(jadra);
    }
    return true;
  }
  function gaz(p) {
    const ruch=vec4(0).toVar();
    If(aktywny.greaterThan(0), () => {
      const q=transpose(osie).mul(p.sub(polozenie)).mul(1000/DX).div(n()).add(0.5).toVar();
      If(q.sub(0.5).abs().lessThan(vec3(0.5)).all(), () => {
        const pole=texture3D(d,q,float(0)).toVar();
        ruch.assign(vec4(osie.mul(pole.xyz).mul(0.001),clamp(pole.w,0,1)));
      });
    });
    return ruch;
  }
  return { ustaw, warm, update, gaz, pola: { predkosc:v, cisnienie:b, transport:d } };
}
