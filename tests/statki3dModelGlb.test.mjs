// Generator statków 3D (demo `dema/statki-3d.html`) — adapter modelu GLB: część czysta (`obraz/modelGlbDane.js`:
// układ, nazwy warstw i materiałów, rodzaj lica, podział krawędzi, ściany dwustronne, fazy, lampy, naklejki) i loader
// (`obraz/modelGlb.js`) na pliku GLB złożonym w teście. Wszystko działa w Node; testy nie mierzą czasu ściany.
// node --test tests/statki3dModelGlb.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { WARSTWY, MATERIALY, LICO, DALEKO_OD_KRAWEDZI } from '../dema/statki-3d/gen/kontrakt.js';
import { krawedzieBezPary } from '../dema/statki-3d/gen/geom/siatka.js';
import { wypieczAO } from '../dema/statki-3d/gen/ao.js';
import {
  WARSTWY_GLB, WARSTWA_ZAPASOWA, ZIARNO_BEZ_LINII, TON_MAX_PANCERZA, FAZA_SZER_MAX, PODZIAL_DOMYSLNY,
  gltfNaOkret, uproscNazwe, bezDopisku, warstwaZNazwy, czyNaklejka, dobierzMaterial, rodzajLica, tonZNazwy,
  naUkladOkretu, podzielDlugieKrawedzie, scianyDwustronne, wykryjFazy, odlegloscOdTrojkata2, zbudujDaneModelu,
  naklejkiNaCzesci, szkieletZJson,
} from '../dema/statki-3d/obraz/modelGlbDane.js';
import { parsujGlb, prymitywyZeSceny } from '../dema/statki-3d/obraz/modelGlb.js';

const blisko = (a, b, eps, co = '') => assert.ok(Math.abs(a - b) <= eps, `${co} oczekiwane ${b} ± ${eps}, jest ${a}`);

// ───────────────────────────────────────────── bryły testowe (podawane w układzie OKRĘTU, zapisywane jak w glTF)

/** Układ okrętu → glTF (+Y w górę): odwrotność przeliczenia adaptera. */
const naGltf = (x, y, z) => [x, z, 0 - y];

/**
 * Pisarz prymitywu: ściany płaskie (osobne wierzchołki na ścianę), pozycje i normalne w układzie okrętu.
 * `sciana(punkty)` — wielokąt wypukły, obieg przeciwny do zegara patrząc od strony normalnej.
 */
function pisarz() {
  const pos = [], nor = [], idx = [];
  const api = {
    sciana(punkty, normalna) {
      const [a, b, c] = punkty;
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let n = normalna || [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const d = Math.hypot(n[0], n[1], n[2]);
      n = [n[0] / d, n[1] / d, n[2] / d];
      const v0 = pos.length / 3;
      for (const p of punkty) { pos.push(...naGltf(p[0], p[1], p[2])); nor.push(...naGltf(n[0], n[1], n[2])); }
      for (let i = 1; i < punkty.length - 1; i++) idx.push(v0, v0 + i, v0 + i + 1);
      return api;
    },
    /** Prostopadłościan o ścianach na zewnątrz (`doSrodka` — na lewą stronę). */
    kostka(x0, y0, z0, x1, y1, z1, doSrodka = false) {
      const sc = [
        [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]],     // góra
        [[x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0]],     // dół
        [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]],     // −y
        [[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]],     // +y
        [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]],     // +x
        [[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]],     // −x
      ];
      for (const s of sc) api.sciana(doSrodka ? s.slice().reverse() : s);
      return api;
    },
    prymityw(obiekt, material, extra = {}) {
      return { obiekt, material: typeof material === 'string' ? { nazwa: material } : material, pos: Float32Array.from(pos), nor: Float32Array.from(nor), idx: Uint32Array.from(idx), ...extra };
    },
  };
  return api;
}

/** Objętość ze znakiem i pole siatki części. */
function objetosc(c) {
  let v = 0;
  for (let i = 0; i < c.idx.length; i += 3) {
    const a = c.idx[i] * 3, b = c.idx[i + 1] * 3, d = c.idx[i + 2] * 3, p = c.pos;
    v += p[a] * (p[b + 1] * p[d + 2] - p[b + 2] * p[d + 1]) + p[a + 1] * (p[b + 2] * p[d] - p[b] * p[d + 2]) + p[a + 2] * (p[b] * p[d + 1] - p[b + 1] * p[d]);
  }
  return v / 6;
}
function normalnaTrojkata(p, a, b, c) {
  const ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2];
  const vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2];
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
}
/** Każdy trójkąt części: normalne wierzchołków po stronie, w którą patrzy trójkąt; rodzaj lica wspólny dla trzech rogów. */
function sprawdzSpojnoscCzesci(c, co) {
  for (let i = 0; i < c.idx.length; i += 3) {
    const a = c.idx[i], b = c.idx[i + 1], d = c.idx[i + 2];
    const f = normalnaTrojkata(c.pos, a, b, d);
    for (const v of [a, b, d]) {
      assert.ok(f[0] * c.nor[v * 3] + f[1] * c.nor[v * 3 + 1] + f[2] * c.nor[v * 3 + 2] > -1e-6, `${co}: normalna wierzchołka po złej stronie trójkąta ${i / 3}`);
      assert.equal(c.dane[v * 4 + 3], c.dane[a * 4 + 3], `${co}: rodzaj lica różny w rogach trójkąta ${i / 3}`);
    }
  }
}
const czescO = (dane, warstwa, material) => dane.czesci.filter((c) => c.warstwa === warstwa && c.material === material);
const BEZ_DODATKOW = { podzial: 0, dwustronne: false, lampy: false };

// ───────────────────────────────────────────── czystość

