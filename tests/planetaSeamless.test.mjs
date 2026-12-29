import './helpers/bezKarty.mjs';
import test from 'node:test';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { Core3D } from '../src/3d/core3d.js';
import { ustawAtmosfereOkretow, widokWAtmosferze } from '../src/3d/okretySzkielet/atmosfera.js';
import { DLUGI } from './helpers/dlugie.mjs';
import { scenaPlanety } from '../dema/planeta-seamless/planeta.js';
import { gruntWSkali } from '../dema/planeta-seamless/gruntWSkali.js';
import { wspolneDlaPlanet } from '../dema/planeta-seamless/profil.js';
import { przeplywChmur } from '../dema/ladowanie-cytadeli/przeplywChmur.js';
import { wirChmur } from '../src/gra/planeta21/wirChmur.js';
import { PELNY_PRZELOT, START_PRZELOTU } from '../dema/planeta-seamless/przelot.js';
import { gestoscChmur, zajetyOdcinek } from '../dema/planeta-seamless/poleChmur.js';
import { polePrzeplywu, usrednijSzum } from '../dema/planeta-seamless/filtrKlebow.js';
import { CYKLON, POGODA, PODSTAWA, STROP, PIETRO_WYSOKIE, ustawFazeChmur, ustawPowloke } from '../dema/planeta-seamless/chmury.js';
import { wagaSdf, zapasSdf } from '../dema/planeta-seamless/chmurySdf.js';
import assert from 'node:assert/strict';
import { DRAIN_CODE_STEP, drainFlowEncode } from '../src/3d/planetGen/planetGenDrainage.js';
import { TAU, N, OKRES, przygotujPole, probka, szum, stok, grzbiet, pierscienie, zasieg } from '../dema/planeta-seamless/pole.js';

const w = 32, h = 16, R = 5675000;

function sprawdzProbki(kod) {
  // Ten sam promień po obrocie kamery pada na inny piksel. Losowanie fazy
  // z numeru piksela zmieniało jego gęstość nawet z zatrzymanym wiatrem.
  assert.doesNotMatch(kod, /\bfragCoord\.xy\b/);
  assert.doesNotMatch(kod, /NaN|Infinity|undefined/);
}

function atrapaRenderera() {
  // Atrapa urządzenia jak w planetGenNear.test.mjs. Generujemy kod, bez init i rysowania.
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  return renderer;
}

