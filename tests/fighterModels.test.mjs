// Myśliwce 3D — modele myśliwców i bombowców TN z Blendera (reguła `mysliwce`, „Obraz 3D”, MODELE Z BLENDERA):
// dane w repo (assets/fighters3d/*.bin) = kontrakt geometrii rodzaju (osie, środek, promień, części, ton, normalne),
// wczytanie i rejestracja (błąd pliku → bryła zastępcza, `?mysliwceGlb=0`), partie z modelem na atrapie Core3D (ten
// sam materiał i układ atrybutów co bryły zastępcze — jeden pipeline, WGSL w Node), konwersja eksportu (gdy eksport
// Blendera jest na dysku: klapy zamknięte, lampy po stronach, wynik = plik w repo przy tym samym eksporcie).
import './helpers/bezKarty.mjs';
import test from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three/webgpu';
import {
  FIGHTER_GEOMETRY_KINDS, FIGHTER_PART, buildFighterGeometryData
} from '../src/3d/fighters/fighters.tsl.js';
import {
  FIGHTER_LAMP_TONE, FIGHTER_MODEL_KINDS, fighterModelState, fighterModelsEnabled, loadFighterModels, parseFighterModel,
  resetFighterModels
} from '../src/3d/fighters/fighterModels.js';
import { createFighters3D } from '../src/3d/fighters/fighters3D.js';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DANE = path.join(KORZEN, 'assets', 'fighters3d');
const OPIS = JSON.parse(fs.readFileSync(path.join(DANE, 'modele.json'), 'utf8'));
const P = FIGHTER_PART;
const czytaj = (kind) => parseFighterModel(fs.readFileSync(path.join(DANE, `${kind}.bin`)));
/** Maszyny TN (modele z sesji Blendera TN); maszyny Marsa (FIGHTER_MODEL_KINDS_MARS) — tests/lodMaszynMarsa.test.mjs. */
const TN = FIGHTER_MODEL_KINDS;

function pudlo(g) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let k = 0; k < g.position.length; k += 3) {
    if (g.part[k / 3] === P.NOZZLE) continue;            // stożki żaru za wylotem nie wchodzą do obrysu
    x0 = Math.min(x0, g.position[k]); x1 = Math.max(x1, g.position[k]);
    y0 = Math.min(y0, g.position[k + 1]); y1 = Math.max(y1, g.position[k + 1]);
  }
  return { x0, x1, y0, y1 };
}

test('dane w repo: cztery rodzaje z modelem, kontrakt (bez indeksu, części, ton, bez NaN), opis zgodny', () => {
  assert.deepEqual([...FIGHTER_MODEL_KINDS].sort(), ['bomber', 'fighter', 'interceptor', 'torpedo']);
  for (const kind of TN) {
    assert.ok(FIGHTER_GEOMETRY_KINDS.includes(kind), `${kind}: rodzaj rejestru brył`);
    const g = czytaj(kind);
    const o = OPIS[kind];
    assert.ok(o, `${kind}: wpis w modele.json`);
    assert.equal(g.position.length % 9, 0);
    assert.equal(g.normal.length, g.position.length);
    assert.equal(g.part.length, g.position.length / 3);
    assert.equal(g.tone.length, g.position.length / 3);
    assert.equal(g.triangles, o.trojkaty, `${kind}: trójkąty jak w opisie`);
    assert.ok(Math.abs(g.radius - o.promien) < 1e-3, `${kind}: promień ${g.radius} / ${o.promien}`);
    // budżet partii (do ~110 maszyn rodzaju w bitwie): najwyżej 3 % ponad budżet + stożki dysz (20 trójkątów na dyszę)
    assert.ok(g.triangles <= o.budzet * 1.03 + 20 * o.dyszeEksportu, `${kind}: ${g.triangles} trójkątów (budżet ${o.budzet})`);
    assert.ok(g.triangles >= 1500, `${kind}: ${g.triangles} trójkątów — za mało na model`);
    for (const v of g.position) assert.ok(Number.isFinite(v));
    for (const v of g.normal) assert.ok(Number.isFinite(v));
    for (const v of g.part) assert.ok(Number.isInteger(v) && v >= 0 && v <= P.COPPER, `${kind}: część ${v}`);
    for (const v of g.tone) assert.ok(v >= 0 && v <= 1, `${kind}: ton ${v}`);
    for (const p of [P.HULL, P.PANEL, P.DARK, P.ACCENT, P.NOZZLE, P.LAMP]) assert.ok(g.part.includes(p), `${kind}: część ${p}`);
    assert.ok(!g.part.includes(P.TURRET), `${kind}: bez części WIEŻYCZKA (wieżyczka modelu stała — oś obrotu poza (0, 0))`);
  }
});

