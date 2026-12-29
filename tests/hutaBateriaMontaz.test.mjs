// HUTA — BATERIA, etap 6 „montaż całości na żywo”: obraz gałęzi rur, kolektora i zaworów (przewody pola), barwa smugi
// na wylot, zdarzenia strony.
//   • smuga: bez opcji `perSource` ten sam WGSL co przed etapem (strona jednego kotła bez zmian), z opcją — barwa dymu,
//     oparów i pyłu na wylot (numer wylotu w słowie 11 rekordu; bez opcji 0);
//   • materiał gałęzi: WGSL buduje się w Node, nie zależy od metalu ani od stanu (metal, temperatura, profil w uniformach),
//     bufory ze stałą nazwą, ≤ 8 buforów wierzchołków;
//   • odwzorowanie stanu gałęzi modelu → profil obrazu (prawdziwy model baterii, prosty dopływ rudy): czoło w gałęzi
//     bocznej i środkowej nie cofa się, ogon po końcu dopływu nie cofa się, nić ogona cienieje, czoło przebiega widoczny
//     odcinek w 2–4 s, metal zawsze w barwie (składzie) swojego kotła;
//   • kształt ogona (czysta funkcja) i kolejka zdarzeń `until` strony.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
async function nodeRenderer() {
  const THREE = await import('three/webgpu');
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const build = (mesh) => {
    const b = renderer.backend.createNodeBuilder(mesh, renderer);
    b.material = mesh.material;
    b.scene = new THREE.Scene();
    b.camera = new THREE.PerspectiveCamera();
    b.context.material = mesh.material;
    b.build();
    return { vertex: b.vertexShader, fragment: b.fragmentShader };
  };
  return { THREE, build };
}

// (pierwszy w pliku: kolejność pól struktury uniformów zależy od materiałów zbudowanych wcześniej w tym procesie)
test('bateria/montaż — smuga bez `perSource`: WGSL jak przed etapem 6; z opcją — barwa na wylot (numer wylotu w rekordzie)', async () => {
  const { THREE, build } = await nodeRenderer();
  const { SmugaObraz, SMUGA_STRIDE } = await import('../dema/ring-dzielnice/huta/kompleks/smugaTSL.js');
  const { createPlume } = await import('../dema/ring-dzielnice/huta/kompleks/smuga.js');
  const s0 = new SmugaObraz({ root: new THREE.Group(), cap: 64 });
  const w0 = build(s0.mesh);
  // skrót WGSL domyślnej smugi zbudowanej sama w świeżym procesie przed zmianą (etap 6: `.tmp/huta/bateria/etap6/smuga-przed.wgsl`)
  const h = createHash('sha256').update(`${w0.vertex}\n//----\n${w0.fragment}`).digest('hex').slice(0, 16);
  assert.equal(h, '3726d719e5bdc11d', 'WGSL smugi domyślnej (strona jednego kotła) bez zmian');
  assert.ok(!/HutaSmugaZrodla/.test(w0.fragment));
  const s1 = new SmugaObraz({ root: new THREE.Group(), cap: 64, perSource: 3 });
  const w1 = build(s1.mesh);
  assert.ok(/HutaSmugaZrodla/.test(w1.fragment), 'tablica barw wylotów ze stałą nazwą');
  assert.ok(!/NodeBuffer_\d/.test(w1.vertex + w1.fragment));
  // barwy wylotu w tej samej skali co `setColors` (dym × 2,1, opary × 0,55)
  s1.setSourceColors(2, [0.1, 0.2, 0.3], [0.4, 0.4, 0.4], [0.5, 0.3, 0.2]);
  const a = s1.U.src.array;
  assert.ok(Math.abs(a[6].x - 0.21) < 1e-9 && Math.abs(a[7].x - 0.22) < 1e-9 && Math.abs(a[8].y - 0.3) < 1e-9);
  // rekord kłębu: numer wylotu w słowie 11 (z opcją), 0 bez opcji
  const rng = { s: 0.37, next() { this.s = (this.s * 9301 + 0.4927) % 1; return this.s; } };
  const plume = createPlume({ rng, emitters: [{ x: 0, y: 500, z: 0, r: 10, kind: 0 }, { x: 100, y: 500, z: 0, r: 10, kind: 0 }, { x: 200, y: 500, z: 0, r: 10, kind: 1 }] });
  for (let k = 0; k < 60; k++) { for (let e = 0; e < 3; e++) { plume.inp[0] = 0.01; plume.inp[1] = 60; plume.inp[2] = 600; plume.inp[3] = 0.5; plume.feed(e); } plume.step(1 / 60); }
  s1.frame(plume, 1, [0, 3000, 0]);
  s0.frame(plume, 1, [0, 3000, 0]);
  assert.ok(s1.count > 6);
  const seen = new Set();
  for (let k = 0; k < s1.count; k++) { seen.add(s1.data[k * SMUGA_STRIDE + 11]); assert.equal(s0.data[k * SMUGA_STRIDE + 11], 0); }
  assert.deepEqual([...seen].sort(), [0, 1, 2], 'kłęby niosą numer swojego wylotu');
});