test('wspólna atmosfera nad gruntem i na niebie buduje oba grafy WGSL bez GPU', () => {
  const renderer = atrapaRenderera();
  const { scena, ustaw, jakoscChmur, iloscKlebow, rzezbaOrbity, wypiekFrontow, promienie } = scenaPlanety(p, null, false, null, buk());
  const wypiek = renderer.backend.createNodeBuilder(wypiekFrontow, renderer);
  wypiek.build();
  assert.match(wypiek.computeShader, /textureStore/);
  assert.match(wypiek.computeShader, /texture_storage_2d<rgba8unorm/);
  assert.doesNotMatch(wypiek.computeShader, /\basin\s*\(/, 'wypiek nie wyznacza pasów wiatru dla własnego dryfu planety');
  assert.doesNotMatch(wypiek.computeShader, /NaN|Infinity|undefined/);
  assert.ok(PODSTAWA > 0 && STROP > PODSTAWA && PIETRO_WYSOKIE > STROP);
  const kamera = new THREE.PerspectiveCamera();
  const materialy = scena.children.map(o => o.material);
  assert.equal(materialy.length, 14);
  assert.equal(new Set(materialy).size, 10, 'odmiany buka dzielą graf, głazy i martwe drzewa również');
  for (const obiekt of scena.children) {
    const b = renderer.backend.createNodeBuilder(obiekt, renderer);
    b.material = b.context.material = obiekt.material;
    b.scene = scena;
    b.camera = kamera;
    b.build();
    assert.match(b.fragmentShader, /texture_3d<f32>/);
    // Odczyt mapy pogody wewnątrz marszu w obu materiałach. Sama tekstura
    // szumu 3D też generuje textureSampleLevel, trzeba rozróżnić zasoby.
    const tekstury = b.getBindings().flatMap(g => g.bindings).filter(t => t.isSampledTexture);
    const swiatlo = tekstury.find(t => t.texture === promienie.mapa);
    assert.ok(swiatlo && b.fragmentShader.includes('textureSampleLevel( ' + swiatlo.name + ','),
      'grunt, niebo i roślinność widzą to samo pole światła');
    const pasma = tekstury.find(t => t.texture.name === 'Planeta 21 — wysokość pasm');
    if (obiekt === scena.children[0]) {
      assert.match(b.vertexShader, /vLod/);
      assert.match(b.fragmentShader, /vLod/);
      for (const kod of [b.vertexShader, b.fragmentShader]) {
        assert.match(kod, /vNurt/);
        assert.match(kod, /vPrzyboj/);
        assert.ok(tekstury.some(t => t.texture.name === 'Planeta 21 — drobne fale' &&
          kod.includes('textureSampleLevel( ' + t.name + ',')), 'profil nurtu w geometrii i oświetleniu');
      }
      assert.ok(pasma);
      const t = pasma.texture;
      assert.equal(t.wrapS, THREE.RepeatWrapping);
      assert.equal(t.wrapT, THREE.ClampToEdgeWrapping);
      assert.ok(t.generateMipmaps);
      assert.equal(t.type, THREE.HalfFloatType);
      for (let i = 0; i < w * h; i++) {
        const z = Math.max(0, p.mapa[4 * i]);
        assert.ok(Math.abs(THREE.DataUtils.fromHalfFloat(t.image.data[i]) - z) <= z / 1024);
      }
      const odczyt = 'textureSampleLevel( ' + pasma.name + ',';
      assert.ok(b.fragmentShader.split(odczyt).length > 8, 'stok i horyzont w świetle dużych form');
      assert.ok(!b.vertexShader.includes(odczyt), 'rzeźba z orbity nie przesuwa wierzchołków');
    } else assert.equal(pasma, undefined);
    const mapa = tekstury.find(t => t.texture.name === 'Planeta 21 — fronty');
    assert.ok(mapa);
    const odczyt = 'textureSampleLevel( ' + mapa.name + ',';
    const petle = b.fragmentShader.split('for (').slice(1);
    const przeplyw = tekstury.find(t => t.texture === polePrzeplywu());
    assert.ok(przeplyw, 'wspólne przesunięcie kłębów');
    const czytaPrzeplyw = kod => kod.includes('textureSampleLevel( ' + przeplyw.name + ',');
    assert.ok(petle.filter(czytaPrzeplyw).length >= 2, 'przesunięcie obowiązuje także w świetle i cieniu');
    if (obiekt.geometry.isInstancedBufferGeometry) {
      assert.match(b.vertexShader, /korzen/);
      assert.ok(petle.filter(kod => kod.includes(odczyt)).length >= 2, 'chmury zasłaniają rośliny i rzucają na nie cień');
      sprawdzProbki(b.fragmentShader);
      continue;
    }
    assert.ok(petle.filter(kod => kod.split('break;')[0].includes(odczyt)).length >= 2);
    // Dolne piętro w obu materiałach i jego cień w materiale gruntu.
    const skale = tekstury.find(t => t.texture.name === 'Planeta 21 — średnie kłębów');
    assert.ok(skale);
    const czytaFiltr = kod => kod.split('break;')[0].includes('textureSampleLevel( ' + skale.name + ',');
    assert.ok(petle.filter(czytaFiltr).length >= (obiekt === scena.children[0] ? 2 : 1));
    assert.match(b.fragmentShader, /break;/);
    sprawdzProbki(b.fragmentShader);
  }
  const slonce = new THREE.Vector3(1, 0, 0);
  assert.equal(new Set(POGODA.map(p => p.wagi.join(','))).size, POGODA.length);
  for (const [i, typ] of POGODA.entries()) {
    assert.equal(typ.wagi.reduce((sum, w) => sum + w, 0), i === 0 ? 0 : 1);
    jakoscChmur(Boolean(i % 2));
    iloscKlebow(Boolean(i % 2));
    rzezbaOrbity(Boolean(i % 2));
    ustaw(0, lat, 2, probka(p, 0, lat), slonce, 10, 1, i);
    scena.children.forEach((o, j) => assert.equal(o.material, materialy[j]));
  }
});
const d = { width: w, height: h, data: new Uint8Array(w * h * 4),
  heightM: new Int16Array(w * h).fill(210), temp: new Uint8Array(w * h), moist: new Uint8Array(w * h) };
d.heightM[8 * w + 5] = 4900;
d.heightM[8 * w + 13] = -3200;
const ujscie = 4 * (8 * w + w - 1);
d.data[ujscie] = 6 * DRAIN_CODE_STEP; // odcinek na wschód przez południk 0°
d.data[ujscie + 1] = drainFlowEncode(510);
const p = przygotujPole(d, R, 21);
const lat = Math.PI * 0.5 / h;

test('lądowanie liczy każdy piksel chmur po zmianie rozmiaru, a poniżej powłoki omija compute', () => {
  const renderer = atrapaRenderera();
  const kamera = new THREE.PerspectiveCamera(50, 2611 / 1279, 1, R);
  const ruch = przeplywChmur({ oslona: { r: 104 }, hamulce: [] }, R);
  const { scena, ustaw, chmuryLotu } = scenaPlanety(p, null, false, ruch, null, kamera, null, true);
  const { krok, aktywne } = chmuryLotu;
  const jadra = [];
  let szer = 2611, wys = 1279;
  const ctx = { renderer: {
    compute: n => jadra.push(n),
    getDrawingBufferSize: v => v.set(szer, wys)
  } };
  krok.warm(ctx);
  for (const n of jadra) {
    const b = renderer.backend.createNodeBuilder(n, renderer);
    b.build();
    const kod = b.computeShader;
    assert.match(kod, /texture_storage_2d<rgba32float, write>/);
    assert.match(kod, /texture_storage_2d<rg32float, write>/);
    assert.match(kod, /@workgroup_size\(\s*64/);
    assert.match(kod, /textureSampleLevel/);
    sprawdzProbki(kod);
  }
  const teren = scena.children[0];
  const b = renderer.backend.createNodeBuilder(teren, renderer);
  b.material = b.context.material = teren.material;
  b.scene = scena;
  b.camera = kamera;
  b.build();
  assert.match(b.fragmentShader, /texture_storage_2d<rgba32float, read>/);
  const px = b.fragmentShader.match(/let (nodeConst\d+) = vec2<u32>\( fragCoord\.xy \);/)?.[1];
  assert.match(b.fragmentShader, new RegExp(`textureLoad\\( \\w+, vec2<i32>\\( ${px} \\)`));
  assert.doesNotMatch(b.fragmentShader, /NaN|Infinity|undefined/);
  const s = probka(p, 0, lat), sun = new THREE.Vector3(1, 0, 0);
  function kadr(h, chmury = 1) {
    jadra.length = 0;
    ustaw(0, lat, h - s.h, s, sun, 10, chmury);
    krok.update(ctx);
    assert.equal(jadra.length, aktywne.value);
    if (jadra.length) assert.equal(jadra[0].count, Math.ceil(szer / 8) * Math.ceil(wys / 8) * 64);
    return jadra[0]?.name;
  }
  assert.equal(kadr(320000), undefined);
  assert.equal(kadr(30000), 'cytadelaChmuryLotu');
  szer = 1440; wys = 900;
  assert.equal(kadr(4500), 'cytadelaChmuryLotu');
  ruch.lawica.value = 1;
  ruch.osLadowiska.set(s.x, s.y, s.z).normalize();
  assert.equal(kadr(3000), 'cytadelaLawica');
  kamera.rotation.x = Math.PI / 2;
  assert.equal(kadr(3000), 'cytadelaChmuryLotu');
  assert.equal(kadr(4500, 0), undefined);
  assert.equal(kadr(650), undefined);
});

test('głębia do chmur zachowuje cel, maskę kamery i stan czyszczenia również po błędzie', async () => {
  const kamera = new THREE.PerspectiveCamera(), model = new THREE.Mesh(), kula = new THREE.Mesh();
  kamera.layers.set(3);
  const tlo = new THREE.Color(0x274168), czyszczenie = tlo.clone(), ekran = {};
  let cel = ekran, alfa = 0.6, gotowe, proba = 0, inicjalizacje = 0;
  const renderer = {
    depth: false, stencil: true, autoClear: false, autoClearColor: false, autoClearDepth: false, autoClearStencil: true,
    getRenderTarget: () => cel, setRenderTarget: v => { cel = v; },
    getClearAlpha: () => alfa, getClearColor: v => v.copy(czyszczenie),
    setClearColor(c, a) { czyszczenie.set(c); alfa = a; },
    initRenderTarget(t) { assert.equal(t.texture, glebia.tekstura); inicjalizacje++; },
    compileAsync(scena, k) {
      assert.equal(k, kamera);
      assert.equal(k.layers.mask, 1);
      assert.equal(scena.children[0], model);
      assert.equal(cel.texture, glebia.tekstura);
      assert.equal(cel.samples, 0);
      assert.equal(this.depth, true);
      assert.equal(this.stencil, false);
      return Promise.resolve('gotowe');
    },
    render(scena, k) {
      assert.equal(k, kamera);
      assert.equal(k.layers.mask, 1);
      assert.equal(scena.children[0], model);
      assert.ok(model.matrixWorld.equals(kula.matrixWorld));
      assert.ok(model.matrix.equals(kula.matrixWorld));
      assert.equal(cel.texture, glebia.tekstura);
      assert.deepEqual([cel.width, cel.height], [801, 457]);
      assert.deepEqual([czyszczenie.getHex(), alfa], [0, 0]);
      assert.ok(this.autoClear && this.autoClearColor && this.autoClearDepth && !this.autoClearStencil);
      if (proba++ === 0) throw new Error('próba przerwanego rysowania');
    }
  };
  const glebia = Core3D.glebiaPlanety.call({
    cameraPersp: kamera, renderer, warmup: { track: p => { gotowe = p; } }
  });
  const przywrocone = () => {
    assert.equal(cel, ekran);
    assert.equal(kamera.layers.mask, 1 << 3);
    assert.equal(alfa, 0.6);
    assert.ok(czyszczenie.equals(tlo));
    assert.ok(!renderer.depth && renderer.stencil);
    assert.ok(!renderer.autoClear && !renderer.autoClearDepth && !renderer.autoClearColor && renderer.autoClearStencil);
  };
  glebia.warm(model);
  przywrocone();
  assert.equal(await gotowe, 'gotowe');
  kula.position.set(1e6, 3e6, -9e6);
  kula.updateMatrixWorld();
  const rysuj = () => glebia.rysuj(model, kula, 801, 457);
  const v = glebia.tekstura.version;
  assert.throws(rysuj, /przerwanego rysowania/);
  przywrocone();
  assert.ok(glebia.tekstura.version > v, 'odnowione wiązania tekstury po zmianie rozmiaru');
  kula.matrixWorld.makeTranslation(4, 17, -200);
  rysuj();
  przywrocone();
  assert.equal(inicjalizacje, 2, 'rozgrzewka i jedna zmiana rozmiaru');
});

test('Atlas filtruje niebo i grunt we wspólnym przekroju i liczy krawędzie na pełnej siatce', DLUGI, () => {
  const renderer = atrapaRenderera();
  const kamera = new THREE.PerspectiveCamera(51, 2386 / 1220, 1, R);
  const cel = new THREE.RenderTarget(1, 1, { type: THREE.FloatType });
  let model;
  const glebia = { tekstura: cel.texture, warm(o) { model = o; } };
  const slad = wirChmur({ R }, new THREE.Matrix4(), { mapa: { W: 0, H: 0 } });
  const { scena, chmuryLotu, promienie, przelot, uniformy } = scenaPlanety(p, null, false, slad, null, kamera, null, true, true, glebia);
  const jadra = [];
  chmuryLotu.krok.warm({ renderer: { compute: n => jadra.push(n) } });
  assert.equal(model.geometry, scena.children[0].geometry);
  assert.equal(model.matrixAutoUpdate, false);
  function zbuduj(o) {
    const b = renderer.backend.createNodeBuilder(o, renderer);
    if (o.material) {
      b.material = b.context.material = o.material;
      b.scene = scena;
      b.camera = kamera;
    }
    b.build();
    const kod = b.computeShader || b.fragmentShader;
    assert.doesNotMatch(kod, /NaN|Infinity|undefined/);
    assert.ok((kod.match(/: sampler;/g)?.length || 0) <= 16, 'limit samplerów ' + o.name);
    assert.ok((kod.match(/texture_storage_[23]d</g)?.length || 0) <= 4, 'limit tekstur storage ' + o.name);
    if (!o.material) sprawdzProbki(kod);
    const tekstury = b.getBindings().flatMap(g => g.bindings).filter(t => t.isSampledTexture);
    return { wierzcholki: b.vertexShader, kod, tekstury, ma: t => tekstury.some(b => b.texture === t) };
  }
  const [lokalny, blask, wysokie, pary, zeruj, gladkie, krawedzie, nadStatkiem] = jadra.map(zbuduj);
  const powietrze = new Set();
  slad.krok.warm({ renderer: { compute: ns => {
    for (const n of Array.isArray(ns) ? ns : [ns]) powietrze.add(n);
  } } });
  const strugi = new Map(Array.from(powietrze,n=>[n.name,zbuduj(n)]));
  const transport = ['atlasAdresySladu','atlasTransportChmur'].map(n=>strugi.get(n));
  const gaz = strugi.get('atlasGazProjekcja').tekstury.find(t=>t.store && t.texture.name.includes('transport przy poszyciu')).texture;
  assert.ok(strugi.get('atlasGazAdwekcja').ma(gaz));
  assert.ok(strugi.get('atlasGazAdwekcja').tekstury.some(t=>t.texture.name === 'okręt — objętość kadłuba'));
  const przesuniecie = transport[1].tekstury.find(t => t.store).texture;
  assert.ok(transport[0].ma(przesuniecie) && przesuniecie instanceof THREE.Storage3DTexture);
  for (const graf of [lokalny, blask, wysokie, gladkie, krawedzie, nadStatkiem, zbuduj(przelot.mesh), zbuduj(promienie.wypiek)]) {
    assert.ok(graf.ma(przesuniecie) && graf.ma(gaz), 'marsz, obie drogi światła i cień czytają to samo pole kropel');
  }
  assert.match(blask.kod, /texture_storage_3d<rgba16float, write>/);
  assert.ok(nadStatkiem.ma(przelot.mapa), 'wspólny obraz chmur z orbity dla planety i okrętu');
  const siatka = blask.tekstury.find(t => t.store).texture;
  assert.equal(siatka.image.width, 80);
  assert.equal(siatka.image.depth, 80);
  assert.ok(lokalny.ma(siatka), 'osłabione światło w bliskiej chmurze');
  assert.ok(!krawedzie.ma(siatka), 'ostre krawędzie zawsze z pełnym promieniem do Słońca');
  assert.equal(lokalny.kod.match(/texture_storage_2d<rgba32float, write>/g)?.length, 2);
  assert.match(wysokie.kod, /texture_storage_2d<rgba16float, write>/);
  assert.ok(lokalny.ma(cel.texture), 'dolne kłęby kończą się na pierwszej widocznej powierzchni');
  assert.ok(wysokie.ma(cel.texture), 'górne piętro kończy marsz na gruncie');
  for (const graf of [lokalny, wysokie]) {
    const nazwa = graf.tekstury.find(t => t.texture === cel.texture).name;
    const odczyty = graf.kod.split('textureLoad( ' + nazwa + ',').slice(1);
    assert.equal(odczyty.length, 4);
    for (const odczyt of odczyty) assert.match(odczyt, /^[^\n]+\n\s+\w+ = abs\( \w+\.x \)/,
      'znak matowej powierzchni nie odwraca kierunku marszu');
  }
  assert.match(gladkie.kod, /texture_storage_2d<rgba8unorm, write>/);
  assert.match(zeruj.kod, /atomicStore/);
  assert.match(gladkie.kod, /atomicAdd/);
  assert.match(krawedzie.kod, /atomicLoad/);
  assert.doesNotMatch(krawedzie.kod, /atomicAdd/);
  const zapis = lokalny.tekstury.filter(t => t.store).map(t => t.texture);
  const lokalne = zapis.filter(t => t.type === THREE.FloatType);
  const { przed, za } = chmuryLotu.obiekty;
  assert.equal(zapis.length, 4);
  assert.ok(zapis.includes(przed) && zapis.includes(za), 'profil krycia powstaje w tym samym marszu co widok');
  const gora = wysokie.tekstury.find(t => t.store).texture;
  assert.equal(pary.tekstury.find(t => t.store).texture, gora, 'pary i orbita współdzielą bufor');
  const zrodloPar = pary.tekstury.find(t => !t.store && lokalne.includes(t.texture));
  assert.equal(zrodloPar.texture.name, 'Planeta 21 — chmury');
  assert.equal(pary.kod.split('textureLoad( ' + zrodloPar.name + ',').length - 1, 9,
    'fazy w jednym kadrze z sąsiadami po obu osiach i przekątnych');
  assert.ok(lokalny.kod.split('% 2u').length >= 3, 'cztery fazy pod światło przy rozgarnianiu kropel');
  assert.match(pary.kod, /0\.0625/);
  const wynik = gladkie.tekstury.filter(t => t.store && t.texture.type === THREE.HalfFloatType).map(t => t.texture);
  assert.equal(wynik.length, 2);
  assert.equal(lokalne.length, 2);
  for (const graf of [gladkie, krawedzie]) {
    assert.ok(graf.ma(cel.texture), 'odcinek kończy się na pierwszej widocznej powierzchni');
    assert.match(graf.kod, /(\w+)\.x != 0\.0 [^\n]*\n\s*\w+ = abs\( \1\.x \)/);
    assert.match(graf.kod, /\.x < 0\.0 .*\.w < 0\.0019 .* > 0\.41/,
      'pominięcie cienia tylko pod jasną, nieprzejrzystą chmurą na matowym podłożu');
    const mapa = graf.tekstury.find(t => t.texture === promienie.mapa);
    // Za pętlą smug ta sama mapa daje jeszcze pojedynczy cień gruntu.
    const smugi = graf.kod.match(/^([ \t]*)for \( var i .*i \+= 4 \) \{([\s\S]*?)^\1\}/m)?.[2];
    assert.ok(smugi && mapa, 'promień światła w grupach po cztery próbki');
    assert.equal(smugi.split('textureSampleLevel( ' + mapa.name + ',').length - 1, 4,
      'każdy odcinek grupy ma własną próbkę także przy grani');
    for (const pole of [...wynik, ...lokalne]) assert.ok(graf.ma(pole));
    const momenty = graf.tekstury.find(t => t.texture.name === 'Planeta 21 — droga światła');
    assert.equal(graf.kod.split('textureLoad( ' + momenty.name + ',').length - 1, 8,
      'cztery próbki światła lokalnego i cztery dolnego piętra z tego samego bufora');
    const b = graf.tekstury.find(t => t.texture === gora);
    assert.equal(graf.kod.split('textureLoad( ' + b.name + ',').length - 1, 8,
      'czterej sąsiedzi dla górnego piętra i czterej przy horyzoncie');
  }
  const fronty = lokalny.tekstury.find(t => t.texture.name === 'Planeta 21 — fronty')?.texture;
  assert.ok(fronty, 'lokalny marsz czyta mapę frontów');
  const kleby = lokalny.kod.match(/^([ \t]*)for \( var i .*i32\( ceil\( .*\) \{([\s\S]*?)^\1\}/m)?.[2];
  assert.ok(kleby, 'niepełny ostatni odcinek przy powierzchni');
  assert.match(lokalny.kod, /max\( 0\.68, .*\/ 40\.0/);
  assert.match(kleby, /< 0\.0007 /);
  const front = lokalny.tekstury.find(t => t.texture === fronty);
  assert.equal(kleby.split('textureSampleLevel( ' + front.name + ',').length - 1, 1,
    'pogoda w miejscu każdej próbki dolnych kłębów');
  const [glebiaGruntu, grunt, niebo, kepy] = [model, ...scena.children.slice(0, 3)].map(zbuduj);
  for (const graf of [glebiaGruntu, grunt]) {
    for (const pole of ['vLok', 'vWarunki', 'vDelta', 'vPustynia']) assert.ok(graf.wierzcholki.includes(pole), pole);
    assert.ok(graf.tekstury.some(t => t.texture.name === 'Planeta 21 — drobne fale'), 'wspólne fale na wodzie');
  }
  assert.doesNotMatch(glebiaGruntu.wierzcholki, /vCienGor|vStoliwo|vNorm/);
  assert.match(grunt.wierzcholki, /vCienGor/);
  assert.ok(!glebiaGruntu.ma(cel.texture), 'bez próbkowania celu podczas zapisu');
  assert.match(glebiaGruntu.kod, /-0\.001\b/, 'matowe podłoże ma ujemny znak głębi');
  assert.ok(!glebiaGruntu.ma(wynik[0]));
  for (const graf of [grunt, niebo]) {
    assert.ok(wynik.every(graf.ma));
    assert.ok(!lokalne.some(graf.ma));
    assert.ok(!graf.ma(gora));
    assert.ok(!graf.ma(fronty), 'bez drugiego marszu przez chmury we fragmencie');
  }
  // Grunt w mniejszej rozdzielczości: mały cel dostaje cały materiał, a kadr czyta z niego samą barwę.
  const barwaGruntu = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType });
  let maly;
  const wSkali = gruntWSkali({ glebiaPlanety: ({ typ }) => {
    assert.equal(typ, THREE.HalfFloatType);
    return { tekstura: barwaGruntu.texture, warm(o) { maly = o; } };
  } }, scena.children[0], uniformy, chmuryLotu.naEkran);
  wSkali.krok.warm();
  assert.equal(maly.geometry, scena.children[0].geometry);
  const [malyGrunt, odczyt] = [maly, wSkali.kadr].map(zbuduj);
  assert.ok(wynik.every(malyGrunt.ma) && !malyGrunt.ma(barwaGruntu.texture));
  assert.ok(odczyt.ma(barwaGruntu.texture) && !wynik.some(odczyt.ma) && !odczyt.ma(cel.texture));
  assert.ok(odczyt.kod.length < malyGrunt.kod.length / 4, 'w kadrze zostaje sam odczyt');
  scena.children[0].visible = true;
  wSkali.ustaw(0.7);
  assert.deepEqual([scena.children[0].visible, wSkali.kadr.visible], [false, true]);
  scena.children[0].visible = true;
  wSkali.ustaw(1);
  assert.deepEqual([scena.children[0].visible, wSkali.kadr.visible], [true, false], 'przy pełnej skali zwykły grunt');
  assert.ok(!wynik.some(kepy.ma), 'liść kończy swój promień wcześniej niż grunt');
  assert.ok(lokalne.every(kepy.ma));
  const kadlub = new THREE.Mesh(new THREE.BoxGeometry(), widokWAtmosferze(new THREE.MeshBasicNodeMaterial()));
  assert.ok(!zbuduj(kadlub).ma(przed), 'bez planety nie ma kosztu chmur na okręcie');
  ustawAtmosfereOkretow(renderer, chmuryLotu.obiekty.widok);
  const poszycie = kadlub.material.clone();
  for (const m of [poszycie, widokWAtmosferze(new THREE.MeshBasicNodeMaterial(), true)]) {
    kadlub.material = m;
    const graf = zbuduj(kadlub);
    assert.ok(graf.ma(przed) && graf.ma(za) && wynik.some(graf.ma));
    if (m === poszycie) assert.ok(wynik.every(graf.ma), 'poszycie widzi to samo rozproszone światło co spód chmury');
    assert.ok(graf.ma(cel.texture), 'ten sam grunt zasłania kadłub i kończy marsz chmur');
    assert.match(graf.kod, /discard/);
    assert.ok(!graf.ma(fronty) && !lokalne.some(graf.ma), 'bez powtórnego marszu na kadłubie');
  }
});

test('kilka planet w jednej grze: niebo i okręty liczą kierunki z kamery tej planety, przy której jest gracz', () => {
  const wspolne = wspolneDlaPlanet(), glebia = { tekstura: new THREE.RenderTarget(1, 1, { type: THREE.FloatType }).texture, warm() {}, rysuj() {} };
  const planety = [0, 1, 2].map(() => {
    const kamera = new THREE.PerspectiveCamera(51, 1.8, 1, R);
    return { kamera, u: scenaPlanety(p, null, false, null, null, kamera, null, true, true, glebia, null, wspolne).uniformy };
  });
  for (const [i, { kamera, u }] of planety.entries()) {
    kamera.matrixWorld.makeRotationX(0.3 + i);
    assert.deepEqual(u.widokLokalny.value.elements, new THREE.Matrix4().makeRotationX(0.3 + i).elements, `planeta ${i}`);
  }
});

test('Atlas pomija marsz poza atmosferą i pod chmurami oraz obsługuje nieparzyste rozmiary bufora', () => {
  const kamera = new THREE.PerspectiveCamera(51, 2386 / 1220, 1, R);
  const cel = new THREE.RenderTarget(1, 1, { type: THREE.FloatType });
  const prace = [], rozgrzane = new Set();
  let model, szer = 2386, wys = 1220, skala = 1;
  const bok = v => Math.ceil(v * skala);
  const glebia = {
    tekstura: cel.texture,
    warm(o) { model = o; },
    rysuj(o, kopia, w, h, rw = w, rh = h) {
      assert.equal(o, model);
      assert.equal(kopia, scena.children[0]);
      assert.deepEqual([w, h], [szer, wys], 'cel ma zawsze rozmiar ekranu');
      assert.deepEqual([rw, rh], [bok(szer), bok(wys)]);
      prace.push('grunt');
    }
  };
  const { scena, ustaw, chmuryLotu } = scenaPlanety(p, null, false, null, null, kamera, null, true, true, glebia);
  const { krok, aktywne } = chmuryLotu;
  krok.warm({ renderer: { compute: n => rozgrzane.add(n) } });
  const [marsz, blask, orbitalny, pary, zeruj, gladkie, krawedzie, nadStatkiem] = rozgrzane;
  const zlozenie = [zeruj, gladkie, krawedzie];
  const atmosfera = ['grunt', ...zlozenie];
  const zChmurami = ['grunt', marsz, ...zlozenie];
  const ctx = { renderer: {
    compute(n) {
      for (const j of Array.isArray(n) ? n : [n]) {
        assert.ok(rozgrzane.has(j), 'tylko rozgrzane jądra');
        prace.push(j);
      }
    },
    getDrawingBufferSize: v => v.set(szer, wys)
  } };
  const s = probka(p, 0, lat), sun = new THREE.Vector3(1, 0, 0);
  function kadr(h, baza, oczekiwane, wl = 1) {
    prace.length = 0;
    s.baza = baza;
    ustaw(0, lat, h - baza, s, sun, 10, wl);
    krok.update(ctx);
    const nazwy = lista => lista.map(x => x.name ?? x);
    assert.deepEqual(nazwy(prace), nazwy(oczekiwane));
    assert.equal(aktywne.value, Number(prace.includes(gladkie)));
    if (aktywne.value) {
      const x = bok(szer), y = bok(wys);
      assert.equal(marsz.count, Math.ceil(Math.ceil(x / 2) / 8) * Math.ceil(Math.ceil(y / 2) / 8) * 64);
      assert.equal(orbitalny.count, marsz.count);
      assert.equal(pary.count, marsz.count);
      assert.ok(!prace.includes(orbitalny) || !prace.includes(pary), 'jeden zapis do wspólnego bufora');
      assert.equal(gladkie.count, Math.ceil(x / 8) * Math.ceil(y / 8) * 64);
      assert.equal(krawedzie.count, x * y);
    }
  }
  const oba = ['grunt', marsz, orbitalny, ...zlozenie];
  kadr(PELNY_PRZELOT, 0, []);
  const o = chmuryLotu.obiekty;
  o.ustaw(255, 139000, {x: 0.1, y: -0.5});
  kadr(139000, 0, [nadStatkiem]);
  const okno = o.okno.value;
  assert.ok(nadStatkiem.count === okno.w ** 2 && okno.w >= 16 && okno.w <= 64);
  assert.equal(okno.x + okno.w / 2, Math.floor(0.55 * szer));
  assert.equal(okno.y + okno.w / 2, Math.floor(0.75 * wys));
  o.ustaw(255, 139000, {x: 1.5, y: 0});
  kadr(139000, 0, []);
  o.ustaw(24000, 127000, {x: 0, y: 0});
  kadr(151000, 0, []);
  assert.equal(okno.w, 0);
  kadr(PELNY_PRZELOT - 1, 0, oba);
  szer = 2609; wys = 1281;
  kadr(82600, 4100, oba);
  kadr(82600, 4100, [], 0);
  kadr(START_PRZELOTU + 500, 1400, ['grunt'], 0);
  kadr(40001, 4100, oba);
  kadr(40000, 4100, zChmurami);
  // Mniejsza skala: mniej pracy w tych samych teksturach, bez tworzenia ich od nowa. Nad progiem przelotu głębia niesie
  // też barwę planety, więc skala wraca do pełnej.
  const wersje = [o.przed.version, o.za.version];
  for (const s of [0.55, 0.8, 0.5]) {
    skala = s;
    chmuryLotu.ustawSkale(s);
    kadr(40001, 4100, oba);
    assert.deepEqual([o.przed.version, o.za.version], wersje, 'bez nowych tekstur');
  }
  skala = 1;
  kadr(START_PRZELOTU + 1500, 1400, oba);
  chmuryLotu.ustawSkale(1);
  kadr(40000, 4100, zChmurami);
  const horyzont = ['grunt', marsz, pary, ...zlozenie];
  const blisko = ['grunt', blask, marsz, pary, ...zlozenie];
  kadr(15001, 0, zChmurami);
  kadr(15000, 0, zChmurami);
  kadr(14000, 3200, zChmurami);
  kadr(13999, 3200, horyzont);
  kadr(12000, 0, horyzont);
  kadr(11999, 0, blisko);
  kadr(6800, 4100, blisko);
  kadr(4200, 0, blisko);
  kadr(4200, 0, [], 0);
  kadr(900, 0, atmosfera);
  kadr(410, 0, atmosfera);
  kamera.rotation.x = Math.PI / 2;
  kadr(501, 0, blisko);
  kadr(500, 0, horyzont);
  kadr(410, 0, horyzont);
  szer = 5120; wys = 1440;
  kadr(95000, 0, oba);
  kadr(PELNY_PRZELOT, 0, []);
});


test('przelot korzysta z pięter pogody i wyłącza pierścienie także w ruchu', () => {
  const renderer = atrapaRenderera();
  const { scena, przelot, ustaw } = scenaPlanety(p, null, false, null, null, null, null, true);
  const { mesh, mapa, wypiek } = przelot;
  const kernel = renderer.backend.createNodeBuilder(wypiek, renderer);
  kernel.build();
  assert.match(kernel.computeShader, /textureStore/);
  assert.match(kernel.computeShader, /texture_storage_2d<rgba8unorm/);
  sprawdzProbki(kernel.computeShader);
  const slonce = new THREE.Vector3(1, 0, 0);
  const kamera = new THREE.PerspectiveCamera();
  for (const wys of [7600000, 320000, PELNY_PRZELOT, PELNY_PRZELOT - 1, START_PRZELOTU, 12000, 320000]) {
    const lon = wys * 1e-6;
    const s = probka(p, lon, lat);
    ustaw(lon, lat, wys - s.h, s, slonce, 10, 1);
    assert.equal(mesh.visible, wys >= PELNY_PRZELOT);
    assert.equal(scena.children[0].visible, !mesh.visible);
    assert.equal(scena.children[1].visible, !mesh.visible);
  }
  const widoczne = scena.children.filter(o => o.visible);
  assert.equal(widoczne.length, 2);
  for (const o of widoczne) {
    const b = renderer.backend.createNodeBuilder(o, renderer);
    b.material = b.context.material = o.material;
    b.scene = scena;
    b.camera = kamera;
    b.build();
    const tekstury = b.getBindings().flatMap(g => g.bindings).filter(t => t.isSampledTexture);
    assert.equal(tekstury.some(t => t.texture === mapa), o === mesh);
    assert.doesNotMatch(b.fragmentShader, /for \(|loop \{/, 'bez marszu po chmurach w klatce przelotu');
    sprawdzProbki(b.fragmentShader);
    assert.ok(o.geometry.index.count / 3 < 80000);
  }
});
const prawie = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, a + ' ≠ ' + b);

function buk() {
  const g = new THREE.BoxGeometry();
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4));
  const odmiany = [0, 1, 2].map(i => ({
    lod: [{ wezel: 'buk' }, { wezel: 'buk' }], srodekObrazka: [0, 0, 7 + i], bokObrazka: 18 + i
  }));
  return { manifest: { odmiany,
      impostory: { azymuty: 8, elewacje: [20, 50, 80] } },
    geometrie: new Map([['buk', g]]),
    tekstury: { kora: new THREE.Texture(), liscie: new THREE.Texture(), imp: new THREE.Texture(), impN: new THREE.Texture() } };
}

test('wypiętrzenie gór nie zmienia poziomu nizin i dna morza', () => {
  assert.equal(p.mapa[4 * (8 * w + 5)], 4900 + (4900 - 1250) * 0.35);
  assert.equal(p.mapa[4 * (8 * w + 13)], -3200);
  assert.equal(p.mapa[4 * (8 * w + 9)], 210);
});

test('rośliny na wyżynie liczą zasięg od gruntu i zachowują korzenie po powrocie', () => {
  const mapa = p.mapa.slice();
  // Wilgotna wyżyna z zagajnikiem w promieniu pełnych modeli.
  for (let i = 0; i < mapa.length; i += 4) mapa.set([1160, 0.77, 0.75, 0.26], i);
  const wyzyna = { ...p, mapa, rzeki: new Uint8Array(mapa.length) };
  const kamera = new THREE.PerspectiveCamera(51, 1.6, 0.2, R);
  kamera.up.set(0, 0, 1);
  const { scena, ustaw } = scenaPlanety(wyzyna, null, false, null, buk(), kamera);
  const slonce = new THREE.Vector3(1, 0, 0);
  const widok = (lon, h, kierunek = 1) => {
    kamera.position.set(0, 0, h);
    kamera.lookAt(0, 100 * kierunek, 0);
    kamera.updateMatrixWorld();
    const s = probka(wyzyna, lon, lat);
    // Liczba klatek zależy od szybkości komputera, bo sianie ma limit czasu. Tu jest tylko granica awaryjna.
    for (let i = 0; i < 20000; i++) {
      ustaw(lon, lat, h, s, slonce, 0, 0);
      if (s.roslinnoscGotowa) return i + 1;
    }
    assert.fail('niepełne okno roślinności');
  };
  const [, , kepy, trawa, drzewa, zagajniki, rumosz, runo, glazy, suszki, krzewinki, ...odmiany] = scena.children;
  const korzenie = m => m.geometry.attributes.korzen.array.slice(0, 4 * m.geometry.instanceCount);
  assert.ok(widok(0, 4) > 1, 'po skoku okno zapełnia się porcjami');
  assert.ok(kepy.visible && trawa.visible && drzewa.visible);
  assert.equal(glazy.material, suszki.material);
  assert.ok(!glazy.visible && !suszki.visible && !krzewinki.visible);
  assert.ok(runo.visible && runo.geometry.instanceCount > 0);
  assert.equal(odmiany.length, 3);
  assert.ok(odmiany.every(m => m.visible && m.material === drzewa.material && m.geometry.instanceCount > 0));
  const pnie = odmiany.map(korzenie), dal = korzenie(zagajniki);
  assert.ok(dal.length > 0);
  assert.ok(rumosz.visible && rumosz.geometry.instanceCount > 0);
  const kamienie = korzenie(rumosz);
  const przed = korzenie(drzewa), blisko = korzenie(trawa), wersja = trawa.geometry.attributes.korzen.version;
  assert.equal(widok(0, 6), 1);
  assert.equal(trawa.geometry.attributes.korzen.version, wersja);
  widok(0, 4, -1);
  assert.notDeepEqual(korzenie(trawa), blisko, 'obrót zmienia wysyłany wycinek łąki');
  assert.deepEqual(korzenie(drzewa), przed, 'poza kadrem nadal potrzebujemy cienia drzew');
  widok(0, 4);
  assert.deepEqual(korzenie(trawa), blisko);
  widok(0, 100);
  assert.ok(!runo.visible && trawa.visible && odmiany.every(m => m.visible));
  widok(0, 350);
  assert.ok(odmiany.every(m => !m.visible));
  assert.ok(!rumosz.visible);
  assert.ok(kepy.visible && !trawa.visible && drzewa.visible);
  widok(0, 750);
  assert.ok(kepy.visible && drzewa.visible);
  widok(0, 900);
  assert.ok(!kepy.visible && drzewa.visible);
  widok(0, 1200);
  assert.ok(!kepy.visible && !trawa.visible && !drzewa.visible && zagajniki.visible);
  for (const wys of [4000, 6000]) {
    widok(0, wys);
    assert.ok(zagajniki.visible);
    assert.deepEqual(korzenie(zagajniki), dal);
  }
  widok(0, 7000);
  assert.ok(!zagajniki.visible);
  widok(0.002, 4);
  widok(0, 4);
  assert.deepEqual(korzenie(drzewa), przed);
  assert.deepEqual(korzenie(trawa), blisko);
  assert.deepEqual(odmiany.map(korzenie), pnie);
  assert.deepEqual(korzenie(zagajniki), dal);
  assert.deepEqual(korzenie(rumosz), kamienie);
});

test('bez lokalnej zmiany gęstość zachowuje węzeł, a maska odcinka nie powstaje', () => {
  const baza = uniform(0);
  assert.equal(gestoscChmur({}, null, baza, 'widok'), baza);
  assert.equal(gestoscChmur({}, null, baza, 'orbita-widok', {}), baza);
  assert.equal(zajetyOdcinek({}, null, null, null, null), null);
  assert.throws(() => scenaPlanety(p, null, true, { gestosc() {} }), /przecina/);
});

test('ochrona obejmuje środek odcinka chmur i kończy się przed zasłaniającym go gruntem', () => {
  // Przekrój jednej osi. Kamera jest w 10 km, początek warstwy w 12 km.
  const km = n => ({ n, add: x => km(n + x.n), mul: x => km(n * x.n) });
  const zmiana = { przecina: (a, b) => ({ toVar: () => a.n <= 15 && b.n >= 15 }) };
  const przecina = dlugosc => zajetyOdcinek({ zmiana }, km(10), km(1), km(2), km(dlugosc));
  assert.equal(przecina(4), true);
  assert.equal(przecina(2), false);
});

test('wspólne wejście gęstości obejmuje widok, oświetlenie, grunt, orbitę i oba wypieki SDF', DLUGI, () => {
  const renderer = atrapaRenderera();
  const znaczniki = new Map(), granica = uniform(0).setName('granicaObszaru');
  const { scena, sdf, promienie } = scenaPlanety(p, null, true, {
    gestosc(km, baza, rodzaj) {
      // Zerowe znaczniki pozwalają sprawdzić, które odczyty trafiły aż do WGSL.
      const nazwa = 'pole_' + rodzaj.replaceAll('-', '_');
      if (!znaczniki.has(nazwa)) znaczniki.set(nazwa, uniform(0).setName(nazwa));
      return baza.add(km.x.mul(znaczniki.get(nazwa)));
    },
    przecina(a, b) {
      // Oba końce mogą leżeć poza sprawdzaną płaszczyzną.
      return a.x.min(b.x).lessThanEqual(granica).and(a.x.max(b.x).greaterThanEqual(granica));
    }
  });
  const kod = obiekt => {
    const b = renderer.backend.createNodeBuilder(obiekt, renderer);
    if (obiekt.material) {
      b.material = b.context.material = obiekt.material;
      b.scene = scena;
      b.camera = new THREE.PerspectiveCamera();
    }
    b.build();
    const wgsl = b.fragmentShader || b.computeShader;
    sprawdzProbki(wgsl);
    // Oświetlenie czyta już przesuniętą masę z atlasu SDF.
    const przesuwa = b.getBindings().some(g => g.bindings.some(t => t.texture === polePrzeplywu()));
    assert.equal(przesuwa, obiekt !== sdf.kroki.at(-1), 'pole przepływu stosujemy raz przy wyznaczaniu masy');
    return new Set(wgsl.match(/\b(?:pole_\w+|granicaObszaru)\b/g));
  };
  assert.deepEqual(kod(sdf.kroki[0]), new Set(['pole_sdf_masa']));
  assert.deepEqual(kod(promienie.wypiek), new Set(['pole_przeswity']));
  assert.deepEqual(kod(sdf.kroki.at(-1)), new Set(['pole_sdf_slonce', 'pole_sdf_niebo']));
  const wspolne = ['pole_widok', 'pole_slonce', 'pole_pierzaste', 'pole_niskie_widok',
    'pole_niskie_slonce', 'pole_orbita_widok', 'pole_orbita_slonce', 'granicaObszaru'];
  assert.deepEqual(kod(scena.children[0]), new Set([...wspolne, 'pole_grunt', 'pole_orbita_grunt']));
  assert.deepEqual(kod(scena.children[1]), new Set(wspolne));
});

test('przesunięcie kłębów jest płynne lokalnie i traci korelację po około 59 km', () => {
  const pole = polePrzeplywu();
  const { width: n, data } = pole.image;
  assert.equal(pole.minFilter, THREE.LinearFilter);
  for (const owijanie of [pole.wrapS, pole.wrapT, pole.wrapR]) assert.equal(owijanie, THREE.RepeatWrapping);
  const odstep = Math.round(n / (517 * 0.017));
  for (let k = 0; k < 4; k++) for (const krok of [4, 4 * n, 4 * n * n]) {
    let energia = 0, obok = 0, dalej = 0;
    for (let i = k; i < data.length; i += 4) {
      const j = Math.floor(i / krok) % n, a = data[i] / 255 - 0.5;
      energia += a * a;
      obok += a * (data[i + ((j + 1) % n - j) * krok] / 255 - 0.5);
      dalej += a * (data[i + ((j + odstep) % n - j) * krok] / 255 - 0.5);
    }
    const rms = Math.sqrt(energia / n ** 3);
    assert.ok(rms > 0.1 && rms < 0.2);
    assert.ok(obok / energia > 0.9);
    assert.ok(Math.abs(dalej / energia) < 0.12);
  }
});

test('filtr kłębów zachowuje średnią, domyka szew i tłumi drobny kontrast', () => {
  const n = 32, dane = new Uint8Array(n ** 3 * 4);
  for (let i = 0; i < n ** 3; i++) dane[4 * i] = i % n === 0 ? 240 : 80;
  const skale = usrednijSzum(dane, n);
  let poprzedni = 160;
  for (let k = 0; k < 4; k++) {
    let suma = 0;
    for (let i = k; i < skale.length; i += 4) suma += skale[i];
    prawie(suma / n ** 3, 85, 0.5);
    assert.equal(skale[k + 4], skale[k + 4 * (n - 1)]);
    const kontrast = skale[k] - skale[k + 4 * n / 2];
    assert.ok(kontrast >= 0 && kontrast < poprzedni);
    poprzedni = kontrast;
  }
});

test('prześwit jest zakotwiczony w świetle, noc i orbita pomijają wypiek', () => {
  const renderer = atrapaRenderera();
  const { ustaw, promienie: m } = scenaPlanety(p);
  const b = renderer.backend.createNodeBuilder(m.wypiek, renderer);
  b.build();
  assert.match(b.computeShader, /texture_storage_2d<rgba8unorm, write>/);
  assert.match(b.computeShader, /textureStore/);
  sprawdzProbki(b.computeShader);
  const prace = [];
  const ctx = { renderer: { compute: k => prace.push(k) } };
  const s = new THREE.Vector3(-0.41, 0.3, 0.85).normalize();
  const ustawWidok = (lon, wys, chmury = 1, typ = 0) => {
    const grunt = probka(p, lon, lat);
    ustaw(lon, lat, wys, grunt, s, 0, chmury, typ);
    m.krok.update(ctx);
    return new THREE.Vector3(grunt.x, grunt.y, grunt.z).multiplyScalar(0.001);
  };
  ustawWidok(0, 100000);
  ustawWidok(0, 2, 0);
  ustawWidok(0, 2, 1, 4);
  ustawWidok(Math.PI, 100);
  assert.equal(prace.length, 0);
  assert.equal(m.waga.value, 0);
  const a = ustawWidok(0, 100);
  assert.equal(m.waga.value, 1);
  const uv = m.uv.value.clone();
  // Po zmianie początku układu o kilka km punkt przesunięty o 14 km
  // ku Słońcu ma tę samą fazę względem środków tekseli.
  const q = ustawWidok(0.0007, 205);
  const v = a.addScaledVector(s, 14).sub(q);
  const bok = m.mapa.image.width;
  for (const [os, klucz] of [[m.X, 'x'], [m.Y, 'y']]) {
    prawie(os.value.dot(s), 0);
    const d = (m.uv.value[klucz] - uv[klucz]) * bok + os.value.dot(v) / m.kmNaTeksel;
    prawie(d, Math.round(d));
  }
  assert.deepEqual(prace, [m.wypiek, m.wypiek]);
});

test('SDF buduje wypiek 3D i oba materiały, zmiana słońca przelicza tylko światło', () => {
  const renderer = atrapaRenderera();
  const { scena, ustaw, sdf, iloscKlebow } = scenaPlanety(p, null, true);
  const kamera = new THREE.PerspectiveCamera();
  for (const k of sdf.kroki) {
    const b = renderer.backend.createNodeBuilder(k, renderer);
    b.build();
    assert.match(b.computeShader, /texture_storage_3d<rgba16float, write>/);
    assert.doesNotMatch(b.computeShader, /NaN|Infinity|undefined/);
  }
  for (const o of scena.children) {
    const b = renderer.backend.createNodeBuilder(o, renderer);
    b.material = b.context.material = o.material;
    b.scene = scena;
    b.camera = kamera;
    b.build();
    assert.ok(b.getBindings().flatMap(g => g.bindings).some(t => t.isSampledTexture && t.texture === sdf.mapa));
    sprawdzProbki(b.fragmentShader);
  }
  const slonce = new THREE.Vector3(1, 0, 0);
  const ustawWidok = (lon, wys, czas, typ = 0) => ustaw(lon, lat, wys, probka(p, lon, lat), slonce, czas, 1, typ);
  const prace = [];
  const ctx = { renderer: { compute: k => prace.push(k) } };
  ustawWidok(0, 6750, 0);
  sdf.krok.warm(ctx);
  sdf.krok.update(ctx);
  assert.equal(sdf.stan().waga, 1);
  ustawWidok(0.0001, 6700, 2);
  sdf.krok.update(ctx);
  assert.deepEqual(prace, [sdf.kroki]);
  slonce.set(0, 1, 0);
  ustawWidok(0.0001, 6700, 3);
  sdf.krok.update(ctx);
  assert.equal(prace[1], sdf.kroki.at(-1));
  ustawWidok(0.4, 800000, 6);
  sdf.krok.update(ctx);
  assert.equal(sdf.stan().waga, 0);
  assert.equal(prace.length, 2);
  ustawWidok(0.4, 6750, 8);
  sdf.krok.update(ctx);
  assert.equal(prace[2], sdf.kroki);
  ustawWidok(0.4, 6750, 9, 3);
  sdf.krok.update(ctx);
  assert.equal(prace[3], sdf.kroki);
  const pion = sdf.Z.value.clone(), wschod = sdf.E.value.clone();
  ustawWidok(0.4013, 6750, 9, 3);
  sdf.krok.update(ctx);
  assert.equal(prace[4], sdf.kroki);
  const komorki = (R / 1000) * sdf.Z.value.dot(wschod) / sdf.Z.value.dot(pion) / 0.48;
  prawie(komorki, Math.round(komorki));
  prawie(sdf.Z.value.dot(sdf.E.value), 0);
  prawie(sdf.E.value.dot(sdf.N.value), 0);
  ustawWidok(0.4013, 6750, 10, 4);
  sdf.krok.update(ctx);
  assert.equal(sdf.stan().waga, 0);
  assert.equal(prace.length, 5);
  ustawWidok(0.4013, 6750, 11, 0);
  sdf.ustaw(false);
  sdf.krok.update(ctx);
  assert.equal(sdf.stan().waga, 0);
  sdf.ustaw(true);
  sdf.krok.update(ctx);
  iloscKlebow(true);
  assert.equal(sdf.krok.update(ctx), 'pole');
  assert.equal(sdf.krok.update(ctx), undefined);
  iloscKlebow(false);
  assert.equal(sdf.krok.update(ctx), 'pole');
  assert.ok(wagaSdf(30500) > 0 && wagaSdf(30500) < 1);
  assert.ok(zapasSdf(sdf.dz) > 1.5 * Math.sqrt(2 * 0.48 ** 2 + sdf.dz ** 2));
});

test('faza marszu ma wspólną kotwicę podczas zejścia przez chmury i przelotu przez oko niżu', () => {
  const pion = new THREE.Vector3(-Math.cos(CYKLON.lon) * Math.cos(CYKLON.lat), Math.sin(CYKLON.lat),
    Math.sin(CYKLON.lon) * Math.cos(CYKLON.lat));
  const punkt = pion.clone().multiplyScalar(R + 6750);
  const faza = new THREE.Vector4();
  function kotwica(x, zmiennie) {
    ustawFazeChmur(faza, x.clone().normalize(), R, x.length() - R, zmiennie);
    return x.clone().addScaledVector(faza, -1000);
  }
  const srodek = kotwica(punkt, true);
  prawie(faza.w, 0);
  prawie(srodek.length(), R + (STROP + PODSTAWA) * 500);
  const kier = new THREE.Vector3(1, 1, -1).normalize();
  for (const m of [-350, -1, 1, 350]) {
    prawie(kotwica(punkt.clone().addScaledVector(kier, m), true).distanceTo(srodek), 0);
    prawie(kotwica(punkt.clone().addScaledVector(pion, m), false).distanceTo(srodek), 0);
  }
  const orbita = pion.clone().multiplyScalar(R + 25000);
  prawie(kotwica(orbita, true).distanceTo(orbita), 0);
});

test('obrót wokół Cytadeli i zejście pod podstawę chmur zachowują kotwicę nad lądowiskiem', () => {
  const pion = new THREE.Vector3(-0.82, 0.35, 0.45).normalize();
  const bok = new THREE.Vector3(pion.z, 0, -pion.x).normalize();
  const cel = pion.clone().multiplyScalar(R + PODSTAWA * 1000);
  const faza = new THREE.Vector4();
  for (const wys of [8600, 3600, PODSTAWA * 1000, 420]) {
    for (const dx of [-1800, -80, 0, 900]) {
      const oko = pion.clone().multiplyScalar(R + wys).addScaledVector(bok, dx);
      ustawFazeChmur(faza, oko.clone().normalize(), R, oko.length() - R, true, pion);
      prawie(oko.addScaledVector(faza, -1000).distanceTo(cel), 0);
      assert.ok(faza.w > 16);
    }
  }
});

test('lot w chmurach zachowuje skalę, a kamera przy zmianie modeli pozostaje nad obiema bryłami', () => {
  const profil = new THREE.Vector4();
  for (const wys of [2, 6750, STROP * 1000, 40000]) {
    ustawPowloke(profil, R, wys);
    prawie((profil.x - 1) * R, PODSTAWA * 1000);
    prawie((profil.x + profil.y - 1) * R, STROP * 1000);
    prawie(profil.w, PIETRO_WYSOKIE);
    assert.equal(profil.z, 0);
  }
  let waga = 0, grubosc = 0;
  for (let wys = 40000; wys <= 600000; wys += 1000) {
    ustawPowloke(profil, R, wys);
    assert.ok(profil.z >= waga && profil.z - waga < 0.013);
    if (wys < 360000) assert.ok(profil.z < 1);
    else assert.equal(profil.z, 1);
    if (wys === 200000) assert.ok(profil.z > 0.5 && profil.z < 0.8);
    assert.ok(profil.y >= grubosc && profil.y > 0);
    assert.ok(wys > profil.w * 1000 && profil.w * 1000 > (profil.x + profil.y - 1) * R);
    waga = profil.z;
    grubosc = profil.y;
  }
  assert.equal(waga, 1);
  assert.ok(grubosc > (STROP - PODSTAWA) * 1000 / R);
});

test('na tym samym równoleżniku występują góra, rzeka i morze', () => {
  const gora = probka(p, 5.5 * TAU / w, lat);
  assert.ok(gora.h > 3000 && gora.brt > 0);
  assert.ok(probka(p, 0, lat).brt < 0);
  const morze = probka(p, 13.5 * TAU / w, lat);
  assert.equal(morze.h, 0);
  assert.equal(morze.teren, -3200);
});

test('ten sam brzeg i grunt na szwie mapy i przy pełnym obrocie', () => {
  for (const lon of [-Math.PI, -0.5 * TAU / w, 0, 0.018, 2.612]) {
    const a = probka(p, lon, lat), b = probka(p, lon + TAU, lat);
    prawie(a.h, b.h);
    prawie(a.brt, b.brt);
  }
  prawie(probka(p, -1e-11, lat).h, probka(p, 1e-11, lat).h, 0.001);
  for (const b of [Math.PI / 2, -Math.PI / 2]) prawie(probka(p, 0, b).h, probka(p, 1.7, b).h);
});

test('zakręt rzeki łagodnie przechodzi przez wspólny węzeł spływu', () => {
  const data = d.data.slice();
  const i = 4 * (8 * w + 2);
  data[i] = 6 * DRAIN_CODE_STEP;
  data[i + 4] = 8 * DRAIN_CODE_STEP; // odcinek na północ
  data[i + 1] = data[i + 5] = drainFlowEncode(700);
  const a = przygotujPole({ ...d, data }, R, 21);
  const dystans = (x, y) => probka(a, (x + 0.5) * TAU / w, ((y + 0.5) / h - 0.5) * Math.PI).brt;
  assert.ok(dystans(3, 8) < 0);
  assert.ok(dystans(2.5, 7.875) < 0);
  assert.ok(dystans(3.125, 8.5) < 0);
  assert.ok(dystans(2.5, 8) > 0);
});

test('przesuwanie początku układu kamery zachowuje szczegóły wszystkich oktaw', () => {
  const a = szum(p.noise, -2.29, 0.33, 1.21);
  prawie(a, szum(p.noise, -2.29 + N, 0.33 - N, 1.21 + 2 * N));
  prawie(szum(p.noise, -1e-7, 0.3, 0.48), szum(p.noise, 1e-7, 0.3, 0.48));
  assert.ok(a >= 0 && a <= 1);
});

test('drobna rzeźba ma ciągłą wysokość i styczną również na ścianach czworościanów', () => {
  const e = 1e-5;
  for (const [x, y, z] of [[0.35, 0.35, 0.1], [1.71, 1.71, 1.71], [-0.5, 1.3, 0.7], [-2.7, -2.7, -3.2]]) {
    const f = stok(p.noise, x, y, z);
    prawie(stok(p.noise, x - OKRES, y, z + OKRES * 2), f, 1e-10);
    prawie(stok(p.noise, x, y + OKRES, z), f, 1e-10);
    prawie((f - stok(p.noise, x - e, y, z)) / e, (stok(p.noise, x + e, y, z) - f) / e, 0.0002);
  }
});

test('nachylenie zboczy i grzbietów w skali regionu nie zanika wzdłuż osi dawnej siatki', () => {
  for (const profil of [n => n, grzbiet]) {
    let naStyku = 0, obok = 0;
    for (let i = 0; i < 2048; i++) {
      const teren = x => profil(stok(p.noise, x, i * 0.711, i * 0.379));
      const dx = x => teren(x + 0.001) - teren(x - 0.001);
      naStyku += dx(i) ** 2;
      obok += dx(i + 0.41) ** 2;
    }
    const stosunek = Math.sqrt(naStyku / obok);
    assert.ok(stosunek > 0.85 && stosunek < 1.15, String(stosunek));
  }
});

test('siatka jest jednym dyskiem z jedynym brzegiem za horyzontem', () => {
  const katy = 23, pasy = 8;
  const { pozycje, indeks } = pierscienie(katy, pasy);
  const boki = new Map();
  for (let i = 0; i < indeks.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = indeks[i + k], b = indeks[i + (k + 1) % 3];
      assert.ok(a !== b && a < pozycje.length / 3);
      const key = Math.min(a, b) + ',' + Math.max(a, b);
      boki.set(key, (boki.get(key) || 0) + 1);
    }
  }
  let brzeg = 0;
  for (const [bok, n] of boki) {
    if (n === 2) continue;
    assert.equal(n, 1);
    assert.ok(bok.split(',').every(i => pozycje[3 * i + 2] === 1));
    brzeg++;
  }
  assert.equal(brzeg, katy);
  for (let z = 2; z < R * 5; z *= 1.4) assert.ok(zasieg(R, z) > R * Math.acos(R / (R + z)));
});
