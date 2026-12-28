import test from 'node:test';
import assert from 'node:assert/strict';
import { DataTexture, Scene } from 'three/webgpu';
import { zbuduj } from './helpers/swiatlaProbne.mjs';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { podejsciaOrbity, wyborStoczni, PODEJSCIE_ZIEMI } from '../src/gra/stocznia/stanStoczni.js';
import { utworzLad } from '../src/game/ringSzeroki/teren.js';
import { ladKonstrukcji } from '../src/game/ringSzeroki/ladKonstrukcji.js';
import { GRODZ_Z } from '../src/game/ringSzeroki/konstrukcja.js';
import { DOL, LICO, GORA, PLECY, PRZELECZ, POWROT } from '../src/game/ringSzeroki/wymiary.js';
import * as siec from '../src/game/ringSzeroki/siatka.js';
import { obrazLadu } from '../src/3d/ringSzeroki/obraz.js';
import { ustawTrybCieniCial3D } from '../src/3d/sunShadowMask.js';

import { gruntLadu } from '../src/okrety-szkielet/ring/gruntLadu.js';
import { utworzObwod } from '../src/game/tor21/obwod21.js';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const uklad = zbudujDuzyUklad(21);
const ring = uklad.planets.find(p => p.id === 'earth').ringTN;
const o = ring.plan.orbita, G = gruntLadu(o);

test('Jedna obręcz i port na dużej Ziemi, lista bez podejść do dawnej fali', () => {
  assert.equal(wyborStoczni(null, uklad), 'C');
  assert.equal(podejsciaOrbity(uklad), PODEJSCIE_ZIEMI);
  assert.ok(!PODEJSCIE_ZIEMI.opcje.some(q => ['BULWAR','KORONA','LOGGIA'].includes(q.wartosc)));
  assert.equal(o.ladRingu, uklad.ladowanie.ladRingu);
  assert.equal(DOL, -150000);
  assert.ok(!gruntLadu(null));
});

test('Generator w rdzeniu i siatce zgadza się na szwie, zboczach, przełęczach i pod kadłubem', () => {
  const L = ladKonstrukcji(o);
  for (const s of [0, -18000, 540000, 1530000, PRZELECZ, POWROT, 8e6, 25e6]) {
    const p = L.przekroj(s), koniec = p.do;
    for (let i = 0; i <= 120; i++) {
      const d = Math.max(koniec*i/120, GRODZ_Z - DOL), a = L.probka(p,d,{}), v = L.punkt(p,d,a.h,{});
      const bok = Math.hypot(v.x,v.y) - o.r;
      assert.ok(Math.abs(G.odstep(s,bok,v.z)) < 1e-6);
      assert.ok(Math.abs(G.odstep(s,PLECY,v.z)) < 1e-6);
      assert.ok(G.odstep(s,bok-10,v.z) > 9.99);
      assert.ok(G.odstep(s,bok+10,v.z) <= 1e-6);
      if (!i) assert.ok(a.h >= 600 && a.h < 760, `${s}: ${a.h}`);      // taras pod dolną ścianą konstrukcji
      if (d > 11500 && d < 14000 && s !== PRZELECZ && s !== POWROT) assert.ok(a.h >= 200 && a.h <= 8000);
      if (s === PRZELECZ || s === POWROT) assert.ok(a.h <= 2000);
    }
    assert.ok(Math.abs(G.odstep(s,-5300,GRODZ_Z)) < 1e-6);
    if (!s) assert.ok(G.odstep(s,-5300,-5500) < 0 && G.odstep(s,0,GORA) === 0);
  }
  for (const d of [0, 1000, 58200, 140000]) assert.deepEqual(L.probka(L.przekroj(0),d,{}), L.probka(L.przekroj(L.obwod),d,{}));
});