test('bateria/montaż — materiał gałęzi: WGSL w Node, ten sam przy każdym metalu i stanie, bufory ze stałą nazwą, ≤ 8 buforów wierzchołków', async () => {
  const { THREE, build } = await nodeRenderer();
  const { GalezieObraz } = await import('../dema/ring-dzielnice/huta/kompleks/galezieObraz.js');
  const { KociolObraz } = await import('../dema/ring-dzielnice/huta/kociol/obraz.js');
  const { createWytopValues } = await import('../dema/ring-dzielnice/huta/wytop/wspolneTSL.js');
  const lineU = createWytopValues();
  const k = new KociolObraz({ root: new THREE.Group(), numer: 2, metal: 0 });
  const G = new GalezieObraz({ lineRoot: new THREE.Group(), kRoot: new THREE.Group(), kettleMaterial: k.material, kettleState: k.state, lineU });
  // konstrukcja: ten sam materiał (i pipeline) co kotły
  assert.equal(G.con.material, k.material);
  assert.ok(Object.keys(G.mesh.geometry.attributes).length <= 8);
  const w0 = build(G.mesh);
  assert.ok(w0.vertex.length > 1000 && w0.fragment.length > 1000);
  assert.ok(!/NodeBuffer_\d/.test(w0.vertex + w0.fragment), 'tablice uniformów ze stałą nazwą');
  assert.ok(/HutaGalezieProfil/.test(w0.vertex) && /HutaGalezieStan/.test(w0.vertex));
  // inny metal, temperatura, profil i zawory — ten sam kod
  for (let i = 0; i < G.GU.prof.array.length; i++) G.GU.prof.array[i].set(0.3, 0.7, 1, 0.1);
  G.GU.gal.array[0].set(0.9, 0, 1, 123);
  G.GU.gal.array[1].set(2627, 1, 1, 0);
  G.GU.gal.array[4].set(1.1, 1, 0, 5);
  G.GU.kol.value.set(1, 0, 1, 0.7);
  const w1 = build(G.mesh);
  assert.equal(w1.vertex, w0.vertex);
  assert.equal(w1.fragment, w0.fragment);
});

test('bateria/montaż — kształt ogona: nić tylko w kolumnie po końcu dopływu, cienieje ku ogonowi, poza tym profil bez zmian', async () => {
  const { shapeBranchProfile, OGON_NICI, NIC_MIN } = await import('../dema/ring-dzielnice/huta/kompleks/galezieObraz.js');
  const n = 64; const L = 1280;
  const raw = Float64Array.from({ length: n }, (_, k) => ((k + 0.5) * L / n >= 400 ? 1 : 0));
  const out = new Float64Array(n);
  shapeBranchProfile(raw, L, 1, 1, 400, out);
  assert.deepEqual(Array.from(out), Array.from(raw), 'dopływ trwa — bez zmian');
  shapeBranchProfile(raw, L, 0, 0, 400, out);
  assert.deepEqual(Array.from(out), Array.from(raw), 'czoło (bez kolumny) — bez zmian');
  shapeBranchProfile(raw, L, 1, 0, 400, out);
  let prev = 0;
  for (let k = 0; k < n; k++) {
    const s = (k + 0.5) * L / n;
    if (s < 400) { assert.equal(out[k], 0); continue; }
    assert.ok(out[k] >= prev - 1e-12, 'od ogona ku czołu nie maleje');
    assert.ok(out[k] >= NIC_MIN * raw[k] - 1e-12);
    if (s > 400 + OGON_NICI) assert.equal(out[k], 1);
    prev = out[k];
  }
  assert.ok(out[Math.ceil(400 / (L / n))] < 0.2, 'na samym ogonie cienka nić');
});

