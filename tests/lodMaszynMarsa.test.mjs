// Maszyny Marsa (reguła `mysliwce-gra`, „Maszyny Marsa”): pliki trzech poziomów (`scripts/mysliwce-mars-gry.mjs`), budżet
// wobec maszyn TN, wspólny promień i środek poziomów, malowanie Marsa, przełączanie LOD maszyn (auto z histerezą, wymuszenie),
// flaga MARS w migawce rdzenia (gracz na supercapitalu Marsa i okręt Marsa z AI).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three/webgpu';
import { parseFighterModel, FIGHTER_LAMP_TONE } from '../src/3d/fighters/fighterModels.js';
import { FIGHTER_PART as P, registerFighterGeometry } from '../src/3d/fighters/fighters.tsl.js';
import { createFighters3D, FIGHTER_FRAME_KIND_MARS } from '../src/3d/fighters/fighters3D.js';
import { poziomDetalu, LOD_MASZYN } from '../src/3d/okretySzkielet/lod.js';
import { okretMarsa, FLAGI_MASZYNY, POLA_MASZYNY, zbierzMysliwce } from '../src/okrety-szkielet/mysliwce/mysliwce.js';
import { saDaneOkretow, daneModelu } from './helpers/aiScena.mjs';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const plik = (k, l) => fs.readFileSync(l ? path.join(KORZEN, 'assets', 'lod3d', `${k}-lod${l}.bin`) : path.join(KORZEN, 'assets', 'fighters3d', `${k}.bin`));
const poziomy = (k) => [0, 1, 2].map((l) => parseFighterModel(plik(k, l)));
const OPIS = JSON.parse(fs.readFileSync(path.join(KORZEN, 'assets', 'fighters3d', 'modele.json'), 'utf8'));
/** Rola Marsa → maszyny TN tej roli (budżet: najwyżej 2× najcięższej z nich na każdym poziomie). */
const ROLE = { 'fighter-mars': ['fighter', 'interceptor'], 'bomber-mars': ['bomber', 'torpedo'] };

function pudlo(g) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let k = 0; k < g.position.length; k += 3) {
    if (g.part[k / 3] === P.NOZZLE) continue;
    x0 = Math.min(x0, g.position[k]); x1 = Math.max(x1, g.position[k]);
    y0 = Math.min(y0, g.position[k + 1]); y1 = Math.max(y1, g.position[k + 1]);
  }
  return { x0, x1, y0, y1, L: x1 - x0, W: y1 - y0 };
}

test('pliki trzech poziomów: trójkąty maleją, budżet ≤ 2× maszyn TN tej roli, opis zgodny', () => {
  for (const [k, tn] of Object.entries(ROLE)) {
    const g = poziomy(k);
    assert.ok(g[0].triangles > g[1].triangles && g[1].triangles > g[2].triangles, `${k}: ${g.map((q) => q.triangles)}`);
    for (let l = 0; l < 3; l++) {
      const maksTn = Math.max(...tn.map((t) => parseFighterModel(plik(t, l)).triangles));
      assert.ok(g[l].triangles <= 2 * maksTn, `${k} LOD ${l}: ${g[l].triangles} > 2 × ${maksTn}`);
    }
    // skok między poziomami nie większy niż ~4× (bez „90 tys. → 5 tys.”)
    assert.ok(g[0].triangles / g[1].triangles < 4 && g[1].triangles / g[2].triangles < 4, `${k}: skoki ${g.map((q) => q.triangles)}`);
    assert.deepEqual(OPIS[k].poziomy, g.map((q) => q.triangles), `${k}: modele.json`);
    assert.equal(OPIS[k].trojkaty, g[0].triangles);
  }
});

test('poziomy bez przeskoku: ten sam promień, środek obrysu w (0, 0), wymiary jak LOD 0, dysze z tyłu', () => {
  for (const k of Object.keys(ROLE)) {
    const g = poziomy(k), b0 = pudlo(g[0]);
    for (let l = 0; l < 3; l++) {
      const b = pudlo(g[l]);
      assert.equal(g[l].radius, g[0].radius, `${k} LOD ${l}: promień`);
      assert.ok(Math.abs(b.x0 + b.x1) < 0.05 && Math.abs(b.y0 + b.y1) < 0.05, `${k} LOD ${l}: środek (${(b.x0 + b.x1) / 2}, ${(b.y0 + b.y1) / 2})`);
      assert.ok(Math.abs(b.L - b0.L) / b0.L < 0.02 && Math.abs(b.W - b0.W) / b0.W < 0.02, `${k} LOD ${l}: ${b.L} × ${b.W} wobec ${b0.L} × ${b0.W}`);
      let nx = 0, n = 0;
      for (let i = 0; i < g[l].part.length; i++) if (g[l].part[i] === P.NOZZLE) { nx += g[l].position[i * 3]; n++; }
      assert.ok(n > 0 && nx / n < b.x0 + 0.15 * b.L, `${k} LOD ${l}: dysze z tyłu`);
    }
    // na ekranie: największy wymiar × promień roli / promień modelu = największy wymiar dawnego sprite'a roli
    const o = OPIS[k];
    assert.ok(Math.abs(Math.max(b0.L, b0.W) * o.promienRoli / g[0].radius - Math.max(...o.spriteRoli)) < 0.5);
  }
});

