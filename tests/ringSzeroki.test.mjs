import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kepyDrzew, MAKS_KEP } from '../src/game/ringSzeroki/drzewa.js';
import { DataTexture, Matrix4, PerspectiveCamera, Scene } from 'three/webgpu';
import { srodowisko, zbuduj } from './helpers/swiatlaProbne.mjs';
import { tlumaczRysunek } from './helpers/wgslPiksel.mjs';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { podejsciaOrbity, wyborStoczni, PODEJSCIE_ZIEMI } from '../src/gra/stocznia/stanStoczni.js';
import { utworzLad } from '../src/game/ringSzeroki/teren.js';
import { GRODZ_Z } from '../src/game/ringSzeroki/konstrukcja.js';
import { DOL, LICO, GORA, PLECY, PRZELECZ, POWROT } from '../src/game/ringSzeroki/wymiary.js';
import { MAPA_LADU } from './helpers/ladRingu.mjs';
import { MAKS_PLATOW } from '../src/game/ringSzeroki/okna.js';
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
  const L = utworzLad(o);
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
      if (s === PRZELECZ || s === POWROT) assert.ok(a.h <= 2000);
    }
    assert.ok(Math.abs(G.odstep(s,-5300,GRODZ_Z)) < 1e-6);
    if (!s) assert.ok(G.odstep(s,-5300,-5500) < 0 && G.odstep(s,0,GORA) === 0);
  }
  for (const d of [0, 1000, 58200, 140000]) assert.deepEqual(L.probka(L.przekroj(0),d,{}), L.probka(L.przekroj(L.obwod),d,{}));
});