test('bateria/montaż — odwzorowanie stanu gałęzi modelu → obraz: czoło i ogon bez cofania, nić ogona, czoło przebiega widoczny odcinek w 2–4 s, skład kotła (prawdziwy model, K-S i K-P)', DLUGI, async () => {
  const { createBattery } = await import('../dema/ring-dzielnice/huta/kompleks/bateria.js');
  const { shapeBranchProfile, branchEnd, OPEN_FROM } = await import('../dema/ring-dzielnice/huta/kompleks/galezieObraz.js');
  const { GAL_NBIN } = await import('../dema/ring-dzielnice/huta/kompleks/galezieTSL.js');
  const { GAL, GAL_N } = await import('../dema/ring-dzielnice/huta/formowanie/linia.js');
  const B = createBattery({ q: 1, ore: 'simple' });
  B.begin();
  const raw = new Float64Array(GAL_NBIN);
  const want = [1, 2];                      // K-S (środkowy), K-P (boczny)
  const R = want.map((b) => ({ b, tr: [], done: false, started: -1 }));
  const EPS = 0.02;
  for (let n = 0; n < 60 * 420 && R.some((r) => !r.done); n++) {
    B.step();
    const line = B.line;
    if (!line) continue;
    const BS = line.view.branches;
    for (const r of R) {
      if (r.done) continue;
      const g = r.b * GAL_N;
      const L = BS[g + GAL.L];
      line.branchFill(r.b, raw);
      shapeBranchProfile(raw, L, BS[g + GAL.pipeOn], BS[g + GAL.jetOn], BS[g + GAL.tail], raw);
      const bl = L / GAL_NBIN;
      // obraz: tylko widoczny odcinek przewodu (od `OPEN_FROM` do końca przewodu)
      let head = -1; let tail = -1; let tailF = 0;
      for (let k = 0; k < GAL_NBIN; k++) {
        const s = (k + 0.5) * bl;
        if (s < OPEN_FROM || s > branchEnd(r.b)) continue;
        if (raw[k] > EPS) { head = s; if (tail < 0) { tail = s; tailF = raw[k]; } }
      }
      const m = BS[g + GAL.mass];
      if (m > 0 && r.started < 0 && BS[g + GAL.inCum] > 0) r.started = B.time;
      if (r.started >= 0) r.tr.push({ t: B.time, head, tail, tailF, jetOn: BS[g + GAL.jetOn], pipeOn: BS[g + GAL.pipeOn], m, cu: BS[g + GAL.cu], al: BS[g + GAL.al] });
      if (r.started >= 0 && m === 0 && B.time - r.started > 5) r.done = true;
    }
  }
  for (const r of R) {
    assert.ok(r.done, `gałąź ${r.b}: pełny spływ w czasie testu`);
    const tr = r.tr;
    // czoło: od pierwszego metalu w przewodzie do kolektora — nigdy się nie cofa (tolerancja: jeden przedział)
    let maxHead = -1;
    let tFirst = -1; let tKol = -1;
    for (const p of tr) {
      if (p.head < 0) continue;
      if (tFirst < 0) tFirst = p.t;
      assert.ok(p.head >= maxHead - 12, `gałąź ${r.b}: czoło cofa się (${maxHead.toFixed(0)} → ${p.head.toFixed(0)}, t ${p.t.toFixed(2)})`);
      maxHead = Math.max(maxHead, p.head);
      if (tKol < 0 && p.head >= branchEnd(r.b) - 40) tKol = p.t;
    }
    const run = tKol - tFirst;
    if (r.b === 2) assert.ok(run > 1.8 && run < 4.2, `czoło przebiega widoczny odcinek bocznej gałęzi w ${run.toFixed(2)} s`);
    else assert.ok(run > 0 && run < 2, `czoło K-S: ${run.toFixed(2)} s`);
    // ogon po końcu dopływu: nie cofa się, nić na ogonie cieńsza niż kolumna
    let maxTail = -1; let thin = 0; let cnt = 0;
    for (const p of tr) {
      if (p.jetOn > 0 || p.tail < 0 || p.pipeOn === 0) continue;
      assert.ok(p.tail >= maxTail - 12, `gałąź ${r.b}: ogon cofa się (${maxTail.toFixed(0)} → ${p.tail.toFixed(0)})`);
      maxTail = Math.max(maxTail, p.tail);
      cnt++;
      if (p.tailF < 0.5) thin++;
    }
    assert.ok(cnt > 10 && thin / cnt > 0.8, `gałąź ${r.b}: nić ogona (${thin}/${cnt})`);
    // skład metalu w gałęzi = metal jej kotła (K-S stal, K-P miedź)
    for (const p of tr) if (p.m > 0) { assert.equal(p.al, 0); assert.equal(p.cu, r.b === 2 ? 1 : 0); }
  }
});

