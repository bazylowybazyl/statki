// Uruchamiamy kod wynikowy kernela w Node, bez karty i bez plików planety.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, WebGPURenderer } from 'three/webgpu';
import { chmuryMarsa } from '../src/3d/marsLot/chmuryMarsa.js';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { srodowisko, tlumacz } from './helpers/wgslNaJs.mjs';

const W = 4096, H = W / 2;

async function wypiecz() {
  const { kanwa, device, kontekst, zle } = atrapaGpu();
  device.limits.maxComputeWorkgroupsPerDimension = 65535;
  const r = new WebGPURenderer({ canvas: kanwa, device, context: kontekst });
  await r.init();
  const chmury = chmuryMarsa(), { tekstura } = chmury;
  assert.equal(chmuryMarsa(), chmury);
  assert.equal(tekstura.colorSpace, NoColorSpace);
  assert.equal(tekstura.wrapS, RepeatWrapping);
  assert.equal(tekstura.minFilter, LinearMipmapLinearFilter);
  assert.deepEqual([tekstura.image.width, tekstura.image.height], [W, H]);

  const kroki = [], licz = r.compute.bind(r), mipy = r.backend.generateMipmaps.bind(r.backend);
  r.compute = k => { kroki.push(k); licz(k); };
  r.backend.generateMipmaps = t => { kroki.push(t); mipy(t); };
  chmury.warm(r);
  chmury.warm(r);
  assert.deepEqual(zle, []);
  assert.equal(kroki.length, 2, 'jeden wypiek i jedna piramida pomniejszeń w rozgrzewce');
  const [jadro, pomniejszenia] = kroki;
  assert.equal(pomniejszenia, tekstura);
  assert.equal(jadro.count, W * H);
  assert.ok(jadro.count / jadro.workgroupSize[0] <= 65535);

  let x, y, barwa;
  const lustro = { store([i, j], k) { x = i; y = j; barwa = k; } };
  const { kod, O } = srodowisko(r, jadro, new Map([[tekstura, lustro]]));
  assert.match(kod, /texture_storage_2d<rgba8unorm, write>/);
  assert.doesNotMatch(kod, /textureSample|textureLoad|NaN|Infinity|undefined/);
  const liczPunkt = tlumacz(kod);
  return (i, j) => {
    liczPunkt(i + j * W, O);
    const [a, b, c, alfa] = barwa;
    assert.ok(x === i && y === j && alfa === 1);
    assert.ok(a === b && b === c && a >= 0 && a <= 1, 'białe chmury z kryciem w liniowym RGB');
    return a;
  };
}

test('Mars — w rozgrzewce powstają pasma chmur nad morzami i fale za wulkanami', async () => {
  const krycie = await wypiecz();
  // Próbki z wzorów mars.py i wspolne.py dla środków tekseli 4096 × 2048.
  // W głębi basenów przyjmujemy pełne parowanie, poza nimi zero.
  for (const [i, j, wzor, gdzie] of [
    [2872, 547, 0.04164, 'Hellas'], [1560, 466, 0.15494, 'Argyre'],
    [3505, 1486, 0.02884, 'Utopia'], [1780, 1509, 0.06743, 'Acidalia'],
    [2521, 1766, 0.11662, 'ocean północny'], [872, 574, 0.10976, 'pas południowy'],
    [2241, 917, 0.00602, 'okolice równika'],
    [476, 1231, 0.07324, 'Olympus'], [646, 925, 0.13733, 'Arsia'],
    [718, 1030, 0.07324, 'Pavonis'], [817, 1151, 0.13989, 'Ascraeus'],
    [3701, 1309, 0.06396, 'Elysium']
  ]) {
    const wynik = krycie(i, j);
    assert.ok(Math.abs(wynik - wzor) < 1 / 255, `${gdzie} daje ${wynik}, oczekiwano ${wzor}`);
  }
  let szew = 0, obok = 0;
  for (let j = 0; j < H; j += 7) {
    const skraj = krycie(0, j);
    szew += Math.abs(skraj - krycie(W - 1, j));
    obok += Math.abs(skraj - krycie(1, j));
  }
  assert.ok(szew < 2 * obok, 'pasma przechodzą bez uskoku przez południk 180°');
});
