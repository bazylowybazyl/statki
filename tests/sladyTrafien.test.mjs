import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { SladyOkretu, NA_OBIEKT, NA_PLYTE, SLAD, cieplo } from '../src/3d/okretySzkielet/sladyTrafien.js';
import { MathUtils } from 'three/webgpu';
import { MASKA_OBIEKTU, PROG_SADZY, PELNA_SADZA, KONIEC_SADZY, SKAZA, ZASIEG_SADZY, sasiedziWyrw } from '../src/3d/okretySzkielet/sasiedziWyrw.js';
import { PulaSladow } from '../src/3d/okretySzkielet/sladyTrafienTSL.js';
import { PULA_PLYT } from '../src/3d/okretySzkielet/partia.js';
import { LUK } from '../src/okrety-szkielet/plyty/mocowania.js';
import { zawin } from '../src/okrety-szkielet/plyty/luk.js';
import { POZA_FLOAT, LOT_FLOAT } from '../src/okrety-szkielet/plyty/plyty.js';
import { RODZAJ } from '../src/okrety-szkielet/walka/bronie.js';
import { ZD_TRAF, ID_BRONI } from '../src/okrety-szkielet/walka/walka.js';
import { zapiszSlady } from '../src/gra/walka/sladyTrafien.js';

const krok = SLAD * NA_PLYTE;
function probka() {
  const pula = new PulaSladow(32);
  const poza = new Float32Array(4 * POZA_FLOAT), lot = new Float32Array(4 * LOT_FLOAT);
  for (let b = 0; b < poza.length; b += POZA_FLOAT) poza[b] = poza[b + 5] = poza[b + 10] = 1;
  const aabb = [-12,-12,-1, 0,12,1, 0,-12,-1, 12,12,1, -8,-8,70, 8,8,72, 90,-12,-1, 110,12,1];
  const M = { n: 4, typ: [0,0,0,0], rozmiar: [32,32,32,32], srodek: [-6,0,0, 6,0,0, 0,0,71, 100,0,0] };
  const s = new SladyOkretu(pula, 4, M.n, sasiedziWyrw(M, aabb));
  const okret = { stan: { poza, lot, M, zdarzenia: [] }, d: { glb: { trafienia: { aabb } } },
    model: { doRamy(x, y, z, p) { p[0] = x - 1e7; p[1] = y; p[2] = z; return p; } } };
  const ob = { partie: { slady: s }, okret };
  const ctx = { fiz: { czas: 5 }, okr3d: { poId: new Map([[7, ob]]), obrazGracza: () => ob } };
  const T = new Float64Array(ZD_TRAF);
  T[0] = 1e7 - 2; T[9] = ID_BRONI.indexOf('railgun_mk2'); T[10] = 7; T[14] = 0;
  const zd = { trafienia: T, nTrafien: 1 };
  return { s, A: pula.dane, b: s.od, okret, ctx, zd, T };
}

test('pula poniżej 16 MB, styczne płyty, ten sam punkt świata w różnych pozach, bez słupa po Z', () => {
  assert.ok(PULA_PLYT.obiekty * NA_OBIEKT * 4 <= 16e6);
  const { s, A, b, okret, ctx, zd } = probka();
  okret.stan.poza[POZA_FLOAT + 3] = 2;
  zapiszSlady(ctx, zd);
  assert.equal(A[b], -2); assert.equal(A[b + krok], -4);
  assert.ok(A[b + 3] > 0 && A[b + krok + 3] > 0);
  assert.equal(A[b + 2 * krok + 3], 0);
  assert.equal(A[b + 3 * krok + 3], 0);
  s.pula.wyslij();
  assert.equal(s.pula.atr.updateRanges.length, 1);
  assert.equal(cieplo(A, b, 5), 1); assert.equal(cieplo(A, b, 7), 0);
  const r = A[b + 3], sadza = A[b + 6];
  assert.equal(r, 30);
  assert.ok(sadza >= 0.75);
  for (let i = 0; i < 60; i++) {
    const poprzedni = A[b + 3];
    zapiszSlady(ctx, zd);
    assert.ok(A[b + 3] >= poprzedni && A[b + 3] <= 2.5 * r);
  }
  assert.equal(A[b + 6], 1);
  assert.ok(A[b + 3] >= 2 * r);
  assert.equal(A[b + SLAD + 3], 0);
  // 92 j. od centrum leży tuż za 1,3 R, wewnątrz marginesu na szum.
  assert.equal(A[b + 3 * krok + 3], A[b + 3]);
  s.reset();
  okret.stan.poza[3 * POZA_FLOAT + 3] = 10;
  for (let i = 0; i < 6; i++) zapiszSlady(ctx, zd);
  assert.equal(A[b + 3 * krok + 3], 0);
  s.reset();
  zapiszSlady(ctx, zd);
  assert.equal(A[b + 3], r);
});

