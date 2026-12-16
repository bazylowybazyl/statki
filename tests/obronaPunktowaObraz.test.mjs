// Nowa gra — obrona punktowa po stronie obrazu i strony: przełączniki F2 („Obrona punktowa”, „Wygląd CIWS”) mają poprawne
// opcje i domyślne zgodne z rdzeniem i recepturą; odmiany wyglądu CIWS zmieniają konfigurację pocisku W MIEJSCU (ten sam
// obiekt, który WeaponFx trzyma w pamięci po rodzinie i rozmiarze — zmiana bez nowego pipeline'u), barwa ciepła (nie zielona),
// HDR > 1 (bloom); tabela efektów wskazuje recepturę `ciws`; DEMA bez przełącznika mają dawny wygląd bit w bit.
import test from 'node:test';
import assert from 'node:assert/strict';

test('przełączniki PD: opcje = tryby rdzenia, domyślne; wygląd CIWS = odmiany receptury', async () => {
  const { PRZELACZNIK_OBRONY_PUNKTOWEJ, PRZELACZNIK_WYGLADU_CIWS } = await import('../src/gra/walka/przelaczniki.js');
  const { TRYB_PD } = await import('../src/okrety-szkielet/walka/obronaPunktowa.js');
  const { WYGLAD_CIWS, WYGLAD_CIWS_DOMYSLNY } = await import('../src/3d/weapons/recipes.js');
  assert.deepEqual(PRZELACZNIK_OBRONY_PUNKTOWEJ.opcje.map((o) => o.wartosc).sort(), Object.values(TRYB_PD).sort());
  assert.equal(PRZELACZNIK_OBRONY_PUNKTOWEJ.domyslna, TRYB_PD.WSZYSCY);
  assert.equal(PRZELACZNIK_OBRONY_PUNKTOWEJ.tryb, 'naZywo');
  assert.deepEqual(PRZELACZNIK_WYGLADU_CIWS.opcje.map((o) => o.wartosc).sort(), Object.keys(WYGLAD_CIWS).sort());
  assert.equal(PRZELACZNIK_WYGLADU_CIWS.domyslna, WYGLAD_CIWS_DOMYSLNY);
  assert.equal(PRZELACZNIK_WYGLADU_CIWS.tryb, 'naZywo');
});

test('wygląd CIWS: odmiana zmienia konfigurację pocisku w miejscu; barwa ciepła HDR; tabela efektów → receptura ciws', async () => {
  const { RECIPES, WYGLAD_CIWS, ustawWygladCiws, wygladCiwsGry } = await import('../src/3d/weapons/recipes.js');
  const { WEAPON_FX } = await import('../src/3d/weapons/weaponFxTable.js');
  assert.equal(WEAPON_FX.ciws_mk1.fx, 'ciws'); assert.equal(WEAPON_FX.ciws_mk2.fx, 'ciws');
  const cS = RECIPES.ciws.projectile('S'), cM = RECIPES.ciws.projectile('M');
  // DEMA (bez wywołania `ustawWygladCiws`): dawny wygląd bit w bit — liczby dawnego `projectile()`, każdy rozmiar tak samo
  assert.equal(wygladCiwsGry(), false);
  for (const c of [cS, cM]) {
    assert.deepEqual([...c.color], [0.9, 2.6, 1.6]); assert.deepEqual([c.style, c.width, c.len, c.streak, c.trail, c.light], [0, 3.6, 10, 0.006, -1, null]);
    assert.ok(!(c.minPx > 0) && !(c.minGrow > 0), 'domyślne minimum szerokości WeaponFx (jak dawniej)');
  }
  for (const nazwa of Object.keys(WYGLAD_CIWS)) {
    assert.equal(ustawWygladCiws(nazwa), nazwa);
    assert.equal(wygladCiwsGry(), true, 'gra (przełącznik) — nowy wygląd');
    assert.equal(RECIPES.ciws.projectile('S'), cS, 'ten sam obiekt konfiguracji (pamięć WeaponFx)');
    const w = WYGLAD_CIWS[nazwa];
    assert.deepEqual([...cS.color], w.kolor); assert.equal(cS.streak, w.smuga); assert.ok(cM.width > cS.width);
    const [r, g, b] = w.kolor;
    assert.ok(r >= g && g > b, `${nazwa}: barwa ciepła (czerwony ≥ zielony > niebieski), nie zielona`);
    assert.ok(Math.max(r, g, b) > 1, `${nazwa}: HDR > 1 — smuga świeci (bloom)`);
    assert.ok(cS.minPx >= 2, `${nazwa}: czytelna z daleka`);
  }
  assert.equal(ustawWygladCiws('nie-ma'), 'iskry', 'nieznana odmiana — bez zmian');
  ustawWygladCiws('zloty');
});

