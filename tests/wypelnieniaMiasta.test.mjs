// Wypełnienia między budynkami (src/game/cityPlan/wypelnienia.js; prośba użytkownika 2026-12-07: „fillery między
// budynkami — place, chodniki, trawa, place zabaw futurystyczne”): przekształcenie odległościowe (EDT) dokładne,
// wolna ziemia (odległość do budynku i do brzegu obszaru), miejsca z wolnym przedpolem od strony kamery, plansza
// poziomów — nawierzchnie nowych rodzajów nad płytą, miejsca i propy poza budynkami, powtarzalnie; miasto z planem —
// parki (miejsca, ścieżki, zagajniki) i wyspy rond (pomnik, drzewa); materiał gruntu z nowymi wzorami buduje WGSL.
// Katalog elementów pierzei — wymiary planowanych modeli `lz-pz-…` (jak tests/poziomyZabudowy.test.mjs).
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  WYPELNIENIA, edt, wolnaZiemia, odlegloscOdStopek, stopkiBudynku, miejscaWolnego, przedpole, katalogPropow, parkiPlanu, wypelnieniaMiasta
} from '../src/game/cityPlan/wypelnienia.js';
import { RODZAJE } from '../src/game/cityPlan/grunt/przekroje.js';
import { wielokat } from '../src/game/cityPlan/ksztalty.js';
import { KATALOG_STREF } from '../src/game/cityPlan/zabudowaStrefy.js';
import { strefyPoziomow } from '../src/game/cityPlan/planszaStref.js';
import { planMiasta } from '../src/game/cityPlan/planMiasta.js';
import { ukladMiasta, ukladPlanszy } from '../dema/budynki-miasta/uklad.js';

const PIERZEJE = (() => {
  const out = [];
  let idx = 20;
  for (const [kl, Ls, gl] of [['n', [24, 32, 44, 60, 80], 23.2], ['w', [24, 32, 44, 60, 80], 23.2], ['h', [32, 44, 60], 24.1], ['m', [96], 48.1]]) {
    for (const L of Ls) {
      const dl = kl === 'm' ? 112.1 : L + 5.2;
      out.push({ klocek: `lz-pz-${L}-${kl}`, klasa: kl, dl, gl, yF: -gl / 2, xMin: -dl / 2, xMax: dl / 2, idx: idx++ });
    }
  }
  return out;
})();
const SPIS = [...JSON.parse(readFileSync(new URL('./helpers/lzSpis.json', import.meta.url), 'utf8')).modele,
  ...PIERZEJE.map((e) => ({ nazwa: e.klocek, rodzaj: 'pierzeja', oczka: [0, 0], rzut: [e.dl, e.gl], klasa: e.klasa, luk: { yF: e.yF, xMin: e.xMin, xMax: e.xMax } }))];
const KATALOG = katalogPropow(JSON.parse(readFileSync(new URL('../dema/propy-miasta/modele/propy-neon.json', import.meta.url), 'utf8')));

