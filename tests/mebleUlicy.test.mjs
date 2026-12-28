// Meble ulicy (`dema/budowa-miasta/mebleUlicy3D.js`): podział listy propów, przód modelu, poziomy na sztukę, cień bliskich z lżejszej bryły,
// światła w miejscu klosza. Pliki modeli nie są w repozytorium, więc ich kontrola rusza tylko tam, gdzie leżą.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { MEBLE_ULICY, poziomMebla, utworzMebleUlicy } from '../dema/budowa-miasta/mebleUlicy3D.js';

const geo = () => {
  const g = new THREE.BufferGeometry(), t = (n, k) => new THREE.BufferAttribute(new Float32Array(n * k), k);
  for (const [n, k] of [['position', 3], ['normal', 3], ['uv', 2], ['_rola', 2], ['_par', 3], ['color', 4], ['uv1', 2]]) g.setAttribute(n, t(3, k));
  g.setIndex([0, 1, 2]); return g;
};
const model = (nazwa, rodzina, wariant, swiatla) => [nazwa, { opis: { nazwa, rodzina, wariant, trojkaty: [5000, 350, 60], rzut: { r: 2 }, wysokosc: 8, swiatla }, poziomy: [geo(), geo(), geo()] }];
const zestaw = () => ({ raport: {}, modele: new Map([model('latarnia-1', 'latarnia', 1, [{ p: [0, -2, 7.8], kierunek: [0, 0, -1], kat: 70, zasieg: 24, barwa: [1, 1, 1], moc: 1 }]), model('latarnia-2', 'latarnia', 2), model('lawka', 'lawka', 1)]) });
const U = { uNoc: { value: 0 }, uZasilanie: { value: 1 } };
const meble = () => utworzMebleUlicy({ U: uniformy(), zestaw: zestaw() });
const { uniform } = await import('three/tsl');
function uniformy() { return Object.fromEntries(Object.keys(U).map((k) => [k, uniform(U[k].value)])); }
/** Kamera na wysokości oczu w punkcie (x, y), patrzy wzdłuż +X. */
const kamera = (x, y, z = 1.7) => { const k = new THREE.PerspectiveCamera(45, 2, 0.3, 4000); k.up.set(0, 0, 1); k.position.set(x, y, z); k.lookAt(x + 10, y, z); k.updateMatrixWorld(); k.updateProjectionMatrix(); return k; };
const partia = (m, nazwa, lod) => m.grupa.children.find((q) => q.name === `meble ulicy: ${nazwa} lod${lod}`);
const rekordy = (q) => { const d = q.geometry.getAttribute('iBmA').data.array, w = []; for (let i = 0; i < q.geometry.instanceCount; i++) w.push([...d.slice(i * 12, i * 12 + 12)]); return w; };

test('poziom z odległości, z histerezą na obu progach', () => {
  const { blisko, sredni } = MEBLE_ULICY;
  assert.deepEqual([blisko * 2, (blisko + sredni) / 2, sredni / 2].map((px) => poziomMebla(px, 2)), [0, 1, 2]);
  assert.equal(poziomMebla(blisko * 0.95, 0), 0); assert.equal(poziomMebla(blisko * 0.95, 1), 1);
  assert.equal(poziomMebla(sredni * 0.95, 1), 1); assert.equal(poziomMebla(sredni * 0.95, 2), 2);
});

test('meble bez modelu wracają do dawnego rysownika, wariant wybiera latarnię', () => {
  const m = meble(), kosz = { rodzina: 'kosz', x: 1, y: 1 };
  assert.deepEqual(m.ustaw([{ rodzina: 'latarnia', wariant: 2, x: 0, y: 0, kat: 0 }, kosz, { rodzina: 'lawka', wariant: 0, x: 3, y: 0, kat: 0 }]), [kosz]);
  m.klatka({ kam: kamera(-5, 0), wysPx: 1440, pxNaM: 1 });
  assert.deepEqual(Object.fromEntries(Object.entries(m.stats().modele).map(([k, v]) => [k, v.sztuk])), { 'latarnia-2': 1, lawka: 1 });
  assert.deepEqual(m.ustaw([]), []); m.klatka({ kam: kamera(-5, 0), wysPx: 1440, pxNaM: 1 });
  assert.equal(m.stats().rysunki, 0);
});