test('Kadłub i prędkość zatrzymują się na wszystkich ścianach, niezależnie od kolizji kanału', () => {
  const L = ladKonstrukcji(o), p = L.przekroj(0), obrys = { x0:-10, x1:10, y0:-10, y1:10, z0:-10, z1:10 };
  const b = { radius: 18 }, R = [p.cos, -p.sin,0,p.sin,p.cos,0,0,0,1];
  const ok = { model: { bodies:[b], D:{_refreshRot:()=>R} }, d:{ obrys } };
  const g = gruntLadu({ x:0, y:0, ladRingu:o.ladRingu });
  for (const [bok,z,dr,dz] of [[LICO-L.probka(p,75000,{}).h,-75000,1,0],[PLECY,-74000,-1,0],[0,GORA,0,-1],[0,GRODZ_Z,0,1],[LICO-L.probka(p,5200,{}).h,DOL+5200,1,0]]) {
    b.pos = {x:(o.r+bok)*p.cos,y:(o.r+bok)*p.sin,z};
    b.vel = {x:dr*p.cos*100,y:dr*p.sin*100,z:dz*100};
    assert.equal(g.kontakt(ok),true);
    assert.ok(g.odstep(0,Math.hypot(b.pos.x,b.pos.y)-o.r,b.pos.z) > 9.99);
    assert.ok(Math.hypot(b.vel.x,b.vel.y,b.vel.z) < 100);
  }
});

test('szum terenu i zwykły kontakt ze stokiem nie alokują w pętli', async () => {
  const L = ladKonstrukcji(o), q = {}, grunt = gruntLadu({ x: 0, y: 0, ladRingu: o.ladRingu });
  const c = Math.cos(o.kat), s = Math.sin(o.kat), R = [c,-s,0,s,c,0,0,0,1];
  const rho = o.r + LICO - L.probka(L.przekroj(0), 75000, q).h;
  const pos = { x: rho*c, y: rho*s, z: -75000.25 }, vel = { x: c, y: s, z: .25 };
  const obrys = { x0:-10, x1:10, y0:-10, y1:10, z0:-10, z1:10 };
  const ok = { model: { bodies: [{ radius: 18, pos, vel }], D: { _refreshRot: () => R } }, d: { obrys } };
  const probka = i => L.probka(L.przekroj(i*91.7), i*5.25, q);
  function kontakt(i) {
    pos.x = rho*c; pos.y = rho*s; pos.z = -75000 + (i % 5)*.25;
    vel.x = c; vel.y = s; vel.z = .25;
    return grunt.kontakt(ok);
  }
  assert.ok(kontakt(0));
  for (const [krok, n] of [[probka, 20000], [kontakt, 2000]]) {
    const warm = () => { for (let i = 0; i < n; i++) krok(i); };
    const b = await untilSteady(() => allocatedBytes(krok, n), x => x / n < 4, { warm });
    assert.ok(b / n < 4, `${krok.name}: ${b / n} B na odczyt`);
  }
});

test('Dawny obwód od rozjazdu do miasta A z miejscem na platformę', () => {
  const T = utworzObwod(o, 160*o.krok), q = {};
  let luz = Infinity;
  for (let u = 0; u <= T.koniec; u += 80) {
    T.poza(u,0,0,q);
    luz = Math.min(luz, G.odstep(T.naRing(u), Math.hypot(q.x,q.y)-o.r, q.z));
  }
  assert.ok(luz > 900, 'najmniejszy odstęp ' + luz);
});

test('siatka przy oku: obwód, wnętrze, spód i krawędzie pokryte raz, także przy szwie i po zmianie okna', () => {
  const l = utworzLad(o), s = siec.siatkaLadu(l);
  const { adresLadu: a, gleba } = s.dane;
  for (const [luk, z, nad] of [[0, 0, 20000000], [-250, 0, 4000], [502, 0, 4000], [50000, -145000, 12800], [7e6, -75000, 2000]]) {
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

test('wierzch, obie burty i spód są widoczne od zewnątrz', () => {
  {
    const l = utworzLad(o), s = siec.siatkaLadu(l);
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
      const gora = -radialna, glab = pion;
      assert.ok(rodzaj === 0 ? gora > 0 : rodzaj === 2 ? gora < 0 : glab * rodzaj > 0);
    }
    assert.equal(rodzaje.size, 4);
  }
});

test('materiał lądu w Core3D: rozgrzewka rzeczywistej siatki, pozycje lokalne, światło i zamknięty budżet buforów', () => {
  ustawTrybCieniCial3D(true);
  {
    const l = utworzLad(o), C = { scene: new Scene(), warmup: { add(w) { this.w = w; } } };
    const obraz = obrazLadu(C, l, { x: 31000000, y: -56000000 }, siec, new DataTexture());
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