test('sadza w słońcu przyciemnia i matowi płyty, a belki pozostają jaśniejsze', () => {
  const plyty = readFileSync(new URL('../src/3d/okretySzkielet/partia.js', import.meta.url), 'utf8');
  const belki = readFileSync(new URL('../src/3d/okretySzkielet/sladyTrafienTSL.js', import.meta.url), 'utf8');
  assert.ok(plyty.includes('vec3(0.07, 0.062, 0.056), osmalenie'));
  assert.ok(plyty.includes('osmalenie = max(rana.w, stopione.w)'), 'sadza z trafień i z brzegu cięcia');
  assert.ok(plyty.includes('osmalenie.mul(0.95)'));
  assert.ok(belki.includes('vec3(0.30, 0.275, 0.26), rana.w'));
});

test('krycie sadzy na krawędzi wyrwy uwzględnia skrajne wychylenia szumu i zasięg indeksu', () => {
  const krycie = u => PROG_SADZY * (1 - MathUtils.smoothstep(u * (1 + SKAZA), PELNA_SADZA, KONIEC_SADZY));
  assert.ok(krycie(0.5) >= 0.9 && krycie(0.8) >= 0.55);
  assert.equal(KONIEC_SADZY, 1.3);
  assert.ok(ZASIEG_SADZY * (1 - SKAZA) >= KONIEC_SADZY);
  const { s, A, b, okret } = probka(), M = okret.stan.M;
  M.rozmiar[0] = 72; // R = 56,16. Płyta na wysokości 70 j. jest w zasięgu tylko sadzy.
  s.wyrwy = sasiedziWyrw(M, okret.d.glb.trafienia.aabb);
  s.oderwanie(okret, { o: 0, x: 1e7 - 6, y: 0, z: 0 }, 3);
  assert.ok(A[b + 2 * krok + 6] >= PROG_SADZY && A[s.belki + 6] >= PROG_SADZY);
  assert.equal(A[b + 3 * krok + 3], 0);
});

test('serie lekkie rosną z obrażeniami, Phobos stygnie jak Tempest, a działa szynowe obu stron mają wspólną skalę', () => {
  const { s, A, b, ctx, zd, T } = probka();
  function traf(id) {
    s.reset();
    T[9] = ID_BRONI.indexOf(id);
    assert.ok(T[9] >= 0, id);
    zapiszSlady(ctx, zd);
    return A[b + 3];
  }
  let r = 0;
  for (const id of ['vulcan_minigun', 'pirate_fang', 'helios_laser', 'tn_orbis_m', 'heavy_autocannon',
    'mars_phobos', 'special_goliath_autocannon', 'special_plasma_gatling']) {
    const pierwszy = traf(id);
    assert.ok(pierwszy > r && pierwszy < 60 && A[b + 5] < 2, id);
    zapiszSlady(ctx, zd);
    assert.ok(A[b + 3] > pierwszy && A[b + 6] === 1, id);
    r = pierwszy;
  }
  const zwykla = traf('mars_valkyrie');
  assert.equal(traf('special_valkyrie_railgun'), zwykla);
  assert.ok(traf('mars_valkyrie4') > zwykla);
  assert.ok(traf('mars_grot') > zwykla);
});

test('Orbis rozgrzewa kadłub przez całą serię, stygnie 5–7 s od ostatniego impulsu', () => {
  for (const [id, n, r] of [['tn_orbis', 11, 78], ['tn_orbis_g', 17, 130]]) {
    const { A, b, ctx, zd, T } = probka();
    T[9] = ID_BRONI.indexOf(id);
    T[12] = RODZAJ.WIAZKA;
    for (let i = 0; i < n; i++) {
      ctx.fiz.czas += 5 / 60;
      zapiszSlady(ctx, zd);
      if (!i) assert.ok(A[b + 3] > 0 && A[b + 3] < r);
      assert.ok(Math.abs(A[b + 4] - ctx.fiz.czas) < 1e-5);
    }
    assert.equal(A[b + 3], r);
    assert.equal(A[b + 6], 1);
    assert.ok(cieplo(A, b, ctx.fiz.czas + 5) > 0);
    assert.equal(cieplo(A, b, ctx.fiz.czas + 7), 0);
  }
});

test('seria na burcie dosięga kolejnej płyty za szwem, naprawa zeruje narastanie', () => {
  const { s, A, b, okret, ctx, zd, T } = probka();
  okret.stan.poza[POZA_FLOAT + 3] = 45;
  zapiszSlady(ctx, zd);
  assert.equal(A[b + krok + 3], 0);
  T[1] = 7;
  for (let i = 0; i < 5; i++) zapiszSlady(ctx, zd);
  assert.equal(A[b + krok + 3], A[b + 3]);
  assert.equal(A[b + krok + 6], 1);
  s.napraw(0);
  zapiszSlady(ctx, zd);
  assert.equal(A[b + 3], 30);
});

