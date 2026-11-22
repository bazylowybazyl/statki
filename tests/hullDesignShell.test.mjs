// Pancerz z obrysu (pole projektu `shell`, src/game/hullDesign/hullDesignShell.js): normalizacja i strażnik, jedna
// ciągła płyta w sylwetce, lustro, otwarcia (rów osi, wnęki przy przyłączach paliwa), rytmy A / B / C, determinizm,
// sieć systemów i rama bez zmian, flota TN bez skorupy. Bez zegara ściennego.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hullDesignPreset, HD_PRESET_KEYS } from '../src/game/hullDesign/hullDesignPresets.js';
import { expandHullDesign, normalizeHullDesign, hullDesignLookKey } from '../src/game/hullDesign/hullDesignSchema.js';
import { buildHullField, hullFrameIntegrity, sampleHullField } from '../src/game/hullDesign/hullDesignGeometry.js';
import { pipeNetworkCheck } from '../src/game/hullDesign/hullDesignPipes.js';
import { isPlayerBuildable } from '../src/game/hullDesign/hullDesignBuildable.js';
import { axisTrench, normalizeHullShell, HD_SHELL_RHYTHM_KEYS, HD_SHELL_LIMITS } from '../src/game/hullDesign/hullDesignShell.js';

const SMALL = { rim: 26, bandStep: 22, inset: { lo: 38, hi: 130, step: 230, cut: 10, axis: 10, ch: 12, minW: 24 } };
const withShell = (key, shell) => ({ ...hullDesignPreset(key), shell, panels: 0 });

function insideLoops(loops, x, y) {
  let k = false;
  for (const l of loops) for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
    const [xi, yi] = l[i], [xj, yj] = l[j];
    if ((yi > y) !== (yj > y) && x < xi + (y - yi) * (xj - xi) / (yj - yi)) k = !k;
  }
  return k;
}
const shellPlates = (ex) => ex.shapes.filter((s) => s.blockSet === 'shell');
const frameLoops = (ex) => ex.shapes.filter((s) => s.blockSet === 'frame').flatMap((s) => [s.pts, ...(s.holes || [])]);

test('normalizacja: brak / false / on:false → null, rytm z listy, zakresy obcięte; strażnik odrzuca surowe spoza zakresu', () => {
  assert.equal(normalizeHullShell(undefined), null);
  assert.equal(normalizeHullShell(false), null);
  assert.equal(normalizeHullShell({ on: false, rhythm: 'pasy' }), null);
  assert.equal(normalizeHullDesign({}).shell, null);
  for (const k of HD_SHELL_RHYTHM_KEYS) assert.equal(normalizeHullShell({ rhythm: k }).rhythm, k);
  assert.equal(normalizeHullShell({ rhythm: 'xx' }).rhythm, 'wzor');
  const n = normalizeHullShell({ rhythm: 'pasy', rim: 9999, bands: 99 });
  assert.deepEqual([n.rim, n.bands], [HD_SHELL_LIMITS.rim[1], HD_SHELL_LIMITS.bands[1]]);
  assert.equal(normalizeHullShell({ rhythm: 'wzor', inset: null }).inset, null);
  const ok = isPlayerBuildable(withShell('bellator', { rhythm: 'zebra', ...SMALL }));
  assert.ok(!ok.violations.some((v) => v.where === 'shell'), ok.violations.map((v) => v.text).join('; '));
  const bad = isPlayerBuildable(withShell('bellator', { rhythm: 'xx', rim: 9999 }));
  assert.equal(bad.violations.filter((v) => v.where === 'shell').length, 2);
  // pole zmienia kształt: jest w kluczu wyglądu (ścieżka wyglądu nie może go pominąć)
  assert.notEqual(hullDesignLookKey(normalizeHullDesign(withShell('bellator', { rhythm: 'wzor' }))),
    hullDesignLookKey(normalizeHullDesign(withShell('bellator', { rhythm: 'pasy' }))));
});

// skorupa w presetach: drednot (2026-11-14) i Bellator (2026-11-22, docs/AUDYT-bellator-pancerz.md); reszta floty TN —
// płyty z klocków (przeróbka okręt po okręcie, z planszą sprite / przed / po)
const SHELL_PRESETS = new Set(['dreadnought', 'bellator']);   // obie z `clip`
test('skorupa tylko w drednocie i Bellatorze (reszta floty TN — płyty z klocków)', () => {
  for (const k of HD_PRESET_KEYS) {
    const d = normalizeHullDesign(hullDesignPreset(k));
    assert.equal(!!d.shell, SHELL_PRESETS.has(k), k);
  }
});

