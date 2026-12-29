import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { Dziala3D, profilDziala, SLAD, OGIEN, STRUGA, RDZEN } from '../src/3d/weapons/dziala3D.js';
import { DzialaCiezkie, NASTAWY_DZIAL } from '../src/3d/weapons/dzialaCiezkie.js';
import { utworzFaleKuliste } from '../src/3d/bomby/falaKulista3D.js';
import { Core3D } from '../src/3d/core3d.js';
import { FxFrame } from '../src/3d/fx/fxFrame.js';
import { WeaponFx } from '../src/3d/weapons/weaponFx.js';
import { CLOCK_SIM } from '../src/game/simClock.js';
import { ObrazWalki } from '../src/gra/walka/efekty.js';
import { fizykaNaGre, predkoscNaGre } from '../src/gra/uklad.js';
import { ID_BRONI, ZD_TARCZA } from '../src/okrety-szkielet/walka/walka.js';

const X = 63123456, Y = -69912345;
const yamato = profilDziala('yamato'), tempest = profilDziala('tempest'), valkyrie = profilDziala('valkyrie', 'mars_valkyrie');
const CIEZKIE = [yamato, valkyrie, profilDziala('valkyrie', 'mars_deimos'), profilDziala('valkyrie', 'mars_grot'), profilDziala('armata', 'pirate_ripper')];

function partia(zFala = false) {
  const swiatla = [];
  const d = new Dziala3D(new THREE.Scene(), new THREE.Texture(), { point: (...a) => swiatla.push(a) });
  const grupa = new THREE.Group();
  const fale = zFala ? utworzFaleKuliste(grupa, 12) : null;
  d.ciezkie = new DzialaCiezkie(d, { fale, grupa, pxNaJ: () => 0.2, wysokosc: () => 1080 });
  return { d, c: d.ciezkie, swiatla, fale, grupa };
}
const bryly = (d, typ) => Array.from({ length: d.ile }, (_, i) => d.dane.subarray(i * 16, i * 16 + 16)).filter((b) => typ === undefined || Math.floor(b[11]) === typ);
const kopia = (d) => Array.from(d.dane.subarray(0, d.ile * 16));
/** Klatka: `t` — czas obrazu, `lot` — pociski `{ st, v, start, od }` lecące wzdłuż +x od (start) od chwili `od`. */
function klatka(d, t, lot = []) {
  d.poczatek(X, Y);
  for (const p of lot) d.pocisk(p.profil || yamato, 'Capital', X + p.start + (p.v + (p.ix || 0)) * (t - p.od), Y + (p.y || 0), 20, p.v, 0, 0, t - p.od, 0.3, t, p.st, p.ix || 0, 0, 0);
  d.koniec(t);
}
const wylot = (d, t, lufa = 1, y = 0, profil = yamato, wieza = 0) => d.zdarzenie(profil, 'Capital', false, t, X, Y + y, 20, 1, 0, 0, 0, 0, 0, true, lufa, 0, wieza);
const traf = (d, t, x, o = {}) => d.zdarzenie(o.profil || yamato, 'Capital', true, t, X + x, Y + (o.y || 0), 20, -1, 0, 0, o.vx || 0, 0, 0, o.pelne ?? true, -1, o.oderwane || 0);

test('Ślad łączy wylot z czołem pocisku i nie zależy od liczby klatek', () => {
  const wynik = [60, 240].map((fps) => {
    const { d } = partia(), st = {}, p = { st, v: 36000, start: 0, od: 1 };
    for (let i = 1; i <= fps / 10; i++) klatka(d, 1 + i / fps, [p]);
    const s = bryly(d, SLAD);
    assert.equal(s.length, 1);
    assert.ok(Math.abs(s[0][0] - 1800) < 8 && Math.abs(s[0][3] - 1800) < 0.01, `środek ${s[0][0]}, półoś ${s[0][3]}`);
    const czolo = bryly(d, RDZEN)[0];
    assert.ok(Math.abs(czolo[0] + czolo[3] - 3600) < 8, 'czoło w pozycji pocisku');
    return kopia(d);
  });
  assert.deepEqual(wynik[0].length, wynik[1].length);
  wynik[0].forEach((v, i) => assert.ok(Math.abs(v - wynik[1][i]) < 8, `pole ${i % 16}: ${v} / ${wynik[1][i]}`));
});

