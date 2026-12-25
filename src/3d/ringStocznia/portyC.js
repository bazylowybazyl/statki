// Cztery porty z Blendera i nabrzeże. Z w górę, skala 1:1000.
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Fn, If, abs, attribute, cos, dot, float, mix, normalGeometry, positionLocal, vec3, vec4, uniform } from 'three/tsl';
import { swiatloPortu } from '../swiatloKanalu.js';
import { materialStoczniTN } from './materialStoczniTN.js';
import { dopasujLukTN } from './lukTN.js';
import { przypiszMontaz } from './montazTN.js';
import { geometriaKadlubaPrzerwy, polePokladu } from './kadlubPrzerwy21.js';
import { materialKadluba21 } from './materialKadluba21.js';
import { kadlubZUjsciem } from '../miastoB/kadlubUjscia.js';
import { zCzolamiTarasu } from './czolaTarasu21.js';

export async function wczytajPortyC(porty, bufor = null) {
  if (!bufor) {
    const r = await fetch(new URL('../../../assets/porty-c.glb', import.meta.url));
    if (!r.ok) throw new Error('porty-c.glb ' + r.status);
    bufor = await r.arrayBuffer();
  }
  const { scene } = await new GLTFLoader().parseAsync(bufor, '');
  return porty.map(p => {
    const pobierz = id => {
      const m = scene.getObjectByName(id);
      if (!m?.isMesh || m.geometry.getAttribute('color')?.itemSize !== 4) throw new Error('Brak modelu ' + id);
      const geo = m.geometry;
      m.material.dispose();
      geo.scale(1000, 1000, 1000);
      if (p.promienKanalu && id !== p.id) dopasujLukTN(geo, p.promienKanalu);
      geo.rotateZ(p.kurs);
      geo.computeBoundingSphere();
      return przypiszMontaz(geo, id);
    };
    return { p, geo: pobierz(p.id), kanal: p.id === 'R01' ? pobierz('R01-Arc') : null,
      tunel: p.id === 'R01' ? pobierz('R01-Tunel') : null, spod: pobierz(p.id + '-Spod') };
  });
}