test('dane w repo: osie (+X nos, dysze z tyłu), środek obrysu z góry w (0, 0), rozmiar na ekranie jak dawny sprite roli', () => {
  for (const kind of TN) {
    const g = czytaj(kind);
    const o = OPIS[kind];
    const b = pudlo(g);
    const L = b.x1 - b.x0, W = b.y1 - b.y0;
    assert.ok(Math.abs(b.x0 + b.x1) < 0.02 && Math.abs(b.y0 + b.y1) < 0.02, `${kind}: środek (${(b.x0 + b.x1) / 2}, ${(b.y0 + b.y1) / 2})`);
    assert.ok(Math.abs(L - o.wymiary.dlugosc) < 0.02 && Math.abs(W - o.wymiary.rozpietosc) < 0.02, `${kind}: wymiary`);
    // na ekranie: instancja skaluje promień encji / radius — największy wymiar = największy wymiar dawnego sprite'a roli
    const k = o.promienRoli / g.radius;
    const sMax = Math.max(...o.spriteRoli);
    assert.ok(Math.abs(Math.max(L, W) * k - sMax) / sMax < 0.01, `${kind}: ${(Math.max(L, W) * k).toFixed(1)} wobec sprite'a ${sMax}`);
    // żar dysz w tylnej części (rufa = −X), z tyłu wylotów
    let nx = 0, n = 0;
    for (let i = 0; i < g.part.length; i++) if (g.part[i] === P.NOZZLE) { nx += g.position[i * 3]; n++; }
    assert.ok(n > 0 && nx / n < b.x0 + 0.3 * L, `${kind}: dysze z tyłu (średnie x ${(nx / n).toFixed(1)}, rufa ${b.x0.toFixed(1)})`);
    // lampy nawigacyjne: czerwone na lewej burcie (+Y), zielone na prawej (−Y); czerwona na osi (|y| < 0,5) — lampa grzbietu
    let red = 0, green = 0, redBad = 0, greenBad = 0;
    for (let i = 0; i < g.part.length; i++) {
      if (g.part[i] !== P.LAMP) continue;
      const y = g.position[i * 3 + 1];
      if (g.tone[i] < 0.25) { red++; if (y < -0.5) redBad++; }
      if (g.tone[i] > 0.875) { green++; if (y >= 0) greenBad++; }
    }
    assert.ok(red > 0 && green > 0, `${kind}: lampy czerwone ${red}, zielone ${green}`);
    assert.equal(redBad + greenBad, 0, `${kind}: lampy po złej stronie`);
    assert.ok(Math.abs(FIGHTER_LAMP_TONE.white - 0.75) < 1e-9);
  }
});

