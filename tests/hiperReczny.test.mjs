import test from 'node:test';
import assert from 'node:assert/strict';
import { HIPER_RECZNY as P } from '../src/data/driveModes.js';
import { CIALA_LOTU, KRES } from '../src/game/planeta21/uklad.js';
import { NapedGracza } from '../src/okrety-szkielet/naped/automat.js';
import { wejscieLotu } from '../src/okrety-szkielet/lot.js';
import { strefaPlanety, orientacjaStartu } from '../src/okrety-szkielet/lotPlanetarny.js';
import { utworzNapedSceny } from '../src/okrety-szkielet/naped/wpiecie.js';
import { scenaAi, saDaneOkretow } from './helpers/aiScena.mjs';

const kula = id => ({ id, R: CIALA_LOTU[id].R, x: 0, y: 0, z: 0, atm: 135000, ladowanie: true, rOmin: CIALA_LOTU[id].R+137000 });
const dl = p => Math.sqrt(p.x*p.x+p.y*p.y+p.z*p.z);
const Z = kula('earth');

function lot(k, start, hz = 60) {
  const n = new NapedGracza(), w = wejscieLotu(), dt = 1/hz;
  n.ustawKule(k ? [k] : [], null, { skala: 600 });
  const s = { x: 0, y: 0, z: 0, yaw: 0, kat: 0, vx: 0, vy: 0, vz: 0, omega: 0, ...start };
  const krok = (ile = 1) => {
    for (let i = 0; i < ile; ++i) {
      const o = n.krok(s, w, dt);
      s.x += o.vx*dt; s.y += o.vy*dt; s.z += o.vz*dt;
      s.vx = o.vx; s.vy = o.vy; s.vz = o.vz;
      s.yaw += o.omega*dt; s.kat = o.kat;
    }
  };
  n.przelaczHiper();
  return { n, w, s, krok, stan: () => n.migawka().hiper };
}

test('O, W, S, wyjście O. Zmiana skali i puszczenie gazu nie rozpędzają okrętu', () => {
  const { n, w, s, krok, stan } = lot();
  krok(30);
  assert.ok(stan().speed > 1000 && stan().speed < 2500);
  krok(90);
  assert.equal(stan().speed, 20000);
  w.naprzod = true; krok(180); w.naprzod = false;
  const zadana = stan().zadana;
  assert.ok(zadana > 140000 && zadana < 155000);
  n.ustawSkale(10); krok(300);
  assert.equal(stan().speed, zadana);
  w.wstecz = true; krok(30); w.wstecz = false; krok(60);
  assert.ok(stan().speed < zadana && stan().speed === stan().zadana);
  assert.equal(stan().state, 'active');
  w.naprzod = true; krok(1200); w.naprzod = false;
  assert.equal(stan().speed, 600000);
  const x = stan().koniecHamowania.x;
  n.przelaczHiper(); krok();
  assert.equal(stan().state, 'drop');
  assert.equal(stan().gaz, 0);
  krok(599);
  assert.ok(Math.abs(s.x-x) < 1e-4);
  assert.equal(s.vx, 0);
  assert.ok(!n.zajety() && !stan().reczny3D && !stan().koniecHamowania);
  n.przelaczHiper('dawny'); krok();
  assert.equal(stan().state, 'spool');
  assert.equal(stan().reczny3D, false);
});

test('Manetka ma precyzję przy 2–5 km/s i wyraźnie zmienia nastawę przy 300 km/s', () => {
  for (const hz of [60, 120]) {
    const {w,krok,stan} = lot(null, {}, hz);
    krok(2*hz);
    w.wstecz = true; krok(Math.round(2.4*hz)); w.wstecz = false;
    const v = stan().speed;
    assert.ok(v > 2000 && v < 5000 && stan().state === 'active');
    w.naprzod = true; krok(hz/10); w.naprzod = false;
    assert.ok(stan().zadana - v > 100 && stan().zadana - v < 500);
    w.wstecz = true; krok(hz/10); w.wstecz = false;
    assert.ok(Math.abs(stan().zadana - v) < .001);
    w.naprzod = true; krok(Math.round(6.5*hz));
    const a = stan().zadana;
    assert.ok(a > 280000 && a < 320000);
    krok(hz/10);
    assert.ok(stan().zadana - a > 16000);
  }
});