test('malowanie Marsa: części Marsa (bez lakieru TN i akcentu strony — piraci go nie przemalowują), lampy, bez NaN', () => {
  for (const k of Object.keys(ROLE)) {
    for (const [l, g] of poziomy(k).entries()) {
      const czesci = new Set(g.part);
      for (const c of [P.MARS_SZARY, P.MARS_CZERWIEN, P.NOZZLE, P.GLASS]) assert.ok(czesci.has(c), `${k} LOD ${l}: część ${c}`);
      for (const c of [P.HULL, P.PANEL, P.ACCENT, P.TURRET]) assert.ok(!czesci.has(c), `${k} LOD ${l}: bez części ${c}`);
      for (const v of g.part) assert.ok(Number.isInteger(v) && v >= 0 && v <= P.MARS_CZERWIEN);
      for (const v of g.position) assert.ok(Number.isFinite(v));
      for (const v of g.tone) assert.ok(v >= 0 && v <= 1);
    }
    // pełny model gry niesie lampy modelu (czerwone LED-y, błękitne `lod`, białe)
    const g0 = poziomy(k)[0];
    let lampy = 0;
    for (let i = 0; i < g0.part.length; i++) if (g0.part[i] === P.LAMP) lampy++;
    assert.ok(lampy > 0, `${k}: lampy w LOD 0`);
  }
  assert.ok(FIGHTER_LAMP_TONE.blue > 0.25 && FIGHTER_LAMP_TONE.blue < 0.4, 'ton lampy błękitnej w paśmie shadera');
});

test('przełączanie: auto z histerezą (54 / 20 px ± 12%), wymuszenie poziomu, rodzaj Marsa rysuje swoje partie LOD', () => {
  // oddalanie: 0 → 1 poniżej 54 · 0,88, 1 → 2 poniżej 20 · 0,88; przybliżanie: 2 → 1 od 20 · 1,12, 1 → 0 od 54 · 1,12
  let l = -1;
  const seria = [];
  for (const px of [80, 50, 46, 30, 18, 17, 21, 23, 55, 61, 80]) { l = poziomDetalu(px, l, LOD_MASZYN); seria.push(l); }
  assert.deepEqual(seria, [0, 0, 1, 1, 1, 2, 2, 1, 1, 0, 0]);
  const core = { scene: new THREE.Scene(), activeCam1: { x: 0, y: 0, zoom: 1 }, viewZoom: () => 1, isFreePerspectiveCamera: () => true };
  const g = Object.fromEntries(Object.keys(ROLE).map((k) => [k, poziomy(k)]));
  const mod = createFighters3D(core);
  for (const k of Object.keys(ROLE)) {
    registerFighterGeometry(k, () => g[k][0]);           // jak loadFighterModels: LOD 0 z assets/fighters3d
    for (const lv of [1, 2]) mod.addLod(k, lv, g[k][lv]);
  }
  mod.warm = true;
  const meshes = mod.meshes();
  const frame = {
    count: 3, bombCount: 0, missileCount: 0, x: [0, 50, 100], y: [0, 0, 0], z: [0, 0, 0], yaw: [0, 0, 0], roll: [0, 0, 0],
    pitch: [0, 0, 0], thrust: [1, 1, 1], kind: [FIGHTER_FRAME_KIND_MARS.fighter, FIGHTER_FRAME_KIND_MARS.fighter, FIGHTER_FRAME_KIND_MARS.bomber],
    side: [1, 1, 0], paint: [0, 0, 1], turret: [0, 0, 0], cloak: [1, 1, 1], seed: [1, 2, 3], radius: [12, 12, 16]
  };
  mod.update(frame, { x: 0, y: 0, zoom: 1 }, null, Int8Array.of(0, 2, 1));
  assert.deepEqual([...mod.stats.lod], [1, 1, 1]);
  const widoczne = meshes.filter((m) => m.visible).map((m) => m.name).sort();
  assert.deepEqual(widoczne, ['Mysliwce:rodzaj6', 'Mysliwce:rodzaj6:lod2', 'Mysliwce:rodzaj7:lod1']);
  // trójkąty partii = pliki; ten sam materiał
  const tri = (n) => meshes.find((m) => m.name === n).geometry.attributes.position.count / 3;
  assert.equal(tri('Mysliwce:rodzaj6'), g['fighter-mars'][0].triangles);
  assert.equal(tri('Mysliwce:rodzaj6:lod2'), g['fighter-mars'][2].triangles);
  assert.equal(tri('Mysliwce:rodzaj7:lod1'), g['bomber-mars'][1].triangles);
  assert.ok(meshes.every((m) => m.material === meshes[0].material));
  // skala = promień roli / promień modelu, ten sam na każdym poziomie
  const s6 = meshes.find((m) => m.name === 'Mysliwce:rodzaj6:lod2').geometry.getAttribute('iPos').data.array[3];
  assert.ok(Math.abs(s6 - 12 / g['fighter-mars'][0].radius) < 1e-6);
  // wymuszenie (lodFloty = 2): wszystkie na LOD 2
  mod.update(frame, { x: 0, y: 0, zoom: 1 }, null, Int8Array.of(2, 2, 2));
  assert.deepEqual([...mod.stats.lod], [0, 0, 3]);
});