test('Po trafieniu ślad kończy się w punkcie styku, dryfuje z prędkością strzelca i gaśnie', () => {
  const { d } = partia(), p = { st: {}, v: 36000, ix: 200, start: 0, od: 1 };
  for (let i = 1; i <= 6; i++) klatka(d, 1 + i / 60, [p]);
  traf(d, 1 + 7 / 60, 4000, { y: 12 });
  klatka(d, 1 + 7 / 60);
  let s = bryly(d, SLAD)[0];
  assert.ok(Math.abs(s[0] + s[3] - 4000) < 12, `koniec ${s[0] + s[3]}`);
  const wiek = s[13], przed = s[0];
  klatka(d, 1.4);
  s = bryly(d, SLAD)[0];
  assert.ok(s[13] > wiek && Math.abs(s[0] - przed - 200 * (0.4 - 7 / 60)) < 8, 'wiek rośnie, linia jedzie ze strzelcem');
  klatka(d, 3);
  assert.equal(d.ile, 0);
});

test('Pocisk bez trafienia zostawia ślad do ostatniej pozycji, a obce trafienie obok go nie skraca', () => {
  const { d } = partia(), p = { st: {}, v: 36000, start: 0, od: 1 };
  for (let i = 1; i <= 6; i++) klatka(d, 1 + i / 60, [p]);
  traf(d, 1 + 7 / 60, 3900, { y: 700 });
  traf(d, 1 + 7 / 60, 3900, { profil: valkyrie });
  klatka(d, 1 + 7 / 60);
  const s = bryly(d, SLAD);
  assert.equal(s.length, 1);
  assert.ok(Math.abs(s[0][0] + s[0][3] - 3600) < 12);
});

test('Strzał z przyłożenia: pocisk nie zdążył do migawki, linia i tak łączy lufę z celem', () => {
  const { d } = partia();
  for (let l = 0; l < 3; l++) { wylot(d, 1, l, l * 5); traf(d, 1 + 1 / 60, 420, { y: l * 5 }); }
  klatka(d, 1 + 1 / 60);
  const s = bryly(d, SLAD);
  assert.equal(s.length, 3);
  for (const b of s) assert.ok(Math.abs(b[3] - 210) < 1 && Math.abs(b[0] - 210) < 8);
});

test('Nowy pocisk na zwolnionym stanie WeaponFx zaczyna własny ślad', () => {
  const { d } = partia(), st = {};
  for (let i = 1; i <= 6; i++) klatka(d, 1 + i / 60, [{ st, v: 36000, start: 0, od: 1 }]);
  klatka(d, 1.12, [{ st, v: 36000, start: 0, od: 1.11 }]);
  assert.equal(bryly(d, SLAD).length, 2);
});

test('Trzy lufy dają trzy języki plazmy, ale jeden błysk, jedno światło i jedną falę refrakcji', () => {
  const { d, swiatla, fale } = partia(true);
  for (let l = 0; l < 3; l++) wylot(d, 1, l, l * 5);
  klatka(d, 1.03);
  assert.equal(bryly(d, RDZEN).length, 1);
  assert.equal(swiatla.length, 1);
  assert.equal(fale.n, 1);
  assert.equal(bryly(d, STRUGA).filter((b) => b[4] < -0.99).length, 3);
  klatka(d, 1.6);
  assert.equal(d.ile, 0);
  assert.equal(fale.n, 0);
});

test('Większa wieża daje łagodnie większy wylot', () => {
  const r = [0.72, 1].map((w) => { const { d } = partia(); wylot(d, 1, 1, 0, yamato, w); klatka(d, 1.03); return bryly(d, RDZEN)[0][7]; });
  assert.ok(r[1] > r[0] * 1.1 && r[1] < r[0] * 1.35, r.join(' / '));
});

