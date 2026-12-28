// Drogi lądu i podpory toru: węzły na płaskim i suchym gruncie, drogi bez wjazdu w wodę, mosty nad rzekami, filary według profilu toru.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPA_LADU as M } from './helpers/ladRingu.mjs';
import { utworzLad } from '../src/game/ringSzeroki/teren.js';
import { KOLUMN, KRATKA, KIERUNKI, RZEDOW, mostyKratki, punktDrogi, tabelaDrog } from '../src/game/ringSzeroki/drogi.js';
import { filary, FILARY } from '../src/game/ringSzeroki/podpory.js';
import { MIASTA_RINGU } from '../src/game/ringSzeroki/miasta.js';
import { TUNELE_LADU, tunelToru, wysokoscToru } from '../src/game/tor21/profilToru.js';

const lad = utworzLad({ ladRingu: { r: 6721000, kat: 1.0044487790733476, seed: 20261213 } }), T = tabelaDrog(lad), J = lad.jednostka, q = {};
const probka = (X, D) => lad.probka(lad.przekroj(X * J), D * J, q);

test('skrzyżowania leżą na płaskim gruncie nad wodą, w granicach lądu, tak samo przy każdym starcie', () => {
  assert.deepEqual(tabelaDrog(lad), T);
  const ile = [0, 0, 0, 0]; let zalane = 0, n = 0;
  for (let j = 0; j < RZEDOW; j++) for (let i = 0; i < KOLUMN; i++) {
    const o = (j * KOLUMN + i) * 8; if (!T[o + 2]) continue;
    ile[T[o + 5]]++; if ((i * 7 + j) % 23) continue;
    probka(i * KRATKA + T[o], j * KRATKA + T[o + 1]); n++;
    assert.ok(q.h < 1000 && q.strome < .6);
    if (q.woda > 0) zalane++;
  }
  assert.ok(ile[1] > ile[2] && ile[2] > ile[3] && ile[3] > 1000, String(ile));
  assert.ok(zalane < n * .06, `${zalane} z ${n} środków w rzece`);
});

test('drogi kończą się na skrzyżowaniach, mijają jeziora i morze, a nad każdą rzeką mają most', () => {
  let drog = 0, mostow = 0, bez = 0, nadWoda = 0; const p = {};
  for (let i = 440; i < 500; i++) for (let j = 0; j < RZEDOW; j++) {
    const o = (j * KOLUMN + i) * 8, lista = [];
    mostyKratki(T, lad, i, j, (X, D, c, s, dl, pokl) => lista.push([X, D, c, s, dl, pokl]));
    mostow += lista.length;
    for (const [X, D, c, s, dl, pokl] of lista) { assert.ok(Math.abs(c * c + s * s - 1) < 1e-9); probka(X, D); assert.ok(pokl > q.lustro + 5 && dl > 30 && dl < 4200); }
    for (let k = 0; k < 4; k++) {
      if (!(T[o + 4] & 1 << k)) continue;
      drog++;
      const [di, dj] = KIERUNKI[k], e = ((j + dj) * KOLUMN + i + di) * 8;
      punktDrogi(T, i, j, k, 1, p); assert.ok(Math.abs(p.X - (i + di) * KRATKA - T[e]) < .01 && Math.abs(p.D - (j + dj) * KRATKA - T[e + 1]) < .01);
      for (let t = 1; t < 60; t++) {
        punktDrogi(T, i, j, k, t / 60, p); probka(p.X, p.D);
        if (q.woda <= 0) continue;
        nadWoda++;
        if (q.rzeka < 0 && !lista.some(([X, D, , , dl]) => Math.hypot(p.X - X, p.D - D) * J < dl / 2 + 30)) bez++;
      }
    }
  }
  assert.ok(drog > 300 && mostow > 20 && nadWoda > 20, `${drog} dróg, ${mostow} mostów`);
  assert.ok(bez <= nadWoda * .08, `${bez} z ${nadWoda} punktów nad rzeką bez mostu`);
});

test('filary stoją pod całym torem: wysokie w dnie morza, niskie na równinie, żadnego w tunelu', () => {
  const F = filary(lad), krok = lad.obwod / FILARY.ile; let wMorzu = 0, niskie = 0;
  assert.equal(F.length, FILARY.ile);
  F.forEach((f, k) => {
    if (!f) return;
    assert.ok(Math.abs(f.s - k * krok) < 1e-6 && !tunelToru(f.s), `filar w tunelu na km ${f.s / 1000}`);
    assert.ok(Math.abs(f.kil - wysokoscToru(f.s) + FILARY.kil) < 1e-9);
    lad.probka(lad.przekroj(f.s), f.d, q); assert.ok(f.grunt < q.grunt - 40, `stopa nad gruntem na km ${f.s / 1000}: ${f.grunt} / ${q.grunt}`);
    if (f.wysoki) { assert.equal(k % FILARY.coIle, 0); if (f.lustro > 0) wMorzu++; } else niskie++;
  });
  assert.ok(wMorzu > 500 && niskie > 2000, `${wMorzu} w morzu, ${niskie} na równinie`);
  // Na równinie między sąsiednimi podporami nie ma dziur: to jeden wiadukt od km 3200 do 4300.
  for (let k = Math.ceil(3200000 / krok); k * krok < 4300000; k++) assert.ok(F[k], `brak podpory na km ${k * krok / 1000}`);
  assert.equal(MIASTA_RINGU.length, 4); assert.ok(TUNELE_LADU.length > 8);
});