test('dane w repo: normalne zgodne z obiegiem trójkątów (przód = na zewnątrz)', () => {
  for (const kind of FIGHTER_MODEL_KINDS) {
    const g = czytaj(kind);
    const p = g.position, nr = g.normal;
    let bad = 0;
    for (let t = 0; t < p.length; t += 9) {
      const ux = p[t + 3] - p[t], uy = p[t + 4] - p[t + 1], uz = p[t + 5] - p[t + 2];
      const vx = p[t + 6] - p[t], vy = p[t + 7] - p[t + 1], vz = p[t + 8] - p[t + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const sx = nr[t] + nr[t + 3] + nr[t + 6], sy = nr[t + 1] + nr[t + 4] + nr[t + 7], sz = nr[t + 2] + nr[t + 5] + nr[t + 8];
      if (nx * sx + ny * sy + nz * sz <= 0) bad++;
    }
    // odchudzenie zostawia pojedyncze ścięte trójkąty z normalną sąsiadów — najwyżej 1 %
    assert.ok(bad <= g.triangles * 0.01, `${kind}: ${bad} trójkątów z normalną pod obieg`);
  }
});

test('parser: zła magia, wersja i ucięty plik rzucają', () => {
  const ok = fs.readFileSync(path.join(DANE, 'fighter.bin'));
  const zla = Buffer.from(ok); zla.writeUInt32LE(0, 0);
  assert.throws(() => parseFighterModel(zla), /nie plik/);
  const wer = Buffer.from(ok); wer.writeUInt32LE(99, 4);
  assert.throws(() => parseFighterModel(wer), /wersja/);
  assert.throws(() => parseFighterModel(ok.subarray(0, ok.length >> 1)), /uszkodzony/);
});

test('A/B: ?mysliwceGlb=0 wyłącza modele', () => {
  assert.equal(fighterModelsEnabled(''), true);
  assert.equal(fighterModelsEnabled('?dev&renderWorker=1'), true);
  assert.equal(fighterModelsEnabled('?mysliwceGlb=0'), false);
  assert.equal(fighterModelsEnabled('?izo=0&mysliwceGlb=0&dev'), false);
  assert.equal(fighterModelsEnabled('?mysliwceGlb=1'), true);
});

test('wczytanie: błąd pliku = bryła zastępcza i ostrzeżenie; wyłączone — nic', async () => {
  resetFighterModels();
  const got = [];
  const warn = console.warn;
  const warns = [];
  console.warn = (m) => warns.push(String(m));
  try {
    const r = await loadFighterModels({
      fetchFn: async (url) => { if (/bomber\.bin/.test(url)) throw new Error('brak'); return fs.readFileSync(fileURLToPath(url)); },
      register: (kind, build) => { got.push([kind, build().triangles]); return true; }
    });
    assert.equal(r.files.filter((f) => f.ok).length, 5);
    assert.equal(fighterModelState('bomber'), 'failed');
    assert.equal(fighterModelState('fighter'), 'ready');
    assert.equal(fighterModelState('bomber-mars'), 'ready');
    assert.deepEqual(got.map((g) => g[0]).sort(), ['bomber-mars', 'fighter', 'fighter-mars', 'interceptor', 'torpedo']);
    assert.ok(warns.some((w) => /bomber/.test(w) && /zastępcza/.test(w)));
  } finally { console.warn = warn; }
  resetFighterModels();
  const off = await loadFighterModels({ enabled: false, fetchFn: async () => { throw new Error('nie pytać'); } });
  assert.equal(off.disabled, true);
  resetFighterModels();
});

function fakeCore() {
  return { scene: new THREE.Scene(), activeCam1: { x: 0, y: 0, zoom: 0.3 }, viewZoom: () => 0.3, isFreePerspectiveCamera: () => false };
}

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
function buildWGSL(mesh) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = mesh.material;
  b.scene = new THREE.Scene();
  b.camera = new THREE.PerspectiveCamera();
  b.context.material = mesh.material;
  b.build();
  return { vertex: b.vertexShader, fragment: b.fragmentShader };
}

function layout(mesh) {
  const g = mesh.geometry;
  return Object.keys(g.attributes).sort().map((n) => {
    const a = g.attributes[n];
    return `${n}:${a.itemSize}:${a.isInterleavedBufferAttribute ? `i${a.offset}/${a.data.stride}` : a.array.constructor.name}`;
  }).join(',');
}