// — geometria pomocnicza: stopki budynków układu w kratce, punkt w czworokącie, odległość punktu od czworokąta
const rzutPozycji = (p) => p.rzut || (p.rodzaj === 'ccg' ? (() => { const k = KATALOG_STREF.find((q) => q.klocek === `ccg-wieza-${String(p.odmiana).padStart(2, '0')}`); return k ? [k.dl, k.gl] : null; })() : null);
function stopkiUkladu(u) {
  const K = 100, kratka = new Map();
  for (const p of u.pozycje) {
    const rz = rzutPozycji(p);
    if (!rz) continue;
    for (const q of stopkiBudynku({ x: p.x, y: p.y, obrot: p.obrot, dl: rz[0], gl: rz[1], luk: p.luk }, 3)) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [x, y] of q) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      for (let a = Math.floor(x0 / K); a <= Math.floor(x1 / K); a++) for (let b = Math.floor(y0 / K); b <= Math.floor(y1 / K); b++) {
        const k = `${a},${b}`;
        if (!kratka.has(k)) kratka.set(k, []);
        kratka.get(k).push(q);
      }
    }
  }
  return (x, y, r) => {
    const out = new Set();
    for (let a = Math.floor((x - r) / K); a <= Math.floor((x + r) / K); a++) for (let b = Math.floor((y - r) / K); b <= Math.floor((y + r) / K); b++) for (const q of kratka.get(`${a},${b}`) || []) out.add(q);
    return out;
  };
}
function wCzworokacie(q, x, y) {
  let w = false;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > y) !== (q[j][1] > y) && x < ((q[j][0] - q[i][0]) * (y - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) w = !w;
  return w;
}
function odlCzworokata(q, x, y) {
  if (wCzworokacie(q, x, y)) return 0;
  let m = Infinity;
  for (let i = 0; i < q.length; i++) {
    const a = q[i], b = q[(i + 1) % q.length], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
    const t = L2 > 1e-12 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2)) : 0;
    m = Math.min(m, Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy));
  }
  return m;
}
const bezCzasow = (w) => JSON.stringify({ propy: w.propy, miejsca: w.miejsca, liczby: { ...w.liczby, czasMs: 0, czasy: null }, n: w.dane.kawalki.map((k) => [k.warstwa, k.ix, k.iy, k.indeksy.length]) });

test('EDT: dokładna odległość euklidesowa (z przeglądem wszystkich zajętych), pusty raster — 1e10', () => {
  const W = 37, H = 23, m = new Uint8Array(W * H);
  let s = 12345;
  for (let i = 0; i < W * H; i++) { s = (s * 1103515245 + 12345) >>> 0; if ((s >>> 16) % 100 < 5) m[i] = 1; }
  const d = edt(m, W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let best = Infinity;
    for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) if (m[b * W + a]) best = Math.min(best, Math.hypot(a - x, b - y));
    assert.ok(Math.abs(d[y * W + x] - best) < 1e-4, `(${x}, ${y}): ${d[y * W + x]} ≠ ${best}`);
  }
  assert.equal(edt(new Uint8Array(12), 4, 3)[5], 1e10);
});

test('wolna ziemia: odległość do budynku (dB) i do brzegu obszaru (dO) w prostokącie', () => {
  const stopki = stopkiBudynku({ x: 0, y: 0, obrot: 0, dl: 20, gl: 10 });
  const wz = wolnaZiemia({ prost: { dl: 100, gl: 60 }, stopki, h: 1 });
  const p = (mapa, x, y) => mapa[Math.floor((y - wz.y0) / wz.h) * wz.W + Math.floor((x - wz.x0) / wz.h)];
  assert.ok(Math.abs(p(wz.dB, 30.5, 0.5) - 20) <= 1.1, `dB (30, 0): ${p(wz.dB, 30.5, 0.5)}`);
  assert.ok(Math.abs(p(wz.dO, 30.5, 0.5) - 20) <= 1.1, `dO (30, 0): ${p(wz.dO, 30.5, 0.5)}`);
  assert.ok(Math.abs(p(wz.dB, 0.5, 20.5) - 15.5) <= 1.1, `dB (0, 20): ${p(wz.dB, 0.5, 20.5)}`);
  assert.ok(Math.abs(p(wz.dO, 0.5, 20.5) - 9.5) <= 1.1, `dO (0, 20): ${p(wz.dO, 0.5, 20.5)}`);
  assert.equal(p(wz.dB, 0.5, 0.5), 0, 'środek budynku zajęty');
});