test('clip: rytm skorupy przerwany nadbudówkami i gniazdem mostka (Bellator, drednot); modCh tylko w wyglądzie', () => {
  const on = hullDesignPreset('bellator');
  const off = { ...hullDesignPreset('bellator'), shell: { rhythm: 'wzor' } };
  const exOn = expandHullDesign(on), exOff = expandHullDesign(off);
  const tops = exOn.shapes.filter((s) => s.op === 'add' && s.level >= 2 && s.pts);
  const inTop = (x, y) => tops.some((s) => insideLoops([s.pts, ...(s.holes || [])], x, y));
  // w głąb nadbudówki (≥ 0,5 j. od krawędzi) — brzeg przyciętego wpustu leży na krawędzi i się nie liczy
  const deepTop = (x, y) => [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].every(([dx, dy]) => inTop(x + dx, y + dy));
  const linesIn = (ex) => ex.grooves.filter((g) => g.shell)
    .reduce((n, g) => n + g.pts.slice(1).filter((p, i) => deepTop((p[0] + g.pts[i][0]) / 2, (p[1] + g.pts[i][1]) / 2)).length, 0);
  assert.ok(linesIn(exOff) > 0, 'bez clip rytm biegnie pod nadbudówkami (inaczej test nic nie sprawdza)');
  assert.equal(linesIn(exOn), 0, 'z clip żaden odcinek rytmu nie leży na nadbudówce');
  // wpust przecięty nadbudówką zostaje zamkniętą pętlą z wypełnieniem (płyta w płycie na odsłoniętej skorupie)
  const fills = exOn.grooves.filter((g) => Number.isFinite(g.fill));
  assert.ok(fills.length > 0);
  for (const g of fills) assert.deepEqual(g.pts[0], g.pts[g.pts.length - 1]);
  // przycięty wpust zachowuje całą powierzchnię poza nadbudówkami (obieg pętli rytmu bywa ujemny — różnica wielokątów
  // z odwrotnym obiegiem gubiła wpusty)
  const insets = (ex) => ex.grooves.filter((g) => g.shell === 'inset' && !g.mirrorOf).map((g) => [g.pts]);
  const before = insets(exOff), after = insets(exOn);
  let miss = 0, n = 0;
  for (let x = -300; x <= 310; x += 4) for (let y = -190; y <= 0; y += 4) {
    if (!before.some((L) => insideLoops(L, x, y)) || inTop(x, y)) continue;
    n++;
    if (!after.some((L) => insideLoops(L, x, y))) miss++;
  }
  assert.ok(n > 50 && miss <= n * 0.03, `wpusty poza nadbudówkami zgubione: ${miss} / ${n} próbek`);
  // modCh: wygląd kompozytora — nie zmienia klucza kształtu, brak pola = brak w projekcie
  assert.equal(normalizeHullDesign(hullDesignPreset('colossus')).modCh, undefined);
  assert.equal(hullDesignLookKey(normalizeHullDesign(on)), hullDesignLookKey(normalizeHullDesign({ ...on, modCh: 0 })));
});

test('skorupa: jedna płyta w sylwetce, rowki z burty y ≤ 0 z kopią lustra, deterministyczna, każdy rytm z rowkami', () => {
  for (const rh of HD_SHELL_RHYTHM_KEYS) {
    const a = expandHullDesign(withShell('colossus', { rhythm: rh, ...SMALL }));
    const b = expandHullDesign(structuredClone(withShell('colossus', { rhythm: rh, ...SMALL })));
    assert.deepEqual(a.grooves, b.grooves, rh);
    assert.deepEqual(shellPlates(a), shellPlates(b), rh);
    assert.equal(shellPlates(a).length, 1, `${rh}: jedna ciągła płyta`);
    const own = a.grooves.filter((g) => !g.mirrorOf);
    assert.ok(own.length > 0, `${rh}: brak rowków`);
    const sil = frameLoops(a);
    for (const g of own) for (const [x, y] of g.pts) {
      assert.ok(y <= 1e-9, `${rh}: rowek na drugiej burcie (${x}, ${y})`);
      assert.ok(insideLoops(sil, x, Math.min(y, -1e-3)), `${rh}: rowek poza sylwetką (${x}, ${y})`);
    }
    // każdy rowek poza osią ma kopię lustra
    for (const g of own) if (g.pts.some(([, y]) => Math.abs(y) > 0.5)) assert.ok(a.grooves.some((q) => q.mirrorOf && q.pts[0][1] === -g.pts[0][1] && q.pts[0][0] === g.pts[0][0]));
  }
});

