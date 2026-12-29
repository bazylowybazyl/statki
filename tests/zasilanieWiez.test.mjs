// Świecące akcenty wież na zasilaniu okrętu (reguła `zasilanie-okretu`, „Nowa gra 3D”): gasną i wracają razem z lampami
// kadłuba obok, we wszystkich częściach wieży i na obu poziomach szczegółów. Zgłoszenie: wieże wyłączonego okrętu świeciły dalej.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { loadWeaponGlbs } from '../src/3d/ships3d/weapons/weaponGlb.js';
import { WiezeObraz } from '../src/3d/okretySzkielet/wieze3D.js';
import { ZasilanieObrazu } from '../src/3d/okretySzkielet/zasilanie.js';
import { wiezeModelu } from '../src/okrety-szkielet/walka/gniazda.js';
import { LOT_FLOAT, POZA_FLOAT } from '../src/okrety-szkielet/plyty/plyty.js';
import { createShipPower, powerDownShip, powerUpShip, stepShipPower, POWER_OFF, POWER_ON, SHIP_POWER_TUNE as T } from '../src/game/shipPower.js';
import { daneModelu, saDaneOkretow } from './helpers/aiScena.mjs';

await loadWeaponGlbs({ fetchFn(url) {
  const b = readFileSync(new URL(url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
} });
const pirat = saDaneOkretow ? await daneModelu('iron-skull') : null;
const W = new WiezeObraz(new THREE.Group(), null, 1, null, pirat);
await W.przygotuj();

function okret(d) {
  const n = d.M.n, poza = new Float32Array(n * POZA_FLOAT), lot = new Float32Array(n * LOT_FLOAT);
  for (let b = 0; b < poza.length; b += POZA_FLOAT) poza[b] = poza[b + 5] = poza[b + 10] = 1;
  for (let b = 0; b < lot.length; b += LOT_FLOAT) lot[b + 8] = 1;
  const ok = { id: 1, d, stan: { stan: new Uint8Array(n), poza, lot, kotwica: [0, 0, 0], tBazy: 0 }, shipPower: createShipPower() };
  ok.ob = { okret: ok, partie: { grupa: { visible: true }, zasilanie: new ZasilanieObrazu(d) }, lodWiez: new Int8Array(wiezeModelu(d).length).fill(-1),
    ostatniStrzal: null, rama: { pos: [0, 0, 0], sh: [0, 0, 0], R: [1, 0, 0, 0, 1, 0, 0, 0, 1] } };
  return ok;
}
const kamera = (pxNaJednostke) => ({ position: { x: 0, y: 0, z: 5000 }, przod: [0, 0, -1], gora: [0, 1, 0], prawo: [1, 0, 0],
  near: 10, far: 9000, aspect: 2, viewH: 5000 * pxNaJednostke, pxNaJednostke, odleglosc: 5000 });

/** Klatka obrazu: jasność akcentów każdej wieży odczytana z buforów instancji wszystkich jej części (jedna wartość na wieżę). */
function akcenty(ok, cam = null) {
  ok.ob.partie.zasilanie?.ustaw(ok);
  W.klatka({ gracz: ok, okrety: [ok] }, (o) => o.ob, 0, 1, cam);
  const nr = new Map(), wynik = [];
  wiezeModelu(ok.d).forEach((w, i) => {
    const lod = cam ? ok.ob.lodWiez[i] : 0;
    if (!w.rodzinaObrazu || lod === 2) return;
    const pelna = W.rodziny.get(w.rodzinaObrazu), R = lod ? pelna.daleka : pelna, wartosci = new Set();
    for (const c of R.czesci) {
      if (c.nazwa === 'housing' && R.model.wariant && R.model.wariant[w.o] !== c.wariant) continue;
      let n = nr.get(c) || 0;
      for (let k = 0; k < c.na; k++) wartosci.add(c.macierze.array[16 * n++ + 15]);
      nr.set(c, n);
    }
    assert.equal(wartosci.size, 1, `${w.nazwa}: części wieży świecą różnie`);
    wynik.push({ w, moc: [...wartosci][0], lod });
  });
  for (const [c, n] of nr) assert.equal(n, c.mesh.geometry.instanceCount, c.mesh.name);
  return wynik;
}

for (const klucz of ['niszczyciel-mars', 'bellator', 'supercapital-tn', 'iron-skull']) {
  test(`${klucz}: akcenty wież gasną z okrętem i wracają falą od reaktora, zawsze jak lampa w tym samym miejscu`, { skip: !saDaneOkretow }, async () => {
    const ok = okret(await daneModelu(klucz)), Z = ok.ob.partie.zasilanie;
    const odleglosc = (w) => Math.abs(w.p[0] - Z.kadlub.x) * Z.kadlub.y;
    const lampa = (w) => Math.fround(Z.mocLampy({ nazwa: 'lampaBiala', obj: w.o, x: w.p[0] }));
    const praca = akcenty(ok);
    assert.ok(praca.length >= 6);
    assert.ok(praca.every((a) => a.moc === 1), 'w pracy pełna jasność');
    // te same macierze co na okręcie bez automatu (dema): w pracy zmiana niczego nie rusza
    const macierze = () => W.partie.map((R) => R.czesci.map((c) => c.macierze.array.slice(0, 16 * c.n)));
    const zPradem = macierze(), Zp = ok.ob.partie.zasilanie;
    ok.ob.partie.zasilanie = null;
    akcenty(ok);
    assert.deepEqual(macierze(), zPradem);
    ok.ob.partie.zasilanie = Zp;

    // pełny cykl w krokach fizyki; chwila zgaśnięcia i pierwszego błysku każdej wieży
    function cykl(koniec, warunek) {
      const kiedy = new Map();
      for (let t = 0; ok.shipPower.state !== koniec; t += 1 / 60) {
        assert.ok(t < 6, 'automat zasilania nie doszedł do końca');
        for (const { w, moc } of akcenty(ok)) {
          assert.equal(moc, lampa(w), `${w.nazwa} w ${t.toFixed(2)} s`);
          if (!kiedy.has(w) && warunek(moc)) kiedy.set(w, t);
        }
        stepShipPower(ok, 1 / 60);
      }
      return [...kiedy].sort((a, b) => odleglosc(a[0]) - odleglosc(b[0])).map(([, t]) => t);
    }
    powerDownShip(ok);
    const gasna = cykl(POWER_OFF, (m) => m === 0);
    assert.equal(gasna.length, praca.length, 'wszystkie wieże ciemne przed końcem gaszenia');
    assert.ok(gasna.every((t, i) => !i || t <= gasna[i - 1]), 'od krańców do reaktora');
    // wyłączony: ciemna każda wieża, z bliska (pełny model) i z daleka (uproszczony)
    const widziane = new Set();
    for (const px of [20, 0.8, 0.4, 0.2]) {
      ok.ob.lodWiez.fill(-1);
      for (const a of akcenty(ok, kamera(px))) { assert.equal(a.moc, 0, a.w.nazwa); widziane.add(`${a.w.o}/${a.lod}`); }
    }
    assert.equal(widziane.size, 2 * praca.length, 'oba poziomy szczegółów każdej wieży');
    powerUpShip(ok);
    const wracaja = cykl(POWER_ON, (m) => m > 0);
    assert.equal(wracaja.length, praca.length);
    assert.ok(wracaja.every((t, i) => !i || t >= wracaja[i - 1]), 'od reaktora do krańców');
    assert.ok(wracaja[0] > T.waveAt[0] * T.startupTime - 0.05, 'przed falą ciemno');
    assert.ok(akcenty(ok).every((a) => a.moc === 1));

    // wieża oderwana od pracującego okrętu nie ma prądu, reszta świeci; zniszczony okręt jest cały ciemny
    const urwana = praca[0].w;
    ok.stan.stan[urwana.o] = 1;
    assert.ok(akcenty(ok).every((a) => a.moc === (a.w.o === urwana.o ? 0 : 1)));
    ok.stan.stan[urwana.o] = 0;
    ok.zniszczony = true;
    assert.ok(akcenty(ok).every((a) => a.moc === 0));
  });
}

test('materiał wież: jasność z macierzy instancji mnoży świecące farby w obu wyglądach kadłuba', () => {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  for (const mat of [W.materialNowy, W.materialDawny]) {
    const b = renderer.backend.createNodeBuilder(W.siatkiRozgrzewki()[0], renderer);
    b.material = b.context.material = mat;
    b.scene = new THREE.Scene();
    b.camera = new THREE.PerspectiveCamera();
    b.build();
    assert.match(b.vertexShader, /varyings\.vWiezaAkcenty = iMac3\.w;/);
    assert.match(b.vertexShader, /varyings\.vWiezaPaleta = iMac2\.w;/);
    // mnożnik stoi raz, przy mocy farby z palety; poświata krawędzi jest dodana za nim
    const emisja = b.fragmentShader.match(/EmissiveColor = ([^;]*ship3dPalEmis[^;]+);/)?.[1].split('vWiezaAkcenty') || [];
    assert.equal(emisja.length, 2, mat.name);
    assert.match(emisja[0], /ship3dPalPbr.+\* $/, mat.name);
    assert.match(emisja[1], /^[ )]+\+ /, mat.name);
  }
});

test('farba wieżyczek: „Olimp” bierze paletę kadłuba, inny okręt Marsa zostaje przy farbach broni', { skip: !saDaneOkretow }, async () => {
  for (const [klucz, paleta] of [['olimp-mars', 1], ['niszczyciel-mars', 0]]) {
    const ok = okret(await daneModelu(klucz));
    assert.ok(akcenty(ok).length > 0);
    const numery = new Set(W.partie.flatMap((R) => R.czesci.flatMap((c) => Array.from({ length: c.n }, (_, i) => c.macierze.array[16 * i + 11]))));
    assert.deepEqual([...numery], [paleta], klucz);
  }
});
