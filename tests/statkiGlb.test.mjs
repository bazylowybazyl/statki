// Okręty z Blendera w grze (2026-12-02, src/3d/ships3d/ships/shipGlb.js, narzędzie scripts/statki-glb-gry.mjs):
// pliki gry wczytują się loaderem gry (dekoder meshopt), materiały eksportu mają wpis palety, budżet trójkątów, model
// leży na płótnie sprite'a swojego kadłuba (skóra FFD — fizyka ze sprite'a), malowanie piratów na wspólnym grafie,
// piraci na ramach TN; narzędzie: orientacja ścian i odrzut geometrii niewidocznej.
// node --test tests/statkiGlb.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const {
  SHIP_GLB_MODELS, SHIP_GLB_PALETTES, SHIP_GLB_MATERIAL_SLOT, parseShipGlb, shipGlbHull, registerShipGlb, resetShipGlbs, shipGlbPaintOf,
  SHIP_GLB_LOD, SHIP_GLB_LODS, shipGlbLodFor, skinEdgeCells, ShipGlbBuilder, SHIP_GLB_QUALITY, SHIP_GEOMETRY_LEVELS, shipGlbQuality,
  shipGlbUrl, placeShipGlbData
} = await import('../src/3d/ships3d/ships/shipGlb.js');
const { TRAFFIC_HULLS } = await import('../src/data/trafficHulls.js');
const { buildShip3D, SHIP3D_MODELS } = await import('../src/3d/ships3d/ships/ships3D.js');
const { getHullRenderSize, npcHullFrame, PIRATE_HULL_AS_TERRAN, resolveEntityHullProfileId, npcFlightHullId } = await import('../src/data/ships.js');
const { MODELE, orientuj, widoczne, kierunkiSfery } = await import('../scripts/statki-glb-gry.mjs');

// płótno sprite'a: okręty niżej, kadłuby ruchu — TRAFFIC_HULLS[].png (sprite = rzut modelu)
const spritePx = (id) => SPRITE_PX[id] || TRAFFIC_HULLS[id]?.png;
const SPRITE_PX = {
  terran_frigate: [2400, 1792], terran_destroyer: [768, 573], terran_battleship: [1158, 714],
  terran_supercapital: [1672, 941], terran_flagship: [3200, 960], terran_carrier: [2160, 800],
  inter_station_shuttle: [1774, 887], crew_shuttle: [1774, 887],
  megafreighter: [2760, 400],
  pirate_destroyer: [1440, 480]
};
const fileOf = (f, lod = 0) => new URL(`../assets/ships3d/${f}${lod ? `_lod${lod}` : ''}.glb`, import.meta.url);
const data = new Map();
const lodData = new Map();
// Plik czytany raz (kadłuby ruchu dzielą modele), dane kadłuba — ułożone jego `uklad` jak w loaderze gry.
const files = new Map();
for (const [id, m] of Object.entries(SHIP_GLB_MODELS)) {
  let raw = files.get(m.file);
  if (!raw) {
    raw = [];
    for (let lod = 0; lod < SHIP_GLB_LODS; lod++) {
      const b = readFileSync(fileOf(m.file, lod));
      raw.push(await parseShipGlb(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));
    }
    files.set(m.file, raw);
  }
  const list = raw.map((d) => placeShipGlbData(d, m.uklad));
  data.set(id, list[0]);
  lodData.set(id, list);
}