test('bateria/montaż — otoczenie: opcje etapu 6 (`fieldFrom`, `fieldKol`, `docks3`) domyślnie wyłączone — siatka baterii jak w etapie U; z nimi rury gałęzi bez płaszcza za kołnierzem kotła, trzy doki z osobnym wypełnieniem', async () => {
  const { THREE, build } = await nodeRenderer();
  const { ZlozenieObraz } = await import('../dema/ring-dzielnice/huta/formowanie/obrazZlozenia.js');
  const { createWytopValues } = await import('../dema/ring-dzielnice/huta/wytop/wspolneTSL.js');
  const U = await import('../dema/ring-dzielnice/huta/kompleks/ukladBaterii.js');
  const { KOMPLEKS } = await import('../dema/ring-dzielnice/huta/kompleks/uklad.js');
  const bat = (extra) => ({
    kettles: U.KOTLY.map((K) => ({ dx: K.dx, dz: K.dz })), gasUnderY: U.GAZ_B.y + KOMPLEKS.YK,
    branches: U.RURY.map((R) => ({ path: R.path, cx: R.pts[0][0], cz: R.pts[0][2], lip: U.KOTLY[R.kociol].dz === 0, supports: R.podpory })),
    collector: U.KOLEKTOR, valves: U.ZAWORY, ...extra
  });
  const a = new ZlozenieObraz({ root: new THREE.Group(), U: createWytopValues(), bayInlet: true, exitOpen: true, vessel: false, battery: bat({}) });
  assert.equal(a.verts, 261846, 'siatka otoczenia baterii bez opcji etapu 6 — jak w etapie U');
  assert.equal(a.OU.dock3, undefined);
  const b = new ZlozenieObraz({ root: new THREE.Group(), U: createWytopValues(), bayInlet: true, exitOpen: true, vessel: false, battery: bat({ fieldFrom: 700, fieldKol: true, docks3: true }) });
  assert.ok(b.verts < a.verts);
  const w = build(b.mesh);
  assert.ok(w.vertex.length > 1000);
  b.docks(0.2, 0.5, 2);
  assert.ok(b.OU.dock3.value.x < b.OU.dock3.value.y && b.OU.dock3.value.z <= 104 + 1e-9);
});

test('bateria/montaż — kolejka zdarzeń strony i warunek `until` (rodzaj, kocioł, stanowisko, metal)', async () => {
  const { createEventLog, eventMatcher } = await import('../dema/ring-dzielnice/huta/kompleks/rudaBaterii.js');
  const L = createEventLog(4);
  L.push({ t: 1, e: 'zrzut', kociol: 'K-S', metal: 'STAL' });
  L.push({ t: 2, e: 'zmiana-metalu', z: 'stal', na: 'miedz' });
  L.push({ t: 3, e: 'statek-obrot', stanowisko: 'S-B' });
  const n0 = L.n;
  L.push({ t: 4, e: 'zrzut', kociol: 'K-P', metal: 'MIEDŹ' });
  assert.equal(L.since(0, eventMatcher('zrzut:K-P')).t, 4);
  assert.equal(L.since(0, eventMatcher('zrzut')).t, 1);
  assert.equal(L.since(1, eventMatcher('zrzut')).t, 4);
  assert.equal(L.since(0, eventMatcher('zmiana-metalu:miedz')).t, 2);
  assert.equal(L.since(0, eventMatcher('statek-obrot:S-B')).t, 3);
  assert.equal(L.since(n0, eventMatcher('statek-obrot')), null);
  for (let k = 0; k < 6; k++) L.push({ t: 10 + k, e: 'gotowy', kociol: 'K-N' });
  assert.equal(L.list.length, 4, 'pojemność kolejki');
  assert.equal(L.after(L.n - 2).length, 2);
  assert.equal(eventMatcher((e) => e.t > 3)({ t: 5 }), true);
});

// ---------------------------------------------------------------------------------------------------------------------
// (etap 7b) MAGAZYN TRZECH METALI I KOSZ ZŁOMU — obraz
/** Obraz magazynu na atrapie obrazu dzielenia (materiały partii — zwykłe materiały three; liczy się tylko zapis buforów). */
async function fakeDz() {
  const THREE = await import('three');
  const { ARK_CAP } = await import('../dema/ring-dzielnice/huta/dzielenie/model.js');
  const mat = () => new THREE.MeshBasicMaterial();
  return { THREE, dz: { U: null, xr: new Float32Array(ARK_CAP), grippers: { material: mat() }, mesh: { material: mat() }, zw: { coils: { material: mat() } }, field: { material: mat() } } };
}

test('bateria/magazyn — obraz magazynu JEDNEGO KOTŁA bez opcji: bufory partii bit w bit jak przed etapem 7b (hasz sprzed zmian)', async () => {
  const { THREE, dz } = await fakeDz();
  const { MagazynObraz } = await import('../dema/ring-dzielnice/huta/kompleks/magazynObraz.js');
  const { createWarehouse } = await import('../dema/ring-dzielnice/huta/kompleks/magazyn.js');
  const W = createWarehouse();
  const ob = new MagazynObraz({ root: new THREE.Group(), dz });
  assert.equal(ob.meshes.length, 3, 'bez kosza — trzy partie jak dotąd');
  let h = 0x811c9dc5 >>> 0;
  const mix = (a, n) => { const u8 = new Uint8Array(a.buffer, a.byteOffset, n * 4); for (let i = 0; i < u8.length; i++) { h ^= u8[i]; h = Math.imul(h, 0x01000193) >>> 0; } };
  for (let n = 0; n < 24000; n++) {
    W.step(null, 1 / 60);
    if (n % 40 === 0) {
      ob.frame(W, null, (n % 7) / 600, 1 / 60);
      mix(ob.bData, ob.B.geo.instanceCount * 12);
      mix(ob.sData, ob.S.geo.instanceCount * 28);
      mix(ob.cData, ob.C.geo.instanceCount * 36);
    }
  }
  // `.tmp/huta/bateria/etap7b/hasz-obrazu.mjs` na kopii `magazynObraz.js` sprzed etapu 7b
  assert.equal(h >>> 0, 4087869022);
});

