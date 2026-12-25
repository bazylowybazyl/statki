// Kształt lewej strony ringu w prawdziwej scenie fizyki: w wyciętym miejscu okręt leci swobodnie, a wąski mur i każdy rodzaj wieży go zatrzymują.
// Te same pliki i budowa pola co w grze (`tests/helpers/ringGry.mjs`). Umowa: docs/nowa-gra/KONTRAKT-ksztalt-lewej-strony.md, punkt 6.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saDaneOkretow } from './helpers/aiScena.mjs';
import { KLIN_KULI, RODZAJE_WIEZ, wiezeOrbity21 } from '../src/game/ringStocznia/wieze21.js';
import { NAZWY_SCIAN } from '../src/okrety-szkielet/ring/budowa.js';
import { ZD_RINGU } from '../src/okrety-szkielet/ring/stan.js';
import { budowa, kroki, naRingu, postaw, ring, scenaPrzyRingu, stan, wRingu } from './helpers/ringGry.mjs';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów' }, w = ring('Ziemia', { przerwa: true }), K = w.o.krok, W = wiezeOrbity21(w.o);
const caly = (ok) => { const s = stan(ok); return s.belki === 0 && s.plyty === 0 && !s.zginal; }, miejsce = (sc) => wRingu(w, sc.gracz.model.bodies[0].pos);
const co = (sc, luk, bok, z) => { const p = naRingu(w, luk, bok, z); return sc.ring.opis(p.x, p.y, p.z); };
/** Okręt puszczony bez steru; zwraca liczbę uderzeń w ściany i najmniejszy bok środka okrętu. */
function rzut(sc, skad, sekund) { postaw(w, sc.gracz, skad); let uderzen = 0, bok = Infinity; kroki(sc, sekund * 60, {}, () => { const Z = sc.ring.migawka(); if (Z) for (let q = 0; q < Z.length; q += ZD_RINGU) if (Z[q + 2] === sc.gracz.id) uderzen++; bok = Math.min(bok, miejsce(sc).bok); }); return { uderzen, bok }; }

test('przez wycięty pokład okręt przelatuje bez rysy, a wąski mur go zatrzymuje', BEZ, async () => {
  const sc = await scenaPrzyRingu('atlas', w);
  // wzdłuż wąskiego muru w miejscu dawnego kadłuba: 3 km od ściany, 660 m poniżej dawnego pokładu
  const a = rzut(sc, { luk: 64.4 * K, bok: 9000, z: -1500, kurs: 0, v: 420 }, 9), p = miejsce(sc); assert.equal(a.uderzen, 0); assert.ok(caly(sc.gracz) && p.luk > 64.4 * K + 2500 && Math.abs(p.z + 1500) < 60, JSON.stringify(p));
  assert.ok(co(sc, 65.5 * K, 9000, -1500).odstep > 350);
  // na wprost w mur między wieżami M65 i M67
  sc.reset(); const b = rzut(sc, { luk: 66 * K, bok: 8400, z: -1950, kurs: -90, v: 260 }, 9); assert.ok(b.uderzen > 0 && b.bok > 5900 + 300, `uderzeń ${b.uderzen}, najbliżej ${b.bok.toFixed(0)}`); assert.ok(!caly(sc.gracz));
  assert.match(NAZWY_SCIAN[co(sc, 66 * K, 5960, -3000).rodzaj], /kadłub|mur/);
});

for (const [id, z] of [['R72', -1500], ['M65', -1500], ['G0004mb', -760]]) test(`wieża ${id} zatrzymuje okręt, a kule na górze i na dole są takimi samymi bryłami`, BEZ, async () => {
  const v = W.wieze.find((q) => q.id === id), T = RODZAJE_WIEZ[v.rodzaj], sc = await scenaPrzyRingu('atlas', w), r = rzut(sc, { luk: v.s, bok: v.bok + T.rk + 2300, z, kurs: -90, v: 260 }, 11);
  assert.ok(r.uderzen > 0 && r.bok > v.bok + T.r + 100, `uderzeń ${r.uderzen}, najbliżej osi ${(r.bok - v.bok).toFixed(0)} m`); assert.ok(!caly(sc.gracz));
  for (const [nr, zn] of [[0, 1], [1, -1]]) { const k = W.kule[v.kule[nr]], d = co(sc, k.s, k.bok, k.z + zn * k.R * (KLIN_KULI + .6)); assert.ok(Math.abs(d.odstep - .6 * k.R) < 3 && Math.abs(d.n[2] - zn) < .01, `${k.id}: ${d.odstep.toFixed(0)} m`); assert.equal(NAZWY_SCIAN[d.rodzaj], 'wieża obrony'); assert.ok(co(sc, k.s, k.bok, k.z).odstep < -k.R); }
});

test('worker buduje te same wieże i ten sam mur co strona', () => { const P = budowa(w).ring.pole.kanal; assert.equal(P.wieze.n, W.wieze.length); assert.equal(P.mur.n, 841 - 187 + 10); });