test('Kadłub i prędkość zatrzymują się na wszystkich ścianach, niezależnie od kolizji kanału', () => {
  const L = utworzLad(o), p = L.przekroj(0), obrys = { x0:-10, x1:10, y0:-10, y1:10, z0:-10, z1:10 };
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
  const L = utworzLad(o), q = {}, grunt = gruntLadu({ x: 0, y: 0, ladRingu: o.ladRingu });
  const luk = 2838, kat = o.kat - luk/o.r, c = Math.cos(kat), s = Math.sin(kat), R = [c,-s,0,s,c,0,0,0,1];      // między podporami toru
  const rho = o.r + LICO - L.probka(L.przekroj(luk), 75000, q).h;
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

const OPIS_DRZEW = JSON.parse(readFileSync(new URL('../assets/terra-nova/tor21-drzewa/drzewa.json', import.meta.url), 'utf8'));
const obrazProbny = () => {
  const l = utworzLad(o), C = { scene: new Scene(), wpisy: [], kroki: [], warmup: { add(w) { C.wpisy.push(w); } }, addFxStep(k) { C.kroki.push(k); } };
  const S = { x: 31000000, y: -56000000 }, t = () => new DataTexture(new Uint8Array(4), 1, 1);
  return { l, C, S, obraz: obrazLadu(C, l, MAPA_LADU, S, 1.92, { zbocze: t(), grunt: t(), skala: t(), nurt: t(), blacha: t() }, null, null, { opis: OPIS_DRZEW, barwa: t(), ksztalt: t() }) };
};
const kamera = (l, S, luk, d, nad, przod) => { const a = l.kat - luk / l.r, r = l.r + LICO - nad; return { position: { x: S.x + r * Math.cos(a), y: S.y + r * Math.sin(a), z: DOL + d }, przod, fov: 50, viewW: 1600, viewH: 900 }; };

test('wierzchołek płata stoi dokładnie na gruncie rdzenia, ściany i spód patrzą na zewnątrz', () => {
  const { l, S, obraz } = obrazProbny();
  const b = zbuduj(obraz.model), P = tlumaczRysunek(b.vertexShader, { galezie: true }), T = obraz.wypiek.T, stan = obraz.okna.stan;
  const poz = P.wyjscia.find(q => q.nazwa === 'vLadTN'), wy = new Float64Array(P.rozmiarWy), I = new Float64Array(P.rozmiarWe), pusty = { v: new Float64Array(8), dx: new Float64Array(8), dy: new Float64Array(8) };
  const we = Object.fromEntries(P.wejscia.map(q => [q.nazwa, q.od])), M = new Matrix4(), kam3 = new PerspectiveCamera(), c = {};
  let n = 0;
  for (const [luk, d, nad] of [[4720000, 30000, 7000], [100, 70000, 9000], [2060000, 3000, 5000], [30e6, 140000, 2500]]) {
    obraz.naraz(99); obraz.ustaw(kamera(l, S, luk, d, nad, [0, 0, -1])); stan.wszystkie = true; obraz.okna.platy({ przod: [1, 0, 0], polowa: 1 });
    // Okno wysokości liczy rdzeń: tym samym wzorem, z oczkiem poziomu.
    const R = obraz.okna.rozklad, tekstury = { [T.wys.name]: (G, x, y, w) => {
      let znaleziony = null;
      for (const q of obraz.okna.okna) if (q.czynne && q.warstwa === w && (q.l < 8 || y >= q.wiersz && y < q.wiersz + q.wierszy * q.dl / 1024)) znaleziony = q;
      const q = znaleziony, sk = 2 ** q.l; let i, j;
      if (q.l < 8) { i = q.i0 + ((x - q.i0) % 1024 + 1024) % 1024; j = q.j0 + ((y - q.j0) % 1024 + 1024) % 1024; } else { const pas = Math.floor((y - q.wiersz) / q.wierszy); i = x + pas * 1024; i = q.i0 + ((i - q.i0) % q.dl + q.dl) % q.dl; j = (y - q.wiersz) % q.wierszy; }
      const N = 2 ** 25, p = l.przekroj(((i * sk) % N + N) % N * l.jednostka); l.q[0] = j * sk * l.jednostka; l.probkaT(p, c, q.oczko); G[0] = c.h;
    } }, O = srodowisko(b, kam3, tekstury, M); void R;
    for (let k = 0; k < stan.nPlatow; k += 37) {
      const pl = stan.platy.subarray(4 * k, 4 * k + 4); if (pl[0] > 9) continue;
      for (const [gi, gj] of [[0, 0], [17, 6], [32, 32], [9, 31]]) {
        I.set([gi, gj, 0], we.position); I.set(pl, we.plat); P.f(I, O, wy, pusty);
        const [dx, dd, h, rodzaj] = wy.slice(poz.od, poz.od + 4), s = (stan.X + dx) * l.jednostka, dl = (stan.D + dd) * l.jednostka, p = l.przekroj(s);
        assert.equal(rodzaj, pl[3]);
        if (rodzaj === 3) { assert.equal(h, LICO - PLECY); continue; }
        assert.ok(dl > -1 && dl < p.do + 1);
        if (rodzaj === 0 && Math.abs(dx) < 90 * 2 ** pl[0]) { l.probka(p, dl, c); n++; const oczko = 2 ** pl[0] * l.jednostka; assert.ok(Math.abs(h - c.h) < 3 + (c.strome > .5 ? 1.5 : .55) * oczko, `poziom ${pl[0]}: ${h} i ${c.h}`); }
      }
    }
  }
  assert.ok(n > 40, n + ' punktów przy oku');
});

test('ląd, tunele i podpory w Core3D: rozgrzewka przed grą, jeden krok karty, cienie i światło ze źródeł', () => {
  ustawTrybCieniCial3D(true);
  const { l, C, S, obraz } = obrazProbny();
  assert.ok(C.wpisy.every(w => w.phase === 'loading' && (w.variant || w.name === 'Powietrze nad lądem ringu')));
  assert.equal(obraz.niebo.visible, false, 'próba powietrza jest domyślnie wyłączona');
  assert.deepEqual(new Set(C.wpisy.flatMap(w => w.objects())), new Set(C.scene.children));
  assert.equal(C.kroki.length, 1);
  const b = zbuduj(obraz.model);
  assert.match(b.fragmentShader, /asin\(/);
  assert.match(b.fragmentShader, /beltVolActive/);
  assert.ok((b.fragmentShader.match(/var<uniform>/g) || []).length <= 12);
  obraz.ustaw(kamera(l, S, 4690000, 75000, 8800, [0, 0, -1]));
  assert.ok(obraz.okna.stan.nPlatow > 0 && obraz.okna.stan.nPlatow < MAKS_PLATOW);
  // Oko stoi: nic do liczenia. Oko w pędzie 90 km/s: tylko odsłonięte kolumny.
  obraz.ustaw(kamera(l, S, 4690000, 75000, 8800, [0, 0, -1]));
  assert.equal(obraz.okna.stan.punktow, 0);
  obraz.ustaw(kamera(l, S, 4691500, 75000, 8800, [0, 0, -1]));
  assert.ok(obraz.okna.stan.punktow > 20000 && obraz.okna.stan.punktow < 260000, 'w klatce ' + obraz.okna.stan.punktow);
});

test('las: shadery wszystkich siatek lądu przechodzą przez tłumacz WGSL, a kępy nie nakładają się na siebie', () => {
  const { l, C, S, obraz } = obrazProbny();
  // Karta odrzuca shader z niedozwolonym działaniem w całości i rzecz po prostu się nie rysuje.
  for (const siatka of C.scene.children) { const b = zbuduj(siatka); tlumaczRysunek(b.vertexShader, { galezie: true }); assert.ok(b.fragmentShader.length > 200, siatka.name); }
  obraz.ustaw(kamera(l, S, 4643400, 85600, 1000, [0, 0, -1]));
  const okna = obraz.okna.stan, out = new Float32Array(4 * MAKS_KEP), n = kepyDrzew({ ...okna, odl: 400 }, { przod: [1, 0, 0], polowa: 1.6 }, l, out), zajete = new Set();
  assert.ok(n > 100 && n < MAKS_KEP, n + ' kęp');
  for (let k = 0; k < n; k++) {
    const [i, j, p] = out.subarray(4 * k, 4 * k + 3), ile = 1 << (p - 3);
    for (let a = 0; a < ile; a++) for (let b = 0; b < ile; b++) { const klucz = (i * ile + a) + ':' + (j * ile + b); assert.ok(!zajete.has(klucz), 'dwie kępy w ' + klucz); zajete.add(klucz); }
  }
});
