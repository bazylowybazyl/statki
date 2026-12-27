// Pamięć kafli na karcie: odlot od planety, druga planeta i powrót (`src/3d/planetaReguly/kafleTSL.js`). Prawdziwy renderer three na atrapie karty.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { Fn, dFdx, dFdy, float, max, length, normalize, positionLocal, vec2, vec3, vec4 } from 'three/tsl';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { zestawMarsa } from '../src/3d/marsLot/zestawMarsa.js';
import { kafleKuli } from '../src/3d/planetaReguly/kafleTSL.js';
import { PELNY, ROZMIARY, mnoznikRzedu } from '../src/3d/planetaReguly/kafle.js';

const A = atrapaGpu(), renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst });
await renderer.init();
const R = 6371000, kam = new THREE.PerspectiveCamera(50, 16 / 9, 1000, 1e9); kam.updateMatrixWorld();

function planeta(nazwa) {
  const kafle = kafleKuli(nazwa, { grunt: dir => ({ barwa: vec3(dir.x.abs()), woda: float(0), nachylenie: vec2(0) }), dane: {} }, R), material = new THREE.NodeMaterial();
  material.fragmentNode = Fn(() => { const d = normalize(positionLocal).toVar(), x = dFdx(d).toVar(), y = dFdy(d).toVar(), g = kafle.czytaj(d, x, y, max(length(x), length(y)).mul(R)); return vec4(g.barwa.add(g.noc).add(g.woda), 1); })();
  const kula = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 16), material), scena = new THREE.Scene(); kula.frustumCulled = false; scena.add(kula);
  kafle.warm(renderer); kafle.stan.dane = true;
  return { kafle, scena };
}
const p = planeta('a'), q = planeta('b'), oko = new THREE.Vector3(), patrzy = new THREE.Quaternion();
let czas = 1000;
/** `n` klatek po 16 ms: okręt na wysokości `hA` nad pierwszą planetą i `hB` nad drugą [m]. */
function klatki(n, hA, hB) {
  for (let i = 0; i < n; i++) {
    czas += 16; renderer.info.frame++;
    for (const [x, h] of [[p, hA], [q, hB]]) { x.kafle.widok(oko.set(0, 0, R + h), patrzy, kam.projectionMatrix, 1440); x.kafle.krok(renderer, czas); renderer.render(x.scena, kam); }
  }
}
const mb = x => Math.round(x.kafle.atlas.reduce((s, t) => { const g = renderer.backend.get(t).texture; assert.ok(!g.zniszczona, 'atlas żyje'); return s + g.width * g.height * 4; }, 0) / 1e6);

test('adresy wszystkich kafli trafiają do właściwego rzędu przy każdym rozmiarze atlasu', () => {
  for (const w of ROZMIARY) for (let nr = 0; nr < w * w; nr++) {
    const y = (nr * mnoznikRzedu(w)) >>> 16;
    assert.equal(y, Math.floor(nr / w));
    assert.equal(nr - y * w, nr % w);
  }
});

test('zestaw Marsa nie wypieka zbędnych poziomów przy gruncie', () => {
  const mars = zestawMarsa(), k = kafleKuli('Mars', mars, mars.dane.R);
  k.stan.dane = true;
  k.widok(oko.set(0, 0, mars.dane.R + 500), patrzy, kam.projectionMatrix, 1440);
  const karta = { compute() {} };
  for (let i = 0; i < 16; i++) k.krok(karta, 1 + i * 16);
  assert.equal(Math.max(...k.cpu.poziom), 10);
  assert.equal(k.cpu.stan.brakuje, 0);
});

test('odlot, inna planeta, powrót: pamięć ma tylko ta, przy której jest okręt', () => {
  const blisko = 368000, daleko = 3e8, pelna = Math.round((ROZMIARY.at(-1) * PELNY) ** 2 * 8 / 1e6);
  klatki(20, blisko, daleko);
  assert.equal(mb(p), pelna); assert.ok(mb(q) <= 3, `daleka planeta trzyma ${mb(q)} MB`); assert.ok(p.kafle.cpu.stan.gotowe && q.kafle.cpu.stan.gotowe);
  // Odlot: pamięć schodzi po kilku sekundach, a nie w pierwszej klatce.
  klatki(10, daleko, blisko); assert.equal(mb(p), pelna); assert.equal(mb(q), pelna);
  klatki(200, daleko, blisko); assert.ok(mb(p) <= 3, `opuszczona planeta trzyma ${mb(p)} MB`);
  // Sąsiednia planeta na niebie (22 tys. km) ma ostrą tarczę za ułamek pełnej pamięci.
  klatki(10, 2.2e7, blisko); assert.ok(mb(p) > 3 && mb(p) < pelna / 5, `tarcza z 22 tys. km: ${mb(p)} MB`); assert.ok(!p.kafle.cpu.stan.przepelnione);
  // Powrót: pełna pamięć od razu, a kadr układa się w kilka klatek.
  klatki(12, blisko, daleko); assert.equal(mb(p), pelna); assert.ok(p.kafle.cpu.stan.gotowe && !p.kafle.cpu.stan.brakuje);
  klatki(200, blisko, daleko); assert.ok(mb(q) <= 3);
  assert.deepEqual(A.zle, []);
});