test('CIWS w partii 3D: lot po osi Z, stała długość smugi, granica wylotu i zmiana F2 w locie', async () => {
  const THREE = await import('three/webgpu');
  const { Dziala3D } = await import('../src/3d/weapons/dziala3D.js');
  const { ustawWygladCiws, profilCiwsGry } = await import('../src/3d/weapons/recipes.js');
  const d = new Dziala3D(new THREE.Scene(), new THREE.Texture(), { point() { assert.fail('światło na każdym pocisku'); } });
  const x = 17234567, y = -5543210;
  const lot = (v, t, rozmiar = 'S') => {
    d.poczatek(x, y);
    d.pocisk(profilCiwsGry(), rozmiar, x + 0.125, y + 0.25, 30, 0, 0, -v, t, 0.5);
    d.koniec(0);
    assert.equal(d.ile, 2);
    const b = d.dane;
    for (const i of [0, 16]) {
      assert.deepEqual([...b.slice(i, i + 2)], [0.125, 0.25]);
      assert.equal(b[i + 6], -1);
      assert.ok(Math.abs(b[i + 2] - b[i + 3] - 30) < 1e-5, 'czubek w punkcie migawki (f32)');
      assert.ok(b[i + 3] * 2 <= v * t + 1e-5);
    }
    return b[19] * 2;
  };
  ustawWygladCiws('zloty');
  const dl = lot(2000, 0.1);
  assert.equal(lot(4000, 0.1), dl);
  assert.equal(lot(2000, 0.001), 2);
  assert.ok(lot(2000, 0.1, 'M') > dl);
  ustawWygladCiws('iskry');
  assert.ok(lot(2000, 0.1) < dl);
  ustawWygladCiws('strumien');
  assert.ok(lot(2000, 0.1) > dl);
  ustawWygladCiws('zloty');
});

test('CIWS Mk I i II: jeden obraz, ruch błysku XYZ, trafienie bez normalnej i pauza', async () => {
  const THREE = await import('three/webgpu');
  const { Core3D } = await import('../src/3d/core3d.js');
  const { FxFrame } = await import('../src/3d/fx/fxFrame.js');
  const { WeaponFx } = await import('../src/3d/weapons/weaponFx.js');
  const { FX_LAYER_Z } = await import('../src/3d/weapons/gpuFx.js');
  const { PROJECTILE_LAYER_Z } = await import('../src/3d/weapons/projectiles.js');
  const { ustawWygladCiws } = await import('../src/3d/weapons/recipes.js');
  ustawWygladCiws('zloty');
  Core3D.isInitialized = true;
  Core3D.scene = new THREE.Scene();
  Core3D.fx = new FxFrame();
  assert.ok(WeaponFx.ensure());
  const d = WeaponFx.przygotujDziala3D();
  for (const id of ['ciws_mk1', 'ciws_mk2']) {
    const b = { vfxKey: id, weaponSize: id === 'ciws_mk1' ? 'S' : 'M', type: 'bullet', life: 1, age: 0.1,
      x: 10, y: 25, z: 70 - PROJECTILE_LAYER_Z, vx: 10, vy: -20, vz: 2030, ivx: 10, ivy: -20, ivz: 30, z3: true };
    WeaponFx._onShot({ weaponId: id, x: 10, y: 25, dirX: 0, dirY: 0, dirZ: 1 },
      { x: 10, y: 25, angle: 0, scale: 0.4, entity: { vx: 10, vy: -20, vz: 30, z: 50 - FX_LAYER_Z } });
    WeaponFx.sync([b]);
    assert.equal(WeaponFx.projectiles.count, 0);
    assert.equal(d.zdarzenia[0].dz, 1);
    assert.ok(d.zdarzenia[0].profil.ciws);
    WeaponFx.impact(b, 10, 25, 1, { nx: 0, ny: 0, nz: 0 });
    assert.deepEqual([WeaponFx.gpu.add.total, WeaponFx.gpu.spark.total], [0, 0]);
    const klatka = (t) => {
      d.poczatek(10, -25); d.koniec(d.zdarzenia[0].czas + t);
      return d.dane.slice(0, d.ile * 16);
    };
    const a = klatka(0.1);
    assert.ok(a.every(Number.isFinite) && a.length >= 9 * 16);
    assert.deepEqual([...a.slice(0, 3)], [1, 2, 73]);
    assert.deepEqual(klatka(0.1), a);
    assert.equal(klatka(0.5).length, 0);
    WeaponFx.reset();
  }
});

test('wiązki w obrazie gry: rodzinaWiazki — receptury z polem beam (bez ciągłej), trafienie wiązki z sygnaturą (ctx, hull, hit)', async () => {
  const { rodzinaWiazki } = await import('../src/gra/walka/efekty.js');
  const { RECIPES } = await import('../src/3d/weapons/recipes.js');
  const { WEAPON_FX } = await import('../src/3d/weapons/weaponFxTable.js');
  assert.equal(rodzinaWiazki('laser_pd_mk1'), 'laserPD');
  assert.equal(rodzinaWiazki('fighter_laser'), 'fighterLaser');
  assert.equal(rodzinaWiazki('beam_pulse'), 'beamP');
  assert.equal(rodzinaWiazki('ciws_mk1'), null);
  for (const id of Object.keys(WEAPON_FX)) {
    const f = rodzinaWiazki(id);
    if (WEAPON_FX[id].fx === 'beamC') assert.equal(f, null, `${id}: wiązka ciągła idzie swoją drogą`);
    // receptura wiązki: impact(ctx, hull, hit) — 3 parametry (WeaponFx.impact woła pociski z 4: ctx, p, hull, hit)
    if (f) assert.equal(RECIPES[f].impact.length, 3, `${id} → ${f}: sygnatura trafienia wiązki`);
  }
});