// Budżety poziomów szczegółów [LOD0, LOD1, LOD2] wg klasy (2026-12-03, sesja „Izometryczny rzut i niszczenie”).
const LOD_RANGES = {
  terran_frigate: [[20000, 40000], [5000, 10000], [1000, 2000]],
  terran_destroyer: [[20000, 40000], [5000, 10000], [1000, 2000]],
  terran_battleship: [[60000, 100000], [15000, 25000], [2000, 4000]],
  terran_carrier: [[60000, 100000], [15000, 25000], [2000, 4000]],
  terran_flagship: [[100000, 150000], [25000, 40000], [3000, 5000]],
  // klasa „proxy ruchu” (kadłuby ruchu v2): prom międzystacyjny TN — oba kadłuby z jednego pliku
  inter_station_shuttle: [[5000, 15000], [1000, 4000], [300, 800]],
  crew_shuttle: [[5000, 15000], [1000, 4000], [300, 800]],
  // megafrachtowiec TN: najdłuższy kadłub gry (2760 j.) — budżety klasy superkapitału
  megafreighter: [[100000, 150000], [25000, 40000], [3000, 5000]],
  // Reaver piratów (własny model, 2026-12-03) — klasa niszczyciela
  pirate_destroyer: [[20000, 40000], [5000, 10000], [1000, 2000]]
};
// Kadłuby ruchu z modelem dzielonym (ruch cywilny tylko w 3D, src/data/trafficHullModels.js): zakres pliku. Frachtowiec TN
// S / M / L — ponad klasę „proxy ruchu” (z tysięcy płyt: przy 15 / 4 / 0,8 tys. rozsypywał się, błąd 50–380 j.).
const FILE_RANGES = {
  'frachtowiec-tn-s': [[20000, 40000], [8000, 15000], [4000, 9000]],
  'frachtowiec-tn-m': [[20000, 40000], [8000, 18000], [4000, 9000]],
  'frachtowiec-tn-l': [[30000, 50000], [12000, 25000], [6000, 12000]]
};
const rangesOf = (id, file) => LOD_RANGES[id] || FILE_RANGES[file]
  || LOD_RANGES[Object.keys(LOD_RANGES).find((k) => SHIP_GLB_MODELS[k]?.file === file)];

test('pliki gry: trzy poziomy szczegółów każdego wpisu, wpis narzędzia, model w SHIP3D_MODELS; budżety klas', () => {
  for (const [id, m] of Object.entries(SHIP_GLB_MODELS)) {
    assert.ok(SHIP3D_MODELS[id], `${id}: wpis SHIP3D_MODELS`);
    const tool = MODELE.find((t) => t.zrodlo === m.file);
    assert.ok(tool && tool.budzety?.length === SHIP_GLB_LODS, `${m.file}: wpis w tabeli MODELE narzędzia z ${SHIP_GLB_LODS} budżetami`);
    const list = lodData.get(id);
    for (let lod = 0; lod < SHIP_GLB_LODS; lod++) {
      assert.ok(existsSync(fileOf(m.file, lod)), `${id}: plik LOD${lod}`);
      const d = list[lod], [lo, hi] = rangesOf(id, m.file)[lod];
      assert.ok(d.triangleCount <= tool.budzety[lod] * 1.05, `${id} LOD${lod}: ${d.triangleCount} trójkątów (budżet ${tool.budzety[lod]})`);
      assert.ok(d.triangleCount >= lo * 0.9 && d.triangleCount <= hi, `${id} LOD${lod}: ${d.triangleCount} poza zakresem klasy ${lo}–${hi}`);
      assert.deepEqual(d.unknownMaterials, [], `${id} LOD${lod}: materiały bez wpisu palety`);
      if (lod) assert.ok(d.triangleCount < list[lod - 1].triangleCount / 2, `${id}: LOD${lod} lżejszy od LOD${lod - 1}`);
    }
  }
});

test('wybór poziomu wg długości na ekranie: progi, histereza, wymuszenie', () => {
  const L = SHIP_GLB_LOD;
  assert.equal(shipGlbLodFor(-1, L.lod0Px + 1), 0);
  assert.equal(shipGlbLodFor(-1, 400), 1);
  assert.equal(shipGlbLodFor(-1, L.lod2Px - 1), 2);
  assert.equal(shipGlbLodFor(0, L.lod0Px * 0.9), 0, 'LOD0 trzyma się do 85% progu');
  assert.equal(shipGlbLodFor(0, L.lod0Px * 0.8), 1);
  assert.equal(shipGlbLodFor(2, L.lod2Px * 1.1), 2, 'LOD2 trzyma się do 115% progu');
  assert.equal(shipGlbLodFor(2, L.lod2Px * 1.2), 1);
  assert.equal(shipGlbLodFor(1, 5000, 2), 2, 'wymuszony poziom');
  assert.equal(shipGlbLodFor(-1, NaN), 1);
});

