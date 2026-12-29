// Okręty z Blendera w grze (2026-12-02, src/3d/ships3d/ships/shipGlb.js, narzędzie scripts/statki-glb-gry.mjs):
// pliki gry wczytują się loaderem gry (dekoder meshopt), materiały eksportu mają wpis palety, budżet trójkątów, model
// leży na płótnie sprite'a swojego kadłuba (skóra FFD — fizyka ze sprite'a), malowanie piratów na wspólnym grafie,
// piraci na ramach TN; narzędzie: orientacja ścian i odrzut geometrii niewidocznej; ton paneli i AO (COLOR_0 → aShade).
// node --test tests/statkiGlb.test.mjs
import './helpers/bezKarty.mjs';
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
const { MODELE, orientuj, widoczne, kierunkiSfery, aoPunktow, indeksTonu, normalneZalamania } = await import('../scripts/statki-glb-gry.mjs');

// płótno sprite'a: okręty niżej, kadłuby ruchu — TRAFFIC_HULLS[].png (sprite = rzut modelu)
const spritePx = (id) => SPRITE_PX[id] || TRAFFIC_HULLS[id]?.png;
const SPRITE_PX = {
  terran_frigate: [2400, 1792], terran_destroyer: [768, 573], terran_battleship: [1158, 714],
  terran_supercapital: [1672, 941], terran_flagship: [3200, 960], terran_carrier: [2160, 800],
  inter_station_shuttle: [1774, 887], crew_shuttle: [1774, 887],
  megafreighter: [2760, 400],
  pirate_destroyer: [1440, 480],
  pirate_battleship: [1440, 640],
  atlas: [3747, 1677]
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
  pirate_destroyer: [[20000, 40000], [5000, 10000], [1000, 2000]],
  // Iron Skull piratów (własny model, 2026-12-04) — klasa pancernika
  pirate_battleship: [[60000, 100000], [15000, 25000], [2000, 4000]],
  // Atlas gracza (2026-12-04) — klasa superkapitału; LOD0 = cała widoczna geometria eksportu (61,5 tys., pod budżetem
  // klasy — bez odchudzania), LOD1 / LOD2 z brył
  atlas: [[55000, 150000], [25000, 40000], [3000, 5000]]
};
// Kadłuby ruchu z modelem dzielonym (ruch cywilny tylko w 3D, src/data/trafficHullModels.js): zakres pliku. Frachtowiec TN
// S / M / L (312–1800 j. na kadłubach gry) — LOD0 ponad klasę „proxy ruchu”; LOD1 i LOD2 z brył Blendera (`zrodlaLod`,
// 2026-12-04 — z odchudzania LOD2 rozsypywał się na żebra ram nawet przy 6–10,5 tys. trójkątów).
const FILE_RANGES = {
  'frachtowiec-tn-s': [[20000, 40000], [3000, 6000], [1000, 2000]],
  'frachtowiec-tn-m': [[20000, 40000], [4000, 8000], [1300, 2500]],
  'frachtowiec-tn-l': [[30000, 50000], [5000, 10000], [2000, 3500]]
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
  assert.equal(G.GFX_PRESETS.high.shipGeometry, 'high', 'preset Wysoka = geometria Wysoka (decyzja użytkownika 2026-12-09)');
  assert.equal(G.GFX_PRESETS.medium.shipGeometry, 'medium');
  assert.equal(G.GFX_PRESETS.ultra.shipGeometry, 'high');
  // średnia = progi sprzed opcji; niska — bez LOD0; wysoka — niższe progi i pełna geometria
  const M = SHIP_GLB_QUALITY.medium, Lo = SHIP_GLB_QUALITY.low, H = SHIP_GLB_QUALITY.high;
  assert.equal(M.lod0Px, SHIP_GLB_LOD.lod0Px); assert.equal(M.lod2Px, SHIP_GLB_LOD.lod2Px); assert.equal(M.full, false);
  assert.equal(shipGlbLodFor(-1, 5000, null, Lo), 1, 'niska: najwyżej LOD1');
  assert.equal(shipGlbLodFor(-1, 200, null, Lo), 2);
  assert.equal(shipGlbLodFor(-1, 500, null, H), 0, 'wysoka: LOD0 (pełna) od 128 px');
  assert.equal(shipGlbLodFor(-1, 500, null, M), 1);
  assert.equal(shipGlbLodFor(-1, 100, null, H), 1);
  assert.equal(shipGlbLodFor(-1, 40, null, H), 2);
  // wysoka: Atlas (1698 j.) traci pełną geometrię przy oddalaniu dopiero przy zoomie ≤ 0,064 (wskaźnik ZOOM X0,02 —
  // zoom / maxZoom 3,2; user 2026-12-09), a LOD2 nie dostaje nawet przy najdalszym zoomie kadłuba (0,035)
  const atlasLen = 1698;
  let lod = 0;
  for (let zoom = 3.2; zoom >= 0.035; zoom *= 0.99) {
    const next = shipGlbLodFor(lod, atlasLen * zoom, null, H);
    if (lod === 0 && next !== 0) assert.ok(zoom / 3.2 < 0.0205 && zoom / 3.2 > 0.019, `Atlas traci LOD0 przy X${(zoom / 3.2).toFixed(3)}`);
    lod = next;
  }
  assert.equal(lod, 1, 'Atlas przy najdalszym zoomie: LOD1, nie LOD2');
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
    // LOD0 pod budżetem narzędzia (Atlas: cała widoczna geometria mniejsza od budżetu) = plik pełny bez odchudzania
    const lod0 = data.get(id).triangleCount;
    if (lod0 < tool.budzety[0] * 0.9) assert.equal(d.triangleCount, lod0, `${id}: LOD0 bez odchudzania = pełny`);
    else assert.ok(d.triangleCount > lod0 * 2, `${id}: pełny (${d.triangleCount}) wyraźnie gęstszy od LOD0`);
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
  assert.equal(resolveEntityHullProfileId({ type: 'battleship' }), 'terran_battleship');
  assert.equal(resolveEntityHullProfileId({ type: 'pirate_supercapital', isPirate: true }), 'terran_flagship');
  assert.equal(resolveEntityHullProfileId({ type: 'supercapital' }), 'terran_flagship');
  assert.equal(resolveEntityHullProfileId({ type: 'battleship', isPirate: true, shipFrame: 'pirate_battleship' }), 'pirate_battleship');
  // niszczyciel piratów: własna rama i model (Reaver z Blendera, 2026-12-03) — poza tabelą ram TN
  assert.equal(PIRATE_HULL_AS_TERRAN.pirate_destroyer, undefined);
  assert.equal(npcHullFrame('pirate_destroyer'), 'pirate_destroyer');
  assert.equal(resolveEntityHullProfileId({ type: 'destroyer', isPirate: true }), 'pirate_destroyer');
  assert.equal(resolveEntityHullProfileId({ type: 'destroyer' }), 'terran_destroyer');
  assert.equal(npcFlightHullId({ isPirate: true }, 'pirate_destroyer'), 'pirate_destroyer');
  // pancernik piratów: własna rama i model (Iron Skull z Blendera, 2026-12-04) — poza tabelą ram TN
  assert.equal(PIRATE_HULL_AS_TERRAN.pirate_battleship, undefined);
  assert.equal(npcHullFrame('pirate_battleship'), 'pirate_battleship');
  assert.equal(resolveEntityHullProfileId({ type: 'battleship', isPirate: true }), 'pirate_battleship');
  assert.equal(npcFlightHullId({ isPirate: true }, 'pirate_battleship'), 'pirate_battleship');
  assert.equal(npcFlightHullId({ isPirate: true }, 'terran_battleship'), 'terran_battleship', 'jawna rama TN (statek ruchu po awansie)');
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

test('narzędzie: AO wierzchołków — bryła wypukła 1, punkt przy ścianie ciemniejszy, dalej jaśniejszy; tył zasłonięty', () => {
  // podłoga (blacha — kopie tyłem) i zamknięty prostopadłościan 40..60 × 0..50 × 0..100 (glTF: y w górę)
  const box = (x0, x1, y0, y1, z0, z1) => {
    const V = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    const F = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [2, 3, 7], [2, 7, 6], [1, 2, 6], [1, 6, 5], [3, 0, 4], [3, 4, 7]];
    return F.flatMap((f) => f.flatMap((i) => V[i]));
  };
  const b = orientuj(Float32Array.from(box(40, 60, 0, 50, 0, 100)), new Array(12).fill(0));
  const f = orientuj(Float32Array.from([0, 0, 0, 0, 0, 100, 100, 0, 100, 0, 0, 0, 100, 0, 100, 100, 0, 0]), [0, 0]);
  const T = Float32Array.from([...b.T, ...f.T]);
  const P = Float32Array.from([35, 0, 50, 5, 0, 50, 50, 50, 50, 50, 0.5, 50]);
  const N = Float32Array.from([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0]);
  const ao = aoPunktow(T, T.length / 9, P, N, kierunkiSfery(128), 0.1);
  assert.ok(ao[0] > 0.4 && ao[0] < 0.7, `przy ścianie ${ao[0]}`);
  assert.ok(ao[1] > ao[0] + 0.15, `dalej od ściany jaśniej (${ao[1]} vs ${ao[0]})`);
  assert.ok(ao[2] > 0.98, `wierzch bryły — całe niebo (${ao[2]})`);
  assert.ok(ao[3] < 0.05, `pod podłogą, normalna w dół — zasłonięte bryłą (${ao[3]})`);
});

