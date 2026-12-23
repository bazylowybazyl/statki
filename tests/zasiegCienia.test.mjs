// Zasięg cienia planet: pełny w okolicy ciała (księżyce, pierścienie), zero przed sąsiadem, okręt za planetą nadal w cieniu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { kuleSwiata } from '../src/gra/cialaNiebieskie.js';
import { zasiegiCienia } from '../src/gra/swiatlo/zasiegCienia.js';
import { daneCialZKul } from '../src/gra/swiatlo/modul.js';
import { luminancjaCpu, silaCieniaCpu, widocznoscSloncaCpu } from '../src/3d/slonce/cienCial.js';

const swiat = (ziarno) => {
  const u = zbudujDuzyUklad(ziarno), kule = kuleSwiata(u);
  return { u, kule, stan: { slonce: { x: u.SUN.x, y: -u.SUN.y, z: 0, R: u.SUN.r }, ciala: daneCialZKul(kule, u.planets) } };
};
const jasno = (stan, x, y, z = 0, o) => luminancjaCpu(widocznoscSloncaCpu(x, y, z, stan, [1, 1, 1], o));

test('cień kończy się przed okolicą każdej innej planety i obejmuje własne księżyce i pierścienie (60 ziaren)', () => {
  for (let z = 1; z <= 60; z++) {
    const { u, kule } = swiat(z), Z = zasiegiCienia(kule, u.planets);
    for (const p of u.planets) {
      const [pelny, koniec] = Z.get(p.id);
      assert.ok(pelny > p.ladowanie.R && koniec > pelny, `${p.id} ${pelny} ${koniec}`);
      for (const k of p.ksiezyce ?? []) assert.ok(pelny > k.orbita, `ziarno ${z}: ${p.id} nie sięga ${k.id}`);
      if (p.pierscienie) assert.ok(pelny > p.pierscienie.dokad);
      for (const q of u.planets) if (q !== p && !(p.ksiezyce ?? []).some((k) => k.id === q.id)) assert.ok(koniec < Math.hypot(q.x - p.x, q.y - p.y) - q.ladowanie.R, `ziarno ${z}: cień ${p.id} dosięga ${q.id}`);
    }
  }
});

test('domyślny świat: strona dzienna Saturna jest w pełnym słońcu, a okręt schowany za planetą w czerni', () => {
  for (const ziarno of [1, 2, 3]) {
    const { u, stan } = swiat(ziarno);
    for (const p of u.planets) {
      const k = p.ladowanie, d = Math.hypot(p.x, p.y), sx = -p.x / d, sy = p.y / d;
      const dzien = jasno(stan, p.x + sx * k.R * 1.02, -p.y + sy * k.R * 1.02), noc = jasno(stan, p.x - sx * k.R * 1.3, -p.y - sy * k.R * 1.3);
      assert.ok(noc < 0.02, `ziarno ${ziarno}: za ${p.id} ${noc}`);
      if (p.id !== 'luna') assert.ok(dzien > 0.99, `ziarno ${ziarno}: przed ${p.id} ${dzien}`);
    }
  }
});

test('zanik jest ciągły i malejący', () => {
  let ost = 1;
  for (let d = 0; d <= 30; d += 0.1) { const s = silaCieniaCpu(d, [10, 25]); assert.ok(s <= ost + 1e-12 && ost - s < 0.02); ost = s; }
  assert.equal(ost, 0); assert.equal(silaCieniaCpu(1e9, undefined), 1);
});
