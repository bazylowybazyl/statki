// Mapa gwiezdna (src/game/sector/): sektor z ziarna — determinizm, unikalne id, odstępy, rozkład gwiazd
// (skupiska i pustki), rdzeń i pogranicze, szlaki, ciała układów, strefa (mgławice, burze, punkty skoku),
// lot, mgła eksploracji, floty (determinizm, trasy po szlakach, życie na mapie).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateSector, sectorSummary, lanePath, starDensityAt, SECTOR_DEFAULTS, NAMED_CORE,
  PLANET_TYPES, MAX_ORBIT_AU,
  zoneAt, createZoneSample, stormPosition, jumpPointsOf, jumpPointAt, nearestSystem, worldEntryFromJump,
  zoneExitFromWorld, ZONE, nebulaDensityAt, cloudDensityAt, cloudFieldAt, CLOUD_FIELD, CLOUD_GEN, CLOUD_LOOKS,
  createShip, stepShip, SECTOR_FLIGHT, turnRateAt,
  createExploration, updateExploration, serializeExploration, restoreExploration, EXPLORE,
  createFleets, stepFleets, advanceFleets, fleetSnapshot, restoreFleets, FLEET_MODE, fleetVisibleToPlayer,
  fleetComposition, FLEET_HULL_CLASSES, hashU32, SectorRng
} from '../src/game/sector/index.js';

const sector = generateSector({ seed: 1 });
const S = sector.systems;
const dist = (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);

/** Odcisk sektora (bez map i indeksów). */
function fingerprint(sec) {
  return JSON.stringify({ systems: sec.systems, nebulae: sec.nebulae, clouds: sec.clouds, storms: sec.storms, lanes: sec.lanes, gates: sec.gates, pirates: sec.pirateBases });
}

test('determinizm: to samo ziarno = ten sam sektor, inne ziarno = inny', () => {
  assert.equal(fingerprint(generateSector({ seed: 1 })), fingerprint(sector));
  assert.notEqual(fingerprint(generateSector({ seed: 2 })), fingerprint(sector));
  // Strumienie celów niezależne: hasz z części (nie sumy napisów).
  assert.notEqual(hashU32('ab', 'c'), hashU32('a', 'bc'));
  const r1 = new SectorRng(7);
  const r2 = new SectorRng(7);
  for (let i = 0; i < 20; i++) assert.equal(r1.next(), r2.next());
});

test('liczba układów, Słońce w (0, 0), nazwani sąsiedzi w rdzeniu', () => {
  assert.equal(S.length, SECTOR_DEFAULTS.count);
  const sol = sector.byId.get('sol');
  assert.ok(sol);
  assert.equal(sol.x, 0);
  assert.equal(sol.y, 0);
  assert.equal(sol.zone, 'core');
  for (const n of NAMED_CORE) {
    const s = sector.byId.get(n.id);
    assert.ok(s, n.id);
    assert.equal(s.zone, 'core', n.id);
    assert.ok(Math.abs(s.distSol - n.d) < 1e-2, `${n.id}: ${s.distSol} vs ${n.d}`);
  }
});

test('id unikalne w całym sektorze (układy, planety, pasy, mgławice, burze, bramy)', () => {
  for (const seed of [1, 2, 3, 99]) {
    const sec = generateSector({ seed });
    const ids = new Set();
    const add = (id) => {
      assert.equal(typeof id, 'string');
      assert.ok(!ids.has(id), `powtórzone id ${id} (ziarno ${seed})`);
      ids.add(id);
    };
    for (const s of sec.systems) {
      add(s.id);
      for (const p of s.planets) {
        add(p.id);
        assert.ok(p.id.startsWith(`${s.id}:`), p.id);
      }
      for (const b of s.belts) add(b.id);
    }
    for (const n of sec.nebulae) add(n.id);
    for (const n of sec.clouds) add(n.id);
    for (const st of sec.storms) add(st.id);
    for (const g of sec.gates) add(g.id);
    // Nazwy układów też bez powtórzeń.
    assert.equal(new Set(sec.systems.map((s) => s.name)).size, sec.systems.length);
  }
});

test('odstępy i granice: najmniejszy odstęp ≥ minSpacing, wszystko w pudle sektora', () => {
  const B = sector.bounds;
  let minD = Infinity;
  for (let i = 0; i < S.length; i++) {
    const s = S[i];
    assert.ok(s.x >= B.x0 && s.x <= B.x1 && s.y >= B.y0 && s.y <= B.y1, s.id);
    for (let j = i + 1; j < S.length; j++) minD = Math.min(minD, dist(s, S[j]));
  }
  assert.ok(minD >= SECTOR_DEFAULTS.minSpacing - 1e-3, `min ${minD}`);
  const sum = sectorSummary(sector);
  // Sąsiad ~minuty lotu, nie godziny: mediana 3–7 ly.
  assert.ok(sum.nnMedian > 3 && sum.nnMedian < 7, JSON.stringify(sum));
});