test('partie z modelem na atrapie Core3D: modele zarejestrowane, ten sam materiał, układ atrybutów i WGSL co bryły zastępcze', async () => {
  // bryły zastępcze (przed rejestracją) — wzorzec układu i kodu
  const before = createFighters3D(fakeCore()).meshes();
  const wBefore = buildWGSL(before[3]);
  const triBefore = before.map((m) => m.geometry.attributes.position.count / 3);
  // ton obojętny brył zastępczych
  const ap = before[0].geometry.attributes.aPart;
  assert.equal(ap.itemSize, 2);
  for (let i = 1; i < ap.array.length; i += 2) assert.equal(ap.array[i], 0.5);
  resetFighterModels();
  const r = await loadFighterModels({ fetchFn: async (url) => fs.readFileSync(fileURLToPath(url)) });
  assert.ok(r.files.every((f) => f.ok));
  for (const kind of FIGHTER_MODEL_KINDS) {
    const i = FIGHTER_GEOMETRY_KINDS.indexOf(kind);
    assert.equal(buildFighterGeometryData(i).triangles, OPIS[kind].trojkaty, `${kind}: rejestr zwraca model`);
  }
  const mod = createFighters3D(fakeCore());
  const meshes = mod.meshes();
  // rodzaje ramki 0…7 (6, 7 — myśliwiec i bombowiec Marsa: z modelem mają własne partie), bomby, rakiety maszyn
  assert.equal(before.length, 8, 'bez modeli Marsa — bez ich partii');
  assert.equal(meshes.length, 10);
  const RODZAJ_PARTII = [0, 1, 2, 3, 4, 5, 8, 9, 6, 7].map((i) => FIGHTER_GEOMETRY_KINDS[i]);
  const mat = meshes[0].material;
  for (let k = 0; k < meshes.length; k++) {
    const m = meshes[k];
    assert.equal(m.material, mat, 'wspólny materiał');
    assert.equal(m.geometry.index, null, 'bez indeksu');
    assert.equal(layout(m), layout(before[0]), `${m.name}: ten sam układ atrybutów co bryła zastępcza`);
    const set = new Set();
    for (const a of Object.values(m.geometry.attributes)) set.add(a.isInterleavedBufferAttribute ? a.data : a);
    assert.ok(set.size <= 8, `${m.name}: ${set.size} buforów wierzchołków`);
  }
  // rodzaje z modelem mają trójkąty modelu, reszta (szturmowy, kanonierka, bomba) — bryły zastępcze bez zmian
  for (let k = 0; k < meshes.length; k++) {
    const kind = RODZAJ_PARTII[k];
    const tri = meshes[k].geometry.attributes.position.count / 3;
    if (FIGHTER_MODEL_KINDS.includes(kind) || kind.endsWith('-mars')) assert.equal(tri, OPIS[kind].trojkaty, kind);
    else assert.equal(tri, triBefore[k < 6 ? k : k - 2], `${kind}: bryła zastępcza`);
  }
  // ton z modelu dochodzi do atrybutu (nie same 0,5)
  const tones = new Set();
  const a3 = meshes[3].geometry.attributes.aPart.array;
  for (let i = 1; i < a3.length; i += 2) tones.add(Math.round(a3[i] * 100));
  assert.ok(tones.size > 4, `bombowiec: ${tones.size} tonów`);
  // WGSL: ten sam kod co przy bryłach zastępczych (jeden pipeline dla modeli i brył)
  const w = buildWGSL(meshes[3]);
  assert.equal(w.fragment, wBefore.fragment, 'ten sam WGSL fragmentu');
  assert.equal(w.vertex, wBefore.vertex, 'ten sam WGSL wierzchołków');
  assert.ok(/vFtTone/.test(w.fragment), 'ton płyt / barwa lampy z atrybutu (varying)');
  // rysunek: maszyna rodzaju z modelem skaluje się promieniem encji / promieniem modelu
  mod.warm = true;
  const frame = {
    count: 1, bombCount: 0, x: [100], y: [50], z: [300], yaw: [0], roll: [0], pitch: [0], thrust: [1], kind: [3], side: [1],
    paint: [0], turret: [0], cloak: [1], seed: [7], radius: [16]
  };
  mod.update(frame, { x: 0, y: 0, zoom: 1 }, null);
  const d = meshes[3].geometry.getAttribute('iPos').data.array;
  assert.ok(Math.abs(d[3] - 16 / OPIS.bomber.promien) < 1e-5, `skala ${d[3]}`);
  assert.equal(meshes[3].visible, true);
});