test('Salwa w jedno miejsce wzmacnia pierwszy wybuch, a długi ostrzał go przygasza', () => {
  const { d, c, swiatla } = partia();
  for (let i = 0; i < 3; i++) traf(d, 1 + i * 0.01, 0, { y: i * 5 });
  klatka(d, 1.05);
  assert.equal(c.zdarzenia.filter((e) => e.W && e.pelne).length, 1);
  assert.ok(c.zdarzenia[0].sila > 1.2 && c.zdarzenia[0].sila <= 1.45);
  assert.equal(swiatla.length, 1);
  for (let i = 0; i < 4; i++) traf(d, 1.2 + i * 0.075, 0, { y: 30 * i });
  const jasne = c.zdarzenia.filter((e) => e.W && e.pelne).map((e) => e.jasne);
  assert.ok(jasne.at(-1) < 0.6 * jasne[0], jasne.join(' '));
});

test('Wyrwana płyta daje więcej roztopionego metalu, tarcza nie daje go wcale', () => {
  const metal = (b) => b[8] > 1.5 * b[10] && b[8] > b[9];
  const licz = (co) => { const { d } = partia(); co(d); klatka(d, 1.12); return bryly(d, STRUGA).filter(metal).length; };
  const zwykle = licz((d) => traf(d, 1, 0)), wyrwa = licz((d) => traf(d, 1, 0, { oderwane: 1 }));
  const pole = licz((d) => assert.equal(d.trafieniePola(yamato, 'Capital', 1, X, Y, 20, -1, 0, 0, 0, 0, 0, true), true));
  assert.ok(zwykle > 8 && wyrwa > zwykle, `${zwykle} / ${wyrwa}`);
  assert.equal(pole, 0);
});

test('Wybuch leży po zewnętrznej stronie płyty i jedzie z celem', () => {
  const { d } = partia();
  traf(d, 1, 0, { vx: 500, oderwane: 2 });
  klatka(d, 1.2);
  assert.ok(d.ile > 20);
  for (const b of bryly(d)) assert.ok(b[0] <= 100 + 1e-3, `środek ${b[0]} za płytą (100)`);
});

test('Wszystkie działa ciężkie: skończone dane, pauza zamraża bufor, po czasie i po resecie pusto', () => {
  for (const profil of CIEZKIE) {
    const { d, c, fale } = partia(true), p = { st: {}, v: 40000, start: 0, od: 1, profil };
    for (let l = 0; l < 3; l++) wylot(d, 1, l, 0, profil);
    klatka(d, 1.02, [p]);
    assert.ok(d.ile > 6);
    traf(d, 1.04, 1600, { profil });
    d.trafieniePola(profil, 'Capital', 1.04, X, Y + 900, 20, 0, 0, 1, 0, 0, 0, true);
    for (const t of [1.04, 1.1, 1.5]) {
      klatka(d, t);
      const a = kopia(d);
      assert.ok(a.every(Number.isFinite));
      klatka(d, t);
      assert.deepEqual(kopia(d), a);
    }
    klatka(d, 4);
    assert.equal(d.ile, 0);
    traf(d, 5, 0, { profil });
    d.reset();
    klatka(d, 5.01);
    assert.equal(d.ile + fale.n + c.nZdarzen, 0);
  }
});

test('Lekkie działa zostają na dawnej ścieżce, a „dotychczasowe” daje dawny bufor bit w bit', () => {
  const dawna = new Dziala3D(new THREE.Scene(), new THREE.Texture(), { point() {} }), { d, c } = partia();
  assert.deepEqual(Object.keys(NASTAWY_DZIAL), ['mocne', 'umiarkowane', 'dotychczasowe']);
  c.ustaw('dotychczasowe');
  for (const q of [dawna, d]) {
    q.poczatek(X, Y);
    q.pocisk(yamato, 'Capital', X + 900, Y, 20, 36000, 0, 0, 0.025, 0.3, 1, {}, 0, 0, 0);
    wylot(q, 1, 0);
    q.koniec(1.05);
  }
  const bezZiarna = (q) => kopia(q).filter((_, i) => i % 16 !== 14);
  assert.deepEqual(bezZiarna(d), bezZiarna(dawna));
  c.ustaw('mocne');
  d.poczatek(X, Y);
  d.pocisk(tempest, 'L', X, Y, 20, 30000, 0, 0, 0.1, 0.3, 1, {}, 0, 0, 0);
  d.koniec(1);
  assert.equal(bryly(d, SLAD).length + bryly(d, OGIEN).length, 0);
  c.ustaw('nieznane');
  assert.equal(c.nastawa, NASTAWY_DZIAL.mocne);
});