test('rozkład nie jest równy: skupiska i pustki (wskaźnik rozproszenia komórek 10 ly > 1,3)', () => {
  const B = sector.bounds;
  const cell = 10;
  const nx = Math.ceil((B.x1 - B.x0) / cell);
  const ny = Math.ceil((B.y1 - B.y0) / cell);
  const counts = new Array(nx * ny).fill(0);
  for (const s of S) counts[Math.min(ny - 1, Math.floor((s.y - B.y0) / cell)) * nx + Math.min(nx - 1, Math.floor((s.x - B.x0) / cell))]++;
  const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
  const variance = counts.reduce((a, c) => a + (c - mean) ** 2, 0) / counts.length;
  assert.ok(variance / mean > 1.3, `rozproszenie ${variance / mean}`);
  assert.ok(counts.filter((c) => c === 0).length >= 4, 'puste komórki 10 × 10 ly');
  // Gęstość: pustka rzadsza niż ramię przez rdzeń.
  const v = sector.layout.voids[0];
  assert.ok(starDensityAt(sector.layout, v.x, v.y) < starDensityAt(sector.layout, 0, 0));
});

test('rdzeń i pogranicze: rdzeń blisko Słońca, piraci na pograniczu, szlaki spójne', () => {
  const core = S.filter((s) => s.zone === 'core');
  const frontier = S.filter((s) => s.zone === 'frontier');
  assert.ok(core.length >= 18 && core.length <= 45, `rdzeń ${core.length}`);
  assert.ok(frontier.length > core.length * 2);
  for (const s of core) {
    assert.ok(s.named || s.distSol <= SECTOR_DEFAULTS.coreRadius, s.id);
    assert.ok(s.faction && s.faction !== 'pirates', s.id);
    assert.ok(s.inhabited);
  }
  for (const i of sector.pirateBases) {
    assert.equal(S[i].zone, 'frontier');
    assert.equal(S[i].faction, 'pirates');
  }
  assert.ok(sector.pirateBases.length >= 4);
  // Szlaki tylko w rdzeniu; z Sol da się dojechać do każdego układu rdzenia.
  for (const [a, b, len] of sector.lanes) {
    assert.equal(S[a].zone, 'core');
    assert.equal(S[b].zone, 'core');
    assert.ok(Math.abs(len - dist(S[a], S[b])) < 1e-2);
  }
  const sol = sector.indexOf.get('sol');
  const laneSet = new Set(sector.lanes.map(([a, b]) => `${a}-${b}`));
  for (const c of sector.core) {
    const path = lanePath(sector, sol, c);
    assert.ok(path, `trasa sol → ${S[c].id}`);
    for (let k = 1; k < path.length; k++) {
      const a = Math.min(path[k - 1], path[k]);
      const b = Math.max(path[k - 1], path[k]);
      assert.ok(laneSet.has(`${a}-${b}`), `odcinek ${a}-${b} nie jest szlakiem`);
    }
  }
  // Bramy w rdzeniu.
  assert.ok(sector.gates.length >= 5);
  for (const g of sector.gates) assert.equal(sector.byId.get(g.system).zone, 'core');
});

test('ciała układów: rodzaje z listy generatora, orbity rosną i mieszczą się w świecie, Słońce stałe', () => {
  const types = new Set(PLANET_TYPES);
  const seen = new Set();
  for (const s of S) {
    let prev = 0;
    for (const p of s.planets) {
      assert.ok(types.has(p.type), `${p.id}: ${p.type}`);
      seen.add(p.type);
      assert.ok(p.orbitAU > prev, `${p.id} orbita rośnie`);
      assert.ok(p.orbitAU <= MAX_ORBIT_AU + 1e-6, p.id);
      assert.ok(p.r > 1000 && p.r < 5000, p.id);
      assert.equal(p.seed >>> 0, p.seed);
      prev = p.orbitAU;
    }
    for (const b of s.belts) {
      assert.ok(b.innerAU < b.outerAU && b.outerAU <= 140, b.id);
      assert.ok(b.kind === 'asteroid' || b.kind === 'ice');
    }
  }
  assert.equal(seen.size, PLANET_TYPES.length, `wszystkie rodzaje występują: ${[...seen]}`);
  const sol = sector.byId.get('sol');
  const earth = sol.planets.find((p) => p.id === 'sol:earth');
  assert.equal(earth.type, 'terran');
  assert.equal(earth.orbitAU, 25);
  assert.equal(sol.planets.length, 8);
  assert.deepEqual(sol.belts.map((b) => b.id), ['sol:main', 'sol:kuiper']);
  // Zawartość układu nie zależy od liczby układów (ziarno ciał = sektor + id).
  const small = generateSector({ seed: 1, count: 60 });
  assert.deepEqual(small.byId.get('tau-ceti').planets, sector.byId.get('tau-ceti').planets);
});