test('geometria okrętów (opcja grafiki): progi ustawień, pełne pliki — cała widoczna geometria, ten sam układ co LOD0', async () => {
  const G = await import('../src/game/graphicsQuality.js');
  assert.deepEqual([...G.GFX_SETTINGS.shipGeometry.values], [...SHIP_GEOMETRY_LEVELS]);
  assert.equal(G.GFX_PRESETS.high.shipGeometry, 'medium', 'Wysoka = geometria sprzed opcji');
  assert.equal(G.GFX_PRESETS.ultra.shipGeometry, 'high');
  // średnia = progi sprzed opcji; niska — bez LOD0; wysoka — niższe progi i pełna geometria
  const M = SHIP_GLB_QUALITY.medium, Lo = SHIP_GLB_QUALITY.low, H = SHIP_GLB_QUALITY.high;
  assert.equal(M.lod0Px, SHIP_GLB_LOD.lod0Px); assert.equal(M.lod2Px, SHIP_GLB_LOD.lod2Px); assert.equal(M.full, false);
  assert.equal(shipGlbLodFor(-1, 5000, null, Lo), 1, 'niska: najwyżej LOD1');
  assert.equal(shipGlbLodFor(-1, 200, null, Lo), 2);
  assert.equal(shipGlbLodFor(-1, 500, null, H), 0, 'wysoka: LOD0 od 450 px');
  assert.equal(shipGlbLodFor(-1, 500, null, M), 1);
  assert.equal(shipGlbLodFor(-1, 100, null, H), 1);
  assert.ok(H.full && !Lo.full);
  assert.equal(shipGlbQuality('nieznane'), M);
  assert.match(shipGlbUrl('flagowiec-tn', 'pelny'), /flagowiec-tn_pelny\.glb$/);
  for (const [id, m] of Object.entries(SHIP_GLB_MODELS)) {
    const tool = MODELE.find((t) => t.zrodlo === m.file);
    assert.equal(tool.pelny, true, `${m.file}: plik pełny w tabeli narzędzia`);
    const f = new URL(`../assets/ships3d/${m.file}_pelny.glb`, import.meta.url);
    assert.ok(existsSync(f), `${id}: plik _pelny`);
    const b = readFileSync(f);
    // kadłub ruchu: pełny plik ułożony jak LOD0 (`uklad` wpisu — loadShipGlbFull)
    const d = placeShipGlbData(await parseShipGlb(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), m.uklad);
    assert.ok(d.triangleCount > data.get(id).triangleCount * 2, `${id}: pełny (${d.triangleCount}) wyraźnie gęstszy od LOD0`);
    assert.deepEqual(d.unknownMaterials, []);
    const THREE = await import('three/webgpu');
    const g0 = new ShipGlbBuilder(data.get(id)).toGeometry(THREE, 1), gp = new ShipGlbBuilder(d).toGeometry(THREE, 1);
    assert.deepEqual(Object.keys(gp.attributes).sort(), Object.keys(g0.attributes).sort(), `${id}: ten sam układ atrybutów (ten sam pipeline)`);
    // ten sam model: pudło jak LOD0 (odchudzenie przesuwa skrajne wierzchołki — ± 3% największego wymiaru)
    g0.computeBoundingBox(); gp.computeBoundingBox();
    const tol = 0.03 * Math.max(g0.boundingBox.max.x - g0.boundingBox.min.x, g0.boundingBox.max.y - g0.boundingBox.min.y);
    for (const k of ['min', 'max']) for (const a of ['x', 'y']) assert.ok(Math.abs(gp.boundingBox[k][a] - g0.boundingBox[k][a]) <= tol, `${id}: pudło ${k}.${a}`);
    // wysokość: pełna obejmuje LOD0 (odchudzenie przycina drobne elementy pod i nad bryłą — gra bierze sumę zakresów)
    assert.ok(gp.boundingBox.min.z <= g0.boundingBox.min.z + tol && gp.boundingBox.max.z >= g0.boundingBox.max.z - tol, `${id}: wysokość`);
  }
});

