import './helpers/bezKarty.mjs';
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import skala from '../src/3d/ringStocznia/skalaTN.json' with { type: 'json' };
import { mapaBiurTN } from '../src/3d/ringStocznia/biuraTN.js';
import { siatkiPortowC, wczytajPortyC } from '../src/3d/ringStocznia/portyC.js';
import { ATLAS, ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { wejscieStoczni, PODEJSCIE_C } from '../src/gra/stocznia/stanStoczni.js';
import { modulStoczni } from '../src/gra/stocznia/modul.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { utworzKamere, krokKamery } from '../src/gra/kamera.js';

const uklad = ukladStoczni(wejscieStoczni(zbudujUklad(), [], 'C'));
const port = uklad.punkty.porty.find(p => p.id === 'R01');
const baza = -171.5;
let r01;
before(async () => {
  const glb = readFileSync(new URL('../assets/porty-c.glb', import.meta.url));
  // Pomiary w lokalnych osiach pochylni, przed obrotem razem z Ziemią.
  [r01] = await wczytajPortyC([{ ...port, kurs: 0 }], glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length));
});
after(() => { r01?.geo.dispose(); r01?.kanal.dispose(); r01?.tunel.dispose(); });

test('R01: siatki doku i nabrzeża używają tego samego, powtarzalnego układu świateł i pięter', t => {
  const mapa = mapaBiurTN();
  t.after(() => mapa.dispose());
  assert.equal(mapa.wrapS, THREE.RepeatWrapping);
  assert.equal(mapa.wrapT, THREE.RepeatWrapping);
  assert.equal(mapa.generateMipmaps, true);
  assert.equal(mapa.minFilter, THREE.LinearMipmapLinearFilter);
  const { data, width, height } = mapa.image;
  let jasne = 0, ciemne = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i+3] === 0) continue;
    if (data[i] > 100) jasne++;
    if (data[i] < 8) ciemne++;
  }
  assert.ok(jasne > width * height * .05 && ciemne > width * height * .15);

  // Kompilacja materiału w pamięci, bez inicjalizowania GPU. Porównujemy
  // dane z niezależnym wypiekiem i odczytujemy skalę z grafu węzłów.
  const [dok, luk] = siatkiPortowC([r01], port, uniform(new THREE.Vector3(0, 0, 1)));
  t.after(() => dok.material.dispose());
  assert.equal(dok.material, luk.material);
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const b = renderer.backend.createNodeBuilder(luk, renderer);
  b.material = b.context.material = luk.material;
  b.scene = new THREE.Scene();
  b.camera = new THREE.PerspectiveCamera();
  b.build();
  const odczyty = [...b.nodes].filter(n => n.isTextureNode && n.gradNode && n.value.name === mapa.name);
  assert.ok(odczyty.length >= 2, 'ramy i wnętrza korzystają z gradientów dla mipmap');
  assert.equal(Buffer.compare(odczyty[0].value.image.data, data), 0);
  assert.equal(skala.pietro, 3.5);
  assert.equal(skala.przeslo, 4.5);
  // Liczba prześwitów między ramami wzdłuż i w poprzek arkusza pozwala
  // sprawdzić wymiary w metrach niezależnie od rozdzielczości tekstury.
  const szyba = (x, y) => data[(y * width + x) * 4 + 3] > 127;
  const poczatek = Math.floor(data.findIndex((a, i) => i % 4 === 3 && a > 127) / 4);
  assert.ok(poczatek >= 0);
  const x = poczatek % width, y = Math.floor(poczatek / width);
  let przesla = 0, pietra = 0;
  for (let i = 0; i < width; i++) if (szyba(i, y) && !szyba((i+1) % width, y)) przesla++;
  for (let j = 0; j < height; j++) if (szyba(x, j) && !szyba(x, (j+1) % height)) pietra++;
  assert.ok([...b.nodes].some(n => n.isConstNode && n.value?.isVector2 &&
    n.value.x === przesla * skala.przeslo && n.value.y === pietra * skala.pietro));
});

