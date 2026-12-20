import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, Vector3, Triangle, Ray } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MONTAZ_TN, przypiszMontaz, wydzielCzescTN } from '../src/3d/ringStocznia/montazTN.js';
import { szablonLukuTN, szablonWiezyTN } from '../src/3d/ringStocznia/szablonyTN.js';
import { STRONA } from '../src/3d/woksele/budowa.js';

const modele = new Map();
for (const plik of ['porty-c','terra-nova/orbita-21']) {
  const b = readFileSync(new URL('../assets/'+plik+'.glb',import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
  scene.traverse(m => {
    if (!m.isMesh) return;
    const g = m.geometry;
    g.scale(1000,1000,1000);
    modele.set(m.name,przypiszMontaz(g,m.name));
  });
}

test('Granice wszystkich części Blendera odpowiadają indeksom i wymiarom obu GLB', () => {
  assert.equal(modele.size,Object.keys(MONTAZ_TN).length);
  for (const [model,czesci] of Object.entries(MONTAZ_TN)) {
    const g = modele.get(model), p = g.attributes.position.array, ind = g.index.array;
    for (const [kod,c] of Object.entries(czesci)) {
      const pudlo = [Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
      for (let j=c.start; j<c.start+c.ile; j++) for (let k=0; k<3; k++) {
        const a = p[ind[j]*3+k];
        pudlo[k] = Math.min(a,pudlo[k]);
        pudlo[k+3] = Math.max(a,pudlo[k+3]);
      }
      assert.ok(pudlo.every((a,k)=>Math.abs(a-c.pudlo[k])<.012),model+'/'+kod);
    }
  }
});

test('Do solvera miasta można przenieść jedną wieżę w metrach, bez przenoszenia nabrzeża ani zmiany buforów LOD', () => {
  const g = modele.get('R01-Arc');
  const cz = wydzielCzescTN(g,'wieza-01');
  assert.equal(cz.indeksy.length,cz.opis.ile);
  assert.notEqual(cz.pozycje.buffer,g.attributes.position.array.buffer);
  assert.notEqual(cz.indeksy.buffer,g.index.array.buffer);
  const a = szablonWiezyTN(cz);
  assert.equal(a.sieroty,0);
  assert.ok(a.n>100 && a.n<18000);
  assert.equal(a.w.info.grupy.wieza.sieroty,0);
  assert.ok(a.w.nieruchomy.some(x=>x));
  assert.ok(a.w.ciagl && a.w.klasaW.some(x=>x>=12));
  assert.ok(a.siatka.wezel.every(q=>q>=0 && q<a.n));
  assert.ok(a.siatka.uv.every((v,i)=>i%2 || (Number.isInteger(v) && v>=0 && v<cz.indeksy.length/3)));
  assert.throws(()=>szablonWiezyTN(wydzielCzescTN(modele.get('R01-Tunel'),'przeslo-00')));
});

// Kontrola grafu po usunięciu wiązań u podstawy, bez uruchamiania GPU.
// Wykrywa fałszywe podpory i zamknięcie kanału kolumnami szablonu wieży.
function polaczenie(w,ciecie) {
  const maska = w.maska.slice();
  for (const i of ciecie) for (let k=0; k<STRONA; k++) {
    const j = w.nbr[i*STRONA+k];
    if (j>=0) { maska[i] &= ~(1<<k); maska[j] &= ~(1<<(k^1)); }
  }
  const stos = [], odw = new Uint8Array(w.n);
  for (let i=0; i<w.n; i++) if (w.nieruchomy[i]) { stos.push(i); odw[i]=1; }
  while (stos.length) {
    const i = stos.pop();
    for (let k=0; k<STRONA; k++) {
      const j = w.nbr[i*STRONA+k];
      if (j>=0 && !odw[j] && (maska[i] & (1<<k))) { stos.push(j); odw[j]=1; }
    }
  }
  return odw;
}

test('Łuk jest pusty. Po odcięciu jednej strony nadal opiera się o drugi brzeg. Po obu cięciach sklepienie jest swobodne', () => {
  const profile = Object.values(MONTAZ_TN['R01-Tunel']).filter(p=>p.rodzaj==='luk');
  assert.equal(profile.length,11);
  for (const opis of profile) {
    const {w,n,stopy,dx} = szablonLukuTN(opis);
    assert.ok(n<7000 && w.ciagl);
    assert.equal(stopy[0].length,stopy[1].length);
    assert.ok(stopy[0].length>0);
    const lewe = polaczenie(w,stopy[0]), prawe = polaczenie(w,stopy[1]);
    const wolne = polaczenie(w,stopy.flat());
    for (let i=0; i<n; i++) {
      const y = Math.abs(w.pos[3*i+1]), z = w.pos[3*i+2];
      assert.ok(y-dx/2 >= 1450 || z-dx/2 > 750);
      if (w.nieruchomy[i]) { assert.ok(y>1500); continue; }
      assert.ok(lewe[i] && prawe[i] && !wolne[i]);
    }
  }
});

test('Uproszczenia doku, galerii i dzielnicy zachowują kody montażu z Blendera',()=>{
  let par=0;
  for (const [model,czesci] of Object.entries(MONTAZ_TN)) {
    const pelny=model.replace(/-LOD$/,'').replace(/^Pylon-M$/,'Pylon');
    // Hala-LOD to wspólna sylweta kilku zakładów, każdy ma własny model z bliska.
    if (model===pelny || model==='Hala-LOD') continue;
    const kody=Object.keys(MONTAZ_TN[pelny]);
    // Bliskie witryny i meble gastronomii znikają na dalekim planie.
    const majaZostac=kody.filter(k=>k!=='witryny' && k!=='kawiarnie');
    assert.deepEqual(Object.keys(czesci),majaZostac,model);
    par++;
  }
  assert.ok(par>30);
});

function sprawdzPrzeswit(model,od,do_,chodnik=false) {
  const box=new Box3(new Vector3(...od),new Vector3(...do_));
  const g=modele.get(model), p=g.attributes.position, i=g.index.array;
  const tri=new Triangle(), kolizje=[];
  const pion=new Ray(new Vector3(),new Vector3(0,0,-1)), trafiony=new Vector3();
  const punkty=new Set();
  if (chodnik) for (let x=-470;x<=470;x+=10) punkty.add(x);
  for (let j=0;j<i.length;j+=3) {
    tri.setFromAttributeAndIndices(p,i[j],i[j+1],i[j+2]);
    if (box.intersectsTriangle(tri)) kolizje.push(j/3);
    for(const x of punkty) {
      pion.origin.set(x,231,20);
      if (pion.intersectTriangle(tri.a,tri.b,tri.c,false,trafiony) && Math.abs(trafiony.z-10.5)<.05) punkty.delete(x);
    }
  }
  assert.equal(kolizje.length,0,model+' trójkąty w skrajni '+kolizje.slice(0,10));
  assert.equal(punkty.size,0,model+' przerwy w chodniku '+[...punkty].slice(0,10));
}

test('Stanowisko TN-L ma wolną skrajnię kadłuba. Wszystkie loggie mają ciągły chodnik tej samej wysokości',()=>{
  for (const sufiks of ['','-LOD']) {
    // Obrys TN-L po obrocie dziobem w stronę kanału, z zapasem 1 m.
    sprawdzPrzeswit('Pochylnia'+sufiks,[-170,2017,-463],[170,3749,-81]);
    for (let k=0;k<3;k++) {
      sprawdzPrzeswit('Loggia-'+k+sufiks,[-471,226,10.55],[471,236,13.7],true);
    }
  }
});

test('Z orbity widać oba radiatory, magistralę i pasy burty na każdej wysokości',()=>{
  function promien(model, punkt, kierunek) {
    const g=modele.get(model), p=g.attributes.position, i=g.index.array;
    const r=new Ray(new Vector3(...punkt),new Vector3(...kierunek));
    const t=new Triangle(),q=new Vector3();
    let odl=Infinity;
    for(let j=0;j<i.length;j+=3) {
      t.setFromAttributeAndIndices(p,i[j],i[j+1],i[j+2]);
      if(r.intersectTriangle(t.a,t.b,t.c,true,q)) odl=Math.min(odl,r.origin.distanceTo(q));
    }
    assert.ok(Number.isFinite(odl),model+' otwór widziany z '+punkt);
    return odl;
  }
  for(const sufiks of ['','-LOD']) {
    for(const x of [-900,-427,0,427,900]) {
      for(const z of [-2368,-2200,-1755,-1423,-1133,-1061]) {
        const d=promien('Kil'+sufiks,[x,13000,z],[0,-1,0]);
        assert.ok(d<1300 && d>750);
      }
    }
    for(const x of [-446,446]) {
      const d=promien('Zasilanie'+sufiks,[x,9723,0],[0,0,-1]);
      assert.ok(d>200 && d<300);
    }
    for(const x of [-919,0,919]) {
      const d=promien('Zasilanie'+sufiks,[x,10741,0],[0,0,-1]);
      assert.ok(d>470 && d<540);
    }
  }
  const trojkaty=id=>modele.get(id).index.count/3;
  assert.ok(trojkaty('Zasilanie-LOD')+trojkaty('Kil-LOD')<395);
});

test('Bramy G w obu LOD mają otwartą skrajnię od zewnątrz do kanału i miejsca odprawy w skrzydłach',()=>{
  // Pylon w bramie jest obrócony o pół obrotu i kończy się
  // pod górną krawędzią pomostu. Kil podpiera go od kosmosu.
  for(const model of ['Pylon-M','Pylon-LOD','Kil','Kil-LOD']) {
    sprawdzPrzeswit(model,[-1000,-2200,-595],[1000,17400,1110]);
  }
  for (const koniec of ['','-LOD']) {
    for(const model of ['Przelot','Portal','Odprawa']) {
      const nazwa=model+koniec;
      sprawdzPrzeswit(nazwa,[-1920,1350,-595],[1920,17400,1110]);
      for(const y of [4280,6310,7210,9240]) {
        sprawdzPrzeswit(nazwa,[-2530,y-248,-594],[2530,y+248,-300]);
      }
    }
  }
});
