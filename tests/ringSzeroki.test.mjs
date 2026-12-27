import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, DataTexture, Scene } from 'three/webgpu';
import { zbuduj } from './helpers/swiatlaProbne.mjs';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { utworzRejestr } from '../src/gra/przelaczniki.js';
import { wybierzRing } from '../src/gra/ringSzeroki/wybor.js';
import { podejsciaOrbity, wyborStoczni, PODEJSCIE_ZIEMI } from '../src/gra/stocznia/stanStoczni.js';
import { modulSzerokiegoRingu } from '../src/gra/ringSzeroki/modul.js';
import { utworzLad } from '../src/game/ringSzeroki/teren.js';
import { BOK_KOSMOS } from '../src/game/ringSzeroki/wymiary.js';
import * as siec from '../src/game/ringSzeroki/siatka.js';
import { obrazLadu } from '../src/3d/ringSzeroki/obraz.js';
import { ustawTrybCieniCial3D } from '../src/3d/sunShadowMask.js';

const orbita = (ksztalt, szerokosc = 150000, seed = 21) =>
  ({ kat: .67, r: 6721000, proba: { ksztalt, szerokosc, seed } });
const planeta = u => u.planets.find(p => p.id === 'earth');
const wybor = adres => wybierzRing(utworzRejestr({ adres }));
const warianty = ['plaski', 'ziemia', 'kosmos'];

test('F2 bez wyboru lub ze starą zabudową nie zmienia planu i nie tworzy obrazu lądu', async () => {
  for (const adres of ['', '?ringKsztalt=dzisiejszy&ringSzerokosc=80', '?ringKsztalt=inne']) {
    assert.equal(wybor(adres), null);
    const uklad = zbudujDuzyUklad(21, 'wyl', wybor(adres));
    const p = planeta(uklad);
    assert.deepEqual(p.ringTN, planeta(zbudujDuzyUklad(21)).ringTN);
    assert.ok(!('probaRingu' in p.ladowanie) && !('proba' in p.ringTN.plan.orbita));
    assert.equal(podejsciaOrbity(uklad), PODEJSCIE_ZIEMI);
    assert.equal(wyborStoczni(null, uklad), 'C');
    await modulSzerokiegoRingu.start({ uklad, get Core3D() { assert.fail('dzisiejszy tworzy materiały'); } });
    assert.equal(modulSzerokiegoRingu.hak(), null);
  }
});

test('F2 wybiera jedną szerokość całkowitą, pokazuje przylot lub miejsce startu i pamięta wybór', () => {
  const magazyn = { getItem() { return this.zapis; }, setItem(k, v) { this.zapis = v; } };
  const R = utworzRejestr({ magazyn });
  assert.equal(wybierzRing(R), null);
  assert.equal(R.wartosc('ringSzerokosc'), 150);
  R.ustaw('ringKsztalt', 'plaski');
  R.ustaw('ringSzerokosc', 220);
  const F = utworzRejestr({ magazyn }), proba = wybierzRing(F);
  assert.deepEqual(proba, { ksztalt: 'plaski', szerokosc: 220000, przylot: 'gora' });
  assert.ok(!F.ma('ringStart'));
  const u = zbudujDuzyUklad(21, 'wyl', proba);
  assert.equal(wyborStoczni(F, u), 'C');
  assert.equal(podejsciaOrbity(u).domyslna, 'PRZYLOT');
  assert.ok(!podejsciaOrbity(u).opcje.some(o => ['KORONA', 'BULWAR', 'LOGGIA', 'CENTRUM'].includes(o.wartosc)));
  F.ustaw('ringKsztalt', 'ziemia');
  const P = utworzRejestr({ magazyn, adres: '?ringStart=noc' }), pion = wybierzRing(P);
  assert.equal(pion.start, 'noc');
  assert.ok(!P.ma('ringPrzylot'));
  assert.equal(wyborStoczni(P, zbudujDuzyUklad(21, 'wyl', pion)), null);
  assert.ok(P.ustaw('ringKsztalt', 'kosmos'));
  P.ustaw('ringStart', 'noc');
  const K = utworzRejestr({ magazyn }), kosmos = wybierzRing(K);
  assert.deepEqual(kosmos, { ksztalt: 'kosmos', szerokosc: 220000, start: 'noc' });
  assert.ok(!K.ma('ringPrzylot'));
  assert.equal(wyborStoczni(K, zbudujDuzyUklad(21, 'wyl', kosmos)), null);
  assert.equal(wybor('?ringKsztalt=kosmos').start, 'slonce');
});

