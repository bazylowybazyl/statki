// Światło odbite w materiałach miasta ringu 21 (domy TN2, duże budynki, drzewa, dalekie bryły, nawierzchnia, jezdnie, pojazdy,
// piesi, rabaty) bez karty: WGSL z budowy three i rysunek na atrapie urządzenia. Same odczyty i kernele: `ring21OdbiciaKernele.test.mjs`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { Fn, float, textureStore, uniform, uvec2, vec3, vec4 } from 'three/tsl';
import { RING, U21, kerneleWNode, miasto } from './helpers/giRinguCpu.mjs';
import { LightGrid } from '../src/3d/fx/lightGrid.js';
import { materialMetropolii, OSIE_MIASTA, OSIE_PARCELI, stykSciany, swiatloOtoczenia } from '../src/3d/ringStocznia/materialMetropolii.js';
import { geometriaSylwety21, materialSylwet21 } from '../src/3d/ringStocznia/sylwety21.js';
import { nawierzchnia21 } from '../src/3d/ringStocznia/nawierzchnia21.js';
import { partia21, ramaMiasta21, wczytajDzielnice21 } from '../src/3d/ringStocznia/daneDzielnic21.js';
import { transport21 } from '../src/3d/ringStocznia/transport21.js';
import { zielence21 } from '../src/3d/ringStocznia/parki21.js';
import { ustawPlanOka } from '../src/3d/ringStocznia/miejscePlanu.js';
import { GI } from '../src/3d/ringStocznia/odbiciaRingu.js';
import { ustawOdbiciaRingu, ustawSiatkeRingu } from '../src/3d/ringStocznia/swiatloRingu.js';

const M = await miasto(), K = await kerneleWNode(M), { renderer, O, potoki, A } = K;
ustawSiatkeRingu(new LightGrid());   // światła walki są w każdym materiale gry
const L = uniform(new T.Vector3(.3, .2, .93).normalize());
const dane = await wczytajDzielnice21(new Uint8Array(readFileSync(new URL('../assets/terra-nova/miasto-21.bin', import.meta.url))));
const mapa = new T.DataTexture(M.mapa, 4096, 2048);
mapa.wrapS = T.RepeatWrapping; mapa.generateMipmaps = true; mapa.minFilter = T.LinearMipmapLinearFilter; mapa.magFilter = T.LinearFilter; mapa.needsUpdate = true;
const wzor = () => {
  const g = new T.BoxGeometry(), n = g.attributes.position.count;
  for (const a of ['color', 'iKorona']) g.setAttribute(a, new T.Float32BufferAttribute(new Float32Array(4 * n), 4));
  return g;
};
/** Siatki wszystkich postaci miasta z materiałami utworzonymi teraz (biorą odbicia ustawione w tej chwili). */
function postacie() {
  const atlas = new T.DataTexture(new Uint8Array(4 * 64), 8, 8), tn2 = { dane: new Float32Array(4 * 200), atlas }, w = {};
  atlas.needsUpdate = true;
  for (const [typ, p] of [['TN2', false], ['TN2', true], ['drzewa', false], ['wieże', false], ['wieże', true]]) w[typ + (p ? '-P' : '')] = partia21('proba', wzor(), materialMetropolii(L, typ, mapa, tn2, p), 2, OSIE_PARCELI).mesh;
  for (const p of [false, true]) w['bryły' + (p ? '-P' : '')] = partia21('proba', geometriaSylwety21(), materialSylwet21(L, mapa, p), 2, OSIE_MIASTA).mesh;
  w.nawierzchnia = nawierzchnia21(RING, U21, L, mapa, { obecny: () => true, adres: () => 0, pola: {} }).mesh;
  const zestaw = (typ, n, ruch, mat = new T.MeshBasicNodeMaterial()) => partia21(typ, wzor(), mat, 2, OSIE_PARCELI, true);
  const { jezdnia, kolebka, flota } = transport21(RING, U21, { ...dane, mapa }, ramaMiasta21(RING, U21), L, zestaw, () => {}, () => false);
  const partia = (nazwa) => flota.find((p) => p.mesh.name.endsWith(nazwa)).mesh;
  return { ...w, jezdnia: jezdnia.mesh, 'tunel szynowy': kolebka.mesh, 'auto z dali': partia('Auta'), 'auto z bliska': partia('Taksowka'), piesi: partia('Piesi'), rabaty: zielence21(L, mapa).mesh };
}
function wgsl(mesh) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.scene = new T.Scene(); b.camera = new T.PerspectiveCamera(); b.material = mesh.material; b.context.material = mesh.material; b.build();
  return [b.vertexShader, b.fragmentShader];
}
const ile = (kod, wzorzec) => (kod.match(wzorzec) || []).length;

/** Zmienne czytane poza gałęzią, w której dostały wartość: three tworzy zmienną przy pierwszym użyciu, więc wyrażenie policzone
 *  najpierw w `If` jest poza nim zerem, bez błędu. Przypisanie w obu gałęziach `if / else` liczy się jak przed nimi. */