test('mgławice: ozdoba na miejscach sprzed chmur (ziarno 1 jak w wersji 1), bez wpływu na lot i czujniki', () => {
  assert.equal(sector.nebulae.length, 14);
  const n = sector.nebulae[0];
  // wartości z generatora sprzed chmur (strumień 'mgławice' bez zmian)
  assert.deepEqual({ id: n.id, name: n.name, kind: n.kind, x: n.x, y: n.y, rx: n.rx, ry: n.ry, angle: n.angle, density: n.density },
    { id: 'mg-1', name: 'Mgławica Velveum', kind: 'emisyjna', x: 81.588, y: 5.7, rx: 19.427, ry: 12.484, angle: 0.127, density: 0.948 });
  for (const m of sector.nebulae) {
    assert.ok(m.rx > 0 && m.ry > 0 && m.lobes === undefined, `${m.id}: elipsa`);
    assert.equal(m.storms.length, 0, `${m.id}: burze należą do chmur`);
    // środek mgławicy poza chmurami: warunki strefy czyste
    const z = zoneAt(sector, m.x, m.y, 0, createZoneSample());
    assert.equal(z.cloud, 0, `${m.id}: chmury w środku mgławicy`);
    assert.equal(z.speedMul, 1);
    assert.equal(z.sensorMul, 1);
    // gęstość ozdoby (obraz 2D) dalej istnieje
    assert.ok(nebulaDensityAt(m, m.x, m.y) > 0.2, `${m.id}: gęstość ozdoby`);
  }
});

