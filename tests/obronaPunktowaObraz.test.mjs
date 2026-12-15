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
