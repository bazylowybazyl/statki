import test from 'node:test';
import assert from 'node:assert/strict';
import { NIEBA, NIEBO_DOMYSLNE, UKLAD_NIEBA, miejsceMglawicy, nieboNocy, obrotNieba } from '../src/game/cityBuilder/nieboNocy.js';
import { GODZINA_TRYBU } from '../src/game/cityBuilder/dobaMiasta.js';
import { sphereFrameCpu } from '../src/3d/skybake/styleGalaktyka.js';

const D = Math.PI / 180, kier = (az, el) => [Math.cos(el * D) * Math.cos(az * D), Math.cos(el * D) * Math.sin(az * D), Math.sin(el * D)];
const naNiebo = (m, v) => [0, 1, 2].map(i => m[3 * i] * v[0] + m[3 * i + 1] * v[1] + m[3 * i + 2] * v[2]);
const nowe = h => nieboNocy(h, { obrot: new Float64Array(9) });

test('obrót nieba jest obrotem wokół pionu: wysokość nad horyzontem stoi całą noc', () => {
  for (const h of [22, 0.5, 3, 5.5]) {
    const m = obrotNieba(h);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) assert.ok(Math.abs([0, 1, 2].reduce((s, k) => s + m[3 * i + k] * m[3 * j + k], 0) - (i === j)) < 1e-12);
    // Biegun galaktyki ma tę samą wysokość o każdej godzinie.
    assert.ok(Math.abs(m[8] - Math.cos(UKLAD_NIEBA.szczyt * D)) < 1e-12);
  }
  const a = naNiebo(obrotNieba(0.5), kier(50, 12)), b = naNiebo(obrotNieba(2.5), kier(20, 12));
  assert.ok(a.every((v, i) => Math.abs(v - b[i]) < 1e-12), 'po dwóch godzinach ten sam punkt jest 30° dalej, zgodnie ze Słońcem');
});

test('jądro Drogi Mlecznej wisi nisko, a łuk ma swój szczyt', () => {
  const m = obrotNieba(0.5), jadro = 0.21 * 3.27, w = [Math.cos(jadro), Math.sin(jadro), 0];
  const el = Math.asin([0, 1, 2].reduce((s, i) => s + m[3 * i + 2] * w[i], 0)) / D;
  assert.ok(el > 8 && el < 20, `jądro na ${el}°`);
  let szczyt = 0;
  for (let l = 0; l < 360; l++) szczyt = Math.max(szczyt, Math.asin(m[2] * Math.cos(l * D) + m[5] * Math.sin(l * D)) / D);
  assert.ok(Math.abs(szczyt - UKLAD_NIEBA.szczyt) < 0.1);
});

test('miejsce mgławicy: wypiek kładzie ją w zadanym kierunku, górą do góry', () => {
  for (const [az, el] of [[-30, 14], [150, 10], [80, 25]]) {
    const p = miejsceMglawicy(az, el), f = sphereFrameCpu(p.lonDeg, p.latDeg, p.rollDeg), m = obrotNieba(0.5);
    naNiebo(m, kier(az, el)).forEach((v, i) => assert.ok(Math.abs(v - f.c[i]) < 1e-9));
    naNiebo(m, kier(az, el + 90)).forEach((v, i) => assert.ok(Math.abs(v - f.n[i]) < 1e-9));
  }
});

test('w dzień nieba nocy nie ma, o zmierzchu wychodzą najpierw gwiazdy, bez skoku', () => {
  for (const h of [7, 13, 17.7, 21]) assert.equal(nowe(h).jasnosc, 0);
  const zmierzch = nowe(22), noc = nowe(GODZINA_TRYBU.noc);
  assert.ok(zmierzch.gwiazdy > 1.3 && zmierzch.jasnosc < 0.4);
  const rozowe = nowe(21.8);
  assert.ok(rozowe.jasnosc * rozowe.gwiazdy < 0.02, 'na jasnym niebie po zachodzie gwiazd jeszcze nie ma');
  assert.ok(noc.jasnosc === 1 && noc.gwiazdy === 1);
  let a = nowe(20);
  for (let h = 20; h < 31; h += 1 / 4500) {
    const b = nowe(h);
    assert.ok(Math.abs(b.jasnosc - a.jasnosc) < 0.002 && Math.abs(b.jasnosc * b.gwiazdy - a.jasnosc * a.gwiazdy) < 0.002, `skok o ${h}`);
    a = b;
  }
  assert.ok(NIEBA[NIEBO_DOMYSLNE]);
});