test('chmury — pojedyncze przeszkody na trasach: duże / małe po kolei, jedna ciągła masa, osobno, czysty start, style wg części mapy, burze, układy w cieniu, zoneAt = pełny przegląd', () => {
  const G = CLOUD_GEN;
  const sc = G.scale;
  /** Najmniejsze pole kłębów na odcinku między środkami kłębów i, j. */
  const minFieldOn = (n, i, j) => {
    const L = n.lobes;
    let m = Infinity;
    for (let s = 0; s <= 32; s++) {
      const t = s / 32;
      m = Math.min(m, cloudFieldAt(n, L[i] + (L[j] - L[i]) * t, L[i + 1] + (L[j + 1] - L[i + 1]) * t));
    }
    return m;
  };
  for (const seed of [1, 7, 42]) {
    const sec = seed === 1 ? sector : generateSector({ seed });
    const tag = `ziarno ${seed}`;
    // bez ławic: chmury to pojedyncze obiekty
    assert.equal(sec.cloudShoals, undefined, `${tag}: ławice`);
    assert.ok(sec.clouds.length >= 25 && sec.clouds.length <= sec.options.clouds, `${tag}: chmur ${sec.clouds.length}`);
    const sysById = new Map(sec.systems.map((q) => [q.id, q]));
    const lookCount = CLOUD_LOOKS.map(() => 0);
    const regionLook = new Map();
    sec.clouds.forEach((n, i) => {
      assert.equal(n.id, `ch-${i + 1}`);
      assert.equal(typeof n.name, 'string');
      // duże / małe po kolei: co `smallEvery`-ta mała
      const small = i % G.smallEvery === G.smallEvery - 1;
      assert.equal(n.size, small ? 'mala' : 'duza', `${n.id}: rozmiar po kolei`);
      // rozmiary (średnica okręgu opisanego)
      if (small) assert.ok(2 * n.r <= G.smallLength[1] * 1.6 * sc, `${n.id}: mała, średnica ${2 * n.r}`);
      else assert.ok(2 * n.r >= G.bigLength[0] * 0.8 * sc && 2 * n.r <= (G.bigLength[1] + G.bigWidth[1]) * sc, `${n.id}: duża, średnica ${2 * n.r}`);
      // kłęby: w limicie, zamrożone, bez pustek
      const L = n.lobes;
      const k = L.length / 4;
      assert.ok(L.length % 4 === 0 && k >= 2 && k <= CLOUD_FIELD.lobesMax, `${n.id}: kłębów ${k}`);
      assert.ok(Object.isFrozen(L));
      for (let a = 0; a < L.length; a += 4) {
        assert.ok(L[a + 3] > 0 && L[a + 2] > 0, `${n.id}: kłąb ${a / 4} (w ${L[a + 3]})`);
        assert.ok(Math.hypot(L[a] - n.x, L[a + 1] - n.y) + L[a + 2] <= n.r + 1e-6, `${n.id}: kłąb w okręgu`);
        // czysta okolica startu
        assert.ok(Math.hypot(L[a], L[a + 1]) - L[a + 2] >= G.clearStart - 0.01, `${n.id}: kłąb przy Słońcu`);
      }
      // CIĄGŁOŚĆ MASY: graf kłębów zachodzących na siebie (odległość środków < 0,7 · (r1 + r2)) jest spójny, a pole
      // na odcinku między sąsiadami nie spada poniżej progu widocznej masy `edge1`
      const par = Array.from({ length: k }, (_, q) => q);
      const root = (q) => (par[q] === q ? q : (par[q] = root(par[q])));
      for (let a = 0; a < k; a++) {
        for (let b = a + 1; b < k; b++) {
          const d = Math.hypot(L[4 * a] - L[4 * b], L[4 * a + 1] - L[4 * b + 1]);
          if (d >= 0.7 * (L[4 * a + 2] + L[4 * b + 2])) continue;
          const f = minFieldOn(n, 4 * a, 4 * b);
          assert.ok(f >= CLOUD_FIELD.edge1, `${n.id}: pole między kłębami ${a} i ${b} = ${f}`);
          par[root(a)] = root(b);
        }
      }
      const roots = new Set();
      for (let a = 0; a < k; a++) roots.add(root(a));
      assert.equal(roots.size, 1, `${n.id}: masa rozpada się na ${roots.size} części`);
      // tuż za okręgiem `r` nic
      for (let s = 0; s < 24; s++) {
        const a = s / 24 * Math.PI * 2;
        assert.equal(cloudDensityAt(n, n.x + Math.cos(a) * n.r * 1.001, n.y + Math.sin(a) * n.r * 1.001), 0);
        assert.equal(cloudFieldAt(n, n.x + Math.cos(a) * n.r * 1.001, n.y + Math.sin(a) * n.r * 1.001), 0);
      }
      // w masie coś jest: środek najgęstszego kłębu > 0,3
      let best = 0;
      for (let a = 0; a < L.length; a += 4) best = Math.max(best, cloudDensityAt(n, L[a], L[a + 1]));
      assert.ok(best > 0.3, `${n.id}: gęstość w kłębie ${best}`);
      // mgławice-ozdoby nie pod chmurą
      for (const m of sec.nebulae) assert.equal(cloudFieldAt(n, m.x, m.y), 0, `${n.id} nad ${m.id}`);
      // na drodze: między dwoma istniejącymi układami, środek przy odcinku
      assert.equal(n.between.length, 2);
      const A = sysById.get(n.between[0]);
      const B = sysById.get(n.between[1]);
      assert.ok(A && B && A !== B, `${n.id}: układy ${n.between}`);
      const ex = B.x - A.x;
      const ey = B.y - A.y;
      const t = Math.max(0, Math.min(1, ((n.x - A.x) * ex + (n.y - A.y) * ey) / (ex * ex + ey * ey)));
      const off = Math.hypot(n.x - A.x - ex * t, n.y - A.y - ey * t);
      assert.ok(off < 0.05, `${n.id}: ${off} ly od odcinka ${n.between}`);
      // styl: indeks w CLOUD_LOOKS, jeden na region
      assert.ok(Number.isInteger(n.look) && n.look >= 0 && n.look < CLOUD_LOOKS.length, `${n.id}: look ${n.look}`);
      if (n.region !== null) {
        assert.ok(sec.nebulaById.has(n.region), `${n.id}: region ${n.region}`);
        if (regionLook.has(n.region)) assert.equal(n.look, regionLook.get(n.region), `${n.id}: styl regionu ${n.region}`);
        else regionLook.set(n.region, n.look);
      }
      lookCount[n.look]++;
      // burze: duża 0 albo 1…stormBigCount[1], mała 0 albo 1; po kolei w sector.storms
      assert.ok(n.storms.length <= (small ? 1 : G.stormBigCount[1]), `${n.id}: burz ${n.storms.length}`);
      if (!small && n.storms.length) assert.ok(n.storms.length >= G.stormBigCount[0]);
      if (n.storms.length) {
        const first = sec.storms.findIndex((q) => q.cloud === n.id);
        n.storms.forEach((sid, q) => assert.equal(sec.storms[first + q].id, sid));
        assert.equal(sec.storms.filter((q) => q.cloud === n.id).length, n.storms.length);
      }
    });
    // chmury osobno: przerwa brzeg–brzeg (min po parach kłębów: odległość − 0,8 · (r1 + r2)) ≥ gapEdge · scale
    for (let i = 0; i < sec.clouds.length; i++) {
      const P = sec.clouds[i].lobes;
      for (let j = i + 1; j < sec.clouds.length; j++) {
        const Q = sec.clouds[j].lobes;
        let gap = Infinity;
        for (let a = 0; a < P.length; a += 4) {
          for (let b = 0; b < Q.length; b += 4) gap = Math.min(gap, Math.hypot(P[a] - Q[b], P[a + 1] - Q[b + 1]) - 0.8 * (P[a + 2] + Q[b + 2]));
        }
        assert.ok(gap >= G.gapEdge * sc - 0.01, `${tag}: ${sec.clouds[i].id} i ${sec.clouds[j].id} za blisko (${gap})`);
      }
    }
    // style: każdy występuje, liczby podobne
    assert.ok(lookCount.every((c) => c > 0), `${tag}: style ${lookCount}`);
    assert.ok(Math.max(...lookCount) - Math.min(...lookCount) <= 4, `${tag}: style ${lookCount}`);
    // burze: środek krążenia w gęstej masie
    assert.ok(sec.storms.length > 0, `${tag}: burze`);
    for (const st of sec.storms) {
      const n = sec.cloudById.get(st.cloud);
      assert.ok(n, `${st.id}: chmura ${st.cloud}`);
      const c = Math.cos(n.angle);
      const s = Math.sin(n.angle);
      const cx = n.x + st.u * n.rx * c - st.v * n.ry * s;
      const cy = n.y + st.u * n.rx * s + st.v * n.ry * c;
      assert.ok(cloudFieldAt(n, cx, cy) > 0.5, `${st.id}: środek burzy w polu ${cloudFieldAt(n, cx, cy)}`);
    }
    // układy: gwiazda nie w środku masy; `cloud` — chmura, w której cieniu leży gwiazda (do `systemShade` ly za okręgiem)
    for (const q of sec.systems) {
      for (const n of sec.clouds) assert.ok(cloudFieldAt(n, q.x, q.y) <= G.starMaxField + 0.02, `${q.id}: w środku masy ${n.id}`);
      if (q.cloud) {
        const n = sec.cloudById.get(q.cloud);
        assert.ok(n, `${q.id}: chmura ${q.cloud}`);
        assert.ok(Math.hypot(q.x - n.x, q.y - n.y) <= n.r + G.systemShade + 1e-6, `${q.id}: za daleko od ${n.id}`);
        assert.ok(q.cloudDensity > 0, `${q.id}: gęstość cienia`);
      }
      if (q.nebula) assert.ok(sec.nebulaById.has(q.nebula));
      assert.equal(q.nebulaDensity, q.cloudDensity);
    }
    // zoneAt = maksimum po WSZYSTKICH chmurach (siatka + środki kłębów)
    const z = createZoneSample();
    const pts = [];
    const Bx = sec.bounds;
    for (let gx = 0; gx <= 24; gx++) for (let gy = 0; gy <= 15; gy++) pts.push([Bx.x0 + (Bx.x1 - Bx.x0) * gx / 24, Bx.y0 + (Bx.y1 - Bx.y0) * gy / 15]);
    for (const n of sec.clouds) {
      pts.push([n.x, n.y]);
      for (let a = 0; a < n.lobes.length; a += 4) pts.push([n.lobes[a], n.lobes[a + 1]]);
    }
    let inside = 0;
    for (const [x, y] of pts) {
      let m = 0;
      for (const n of sec.clouds) m = Math.max(m, cloudDensityAt(n, x, y));
      zoneAt(sec, x, y, 0, z);
      assert.equal(z.cloud, m, `${tag}: zoneAt w (${x}, ${y})`);
      if (m > 0) inside++;
    }
    assert.ok(pts.length >= 300 && inside >= sec.clouds.length * 2, `${tag}: punktów ${pts.length}, w chmurach ${inside}`);
  }
});

