// Miejsca reflektorów i lamp nawigacyjnych na prawdziwych modelach okrętów nowej gry (src/3d/snopy/gniazdaLamp.js): para symetryczna
// na dziobie, przed nią pusto, reflektor dziobowy świeci w łuku ±60° bez zahaczania o własny kadłub, sześć lamp po właściwych burtach.
// node --test tests/gniazdaLamp.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { daneModelu, saDaneOkretow } from './helpers/aiScena.mjs';

const { gniazdaSwiatel, wolnePole } = await import('../src/3d/snopy/gniazdaLamp.js');
const { wiezeModelu } = await import('../src/okrety-szkielet/walka/gniazda.js');

// dziób rozwidlony (Atlas, Aquila), z wcięciem (Bellator), ostry (jacht), płaski (frachtowiec), piracki; mały okręt Marsa
const MODELE = ['atlas', 'supercapital-tn', 'bellator', 'jacht-tn', 'frachtowiec', 'iron-skull', 'niszczyciel-mars'];

for (const k of MODELE) {
  test(`${k}: para na dziobie, wolne pole snopów, lampy po burtach`, { skip: !saDaneOkretow }, async () => {
    const d = await daneModelu(k), ukryte = new Set(wiezeModelu(d).filter((w) => w.ukryjCzesc).map((w) => w.o)), g = gniazdaSwiatel(d, ukryte), o = d.obrys, dl = o.x1 - o.x0, os = -d.com[1];
    const [L, P] = g.para;
    assert.ok(L.y - os > 0 && P.y - os < 0, `po obu stronach osi: ${L.y}, ${P.y}`);
    assert.ok(Math.abs(L.y + P.y - 2 * os) < 0.02 * dl && Math.abs(L.x - P.x) < 0.02 * dl, 'symetria');
    for (const l of g.para) {
      assert.ok(l.x > o.x1 - 0.13 * dl, `na dziobie: x ${l.x}`);
      assert.ok(wolnePole(d.mapa, l.x, l.y, l.z), 'przed reflektorem stoi własny kadłub');
    }
    for (const a of [-60, -40, -20, 0, 20, 40, 60]) assert.ok(wolnePole(d.mapa, g.dziobowy.x, g.dziobowy.y, g.dziobowy.z, a * Math.PI / 180, 8, 8), `reflektor dziobowy pod ${a}° zahacza o kadłub`);
    assert.equal(g.nav.length, 6);
    assert.deepEqual(g.nav.map((l) => l.miejsce), ['dziob', 'dziob', 'srodek', 'srodek', 'rufa', 'rufa']);
    for (const l of g.nav) assert.equal(Math.sign(l.y - os), l.burta, `${l.miejsce}: lampa po swojej burcie`);
    assert.ok(g.nav[0].x > g.nav[2].x && g.nav[2].x > g.nav[4].x, 'dziób, najszersze miejsce, rufa');
    assert.equal(new Set(g.nav.map((l) => `${l.x}|${l.y}|${l.z}`)).size, 6, 'każda w innym miejscu');
    // obiekt lampy istnieje, ma obraz i leży przy niej
    const A = d.glb.trafienia.aabb;
    for (const l of [...g.para, g.dziobowy, ...g.nav]) {
      assert.ok(l.obj >= 0 && l.obj < d.M.n && !ukryte.has(l.obj));
      const q = [l.x, l.y, l.z].map((v, i) => Math.max(A[l.obj * 6 + i] - v, 0, v - A[l.obj * 6 + 3 + i]));
      assert.ok(Math.hypot(...q) < 0.03 * dl + 4, `${d.M.nazwa[l.obj]} jest ${Math.hypot(...q).toFixed(1)} j. od lampy`);
    }
  });
}

test('czerwone i zielone lampy modelu stoją za miejscami nawigacyjnymi tam, gdzie model je ma parami', { skip: !saDaneOkretow }, async () => {
  const wlasne = async (k) => gniazdaSwiatel(await daneModelu(k)).nav.filter((l) => l.wlasna).length;
  assert.equal(await wlasne('frachtowiec'), 6);
  assert.equal(await wlasne('jacht-tn'), 6);
  assert.ok(await wlasne('atlas') >= 2);
});