// Eksport skleja biurowce w jedną siatkę, ale powiela wierzchołki na
// krawędziach ścian. Grupujemy trójkąty szkła po wspólnych punktach XYZ.
function fasady(kanal) {
  const { position, color } = kanal.attributes;
  const grupy = new Map(), v = new THREE.Vector3();
  function punkt(i) {
    v.fromBufferAttribute(position, i);
    const klucz = [v.x, v.y, v.z].join(',');
    let g = grupy.get(klucz);
    if (!g) {
      g = { obrys: new THREE.Box3().expandByPoint(v) };
      grupy.set(klucz, g);
    }
    while (g.rodzic) g = g.rodzic;
    return g;
  }
  const indeks = kanal.index.array;
  for (let i = 0; i < indeks.length; i += 3) {
    if (Math.abs(color.getW(indeks[i]) - .35) > .01) continue;
    const g = punkt(indeks[i]);
    for (let j = 1; j <= 2; j++) {
      const s = punkt(indeks[i+j]);
      if (s === g) continue;
      s.rodzic = g;
      g.obrys.union(s.obrys);
    }
  }
  return [...grupy.values()].filter(g => !g.rodzic).map(g => g.obrys);
}

test('R01: nad tarasem stoi 28 wież z jednym wysokim masztem, szkło w sekcjach po osiem kondygnacji', () => {
  const { position: p, normal, color } = r01.kanal.attributes;
  let taras = false;
  for (let i = 0; i < p.count && !taras; i++) {
    taras = Math.abs(p.getZ(i) - baza) < .01 && normal.getZ(i) > .99 && Math.abs(color.getW(i) - .06) < .01;
  }
  assert.ok(taras, 'poziom płyt tarasu');
  const szkla = fasady(r01.kanal);
  // Piony wind zaczynają się nad koleją. Oddzielamy je od 28 wież
  // sprawdzając jednocześnie wysokości i liczbę wszystkich szybów.
  const windy = szkla.filter(g => Math.abs(g.min.z - (baza - 19 * skala.pietro + 20)) < .01
    && g.max.z - g.min.z > 180);
  assert.equal(windy.length, 10);
  const wieze = szkla.filter(g => g.max.z > 0 && g.max.z - g.min.z > 180 && !windy.includes(g));
  assert.equal(wieze.length, 28);
  const wysokosci = wieze.map(({ min, max }) => {
    assert.ok(Math.abs(min.z - (baza + 4 * skala.pietro)) < .01, 'przeszklenie nad czwartą kondygnacją');
    const sekcje = (max.z - min.z) / (8 * skala.pietro);
    assert.ok(Math.abs(sekcje - Math.round(sekcje)) < .001);
    let szczyt = max.z;
    for (let i = 0; i < p.count; i++) {
      if (p.getZ(i) > szczyt && p.getX(i) >= min.x && p.getX(i) <= max.x &&
          p.getY(i) >= min.y && p.getY(i) <= max.y) szczyt = p.getZ(i);
    }
    return szczyt - baza;
  }).sort((a, b) => a - b);
  assert.ok(Math.abs(wysokosci.pop() - 1038.8) < .02);
  assert.ok(wysokosci.every(h => h >= 222 && h <= 578));
});

test('R01: podejście NABRZEZE ustawia widok z burty i daje 14 km wolnego toru wzdłuż kanału', () => {
  assert.ok(PODEJSCIE_C.opcje.some(o => o.wartosc === 'NABRZEZE'));
  const kam = utworzKamere(), u = { X: port.x, Y: port.y };
  let poza;
  modulStoczni.podejscie.call({ uklad }, { kam, u, przelaczniki: { wartosc: () => 'NABRZEZE' },
    F: { ustawGracza: (...q) => { poza = q; } } });
  const cam = krokKamery(kam, { poza, u, dt: 0 });
  const c = Math.cos(port.kurs), s = Math.sin(port.kurs);
  assert.equal(poza[3], port.kurs);
  assert.equal(poza[2], 0);
  assert.ok(cam.przod[0] * s - cam.przod[1] * c > .7, 'widok z boku w stronę habitatu');
  const x = poza[0] * c + poza[1] * s, y = poza[1] * c - poza[0] * s;
  assert.ok(x <= -7000 && x > -8000);
  // Pudełko obejmuje sylwetkę Atlasa i zapas na nierówny podział kadłuba względem środka masy.
  const tor = new THREE.Box3(new THREE.Vector3(x - 1000, y - ATLAS.W / 2 - 20, -175),
    new THREE.Vector3(x + 14000 + 1000, y + ATLAS.W / 2 + 20, 322));
  const { attributes: { position }, index } = r01.kanal;
  const trojkat = new THREE.Triangle();
  for (let i = 0; i < index.count; i += 3) {
    trojkat.setFromAttributeAndIndices(position, index.getX(i), index.getX(i+1), index.getX(i+2));
    if (tor.intersectsTriangle(trojkat)) assert.fail('przeszkoda na prostym torze Atlasa przy nabrzeżu');
  }
});