test('część czysta adaptera: bez three, DOM, Math.random i zegara; loader bierze z three tylko GLTFLoader', () => {
  const czytaj = (p) => readFileSync(new URL(`../dema/statki-3d/obraz/${p}`, import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const czysty = czytaj('modelGlbDane.js');
  assert.ok(!/from\s+['"]three/.test(czysty), 'import three');
  assert.ok(!/Math\.random/.test(czysty), 'Math.random');
  assert.ok(!/\b(window|document|navigator|location)\s*\./.test(czysty), 'DOM');
  assert.ok(!/performance\.now|Date\.now/.test(czysty), 'zegar');
  const loader = czytaj('modelGlb.js');
  const importy = [...loader.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
  assert.deepEqual(importy.sort(), ['./modelGlbDane.js', 'three/addons/loaders/GLTFLoader.js']);
  assert.ok(!/ShaderMaterial|WebGLRenderer|WebGPURenderer|Math\.random/.test(loader), 'loader: bez rendererów, materiałów i Math.random');
});

test('ziarno „płyta z rowkami w geometrii” = WZOR_BEZ_LINII materiału pancerza i generatora płyt', () => {
  for (const plik of ['obraz/materialy.js', 'gen/pancerz/plyta.js']) {
    const kod = readFileSync(new URL(`../dema/statki-3d/${plik}`, import.meta.url), 'utf8');
    const m = /export const WZOR_BEZ_LINII\s*=\s*(\d+)/.exec(kod);
    assert.ok(m, `${plik}: brak WZOR_BEZ_LINII`);
    assert.equal(Number(m[1]), ZIARNO_BEZ_LINII, plik);
  }
});

// ───────────────────────────────────────────── układ

test('układ: glTF (+Y w górę) → okręt (+X dziób, +Y lewa burta, +Z góra) to obrót x, −z, y', () => {
  assert.deepEqual(gltfNaOkret(10, 3, -2), [10, 2, 3], 'Blender (10, 2, 3) → glTF (10, 3, −2) → okręt (10, 2, 3)');
  assert.deepEqual(gltfNaOkret(1, 0, 0), [1, 0, 0], 'dziób');
  assert.deepEqual(gltfNaOkret(0, 0, -1), [0, 1, 0], 'lewa burta = −Z glTF');
  assert.deepEqual(gltfNaOkret(0, 1, 0), [0, 0, 1], 'góra = +Y glTF');
  // obrót (wyznacznik +1): trójkąt zwrócony w górę w pliku zostaje zwrócony w górę i ma dodatnie pole w rzucie z góry
  const p = pisarz().sciana([[0, 0, 5], [4, 0, 5], [0, 3, 5]]).prymityw('pancerz__t', 'pancerz');
  const u = naUkladOkretu(p.pos, p.nor, null);
  assert.equal(u.znak, 1);
  assert.deepEqual(Array.from(u.pos), [0, 0, 5, 4, 0, 5, 0, 3, 5]);
  assert.deepEqual(Array.from(u.nor.subarray(0, 3)), [0, 0, 1]);
  const f = normalnaTrojkata(u.pos, 0, 1, 2);
  assert.ok(f[2] > 0, 'kolejność trójkąta zachowana');
});

test('układ: macierz świata węzła idzie przed przeliczeniem; odbicie odwraca kolejność trójkątów', () => {
  // przesunięcie o (100, 7, −20) w glTF = (100, 20, 7) w układzie okrętu
  const przesun = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 100, 7, -20, 1];
  const p = pisarz().sciana([[0, 0, 5], [4, 0, 5], [0, 3, 5]]).prymityw('pancerz__t', 'pancerz');
  const u = naUkladOkretu(p.pos, p.nor, przesun);
  assert.deepEqual(Array.from(u.pos), [100, 20, 12, 104, 20, 12, 100, 23, 12]);
  assert.deepEqual(Array.from(u.nor.subarray(0, 3)), [0, 0, 1], 'przesunięcie nie rusza normalnej');
  // skala nierównomierna: normalna przez macierz dopełnień (zostaje prostopadła do ściany pochyłej)
  const skala = [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const pochyla = pisarz().sciana([[0, 0, 0], [1, 0, 1], [0, 1, 0]]).prymityw('pancerz__t', 'pancerz');
  const us = naUkladOkretu(pochyla.pos, pochyla.nor, skala);
  const fs = normalnaTrojkata(us.pos, 0, 1, 2), dl = Math.hypot(...fs);
  for (let d = 0; d < 3; d++) blisko(us.nor[d], fs[d] / dl, 1e-6, 'normalna po skali');
  // odbicie x → −x: wyznacznik ujemny; całość po adapterze ma trójkąty zwrócone zgodnie z normalnymi
  const lustro = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  assert.equal(naUkladOkretu(p.pos, p.nor, lustro).znak, -1);
  const kostka = pisarz().kostka(1, 1, 1, 3, 4, 5).prymityw('pancerz__k', 'pancerz', { macierz: lustro });
  const dane = zbudujDaneModelu([kostka], BEZ_DODATKOW);
  assert.equal(dane.raport.geometria.prymitywyZOdbiciem, 1);
  assert.deepEqual(dane.bounds.min.map(Math.round), [-3, 1, 1]);
  assert.deepEqual(dane.bounds.max.map(Math.round), [-1, 4, 5]);
  blisko(objetosc(dane.czesci[0]), 2 * 3 * 4, 1e-3, 'objętość odbitej kostki (ściany na zewnątrz)');
  sprawdzSpojnoscCzesci(dane.czesci[0], 'kostka odbita');
});

// ───────────────────────────────────────────── nazwy: warstwy i materiały

test('warstwa z nazwy obiektu: przedrostek przed „__”', () => {
  assert.deepEqual(WARSTWY_GLB.filter((w) => !WARSTWY.includes(w)), [], 'warstwy modelu są warstwami kontraktu');
  assert.deepEqual(warstwaZNazwy('pancerz__plyta-zab-P'), { warstwa: 'pancerz', reszta: 'plyta-zab-P' });
  assert.equal(warstwaZNazwy('szkielet__kratownica').warstwa, 'szkielet');
  assert.equal(warstwaZNazwy('systemy__wnetrze').warstwa, 'systemy');
  assert.equal(warstwaZNazwy('detal__oprawy-lamp').warstwa, 'detal');
  assert.equal(warstwaZNazwy('emisja__lampy__pokladu').warstwa, 'emisja', 'liczy się pierwszy „__”');
  assert.equal(warstwaZNazwy('Pancerz__x').warstwa, 'pancerz', 'wielkość liter');
  assert.equal(warstwaZNazwy('rdzen__x').warstwa, null, 'rdzeń nie jest warstwą modelu');
  assert.equal(warstwaZNazwy('burta.001').warstwa, null);
  assert.equal(warstwaZNazwy('__x').warstwa, null);
  assert.equal(warstwaZNazwy(undefined).warstwa, null);
  assert.equal(czyNaklejka('detal__naklejka-03-godlo'), true);
  assert.equal(czyNaklejka('detal__oprawy-lamp'), false);
  assert.equal(czyNaklejka('pancerz__naklejka'), false);
  // obiekt bez przedrostka idzie do warstwy zapasowej i jest wypisany
  const dane = zbudujDaneModelu([pisarz().kostka(0, 0, 0, 1, 1, 1).prymityw('burta.001', 'stal')], BEZ_DODATKOW);
  assert.equal(dane.czesci[0].warstwa, WARSTWA_ZAPASOWA);
  assert.deepEqual(dane.raport.bezWarstwy, ['burta.001']);
});

test('materiał z nazwy: klucz, dopisek „.001”, nazwa uproszczona, potem emisja / barwa / metaliczność', () => {
  for (const k of Object.keys(MATERIALY)) assert.deepEqual(dobierzMaterial(k), { klucz: k, regula: 'nazwa' });
  assert.equal(bezDopisku('stal.001.002'), 'stal');
  assert.equal(uproscNazwe('Pancerz_Ciemny.001'), 'pancerzciemny001');
  assert.deepEqual(dobierzMaterial('stalCiemna.001'), { klucz: 'stalCiemna', regula: 'dopisek' });
  assert.deepEqual(dobierzMaterial('pancerz_ciemny'), { klucz: 'pancerzCiemny', regula: 'nazwa uproszczona' });
  assert.deepEqual(dobierzMaterial('Miedź.003'), { klucz: 'miedz', regula: 'nazwa uproszczona' });
  assert.deepEqual(dobierzMaterial('LAMPA-BIAŁA'), { klucz: 'lampaBiala', regula: 'nazwa uproszczona' });
  // spoza listy: emiter po barwie światła
  assert.deepEqual(dobierzMaterial('swiatlo_x', { barwa: [0.02, 0, 0], emisja: [11, 0.9, 0.4] }), { klucz: 'lampaCzerwona', regula: 'emisja' });
  assert.deepEqual(dobierzMaterial('swiatlo_y', { barwa: [0, 0.02, 0], emisja: [0.7, 7, 1.5] }), { klucz: 'lampaZielona', regula: 'emisja' });
  assert.deepEqual(dobierzMaterial('dysza', { barwa: [0.02, 0.01, 0], emisja: [60, 30, 11] }), { klucz: 'zar', regula: 'emisja' });
  assert.equal(dobierzMaterial('szyba', { emisja: [7, 8.5, 9] }).klucz, 'okno');
  // spoza listy: powierzchnia po barwie i metaliczności
  assert.deepEqual(dobierzMaterial('rura_x', { barwa: [0.2, 0.098, 0.052], metal: 0.9, szorstkosc: 0.5 }), { klucz: 'miedz', regula: 'barwa' });
  assert.equal(dobierzMaterial('farba_biala', { barwa: [0.62, 0.6, 0.55], metal: 0, szorstkosc: 0.6 }).klucz.startsWith('pancerz'), true);
  assert.equal(dobierzMaterial('guma', { barwa: [0.02, 0.02, 0.02], metal: 0, szorstkosc: 0.85 }).klucz, 'kabel');
  assert.equal(MATERIALY[dobierzMaterial('blacha', { barwa: [0.4, 0.38, 0.35], metal: 0.8, szorstkosc: 0.5 }).klucz].rodzaj, 'metal');
  // nic nie wiadomo
  assert.equal(dobierzMaterial('', {}).regula, 'zapas');
  assert.ok(MATERIALY[dobierzMaterial(undefined).klucz]);
  // raport mówi, co na co poszło
  const dane = zbudujDaneModelu([
    pisarz().kostka(0, 0, 0, 1, 1, 1).prymityw('systemy__a', { nazwa: 'stal.001' }),
    pisarz().kostka(2, 0, 0, 3, 1, 1).prymityw('systemy__b', { nazwa: 'cos_nowego', barwa: [0.2, 0.1, 0.05], metal: 1, szorstkosc: 0.45 }),
  ], BEZ_DODATKOW);
  assert.deepEqual(dane.raport.materialy.map((m) => [m.zrodlo, m.klucz, m.regula, m.trojkaty]), [['cos_nowego', 'miedz', 'barwa', 12], ['stal.001', 'stal', 'dopisek', 12]]);
});

// ───────────────────────────────────────────── dane wierzchołka: rodzaj lica, ton, AO, układ płyty

test('rodzaj lica z normalnej: wierzch → LICO, ściana → BOK, spód → WNETRZE; ściana gładka → BOK', () => {
  assert.equal(rodzajLica(1), LICO.LICO);
  assert.equal(rodzajLica(0.71), LICO.LICO, 'połać 45° to wierzch');
  assert.equal(rodzajLica(0), LICO.BOK);
  assert.equal(rodzajLica(-0.2), LICO.BOK);
  assert.equal(rodzajLica(-1), LICO.WNETRZE);
  const dane = zbudujDaneModelu([pisarz().kostka(0, 0, 0, 10, 6, 4).prymityw('pancerz__k', 'pancerz')], BEZ_DODATKOW);
  const c = dane.czesci[0];
  assert.equal(c.idx.length / 3, 12);
  const ile = { [LICO.LICO]: 0, [LICO.BOK]: 0, [LICO.WNETRZE]: 0 };
  for (let v = 0; v < c.pos.length / 3; v++) {
    const nz = c.nor[v * 3 + 2], lico = c.dane[v * 4 + 3];
    assert.equal(lico, nz > 0.5 ? LICO.LICO : nz < -0.5 ? LICO.WNETRZE : LICO.BOK);
    ile[lico]++;
    assert.equal(c.dane[v * 4 + 1], 1, 'AO = 1 przed wypiekiem');
    assert.equal(c.dane[v * 4 + 2], 0, 'id płyty = 0');
  }
  assert.deepEqual(ile, { [LICO.LICO]: 4, [LICO.BOK]: 16, [LICO.WNETRZE]: 4 });
  sprawdzSpojnoscCzesci(c, 'kostka');

  // walec leżący (oś X), normalne gładkie po obwodzie, wierzchołki wspólne: cały płaszcz BOK — bez pasów lica i spodu
  const n = 16, pos = [], nor = [], idx = [];
  for (let i = 0; i < n; i++) {
    const k = (i / n) * Math.PI * 2, y = Math.cos(k), z = Math.sin(k);
    pos.push(...naGltf(0, 3 * y, 3 * z), ...naGltf(20, 3 * y, 3 * z));
    nor.push(...naGltf(0, y, z), ...naGltf(0, y, z));
  }
  // obieg tak, żeby ściany patrzyły na zewnątrz
  for (let i = 0; i < n; i++) { const a = i * 2, b = ((i + 1) % n) * 2; idx.push(a, b + 1, a + 1, a, b, b + 1); }
  const walec = { obiekt: 'systemy__rura', material: { nazwa: 'pancerzCiemny' }, pos: Float32Array.from(pos), nor: Float32Array.from(nor), idx: Uint32Array.from(idx) };
  const dw = zbudujDaneModelu([walec], BEZ_DODATKOW);
  assert.equal(dw.raport.geometria.trojkatyGladkie, n * 2);
  const cw = dw.czesci[0];
  assert.equal(cw.pos.length / 3, n * 2, 'wierzchołki gładkie nie są powielane');
  for (let v = 0; v < cw.pos.length / 3; v++) assert.equal(cw.dane[v * 4 + 3], LICO.BOK);
  sprawdzSpojnoscCzesci(cw, 'walec');
});

test('wierzchołek wspólny dla ścian o różnym rodzaju lica jest powielany (rodzaj nie interpoluje się przez „fazę”)', () => {
  // dwie prawie współpłaszczyznowe ściany po obu stronach progu wierzch / ściana (nz 0,42 i 0,28), wspólna krawędź,
  // wspólne wierzchołki z normalną uśrednioną (obie ściany „płaskie”: odchylenie normalnej ~4°)
  const kA = Math.acos(0.42), kB = Math.acos(0.28);
  const nA = [Math.sin(kA), 0, Math.cos(kA)], nB = [Math.sin(kB), 0, Math.cos(kB)];
  const sr = [nA[0] + nB[0], 0, nA[2] + nB[2]], dl = Math.hypot(...sr);
  const nS = sr.map((v) => v / dl);
  const pos = [...naGltf(-Math.cos(kA), 0, Math.sin(kA)), ...naGltf(0, 0, 0), ...naGltf(0, 1, 0), ...naGltf(Math.cos(kB), 0, -Math.sin(kB))];
  const nor = [...naGltf(...nA), ...naGltf(...nS), ...naGltf(...nS), ...naGltf(...nB)];
  const p = { obiekt: 'pancerz__x', material: { nazwa: 'pancerz' }, pos: Float32Array.from(pos), nor: Float32Array.from(nor), idx: Uint32Array.from([0, 1, 2, 1, 3, 2]) };
  const dane = zbudujDaneModelu([p], BEZ_DODATKOW);
  const c = dane.czesci[0];
  assert.equal(c.idx.length, 6);
  assert.equal(dane.raport.geometria.trojkatyGladkie, 0);
  sprawdzSpojnoscCzesci(c, 'dwa trójkąty');
  assert.equal(c.pos.length / 3, 6, 'dwa wierzchołki wspólne powielone');
  assert.deepEqual([c.dane[c.idx[0] * 4 + 3], c.dane[c.idx[3] * 4 + 3]], [LICO.LICO, LICO.BOK]);
  // kopie mają tę samą pozycję i normalną — cieniowanie zostaje gładkie, różni się tylko rodzaj lica
  const klucze = new Map();
  for (let v = 0; v < 6; v++) {
    const k = `${c.pos[v * 3]},${c.pos[v * 3 + 1]},${c.pos[v * 3 + 2]}|${c.nor[v * 3]},${c.nor[v * 3 + 1]},${c.nor[v * 3 + 2]}`;
    klucze.set(k, (klucze.get(k) || 0) + 1);
  }
  assert.deepEqual([...klucze.values()].sort(), [1, 1, 2, 2]);
});

test('ton: z COLOR_0 (przycięty dla pancerza), stała z haszu nazwy bez niego, zero dla emisji', () => {
  const kostka = () => pisarz().kostka(0, 0, 0, 2, 2, 2);
  const zTonem = (obiekt, material, t) => { const p = kostka().prymityw(obiekt, material); p.ton = new Float32Array(p.pos.length / 3).fill(t); return p; };
  const ton = (dane, i = 0) => Array.from({ length: dane.czesci[i].pos.length / 3 }, (_, v) => dane.czesci[i].dane[v * 4]);
  // z pliku
  for (const v of ton(zbudujDaneModelu([zTonem('systemy__a', 'stal', 0.5)], BEZ_DODATKOW))) blisko(v, 0.5, 1e-6);
  for (const v of ton(zbudujDaneModelu([zTonem('systemy__a', 'stal', -1)], BEZ_DODATKOW))) assert.equal(v, -1, 'metal: pełny zakres');
  // pancerz: ton ≤ −0,95 na ciemnej barwie to w materiale „farba pasa” — z pliku tam nie wpada
  for (const v of ton(zbudujDaneModelu([zTonem('pancerz__a', 'pancerzCiemny', -1)], BEZ_DODATKOW))) blisko(v, -TON_MAX_PANCERZA, 1e-6);
  for (const v of ton(zbudujDaneModelu([zTonem('pancerz__a', 'pancerz', 1)], BEZ_DODATKOW))) blisko(v, TON_MAX_PANCERZA, 1e-6);
  assert.ok(TON_MAX_PANCERZA < 0.95);
  // emisja: ton steruje jasnością lampki — zawsze 0
  for (const v of ton(zbudujDaneModelu([zTonem('emisja__a', 'lampaBiala', -1)], BEZ_DODATKOW))) assert.equal(v, 0);
  // bez COLOR_0: stała na obiekt, różna między obiektami, w zakresie tonów płyt okrętu próbnego (−1…1)
  const a = ton(zbudujDaneModelu([kostka().prymityw('systemy__plyta-a', 'stal')], BEZ_DODATKOW));
  const b = ton(zbudujDaneModelu([kostka().prymityw('systemy__plyta-b', 'stal')], BEZ_DODATKOW));
  assert.ok(a.every((v) => v === a[0]) && b.every((v) => v === b[0]), 'stała na obiekt');
  assert.notEqual(a[0], b[0]);
  blisko(a[0], Math.fround(tonZNazwy('systemy__plyta-a')), 0);
  const tony = Array.from({ length: 200 }, (_, i) => tonZNazwy(`pancerz__plyta-${i}`));
  assert.ok(tony.every((v) => v >= -1 && v < 1));
  assert.ok(Math.min(...tony) < -0.8 && Math.max(...tony) > 0.8, 'ton wypełnia zakres');
});

test('układ płyty (`uklad`): części pancerza niosą dane2 „płyta z rowkami w geometrii”, reszta bez dane2', () => {
  const pr = [
    pisarz().kostka(10, 20, 0, 40, 50, 6).prymityw('pancerz__plyta', 'pancerz'),
    pisarz().kostka(0, 0, -10, 5, 5, -5).prymityw('systemy__skrzynia', 'stal'),
  ];
  const bez = zbudujDaneModelu(pr, BEZ_DODATKOW);
  assert.ok(bez.czesci.every((c) => c.dane2 === undefined), 'domyślnie bez dane2');
  const dane = zbudujDaneModelu(pr, { ...BEZ_DODATKOW, uklad: true });
  const [p] = czescO(dane, 'pancerz', 'pancerz'), [s] = czescO(dane, 'systemy', 'stal');
  assert.equal(s.dane2, undefined);
  assert.equal(p.dane2.length, (p.pos.length / 3) * 4);
  for (let v = 0; v < p.pos.length / 3; v++) {
    const [x, y, z] = [p.pos[v * 3], p.pos[v * 3 + 1], p.pos[v * 3 + 2]];
    const [nx, ny, nz] = [Math.abs(p.nor[v * 3]), Math.abs(p.nor[v * 3 + 1]), Math.abs(p.nor[v * 3 + 2])];
    // rzut pudełkowy jak w materiale pancerza: z góry (x, y), ściana czołowa (y, z), burta (x, z)
    const uv = nz > 0.5 ? [x, y] : nx > 0.5 ? [y, z] : [x, z];
    assert.deepEqual([p.dane2[v * 4], p.dane2[v * 4 + 1]], uv);
    assert.equal(p.dane2[v * 4 + 2], DALEKO_OD_KRAWEDZI);
    assert.ok(p.dane2[v * 4 + 3] >= ZIARNO_BEZ_LINII && Number.isInteger(p.dane2[v * 4 + 3]), 'ziarno ≥ WZOR_BEZ_LINII: materiał nie rysuje własnych linii');
    assert.ok(ny >= 0);
  }
});

// ───────────────────────────────────────────── podział długich krawędzi

test('podział długich krawędzi: siatka zostaje zamknięta także na krawędziach twardych (powielone wierzchołki)', () => {
  const p = pisarz().kostka(-50, -30, -10, 50, 30, 10).prymityw('pancerz__k', 'pancerz');
  const u = naUkladOkretu(p.pos, p.nor, null);
  const s = podzielDlugieKrawedzie({ pos: u.pos, nor: u.nor, idx: p.idx }, 12);
  assert.ok(s.przejscia >= 3 && s.idx.length / 3 > 200, `przejść ${s.przejscia}, trójkątów ${s.idx.length / 3}`);
  // żadna krawędź nie jest dłuższa niż próg
  let najdl = 0;
  for (let i = 0; i < s.idx.length; i += 3) {
    for (let e = 0; e < 3; e++) {
      const a = s.idx[i + e] * 3, b = s.idx[i + (e + 1) % 3] * 3;
      najdl = Math.max(najdl, Math.hypot(s.pos[a] - s.pos[b], s.pos[a + 1] - s.pos[b + 1], s.pos[a + 2] - s.pos[b + 2]));
    }
  }
  assert.ok(najdl <= 12 + 1e-6, `najdłuższa krawędź ${najdl}`);
  // spójność: każda krawędź (po pozycjach) ma parę w przeciwną stronę — bez styków w T i szczelin
  const czesc = { pos: s.pos, idx: s.idx };
  assert.equal(krawedzieBezPary([czesc]), 0, 'krawędzie bez pary');
  blisko(objetosc(czesc), 100 * 60 * 20, 1e-2, 'objętość po podziale');
  // normalne środków: jak na ścianie
  for (let v = 0; v < s.pos.length / 3; v++) blisko(Math.hypot(s.nor[v * 3], s.nor[v * 3 + 1], s.nor[v * 3 + 2]), 1, 1e-6, 'normalna jednostkowa');
  // wejście nietknięte, próg 0 = bez zmian
  assert.equal(u.pos.length, 24 * 3);
  const bez = podzielDlugieKrawedzie({ pos: u.pos, nor: u.nor, idx: p.idx }, 0);
  assert.equal(bez.idx, p.idx);
  assert.equal(bez.przejscia, 0);
});

test('podział: decyzja zależy tylko od krawędzi — trójkąty o różnych kształtach przy wspólnej krawędzi dzielą ją tak samo', () => {
  // długi wąski trójkąt (belka) obok dużego: wspólna krawędź długości 40, wierzchołki powielone (twarda krawędź)
  const pos = Float32Array.from([0, 0, 0, 40, 0, 0, 20, 1, 0, /* drugi, pod spodem */ 40, 0, 0, 0, 0, 0, 20, -30, 0]);
  const nor = Float32Array.from([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]);
  const s = podzielDlugieKrawedzie({ pos, nor, idx: Uint32Array.from([0, 1, 2, 3, 4, 5]), ton: Float32Array.from([1, 1, 1, -1, -1, -1]) }, 12);
  // punkty na wspólnej krawędzi y = 0: każdy występuje w obu trójkątach (ton +1 i −1)
  const naKrawedzi = new Map();
  for (let v = 0; v < s.pos.length / 3; v++) {
    if (s.pos[v * 3 + 1] !== 0) continue;
    const k = s.pos[v * 3];
    naKrawedzi.set(k, (naKrawedzi.get(k) || 0) | (s.ton[v] > 0 ? 1 : 2));
  }
  assert.ok(naKrawedzi.size >= 5, `punktów na krawędzi ${naKrawedzi.size}`);
  for (const [x, maska] of naKrawedzi) assert.equal(maska, 3, `punkt x = ${x} tylko po jednej stronie krawędzi (styk w T)`);
  // ton środka = średnia końców (tu stała po każdej stronie)
  assert.ok(Array.from(s.ton).every((t) => t === 1 || t === -1));
});

test('podział w adapterze: progi per warstwa, liczby przed i po w raporcie', () => {
  assert.deepEqual(Object.keys(PODZIAL_DOMYSLNY).sort(), [...WARSTWY_GLB].sort());
  const pr = [
    pisarz().kostka(-50, -30, 0, 50, 30, 10).prymityw('pancerz__plyta', 'pancerz'),
    pisarz().kostka(-50, -30, -20, 50, 30, -10).prymityw('szkielet__rama', 'stalCiemna'),
  ];
  const dane = zbudujDaneModelu(pr, { dwustronne: false, lampy: false });
  const r = dane.raport;
  assert.deepEqual(r.podzial.progi, { ...PODZIAL_DOMYSLNY });
  assert.equal(r.warstwy.pancerz.trojkatyPrzed, 12);
  assert.equal(r.warstwy.szkielet.trojkatyPrzed, 12);
  assert.ok(r.warstwy.pancerz.trojkaty > r.warstwy.szkielet.trojkaty && r.warstwy.szkielet.trojkaty > 12, 'pancerz dzielony gęściej niż szkielet');
  assert.equal(r.trojkaty, dane.czesci.reduce((s, c) => s + c.idx.length / 3, 0));
  assert.equal(r.wierzcholki, dane.czesci.reduce((s, c) => s + c.pos.length / 3, 0));
  assert.equal(krawedzieBezPary(dane.czesci), 0, 'obie bryły zamknięte po podziale');
  // jedna liczba = próg dla wszystkich warstw; 0 = bez podziału
  assert.equal(zbudujDaneModelu(pr, { ...BEZ_DODATKOW, podzial: 0 }).raport.trojkaty, 24);
  // po podziale wypiek AO ma gdzie siedzieć: wierzchołki w środku wierzchu płyty i przy jej krawędzi
  const st = wypieczAO(dane);
  assert.equal(st.wierzcholki, r.wierzcholki);
  for (const c of dane.czesci) for (let v = 0; v < c.pos.length / 3; v++) assert.ok(c.dane[v * 4 + 1] >= 0 && c.dane[v * 4 + 1] <= 1);
});

// ───────────────────────────────────────────── ściany dwustronne

test('ściany dwustronne: bryła zamknięta na lewą stronę odwrócona, otwarta dostaje kopie tyłem, dobra zostaje', () => {
  const siatka = (p) => { const u = naUkladOkretu(p.pos, p.nor, null); return { pos: u.pos, nor: u.nor, idx: p.idx }; };
  // dobra kostka — bez zmian (te same tablice)
  const dobra = siatka(pisarz().kostka(0, 0, 0, 2, 3, 4).prymityw('x', 'stal'));
  const d0 = scianyDwustronne(dobra);
  assert.equal(d0.idx, dobra.idx);
  assert.deepEqual([d0.bryly, d0.otwarte, d0.odwrocone, d0.trojkatyPowielone], [1, 0, 0, 0]);
  // kostka na lewą stronę — odwrócona w całości, bez kopii
  const lewa = siatka(pisarz().kostka(0, 0, 0, 2, 3, 4, true).prymityw('x', 'stal'));
  blisko(objetosc(lewa), -24, 1e-4);
  const d1 = scianyDwustronne(lewa);
  assert.deepEqual([d1.bryly, d1.otwarte, d1.odwrocone, d1.trojkatyPowielone, d1.trojkatyOdwrocone], [1, 0, 1, 0, 12]);
  assert.equal(d1.idx.length, 36);
  blisko(objetosc(d1), 24, 1e-4, 'objętość po odwróceniu');
  // blacha (jedna ściana) — dwa trójkąty + dwie kopie tyłem z przeciwną normalną
  const blacha = siatka(pisarz().sciana([[0, 0, 5], [4, 0, 5], [4, 3, 5], [0, 3, 5]]).prymityw('x', 'stal'));
  const d2 = scianyDwustronne(blacha);
  assert.deepEqual([d2.bryly, d2.otwarte, d2.trojkatyPowielone], [1, 1, 2]);
  assert.equal(d2.idx.length, 12);
  let gora = 0, dol = 0;
  for (let i = 0; i < d2.idx.length; i += 3) {
    const f = normalnaTrojkata(d2.pos, d2.idx[i], d2.idx[i + 1], d2.idx[i + 2]);
    if (f[2] > 0) gora++; else dol++;
    for (let e = 0; e < 3; e++) assert.ok(f[2] * d2.nor[d2.idx[i + e] * 3 + 2] > 0, 'normalna po stronie ściany');
  }
  assert.deepEqual([gora, dol], [2, 2]);
  // dwie bryły stykające się samym wierzchołkiem zostają osobne: jedna dobra, druga na lewą stronę
  const dwie = siatka(pisarz().kostka(0, 0, 0, 1, 1, 1).kostka(1, 1, 1, 2, 2, 2, true).prymityw('x', 'stal'));
  const d3 = scianyDwustronne(dwie);
  assert.deepEqual([d3.bryly, d3.otwarte, d3.odwrocone, d3.trojkatyOdwrocone, d3.trojkatyPowielone], [2, 0, 1, 12, 0]);
  blisko(objetosc(d3), 2, 1e-5, 'obie kostki na zewnątrz');
  // kostka bez wieka = bryła otwarta: wszystkie ściany z kopiami
  const bezWieka = pisarz();
  bezWieka.kostka(0, 0, 0, 2, 2, 2);
  const pw = bezWieka.prymityw('x', 'stal');
  pw.idx = pw.idx.subarray(6);                       // bez górnej ściany
  const d4 = scianyDwustronne(siatka(pw));
  assert.deepEqual([d4.otwarte, d4.trojkatyPowielone], [1, 10]);
});

test('ściany dwustronne: normalna z pliku po złej stronie ściany jest poprawiana (bez czarnych klinów)', () => {
  // ściana zwrócona w górę kolejnością wierzchołków, a normalna w pliku w dół
  const p = pisarz().sciana([[0, 0, 5], [4, 0, 5], [4, 3, 5], [0, 3, 5]], [0, 0, -1]).prymityw('pancerz__x', { nazwa: 'pancerz', dwustronny: true });
  const dane = zbudujDaneModelu([p], { podzial: 0, lampy: false });
  assert.equal(dane.raport.dwustronne.normalnePrzeciwne, 2);
  assert.equal(dane.raport.geometria.normalnaPrzeciwNawinieciu, 0);
  assert.equal(dane.raport.trojkaty, 4);
  sprawdzSpojnoscCzesci(dane.czesci[0], 'blacha ze złą normalną');
  // materiał jednostronny w pliku albo opcja wyłączona — geometria zostaje jak w pliku
  const jedn = pisarz().sciana([[0, 0, 5], [4, 0, 5], [4, 3, 5], [0, 3, 5]]).prymityw('pancerz__x', { nazwa: 'pancerz', dwustronny: false });
  assert.equal(zbudujDaneModelu([jedn], { podzial: 0 }).raport.trojkaty, 2);
  const dwu = pisarz().sciana([[0, 0, 5], [4, 0, 5], [4, 3, 5], [0, 3, 5]]).prymityw('pancerz__x', { nazwa: 'pancerz', dwustronny: true });
  assert.equal(zbudujDaneModelu([dwu], { podzial: 0, dwustronne: false }).raport.trojkaty, 2);
  assert.equal(zbudujDaneModelu([dwu], { podzial: 0 }).raport.trojkaty, 4);
  // kopie dzielą się tak samo jak oryginał: po podziale każda krawędź blachy ma parę (przód + tył = powierzchnia zamknięta)
  const duza = pisarz().sciana([[0, 0, 5], [60, 0, 5], [60, 40, 5], [0, 40, 5]]).prymityw('pancerz__x', { nazwa: 'pancerz', dwustronny: true });
  const dd = zbudujDaneModelu([duza], { lampy: false });
  assert.ok(dd.raport.trojkaty > 40);
  assert.equal(krawedzieBezPary(dd.czesci), 0);
});

// ───────────────────────────────────────────── fazy

test('fazy: wąska pochyła ściana płyty → FAZA, szeroka połać → LICO; liczy się ściana, nie trójkąt', () => {
  // płyta: wierzch 40 × 20 na z = 10, przy krawędzi +y faza 2 × 2 (szerokość po spadku 2,83), przy −y połać 12 × 6
  const p = pisarz()
    .sciana([[0, 0, 10], [40, 0, 10], [40, 20, 10], [0, 20, 10]])
    .sciana([[0, 20, 10], [40, 20, 10], [40, 22, 8], [0, 22, 8]])
    .sciana([[0, -12, 4], [40, -12, 4], [40, 0, 10], [0, 0, 10]])
    .prymityw('pancerz__plyta', 'pancerz');
  const u = naUkladOkretu(p.pos, p.nor, null);
  assert.deepEqual(Array.from(wykryjFazy(u.pos, u.nor, p.idx)), [0, 0, 1, 1, 0, 0]);
  assert.deepEqual(Array.from(wykryjFazy(u.pos, u.nor, p.idx, 20)), [0, 0, 1, 1, 1, 1], 'próg szerokości jest parametrem');
  assert.ok(FAZA_SZER_MAX >= 3 && FAZA_SZER_MAX <= 6);
  // po podziale połaci jej wąskie trójkąty dalej są połacią (ściana = składowa spójna)
  const dane = zbudujDaneModelu([p], { ...BEZ_DODATKOW, podzial: 5, fazy: true });
  const c = dane.czesci[0];
  let fazy = 0;
  for (let i = 0; i < c.idx.length; i += 3) {
    const a = c.idx[i], lico = c.dane[a * 4 + 3];
    const f = normalnaTrojkata(c.pos, a, c.idx[i + 1], c.idx[i + 2]), nz = f[2] / Math.hypot(...f);
    const y = (c.pos[a * 3 + 1] + c.pos[c.idx[i + 1] * 3 + 1] + c.pos[c.idx[i + 2] * 3 + 1]) / 3;
    if (y > 20) { assert.equal(lico, LICO.FAZA, 'faza'); fazy++; } else assert.equal(lico, LICO.LICO, nz > 0.99 ? 'wierzch' : 'połać');
  }
  assert.equal(dane.raport.geometria.trojkatyFaz, fazy);
  assert.ok(fazy >= 2);
  sprawdzSpojnoscCzesci(c, 'płyta z fazą');
  // fazy tylko na materiałach rodzaju pancerz i tylko na życzenie
  assert.equal(zbudujDaneModelu([p], BEZ_DODATKOW).raport.geometria.trojkatyFaz, 0);
  const metal = { ...p, obiekt: 'systemy__x', material: { nazwa: 'stal' } };
  assert.equal(zbudujDaneModelu([metal], { ...BEZ_DODATKOW, fazy: true }).raport.geometria.trojkatyFaz, 0);
});

// ───────────────────────────────────────────── lampy

test('lampy: element warstwy emisja stojący na pancerzu przechodzi do warstwy płyty, lampka na burcie zostaje', () => {
  blisko(odlegloscOdTrojkata2(0.25, 0.25, 3, 0, 0, 0, 1, 0, 0, 0, 1, 0), 9, 1e-9, 'nad wnętrzem trójkąta');
  blisko(odlegloscOdTrojkata2(-3, -4, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0), 25, 1e-9, 'przy wierzchołku');
  blisko(odlegloscOdTrojkata2(0.5, -2, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0), 4, 1e-9, 'przy krawędzi');
  const pr = [
    pisarz().kostka(-20, -20, 20, 20, 20, 30).prymityw('pancerz__plyta', 'pancerz'),
    pisarz().kostka(-20, -20, -10, 20, 20, 10).prymityw('systemy__kadlub', 'maszynownia'),
    // dwie lampki w jednym prymitywie: na wierzchu płyty i na ścianie kadłuba (pod okapem płyty, 5 j. od niej)
    pisarz().kostka(-1, -1, 30, 1, 1, 30.6).kostka(5, -20.4, 3, 7, -20, 4).prymityw('emisja__lampy', 'lampaBiala'),
    // żar daleko od wszystkiego
    pisarz().kostka(-40, -2, -2, -39, 2, 2).prymityw('emisja__dysza', 'zar'),
  ];
  const dane = zbudujDaneModelu(pr, { podzial: 0, dwustronne: false });
  assert.deepEqual(dane.raport.lampy, { elementy: 3, przypiete: 1, trojkaty: 12, doWarstw: { pancerz: 1 } });
  const [naPlycie] = czescO(dane, 'pancerz', 'lampaBiala'), [naBurcie] = czescO(dane, 'emisja', 'lampaBiala'), [zar] = czescO(dane, 'emisja', 'zar');
  assert.equal(naPlycie.idx.length / 3, 12);
  assert.equal(naBurcie.idx.length / 3, 12);
  assert.equal(zar.idx.length / 3, 12);
  assert.ok(Math.min(...Array.from({ length: naPlycie.pos.length / 3 }, (_, v) => naPlycie.pos[v * 3 + 2])) >= 30, 'do pancerza poszła lampka z wierzchu płyty');
  assert.ok(Math.max(...Array.from({ length: naBurcie.pos.length / 3 }, (_, v) => naBurcie.pos[v * 3 + 2])) <= 4);
  // opcja wyłączona: wszystko zostaje w warstwie z nazwy
  const bez = zbudujDaneModelu(pr, BEZ_DODATKOW);
  assert.equal(bez.raport.lampy, null);
  assert.equal(czescO(bez, 'pancerz', 'lampaBiala').length, 0);
  assert.equal(czescO(bez, 'emisja', 'lampaBiala')[0].idx.length / 3, 24);
});

// ───────────────────────────────────────────── naklejki

test('naklejki: maska alfy → prostokąty ciemnej farby położone na płycie pod naklejką', () => {
  const plyta = pisarz().kostka(0, 0, 0, 40, 20, 10).kostka(20, 0, 10, 40, 20, 12).prymityw('pancerz__plyta', 'pancerz');
  // naklejka 8 × 4 j. nad płytą (z = 14,1), środek na progu podniesionego panelu (x = 20): u wzdłuż +x, v wzdłuż −y
  const pos = [...naGltf(16, 12, 14.1), ...naGltf(24, 12, 14.1), ...naGltf(24, 8, 14.1), ...naGltf(16, 8, 14.1)];
  const uv = [0, 0, 1, 0, 1, 1, 0, 1];
  // maska 8 × 4: zapalona lewa górna ćwiartka (4 × 2 teksele) i jeden teksel w prawym dolnym rogu
  const alfa = new Uint8Array(32);
  for (let y = 0; y < 2; y++) for (let x = 0; x < 4; x++) alfa[y * 8 + x] = 255;
  alfa[3 * 8 + 7] = 255;
  const naklejka = { obiekt: 'detal__naklejka-00-napis', pos: Float32Array.from(pos), uv: Float32Array.from(uv), maska: { szer: 8, wys: 4, alfa } };
  const prNaklejki = { obiekt: naklejka.obiekt, material: { nazwa: 'naklejkaTerraNova', alfa: true }, pos: naklejka.pos, nor: null, idx: Uint32Array.from([0, 1, 2, 0, 2, 3]) };
  const dane = zbudujDaneModelu([plyta, prNaklejki], { ...BEZ_DODATKOW, naklejki: [naklejka], oczkoNaklejek: 1 });
  const r = dane.raport.naklejki;
  assert.equal(r.naklejki, 1);
  assert.equal(r.komorki, 9);
  assert.ok(MATERIALY[r.material], 'materiał naklejki jest w MATERIALY');
  assert.notEqual(MATERIALY[r.material].rodzaj, 'emisja');
  const [c] = dane.czesci.filter((q) => q.warstwa === 'detal');
  assert.equal(c.material, r.material);
  assert.equal(c.nosnik, 'pancerz', 'w rozbiorze jedzie z płytą');
  assert.equal(c.dane2, undefined, 'bez układu płyty — farba nie jest przecierana');
  assert.equal(c.idx.length / 3, r.trojkaty);
  // lewa ćwiartka leży na płycie bazowej (z = 10), teksel w rogu na podniesionym panelu (z = 12) — tuż nad powierzchnią
  let poleNisko = 0, poleWysoko = 0;
  for (let i = 0; i < c.idx.length; i += 3) {
    const a = c.idx[i], b = c.idx[i + 1], d = c.idx[i + 2];
    const f = normalnaTrojkata(c.pos, a, b, d);
    assert.ok(f[2] > 0, 'prostokąty zwrócone w górę');
    const z = c.pos[a * 3 + 2];
    if (Math.abs(z - 10.05) < 0.051) poleNisko += f[2] / 2; else if (Math.abs(z - 12.05) < 0.051) poleWysoko += f[2] / 2; else assert.fail(`wysokość farby ${z}`);
  }
  blisko(poleNisko, 4 * 2, 1e-4, 'pole ćwiartki');
  blisko(poleWysoko, 1, 1e-4, 'pole teksela w rogu');
  for (let v = 0; v < c.pos.length / 3; v++) { assert.equal(c.nor[v * 3 + 2], 1); assert.equal(c.dane[v * 4 + 3], LICO.LICO); assert.equal(c.dane[v * 4 + 1], 1); }
  // ćwiartka: x 16…20, y 10…12 (v = 0 to górny wiersz obrazu = krawędź y = 12)
  const xs = [], ys = [];
  for (let v = 0; v < c.pos.length / 3; v++) if (c.pos[v * 3 + 2] < 11) { xs.push(c.pos[v * 3]); ys.push(c.pos[v * 3 + 1]); }
  assert.deepEqual([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], [16, 20, 10, 12]);
  // prymityw naklejki nie trafia do części jako płaszczyzna; bez masek jest wypisany jako pominięty
  assert.equal(dane.raport.pominiete.length, 0);
  const bezMasek = zbudujDaneModelu([plyta, prNaklejki], BEZ_DODATKOW);
  assert.equal(bezMasek.raport.pominiete.length, 1);
  assert.equal(bezMasek.czesci.filter((q) => q.warstwa === 'detal').length, 0);
  // naklejka poza płytą: komórki bez płyty pod spodem zostają puste
  const obok = { ...naklejka, pos: Float32Array.from([...naGltf(100, 12, 14.1), ...naGltf(108, 12, 14.1), ...naGltf(108, 8, 14.1), ...naGltf(100, 8, 14.1)]) };
  const w = naklejkiNaCzesci([obok], dane.czesci, { oczko: 1 });
  assert.equal(w.czesci.length, 0);
  assert.equal(w.raport.bezPlyty, 9);
  assert.equal(naklejkiNaCzesci([{ ...naklejka, maska: null }], dane.czesci).raport.pominiete.length, 1);
});

// ───────────────────────────────────────────── szkielet, spec, całość

test('szkielet.json → semantyka.szkielet z kontraktu (węzły Float32Array, belki z klasą i masą)', () => {
  const json = {
    wezly: [[0, 0, 0], [10, 0, 0], [10, 5, 3]],
    belki: [
      { a: 0, b: 1, klasa: 'glowna', masa: 'zab', przekroj: { rodzaj: 'skrzynka', w: 6, h: 6 } },
      { a: 1, b: 2, klasa: 'drugorzedna', masa: 'zab', przekroj: { rodzaj: 'dwuteownik', w: 3.8, h: 5 } },
      { a: 2, b: 7, klasa: 'x', masa: 'y' }, { a: 1, b: 1 },
    ],
    przekroje: { glowna: 6 }, skladoweSpojne: 1,
  };
  const s = szkieletZJson(json);
  assert.ok(s.wezly instanceof Float32Array);
  assert.deepEqual(Array.from(s.wezly), [0, 0, 0, 10, 0, 0, 10, 5, 3], 'układ okrętu — bez przeliczania');
  assert.deepEqual(s.belki.map((b) => [b.a, b.b, b.klasa, b.masa]), [[0, 1, 'glowna', 'zab'], [1, 2, 'drugorzedna', 'zab']], 'belki z indeksem poza węzłami i zerowe odpadają');
  assert.equal(szkieletZJson(null), null);
  assert.equal(szkieletZJson({ wezly: [[0, 0, 'x']], belki: [] }), null);
  const dane = zbudujDaneModelu([pisarz().kostka(0, 0, 0, 1, 1, 1).prymityw('szkielet__k', 'stalCiemna')], { ...BEZ_DODATKOW, szkielet: json });
  assert.equal(dane.semantyka.szkielet.belki.length, 2);
  assert.deepEqual(dane.raport.szkielet, { wezly: 3, belki: 2 });
  const bez = zbudujDaneModelu([pisarz().kostka(0, 0, 0, 1, 1, 1).prymityw('szkielet__k', 'stalCiemna')], BEZ_DODATKOW);
  assert.deepEqual(Object.keys(bez.semantyka).sort(), ['gniazda', 'masy', 'plyty', 'rowy', 'wregi']);
});

/** Mały okręt: kadłub, płyta z okapem, belka, lampka — w układzie Blendera eksportu (dziób +X, lewa burta +Y). */
function okretProbny() {
  return [
    pisarz().kostka(-100, -40, -30, 100, 40, 20).prymityw('systemy__kadlub', { nazwa: 'maszynownia', dwustronny: true }),
    pisarz().kostka(-80, -44, 20, 90, 44, 30).prymityw('pancerz__plyta-glowna', { nazwa: 'pancerz', dwustronny: true }),
    pisarz().kostka(-60, 10, 30, -20, 40, 52).prymityw('pancerz__nadbudowka', { nazwa: 'pancerzNadbudowka', dwustronny: true }),
    pisarz().kostka(-90, -2, -34, 95, 2, -30).prymityw('szkielet__kil', { nazwa: 'stalCiemna', dwustronny: true }),
    pisarz().kostka(88, 43, 30, 89, 44, 30.5).prymityw('emisja__lampy', { nazwa: 'lampaCzerwona', dwustronny: true }),
    pisarz().sciana([[-104, -6, -6], [-104, 6, -6], [-104, 6, 6], [-104, -6, 6]]).prymityw('emisja__dysze', { nazwa: 'zar', dwustronny: true }),
  ];
}

test('całość: OkretDane zgodne z kontraktem — warstwy, materiały, tablice, pudło, spec, dziób i lewa burta na miejscu', () => {
  const dane = zbudujDaneModelu(okretProbny(), { klucz: 'glb:proba', uklad: true, fazy: true });
  assert.deepEqual(Object.keys(dane).sort(), ['bounds', 'czesci', 'raport', 'semantyka', 'spec']);
  for (const c of dane.czesci) {
    assert.ok(WARSTWY.includes(c.warstwa) && c.warstwa !== 'rdzen');
    assert.ok(MATERIALY[c.material], c.material);
    const n = c.pos.length / 3;
    assert.ok(c.pos instanceof Float32Array && c.nor instanceof Float32Array && c.idx instanceof Uint32Array && c.dane instanceof Float32Array);
    assert.ok(Number.isInteger(n) && c.nor.length === n * 3 && c.dane.length === n * 4 && c.idx.length % 3 === 0 && c.idx.length > 0);
    if (c.dane2) assert.equal(c.dane2.length, n * 4);
    assert.equal(!!c.dane2, MATERIALY[c.material].rodzaj === 'pancerz', `${c.warstwa}/${c.material}: dane2 tylko na pancerzu`);
    for (let i = 0; i < c.idx.length; i++) assert.ok(c.idx[i] < n);
    for (let v = 0; v < n; v++) {
      blisko(Math.hypot(c.nor[v * 3], c.nor[v * 3 + 1], c.nor[v * 3 + 2]), 1, 1e-5, 'normalna jednostkowa');
      assert.ok(c.dane[v * 4] >= -1 && c.dane[v * 4] <= 1 && [0, 1, 2, 3, 4].includes(c.dane[v * 4 + 3]));
    }
    sprawdzSpojnoscCzesci(c, `${c.warstwa}/${c.material}`);
  }
  // części w kolejności warstw kontraktu
  const kolej = dane.czesci.map((c) => WARSTWY.indexOf(c.warstwa));
  assert.deepEqual(kolej, kolej.slice().sort((a, b) => a - b));
  // pudło: dziób +X (lampka dziobowa i płyta do x = 90…100), rufa −X (dysza −104), lewa burta +Y, góra +Z
  assert.deepEqual(dane.bounds.min, [-104, -44, -34]);
  assert.deepEqual(dane.bounds.max, [100, 44, 52]);
  const [lampa] = dane.czesci.filter((c) => c.material === 'lampaCzerwona');
  assert.equal(lampa.warstwa, 'pancerz', 'lampka z wierzchu płyty poszła z płytą');
  assert.ok(lampa.pos[0] > 80 && lampa.pos[1] > 40, 'czerwona lampka: dziób, LEWA burta (+Y)');
  // spec: wymiary z pudła, pokład = wierzch płyty głównej (większe pole niż dach nadbudówki)
  const s = dane.spec;
  assert.equal(s.klucz, 'glb:proba');
  assert.deepEqual([s.L, s.W, s.zKil, s.zPoklad, s.H], [204, 88, -34, 30, 64]);
  assert.ok(s.glebokoscRowu > 0 && s.glebokoscRowu < s.H);
  assert.ok(Object.isFrozen(s));
  assert.equal(dane.raport.zPoklad, 30);
  assert.deepEqual(dane.raport.pudlo, { min: [-104, -44, -34], max: [100, 44, 52] });
  // żar dyszy (jedna ściana, materiał dwustronny) widać z obu stron
  const [zar] = czescO(dane, 'emisja', 'zar');
  assert.equal(zar.idx.length / 3, 4);
  assert.equal(dane.raport.obiekty, 6);
  assert.equal(dane.raport.bezWarstwy.length, 0);
  // AO z toru okrętów generatora przyjmuje te dane
  const ao = wypieczAO(dane);
  assert.equal(ao.wierzcholki, dane.raport.wierzcholki);
  assert.ok(ao.min < 0.9 && ao.srednia > 0.3, `AO: min ${ao.min}, średnia ${ao.srednia}`);
});

test('determinizm: te same prymitywy → te same bajty części, spec i raport', () => {
  const o = { klucz: 'glb:proba', uklad: true, fazy: true };
  const a = zbudujDaneModelu(okretProbny(), o), b = zbudujDaneModelu(okretProbny(), o);
  assert.equal(a.czesci.length, b.czesci.length);
  for (let i = 0; i < a.czesci.length; i++) {
    const x = a.czesci[i], y = b.czesci[i];
    assert.equal(`${x.warstwa}/${x.material}/${x.nosnik || ''}`, `${y.warstwa}/${y.material}/${y.nosnik || ''}`);
    for (const pole of ['pos', 'nor', 'idx', 'dane', 'dane2']) {
      if (!x[pole]) { assert.equal(y[pole], undefined); continue; }
      assert.deepEqual(Buffer.from(x[pole].buffer, x[pole].byteOffset, x[pole].byteLength), Buffer.from(y[pole].buffer, y[pole].byteOffset, y[pole].byteLength), `część ${i} pole ${pole}`);
    }
  }
  assert.deepEqual(a.spec, b.spec);
  assert.deepEqual(a.raport, b.raport);
  // wejście nie jest zmieniane
  const pr = okretProbny(), kopia = pr.map((p) => ({ pos: p.pos.slice(), nor: p.nor.slice(), idx: p.idx.slice() }));
  zbudujDaneModelu(pr, o);
  pr.forEach((p, i) => { assert.deepEqual(p.pos, kopia[i].pos); assert.deepEqual(p.nor, kopia[i].nor); assert.deepEqual(p.idx, kopia[i].idx); });
});

test('prymityw bez normalnych i bez indeksów: normalne płaskie z trójkątów; puste wejście nie wywraca adaptera', () => {
  const p = pisarz().kostka(0, 0, 0, 2, 2, 2).prymityw('systemy__k', 'stal');
  const rozwiniete = new Float32Array(p.idx.length * 3);
  for (let i = 0; i < p.idx.length; i++) rozwiniete.set(p.pos.subarray(p.idx[i] * 3, p.idx[i] * 3 + 3), i * 3);
  const dane = zbudujDaneModelu([{ obiekt: 'systemy__k', material: { nazwa: 'stal' }, pos: rozwiniete, nor: null, idx: null }], BEZ_DODATKOW);
  assert.equal(dane.raport.geometria.prymitywyBezNormalnych, 1);
  assert.equal(dane.raport.trojkaty, 12);
  blisko(objetosc(dane.czesci[0]), 8, 1e-5);
  sprawdzSpojnoscCzesci(dane.czesci[0], 'bez normalnych');
  const pusto = zbudujDaneModelu([], {});
  assert.equal(pusto.czesci.length, 0);
  assert.deepEqual(pusto.bounds, { min: [-1, -1, -1], max: [1, 1, 1] });
  assert.ok(pusto.spec.zPoklad > pusto.spec.zKil);
  assert.equal(zbudujDaneModelu([{ obiekt: 'x', pos: new Float32Array(3) }]).raport.pominiete[0].powod, 'brak geometrii');
});

// ───────────────────────────────────────────── loader three na pliku GLB złożonym w teście

/** Minimalny GLB: węzły z siatkami (POSITION, NORMAL, COLOR_0 opcjonalnie, indeksy u16), materiały z nazwami. */
function zlozGlb({ wezly, materialy }) {
  const kawalki = [], bufferViews = [], accessors = [], meshes = [], nodes = [];
  let dl = 0;
  const dodaj = (typ, tablica, target) => {
    const bajty = Buffer.from(tablica.buffer, tablica.byteOffset, tablica.byteLength);
    const wyrownanie = (4 - (bajty.length % 4)) % 4;
    bufferViews.push({ buffer: 0, byteOffset: dl, byteLength: bajty.length, ...(target ? { target } : {}) });
    kawalki.push(bajty, Buffer.alloc(wyrownanie));
    dl += bajty.length + wyrownanie;
    return bufferViews.length - 1;
  };
  for (const w of wezly) {
    const prymitywy = w.prymitywy.map((p) => {
      const pos = Float32Array.from(p.pos), nor = Float32Array.from(p.nor), idx = Uint16Array.from(p.idx);
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < pos.length; i++) { min[i % 3] = Math.min(min[i % 3], pos[i]); max[i % 3] = Math.max(max[i % 3], pos[i]); }
      const attributes = {};
      accessors.push({ bufferView: dodaj('pos', pos, 34962), componentType: 5126, count: pos.length / 3, type: 'VEC3', min, max });
      attributes.POSITION = accessors.length - 1;
      accessors.push({ bufferView: dodaj('nor', nor, 34962), componentType: 5126, count: nor.length / 3, type: 'VEC3' });
      attributes.NORMAL = accessors.length - 1;
      if (p.kolor) {
        const kol = Uint16Array.from(p.kolor.map((v) => Math.round(v * 65535)));
        accessors.push({ bufferView: dodaj('kol', kol, 34962), componentType: 5123, normalized: true, count: kol.length / 4, type: 'VEC4' });
        attributes.COLOR_0 = accessors.length - 1;
      }
      accessors.push({ bufferView: dodaj('idx', idx, 34963), componentType: 5123, count: idx.length, type: 'SCALAR' });
      return { attributes, indices: accessors.length - 1, material: p.material };
    });
    meshes.push({ name: w.siatka, primitives: prymitywy });
    nodes.push({ name: w.nazwa, mesh: meshes.length - 1, ...(w.translation ? { translation: w.translation } : {}) });
  }
  const json = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, materials: materialy, accessors, bufferViews, buffers: [{ byteLength: dl }] };
  let j = Buffer.from(JSON.stringify(json), 'utf8');
  j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)]);
  const bin = Buffer.concat(kawalki);
  const naglowek = Buffer.alloc(12);
  naglowek.writeUInt32LE(0x46546c67, 0); naglowek.writeUInt32LE(2, 4); naglowek.writeUInt32LE(12 + 8 + j.length + 8 + bin.length, 8);
  const nj = Buffer.alloc(8); nj.writeUInt32LE(j.length, 0); nj.writeUInt32LE(0x4e4f534a, 4);
  const nb = Buffer.alloc(8); nb.writeUInt32LE(bin.length, 0); nb.writeUInt32LE(0x004e4942, 4);
  const calosc = Buffer.concat([naglowek, nj, j, nb, bin]);
  return calosc.buffer.slice(calosc.byteOffset, calosc.byteOffset + calosc.byteLength);
}