test('bateria/magazyn — bryły stałe: strefy metali pod każdym miejscem (barwa wg metalu), kosz złomu: słupki i listwy poza drogą kosza, osłona odbioru zakrywa kosz na postoju wymiany', async () => {
  const { resolvePortBuildingStyle } = await import('../src/3d/portBuildings/portBuildingStyle.js');
  const { buildBatteryWarehouseScene, STREFA_MAT } = await import('../dema/ring-dzielnice/huta/kompleks/bateriaBryly.js');
  const U = await import('../dema/ring-dzielnice/huta/kompleks/ukladBaterii.js');
  const style = resolvePortBuildingStyle('earth');
  const base = buildBatteryWarehouseScene(style);
  const sc = buildBatteryWarehouseScene(style, { cranes: false, strefy: true, kosz: true });
  assert.equal(base.rig.strefy, undefined, 'bez opcji — scena jak w etapie U');
  assert.equal(sc.rig.cranes, undefined, 'na żywo bez suwnic stałych');
  // strefy: każde miejsce strefy leży w pasie swojej strefy (barwa = materiał metalu), pasy różnych metali różnią się barwą
  assert.equal(new Set(STREFA_MAT).size, 3);
  for (const [id, B] of [['K', U.MAG_K], ['R', U.MAG_R]]) {
    U.STREFY_B[id].forEach((S) => {
      for (const [c, r] of S.place.flat()) {
        const x0 = B.cols[c] - B.hx; const x1 = B.cols[c] + B.hx; const z0 = B.rows[r] - B.hz; const z1 = B.rows[r] + B.hz;
        const p = sc.rig.strefy.find((q) => q.bay === id && q.r[0] <= x0 && q.r[2] >= x1 && q.r[1] <= z0 && q.r[3] >= z1);
        assert.ok(p && p.metal === S.metal, `${id} [${c}, ${r}]: pas strefy ${S.nazwa}`);
      }
    });
  }
  // kosz: droga kosza (łapanie → +z → −x) — obrys kosza w każdym punkcie drogi nie zachodzi na słupki (≥ 4 j. luzu)
  const K = U.KOSZ_ZLOMU;
  const O = K.odbior;
  const hx = (K.x1 - K.x0) / 2; const hz = (K.z1 - K.z0) / 2;
  const cx = (K.x0 + K.x1) / 2; const cz = (K.z0 + K.z1) / 2;
  const ox = (O.x0 + O.x1) / 2; const oz = (O.z0 + O.z1) / 2;
  const path = [];
  for (let k = 0; k <= 40; k++) path.push([cx, cz + (oz - cz) * k / 40]);
  for (let k = 0; k <= 40; k++) path.push([cx + (ox - cx) * k / 40, oz]);
  const posts = sc.rig.kosz.posts;
  assert.ok(posts.length >= 8);
  for (const [x, z] of path) for (const p of posts) {
    const gx = Math.abs(p.x - x) - hx - p.w / 2; const gz = Math.abs(p.z - z) - hz - p.w / 2;
    assert.ok(Math.max(gx, gz) >= 4, `słupek (${p.x}, ${p.z}) w drodze kosza przy (${x}, ${z})`);
  }
  // listwy emiterów i osłona nad obrzeżem kosza (kosz przejeżdża pod nimi); osłona zakrywa cały kosz na odbiorze
  const top = K.y0 + K.h + 4;
  for (const b of sc.rig.kosz.bars) assert.ok(b.y0 > top + 10, 'listwa pola nad obrzeżem kosza');
  const C = sc.rig.kosz.canopy;
  assert.ok(C.y0 > top + 8, 'fartuch osłony nad obrzeżem kosza');
  assert.ok(C.r[0] <= O.x0 && C.r[2] >= O.x1 && C.r[1] <= O.z0 && C.r[3] >= O.z1, 'osłona zakrywa kosz na postoju odbioru');
  // płyty pokładu pod koszem w scenie (D-11)
  assert.ok(sc.plates.length >= base.plates.length + U.PLYTY_KOSZA.length + U.PASY_STREF.length + 1);
});