test('R przez 1 i 3 sekundy zachowuje składową styczną 300 km/s, pion do 60 km/s', () => {
  for (const hz of [60,120]) {
    const { w,s,krok,stan } = lot(Z, { z: Z.R+200000, horyzont: { k: Z, t: 1 } }, hz);
    w.naprzod = true; krok(12*hz); w.naprzod = false;
    w.gora = true;
    for (let i=0; i<3*hz; ++i) {
      krok();
      const pion = (s.x*s.vx+s.y*s.vy+s.z*s.vz)/dl(s);
      assert.ok(Math.abs(Math.sqrt(s.vx**2+s.vy**2+s.vz**2-pion*pion)-300000) < 70);
      assert.ok(stan().vPion <= 60000.001 && stan().speed === 300000);
    }
    assert.ok(dl(s) - Z.R > 350000 && Math.abs(s.y) < .01);
  }
});

test('F przy atmosferze wyrównuje lot na orbicie. Dopiero ponowione i przytrzymane F kończy napęd', () => {
  for (const hz of [60,120]) {
    const { n,w,s,krok,stan } = lot(Z, { z: Z.R+200000 }, hz);
    w.naprzod = true; krok(12*hz); w.naprzod = false;
    w.dol = true; krok(8*hz);
    const r = dl(s);
    assert.ok(Math.abs(r-Z.rOmin-P.zapas) < 3 && stan().orbita && stan().speed === 300000);
    w.dol = false; krok(hz);
    w.dol = true; krok(hz/4); w.dol = false; krok(hz);
    assert.ok(Math.abs(dl(s)-r) < .1 && stan().state === 'active');
    w.dol = true; krok(hz);
    assert.equal(stan().state, 'drop');
    krok(5*hz);
    assert.ok(Math.abs(dl(s)-r) < .1 && !n.zajety());
  }
});

test('Pełne koło nad biegunami, 60 i 120 Hz. Ziemia do 300 km/s, Luna do 3°/s, znacznik hamowania na łuku', () => {
  for (const k of [Z, kula('luna')]) for (const hz of [60,120]) {
    const r = k.R+200000, v = Math.min(P.orbita, r*P.oblot);
    const { n, w, s, krok, stan } = lot(k, { z: r }, hz);
    w.naprzod = true; krok(11*hz); w.naprzod = false;
    const a = { ...s };
    krok(Math.round(2*Math.PI*r*hz/v));
    assert.ok(Math.hypot(s.x-a.x,s.y-a.y,s.z-a.z) < v/hz);
    const q = structuredClone(stan());
    assert.ok(q.orbita && Math.abs(q.h-200000) < .1 && Math.abs(q.vPion) < .01);
    assert.ok(Math.abs(q.speed-v) < .01 && q.gaz > 0 && q.gaz < 1);
    const b = q.koniecHamowania;
    assert.ok(Math.abs(dl(b)-r) < .1);
    n.przelaczHiper();
    krok(Math.ceil(v*hz/P.hamowanie)+1);
    assert.ok(!n.zajety() && Math.hypot(s.x-b.x,s.y-b.y,s.z-b.z) < .1);
  }
});