test('chmury: udział pola sektora (gęstość > 0,1) 1,5–8% dla ziarna 1', () => {
  const step = 0.2;
  const seen = new Set();
  const z = createZoneSample();
  let hit = 0;
  for (const n of sector.clouds) {
    const i0 = Math.floor((n.x - n.r) / step);
    const i1 = Math.ceil((n.x + n.r) / step);
    const j0 = Math.floor((n.y - n.r) / step);
    const j1 = Math.ceil((n.y + n.r) / step);
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const key = i * 100000 + j;
        if (seen.has(key)) continue;
        seen.add(key);
        if (zoneAt(sector, i * step, j * step, 0, z).cloud > 0.1) hit++;
      }
    }
  }
  const B = sector.bounds;
  assert.equal((B.x1 - B.x0) * (B.y1 - B.y0), 160 * 100);
  const share = hit * step * step / (160 * 100);
  assert.ok(share >= 0.015 && share <= 0.08, `udział chmur ${(share * 100).toFixed(2)}%`);
});

test('strefa: chmura spowalnia i zasłania, burza krąży okresowo, poza chmurami czysto', () => {
  const z = createZoneSample();
  // skupisko małe (płaty mogą omijać środek okręgu) — próba w środku najgęstszego płata dodatniego
  const n = sector.clouds[0];
  let px = n.x;
  let py = n.y;
  let best = -1;
  for (let i = 0; i < n.lobes.length; i += 4) {
    if (n.lobes[i + 3] <= 0) continue;
    const d = cloudDensityAt(n, n.lobes[i], n.lobes[i + 1]);
    if (d > best) { best = d; px = n.lobes[i]; py = n.lobes[i + 1]; }
  }
  zoneAt(sector, px, py, 0, z);
  assert.ok(z.nebula > 0.3, `gęstość w płacie ${z.nebula}`);
  assert.equal(z.cloud, z.nebula);
  assert.ok(z.speedMul < 0.9 && z.sensorMul < 0.8);
  assert.equal(cloudDensityAt(n, n.x + n.r * 3, n.y), 0);
  zoneAt(sector, 0, 0, 0, z);
  assert.equal(z.nebula, 0);
  assert.equal(z.speedMul, 1);
  assert.ok(sector.storms.length > 0);
  const st = sector.storms[0];
  const a = stormPosition(sector, st, 10, { x: 0, y: 0 });
  const b = stormPosition(sector, st, 10 + st.period, { x: 0, y: 0 });
  assert.ok(Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6);
  zoneAt(sector, a.x, a.y, 10, z);
  // W oku burzy: wiatru prawie nie ma, ale burza działa (gdy mgławica gęsta w tym miejscu).
  if (z.nebula > 0.2) assert.ok(z.storm > 0, `burza ${z.storm} przy mgławicy ${z.nebula}`);
});