// ---------------------------------------------------------------------------------------------------------------------
// K1 — poprawki po krytyku (bez przeglądarki): ciąg dysz z ruchu (W2), księga bez alokacji (W5), statystyki o stałym
// rozmiarze (W11), panel baterii z jednego modułu (uwaga krytyka do `dema/huta.html`).

test('bateria/K1 — ciąg dysz z ruchu statku rudy: MAIN tylko przy przyspieszaniu do przodu, wsteczne przy hamowaniu i cofaniu, manewrowe w obrocie, zgaszone przy pirsie; bezwładność bez migania', async () => {
  const { CIAG, CIAG_TUNE, createShipThrust, shipMass } = await import('../dema/ring-dzielnice/huta/kompleks/ciagStatku.js');
  const { LANE, SEG, SHIP_LEG, SHIP_POSE, SHIP_TUNE, TUNE, buildShipManeuver, evalShipManeuver } = await import('../dema/ring-dzielnice/huta/ruda/stanowisko.js');
  const { STANOWISKA, STATEK, shipPathB } = await import('../dema/ring-dzielnice/huta/kompleks/ukladBaterii.js');
  const H = 1 / 240;
  const io = new Float64Array([H]);
  const profile = [];
  for (const st of STANOWISKA) {
    const th = createShipThrust({ length: STATEK.length, width: STATEK.width });
    const pose = new Float64Array(SHIP_POSE.size);
    const ev = new Float64Array(4);
    const legs = {};
    const prevGate = new Float64Array(CIAG.n);
    let brakeT = 0;
    let fwdT = 0;
    const run = (kind, state) => {
      const m = buildShipManeuver(kind, st.geo, shipPathB(st.i), SHIP_TUNE, kind === LANE.in ? TUNE.shipLoad : 0);
      const P5 = [];
      for (let k = 0; k < m.n; k++) P5.push(m.seg.subarray(k * SEG.W + SEG.P, k * SEG.W + SEG.P + 5));
      for (let t = 0; t <= m.total + 1e-9; t += H) {
        evalShipManeuver(m.seg, m.n, P5, t, ev, pose);
        pose[SHIP_POSE.state] = state; pose[SHIP_POSE.visible] = 1;
        const out = th.step(pose, shipMass(pose), io);
        const h = pose[SHIP_POSE.heading];
        const along = pose[SHIP_POSE.ax] * Math.cos(h) + pose[SHIP_POSE.az] * Math.sin(h);
        const key = `${state}:${pose[SHIP_POSE.leg]}`;
        const L = (legs[key] ||= { mainMax: 0, revMax: 0, turnMax: 0, mainLate: 0, revLate: 0, switches: 0 });
        L.mainMax = Math.max(L.mainMax, out[CIAG.main]); L.revMax = Math.max(L.revMax, out[CIAG.reverse]); L.turnMax = Math.max(L.turnMax, out[CIAG.turn]);
        // hamowanie / cofanie (a∥ < 0) dłużej niż 3 stałe gaśnięcia — MAIN zgaszony; przyspieszanie naprzód — wsteczne zgaszone
        brakeT = along < -1 ? brakeT + H : 0;
        fwdT = along > 1 ? fwdT + H : 0;
        if (brakeT > 3 * CIAG_TUNE.tauOff) L.mainLate = Math.max(L.mainLate, out[CIAG.main]);
        if (fwdT > 3 * CIAG_TUNE.tauOff) L.revLate = Math.max(L.revLate, out[CIAG.reverse]);
        for (let k = 0; k < CIAG.n; k++) { if (th.state[CIAG.n + k] !== prevGate[k]) L.switches++; prevGate[k] = th.state[CIAG.n + k]; }
        for (let k = 0; k < CIAG.n; k++) assert.ok(out[k] >= 0 && out[k] <= 1 && Number.isFinite(out[k]), `${st.id}: poziom ${k} = ${out[k]}`);
        if (st.i === 0 && Math.round(t / H) % 24 === 0) profile.push([state, pose[SHIP_POSE.leg], +t.toFixed(1), +along.toFixed(1), +out[CIAG.main].toFixed(3), +out[CIAG.reverse].toFixed(3), +out[CIAG.turn].toFixed(3)]);
      }
    };
    run(LANE.in, 1);
    // postój przy pirsie (ssanie): wszystko gaśnie, zostają światła
    pose.fill(0); pose[SHIP_POSE.state] = 2; pose[SHIP_POSE.visible] = 1; pose[SHIP_POSE.heading] = -Math.PI / 2;
    // (gaśnięcie z bezwładnością: po 2,5 s przy pirsie wszystkie kanały na zero)
    for (let k = 0; k < 600; k++) th.step(pose, shipMass(pose), io);
    for (let k = 0; k < CIAG.n; k++) assert.equal(th.state[k], 0, `${st.id}: przy pirsie kanał ${k} zgaszony`);
    run(LANE.out, 3);
    const g = (s, leg) => legs[`${s}:${leg}`];
    // podejście: dolot (bieg ustalony) i hamowanie pasem — bez MAIN, wsteczne pracują
    assert.equal(g(1, SHIP_LEG.laneIn).mainMax, 0, `${st.id}: MAIN w dolocie / hamowaniu pasem`);
    assert.ok(g(1, SHIP_LEG.laneIn).revMax > 0.5, `${st.id}: wsteczne przy hamowaniu z ładunkiem ${g(1, SHIP_LEG.laneIn).revMax.toFixed(2)}`);
    // obrót w miejscu: manewrowe, bez MAIN (ruch postępowy 0)
    for (const [s, leg] of [[1, SHIP_LEG.turnIn], [3, SHIP_LEG.turnOut]]) {
      assert.ok(g(s, leg).turnMax > 0.5, `${st.id}: manewrowe w obrocie ${g(s, leg).turnMax.toFixed(2)}`);
      assert.ok(g(s, leg).mainMax < 0.02, `${st.id}: MAIN w obrocie ${g(s, leg).mainMax.toFixed(3)}`);
    }
    // dojście do nabrzeża: rozpęd dziobem (MAIN), potem hamowanie — MAIN gaśnie, wsteczne hamują
    assert.ok(g(1, SHIP_LEG.berthIn).mainMax > 0.5, `${st.id}: MAIN przy rozpędzie dziobem ${g(1, SHIP_LEG.berthIn).mainMax.toFixed(2)}`);
    assert.ok(g(1, SHIP_LEG.berthIn).mainLate < 0.03, `${st.id}: MAIN przy hamowaniu przed nabrzeżem ${g(1, SHIP_LEG.berthIn).mainLate.toFixed(3)}`);
    // cofanie od nabrzeża: rozpęd rufą — wsteczne, nie MAIN
    assert.ok(g(3, SHIP_LEG.backOut).revMax > 0.3, `${st.id}: wsteczne przy cofaniu ${g(3, SHIP_LEG.backOut).revMax.toFixed(2)}`);
    assert.ok(g(3, SHIP_LEG.backOut).mainLate < 0.03, `${st.id}: MAIN przy cofaniu ${g(3, SHIP_LEG.backOut).mainLate.toFixed(3)}`);
    // odjazd pasem: rozpęd naprzód (statek pusty 240 t — MAIN ok. 0,57 siły), potem bieg ustalony (odlot) — bez wstecznych
    assert.ok(g(3, SHIP_LEG.laneOut).mainMax > 0.4 && g(3, SHIP_LEG.laneOut).revMax === 0, `${st.id}: odjazd pasem MAIN ${g(3, SHIP_LEG.laneOut).mainMax.toFixed(2)}`);
    for (const L of Object.values(legs)) assert.ok(L.revLate < 0.03, `${st.id}: wsteczne przy przyspieszaniu naprzód ${L.revLate.toFixed(3)}`);
    // bez migania: bramka kanału przełącza się najwyżej kilka razy na etap (rampa S — włącz / wyłącz)
    for (const [k, L] of Object.entries(legs)) assert.ok(L.switches <= 6, `${st.id} ${k}: przełączeń bramek ${L.switches}`);
  }
  assert.ok(profile.length > 100);
});