// Konwersja eksportu (tylko gdy eksport Blendera jest na dysku: ten folder albo folder główny repo).
const EKSPORT = [path.join(KORZEN, '.tmp', 'blender', 'male-maszyny-tn', 'eksport'), path.resolve(KORZEN, '..', '..', '.tmp', 'blender', 'male-maszyny-tn', 'eksport')]
  .find((d) => fs.existsSync(path.join(d, 'mysliwiec-a-tn', 'mysliwiec-a-tn.glb')));

test('konwersja eksportu: klapy luku zamknięte, układ kontraktu, wynik = plik w repo przy tym samym eksporcie', { skip: EKSPORT ? DLUGI.skip : 'brak eksportu Blendera na dysku' }, async () => {
  const { MASZYNY, konwertujMaszyne, trojkatyMaszyny, zapiszBin } = await import('../scripts/mysliwce-glb-gry.mjs');
  const { czytajGlb } = await import('../scripts/statki-glb-gry.mjs');
  // bombowiec A: klapy otwarte o 100° w pliku — po zamknięciu leżą w płaszczyźnie spodu luku
  const plikB = path.join(EKSPORT, 'bombowiec-a-tn', 'bombowiec-a-tn.glb');
  const rapB = JSON.parse(fs.readFileSync(path.join(EKSPORT, 'bombowiec-a-tn', 'raport.json'), 'utf8'));
  const sc = trojkatyMaszyny(czytajGlb(fs.readFileSync(plikB)));
  assert.deepEqual(sc.klapy.sort(), ['detal__klapa-L', 'detal__klapa-P']);
  assert.deepEqual(sc.nieznane, []);
  assert.ok(sc.pominiete.obiekty.some((n) => /naklejka/.test(n)) && sc.pominiete.obiekty.includes('detal__drobnica'));
  const luk = rapB.luk.pudlo;
  for (const n of sc.klapy) {
    const t = sc.obiekty.get(n).tri;
    let zMin = Infinity, yMin = Infinity, yMax = -Infinity;
    for (let i = 0; i < t.length; i += 3) { zMin = Math.min(zMin, t[i + 2]); yMin = Math.min(yMin, t[i + 1]); yMax = Math.max(yMax, t[i + 1]); }
    assert.ok(zMin > luk.min[2] - 0.6, `${n}: zamknięta (z min ${zMin.toFixed(2)}, spód luku ${luk.min[2]})`);
    assert.ok(yMin > luk.min[1] - 0.6 && yMax < luk.max[1] + 0.6, `${n}: w obrysie luku (y ${yMin.toFixed(2)}…${yMax.toFixed(2)})`);
  }
  // wieżyczka w układzie kontraktu (+Z góra): środek z raportu (Blender = kontrakt)
  const wz = sc.obiekty.get('detal__wieza').tri;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < wz.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], wz[i + k]); hi[k] = Math.max(hi[k], wz[i + k]); }
  const sr = rapB.wiezyczka.srodek;
  assert.ok(sr.every((v, k) => v >= lo[k] - 0.05 && v <= hi[k] + 0.05), `wieżyczka wokół środka z raportu (${lo} … ${hi})`);
  assert.ok(Math.abs(lo[2] - sr[2]) < 0.1 && hi[2] > sr[2] + 2, 'wieżyczka na grzbiecie (+Z góra)');
  // myśliwiec A: konwersja = plik w repo, gdy eksport się nie zmienił od konwersji
  const m = MASZYNY.find((q) => q.rodzaj === 'fighter');
  const plikA = path.join(EKSPORT, m.zrodlo, `${m.zrodlo}.glb`);
  const rapA = JSON.parse(fs.readFileSync(path.join(EKSPORT, m.zrodlo, 'raport.json'), 'utf8'));
  const { dane, raport } = await konwertujMaszyne(fs.readFileSync(plikA), { ...m, dysze: rapA.dysze });
  assert.ok(raport.trojkaty <= m.budzet * 1.03 + 20 * rapA.dysze.length);
  if (fs.statSync(plikA).mtime.toISOString() === OPIS.fighter.zrodloZmiana) {
    assert.ok(zapiszBin(dane).equals(fs.readFileSync(path.join(DANE, 'fighter.bin'))), 'konwersja powtarzalna — plik w repo z tego eksportu');
  }
});