test('punkty skoku: cztery na okręgu studni, róg świata ↔ punkt strefy w tym samym kierunku', () => {
  const sys = sector.byId.get('alfa-centauri');
  const jps = jumpPointsOf(sys);
  assert.equal(jps.length, 4);
  for (const jp of jps) assert.ok(Math.abs(dist(jp, sys) - ZONE.jumpRadius) < 1e-9);
  const ne = jps[0];
  assert.equal(ne.key, 'NE');
  assert.ok(ne.x > sys.x && ne.y < sys.y, 'NE: x w prawo, y w górę (osie gry)');
  const hit = jumpPointAt(sector, ne.x + 0.02, ne.y, { index: -1, corner: -1, dist: 0 }, nearestSystem(sector, ne.x, ne.y, { index: -1, dist: 0 }));
  assert.ok(hit);
  assert.equal(S[hit.index].id, 'alfa-centauri');
  assert.equal(hit.corner, 0);
  const w = worldEntryFromJump(0);
  assert.ok(w.x > 0 && w.y < 0, 'wejście NE = róg NE świata');
  // Kurs do środka świata.
  assert.ok(Math.cos(w.heading) * -w.x + Math.sin(w.heading) * -w.y > 0);
  const out = zoneExitFromWorld(sector, 'alfa-centauri', -5.9e6, 5.9e6);
  assert.equal(out.key, 'SW');
  assert.ok(dist(out, sys) > ZONE.jumpRadius, 'wyjście poza studnią');
  assert.equal(jumpPointAt(sector, out.x, out.y, { index: -1, corner: -1, dist: 0 }, nearestSystem(sector, out.x, out.y, { index: -1, dist: 0 })), null, 'wyjście nie wpada od razu w punkt skoku');
});

test('lot: rozpęd do prędkości przelotowej, paliwo za drogę, nurt szybszy, pusty bak = dryf', () => {
  const ship = createShip(-30, 30, 0);
  const input = { thrust: 1, turn: 0, burn: false };
  for (let i = 0; i < 60 * 20; i++) stepShip(ship, input, 1 / 60, sector, i / 60);
  const z = ship.zone;
  assert.ok(Math.abs(ship.speed - SECTOR_FLIGHT.cruise * z.speedMul) < 0.01, `prędkość ${ship.speed}`);
  const used = SECTOR_FLIGHT.fuelMax - ship.fuel;
  assert.ok(Math.abs(used - ship.traveled * SECTOR_FLIGHT.fuelPerLy * z.fuelMul) < 0.5, `paliwo ${used} za ${ship.traveled} ly`);
  const burn = createShip(-30, 30, 0);
  for (let i = 0; i < 60 * 20; i++) stepShip(burn, { thrust: 1, turn: 0, burn: true }, 1 / 60, sector, i / 60);
  assert.ok(burn.speed > ship.speed * 1.4);
  const dry = createShip(-30, 30, 0, 0);
  for (let i = 0; i < 60 * 20; i++) stepShip(dry, input, 1 / 60, sector, i / 60);
  assert.ok(dry.speed <= SECTOR_FLIGHT.dryMaxSpeed + 1e-6);
  // Sąsiad w ~minutę: mediana odległości / przelot.
  const sum = sectorSummary(sector);
  const t = sum.nnMedian / SECTOR_FLIGHT.cruise;
  assert.ok(t > 10 && t < 60, `przelot do sąsiada ${t} s`);
});

