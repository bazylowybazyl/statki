// Ruch poglądowy do oceny skali. Te same GLB, punkty dysz i układy kadłubów
// co w ruchu Terra Novy. Bez tworzenia NPC, rezerwacji slotów lub ładunku.
// Gdzie jest który statek, mówi `src/game/ringStocznia/ruchRingu21.js` (czyta go też rdzeń zderzeń). Tutaj zostaje wybór modelu.
import * as THREE from 'three/webgpu';
import { TRAFFIC_HULL_LAYOUTS } from '../../data/trafficHullLayouts.js';
import { parseShipGlb, placeShipGlbData, shipGlbUrl, SHIP_GLB_PALETTES } from '../ships3d/ships/shipGlb.js';
import { zbierzZakres } from '../zakresyWysylki.js';

import { LINIA_RUCHU, PROSTE, utworzRuchRingu21 } from '../../game/ringStocznia/ruchRingu21.js';

const TYPY = ['inter_station_shuttle', 'container_ship', 'long_haul_freighter'];
// Przy 1080p zmiana na LOD2 następuje w pobliżu 120 px długości burty.
// Od rufy zanika sylwetka węższa niż około trzy piksele.
const ODLEGLOSC = [940, 2730, 4510];

async function pobierz(plik,lod) {
  const odp = await fetch(shipGlbUrl(plik,lod));
  if (!odp.ok) throw new Error(plik + ' ' + odp.status);
  return odp.arrayBuffer();
}

function geometria(d, osie, liczba, barwy) {
  // Na odległych LOD-ach końcówki dysz nie mają emitera. Kołnierz i rdzeń
  // uzupełniamy w miejscu podanym przez model, we wspólnej partii statku.
  const nv = d.vertexCount + osie.length*9;
  const xyz = new Float32Array(3*nv), nor = new Float32Array(xyz.length);
  const rgba = new Float32Array(4*nv);
  const idx = new (nv>65535 ? Uint32Array : Uint16Array)(d.index.length+24*osie.length);
  xyz.set(d.position); nor.set(d.normal); idx.set(d.index);
  if(barwy) rgba.set(barwy);
  else {
    const paleta = {};
    for (const [k,p] of Object.entries(SHIP_GLB_PALETTES.tn)) {
      const c = new THREE.Color(p.power ? p.emissive : p.color);
      paleta[k] = [c.r,c.g,c.b,p.power];
    }
    for (let i=0; i<d.vertexCount; i++) {
      const p = paleta[d.mat[i]];
      const k = p[3] ? p[3]/1.68 : (.23+.77*d.shade[i*2+1])*(1+.11*d.shade[i*2]);
      rgba[4*i] = p[0]*k; rgba[4*i+1] = p[1]*k; rgba[4*i+2] = p[2]*k;
      rgba[4*i+3] = p[3] ? .85 : .28;
    }
  }
  let v = d.vertexCount, t = d.index.length;
  for (const [x,y,z,r] of osie) {
    const a = v;
    for (let k=0; k<=8; k++,v++) {
      const alfa = (k-1)*Math.PI/4, promien = k ? r : 0;
      xyz[v*3] = x-(k ? .14 : .65)*r;
      xyz[v*3+1] = y+Math.cos(alfa)*promien;
      xyz[v*3+2] = z+Math.sin(alfa)*promien;
      nor[v*3] = -1;
      rgba.set(k ? [.15,1.04,1.95,.85] : [2.4,3.8,4.2,.85],v*4);
      if (k) { idx[t++]=a; idx[t++]=a+1+k%8; idx[t++]=v; }
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(new THREE.BufferAttribute(idx,1));
  g.setAttribute('position',new THREE.BufferAttribute(xyz,3));
  g.setAttribute('normal',new THREE.BufferAttribute(nor,3));
  g.setAttribute('color',new THREE.BufferAttribute(rgba,4));
  // AGENT: bez DynamicDrawUsage — na kartę idą tylko zajęte miejsca (`zbierzZakres` w `ustaw`), nie cały bufor co rysunek.
  const pozycje = new THREE.InstancedBufferAttribute(new Float32Array(4*liczba),4);
  g.setAttribute('osadzenie',pozycje);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(),80000);
  g.instanceCount = 0;
  return g;
}

// Z dystansu kilku kilometrów prom ma zaledwie parę pikseli szerokości.
// Zewnętrzny obrys z sześciu przekrojów. Na rufie wciąż widać dwie
// rzeczywiste dysze, a na przeciwległym końcu kabinę i światła podejścia.
function dalekiProm(uklad) {
  const xyz=[],kolory=[],indeks=[];
  const burta=[.47,.414,.329,.28], dol=[.112,.139,.161,.28], kabina=[.038,.106,.144,.28];
  const zimny=[1.93,2.38,2.48,.91], ciemny=[.174,.158,.138,.28];
  const sekcje=[[-32,9,-4,4],[-25,12,-7,5],[8,11,-7,6],[20,10,-6,6],[29,7,-4,3],[32,5,-2,1]];
  for(let j=0;j<sekcje.length;j++) {
    const [x,w,z,h]=sekcje[j];
    const b=xyz.length/3;
    for(const [y,t] of [[-w*.68,z],[w*.68,z],[w,h*.32],[w*.77,h],[-w*.77,h],[-w,h*.32]]) {
      xyz.push(x,y,t); kolory.push(...(t<0?dol:j===4?kabina:j===0?ciemny:burta));
    }
    for(let i=0;j && i<6;++i) {
      const k=b+i,l=b+(i+1)%6;
      indeks.push(k-6,l-6,l,k-6,l,k);
    }
    if(!j || j===sekcje.length-1)
      for(let i=1;i<5;i++)indeks.push(b,b+(j?i:i+1),b+(j?i+1:i));
  }
  for(const z of [-1,1]) {
    const b=xyz.length/3;
    xyz.push(31,-3+z*6,-1,31,3+z*6,-1,31,z*6,2.45);
    kolory.push(...zimny,...zimny,...zimny);
    indeks.push(b,b+1,b+2);
  }
  const geo=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(xyz,3)).setIndex(indeks);
  geo.computeVertexNormals();
  const vertexCount=xyz.length/3;
  const g=geometria({vertexCount,position:xyz,normal:geo.attributes.normal.array,index:indeks},uklad.axes,320,kolory);
  geo.dispose();
  return g;
}