test('skóra FFD: szacunek podziału = prawdziwa skóra, mieści się w przyroście poziomu; budowa porcjami = jednym wywołaniem', async () => {
  const THREE = await import('three/webgpu');
  const { buildHullSkinGeometry } = await import('../src/3d/ships3d/hullSkin3D.js');
  const { buildSkinInChunks } = await import('../src/3d/ships3d/shipModels3DGame.js');
  // kratownica: komórka 15 j. (jak kadłuby gry), wszystkie komórki zajęte, środek sprite'a w środku kratownicy
  const cs = 15, nx = 110, ny = 36;
  const lat = { cs, dims: { x: nx, y: ny, z: 1 }, occ: new Uint8Array(nx * ny).fill(1), ax: nx * cs / 2, ay: ny * cs / 2 };
  for (const id of ['terran_battleship', 'terran_carrier', 'terran_flagship']) {
    for (let lod = 0; lod < SHIP_GLB_LODS; lod++) {
      const g = new ShipGlbBuilder(lodData.get(id)[lod]).toGeometry(THREE, 1);
      const P = g.attributes.position.array, I = g.index.array, n = I.length / 3;
      const step = skinEdgeCells(P, I, cs, lod);
      const skin = buildHullSkinGeometry(g, lat, 1, step);
      const tris = skin.attributes.position.count / 3;
      assert.ok(tris <= n * SHIP_GLB_LOD.skinGrowth[lod] + 1, `${id} LOD${lod}: skóra ${tris} > ${SHIP_GLB_LOD.skinGrowth[lod]} × ${n} (krok ${step})`);
      if (lod === 1 && id === 'terran_battleship') {
        const chunked = buildSkinInChunks(g, lat, 1, step, 700);
        for (const a of ['position', 'normal', 'uv', 'aMat', 'aLat', 'aOwn']) {
          assert.deepEqual(Array.from(chunked.attributes[a].array), Array.from(skin.attributes[a].array), `porcje = jedno wywołanie: ${a}`);
        }
      }
    }
  }
});

// Znane wystawanie poza płótno sprite'a [j. ponad połowę szerokości renderu] — dziś żadne (Colossus z Blendera, nos 34 j.
// przed płótnem, wypadł z gry 2026-12-03: flagowiec go zastępuje).
const NOSE_OVER = {};

test('model leży na płótnie sprite\'a swojego kadłuba (środek płótna = 0, rozmiar renderu)', () => {
  for (const [id, d] of data) {
    const [pw, ph] = spritePx(id);
    const size = getHullRenderSize(id, pw, ph);
    const b = d.bounds;
    // ±3% zapasu: wystające drobiazgi (maszty, dysze) i zaokrąglenie rozmiaru renderu
    assert.ok(b.min[0] >= -size.w * 0.515 && b.max[0] <= size.w * 0.515 + (NOSE_OVER[id] || 0), `${id}: x ${b.min[0].toFixed(0)}…${b.max[0].toFixed(0)} poza ±${size.w / 2}`);
    assert.ok(b.min[1] >= -size.h * 0.515 && b.max[1] <= size.h * 0.515, `${id}: y ${b.min[1].toFixed(0)}…${b.max[1].toFixed(0)} poza ±${size.h / 2}`);
    // dziób w +X: więcej modelu przed środkiem niż za rufą nie jest wymagane, ale środek pudła blisko środka płótna
    assert.ok(Math.abs((b.min[0] + b.max[0]) / 2) < size.w * 0.1, `${id}: środek pudła x`);
  }
});