test('lot ciężki: napęd się rozkręca, obrót z bezwładnością i limitem z prędkości, poślizg w zakręcie', () => {
  const dt = 1 / 60;
  // start w czystym rdzeniu (bez chmur — te spowalniają): lot ~3 ly od Słońca
  const s = createShip(3, 6, 0);
  for (let i = 0; i < 60; i++) stepShip(s, { thrust: 1, turn: 0 }, dt, sector, i * dt);
  assert.ok(s.speed < SECTOR_FLIGHT.cruise * 0.4, `po 1 s ciągu: ${s.speed}`);
  for (let i = 0; i < 600; i++) stepShip(s, { thrust: 1, turn: 0 }, dt, sector, 1 + i * dt);
  assert.ok(Math.abs(s.speed - SECTOR_FLIGHT.cruise) < 0.005);
  assert.ok(turnRateAt(SECTOR_FLIGHT.cruise) < SECTOR_FLIGHT.turn * 0.6, 'obrót wolniejszy przy prędkości');
  const h0 = s.heading;
  let slide = 0;
  for (let i = 0; i < 60; i++) {
    stepShip(s, { thrust: 1, turn: 1 }, dt, sector, 11 + i * dt);
    slide = Math.max(slide, Math.abs(s.slide));
  }
  const turned = s.heading - h0;
  assert.ok(turned > 0.25 && turned < turnRateAt(SECTOR_FLIGHT.cruise), `1 s skrętu: ${turned} rad`);
  assert.ok(slide > 0.01 && slide < SECTOR_FLIGHT.cruise * 0.4, `poślizg ${slide}`);
  for (let i = 0; i < 30; i++) stepShip(s, { thrust: 1, turn: 0 }, dt, sector, 12 + i * dt);
  assert.equal(s.omega, 0, 'obrót gaśnie po puszczeniu A / D');
});

test('mgła eksploracji: rdzeń znany, skan po czasie w zasięgu, wizyta w studni, zapis i odczyt', () => {
  const exp = createExploration(sector);
  for (const i of sector.core) assert.equal(exp.level[i], EXPLORE.VISITED);
  const fi = S.findIndex((s) => s.zone === 'frontier' && s.nebulaDensity < 0.1);
  assert.equal(exp.level[fi], EXPLORE.SEEN);
  const s = S[fi];
  const ev = [];
  // Statek 2 ly od gwiazdy (w zasięgu skanu), 3 s.
  for (let k = 0; k < 30; k++) updateExploration(exp, sector, s.x + 2, s.y, 1, 0.1, ev);
  assert.equal(exp.level[fi], EXPLORE.SCANNED);
  updateExploration(exp, sector, s.x + 0.1, s.y, 1, 0.1, ev);
  assert.equal(exp.level[fi], EXPLORE.VISITED);
  assert.ok(ev.some((e) => e.index === fi && e.level === EXPLORE.VISITED));
  const data = JSON.parse(JSON.stringify(serializeExploration(exp)));
  const back = restoreExploration(sector, data);
  assert.deepEqual(Array.from(back.level), Array.from(exp.level));
  // Zapis z innego sektora nie wchodzi.
  const other = restoreExploration(generateSector({ seed: 5 }), data);
  assert.notDeepEqual(Array.from(other.level), Array.from(exp.level));
  // Ukryte układy istnieją (w gęstych mgławicach) i odsłania je przelot obok.
  const hidden = S.findIndex((x, i) => createExploration(sector).level[i] === EXPLORE.HIDDEN);
  if (hidden >= 0) {
    const e2 = createExploration(sector);
    updateExploration(e2, sector, S[hidden].x + 1, S[hidden].y, 1, 0.1);
    assert.ok(e2.level[hidden] >= EXPLORE.SEEN);
  }
});