test('narzędzie: ton trójkąta po odchudzeniu z najbliższej ściany źródła o zgodnej normalnej; normalne rozdzielone na granicy tonów', () => {
  // dwa panele obok siebie (z = 0, normalna +z), tony −0,8 i 0,6; nad nimi ściana z normalną −z i tonem 1
  const T = Float32Array.from([0, 0, 0, 10, 0, 0, 0, 10, 0, 10, 0, 0, 20, 0, 0, 10, 10, 0, 0, 0, 1, 0, 10, 1, 10, 0, 1]);
  const ix = indeksTonu(T, Float32Array.from([-0.8, 0.6, 1]), 3);
  assert.ok(Math.abs(ix.zapytaj(3, 3, 0.1, 0, 0, 1) + 0.8) < 1e-6);
  assert.ok(Math.abs(ix.zapytaj(14, 3, 0.1, 0, 0, 1) - 0.6) < 1e-6);
  assert.ok(Math.abs(ix.zapytaj(3, 3, 0.9, 0, 0, -1) - 1) < 1e-6, 'normalna przeciwna — ściana nad');
  // wspólna krawędź dwóch płaskich trójkątów o różnych tonach: wierzchołki rozdzielone (gładka normalna ta sama)
  const pos = Float32Array.from([0, 0, 0, 10, 0, 0, 0, 10, 0, 10, 10, 0]);
  const idx = Uint32Array.from([0, 1, 2, 1, 3, 2]);
  assert.equal(normalneZalamania(idx, pos, 40).pos.length / 3, 4);
  const n = normalneZalamania(idx, pos, 40, Float32Array.from([-0.8, 0.6]));
  assert.equal(n.pos.length / 3, 6);
  assert.ok(n.ton.some((t) => t < -0.7) && n.ton.some((t) => t > 0.5));
});