test('otwarcia: rów osi (klocki-wycięcia) to otwór w płycie, nadbudówki w rowie zostają, rowki obchodzą rów', () => {
  const d = withShell('dreadnought', { rhythm: 'pasy' });
  const ex = expandHullDesign(d);
  const plates = shellPlates(ex);
  assert.equal(plates.length, 1);
  assert.ok(plates[0].holes?.length >= 1, 'rów = otwór');
  const hole = plates[0].holes;
  assert.ok(insideLoops(hole, -600, 0) && !insideLoops(hole, 3200, 0));
  for (const g of ex.grooves) for (const [x, y] of g.pts) assert.ok(!insideLoops(hole, x, y - Math.sign(y || 1) * 1e-3), `rowek w rowie (${x}, ${y})`);
  // wycięcia poziomu 1 przy skorupie nie są bryłami cięcia pól (nadbudówki w rowie — kręgosłup — zostają)
  assert.ok(!ex.shapes.some((s) => s.op === 'cut' && s.level === 1));
  const f = buildHullField(d, { pipes: false, board: false });
  assert.ok(sampleHullField(f, 2, -800, 0) < 0, 'pokład-klin (poziom 2) w rowie');
  assert.ok(sampleHullField(f, 1, -600, 380) > 0, 'dno rowu bez pancerza');
  assert.ok(sampleHullField(f, 1, 1200, -500) < 0, 'pancerz obok rowu');
  axisTrench([[0, 0], [100, 40]]).forEach((b) => assert.ok(b.op === 'cut' && b.level === 1 && b.y === 0));
});

test('wariant ze skorupą: rama i pole bez zmian, sieć bez błędów (wnęki przy przyłączach paliwa), pancerz do burty', () => {
  const d0 = hullDesignPreset('bellator');
  const f0 = buildHullField(d0, { board: false });
  const f = buildHullField(withShell('bellator', { rhythm: 'wzor', ...SMALL }), { board: false });
  assert.equal(hullFrameIntegrity(f).pieces.length, 1);
  assert.ok(Math.abs(f.area - f0.area) / f0.area < 1e-3, `pole sylwetki ${f0.area} → ${f.area}`);
  assert.ok(sampleHullField(f, 1, 0, -20) < 0);
  const chk = pipeNetworkCheck(f.pipeNet, f);
  assert.equal(chk.freeEnds, 0);
  assert.equal(chk.outside, 0);
  assert.deepEqual(chk.unpowered, []);
  assert.deepEqual(chk.unfueled, []);
  assert.deepEqual(chk.fuelHidden, []);
});

test('wpusty: wnętrze pętli wpustu ma kod tonu w polu rowków (1–2), poza wpustem 0; pakiet niesie ten sam kanał', async () => {
  const { grooveField } = await import('../src/game/hullDesign/hullDesignGeometry.js');
  const { packHullGrooveTexture } = await import('../src/game/hullDesign/hullDesignBuild.js');
  const { toHalfBits } = await import('../src/game/hullDesign/hullDesignHalf.js');
  const ex = expandHullDesign(withShell('colossus', { rhythm: 'wzor', ...SMALL }));
  const ins = ex.grooves.filter((g) => Number.isFinite(g.fill));
  assert.ok(ins.length >= 2 && ins.every((g) => g.fill >= -1 && g.fill <= 1));
  assert.ok(new Set(ins.map((g) => g.fill)).size >= 2, 'wpusty w różnych tonach');
  const grid = { x0: -800, y0: -340, w: 400, h: 170, res: 0.25 };
  const f = grooveField(ex.grooves, grid, 12);
  assert.ok(f.inset, 'kanał wpustów');
  let inside = 0;
  for (const v of f.inset) if (v > 0) { inside++; assert.ok(v >= 1 && v <= 2); }
  assert.ok(inside > 100);
  // środek pierwszego wpustu ma kod jego tonu
  const g0 = ins[0];
  const cx = g0.pts.reduce((s, p) => s + p[0], 0) / g0.pts.length, cy = g0.pts.reduce((s, p) => s + p[1], 0) / g0.pts.length;
  const i = Math.floor((cx - grid.x0) * grid.res), j = Math.floor((cy - grid.y0) * grid.res);
  assert.equal(f.inset[j * grid.w + i], Math.fround(1.5 + 0.5 * g0.fill));
  const gr = packHullGrooveTexture(f, 12, grid.w * grid.h);
  assert.equal(gr[(j * grid.w + i) * 4 + 2], toHalfBits(1.5 + 0.5 * g0.fill));
  // projekt bez skorupy: brak kanału
  assert.equal(grooveField(expandHullDesign(hullDesignPreset('colossus')).grooves, grid, 12).inset, undefined);
});