test('Umiarkowane są mniejsze i ciemniejsze od mocnych', () => {
  const [a, b] = ['mocne', 'umiarkowane'].map((n) => { const { d, c } = partia(); c.ustaw(n); traf(d, 1, 0); klatka(d, 1.03); return bryly(d, RDZEN)[0]; });
  assert.ok(b[7] < 0.8 * a[7] && b[9] < 0.8 * a[9]);
});

test('Gra: strzał, lot i trafienie Yamato przez WeaponFx, a pocisk rozbity o pole dostaje wybuch po zewnętrznej stronie', () => {
  Core3D.isInitialized = true;
  Core3D.scene = new THREE.Scene();
  Core3D.fx = new FxFrame();
  assert.ok(WeaponFx.ensure());
  const d = WeaponFx.przygotujDziala3D(), c = d.ciezkie;
  assert.ok(c.fale && c.wlaczone);
  WeaponFx._inView = () => true;
  try {
    const id = 'special_yamato_cannon', nr = ID_BRONI.indexOf(id);
    const okret = { id: 7, model: { ramaM: { R: [0, -1, 0, 1, 0, 0, 0, 0, 1] }, bodies: [{ vel: { x: 0, y: 60, z: 5 } }] } };
    const O = Object.assign(Object.create(ObrazWalki.prototype), {
      ctx: { u: { X: 0, Y: 0 }, fiz: { okrety: [okret], walka: null }, okr3d: { poId: new Map() } }, dziala: d, _okId: new Map(), _ostZd: null,
      _g2: [0, 0], _v2: [0, 0], _n2: [0, 0], _b: {}, _hit: {}, stat: { trafieniaPol: 0 }
    });
    const Z = new Float64Array(2 * ZD_TARCZA);
    // normalna w ramie okrętu +x, okręt obrócony o 90°: w świecie +y
    Z.set([7, 0, 0, 0, 1, 0, 0, 500, 2, 0, nr, 1000, 2000, 30, 0.5, 1]);
    Z.set([7, 0, 0, 0, 1, 0, 0, 500, 2, 0, -1, 1000, 2000, 30, 0.5, 1], ZD_TARCZA);     // superbroń: bez wybuchu pocisku
    O.ctx.fiz.walka = { zd: { nStrzalow: 0, nTrafien: 0, nTarcz: 2, tarcze: Z } };
    WeaponFx.sync([]);
    O.poKroku(); O.poKroku();
    assert.equal(O.stat.trafieniaPol, 1, 'pakiet zdarzeń raz, superbroń pominięta');
    const e = c.zdarzenia.find((q) => q.W);
    assert.equal(e.tarcza, true);
    const p = fizykaNaGre(O.ctx.u, 1000, 2000, [0, 0]), n = predkoscNaGre(0, 1, [0, 0]), v = predkoscNaGre(0, 60, [0, 0]);
    [e.x - p[0], e.y + p[1], e.z - 30, e.dx - n[0], e.dy + n[1], e.dz, e.vx - v[0], e.vy + v[1], e.vz - 5].forEach((r, i) => assert.ok(Math.abs(r) < 1e-6, `pole ${i}: ${r}`));
    // lot: stan pocisku WeaponFx jest kluczem śladu, a wyrwana płyta dochodzi do modułu
    const b = { vfxKey: id, weaponSize: 'Capital', type: 'bullet', x: 100, y: 25, z: 60, vx: 36000, vy: 0, vz: 0, ivx: 0, ivy: 0, ivz: 0, z3: true, age: 0.05, life: 1, clock: CLOCK_SIM };
    WeaponFx.sync([b]);
    assert.equal(c.slady.filter((s) => s.zywy && s.st === b.__fx).length, 1);
    WeaponFx.impact({ ...b, x: 700 }, 700, 25, 1, { nx: -1, ny: 0, nz: 0, oderwane: 1 });
    WeaponFx.sync([]);
    assert.equal(c.slady.filter((s) => s.zywy).length, 0);
    assert.ok(Math.abs(c.slady.find((s) => s.zajety).x - 700) < 1e-6);
    assert.equal(c.zdarzenia.filter((q) => q.W && q.traf && !q.tarcza)[0].n, 32);
  } finally {
    WeaponFx.reset();
    assert.equal(c.zdarzenia.filter((q) => q.W).length + c.slady.filter((s) => s.zajety).length, 0);
  }
});