export async function wczytajTabor21(uklad, material, czytaj = pobierz) {
  const { pula, orbita } = uklad.droga;
  // Miejsca w buforach: kursy z makiety. Rodzaj kadłuba podaje `ruchRingu21`.
  const kursow = uklad.ruchome.filter(r=>r.rola==='ruch').length;
  const statki = utworzRuchRingu21({ orbita, montaz: uklad.droga.montaz });
  statki.CZYNNE[LINIA_RUCHU.DWORZEC] = statki.CZYNNE[LINIA_RUCHU.POCHYLNIE] = 0;   // rysuje je dworzec i lista przęseł
  function partia(g, nazwa) {
    const mesh=new THREE.Mesh(g,material);
    mesh.name='RingStocznia:21:ruch:'+nazwa;
    mesh.frustumCulled=false;
    return { mesh, a:g.attributes.osadzenie, ile:0, koszt:g.index.count/3 };
  }
  async function wczytaj(id,lod) {
    const u=TRAFFIC_HULL_LAYOUTS[id];
    const dane=placeShipGlbData(await parseShipGlb(await czytaj(u.file,lod)),u.uklad);
    const postoj=id==='heavy_freighter';
    // Statki na kołyskach nie świecą dyszami.
    const g=geometria(dane,postoj?[]:u.axes,postoj?32:kursow);
    return partia(g,u.file+'-'+lod);
  }
  const wszystkie=await Promise.all([...TYPY,'heavy_freighter'].flatMap(id=>[1,2].map(lod=>wczytaj(id,lod))));
  const ruch=wszystkie.slice(0,6), doki=wszystkie.slice(6);
  for(const p of doki) p.mesh.userData.postoj=true;   // stoi w miejscu, więc rzuca cień (`rzucajacyPortu`)
  const daleko=partia(dalekiProm(TRAFFIC_HULL_LAYOUTS[TYPY[0]]),'prom-tn-3');
  ruch.push(daleko);
  wszystkie.push(daleko);
  const siatki=wszystkie.map(p=>p.mesh);
  // Obsada doku jest częścią danego stanowiska. Zmienia się tylko
  // po zmianie sektora lub odczepieniu przęsła. Znak osi kadłuba
  // odpowiada podejściu od strony kanału (dziób w -Y pochylni).
  function wyzerujDoki() {
    doki[0].ile=doki[1].ile=0;
  }
  function zajmijDok(kat,promien,x0,y0,daleki) {
    const p=doki[+daleki];
    p.a.setXYZW(p.ile++,(promien+2890)*Math.cos(kat)-x0,(promien+2890)*Math.sin(kat)-y0,-331,kat-Math.PI);
    p.a.needsUpdate=true;
  }
  // Statki jadą według czasu gry, nie zegara strony: rdzeń liczy ich zderzenia z tego samego wzoru, a pauza je zatrzymuje. Ustawia go
  // klej stoczni. `cofnij` — o tyle [s] obraz jest za migawką fizyki. Bez zegara (narzędzia, testy) liczy się `czas` z wywołania.
  const zegar={czas:null,cofnij:0};
  function ustaw(x0,y0,czas,blisko,stan,oko) {
    stan.odprawa=stan.wchodzace=stan.wychodzace=stan.tranzyt=stan.trojkatyBram=0;
    stan.cywile=stan.trojkatyRuchu=stan.promy=stan.wDoku=0;
    stan.trojkatyPromow=stan.trojkatyLadowni=0;
    for(const p of ruch) p.ile=0;
    const r=orbita.r;
    let s0=pula.luk, y0Oka=0, z0=0;
    if (oko) {
      const px=oko.x-uklad.srodekRingu.x,py=oko.y-uklad.srodekRingu.y;
      const s=(orbita.kat-Math.atan2(py,px))*r;
      s0=s+Math.round((pula.luk-s)/orbita.obwod)*orbita.obwod;
      y0Oka=Math.hypot(px,py)-r;
      z0=oko.z;
    }
    if (blisko) {
      const {WE,S,BOK,Z,KURS,TYP,LINIA,D2,FAZA}=statki;
      WE[0]=zegar.czas??czas; WE[1]=s0; WE[2]=y0Oka; WE[3]=z0; WE[5]=zegar.cofnij;
      const n=statki.zbierz();
      for (let i=0; i<n; i++) {
        const l=LINIA[i], t=TYP[i], d2=D2[i];
        let p;
        if (l<LINIA_RUCHU.PROMY) {
          p=ruch[t*2 + (d2>ODLEGLOSC[t]**2 ? 1:0)];
          stan.cywile++;
        } else if (l<PROSTE) {
          p=d2>2360**2 ? daleko : ruch[d2>675**2 ? 1:0];
          stan.promy++;
          stan.trojkatyPromow+=p.koszt;
        } else if (l===LINIA_RUCHU.ODPRAWA) {
          p=t?ruch[d2>2650**2?3:2]:d2>2010**2?daleko:ruch[d2>636**2?1:0];
          stan.trojkatyBram+=p.koszt;
          stan.odprawa++;
        } else {
          p=l===LINIA_RUCHU.PROMY_BRAM && d2>2190**2 ? daleko : ruch[t*2 + (d2>ODLEGLOSC[t]**2*.56?1:0)];
          if(FAZA[i]===0) stan.wchodzace++;
          else if(FAZA[i]===2) stan.wychodzace++;
          else stan.tranzyt++;
          stan.trojkatyBram+=p.koszt;
        }
        const a=orbita.kat-S[i]/r, promien=r+BOK[i];
        p.a.setXYZW(p.ile++,promien*Math.cos(a)-x0,promien*Math.sin(a)-y0,Z[i],a-Math.PI/2+KURS[i]);
      }
      stan.wDoku=doki[0].ile+doki[1].ile;
      stan.trojkatyLadowni=doki[0].ile*doki[0].koszt+doki[1].ile*doki[1].koszt;
    }
    for (const p of wszystkie) {
      const m=p.mesh;
      const n=blisko ? p.ile:0;
      if(n>p.a.count) throw new RangeError('Przepełnienie '+m.name+' '+n);
      m.visible=n>0;
      m.geometry.instanceCount=n;
      if(n) {
        m.position.set(x0+pula.cx,y0+pula.cy,0);
        m.updateMatrix();
        if(p!==doki[0] && p!==doki[1]) zbierzZakres(p.a,0,4*n);
        stan.trojkatyRuchu+=n*p.koszt;
      }
    }
  }
  return {siatki,ustaw,wyzerujDoki,zajmijDok,statki,zegar};
}