test('przód modelu (−Y) patrzy tam, gdzie przód propa (+X obrócone o kat)', () => {
  const m = meble();
  for (const kat of [0, 0.7, -2.1, Math.PI]) {
    m.ustaw([{ rodzina: 'latarnia', wariant: 1, x: 100, y: -40, z: 12, kat }]); m.klatka({ kam: kamera(90, -40, 13), wysPx: 1440, pxNaM: 1 });
    const [r] = rekordy(partia(m, 'latarnia-1', 0)), [c, s] = [r[2], r[3]];
    assert.ok(Math.abs(s - Math.cos(kat)) < 1e-6 && Math.abs(-c - Math.sin(kat)) < 1e-6, `kat ${kat}`);      // obrót (0, −1) o kąt rekordu = (s, −c)
    assert.deepEqual([r[0], r[1], r[7]], [100, -40, 12]);
    const [w] = m.swiatla();      // klosz dwa metry przed słupem, na wysokości z modelu
    assert.ok(Math.hypot(w.x - 100 - 2 * Math.cos(kat), w.y + 40 - 2 * Math.sin(kat), w.z - 19.8) < 1e-6);
    const [q] = m.miejsca('latarnia'); assert.ok(Math.hypot(q[3] - Math.cos(kat), q[4] - Math.sin(kat)) < 1e-9);
  }
});

test('rabata rozciąga się w poziomie do promienia z planu, inne meble mają stały rozmiar', () => {
  const z = zestaw(); z.modele.set('rabata-1', model('rabata-1', 'rabata', 1)[1]); z.modele.get('rabata-1').opis.promien = 1.6;
  const m = utworzMebleUlicy({ U: uniformy(), zestaw: z }); assert.equal(m.rabata, 1.6); assert.equal(meble().rabata, 0, 'bez modelu zostaje malowany wzór');
  m.ustaw([{ rodzina: 'rabata', wariant: 1, x: 5, y: 1, kat: 0.4, skala: 0.75 }, { rodzina: 'lawka', x: 6, y: 1, kat: 0.4, skala: 0.75 }]); m.klatka({ kam: kamera(0, 0), wysPx: 1440, pxNaM: 1 });
  const dl = (n) => { const [r] = rekordy(partia(m, n, 0)); return Math.hypot(r[2], r[3]); };
  assert.ok(Math.abs(dl('rabata-1') - 0.75) < 1e-6 && Math.abs(dl('lawka') - 1) < 1e-6);
});
test('rabata na zboczu staje na wyższym brzegu swojego koła, reszta mebli i równy grunt bez zmian', () => {
  const z = zestaw(); z.modele.set('rabata-1', model('rabata-1', 'rabata', 1)[1]); z.modele.get('rabata-1').opis.promien = 1.6;
  const wys = (wysokosc) => { const m = utworzMebleUlicy({ U: uniformy(), zestaw: z, wysokosc }); m.ustaw([{ rodzina: 'rabata', wariant: 1, x: 5, y: 1, z: 3, kat: 0.4, skala: 0.75 }, { rodzina: 'lawka', x: 6, y: 1, z: 3, kat: 0.4 }]); m.klatka({ kam: kamera(0, 0), wysPx: 1440, pxNaM: 1 }); return ['rabata-1', 'lawka'].map((n) => rekordy(partia(m, n, 0))[0][7]); };
  const [r, l] = wys((x) => 0.1 * x); assert.ok(Math.abs(r - (3 + 0.1 * 1.6 * 0.75)) < 1e-5, `rabata ${r}`); assert.ok(Math.abs(l - 3) < 1e-6);
  for (const w of [null, () => 7]) assert.deepEqual(wys(w).map((v) => +v.toFixed(5)), [3, 3]);
  // zbyt stromo: rabaty nie ma, a prop nie wraca do dawnego rysownika, który nie zna tej rodziny
  const m = utworzMebleUlicy({ U: uniformy(), zestaw: z, wysokosc: (x) => 0.4 * x }); assert.deepEqual(m.ustaw([{ rodzina: 'rabata', wariant: 1, x: 5, y: 1, z: 3, skala: 1 }]), []); assert.equal(m.miejsca('rabata').length, 0);
});

