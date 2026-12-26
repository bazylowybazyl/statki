// Wypiek pokrywy Wenus bez karty. Liczymy próbki rzeczywistego WGSL, w tym zawinięcie pasm i ich jasność
// w jednostkach, które czytają marsz przez pokrywę i powłoka globu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, WebGPURenderer } from 'three/webgpu';
import { chmuryWenus } from '../src/3d/wenusLot/chmuryWenus.js';
import { PROFIL_WENUS_PRZERWY } from '../src/game/planeta21/profilWenus.js';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { srodowisko, tlumacz } from './helpers/wgslNaJs.mjs';

const W = 4096, H = W / 2;

async function wypiecz(luki) {
  const { kanwa, device, kontekst, zle } = atrapaGpu();
  device.limits.maxComputeWorkgroupsPerDimension = 65535;
  const r = new WebGPURenderer({ canvas: kanwa, device, context: kontekst });
  await r.init();
  const pokrywa = chmuryWenus(luki), { tekstura } = pokrywa;
  assert.equal(pokrywa, chmuryWenus(luki));
  assert.notEqual(tekstura, chmuryWenus(!luki).tekstura);
  assert.equal(tekstura.colorSpace, NoColorSpace);
  assert.equal(tekstura.wrapS, RepeatWrapping);
  assert.equal(tekstura.minFilter, LinearMipmapLinearFilter);
  assert.deepEqual([tekstura.image.width, tekstura.image.height], [W, H]);

  const kroki = [], licz = r.compute.bind(r), mipy = r.backend.generateMipmaps.bind(r.backend);
  r.compute = k => { kroki.push(k); licz(k); };
  r.backend.generateMipmaps = t => { kroki.push(t); mipy(t); };
  pokrywa.warm(r);
  pokrywa.warm(r);
  assert.deepEqual(zle, []);
  assert.equal(kroki.length, 2, 'jeden wypiek i jedna piramida pomniejszeń podczas rozgrzewki');
  assert.equal(kroki[1], tekstura);
  const jadro = kroki[0];
  assert.equal(jadro.count, W * H);
  assert.ok(jadro.count / jadro.workgroupSize[0] <= 65535);
  let x, y, kolor;
  const lustro = { store([i, j], rgb) { x = i; y = j; kolor = rgb; } };
  const { kod, O } = srodowisko(r, jadro, new Map([[tekstura, lustro]]));
  assert.match(kod, /texture_storage_2d<rgba8unorm, write>/);
  assert.doesNotMatch(kod, /textureSample|textureLoad|NaN|Infinity|undefined/);
  const wykonaj = tlumacz(kod);
  return (i, j) => {
    wykonaj(i + j * W, O);
    assert.ok(x === i && y === j && kolor[3] === 1);
    const [a, b, c] = kolor;
    assert.ok(a <= 1 && a >= b && b >= c && c > 0, 'ciepła barwa bez przepełnień');
    return 0.299 * a + 0.587 * b + 0.114 * c;
  };
}

for (const luki of [false, true]) test('Wenus z reguł — ' + (luki ? 'chmury z przerwami' : 'pełna pokrywa'), async () => {
  const jasnosc = await wypiecz(luki), [dol, gora] = PROFIL_WENUS_PRZERWY.oslona.luki;
  let n = 0, suma = 0, kwadraty = 0, lukiPelne = 0, zwarte = 0, szew = 0, obok = 0;
  for (let y = 7; y < H; y += 31) {
    szew += Math.abs(jasnosc(W - 1, y) - jasnosc(0, y));
    obok += Math.abs(jasnosc(0, y) - jasnosc(1, y));
    for (let x = 11; x < W; x += 43) {
      const j = jasnosc(x, y);
      suma += j; kwadraty += j * j; n++;
      if (j < dol) lukiPelne++;
      if (j > gora) zwarte++;
    }
  }
  assert.ok(szew < 2 * obok, 'ostatnią i pierwszą kolumnę dzieli jeden teksel pasma');
  for (const y of [0, H - 1]) assert.equal(jasnosc(0, y), jasnosc(W / 2, y), 'biegun ma jedną barwę');

  // Średnia i odchylenie w dawnym obrazie to 0,727 ± 0,083 oraz 0,145 ± 0,134. Istotne też, ile gruntu
  // widać między chmurami. Przy tym samym kolorze średnim można by dostać jednolitą warstwę mgły.
  const sr = suma / n, od = Math.sqrt(kwadraty / n - sr * sr);
  if (luki) {
    assert.ok(Math.abs(sr - 0.145) < 0.02 && Math.abs(od - 0.134) < 0.02, `jasność ${sr} ± ${od}`);
    assert.ok(Math.abs(lukiPelne / n - 0.59) < 0.05, `przerwy ${lukiPelne / n}`);
    assert.ok(Math.abs(zwarte / n - 0.1) < 0.04, `zwarte chmury ${zwarte / n}`);
  } else {
    assert.ok(Math.abs(sr - 0.727) < 0.015 && Math.abs(od - 0.083) < 0.015, `jasność ${sr} ± ${od}`);
    assert.equal(zwarte, n);
  }
});