test('bateria/K1 — księga baterii co krok bez alokacji (`auditCheck`) = pełna księga (`audit`); statystyki o stałym rozmiarze', DLUGI, async () => {
  const { createBattery, statList, capRec, capNum, STAT_CAP } = await import('../dema/ring-dzielnice/huta/kompleks/bateria.js');
  const { allocatedBytes, untilSteady } = await import('./helpers/alokacje.mjs');
  const B = createBattery({ q: 1, ore: 'simple' });
  B.begin();
  while (B.runUp) B.step();
  const t0 = B.time;
  while (B.time < t0 + 30) {
    B.step();
    const w = B.auditCheck();
    assert.equal(w.r[B.AUD_R.ok], 1, `księga ≠ 0 w ${B.time.toFixed(2)} s`);
  }
  const a = B.audit();
  const w = B.auditCheck();
  assert.ok(a.ok);
  assert.equal(w.r[B.AUD_R.nStyk], a.styk.length);
  assert.equal(w.r[B.AUD_R.nEl], a.elements.length);
  assert.equal(w.r[B.AUD_R.balance], a.balance);
  // narzut samego pomiaru odjęty (pułapka 2 baterii); stan ustalony JIT (`untilSteady`)
  let overhead = Infinity;
  for (let k = 0; k < 6; k++) overhead = Math.min(overhead, allocatedBytes(() => {}, 600));
  const bytes = await untilSteady(() => allocatedBytes(() => B.auditCheck(), 600) - overhead, (b) => b < 1024, { warm: () => { for (let k = 0; k < 600; k++) B.auditCheck(); } });
  assert.ok(bytes < 1024, `księga co krok: ${bytes} B na 600 wywołań (narzut pomiaru ${overhead} B)`);
  // statystyki: listy z licznikiem wszystkich wpisów, pierścień STAT_CAP — po zapełnieniu bez nowych rekordów
  for (const k of ['pours', 'ready', 'orders', 'lips', 'orderStock', 'short', 'restStock']) assert.ok(Number.isFinite(B.stats[k].total) && B.stats[k].total >= B.stats[k].length, k);
  assert.ok(B.stats.pours.total >= 1 && B.stats.holds.every((h) => Number.isFinite(h.total)));
  const L = statList();
  const seen = new Set();
  for (let k = 0; k < 4 * STAT_CAP; k++) { const o = capRec(L); o.k = k; seen.add(o); }
  assert.equal(L.length, STAT_CAP);
  assert.equal(L.total, 4 * STAT_CAP);
  assert.equal(seen.size, STAT_CAP, 'po zapełnieniu rekordy używane ponownie');
  assert.deepEqual([L[0].k, L[STAT_CAP - 1].k], [3 * STAT_CAP, 4 * STAT_CAP - 1], 'najstarszy wypada, kolejność zachowana');
  const N = statList();
  for (let k = 0; k < 3 * STAT_CAP; k++) capNum(N, k + 0.5);
  assert.equal(N.length, STAT_CAP);
  assert.equal(N[STAT_CAP - 1], 3 * STAT_CAP - 0.5);
});