test('R/F zmieniają wysokość, skręt wytraca prędkość, strzałki i wyrównanie działają bez przerywania lotu', () => {
  const { n,w,s,krok,stan } = lot(Z, { z: Z.R+200000 });
  w.gora = true; krok(60); w.gora = false; krok(60);
  const r = dl(s);
  assert.ok(stan().orbita && r > Z.R+210000);
  w.dol = true; krok(60); w.dol = false; krok(60);
  assert.ok(stan().orbita && dl(s) < r-10000);
  w.naprzod = true; krok(600); w.naprzod = false;
  w.lewo = true; krok(150);
  assert.ok(s.vy > 0 && stan().speed < 210000 && stan().zadana === 300000);
  w.lewo = false; krok(540);
  assert.ok(stan().orbita && Math.abs(stan().speed-300000) < 1);
  w.beczkaP = w.dziobGora = true; krok(16);
  w.beczkaP = w.dziobGora = false; krok(36);
  assert.ok(n.reczny3D.przechyl > 0 && stan().vPion > 0);
  n.reczny3D.wyrownaj = true; krok(60);
  assert.ok(stan().orbita && n.reczny3D.przechyl === 0);
  w.gora = true; krok(300);
  assert.ok(stan().h > KRES && !stan().orbita);
});

test('Ręczne O oraz S podczas nalotu nigdy nie wyłączają bezpiecznika kuli, także przy nagłym nurkowaniu', () => {
  for (const hz of [60,120]) for (const klawisz of ['O','S','']) {
    const { n,w,s,krok } = lot(Z, { x: Z.R+400000, yaw: Math.PI }, hz);
    w.naprzod = true; krok(3*hz);
    if (klawisz === 'O') n.przelaczHiper();
    if (klawisz === 'S') w.wstecz = true;
    krok(9*hz);
    assert.ok(!n.zajety() && dl(s) >= Z.rOmin && !s.vx, klawisz);
    const t = lot(Z, { z: Z.R+146000 }, hz);
    t.w.naprzod = true; t.krok(11*hz);
    t.w.dol = true;
    if (klawisz === 'O') t.n.przelaczHiper();
    if (klawisz === 'S') t.w.wstecz = true;
    t.krok(10*hz);
    assert.ok(dl(t.s) >= Z.rOmin);
    assert.equal(t.n.zajety(), !klawisz);
  }
});

test('Przy przeszkodzie odmowa włączenia O nie przejmuje prędkości zwykłego lotu', () => {
  const { n, w, s } = lot(Z, { x: Z.rOmin + 1000, yaw: Math.PI, vx: -110 });
  const o = n.krok(s, w, 1/60);
  assert.ok(!o.kinematyka && !o.duch && !n.zajety());
  assert.match(n.komunikat.tekst, /ciało na kursie/);
});

test('Atlas w scenie utrzymuje lokalny horyzont i przytrzymane S po hamowaniu nie załącza wstecznego', { skip: !saDaneOkretow }, async () => {
  const sc = await scenaAi();
  const r = Z.R+200000, x = .8*r, z = -.6*r, yaw = Math.PI/2;
  const p = sc.planeta21 = strefaPlanety(Z, { R: Z.R, w: 2, h: 2, profil: { regolit: false } });
  sc.gracz.ustawPoze(x, 0, z, yaw, 0, 0, 0, orientacjaStartu(p,x,0,z,yaw));
  sc.naped = utworzNapedSceny(sc);
  sc.naped.ustawKule([Z], null, { skala: 600 });
  sc.naped.przelaczHiper();
  for (let i=0; i<130; ++i) sc.krok();
  const b = sc.gracz.model.bodies[0], R = sc.gracz.model.D._refreshRot(b);
  assert.ok((R[2]*b.pos.x+R[5]*b.pos.y+R[8]*b.pos.z)/dl(b.pos) > .999);
  assert.ok(Math.abs(dl(b.pos)-r) < 10);
  sc.wejscie.naprzod = false;
  sc.wejscie.wstecz = true;
  for (let i=0; i<300; ++i) sc.krok();
  assert.ok(!sc.naped.zajety() && dl(b.vel) < 1);
  assert.ok(p.aktywna && sc.horyzont.t === 1);
});
