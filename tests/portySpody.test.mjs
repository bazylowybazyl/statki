// Porty bez spodów schowanych w kadłubie (`scripts/blender/porty_spody.py`): pod H02, R01, M03 i P04 jest wolna droga dla tuneli kolei,
// a kil i galerie widoczne z zewnątrz zostają. Przekrój kadłuba jest z gry (`korpusOrbity21`), wnętrze wycięcia ze skryptu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { korpusOrbity21 } from '../src/game/ringStocznia/orbita21.js';

const b = readFileSync(new URL('../assets/porty-c.glb', import.meta.url)), { scene } = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
const skrypt = readFileSync(new URL('../scripts/blender/porty_spody.py', import.meta.url), 'utf8');
const WNETRZE = [...skrypt.match(/WNETRZE = np\.array\(\[([\s\S]*?)\], float\)/)[1].matchAll(/\((-?\d+), (-?\d+)\)/g)].map((m) => [+m[1], +m[2]]);
const PORTY = ['H02', 'R01', 'M03', 'P04'], ODSUNIECIE = 2060;
// sam przekrój: pierścień z jednym wierszem nic nie zmienia w profilu
const profil = korpusOrbity21({ poklad: -842, polKanalu: 1540, dno: -2700, spod: -4350 }, 6025000, { r: 6025000, obwod: 2 * Math.PI * 6025000, kat: 0, hala: 0, liczba: 1 }, 0).profil;

/** Narożniki trójkątów portu: [wzdłuż, bok, z] w metrach. */
function narozniki(id) {
  const g = scene.getObjectByName(id).geometry, p = g.attributes.position, ix = g.index, t = new Float64Array(3 * ix.count);
  for (let i = 0; i < ix.count; i++) { const v = ix.getX(i); t[3 * i] = p.getX(v) * 1000; t[3 * i + 1] = p.getY(v) * 1000 + ODSUNIECIE; t[3 * i + 2] = p.getZ(v) * 1000; }
  return t;
}
/** Wielokąt [bok, z] trójkąta przycięty do prostokąta: czy coś zostaje. */
function wPrzekroju(t, i, b0, b1, z0, z1) {
  let w = [0, 3, 6].map((q) => [t[i + q + 1], t[i + q + 2]]);
  for (const [k, g, zn] of [[0, b0, -1], [0, b1, 1], [1, z0, -1], [1, z1, 1]]) {
    const r = []; for (let j = 0; j < w.length; j++) { const a = w[j], c = w[(j + 1) % w.length], da = zn * (g - a[k]), dc = zn * (g - c[k]); if (da >= 0) r.push(a); if (da * dc < 0) { const u = da / (da - dc); r.push([a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u]); } }
    w = r; if (w.length < 2) return false;
  }
  return true;
}

test('wnętrze wycięcia leży w zamkniętym kadłubie: do blachy jest wszędzie co najmniej 20 m', () => {
  assert.equal(WNETRZE.length, 12);
  const w = (B, z) => { let c = false; for (let i = 0, j = profil.length - 1; i < profil.length; j = i++) { const [a, e] = profil[i], [d, f] = profil[j]; if ((e > z) !== (f > z) && B < (d - a) * (z - e) / (f - e) + a) c = !c; } return c; };
  const doOdcinka = (B, z, [a, e], [d, f]) => { const L = (d - a) ** 2 + (f - e) ** 2, u = L ? Math.min(1, Math.max(0, ((B - a) * (d - a) + (z - e) * (f - e)) / L)) : 0; return Math.hypot(B - a - (d - a) * u, z - e - (f - e) * u); };
  let naj = 1e9; WNETRZE.forEach((p, i) => { const q = WNETRZE[(i + 1) % WNETRZE.length]; for (let k = 0; k <= 200; k++) { const B = p[0] + (q[0] - p[0]) * k / 200, z = p[1] + (q[1] - p[1]) * k / 200; assert.ok(w(B, z), `${B} ${z} poza kadłubem`); profil.forEach((e, j) => { naj = Math.min(naj, doOdcinka(B, z, e, profil[(j + 1) % profil.length])); }); } });
  assert.ok(naj >= 19.9, `najbliżej ${naj.toFixed(1)} m`);
});

test('korytarze tuneli pod portami są puste: tor główny, tunel boczny PORTU i obie rezerwy', () => {
  for (const id of PORTY) {
    const t = narozniki(id); for (let i = 0; i < t.length; i += 9) for (const [n, ...q] of [['tor główny', -2800, 2800, -4290, -2792], ['tunel boczny i zjazd', 1720, 5380, -4290, -2820], ['rezerwa zachodnia', 4450, 6950, -4290, -2900], ['rezerwa przeciwna', -5450, -2950, -4290, -2900], ['zjazd PORTU pod R01', 1720, 4080, -2820, -1050]])
      if ((n !== 'zjazd PORTU pod R01' || id === 'R01') && wPrzekroju(t, i, ...q)) assert.fail(`${id}: ${n}, bok ${t[i + 1]}, z ${t[i + 2]}, wzdłuż ${t[i]}`);
  }
});

test('wycięte fundamenty czekają w osobnych siatkach dla dawnego małego ringu', () => {
  for (const id of PORTY) assert.ok(narozniki(id + '-Spod').length / 9 > 1200, id);
});

test('kil i galerie, które widać z orbity i z boku, zostały', () => {
  // trójkąty poniżej −900 w całości na boku ponad 11 800, czyli przed ścianą kadłuba: tyle samo co przed wycięciem (liczby z modelu sprzed 2026-12-25)
  const ma = { H02: 1498, R01: 13560, M03: 1498, P04: 1450 };
  for (const id of PORTY) { const t = narozniki(id); let n = 0; for (let i = 0; i < t.length; i += 9) if (Math.min(t[i + 1], t[i + 4], t[i + 7]) > 11800 && Math.max(t[i + 2], t[i + 5], t[i + 8]) < -900) n++; assert.equal(n, ma[id], `${id}: ${n}`); }
});
