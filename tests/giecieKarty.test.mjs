// Gięcie budynków na karcie: prawdziwy kod z `giecieKarty.js` policzony w Node z `sin` tak niedokładnym jak na karcie. Prosty budynek
// ma stać co do dziesiątych milimetra, a wygięty zgadzać się z `wygnijPunkt`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { StorageBufferAttribute, Vector4, WebGPURenderer } from 'three/webgpu';
import { Fn, instanceIndex, storage, uniform, vec4 } from 'three/tsl';
import { wygnijKarta } from '../dema/budynki-miasta/giecieKarty.js';
import { wygnijPunkt } from '../src/game/cityPlan/giecieBudynkow.js';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';

/** `sin` jak na karcie: wynik z dokładnością do 2⁻²² bezwzględnie. Podmiana przed wczytaniem tłumacza, bo ten zapamiętuje funkcję. */
const krok = 2 ** -22, prawdziwy = Math.sin, gruby = (v) => Math.round(prawdziwy(v) / krok) * krok;
let jakKarta = false;
Math.sin = (v) => (jakKarta ? gruby(v) : prawdziwy(v));
const { srodowisko, tlumacz } = await import('./helpers/wgslNaJs.mjs');

const { kanwa, device, kontekst, zle } = atrapaGpu(), r = new WebGPURenderer({ canvas: kanwa, device, context: kontekst });
await r.init();
const ILE = 64, we = new StorageBufferAttribute(new Float32Array(ILE * 4), 4), wy = new StorageBufferAttribute(new Float32Array(ILE * 4), 4);
const sWe = storage(we, 'vec4', ILE).setName('we'), sWy = storage(wy, 'vec4', ILE).setName('wy'), K = uniform(new Vector4());
const jadro = Fn(() => { const p = sWe.element(instanceIndex), w = wygnijKarta(p.x, p.y, K.x, K.y); sWy.element(instanceIndex).assign(vec4(w.bx, w.by, w.sa, w.ca)); })().compute(ILE);
r.compute(jadro);
const { kod, O } = srodowisko(r, jadro), licz = tlumacz(kod);

function karta(punkty, kappa, yF) {
  K.value.set(kappa, yF, 0, 0); punkty.forEach((p, i) => we.array.set(p, 4 * i));
  jakKarta = true;
  try { punkty.forEach((_, i) => licz(i, O)); } finally { jakKarta = false; }
  return punkty.map((_, i) => [wy.array[4 * i], wy.array[4 * i + 1]]);
}
const PUNKTY = Array.from({ length: ILE }, (_, i) => [-78 + (156 * i) / (ILE - 1), -52 + ((i * 37) % 104)]);

test('prosty budynek stoi prosto mimo niedokładnego sinusa', () => {
  assert.deepEqual(zle, []);
  for (const kappa of [0, 1e-6, -1e-6, 1e-5, -4e-5]) {
    const w = karta(PUNKTY, kappa, -52);
    PUNKTY.forEach((p, i) => { const q = kappa ? wygnijPunkt(p[0], p[1], kappa, -52) : p; assert.ok(Math.hypot(w[i][0] - q[0], w[i][1] - q[1]) < 3e-4, `κ ${kappa}, punkt ${p}: ${w[i]} zamiast ${q}`); });
  }
});

test('dawny wzór przy tym samym sinusie myli się o centymetry (dlatego jest osobny moduł)', () => {
  const kap = 1e-6, blad = Math.max(...PUNKTY.map(([x]) => Math.abs(gruby(kap * x) / kap - x)));
  assert.ok(blad > 0.05, `błąd ${blad}`);
});

test('budynek na łuku zgadza się z `wygnijPunkt`, także na granicy szeregu', () => {
  for (const kappa of [1 / 1500, -1 / 900, 1 / 420, -1 / 160, 1 / 60, 0.0031]) {
    const w = karta(PUNKTY, kappa, -20);
    PUNKTY.forEach((p, i) => { const q = wygnijPunkt(p[0], p[1], kappa, -20); assert.ok(Math.hypot(w[i][0] - q[0], w[i][1] - q[1]) < 1.5e-3, `κ ${kappa}, punkt ${p}: ${w[i]} zamiast ${q}`); });
  }
});