test('bliska latarnia: gęsta siatka tylko w kadrze, cień z lżejszej; dalsze jednym rekordem', () => {
  const m = meble();
  m.ustaw([5, 40, 400].map((x) => ({ rodzina: 'latarnia', wariant: 1, x, y: 2, kat: 0 })));
  assert.equal(m.klatka({ kam: kamera(0, 0), wysPx: 1440, pxNaM: 1 }), true);
  const L = [0, 1, 2].map((k) => rekordy(partia(m, 'latarnia-1', k)).map((r) => [r[0], r[11]]));
  assert.deepEqual(L, [[[5, 1]], [[5, 2], [40, 3]], [[400, 3]]]);
  assert.deepEqual(m.stats().modele['latarnia-1'].poziomy, [1, 1, 1]);
  assert.equal(m.klatka({ kam: kamera(0, 0), wysPx: 1440, pxNaM: 1 }), false);
});

test('kamera ortograficzna: jeden poziom dla wszystkich, a za mały mebel znika', () => {
  const m = meble(), kam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 100); kam.updateMatrixWorld();
  m.ustaw([{ rodzina: 'latarnia', wariant: 1, x: 5, y: 2, kat: 0 }, { rodzina: 'latarnia', wariant: 1, x: 500, y: 2, kat: 0 }]);
  m.klatka({ kam, wysPx: 1440, pxNaM: 8 }); assert.deepEqual(m.stats().modele['latarnia-1'].poziomy, [0, 0, 2]);
  m.klatka({ kam, wysPx: 1440, pxNaM: 0.3 }); assert.deepEqual(m.stats().modele['latarnia-1'].poziomy, [0, 0, 0]);
});

test('partia rośnie bez gubienia rekordów', () => {
  const m = meble(); m.ustaw(Array.from({ length: 300 }, (_, i) => ({ rodzina: 'lawka', x: 200 + i, y: 0, kat: 0 })));
  m.klatka({ kam: kamera(-300, 0), wysPx: 1440, pxNaM: 1 });
  assert.deepEqual(rekordy(partia(m, 'lawka', 2)).map((r) => r[0]), Array.from({ length: 300 }, (_, i) => 200 + i));
  assert.equal(m.grupa.children.length, 9);
});

test('szyby: drugi rysunek na tych samych rekordach, bryła kończy się przed nimi', () => {
  const z = zestaw(), g = geo(); g.setIndex([0, 1, 2, 0, 1, 2]); g.userData.szyby = { od: 3, ile: 3 }; z.modele.get('lawka').poziomy = [g, g, g];
  const m = utworzMebleUlicy({ U: uniformy(), zestaw: z });
  m.ustaw(Array.from({ length: 20 }, (_, i) => ({ rodzina: 'lawka', x: 300 + i, y: 0, kat: 0 }))); m.klatka({ kam: kamera(0, 0), wysPx: 1440, pxNaM: 1 });
  const a = partia(m, 'lawka', 2), s = m.grupa.children.find((q) => q.name === 'meble ulicy: lawka lod2 (szyby)');
  assert.deepEqual([a.geometry.drawRange.start, a.geometry.drawRange.count, s.geometry.drawRange.start, s.geometry.drawRange.count], [0, 3, 3, 3]);
  assert.equal(s.geometry.getAttribute('iBmA').data, a.geometry.getAttribute('iBmA').data); assert.equal(s.geometry.instanceCount, 20); assert.ok(s.visible && !s.castShadow);
  assert.equal(m.stats().rysunki, 2);
});