test('floty: determinizm, migawka, konwoje po szlakach rdzenia, piraci z kryjówek, życie na mapie', () => {
  const a = createFleets(sector);
  const b = createFleets(sector);
  advanceFleets(a, sector, 300);
  for (let i = 0; i < 3000; i++) stepFleets(b, sector, 0.1);
  assert.deepEqual(fleetSnapshot(a), fleetSnapshot(b));
  // Migawka → nowy stan → te same kroki dalej.
  const c = createFleets(sector);
  assert.ok(restoreFleets(c, JSON.parse(JSON.stringify(fleetSnapshot(a)))));
  advanceFleets(a, sector, 60);
  advanceFleets(c, sector, 60);
  assert.deepEqual(fleetSnapshot(a).fleets, fleetSnapshot(c).fleets);

  const st = createFleets(sector);
  const kinds = {};
  for (const f of st.fleets) kinds[f.kind] = (kinds[f.kind] || 0) + 1;
  assert.ok(kinds.trade >= 10 && kinds.patrol >= 5 && kinds.pirate >= 5, JSON.stringify(kinds));
  const laneSet = new Set(sector.lanes.map(([x, y]) => `${x}-${y}`));
  const lastHop = st.fleets.map((f) => f.hop);
  const moving = new Set();
  const x0 = st.fleets.map((f) => [f.x, f.y]);
  for (let i = 0; i < 6000; i++) {
    stepFleets(st, sector, 0.1);
    st.fleets.forEach((f, k) => {
      if (f.kind === 'trade') {
        if (f.dest >= 0) assert.equal(S[f.dest].zone, 'core', `${f.id} cel w rdzeniu`);
        if (f.hop >= 0 && f.mode === FLEET_MODE.TRANSIT && lastHop[k] >= 0 && f.hop !== lastHop[k]) {
          const p = Math.min(f.hop, lastHop[k]);
          const q = Math.max(f.hop, lastHop[k]);
          assert.ok(laneSet.has(`${p}-${q}`), `${f.id}: przeskok ${S[lastHop[k]].id} → ${S[f.hop].id} poza szlakiem`);
        }
      }
      if (f.kind === 'pirate') assert.ok(sector.pirateBases.includes(f.home));
      if (f.kind === 'patrol') assert.equal(S[f.home].faction, f.faction);
      if (f.mode !== FLEET_MODE.DOCKED) lastHop[k] = f.hop;
      if (Math.abs(f.x - x0[k][0]) + Math.abs(f.y - x0[k][1]) > 1) moving.add(f.id);
      assert.ok(Number.isFinite(f.x) && Number.isFinite(f.y), f.id);
    });
  }
  assert.ok(moving.size >= st.fleets.length * 0.9, `ruszyło ${moving.size} / ${st.fleets.length}`);
  const types = new Set(st.events.map((e) => e.type));
  assert.ok(types.has('poscig'), `zdarzenia: ${[...types]}`);
  // Widoczność: w rdzeniu (przekaźniki) widać flotę w drodze, w porcie nie.
  const f = st.fleets.find((x) => x.kind === 'trade' && x.mode === FLEET_MODE.TRANSIT && x.x * x.x + x.y * x.y < 100);
  if (f) assert.equal(fleetVisibleToPlayer(f, sector, { x: 80, y: 40 }, 1), true);
  const docked = st.fleets.find((x) => x.mode === FLEET_MODE.DOCKED);
  if (docked) assert.equal(fleetVisibleToPlayer(docked, sector, { x: docked.x, y: docked.y }, 1), false);
});

test('piraci ścigają gracza na pograniczu i odpuszczają po przechwyceniu', () => {
  const st = createFleets(sector);
  const base = S[sector.pirateBases[0]];
  const player = { x: base.x + 1.5, y: base.y, sensorMul: 1, active: true };
  let hunted = false;
  let caught = false;
  for (let i = 0; i < 3000 && !caught; i++) {
    stepFleets(st, sector, 0.1, player);
    for (const f of st.fleets) if (f.kind === 'pirate' && f.mode === FLEET_MODE.HUNT && f.target === -2) hunted = true;
    caught = st.events.some((e) => e.type === 'przechwycenie');
  }
  assert.ok(hunted, 'banda wyrusza za graczem');
  assert.ok(caught, 'banda dogania stojącego gracza');
});

test('skład floty: deterministyczny z id, liczebność z siły (patrol ~30), prowadzący na czele, klasy ze znanej listy', () => {
  const st = createFleets(sector);
  const range = { trade: [6, 19], patrol: [22, 34], pirate: [10, 19] };
  const counts = { trade: 0, patrol: 0, pirate: 0 };
  for (const f of st.fleets) {
    const c = fleetComposition(f);
    assert.deepEqual(fleetComposition({ ...f, rng: 12345 }), c, `${f.id}: skład nie zależy od stanu rng`);
    for (const h of c) assert.ok(FLEET_HULL_CLASSES[h], `${f.id}: klasa ${h}`);
    assert.ok(c.length >= range[f.kind][0] && c.length <= range[f.kind][1], `${f.id} (siła ${f.strength}): ${c.length}`);
    const freighters = c.filter((h) => !FLEET_HULL_CLASSES[h].warship).length;
    if (f.kind === 'trade') assert.equal(c.length - freighters, 2 * (f.strength - 1) + (f.strength >= 3 ? 1 : 0), `${f.id}: eskorta`);
    else {
      assert.equal(freighters, 0);
      assert.ok(['niszczyciel', 'pancernik'].includes(c[0]), `${f.id}: prowadzi okręt liniowy`);
    }
    counts[f.kind] += c.length;
  }
  const patrols = st.fleets.filter((f) => f.kind === 'patrol');
  const avg = counts.patrol / patrols.length;
  assert.ok(avg > 24 && avg < 34, `patrol średnio ${avg}`);
  assert.ok(counts.trade > 150 && counts.pirate > 100, JSON.stringify(counts));
});