test('narzędzie: AO z pełnego modelu dla poziomów z brył (indeksAo) — średnia w kuli jak w shaderze, normalna zgodna', async () => {
  const { indeksAo, AO_WZMOCNIENIE_GRY } = await import('../scripts/statki-glb-gry.mjs');
  const { SHIP3D_SHADE } = await import('../src/3d/ships3d/shipMaterials3D.tsl.js');
  assert.equal(AO_WZMOCNIENIE_GRY, SHIP3D_SHADE.aoGain, 'wzmocnienie AO narzędzia = aoGain shadera');
  // dwa trójkąty pokładu (normalna +z, pola równe): AO 0,9 i 0,3; trzeci — sufit (normalna −z) z AO 0 nad nimi
  const pr = {
    pos: Float32Array.from([0, 0, 0, 4, 0, 0, 0, 4, 0, 4, 4, 0, 0, 0, 1, 4, 0, 1, 0, 4, 1]),
    idx: Uint32Array.from([0, 1, 2, 1, 3, 2, 4, 6, 5]),
    kol: Uint8Array.from([0, 230, 0, 255, 0, 230, 0, 255, 0, 230, 0, 255, 0, 77, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255])
  };
  // AO rogów: trójkąt 0 — (230, 230, 230)/255 ≈ 0,90; trójkąt 1 — (230, 77, 230)/255 ≈ 0,70
  const a0 = (230 * 3) / 765, a1 = (230 * 2 + 77) / 765;
  const surowa = indeksAo([pr], 2).srednia(2, 2, 0.1, 0, 0, 1, 6);
  assert.ok(Math.abs(surowa - (a0 + a1) / 2) < 1e-6, `średnia ważona polem bez sufitu (normalna przeciwna): ${surowa}`);
  const g = AO_WZMOCNIENIE_GRY;
  const gry = indeksAo([pr], 2, { wzmocnienie: g }).srednia(2, 2, 0.1, 0, 0, 1, 6);
  assert.ok(Math.abs(gry - (Math.min(1, a0 * g) + Math.min(1, a1 * g)) / 2 / g) < 1e-6, 'średnia min(1, AO × aoGain) ÷ aoGain');
  assert.ok(Number.isNaN(indeksAo([pr], 2).srednia(50, 50, 0, 0, 0, 1, 6)), 'nic w kuli — NaN (AO własne poziomu)');
  assert.ok(Math.abs(indeksAo([pr], 2).srednia(2, 2, 0.9, 0, 0, -1, 6)) < 1e-6, 'normalna −z: sam sufit');
  // tryb `brud`: AO o średnim brudzie zagłębień (stałe jak w shaderze), odwrotność w obie strony
  const { BRUD_AO, zaglebienie, aoDlaZaglebienia } = await import('../scripts/statki-glb-gry.mjs');
  const src = readFileSync(new URL('../src/3d/ships3d/shipMaterials3D.tsl.js', import.meta.url), 'utf8');
  assert.ok(src.includes(`smoothstep(${BRUD_AO[0]}, ${BRUD_AO[1]}, shade.y)`), 'stałe brudu zagłębień = shader');
  for (const a of [0.4, 0.5, 0.6, 0.7]) assert.ok(Math.abs(aoDlaZaglebienia(zaglebienie(a), 0) - a) < 1e-6, `AO ${a} w obie strony`);
  // waga widoku kamery gry (glTF: Y w górę): pokład otwarty — widoczny, pokład pod dachem — 0
  const { widokGry, KIERUNKI_KAMERY_GRY } = await import('../scripts/statki-glb-gry.mjs');
  const kw = (y, x0) => [x0, y, 0, x0 + 4, y, 0, x0, y, -4];                    // trójkąt w płaszczyźnie y (normalna +Y)
  const sc = { pos: Float32Array.from([...kw(0, 0), ...kw(0, 20), ...[18, 1, -30, 18, 1, 30, 50, 1, -30]]), idx: Uint32Array.from([0, 1, 2, 3, 4, 5, 6, 7, 8]) };
  const wg = widokGry([sc], 0.1);
  const oczek = KIERUNKI_KAMERY_GRY.reduce((s, d) => s - d[1], 0) / KIERUNKI_KAMERY_GRY.length;
  assert.ok(Math.abs(wg[0] - oczek) < 1e-6, `otwarty pokład: średni cos kamer (${wg[0]})`);
  assert.equal(wg[1], 0, 'pokład pod dachem');
  const b = indeksAo([pr], 2).srednia(2, 2, 0.1, 0, 0, 1, 6, true);
  assert.ok(Math.abs(zaglebienie(b) - (zaglebienie(a0) + zaglebienie(a1)) / 2) < 1e-6, 'brud płyty = średni brud pełnego modelu');
});

