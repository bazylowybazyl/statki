// Osady lądu: miejsca na płaskim i suchym gruncie, drogi bez wjazdu w wodę, domy na kwartałach malowanych przez kartę.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPA_LADU as M } from './helpers/ladRingu.mjs';
import { utworzLad } from '../src/game/ringSzeroki/teren.js';
import { KOLUMN, KRATKA, KW, KWARTAL, KIERUNKI, POL_ULICY, RODZAJ, RZEDOW, domyOsady, kwartal, mostyKratki, punktDrogi, tabelaOsad } from '../src/game/ringSzeroki/osady.js';
import { filary, FILARY, NOGA, WYS_KILA, odsuniecieNogi, TOR } from '../src/game/ringSzeroki/podpory.js';

const lad = utworzLad({ ladRingu: { r: 6721000, kat: 1.0044487790733476, seed: 20261213 } }), T = tabelaOsad(lad), J = lad.jednostka, q = {};
const probka = (X, D) => lad.probka(lad.przekroj(X * J), D * J, q);

test('osady stoją na płaskim gruncie nad wodą, w granicach lądu, tak samo przy każdym starcie', () => {
  assert.deepEqual(tabelaOsad(lad), T);
  const ile = [0, 0, 0, 0]; let zalane = 0, n = 0;
  for (let j = 0; j < RZEDOW; j++) for (let i = 0; i < KOLUMN; i++) {
    const o = (j * KOLUMN + i) * 8; if (!T[o + 2]) continue;
    ile[T[o + 5]]++; if ((i * 7 + j) % 23) continue;
    probka(i * KRATKA + T[o], j * KRATKA + T[o + 1]); n++;
    assert.ok(q.h < 1000 && q.strome < .6);
    if (q.woda > 0) zalane++;
  }
  assert.ok(ile[RODZAJ.wies] > ile[RODZAJ.miasteczko] && ile[RODZAJ.miasteczko] > ile[RODZAJ.miasto] && ile[RODZAJ.miasto] > 2000, String(ile));
  assert.ok(zalane < n * .06, `${zalane} z ${n} środków w rzece`);
});

test('drogi kończą się w osadach, mijają jeziora i morze, a nad każdą rzeką mają most', () => {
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

test('domy mieszczą się w swoich kwartałach, a parki i pola zostają puste', () => {
  let miasto = null;
  for (let i = 440; i < 500 && !miasto; i++) for (let j = 6; j < 12; j++) if (T[(j * KOLUMN + i) * 8 + 2] && T[(j * KOLUMN + i) * 8 + 5] === RODZAJ.miasto) { miasto = [i, j]; break; }
  const [i, j] = miasto, o = (j * KOLUMN + i) * 8, r = T[o + 2], rodziny = {}; let n = 0;
  domyOsady(T, i, j, (x, y, kat, rodzina, los) => { n++; rodziny[rodzina] = (rodziny[rodzina] ?? 0) + 1; assert.ok(Math.hypot(x, y) < r * 1.25 + 160 && los >= 0 && los <= 1 && Number.isFinite(kat)); });
  assert.ok(n > 300 && Object.keys(rodziny).length === 4, JSON.stringify(rodziny));
  let parki = 0, pola = 0; for (let v = -20; v < 20; v++) for (let u = -20; u < 20; u++) { const k = kwartal(T[o + 6], RODZAJ.miasto, u, v, Math.hypot((u + .5) * KWARTAL[0], (v + .5) * KWARTAL[1]) / r); if (k === KW.park) parki++; else if (k < 0) pola++; }
  assert.ok(parki > 3 && pola > 500 && POL_ULICY * 2 < 20);
});

test('filary toru stoją w dnie i sięgają kila na całym odcinku wzorcowym, także przez morze', () => {
  const F = filary(lad); let wMorzu = 0;
  assert.ok(F.length >= 30 && F.at(-1).s >= 5150000 && F[0].s === FILARY.od);
  for (const f of F) {
    if (f.lustro > 0) wMorzu++;
    for (const zn of [-1, 1]) { lad.probka(lad.przekroj(f.s + zn * odsuniecieNogi(0)), f.d, q); assert.ok(f.grunt < q.grunt + 40, `stopa nad gruntem na km ${f.s / 1000}: ${f.grunt} / ${q.grunt}`); }
    assert.ok(WYS_KILA - f.grunt > 5000);
  }
  assert.ok(wMorzu >= 6, wMorzu + ' filarów w morzu');
  assert.equal(TOR.z, -75000); assert.ok(NOGA.rozstawGora < NOGA.rozstawDol);
});
