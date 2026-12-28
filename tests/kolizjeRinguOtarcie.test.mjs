// Otarcie o burtę kanału na pełnym gazie: mały okręt mieści się w lukach między filarami, więc bez gładkiej ściany (`GLADKA` w `ring/stan.js`) trafiał czołem
// w następny filar i ginął. Teraz ślizga się po licach filarów, a w lukę wlatuje dalej, gdy leci wolno, bokiem albo pod większym kątem.
import { test } from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { saDaneOkretow } from './helpers/aiScena.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { kroki, postaw, ring, scenaPrzyRingu, stan, wRingu } from './helpers/ringGry.mjs';
import { GLADKA, TYP_RINGU, ZD_RINGU } from '../src/okrety-szkielet/ring/stan.js';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów' }, Z = -1300, w = ring('Ziemia', { przerwa: true });

/** Lot z trzymanym W: co zostało z okrętu, najwolniej po pierwszym styku, iskry i najszybsze zbliżanie. */
function lot(sc, { luk, bok = 800, kurs, v, s = 20, ster = { naprzod: true } }) {
  sc.reset(); const g = sc.gracz, b = g.model.bodies[0]; postaw(w, g, { luk, bok, z: Z, kurs, v }); const W = { iskry: 0, styki: 0, zblizanie: 0, vMin: Infinity, najBok: 0 };
  kroki(sc, s * 60, ster, () => {
    const q = sc.ring.migawka(); if (g.ring?.nSladow) W.iskry += g.ring.nSladow;
    if (q) for (let o = 0; o < q.length; o += ZD_RINGU) if (q[o + 2] === g.id && q[o + 1] !== TYP_RINGU.POCISK) { W.styki++; W.zblizanie = Math.max(W.zblizanie, q[o + 12]); }
    if (W.styki) W.vMin = Math.min(W.vMin, Math.sqrt(b.vel.x ** 2 + b.vel.y ** 2)); W.najBok = Math.max(W.najBok, Math.abs(wRingu(w, b.pos).bok));
  });
  return Object.assign(W, stan(g));
}

for (const k of ['jacht-tn', 'custos', 'hasta', 'bellator']) test(`${k}: długi ślizg burtą na pełnym gazie zostawia iskry i kilka blach, a okręt leci dalej`, { ...BEZ, skip: BEZ.skip || DLUGI.skip }, async () => {
  const sc = await scenaPrzyRingu(k, w); assert.ok(sc.gracz.model.bodies[0].radius <= GLADKA.promien);
  for (const [luk, kurs] of [[200000, 5], [200000, 8], [200700, 8]]) {
    const L = lot(sc, { luk, kurs, v: 500 }), opis = `${k} ${kurs}° łuk ${luk}: ${JSON.stringify(L)}`;
    assert.ok(!L.zginal && L.kadlub >= .8, opis); assert.ok(L.plyty <= 60 && L.belki <= 20, opis); assert.ok(L.styki > 1 && L.iskry > 0, opis); assert.ok(L.vMin > 450, opis);
    assert.ok(L.zblizanie < 90, `czołem w filar: ${opis}`);
  }
});

test('Bellator: pod 8° traci 5–15% kadłuba, pod 12° przeżywa w każdym miejscu, a czołem dalej ginie', { ...BEZ, skip: BEZ.skip || DLUGI.skip }, async () => {
  const sc = await scenaPrzyRingu('bellator', w);
  for (const luk of [200000, 200700]) { const L = lot(sc, { luk, kurs: 8, v: 500, s: 25 }); assert.ok(L.kadlub >= .85 && L.kadlub <= .96, `${luk}: ${JSON.stringify(L)}`); }
  for (const luk of [200000, 200300, 200700]) { const L = lot(sc, { luk, kurs: 12, v: 500, s: 25 }); assert.ok(!L.zginal && L.kadlub > .75 && L.vMin > 450, `${luk}: ${JSON.stringify(L)}`); }
  assert.ok(lot(sc, { luk: 200000, bok: 600, kurs: 90, v: 500, s: 4 }).zginal);
});

test('czołowe uderzenie zostaje śmiertelne dla małych, a luka między filarami otwarta: wolno, bokiem i pod większym kątem', BEZ, async () => {
  const sc = await scenaPrzyRingu('custos', w), b = sc.gracz.model.bodies[0];
  assert.ok(lot(sc, { luk: 200000, bok: 600, kurs: 90, v: 500, s: 4 }).zginal);
  // środek luki (łuk 200 500): Custos wchodzi w nią za lica filarów
  for (const [kurs, v, ster] of [[90, 60, {}], [45, 85, {}]]) {
    const dl = 260, a = kurs * Math.PI / 180, L = lot(sc, { luk: 200500 - dl * Math.cos(a), bok: 1330 - dl * Math.sin(a), kurs, v, ster, s: 5 });
    assert.ok(L.najBok > 1290 && !L.zginal, `${kurs}°, ${v} m/s: ${JSON.stringify(L)}`);
  }
  // kto już jest w luce i dopiero tam się rozpędza, nie zostaje z niej wyrzucony
  sc.reset(); postaw(w, sc.gracz, { luk: 200450, bok: 1350, z: Z, kurs: 0, v: 200 }); const x0 = wRingu(w, b.pos).bok; kroki(sc, 6); assert.ok(Math.abs(wRingu(w, b.pos).bok - x0) < 4);
});

test('Atlas nie zna gładkiej ściany, a nad miastem nie zna jej nikt', BEZ, async () => {
  const sc = await scenaPrzyRingu('atlas', w), g = sc.gracz, L = lot(sc, { luk: 200000, kurs: 8, v: 500, s: 10 });
  assert.ok(g.model.bodies[0].radius > GLADKA.promien && L.styki > 0 && L.kadlub > .95 && L.vMin > 450, JSON.stringify(L)); assert.equal(g.ring.gladkie, 0);
  const J = await scenaPrzyRingu('jacht-tn', w); let ile = 0; const f = J.ring._gladka; J.ring._gladka = function (...a) { ile++; return f.apply(this, a); };
  try { postaw(w, J.gracz, { luk: 200000, bok: 900, z: 1500, kurs: 5, v: 400 }); kroki(J, 30); assert.equal(ile, 0); postaw(w, J.gracz, { luk: 200000, bok: 0, z: Z, kurs: 5, v: 400 }); kroki(J, 5); assert.ok(ile > 0); } finally { delete J.ring._gladka; }
});

test('gładka ściana nie zostawia śmieci na stercie', BEZ, async () => {
  const sc = await scenaPrzyRingu('jacht-tn', w), R = sc.ring, b = sc.gracz.model.bodies[0]; postaw(w, sc.gracz, { luk: 200000, bok: 800, z: Z, kurs: 8, v: 400 });
  for (let i = 0; i < 900 && !(R.kontakt.n > 4); i++) kroki(sc, 1, { naprzod: true }); assert.ok(R.kontakt.otarcie);
  const x = b.pos.x, y = b.pos.y, c = [b.vel.x, b.vel.y]; let bylo = 0;
  const f = () => { b.pos.x = x; b.pos.y = y; b.vel.x = c[0]; b.vel.y = c[1]; R.krok(sc, null); bylo += R.kontakt.n; }; for (let i = 0; i < 1500; i++) f(); assert.ok(bylo > 1500);
  const B = await untilSteady(() => allocatedBytes(f, 300) / 300, (q) => q < 400, { rounds: 120, warm: () => { for (let i = 0; i < 600; i++) f(); } }); assert.ok(B < 400, `${B.toFixed(0)} B na krok`);
});