test('meble przy ścianie nie zależą od położenia strefy względem kratki rastra', () => {
  const stopka = stopkiBudynku({ x: 0, y: 0, obrot: Math.PI, dl: 20, gl: 10 });
  assert.equal(odlegloscOdStopek(stopka, 3, 2), 0, 'w budynku');
  assert.ok(Math.abs(odlegloscOdStopek(stopka, 3, 7.2) - 2.2) < 1e-9, 'przy ścianie');
  assert.ok(Math.abs(odlegloscOdStopek(stopka, 13, 9) - 5) < 1e-9, 'od naroża');
  assert.equal(odlegloscOdStopek([], 0, 0), Infinity);
  // rząd trzech domów; strefa przesuwana o ułamki kratki (2,5 m) — dawniej cały rząd mebli był albo go nie było
  const luk = { kappa: 0, yF: -11.6, xMin: -24.6, xMax: 24.6 };
  const ile = [0, 0.5, 1, 1.5, 2].map((dy) => {
    const pozycje = [-50, 0, 50].map((x) => ({ x, y: 0, obrot: Math.PI, rzut: [49.2, 23.2], luk, strefa: 's', rola: 'pierzeja', lz: 'pierzeja' }));
    const ksztalt = wielokat([[-90, -70 - dy], [90, -70 - dy], [90, 14], [-90, 14]]);
    return wypelnieniaMiasta({ pozycje, wypelnienia: { kwartaly: [], strefy: [{ id: 's', ksztalt, poziom: 3 }], szablony: {} } }, { ziarno: 7 }).liczby.meble;
  });
  assert.ok(Math.min(...ile) >= 8 && Math.max(...ile) - Math.min(...ile) <= 3, `mebli przy tym samym rzędzie: ${ile.join(', ')}`);
});

test('miejsca z wolnym przedpolem od strony kamery: większe, ale zasłonięte od południa przegrywa z otwartym', () => {
  // prostokąt 240 × 100: lewa połowa — wolna ziemia 120 × 70 nad budynkiem przy południowym brzegu (największe koło,
  // od kamery z południa zasłonięte); środek i prawa — ziemia z przedpolem otwartym do brzegu (ulica)
  const stopki = [...stopkiBudynku({ x: -60, y: -35, obrot: 0, dl: 120, gl: 30 }), ...stopkiBudynku({ x: 80, y: 20, obrot: 0, dl: 80, gl: 60 })];
  const wz = wolnaZiemia({ prost: { dl: 240, gl: 100 }, stopki, h: 1 });
  const [bez] = miejscaWolnego(wz, { ile: 1 });
  assert.ok(bez.x < 0 && bez.d > 30, `bez kamery największe koło (lewa połowa): (${bez.x}, ${bez.y}) d ${bez.d}`);
  assert.ok(przedpole(wz, bez.x, bez.y, bez.d - WYPELNIENIA.zabawa.odBudynku, [0, -1]) < 6, 'największe koło zasłonięte budynkiem od kamery');
  const [m] = miejscaWolnego(wz, { ile: 1, kamera: [0, -1] });
  assert.ok(Math.hypot(m.x - bez.x, m.y - bez.y) > 20, `z kamerą inne miejsce niż największe koło: (${m.x}, ${m.y})`);
  assert.equal(przedpole(wz, m.x, m.y, m.d - WYPELNIENIA.zabawa.odBudynku, [0, -1]), WYPELNIENIA.przedpole.maks, 'przedpole wolne do brzegu');
});

const UP = ukladPlanszy(strefyPoziomow(), { ziarno: 417, lz: { modele: SPIS } });
const WP = wypelnieniaMiasta(UP, { katalog: KATALOG, ziarno: 417 });