test('bateria/K1 — panel baterii z jednego modułu: `huta.html` bez pobierania drugiej strony, obie strony mają skorupę, panel ma elementy czytane przez strony', async () => {
  const { readFileSync } = await import('node:fs');
  const P = await import('../dema/huta-bateria-panel.js');
  const rd = (f) => readFileSync(new URL(`../dema/${f}`, import.meta.url), 'utf8');
  const huta = rd('huta.html');
  const bat = rd('huta-bateria.html');
  const js = rd('huta-bateria.js');
  const jsOne = rd('huta.js');
  for (const [n, s] of [['huta.html', huta], ['huta-bateria.html', bat]]) {
    assert.ok(!/fetch\s*\(/.test(s) && !/DOMParser/.test(s), `${n}: bez pobierania i wstrzykiwania drugiego dokumentu`);
    for (const id of P.BATERIA_SKORUPA) assert.ok(s.includes(`id="${id}"`), `${n}: skorupa #${id}`);
  }
  assert.ok(huta.includes("import('/dema/huta-bateria.js')"), 'huta.html: bateria domyślnie');
  assert.ok(huta.includes("=== '0') await import('/dema/huta.js')"), 'huta.html: ?bateria=0 — jeden kocioł');
  assert.ok(bat.includes('src="/dema/huta-bateria.js"'));
  // elementy czytane przez stronę baterii: skorupa albo panel z modułu
  const ids = (src) => [...new Set([...src.matchAll(/\$\('([A-Za-z-]+)'\)/g)].map((m) => m[1]))];
  assert.ok(ids(js).length >= 8);
  for (const id of ids(js)) assert.ok(P.BATERIA_SKORUPA.includes(id) || P.BATERIA_PANEL.includes(`id="${id}"`), `huta-bateria.js czyta #${id} — brak w skorupie i panelu`);
  // strona jednego kotła (`?bateria=0`) ma swój panel w `huta.html`
  for (const id of ids(jsOne)) assert.ok(huta.includes(`id="${id}"`), `huta.js czyta #${id} — brak w huta.html`);
  // panel wkładany przed pierwszym odczytem DOM; API obu wariantów bez zmian
  const at = js.indexOf('installBatteryPanel(document)');
  assert.ok(at > 0 && at < js.indexOf('const $ = (id) =>'), 'panel przed pierwszym odczytem DOM');
  assert.ok(js.includes('window.__bateria'));
  assert.ok(jsOne.includes('window.__huta'));
  // wkładanie na prostym dokumencie: styl, tytuł, panel, napis, opis kanwy
  const el = (id) => ({ id, innerHTML: '', textContent: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } });
  const E = { styl: el('styl'), panel: el('panel'), load: el('load'), c: el('c') };
  const doc = { title: '', head: { appendChild() {} }, getElementById: (id) => E[id] || null, createElement: () => el('x') };
  P.installBatteryPanel(doc);
  assert.equal(doc.title, P.BATERIA_TYTUL);
  assert.equal(E.styl.textContent, P.BATERIA_STYL);
  assert.equal(E.panel.innerHTML, P.BATERIA_PANEL);
  assert.equal(E.load.textContent, P.BATERIA_LOAD);
  assert.equal(E.c.attrs['aria-label'], P.BATERIA_ARIA);
});