// Okręty, których pliki MAJĄ ton paneli i AO (przeliczone konwerterem z COLOR_0); pozostałe pliki (bez barw) dostają
// (0, 1) z loadera — zakresy sprawdzane tylko, gdy plik ma COLOR_0.
const Z_TONEM_I_AO = ['terran_frigate', 'terran_destroyer', 'terran_flagship', 'terran_carrier'];
test('pliki gry: ton paneli i AO w COLOR_0 → aShade (ton −1..1 zmienny, AO 0..1: wierzch pancerza jasny, są zakamarki)', async () => {
  const { buildHeightMap } = await import('../src/3d/ships3d/ships/shipGlb.js');
  for (const id of Z_TONEM_I_AO) assert.ok(lodData.has(id), `${id}: wpis SHIP_GLB_MODELS`);
  for (const [id, list] of lodData) {
    for (let lod = 0; lod < SHIP_GLB_LODS; lod++) {
      const d = list[lod];
      let barwy = false;
      for (let v = 0; v < d.vertexCount && !barwy; v++) barwy = d.shade[v * 2] !== 0 || d.shade[v * 2 + 1] !== 1;
      if (!Z_TONEM_I_AO.includes(id) && !barwy) continue;
      // wierzch bryły z góry (kopie tyłem płyt spodu też patrzą w górę, ale leżą w środku kadłuba — gra ich nie widzi)
      const hm = buildHeightMap(d.position, d.index, 2);
      const naWierzchu = (v) => {
        const ix = Math.round((d.position[v * 3] - hm.x0) / hm.cell), iy = Math.round((d.position[v * 3 + 1] - hm.y0) / hm.cell);
        return ix >= 0 && iy >= 0 && ix < hm.W && iy < hm.H && d.position[v * 3 + 2] > hm.top[iy * hm.W + ix] - 0.5;
      };
      assert.equal(d.shade.length, d.vertexCount * 2, `${id} LOD${lod}: aShade na wierzchołek`);
      let tMin = Infinity, tMax = -Infinity, aoMin = Infinity, gora = 0, goraN = 0;
      for (let v = 0; v < d.vertexCount; v++) {
        const t = d.shade[v * 2], a = d.shade[v * 2 + 1];
        assert.ok(t >= -1.001 && t <= 1.001 && a >= 0 && a <= 1, `${id} LOD${lod}: wartości poza zakresem (${t}, ${a})`);
        tMin = Math.min(tMin, t); tMax = Math.max(tMax, t); aoMin = Math.min(aoMin, a);
        if (d.mat[v] === SHIP_GLB_MATERIAL_SLOT.pancerz && d.normal[v * 3 + 2] > 0.95 && naWierzchu(v)) { gora += a; goraN++; }
      }
      if (!Z_TONEM_I_AO.includes(id)) continue;
      assert.ok(tMax - tMin > 1, `${id} LOD${lod}: ton paneli zmienny (${tMin}..${tMax})`);
      assert.ok(aoMin < 0.3, `${id} LOD${lod}: AO bez zakamarków (min ${aoMin})`);
      // poziom z AO z pełnego modelu (wpis MODELE `aoZPelnego`): wierzch płyty niesie uśrednione AO zagraconego pokładu
      // pełnego modelu (Hasta 2026-12-07: ~0,6 przy kuli 3 j.; LOD0 ~0,83) — próg 0,5 nadal łapie odwrócone AO (0,1–0,3)
      const zPelnego = MODELE.find((t) => t.zrodlo === SHIP_GLB_MODELS[id].file)?.aoZPelnego?.[lod];
      const prog = zPelnego ? 0.5 : 0.6;
      assert.ok(goraN > 0 && gora / goraN > prog, `${id} LOD${lod}: pancerz zwrócony w górę jasny (AO ${(gora / goraN).toFixed(2)}, próg ${prog})`);
    }
  }
});