test('trzy zimne plamy z serii nie ustępują drobnym trafieniom ani dalekiej krawędzi wybuchu', () => {
  const { s, A, b, okret, ctx, zd, T } = probka();
  const pudlo = okret.d.glb.trafienia.aabb;
  pudlo[0] = -250; pudlo[3] = 250;
  for (const x of [-155, 0, 155]) {
    T[0] = 1e7 + x;
    for (let i = 0; i < 7; i++) zapiszSlady(ctx, zd);
  }
  const plamy = A.slice(b, b + krok);
  for (let i = 0; i < krok; i += SLAD) assert.ok(plamy[i + 3] > 60 && plamy[i + 6] === 1);
  ctx.fiz.czas += 10;
  T[0] = 1e7 + 80;
  zapiszSlady(ctx, zd);
  s.kula(okret, -1, 0, 0, 125, 15, 130, 7.4, 1, 3.6);
  assert.deepEqual(A.slice(b, b + krok), plamy);
});

test('indeks wyrw pomija dalekie płyty i te, które też odpadają w tym kroku', () => {
  const { s, A, b, okret } = probka(), st = okret.stan;
  const z = { o: 0, x: 1e7 - 6, y: 0, z: 0 };
  const { start, lista } = s.wyrwy;
  assert.equal(start[1] - start[0], 1);
  assert.equal(lista[0] & MASKA_OBIEKTU, 1);
  st.zdarzenia = [z, { o: 1 }];
  s.oderwanie(okret, z, 3);
  assert.equal(A[b + krok + 3], 0);
  assert.ok(A[s.belki + 3] > 0);
  st.zdarzenia = [z];
  s.oderwanie(okret, z, 4);
  assert.ok(A[b + krok + 3] > 0);
  const od = b + krok;
  s.oderwanie(okret, { ...z, y: 15 }, 4);
  assert.equal(A[od + SLAD + 3], 0);
  s.reset();
  st.poza[POZA_FLOAT + 3] = 200;
  s.oderwanie(okret, z, 4);
  assert.equal(A[od + 3], 0);
});

test('trafienie zagiętej blachy wraca do P0 na wgniocie, łuku i stycznej', () => {
  const { s, A, b, okret, ctx, zd, T } = probka(), P = okret.stan.poza;
  P.set([0,0,0,40, 1,0,0,10, 0,0,1,2.4], LUK);
  P[19] = 3;
  const p = new Float64Array(3);
  for (const x of [-12, 4, 17, 34]) {
    s.reset();
    zawin(P, 0, x, 3, 0.5, p, 0);
    T[0] = 1e7 + p[0]; T[1] = p[1]; T[2] = p[2];
    zapiszSlady(ctx, zd);
    assert.ok(Math.abs(A[b] - x) < 1e-4);
    assert.equal(A[b + 1], 3);
    assert.ok(Math.abs(A[b + 2] - 0.5) < 1e-4);
  }
});

test('Yamato ma promień 130 j. i żar przez 7,4 s, potem zostaje sadza. Pole nie brudzi, naprawa i reset czyszczą tylko własny zakres', () => {
  const { s, A, b, ctx, zd, T } = probka();
  A[b - 1] = 9;
  zapiszSlady(ctx, { nTrafien: 0, nTarcz: 1 });
  assert.equal(A[b + 3], 0);
  T[9] = ID_BRONI.indexOf('special_yamato_cannon');
  zapiszSlady(ctx, zd);
  assert.equal(A[b + 3], 130);
  assert.equal(A[b + 5], Math.fround(7.4));
  assert.ok(cieplo(A, b, 10) > 0);
  assert.equal(cieplo(A, b, 13), 0);
  assert.equal(A[b + 6], 1); assert.equal(s.ileBelek, 1);
  s.napraw(0); assert.equal(A[b + 3], 0); assert.ok(A[b + krok + 3] > 0);
  ctx.fiz.dokStan = { praca: {}, naprawa: { zakres: 'wszystko', trwa: false, zostalo: { plyty: 0, belki: 0 } } };
  zapiszSlady(ctx, { nTrafien: 0 });
  assert.equal(s.ileBelek, 0); assert.equal(A[b + krok + 3], 0);
  assert.equal(A[b - 1], 9);
});

test('oderwanie ogrzewa brzeg i belki, trafienie w lecącą płytę nie maluje okrętu', () => {
  const { s, A, b, okret, ctx, zd } = probka();
  const st = okret.stan;
  st.lot[7] = 1;
  s.oderwanie(okret, { o: 0, x: 1e7, y: 0, z: 0 }, 3);
  assert.equal(A[b + 3], 0); assert.ok(A[b + krok + 3] > 0 && A[s.belki + 3] > 0);
  assert.ok(A[b + krok + 6] > 0.9, 'zerwanie bronią osmala sąsiadów');
  s.reset();
  s.oderwanie(okret, { o: 0, x: 1e7, y: 0, z: 0, przyczyna: 1 }, 3);
  assert.ok(A[b + krok + 3] > 0 && A[b + krok + 6] < 0.4, 'rozdarta konstrukcja tylko rozgrzewa brzeg');
  s.reset();
  st.kotwica = [1e7, 0, 0]; st.tBazy = 0;
  st.lot[3] = 4; st.lot[4] = 5; st.lot[8] = 1;
  zapiszSlady(ctx, zd);
  assert.equal(A[b], -7);
  assert.equal(A[b + krok + 3], 0);
  assert.equal(s.ileBelek, 0);
});