function pozaGalezia(kod) {
  const zle = [], stos = [new Set()], gora = () => stos[stos.length - 1];
  for (const l of kod.slice(kod.indexOf('// flow')).split('\n')) {
    const s = l.trim();
    if (!s || /^(var|let) /.test(s)) continue;
    if (s.startsWith('}')) {
      const b = stos.pop();
      if (!stos.length) break;
      if (s !== '}') { gora().obok = b; stos.push(new Set()); continue; }   // } else {
      if (gora().obok) { for (const v of b) if (gora().obok.has(v)) gora().add(v); gora().obok = null; } else if (b.warunek) gora().obok = b;
      continue;
    }
    if (!s.startsWith('if')) gora().obok = null;
    const a = s.match(/^(nodeVar\d+)(\.\w+)? = (.*)/);
    for (const [v] of (a ? a[3] : s).matchAll(/\bnodeVar\d+/g)) if (!stos.some((b) => b.has(v))) zle.push(v);
    if (s.endsWith('{')) { const b = new Set(); b.warunek = s.startsWith('if'); stos.push(b); } else if (a) gora().add(a[1]);
  }
  return zle;
}

test('Ring 21, materiały miasta: każda postać czyta światło odbite, a bez odbić nie dostaje żadnej z ich tekstur', () => {
  for (const jest of [true, false]) {
    ustawOdbiciaRingu(jest ? O : null);
    for (const [n, mesh] of Object.entries(postacie())) {
      const [v, f] = wgsl(mesh), wspolny = v + f, bryla = n.startsWith('bryły');
      // Bryły liczą światło w rogach ścian, reszta na piksel.
      assert.equal(ile(bryla ? v : f, /texture_3d<f32>/g), !jest ? 0 : n === 'nawierzchnia' ? 1 : 2, `${n}: tekstury 3D`);
      assert.equal(wspolny.includes('ring21GiOdbicie'), jest, n);
      // Wybuchy świecą wszędzie, także na dalekich bryłach, a zabudowa je zasłania.
      assert.ok((bryla ? v : f).includes('fxGridLights'), `${n}: światła walki`);
      assert.equal((bryla ? v : f).includes('ring21WybuchPoz'), jest, `${n}: cień wybuchów`);
      for (const kod of [v, f]) assert.ok(ile(kod, /: sampler;/g) <= 10, `${n}: samplery`);
      const miejsc = Math.max(...[...v.matchAll(/@location\( (\d+) \)/g)].map((x) => +x[1]));
      assert.ok(miejsc <= 15, `${n}: ${miejsc + 1} zmiennych między etapami`);
      for (const kod of [v, f]) assert.deepEqual(pozaGalezia(kod), [], n);
      // Bez latarni z listy arterie, auta i piesi schodzą nocą do czerni; bryły, grunt i tunel mają własne światła.
      assert.equal(f.includes('latarnie21'), !bryla && n !== 'nawierzchnia' && n !== 'tunel szynowy', `${n}: latarnie`);
    }
  }
});

test('Ring 21, materiały miasta: przełączanie światła odbitego nie tworzy pipeline’ów', () => {
  ustawOdbiciaRingu(O);
  ustawPlanOka(RING.r * Math.cos(RING.kat), RING.r * Math.sin(RING.kat), 300, RING, U21);
  const scena = new T.Scene(), kamera = new T.PerspectiveCamera();
  for (const mesh of Object.values(postacie())) { if (mesh.geometry.isInstancedBufferGeometry) mesh.geometry.instanceCount = 1; mesh.frustumCulled = false; scena.add(mesh); }
  potoki.length = 0;
  renderer.render(scena, kamera);
  assert.ok(potoki.splice(0).length >= scena.children.length, 'pierwszy rysunek tworzy pipeline każdej postaci');
  for (let k = 0; k < 40; k++) { GI.gi.value = k % 10 < 5 ? 1 : 0; renderer.render(scena, kamera); }
  GI.gi.value = 1;
  assert.deepEqual(potoki, []);
  assert.deepEqual(A.zle, []);
});

test('Ring 21, materiały miasta: nocne otoczenie maleje od ulicy ku dachom, dawne światło zostaje stałe', () => {
  const h = uniform(0), gi = uniform(1), dzien = uniform(0), cel = new T.StorageTexture(4, 1);
  cel.name = 'nocne otoczenie'; cel.type = T.FloatType;
  const kernel = Fn(() => {
    const o = { niebo: float(.6), v: float(.4), odbite: vec3(0) };
    textureStore(cel, uvec2(0, 0), vec4(swiatloOtoczenia({ gora: float(.5), dzien, noc: float(1).sub(dzien.mul(.57)), widokNieba: float(1), h, o, gi }), 1));
    textureStore(cel, uvec2(1, 0), vec4(stykSciany(h, dzien), 1));
  })().compute(1);
  const w = (m, g = 1, d = 0) => { h.value = m; gi.value = g; dzien.value = d; const [a, b] = K.odczytaj(kernel, cel.name, () => null); return { swiatlo: a[0], styk: b.slice(0, 3) }; };
  const noc = [0, 10, 20, 30, 45].map((m) => w(m).swiatlo);
  for (let i = 1; i < noc.length; i++) assert.ok(noc[i] < noc[i - 1], `${noc}`);
  assert.ok(noc[0] > 1.35 * noc[4], `ulica ${noc[0]}, 45 m ${noc[4]}`);
  assert.equal(w(150).swiatlo, noc[4], 'wyżej o wieżach decyduje sam odczyt odbić');
  assert.equal(w(0, 0).swiatlo, w(60, 0).swiatlo);
  // Przyziemie: najciemniej w kącie z chodnikiem, ciepłe odbicie gaśnie najmniej, u góry nic.
  const [kat, pietro, gora] = [0, 6, 40].map((m) => w(m, 1, 1).styk);
  assert.ok(kat[1] < pietro[1] && pietro[1] < gora[1] && gora[1] > .99 && kat[2] > .2, `${kat} / ${pietro} / ${gora}`);
  assert.ok(kat[0] > kat[1] && kat[1] > kat[2]);
});