test('plansza poziomów: szablony kwartałów w układzie, nawierzchnie nowych rodzajów nad płytą, powtarzalnie', () => {
  const W = UP.wypelnienia;
  assert.ok(W.kwartaly.length > 0 && W.strefy.length === 12, `kwartały ${W.kwartaly.length}, strefy ${W.strefy.length}`);
  for (const kw of W.kwartaly) assert.ok(W.szablony[kw.szablon]?.length, `kwartał bez szablonu ${kw.szablon}`);
  const L = WP.liczby;
  for (const k of ['kwartaly', 'strefy', 'fartuchy', 'sciezki', 'zabawy', 'place', 'ogrody', 'boiska', 'kaciki', 'meble', 'rabaty']) assert.ok(L[k] > 0, `${k}: ${L[k]}`);
  // zagęszczenie (prośba użytkownika 2026-12-07): kąciki różnych rodzajów, meble przy chodnikach, rabaty
  const rodzajeKacikow = new Set(WP.miejsca.filter((m) => m.rodzaj.startsWith('kacik:')).map((m) => m.rodzaj));
  assert.ok(rodzajeKacikow.size >= 6, `rodzaje kącików: ${[...rodzajeKacikow]}`);
  assert.ok(L.meble > 5 * L.kwartaly, `meble: ${L.meble}`);
  assert.ok(L.drzewa > 500, `drzewa: ${L.drzewa}`);
  // rodzaje nawierzchni i wysokości (płyta 0,15 < wypełnienia ≤ 0,25)
  const kody = new Set(['trawnik', 'sciezka', 'plac_zabaw', 'plac_kamien', 'boisko', 'rabata'].map((n) => RODZAJE.indexOf(n)));
  assert.ok(![...kody].includes(-1), 'rodzaje wypełnień w RODZAJE');
  const jest = new Set();
  for (const k of WP.dane.kawalki) {
    for (let v = 0; v < k.pow.length / 4; v++) {
      jest.add(Math.round(k.pow[v * 4]));
      const zz = k.pozycje[v * 3 + 2];
      assert.ok(zz > 0.16 && zz <= 0.25, `z ${zz}`);
    }
  }
  for (const kod of kody) assert.ok(jest.has(kod), `brak rodzaju ${RODZAJE[kod]}`);
  assert.equal(bezCzasow(wypelnieniaMiasta(UP, { katalog: KATALOG, ziarno: 417 })), bezCzasow(WP), 'ten sam wynik z tego samego układu');
  assert.notEqual(bezCzasow(wypelnieniaMiasta(UP, { katalog: KATALOG, ziarno: 418 })), bezCzasow(WP), 'inne ziarno — inne wypełnienia');
});

test('plansza poziomów: miejsca i propy poza budynkami, drzewa z dala od ścian, rodziny z zestawu propów', () => {
  const blisko = stopkiUkladu(UP);
  for (const m of WP.miejsca) {
    let d = Infinity;
    for (const q of blisko(m.x, m.y, m.r + 20)) d = Math.min(d, odlCzworokata(q, m.x, m.y));
    // kącik dotyka chodnika przy budynku (płyta poza bryłą), miejsca — ≥ 2 m od ściany
    const zapas = m.rodzaj.startsWith('kacik:') ? 0.5 : 2;
    assert.ok(d >= m.r + zapas, `${m.rodzaj} (${m.x}, ${m.y}) r ${m.r}: budynek ${d.toFixed(2)} m od środka`);
  }
  const rodziny = new Set(Object.keys(KATALOG));
  for (const p of WP.propy) {
    assert.ok(rodziny.has(p.rodzina) || p.rodzina === 'lawka_luk', `rodzina spoza zestawu: ${p.rodzina}`);
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.kat) && p.skala > 0 && p.z > 0.15, JSON.stringify(p));
    for (const q of blisko(p.x, p.y, 0)) assert.ok(!wCzworokacie(q, p.x, p.y), `${p.rodzina} w budynku: (${p.x}, ${p.y})`);
    if (p.rodzina === 'drzewo') {
      let d = Infinity;
      for (const q of blisko(p.x, p.y, 8)) d = Math.min(d, odlCzworokata(q, p.x, p.y));
      assert.ok(d >= WYPELNIENIA.drzewa.odBudynku - 0.1, `drzewo ${d.toFixed(2)} m od ściany (${p.x}, ${p.y})`);
    }
  }
  const zabawy = WP.propy.filter((p) => ['kopula', 'zjezdzalnia', 'hustawka', 'bujak', 'piaskownica'].includes(p.rodzina));
  assert.ok(zabawy.length >= WP.liczby.zabawy, `urządzenia placów zabaw: ${zabawy.length}`);
});