test('loader: GLB z three → prymitywy (nazwa obiektu z węzła, materiał, COLOR_0, macierz) → OkretDane', async () => {
  const plyta = pisarz().kostka(0, 0, 0, 10, 6, 2);
  const pp = plyta.prymityw('', '');
  const lampa = pisarz().kostka(4, 2, 2, 5, 3, 2.4).prymityw('', '');
  const glb = zlozGlb({
    materialy: [
      { name: 'pancerz', doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [0.6, 0.545, 0.445, 1], metallicFactor: 0, roughnessFactor: 0.5 } },
      { name: 'stal.001', pbrMetallicRoughness: { baseColorFactor: [0.4, 0.38, 0.35, 1], metallicFactor: 0.6, roughnessFactor: 0.5 } },
      { name: 'swiatlo', emissiveFactor: [1, 0.08, 0.04], pbrMetallicRoughness: { baseColorFactor: [0.02, 0, 0, 1], metallicFactor: 0, roughnessFactor: 0.3 } },
    ],
    wezly: [
      // obiekt o dwóch materiałach: three robi z niego grupę z dziećmi nazwanymi po DANYCH siatki („burta.001”)
      { nazwa: 'pancerz__plyta-zab', siatka: 'burta.001', translation: [100, 5, -20], prymitywy: [
        { pos: pp.pos, nor: pp.nor, idx: pp.idx.subarray(0, 18), material: 0, kolor: Array.from({ length: pp.pos.length / 3 }, () => [0.75, 0.75, 0.75, 1]).flat() },
        { pos: pp.pos, nor: pp.nor, idx: pp.idx.subarray(18), material: 1 },
      ] },
      { nazwa: 'emisja__lampy-pokladu', siatka: 'lampy.001', translation: [100, 5, -20], prymitywy: [{ pos: lampa.pos, nor: lampa.nor, idx: lampa.idx, material: 2 }] },
    ],
  });
  const scena = await parsujGlb(glb);
  const { prymitywy, naklejki } = prymitywyZeSceny(scena);
  assert.equal(naklejki.length, 0);
  assert.deepEqual(prymitywy.map((p) => [p.obiekt, p.material.nazwa, p.material.dwustronny]), [
    ['pancerz__plyta-zab', 'pancerz', true], ['pancerz__plyta-zab', 'stal.001', false], ['emisja__lampy-pokladu', 'swiatlo', false],
  ]);
  assert.ok(prymitywy[0].ton instanceof Float32Array);
  blisko(prymitywy[0].ton[0], 0.5, 1e-4, 'COLOR_0.r = 0,75 → ton 0,5');
  assert.equal(prymitywy[1].ton, null);
  assert.deepEqual(Array.from(prymitywy[0].macierz.slice(12, 15)), [100, 5, -20]);
  assert.deepEqual(prymitywy[2].material.emisja.map((v) => Math.round(v * 100) / 100), [1, 0.08, 0.04]);

  const dane = zbudujDaneModelu(prymitywy, { podzial: 0, klucz: 'glb:test' });
  // przesunięcie węzła (100, 5, −20) w glTF = (100, 20, 5) w układzie okrętu; płyta 10 × 6 × 2, lampka do z = 2,4
  assert.deepEqual(dane.bounds.min.map((v) => Math.round(v * 10) / 10), [100, 20, 5]);
  assert.deepEqual(dane.bounds.max.map((v) => Math.round(v * 10) / 10), [110, 26, 7.4]);
  assert.deepEqual(dane.raport.materialy.map((m) => [m.zrodlo, m.klucz, m.regula]), [
    ['pancerz', 'pancerz', 'nazwa'], ['stal.001', 'stal', 'dopisek'], ['swiatlo', 'lampaCzerwona', 'emisja'],
  ]);
  assert.equal(dane.raport.obiekty, 2);
  assert.deepEqual(dane.raport.lampy.doWarstw, { pancerz: 1 }, 'lampka pokładu stoi na płycie');
  const [p] = czescO(dane, 'pancerz', 'pancerz');
  for (let v = 0; v < p.pos.length / 3; v++) blisko(p.dane[v * 4], 0.5, 1e-4, 'ton z COLOR_0');
  for (const c of dane.czesci) sprawdzSpojnoscCzesci(c, `${c.warstwa}/${c.material}`);
});