// Jedno wywołanie rysowania na cały zamknięty profil. Osobne wierzchołki na załamaniach
// zachowują ostre krawędzie. Taki sam układ koloru i emisji jak w modelach z Blendera.
function geometriaKorpusu({ profil, punkty, n, bezPokladu }, barwy) {
  const k = profil.length, poklad = bezPokladu ? polePokladu(profil) : -1, pol = poklad < 0 ? k : k - 1, poz = new Float32Array(n * pol * 12), kolor = new Float32Array(n * pol * 16);
  const ind = new (n * pol * 4 > 65535 ? Uint32Array : Uint16Array)(n * pol * 6);
  let o = 0;
  let v = 0;
  for (let i = 0; i < n; i++) {
    const a = i * k, b = (i + 1) % n * k;
    for (let j = 0; j < k; j++) {
      if (j === poklad) continue;
      const q = (j + 1) % k;
      const [rgb, emisja] = barwy[profil[j][2]];
      ind[o++] = v; ind[o++] = v + 1; ind[o++] = v + 2;
      ind[o++] = v; ind[o++] = v + 2; ind[o++] = v + 3;
      for (const p of [a + j, b + j, b + q, a + q]) {
        poz.set(punkty.subarray(3 * p, 3 * p + 3), 3 * v);
        kolor.set(rgb, 4 * v);
        kolor[4 * v + 3] = emisja;
        v++;
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(poz, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(kolor, 4));
  geo.setIndex(new THREE.BufferAttribute(ind, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// Oprawy na elewacji i obu brzegach podejścia z base() w porty-ringu-c.py.
// Odwracamy obrót geometrii, więc plamy zostają przy lampach także po zmianie kamery.
function oswietlPodejscie(swiatlo, osie) {
  const p = positionLocal;
  const x = abs(dot(p.xy, osie.xy)).toVar();
  const y = p.y.mul(osie.x).sub(p.x.mul(osie.y)).toVar(), z = p.z;
  const plama = (a, b) => float(1).div(a.mul(a).add(b.mul(b)).add(1));
  const biale = plama(y.sub(10605).div(430), z.add(1320).div(310));
  const tor = plama(x.sub(osie.z).div(510), z.add(635).div(390));
  const rytm = cos(y.sub(380).mul(2 * Math.PI / 1500)).mul(.27).add(.73);
  const led = mix(vec3(1, .52, .15), vec3(.08, .96, .75), osie.w.greaterThan(0).select(1, 0));
  swiatlo.addAssign(vec3(.43, .73, 1).mul(biale.mul(.68)).add(led.mul(tor.mul(rytm).mul(.86))));
  If(osie.w.lessThan(0), () => {
    // H02. Ogień za szczelinami u podstawy pieców i oprawy na sterowniach.
    const piec = plama(x.sub(4180).div(1680), z.sub(580).div(355));
    const zar = plama(x.sub(4180).div(1240), z.sub(1760).div(235));
    const wieza = plama(x.sub(5910).div(865), y.sub(9360).div(840)).mul(plama(z.sub(1770).div(475), float(0)));
    swiatlo.addAssign(vec3(1, .224, .046).mul(piec.mul(1.38).add(zar.mul(.73))).add(vec3(.7, .82, 1).mul(wieza)));
  });
}

export function siatkiPortowC(modele, poczatek, slonce, korpus, barwy, czas = uniform(0),
  statek = uniform(new THREE.Vector3(0,0,1e6)), kurs = uniform(new THREE.Vector2(0,-1))) {
  const mat = new THREE.MeshBasicNodeMaterial();
  mat.name = 'ringStocznia/porty C';
  const brak = new THREE.Vector4(0, 0, 0, 0);
  const osie = uniform(brak).onObjectUpdate(({ object }) => object.userData.osiePortu ?? brak);
  mat.colorNode = Fn(() => {
    const kolor = attribute('color', 'vec4');
    const n = normalGeometry;
    const swiatlo = swiatloPortu(n, slonce, .42, float(.1).add(n.z.mul(.055)), true).toVar();
    If(osie.z.greaterThan(0), () => oswietlPodejscie(swiatlo, osie));
    return vec4(kolor.rgb.mul(mix(swiatlo, vec3(1.22), kolor.a)), 1.0);
  })();
  const siatki = [];
  for (const model of modele) {
    // Fundamenty portu leżą w środku kadłuba orbity 21, gdzie idzie tunel kolei. Pokazuje je tylko dawny mały ring (ma `krawedz`):
    // jego kadłub jest cieńszy i od spodu widać połączenia portów z habitatem.
    const { p, geo, kanal, tunel } = model, spod = korpus?.krawedz ? model.spod : null;
    const material = kanal ? materialStoczniTN(slonce, czas, model, statek, kurs) : mat;
    for (const g of [geo, kanal, tunel, spod]) {
      if (!g) continue;
      const m = new THREE.Mesh(g, material);
      if (!kanal) {
        const pas = { H02: 1870, M03: 1775, P04: 2060 }[p.id] ?? 0;
        m.userData.osiePortu = new THREE.Vector4(Math.cos(p.kurs), Math.sin(p.kurs), pas,
          p.id === 'H02' ? -1 : p.id === 'P04' ? 1 : 0);
      }
      m.name = 'RingStocznia:' + p.id + (g === kanal ? ':kanal' : g === tunel ? ':tunel' : g === spod ? ':spod' : '');
      m.position.set(p.x - poczatek.x, p.y - poczatek.y, 0);
      m.visible = false;
      siatki.push(m);
    }
  }
  if (korpus) {
    const powloka = zCzolamiTarasu((korpus.przerwa ? geometriaKadlubaPrzerwy : geometriaKorpusu)(korpus, barwy), korpus.tarasy, barwy);
    const m = new THREE.Mesh(korpus.miastoB ? kadlubZUjsciem(powloka, korpus.miastoB, barwy) : powloka, korpus.brzeg ? materialKadluba21({ slonce, brzeg: korpus.brzeg }) : mat);      // `brzeg` ma ring 21 z lewą stroną: jego spód i ściany mają wykończenie
    m.name = 'RingStocznia:korpus';
    m.visible = false;
    siatki.push(m);
  }
  return siatki;
}
