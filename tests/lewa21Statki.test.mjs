// Małe statki na parkingach lewej strony ringu: `scripts/blender/lewa21/statki/` → wpisy `statki` i `lakiery` w `assets/terra-nova/lewa21/lewa21.json`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { LAKIERY_LEWA, STATKI_LEWA } from '../src/game/ringStocznia/lewa21.js';
import { drzewo } from '../scripts/tor21-gry.mjs';

const KAT = new URL('../assets/terra-nova/lewa21/', import.meta.url), OPIS = JSON.parse(readFileSync(new URL('lewa21.json', KAT), 'utf8')), BUDZET = [4000, 900, 120], LAKIER = .52;
await MeshoptDecoder.ready;
const modele = {};
for (const [id, s] of Object.entries(OPIS.statki)) {
  const b = readFileSync(new URL(s.poziomy[0].plik, KAT)), { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
  modele[id] = s.poziomy.map((p) => { const g = scene.getObjectByName(p.siatka).geometry, a = g.attributes, n = g.index.count, w = { n, p: new Float32Array(n * 3), nor: new Float32Array(n * 3), kol: new Float32Array(n * 4) }; for (let i = 0; i < n; i++) { const v = g.index.getX(i); w.p.set([a.position.getX(v), a.position.getY(v), a.position.getZ(v)], i * 3); w.nor.set([a.normal.getX(v), a.normal.getY(v), a.normal.getZ(v)], i * 3); w.kol.set([a.color.getX(v), a.color.getY(v), a.color.getZ(v), a.color.getW(v)], i * 4); } return w; });
}

test('zestaw ma pięć kadłubów, na które czeka układ, w trzech poziomach i w budżecie', () => {
  const nowe = STATKI_LEWA.filter((s) => !s.gotowy); assert.deepEqual(Object.keys(OPIS.statki).sort(), nowe.map((s) => s.id).sort());
  for (const s of nowe) {
    const o = OPIS.statki[s.id]; assert.ok(Math.abs(o.dl - s.dl) < s.dl * .02, `${s.id}: ${o.dl} m`); assert.ok(o.szer <= s.szer, `${s.id}: ${o.szer} m nie mieści się w łożu`); assert.ok(o.wys < 138, `${s.id}: wystaje nad ${o.wys} m`);
    assert.equal(o.poziomy.length, 3); o.poziomy.forEach((p, i) => { assert.ok(p.trojkaty <= BUDZET[i] && p.trojkaty > BUDZET[i] * .5, `${s.id} poziom ${i}: ${p.trojkaty}`); assert.equal(modele[s.id][i].n / 3, p.trojkaty); });
  }
});

test('poziomy leżą na sobie: ten sam obrys, spód na z = 0, środek na x = 0, więc zmiana poziomu nie przesuwa statku', () => {
  for (const [id, o] of Object.entries(OPIS.statki)) for (const { prostokat: p } of o.poziomy) {
    assert.ok(Math.abs(p[2]) < o.dl * .003, `${id}: spód ${p[2]}`); assert.ok(Math.abs(p[0] + p[3]) < o.dl * .01, `${id}: środek`); assert.ok(p.every((v, k) => k === 5 || Math.abs(v - o.poziomy[0].prostokat[k]) < o.dl * .012), `${id}: ${p}`);
  }
});

test('lakier: dwanaście par barw, a kod 0,52 niesie wybór barwy i zacienienie; żadnych okien mieszkań', () => {
  assert.equal(OPIS.lakiery.length, LAKIERY_LEWA); for (const l of OPIS.lakiery) for (const b of [l.a, l.b]) assert.ok(b.length === 3 && b.every((v) => v > 0 && v < .85), l.nazwa);
  for (const [id, L] of Object.entries(modele)) L.forEach((w, nr) => {
    let a = 0, b = 0; for (let i = 0; i < w.n; i++) { const [r, g, , k] = w.kol.subarray(i * 4, i * 4 + 4); assert.ok(Math.abs(k - .35) > .02, `${id}: kod okien mieszkań`); if (Math.abs(k - LAKIER) < .004) { const u = r / g; assert.ok(g > .1 && g <= 1 && (u < .001 || Math.abs(u - 1) < .001), `${id}: ${r} ${g}`); if (u < .5) a++; else b++; } }
    assert.ok(a > b && b > 0, `${id} poziom ${nr}: obie barwy, pierwsza przeważa (${a}, ${b})`);
  });
});

test('ściany patrzą na zewnątrz: promień z zewnątrz nie trafia najpierw w tył trójkąta', () => {
  for (const [id, L] of Object.entries(modele)) L.forEach((w, nr) => {
    const zKazdej = drzewo(w, true), zPrzodu = drzewo(w), R = OPIS.statki[id].dl; let ile = 0, zle = 0;      // cienki płat z daleka to dwie ściany w tym samym miejscu
    for (let i = 0; i < 2400; i++) {
      const z = 1 - 2 * (i + .5) / 2400, r = Math.sqrt(1 - z * z), a = i * 2.399963, d = [r * Math.cos(a), r * Math.sin(a), z], c = [((i * 37) % 97 / 97 - .5) * R * .8, ((i * 53) % 89 / 89 - .5) * R * .4, (i * 71) % 83 / 83 * OPIS.statki[id].wys].map((v, k) => v + d[k] * R * 2);
      if (zKazdej(...c, -d[0], -d[1], -d[2], R * 4) < 0) continue; const bylo = zKazdej.d; ile++; if (zPrzodu(...c, -d[0], -d[1], -d[2], R * 4) < 0 || zPrzodu.d > bylo + R * .002) zle++;
    }
    assert.ok(ile > 250 && zle <= ile * .01, `${id} poziom ${nr}: ${zle} z ${ile}`);
  });
});

test('dysze patrzą w rufę i leżą parami, światła burt są po swoich stronach', () => {
  for (const [id, o] of Object.entries(OPIS.statki)) {
    assert.ok(o.dysze.length >= 2, id); for (const [x, y, z, r] of o.dysze) { assert.ok(x < -o.dl * .3 && z > 0 && r > .5, id); assert.ok(y === 0 || o.dysze.some((q) => Math.abs(q[1] + y) < .02 && Math.abs(q[0] - x) < .02), `${id}: dysza bez pary`); }
    const s = (n) => o.swiatla.filter((q) => q[3] === n); assert.ok(s('czerwone').length && s('zielone').length && s('biale').length, id); assert.ok(s('czerwone').every((q) => q[1] > 0) && s('zielone').every((q) => q[1] < 0), id);
  }
});