test('buildShip3D: model z pliku po rejestracji (mapa wysokości, paleta TN, bez pokładu), bez pliku — dawny model', () => {
  resetShipGlbs();
  const old = buildShip3D('terran_battleship');
  assert.notEqual(old.source, 'glb', 'bez wczytanego pliku dawny model');
  assert.throws(() => buildShip3D('terran_flagship'), /GLB niewczytany/, 'flagowiec jest tylko z GLB');
  registerShipGlb('terran_battleship', data.get('terran_battleship'));
  const h = buildShip3D('terran_battleship');
  assert.equal(h.source, 'glb');
  assert.equal(h.palette, SHIP_GLB_PALETTES.tn);
  assert.equal(h.scale, 1);
  assert.ok(Number.isFinite(h.heightAt(0, 0)) && h.heightAt(0, 0) > h.bottomAt(0, 0), 'pokład nad dnem w środku');
  assert.ok(!Number.isFinite(h.heightAt(5000, 0)) && !h.contains(5000, 0), 'poza modelem — brak');
  // pokład pod wieżą Yamato L (gniazdo special w osi, −112 px PNG × 0,5389 j./px) — barbeta wieży głównej
  const z = h.heightAt(-112 * 624 / 1158, 0);
  assert.ok(z > 20 && z < 90, `pokład pod Yamato L: ${z}`);
  const g = h.builder.toGeometry({ BufferGeometry: class { setAttribute(k, v) { this[k] = v; } setIndex(i) { this.index = i; } computeBoundingBox() {} computeBoundingSphere() {} }, BufferAttribute: class { constructor(a, n) { this.array = a; this.itemSize = n; } } });
  assert.ok(g.aMat && g.uv && g.normal && g.position, 'układ atrybutów modeli gry (position, normal, uv, aMat)');
  assert.ok(!Array.from(g.aMat.array).includes(0), 'bez materiału pokładu (tekstury sprite\'a)');
  resetShipGlbs();
});