test('okręt Marsa po kluczu modelu', () => {
  for (const k of ['supercapital-mars', 'pancernik-mars', 'niszczyciel-mars', 'fregata-mars']) assert.equal(okretMarsa(k), true, k);
  for (const k of ['atlas', 'bellator', 'iron-skull', 'mars', '', null, undefined]) assert.equal(okretMarsa(k), false, String(k));
});

const BEZ = saDaneOkretow && fs.existsSync(path.join(KORZEN, 'assets', 'statki-szkielet', 'supercapital-mars')) ? {} : { skip: 'brak danych okrętów' };
async function scena(gracz, inne) {
  const { ScenaSzkieletu } = await import('../src/okrety-szkielet/scena.js');
  const modele = {};
  for (const k of new Set([gracz, ...inne])) modele[k] = await daneModelu(k);
  return new ScenaSzkieletu(modele, { gracz, kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' });
}
const kroki = (sc, s) => { for (let k = 0, n = Math.round(s * 60); k < n; k++) sc.krok(); };
const flagi = (sc) => { const p = zbierzMysliwce(sc), out = []; for (let i = 0; i < p.n; i++) out.push(p.dane[i * POLA_MASZYNY + 13]); return out; };

test('migawka: maszyny gracza na supercapitalu Marsa mają flagę MARS, maszyny Atlasa nie', BEZ, async () => {
  const sc = await scena('supercapital-mars', []);
  assert.equal(sc.mysliwce.rozkaz('z'), 1);
  kroki(sc, 3);
  const f = flagi(sc);
  assert.ok(f.length > 0, 'maszyny w locie');
  assert.ok(f.every((x) => (x & FLAGI_MASZYNY.MARS) && (x & FLAGI_MASZYNY.GRACZ)), `flagi ${[...new Set(f)]}`);
  const at = await scena('atlas', []);
  at.mysliwce.rozkaz('z');
  kroki(at, 3);
  const fa = flagi(at);
  assert.ok(fa.length > 0 && fa.every((x) => !(x & FLAGI_MASZYNY.MARS)));
});

test('migawka: okręt Marsa z AI (piraci) wypuszcza maszyny z flagą MARS', BEZ, async () => {
  const sc = await scena('atlas', ['supercapital-mars']);
  sc.mysliwce.rozkaz('wrogNosiciele', true);              // F2 „Wróg wypuszcza myśliwce”
  const p = sc.gracz.model.ramaM.o, yaw = sc.gracz.kurs();
  sc.dodajOkret('supercapital-mars', { x: p[0] + Math.cos(yaw) * 8000, y: p[1] + Math.sin(yaw) * 8000, z: p[2], kurs: yaw + Math.PI, strona: 'piraci', ai: true, dzialajacy: true });
  let wrogie = [];
  for (let s = 0; s < 12 && !wrogie.length; s++) {
    kroki(sc, 1);
    wrogie = flagi(sc).filter((x) => !(x & FLAGI_MASZYNY.GRACZ));
  }
  assert.ok(wrogie.length > 0, 'okręt Marsa wypuścił maszyny');
  assert.ok(wrogie.every((x) => (x & FLAGI_MASZYNY.MARS) && (x & FLAGI_MASZYNY.PIRAT)), `flagi ${[...new Set(wrogie)]}`);
});