test('wszystkie ułożenia domykają obwód, mieszczą się w obu krawędziach i mają górski brzeg 4–8 km', () => {
  for (const ksztalt of warianty) for (const w of [80000, 150000, 220000]) {
    const l = utworzLad(orbita(ksztalt, w));
    const znak = ksztalt === 'kosmos' ? 1 : ksztalt === 'ziemia' ? -1 : 0;
    assert.equal(l.pion, znak !== 0);
    const q = {}, xyz = {};
    let woda = 0, suchy = 0;
    for (let i = 0; i <= 192; i++) {
      const s = i * l.obwod / 192, p = l.przekroj(s);
      for (const d of [p.od, .5 * w, w]) {
        l.probka(p, d, q);
        l.punkt(p, d, q.h, xyz);
        const r = Math.sqrt(xyz.x ** 2 + xyz.y ** 2);
        if (d === w || (d === 0 && l.pion)) assert.ok(q.h - l.z >= 4000 && q.h - l.z <= 8000);
        if (d === .5 * w) {
          assert.ok(q.h - l.z < 4000);
          if (q.woda > 0) woda++; else suchy++;
        }
        assert.ok(Math.abs((znak ? znak * (r - l.r) : xyz.z) - q.h) < 1e-6);
        assert.ok(Math.abs((l.pion ? xyz.z + w / 2 : l.r + BOK_KOSMOS - r) - d) < 1e-6);
        assert.ok(p.spod < q.h);
      }
    }
    assert.ok(woda > 0 && suchy > 0);
    for (const d of [25000, w / 2, w]) {
      const a = l.probka(l.przekroj(0), d, {}), b = l.probka(l.przekroj(l.obwod), d, {});
      assert.deepEqual(a, b);
      assert.notEqual(a.las, l.probka(l.przekroj(36864), d, {}).las);
      const inny = utworzLad(orbita(ksztalt, w, 22));
      assert.notEqual(a.las, inny.probka(inny.przekroj(0), d, {}).las);
    }
  }
});

test('po odwróceniu teren zachowuje rzeźbę i wodę, a poszycie leży po stronie Ziemi', () => {
  const a = utworzLad(orbita('ziemia')), b = utworzLad(orbita('kosmos'));
  for (const s of [-500, 0, 1570000, a.obwod * .71]) {
    const p = a.przekroj(s), q = b.przekroj(s);
    for (const d of [0, 25000, 75000, 150000]) {
      const grunt = a.probka(p, d, {});
      assert.deepEqual(b.probka(q, d, {}), grunt);
      for (const h of [grunt.h, p.spod]) {
        const x = {}, y = {};
        a.punkt(p, d, h, x);
        b.punkt(q, d, h, y);
        assert.equal(x.z, y.z);
        assert.ok(Math.abs(x.x + y.x - 2 * a.r * p.cos) < 1e-6);
        assert.ok(Math.abs(x.y + y.y - 2 * a.r * p.sin) < 1e-6);
        if (h === p.spod) assert.ok(Math.hypot(y.x, y.y) < b.r);
      }
    }
  }
  const k = siec.siatkaLadu(b).ustaw(b.r + 6000, 0, 0);
  assert.equal(k.vOka, .5);
  assert.equal(k.dal, 0);
});

