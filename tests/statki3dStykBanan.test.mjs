// Demo statków 3D: wariant styku „banan” (dema/statki-3d/fizyka/styk.js) — zgniot szybki z polami `plus`
// (pomiar .tmp/statki-3d/banan/). Bez pomiaru czasu ściany.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = globalThis.window || {};
const STYK = await import('../dema/statki-3d/fizyka/styk.js');
const { utworzCialoOkretu } = await import('../dema/statki-3d/fizyka/cialo.js');
const { HullBodies } = await import('../src/game/hullBodies.js');

/** Migawka liczbowych i logicznych pól konfiguracji silnika. */
function migawka() {
  const cfg = HullBodies.engine.config, o = {};
  for (const k of Object.keys(cfg)) if (typeof cfg[k] === 'number' || typeof cfg[k] === 'boolean') o[k] = cfg[k];
  return o;
}

test('banan: wariant istnieje, jest czwarty w kolejności i ma pola zgniotu szybkiego', () => {
  const w = STYK.WARIANTY_STYKU.banan;
  assert.ok(w, 'wariant banan');
  // piąty — „bez odbicia” (2026-12-03, `tests/statki3dOdlamki.test.mjs`)
  assert.deepEqual([...STYK.KOLEJNOSC_STYKU], ['gra', 'miekki', 'taran', 'banan', 'bezOdbicia']);
  assert.ok(w.zgniotSzybki.prog > 0 && w.zgniotSzybki.crushStrength > 0);
  for (const k of ['globalBreakMul', 'plasticFatigue', 'plasticRate', 'mountMinSupportRatio', 'activeMotionThreshold', 'activeSettleFrames']) {
    assert.ok(k in w.zgniotSzybki.plus, `plus.${k}`);
  }
  assert.equal(w.zgniotSzybki.plus.plasticFatigue, 0);
});

test('banan: szybkie zbliżanie ustawia pola plus, wolne wraca do bazy, przełączenie na grę przywraca konfigurację', () => {
  HullBodies.init();
  STYK.ustawStyk('gra');
  const baza = migawka();
  const A = utworzCialoOkretu({ x: 0, y: 0, kat: 0 });
  const B = utworzCialoOkretu({ x: 2000, y: 0, kat: 0 });
  try {
    assert.equal(STYK.ustawStyk('banan'), 'banan');
    assert.deepEqual(migawka(), baza, 'sam wybór wariantu (bez szybkiego zbliżania) = nastawy gry');
    const z = STYK.WARIANTY_STYKU.banan.zgniotSzybki;
    const cfg = HullBodies.engine.config;

    // szybkie zbliżanie: A jedzie ku B (świat gry: x jak w demie)
    A.okret.vx = z.prog + 300;
    assert.ok(STYK.zblizanie(A, B) > z.prog);
    assert.equal(STYK.zgniotSzybki(A, B), true);
    assert.equal(cfg.crushStrength, z.crushStrength);
    for (const [k, v] of Object.entries(z.plus)) assert.equal(cfg[k], v, `szybko: ${k}`);

    // wolne zbliżanie: wszystko wraca do bazy
    A.okret.vx = z.prog * 0.5;
    assert.equal(STYK.zgniotSzybki(A, B), false);
    assert.deepEqual(migawka(), baza, 'wolno = nastawy gry');

    // znów szybko, potem przełączenie wariantu — bez śladu pól banana
    A.okret.vx = z.prog + 300;
    STYK.zgniotSzybki(A, B);
    assert.equal(STYK.ustawStyk('taran'), 'taran');
    for (const k of Object.keys(z.plus)) if (!(k in STYK.WARIANTY_STYKU.taran.silnik)) assert.equal(cfg[k], baza[k], `taran: ${k} z bazy`);
    assert.equal(STYK.ustawStyk('gra'), 'gra');
    assert.deepEqual(migawka(), baza, 'banan → taran → gra = nastawy gry');

    // banan → gra wprost po szybkim zbliżaniu
    STYK.ustawStyk('banan');
    STYK.zgniotSzybki(A, B);
    STYK.ustawStyk('gra');
    assert.deepEqual(migawka(), baza, 'banan (szybko) → gra = nastawy gry');
    assert.equal(STYK.zgniotSzybki(A, B), false, 'wariant gra nie ma zgniotu szybkiego');
  } finally {
    STYK.ustawStyk('gra');
    A.zwolnij(); B.zwolnij();
  }
});

test('banan: nastawy gry zawierają wszystkie pola nadpisywane przez banana', () => {
  const gra = STYK.nastawyGry();
  const z = STYK.WARIANTY_STYKU.banan.zgniotSzybki;
  for (const k of ['crushStrength', ...Object.keys(z.plus)]) assert.ok(k in gra, `nastawyGry.${k}`);
});