test('krążenie na granicy rozmiaru niczego nie przelicza w kółko', () => {
  klatki(400, 1.1e7, 3e8); const n = p.kafle.stan.wypiekow, mbPrzed = mb(p);
  for (let i = 0; i < 40; i++) klatki(20, 1.1e7 + (i % 2 ? 4e5 : -4e5), 3e8);
  assert.equal(mb(p), mbPrzed); assert.ok(p.kafle.stan.wypiekow - n < 200, `w kółko ${p.kafle.stan.wypiekow - n} kafli`);
  assert.deepEqual(A.zle, []);
});

test('indeks kafli wskazuje te same miejsca, rodziców i czasy co drzewo, także po wyczyszczeniu', () => {
  const k = kafleKuli('indeks', { grunt: dir => ({ barwa: dir, woda: float(0), nachylenie: vec2(0) }), dane: { indeksKafli: true } }, R);
  const c = k.cpu, tab = c.indeks, pocz = c.wezly.length, karta = { compute() {} };
  assert.equal(p.kafle.cpu.indeks, undefined);
  assert.equal(tab.length, pocz + 4096 * 4);
  k.stan.dane = true;
  let t = 0, trafienia = 0, najwyzej = 0;
  function sprawdz() {
    assert.deepEqual(tab.subarray(0, pocz), c.wezly);
    const miejsca = new Set();
    for (let nr = 0; nr < c.zajety.length; nr++) {
      if (!c.zajety[nr]) continue;
      const L = c.poziom[nr], n = 2 ** L, sciana = c.sciana[nr];
      // Dolna krawędź kafla i ostatni punkt tuż przed górną. Tak jak naScianie, wykluczamy st = 1.
      for (const f of [0, 1 - 2 ** -10]) {
        const s = Math.fround(Math.min((c.kx[nr] + f) / n, 0.9999999)), v = Math.fround(Math.min((c.ky[nr] + f) / n, 0.9999999));
        const klucz = sciana * 2 ** 27 + n * n + Math.floor(s * n) * n + Math.floor(v * n);
        const i = pocz + 4 * (Math.imul(klucz, 0x9e3779b1) >>> 20);
        assert.ok(tab[i]);
        if (tab[i] !== klucz) {
          const inny = tab[i + 1];
          assert.ok(c.uzyty[inny] > c.uzyty[nr] || (c.uzyty[inny] === c.uzyty[nr] && c.poziom[inny] >= L));
          continue;
        }
        let a = sciana, b = a, x = 2 * s, y = 2 * v;
        for (let j = 0; j < L; j++) {
          b = a; a = c.dzieci[4 * b + (x & 1) + 2 * (y & 1)];
          x *= 2; y *= 2;
        }
        assert.equal(a, nr); assert.equal(tab[i + 1], a); assert.equal(tab[i + 2], b); assert.equal(tab[i + 3], c.wezly[4 * a + 2]);
        assert.equal(x, 2 * n * s); assert.equal(y, 2 * n * v);
        miejsca.add(i); trafienia++; najwyzej = Math.max(najwyzej, L);
      }
    }
    for (let i = pocz; i < tab.length; i += 4) if (tab[i]) assert.ok(miejsca.has(i), 'brak starego wpisu');
  }
  for (const h of [3e8, 3000, 368000, 3e8]) {
    k.widok(oko.set(0, 0, R + h), patrzy, kam.projectionMatrix, 1440);
    for (let j = 0; j < 32; j++) if (k.krok(karta, t += 100)) sprawdz();
  }
  c.wyczysc(); assert.ok(k.krok(karta, t += 100)); sprawdz();
  assert.ok(trafienia > 0); assert.equal(najwyzej, 13);
  k.dispose();
});