test('geometria i skóra modeli z aShade (wspólny graf modeli czyta atrybut — ten sam układ = ten sam pipeline), ≤ 8 buforów', async () => {
  const THREE = await import('three/webgpu');
  const { buildHullSkinGeometry } = await import('../src/3d/ships3d/hullSkin3D.js');
  const d = data.get('terran_frigate');
  const geo = new ShipGlbBuilder(d).toGeometry(THREE, 1);
  assert.equal(geo.attributes.aShade.itemSize, 2);
  const cs = 15, nx = 20, ny = 12;
  const lat = { cs, dims: { x: nx, y: ny, z: 1 }, occ: new Uint8Array(nx * ny).fill(1), ax: nx * cs / 2, ay: ny * cs / 2 };
  const skin = buildHullSkinGeometry(geo, lat, 1, 4);
  assert.ok(skin.attributes.aShade, 'skóra z aShade');
  assert.ok(Object.keys(skin.attributes).length <= 8, `skóra: ${Object.keys(skin.attributes).length} buforów wierzchołków`);
  for (let i = 1; i < skin.attributes.aShade.array.length; i += 2) assert.ok(skin.attributes.aShade.array[i] >= 0 && skin.attributes.aShade.array[i] <= 1);
  // dane bez barw (rejestracja z testów, dawne wywołania): ton 0, AO 1
  const bez = { ...d, shade: undefined };
  const g2 = new ShipGlbBuilder(bez).toGeometry(THREE, 1);
  assert.equal(g2.attributes.aShade.array[0], 0);
  assert.equal(g2.attributes.aShade.array[1], 1);
});

test('materiał modeli z tonem i AO: WGSL czyta aShade, aoNode; bez opcji — graf bez atrybutu', async () => {
  const THREE = await import('three/webgpu');
  const { createShipMaterial } = await import('../src/3d/ships3d/shipMaterials3D.tsl.js');
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const build = (material, geometry) => {
    const b = renderer.backend.createNodeBuilder(new THREE.Mesh(geometry, material), renderer);
    b.material = material; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = material;
    b.lightsNode = renderer.lighting.createNode([]); // aoNode dokłada węzeł do świateł buildera
    b.build();
    return b;
  };
  const geo = new ShipGlbBuilder(data.get('terran_frigate')).toGeometry(THREE, 1);
  const z = build(createShipMaterial({ shade: true }), geo);
  assert.ok(/aShade/.test(z.vertexShader), 'atrybut aShade w WGSL wierzchołków');
  const bez = build(createShipMaterial({}), geo);
  assert.ok(!/aShade/.test(bez.vertexShader), 'materiał bez opcji (wieże, dysze) nie czyta aShade');
});