const PLIK = new URL('../dema/budynki-miasta/tn2/tn-bo-ulica', import.meta.url);
test('pliki modeli: trzy poziomy, limity trójkątów, światło pod głowicą', { skip: !existsSync(new URL(PLIK.href + '.json')) }, () => {
  const J = JSON.parse(readFileSync(new URL(PLIK.href + '.json'), 'utf8')), b = readFileSync(new URL(PLIK.href + '.glb')), g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()), wezly = new Set(g.nodes.map((n) => n.name));
  assert.equal(J.uv1_v, 'w-gore');
  for (const m of J.modele) {
    for (const k of [0, 1, 2]) assert.ok(wezly.has(`${m.nazwa}__lod${k}`), `${m.nazwa} lod${k}`);
    const [a, c, d] = m.trojkaty; assert.ok(a <= 9000 && c <= 900 && d <= 160 && a > c && c > d, `${m.nazwa}: ${m.trojkaty}`);
    for (const s of m.swiatla ?? []) assert.ok(s.p[2] < m.wysokosc && s.p[2] > 0.5 && Math.hypot(s.p[0], s.p[1]) <= m.rzut.r && s.kierunek[2] < -0.9, m.nazwa);
  }
  for (const q of g.meshes) for (const n of ['TEXCOORD_0', 'TEXCOORD_1', 'COLOR_0', '_ROLA', '_PAR']) assert.ok(n in q.primitives[0].attributes, `${q.name} ${n}`);
});

test('plan osiedla: rabaty idą na listę mebli zamiast malowanego koła, w tej samej liczbie i wielkości', async (t) => {
  if (!/P\.rabaty\.model/.test(readFileSync('src/game/cityPlan/wypelnienia.js', 'utf8')) && !globalThis.LATKA_RABAT) return t.skip('łatka `wepnij-rabaty.py` jeszcze niewpięta');
  const { utworzMiasto, wykonaj, gruntStrefy, strefaMiasta } = await import('../src/game/cityBuilder/miastoBudowy.js');
  const m = utworzMiasto({ ziarno: 417 }), E = m.stan.wezly.find((w) => w.wylot === 'E');
  wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[E.x, E.y], [E.x + 1040, E.y]], klasa: 'ulica' });
  wykonaj(m, { typ: 'wylej', x: E.x + 520, y: E.y + 40, strefa: 'mieszkaniowa' });
  const w = strefaMiasta(m, m.stan.strefy.find((s) => s.typ === 'mieszkaniowa').klucz), o = { ziarno: 417, stan: m.stan };
  const wzor = gruntStrefy(w.strefa, w.budynki, o), modele = gruntStrefy(w.strefa, w.budynki, { ...o, rabaty: 1.6 }), R = modele.propy.filter((q) => q.rodzina === 'rabata');
  assert.ok(R.length > 3, `rabat ${R.length}`); assert.equal(R.length, wzor.liczby.rabaty);
  for (const q of R) assert.ok(q.wariant >= 1 && q.wariant <= 4 && q.skala * 1.6 > 1.09 && q.skala * 1.6 < 2.11 && q.z > 0.1, JSON.stringify(q));
  assert.deepEqual(modele.propy.filter((q) => q.rodzina !== 'rabata'), wzor.propy, 'reszta wypełnień bez zmian');
  const wierz = (g) => g.kawalki.reduce((n, k) => n + k.pozycje.length / 3, 0);
  assert.ok(wierz(wzor) - wierz(modele) >= 16 * R.length, 'w gruncie nie ma malowanych kół');
});
