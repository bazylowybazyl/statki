// Prawdziwy krok kamery gry. Na torze kadr bierze pełną orientację z ramy obrazu, także w trybie Alt.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers/ladRingu.mjs';
import { KADLUBY, planRingu, scenaToru } from './helpers/scenaToru.mjs';
import { utworzTraseSieci21 } from '../src/game/tor21/siec21.js';
import { wymiaryStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { macierzToru } from '../src/okrety-szkielet/naped/torPrzechyl.js';
import { utworzLad } from '../src/game/ringSzeroki/teren.js';
import { LICO, DOL, PLECY } from '../src/game/ringSzeroki/wymiary.js';
import { utworzKamere, krokKamery, przelaczTryb, rzutNaEkran } from '../src/gra/kamera.js';
import { utworzKadrRingu } from '../src/gra/stocznia/kadrRingu.js';
import { utworzKadrToru, stanKadru, kadrStartuToru } from '../src/gra/tor/kadrToru.js';
import { utworzPed, krokPedu } from '../src/gra/tor/pedToru.js';
import { modulToru } from '../src/gra/tor/modul.js';

const { orbita: o, srodek: S } = planRingu();
o.ladRingu = { r: o.r, kat: o.kat, seed: 1 };
const T = utworzTraseSieci21(o), L = T.siec.lad, grunt = utworzLad(o), dt = 1/60;
const u = { X: S.x + 6.1e6, Y: S.y + 1.3e6 };
const kat = (a, b) => 180 / Math.PI * Math.acos(Math.max(-1, Math.min(1, a[0]*b[0]+a[1]*b[1]+a[2]*b[2])));

function kamera(model) {
  const h = KADLUBY[model], dl = h.x1 - h.x0, K = utworzKadrToru(T, { dl, nad: h.nad });
  const k = utworzKamere(1920, 1080), P = K.ped = utworzPed();
  k.ring = utworzKadrRingu({ srodekRingu: S, wymiary: wymiaryStoczni(undefined, 'C'), kadrToru: K,
    rim: 0, droga: { orbita: o, przekroj: { os: o.r, polKanalu: 1540 } }, punkty: { porty: [], srodek: {} } });
  k.zoom = k.zoomCel = 1080 / kadrStartuToru(dl);
  let poprzedni = null;
  function krok(s, v, trzyma = true) {
    const st = { trzyma, s, v, uchwyt: 1 }, p = T.poza(s, 0, h.nad, {}), R = macierzToru(p);
    const x = S.x + p.x, y = S.y + p.y, z = p.z;
    if (!poprzedni) k.ring.start = { x, y };
    stanKadru(K, st); krokPedu(P, st, T, dt, k.tryb === 'wolna');
    const cam = krokKamery(k, { u, dt, poza: [x-u.X, y-u.Y, z], v: [v*R[0], v*R[3]], R });
    const ekran = rzutNaEkran(cam, x, y, z, {});
    assert.ok(ekran.przed && Math.abs(ekran.x/1920 - .5) < .02 && Math.abs(ekran.y/1080 - .57) < .07, `okręt w kadrze ${s} m, ${ekran.x}×${ekran.y}`);
    if (poprzedni && trzyma) {
      const skok = Math.max(kat(cam.przod, poprzedni.f), kat(cam.gora, poprzedni.g));
      assert.ok(skok < 2, `skok kamery o ${skok}° przy ${s} m`);
    }
    poprzedni = { f: [...cam.przod], g: [...cam.gora] };
    return cam;
  }
  return { k, krok };
}

// Oko oraz narożniki bliskiej płaszczyzny muszą być na zewnątrz obręczy i powyżej szyny.
function przeswit(cam, q, s) {
  const h = cam.near * Math.tan(cam.fov * Math.PI / 360);
  for (const [a,b] of [[0,0],[-1,-1],[-1,1],[1,-1],[1,1]]) {
    const punkt = (v, i) => v + ((a || b) ? cam.near*cam.przod[i] + h*(a*cam.aspect*cam.prawo[i] + b*cam.gora[i]) : 0);
    const x = punkt(cam.position.x-S.x, 0), y = punkt(cam.position.y-S.y, 1), z = punkt(cam.position.z, 2);
    const p = grunt.przekroj((o.kat-Math.atan2(y,x))*o.r), r = Math.hypot(x,y) - o.r;
    if (z >= DOL && z <= DOL + p.do) {
      const teren = LICO - grunt.probka(p, z-DOL, {}).h;
      assert.ok(r < teren - 20 || r > PLECY + 20, `oko w obręczy przy ${s} m`);
    }
    let u = s - q.s0 - cam.odleglosc, nad = 0;
    for (let i=0; i<4; i++) {
      const w = q.poza(u,0,0,{}), R = macierzToru(w);
      u += (x-w.x)*R[0]+(y-w.y)*R[3]+(z-w.z)*R[6];
      nad = (x-w.x)*R[2]+(y-w.y)*R[5]+(z-w.z)*R[8];
    }
    assert.ok(nad > -445, `oko lub bliska płaszczyzna przy szynie ${nad} m, droga ${s}`);
  }
}

for (const model of ['atlas', 'custos']) test(`kadr przechodzi płynnie z portu nad ląd i na tor główny, ${model}`, () => {
  const { k, krok } = kamera(model);
  const v = 16000, n = Math.ceil(L.zjazd.dl / (v*dt));
  for (let i=-10; i<n+50; i++) {
    const d = i*v*dt;
    const s = i < 0 ? L.zwrotnica + d : i < n ? L.zjazd.s0 + d : L.wjazd + d - L.zjazd.dl;
    if (i === 180 || i === 290) przelaczTryb(k);
    const cam = krok(s, v);
    if (i >= 0) {
      assert.ok(cam.naObwodzie);
      przeswit(cam, T.odcinek(s), s);
    }
  }
});

test('po całym obwodzie tor nadal jest ciągły w kadrze', () => {
  const { krok } = kamera('atlas'), { s0, dl } = L.glowny;
  for (let i=-120; i<120; i++) {
    const s = s0 + (i*90000*dt + dl) % dl;
    przeswit(krok(s,90000), L.glowny, s);
  }
});

for (const model of ['atlas', 'custos']) test(`przy zejściu okręt się unosi, a platforma pozostaje na szynie, ${model}`, () => {
  const A = scenaToru(model, { plan: { orbita: o, srodek: S } }), s = L.wjazd + 45000;
  assert.ok(A.rozkaz('start', s).ok);
  assert.ok(A.rozkaz('przerwij').ok);
  const start = A.zero(), tor = T.poza(s, 0, A.H.pod, {}), r = A.g.model.ramaM;
  const ctx = { u: { X: 0, Y: 0 }, okr3d: { obrazGracza: () => ({ okret: A.g, rama: { pos: r.o, R: r.R } }) } };
  let poza;
  const m = { ...modulToru, trasa: T, plyta: A.H, srodek: A.d, rama: {},
    obraz: { rozklad: { SIEC: true }, gracz(s, uchwyt, q) { poza = q; } } };
  for (let i = 0; i < 800; i++) {
    A.krok();
    const st = A.migawka();
    poza = null;
    if (st.trzyma) m.platforma(ctx, st, 0); else m.odjezdza(st.pusta, 0);
    const blad = Math.hypot(poza.x - tor.x, poza.y - tor.y, poza.z - tor.z);
    assert.ok(blad < .001, `platforma odsunięta o ${blad} m w kroku ${i}`);
    if (!st.trzyma) break;
  }
  const koniec = A.zero();
  assert.ok(!A.tor.trzyma && Math.hypot(...koniec.map((x, i) => x - start[i])) > 400);
});

for (const model of ['atlas', 'custos']) test(`pełne rondo, oba piony i obie łącznice pod torem głównym, ${model}`, () => {
  const { k, krok } = kamera(model), v = 12000;
  for (let i=-10; i<0; i++) krok(L.rozjazdRonda + i*v*dt, v);
  for (const q of [L.wjazdRonda, L.rondo, L.wyjazdRonda]) {
    const n = Math.ceil(q.dl / (v*dt));
    for (let i=0; i<n; i++) {
      const s = q.s0 + q.dl*i/n;
      if (q === L.rondo && (i === 70 || i === 560)) przelaczTryb(k);
      const cam = krok(s, v);
      przeswit(cam, q, s);
      if (q === L.rondo) {
        const x = cam.position.x - S.x, y = cam.position.y - S.y;
        assert.ok((cam.gora[0]*x + cam.gora[1]*y) / Math.hypot(x,y) < -.95, 'góra kamery zwrócona do Ziemi');
      }
    }
  }
  for (let i=0; i<40; i++) krok(L.powrotZRonda + i*v*dt, v);
});

for (const model of ['atlas', 'custos']) test(`przewrót na plecy, przejazd pod gwiazdami i powrót na ląd, ${model}`, () => {
  const { k, krok } = kamera(model), q = L.odnoga, v = 10000;
  for (let i=-10; i<0; i++) krok(L.rozjazdOdnogi + i*v*dt, v);
  const n = Math.ceil(q.dl / (v*dt));
  for (let i=0; i<n; i++) {
    const u = q.dl*i/n, s = q.s0 + u;
    if (model === 'custos' && (i === 180 || i === n - 400)) przelaczTryb(k);
    const cam = krok(s, v);
    przeswit(cam, q, s);
    // Na pionowych prostych góra kadru nadal wskazuje Ziemię lub otwarty kosmos.
    const x = cam.position.x - S.x, y = cam.position.y - S.y;
    const gora = (cam.gora[0]*x + cam.gora[1]*y) / Math.hypot(x,y);
    if (u < q.przewrot || u > q.powrot + Math.PI*q.promien) assert.ok(gora < -.95, `Ziemia przy ${u}`);
    if (u > q.przewrot + Math.PI*q.promien && u < q.powrot) assert.ok(gora > .95, `kosmos przy ${u}`);
  }
  for (let i=0; i<40; i++) krok(L.powrotZOdnogi + i*v*dt, v);
});

for (const alt of [false, true]) test('Ziemia przy wjeździe w przewrót i otwarty kosmos za nim, Alt ' + alt, () => {
  const { krok, k } = kamera('atlas'), q = L.odnoga;
  function widok(u) {
    const cam = krok(q.s0 + u, 10000);
    const x = cam.position.x - S.x, y = cam.position.y - S.y, z = cam.position.z;
    // Promień w górnej dziesiątej części obrazu, w połowie szerokości ekranu.
    const kat = cam.fov * Math.PI / 360, h = .90*Math.tan(kat);
    const promien = i => (cam.przod[i]+h*cam.gora[i])/Math.sqrt(1+h*h);
    const doZiemi = -(x*promien(0)+y*promien(1)+z*promien(2));
    return doZiemi > 0 && x*x + y*y + z*z - doZiemi*doZiemi < 6371000**2;
  }
  for (let u=30000; u<q.przewrot; u+=10000*dt) widok(u);
  assert.ok(widok(q.przewrot), 'Ziemia w górze kadru');
  for (let u=q.przewrot; u<q.przewrot+51000; u+=10000*dt) {
    if (alt && u > q.przewrot+5000 && k.tryb !== 'wolna') przelaczTryb(k);
    widok(u);
  }
  assert.equal(widok(q.przewrot+51000), false, 'nad plecami górna część ekranu jest wolna');
});