// — miasto z planem: parki (działki `park`) i wyspy rond
const SIEGE = new URL('../src/3d/planetGen/planetGenSiege.js', import.meta.url);
const NAGRANIE = new URL('./helpers/cityPlanCele.json', import.meta.url);
const cityTargets = process.env.CITYPLAN_CELE !== 'nagrane' && existsSync(SIEGE) ? (await import(SIEGE.href)).cityTargets : null;
const LICZBY = { Infinity: Infinity, '-Infinity': -Infinity, NaN: NaN, '-0': -0 };
const NAGRANE = cityTargets ? null : JSON.parse(readFileSync(NAGRANIE, 'utf8'), (k, v) => (typeof v === 'string' && Object.hasOwn(LICZBY, v) ? LICZBY[v] : v));
const MIASTO = { nazwa: 'neon miasto 6 km', rek: { radiusKm: 6, sea: [0.3, 0.95], rot: 0.9, seed: 712.6, style: 'neon', capital: false, kind: 'ujscie' } };

test('miasto z planem: parki z miejscami, ścieżkami i zagajnikami, wyspy rond z pomnikiem; bez planu — bez parków', () => {
  const rek = { dir: [0, 0, 1], ...MIASTO.rek };
  const cele = () => (cityTargets ? cityTargets([rek], 6000) : structuredClone(NAGRANE[MIASTO.nazwa]));
  const plan = planMiasta(rek, cele());
  const u = ukladMiasta(rek, cele(), { plan, lz: { modele: SPIS } });
  const parki = parkiPlanu(plan);
  assert.ok(parki.length > 0, 'plan bez parków');
  for (const p of parki) assert.ok(p.czworokaty.length >= 1 && p.czworokaty.every((q) => q.length === 4));
  const w = wypelnieniaMiasta(u, { katalog: KATALOG, ziarno: 7126, plan });
  assert.equal(w.liczby.parki, parki.length);
  // każdy park ma co najmniej jedno miejsce i drzewa w swoim obrysie
  for (const p of parki) {
    const w4 = (x, y) => p.czworokaty.some((q) => wCzworokacie(q, x, y));
    assert.ok(w.miejsca.some((m) => w4(m.x, m.y)), `${p.nazwa}: bez miejsca`);
    assert.ok(w.propy.filter((q) => q.rodzina === 'drzewo' && w4(q.x, q.y)).length >= 20, `${p.nazwa}: mało drzew`);
  }
  const wyspy = (plan.ronda || []).filter((r) => r.a - r.pas / 2 - 0.5 >= WYPELNIENIA.wyspa.minPol && r.b - r.pas / 2 - 0.5 >= WYPELNIENIA.wyspa.minPol);
  assert.equal(w.liczby.wyspy, wyspy.length);
  for (const r of wyspy) assert.ok(w.propy.some((q) => q.rodzina === 'rzezba' && Math.hypot(q.x - r.x, q.y - r.y) < 0.01), 'wyspa bez pomnika');
  const bez = wypelnieniaMiasta(u, { katalog: KATALOG, ziarno: 7126 });
  assert.equal(bez.liczby.parki, 0);
  assert.equal(bez.liczby.wyspy, 0);
});

test('materiał gruntu z wypełnieniami: WGSL buduje się w Node, wzory nowych rodzajów w kodzie', async () => {
  globalThis.window = globalThis.window || {};
  const THREE = await import('three/webgpu');
  const { utworzMaterialGruntu } = await import('../src/3d/miasto/gruntMiasta3D.js');
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const { material } = utworzMaterialGruntu({ rodzaje: RODZAJE });
  const g = new THREE.BufferGeometry();
  for (const [n, k] of [['position', 3], ['normal', 3], ['pow', 4], ['noc', 4]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k), k));
  const b = renderer.backend.createNodeBuilder(new THREE.Mesh(g, material), renderer);
  b.material = material; b.scene = new THREE.Scene(); b.camera = new THREE.OrthographicCamera(); b.context.material = material;
  b.build();
  assert.match(b.fragmentShader, /fwidth/, 'pochodne wzorów wypełnień');
  assert.match(b.fragmentShader, /atan2/, 'kąt placu zabaw i placu');
});