test('siatka przy oku: obwód, wnętrze, spód i krawędzie pokryte raz, także przy szwie i po zmianie okna', () => {
  const l = utworzLad(orbita('ziemia')), s = siec.siatkaLadu(l);
  const { adresLadu: a, gleba } = s.dane;
  for (const [luk, z, nad] of [[0, 0, 20000000], [-250, 0, 4000], [502, 0, 4000], [50000, 75000, 12800], [7e6, -75000, 2000]]) {
    const p = l.przekroj(luk), x = p.cos * (l.r - nad), y = p.sin * (l.r - nad);
    const k = s.ustaw(x, y, z);
    assert.ok(nad > 1e6 ? k.ile === 1 : k.ile >= 7);
    let gorny = 0, dolny = 0, sciany = 0;
    for (let i = 0; i < k.liczba; i += 3) {
      const b = s.indeks[i] * 4, c = s.indeks[i + 1] * 4, d = s.indeks[i + 2] * 4;
      const pole = Math.abs((a[c] - a[b]) * (a[d + 1] - a[b + 1]) - (a[d] - a[b]) * (a[c + 1] - a[b + 1])) * .5;
      if (a[b + 3] === 0) gorny += pole;
      else if (a[b + 3] === 2) dolny += pole;
      else {
        assert.ok(gleba[b + 1] !== gleba[c + 1] || gleba[b + 1] !== gleba[d + 1]);
        sciany += .5 * (Math.max(a[b], a[c], a[d]) - Math.min(a[b], a[c], a[d]));
      }
    }
    assert.equal(gorny, 1);
    assert.equal(dolny, 1);
    assert.equal(sciany, 2);
    assert.equal(s.ustaw(x, y, z).nowe, 0);
  }
  for (const [nazwa, tab] of Object.entries(s.dane)) assert.ok(tab.every(Number.isFinite), nazwa);
});

test('wierzch, obie burty i spód są widoczne od zewnątrz w każdym ułożeniu', () => {
  for (const ksztalt of warianty) {
    const l = utworzLad(orbita(ksztalt)), s = siec.siatkaLadu(l);
    const { position, lokalna, adresLadu } = s.dane;
    const p = (i, j) => position[3 * i + j] + lokalna[3 * i + j];
    const stan = s.ustaw(20000000, 0, 0), rodzaje = new Set();
    for (let i = 0; i < stan.liczba; i += 3) {
      const a = s.indeks[i], b = s.indeks[i + 1], c = s.indeks[i + 2], rodzaj = adresLadu[a * 4 + 3];
      rodzaje.add(rodzaj);
      const x = p(a, 0), y = p(a, 1), z = p(a, 2);
      const dx = p(b, 0) - x, dy = p(b, 1) - y, dz = p(b, 2) - z;
      const ex = p(c, 0) - x, ey = p(c, 1) - y, ez = p(c, 2) - z;
      const radialna = (dy * ez - dz * ey) * x + (dz * ex - dx * ez) * y;
      const pion = dx * ey - dy * ex;
      const gora = ksztalt === 'kosmos' ? radialna : ksztalt === 'ziemia' ? -radialna : pion;
      const glab = l.pion ? pion : -radialna;
      assert.ok(rodzaj === 0 ? gora > 0 : rodzaj === 2 ? gora < 0 : glab * rodzaj > 0);
    }
    assert.equal(rodzaje.size, 4);
  }
});

test('materiał lądu w Core3D: rozgrzewka rzeczywistej siatki, pozycje lokalne, światło i zamknięty budżet buforów', () => {
  ustawTrybCieniCial3D(true);
  for (const ksztalt of warianty) {
    const l = utworzLad(orbita(ksztalt)), C = { scene: new Scene(), warmup: { add(w) { this.w = w; } } };
    const obraz = obrazLadu(C, l, { x: 31000000, y: -56000000 }, new Vector3(1, 0, 0), siec, new DataTexture());
    assert.equal(C.warmup.w.phase, 'loading');
    assert.deepEqual(C.warmup.w.objects(), C.scene.children);
    const b = zbuduj(C.scene.children[0]);
    assert.match(b.vertexShader, /doRodzica/);
    // Pierwsze użycie macierzy w gałęzi brył osad zerowało ją dla całej reszty powierzchni.
    assert.doesNotMatch(b.vertexShader, /if\s*\([^{}]+2\.5[^{}]*\{[^}]*modelViewMatrix\s*=/);
    assert.ok(siec.SIEC.od > 2.5 && siec.SIEC.do < 3);
    assert.match(b.fragmentShader, /vGlebaTN/);
    assert.match(b.fragmentShader, /beltVolActive/);
    assert.match(b.fragmentShader, /asin\(/);
    assert.ok(2 * obraz.stan().bajtyBuforow < 180e6);
  }
});