test('Wyjście z pauzy cofa czas obrazu o ułamek kroku: pocisk zostaje przy jednym śladzie', () => {
  const { d, c } = partia(), p = { st: {}, v: 36000, start: 0, od: 1 };
  for (const t of [1.05, 1.0667, 1.0667, 1.0667 - 0.0125, 1.0667 - 0.008, 1.07]) {
    klatka(d, t, [p]);
    assert.equal(bryly(d, SLAD).length, 1, `czas ${t}`);
  }
  assert.equal(c.slady.filter((s) => s.zajety).length, 1);
});

test('Plazma na tarczy trzyma się krzywizny pola i nie robi krążka większego od okrętu', () => {
  const rho = 390, pole = rho / 1.3;                    // kula pola o promieniu rho, styk po stronie −x
  for (const profil of CIEZKIE) for (const t of [1.05, 1.12, 1.2, 1.35]) {
    const { d } = partia();
    d.trafieniePola(profil, 'Capital', 1, X, Y, 20, -1, 0, 0, 0, 0, 0, true, pole);
    klatka(d, t);
    const klebow = bryly(d, OGIEN);
    assert.ok(klebow.length >= 1 || t > 1.3, `profil ${CIEZKIE.indexOf(profil)}, ${t} s: brak plazmy`);
    for (const b of klebow) {
      const dx = b[0] + d.ox - (X + rho), dy = b[1] + d.oy - Y, dz = b[2] - 20;
      const nad = Math.sqrt(dx * dx + dy * dy + dz * dz) - rho;
      assert.ok(nad > -40 && nad < 60, `kłąb ${nad.toFixed(0)} j. od pola`);
      assert.ok(b[7] < 180, `promień ${b[7].toFixed(0)} j.`);
    }
  }
});

test('Rozpruwacz i para szyn Deimosa: każda lufa ma błysk i światło', () => {
  for (const [profil, lufa] of [[CIEZKIE[4], 0], [CIEZKIE[4], 1], [CIEZKIE[4], 2], [CIEZKIE[2], 0], [CIEZKIE[2], 1]]) {
    const { d, swiatla } = partia();
    wylot(d, 1, lufa, 0, profil);
    klatka(d, 1.03);
    assert.ok(bryly(d, RDZEN).length >= 1 && bryly(d, OGIEN).length >= 1 && swiatla.length === 1, `profil ${CIEZKIE.indexOf(profil)}, lufa ${lufa}`);
  }
});

test('Duża bitwa nie ucina trwających wybuchów: 16 okrętów po 4 wieże', () => {
  const { d, c } = partia(), ripper = CIEZKIE[4];
  let pelne = 0;
  // Salwy trzech luf co 0,12 s, lot 0,3 s: 192 wyloty i 192 trafienia w 0,55 s, każde w innym miejscu.
  for (let i = 0; i < 3; i++) for (let w = 0; w < 64; w++) wylot(d, 1 + i * 0.12, i, w * 900, ripper);
  for (let i = 0; i < 3; i++) for (let w = 0; w < 64; w++) { traf(d, 1.3 + i * 0.12, 6000 + i * 900, { y: w * 900, profil: ripper }); pelne++; }
  klatka(d, 1.56);
  assert.equal(c.zdarzenia.filter((e) => e.W && e.traf && e.pelne).length, pelne);
});

test('Shader śladu odwraca pudło, gdy oko kamery jest w środku', () => {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const { d } = partia();
  const b = renderer.backend.createNodeBuilder(d.mesh, renderer);
  b.material = b.context.material = d.mesh.material;
  b.scene = d.mesh.parent; b.camera = new THREE.PerspectiveCamera(); b.build();
  assert.match(b.vertexShader, /cameraNear/);
  assert.doesNotMatch(b.vertexShader + b.fragmentShader, /NaN|undefined/);
});