test('palety: wszystkie sloty materiałów eksportu w paletach TN i pirackiej; piraci czerwoni, reszta jak TN', () => {
  for (const slot of new Set(Object.values(SHIP_GLB_MATERIAL_SLOT))) {
    assert.ok(SHIP_GLB_PALETTES.tn[slot], `slot ${slot}: paleta TN`);
    assert.ok(SHIP_GLB_PALETTES.pirate[slot], `slot ${slot}: paleta piracka`);
  }
  const red = (hex) => { const v = parseInt(hex.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
  const [r, g, b] = red(SHIP_GLB_PALETTES.pirate[SHIP_GLB_MATERIAL_SLOT.pancerz].color);
  assert.ok(r > 2 * g && r > 2 * b, 'pancerz piratów czerwony');
  assert.equal(SHIP_GLB_PALETTES.pirate[SHIP_GLB_MATERIAL_SLOT.stal], SHIP_GLB_PALETTES.tn[SHIP_GLB_MATERIAL_SLOT.stal]);
  assert.equal(shipGlbPaintOf({ isPirate: true }), 'pirate');
  assert.equal(shipGlbPaintOf({ isPirate: false }), 'tn');
  const src = readFileSync(new URL('../src/3d/ships3d/shipModels3DGame.js', import.meta.url), 'utf8');
  assert.match(src, /const SHARED_PALETTES = \[null, \.\.\.Object\.values\(FLEET3D_PALETTES\), \.\.\.Object\.values\(SHIP_GLB_PALETTES\)\];/,
    'palety GLB we wspólnym grafie modeli (malowanie = palIndex, bez nowego grafu)');
});

test('piraci na kadłubach TN, flagowiec zamiast Colossusa: rama NPC, profil bez ramy, osiągi lotu dawnych kadłubów', () => {
  for (const [p, t] of Object.entries(PIRATE_HULL_AS_TERRAN)) assert.equal(npcHullFrame(p), t);
  assert.equal(npcHullFrame('terran_battleship'), 'terran_battleship');
  assert.equal(npcHullFrame('terran_supercapital'), 'terran_flagship', 'flagowiec = dopracowany Colossus (2026-12-03)');
  assert.equal(npcHullFrame('pirate_supercapital'), 'terran_flagship');
  assert.equal(resolveEntityHullProfileId({ type: 'battleship', isPirate: true }), 'terran_battleship');
  assert.equal(resolveEntityHullProfileId({ type: 'pirate_supercapital', isPirate: true }), 'terran_flagship');
  assert.equal(resolveEntityHullProfileId({ type: 'supercapital' }), 'terran_flagship');
  assert.equal(resolveEntityHullProfileId({ type: 'battleship', isPirate: true, shipFrame: 'pirate_battleship' }), 'pirate_battleship');
  // niszczyciel piratów: własna rama i model (Reaver z Blendera, 2026-12-03) — poza tabelą ram TN
  assert.equal(PIRATE_HULL_AS_TERRAN.pirate_destroyer, undefined);
  assert.equal(npcHullFrame('pirate_destroyer'), 'pirate_destroyer');
  assert.equal(resolveEntityHullProfileId({ type: 'destroyer', isPirate: true }), 'pirate_destroyer');
  assert.equal(resolveEntityHullProfileId({ type: 'destroyer' }), 'terran_destroyer');
  assert.equal(npcFlightHullId({ isPirate: true }, 'pirate_destroyer'), 'pirate_destroyer');
  assert.equal(npcFlightHullId({ isPirate: true }, 'terran_battleship'), 'pirate_battleship');
  assert.equal(npcFlightHullId({ isPirate: true }, 'terran_flagship'), 'pirate_supercapital');
  assert.equal(npcFlightHullId({ isPirate: false }, 'terran_flagship'), 'terran_flagship', 'NPC flagowiec: wpis z liczbami Colossusa');
  assert.equal(npcFlightHullId({ isPirate: true, isPlayer: true }, 'terran_destroyer'), 'terran_destroyer');
  assert.equal(npcFlightHullId({ isPirate: false }, 'terran_destroyer'), 'terran_destroyer');
});

test('narzędzie: bryła na lewą stronę odwrócona, blacha — kopia tyłem; wnętrze zamknięte w bryle odrzucone', () => {
  // sześcian (12 trójkątów) — kolejność CCW na zewnątrz
  const cube = (s, o = 0) => {
    const v = [[-s, -s, -s], [s, -s, -s], [s, s, -s], [-s, s, -s], [-s, -s, s], [s, -s, s], [s, s, s], [-s, s, s]].map((p) => p.map((c) => c + o));
    const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [2, 3, 7], [2, 7, 6], [1, 2, 6], [1, 6, 5], [3, 0, 4], [3, 4, 7]];
    return f.flatMap((t) => t.flatMap((i) => v[i]));
  };
  const flipped = cube(1).slice();
  for (let t = 0; t < 12; t++) for (let k = 0; k < 3; k++) { const a = t * 9 + 3 + k, b = t * 9 + 6 + k; [flipped[a], flipped[b]] = [flipped[b], flipped[a]]; }
  const r1 = orientuj(Float32Array.from(flipped), new Array(12).fill(0));
  assert.equal(r1.odwrocone, 12);
  assert.equal(r1.powielone, 0);
  const plate = [0, 0, 0, 1, 0, 0, 0, 1, 0];
  const r2 = orientuj(Float32Array.from(plate), [0]);
  assert.equal(r2.powielone, 1);
  assert.equal(r2.M.length, 2);
  // mały sześcian w środku dużego: niewidoczny z żadnego kierunku
  const tri = Float32Array.from([...cube(10), ...cube(2)]);
  const vis = widoczne(tri, 24, kierunkiSfery(24), 0.25);
  assert.equal(vis.subarray(0, 12).reduce((s, v) => s + v, 0), 12, 'zewnętrzny sześcian widoczny cały');
  assert.equal(vis.subarray(12).reduce((s, v) => s + v, 0), 0, 'wewnętrzny odrzucony');
});
