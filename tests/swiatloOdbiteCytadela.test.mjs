// Światło wysokiej wieży z daleka (`dema/swiatlo-odbite/`): kernel piksela liczony w Node wobec dokładnego rachunku dla walca.
// Siatka kostek kończyła się na 124 m, a promień na 220 m, więc cytadela (okna do 316 m) nie oświetlała niczego 300 m od siebie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { srodowisko, tlumacz } from './helpers/wgslNaJs.mjs';
import { OC, OV, POZIOMOW, WOKSELE, polozenie } from '../dema/swiatlo-odbite/siatka.js';

const A = atrapaGpu();
A.device.limits.maxStorageBufferBindingSize = A.device.limits.maxBufferSize = 2 ** 31;
const THREE = await import('three/webgpu'), { utworzSwiatlo } = await import('../dema/swiatlo-odbite/swiatlo.js');
const renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst });
await renderer.init();
const S = utworzSwiatlo({ maksPikseli: 64 }), { U, B } = S, dane = (b) => b.value.array, R = 60, OD = 44, DO = 316, BOK = 0.5;
const ekran = new THREE.DataTexture(new Float32Array(16), 2, 2, THREE.RGBAFormat, THREE.FloatType); ekran.needsUpdate = true;

/** Ułamek światła wieży o radiancji 1 na poziomej ziemi `d` metrów od osi. */
function dokladnie(d, n = 200000) {
  let s = 0;
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) / n, f = 2 * Math.PI * ((i * 0.6180339887) % 1), r = Math.sqrt(a), x = r * Math.cos(f), y = r * Math.sin(f), z = Math.sqrt(1 - a), aa = x * x + y * y, del = d * d * x * x - aa * (d * d - R * R);
    if (x > 0 && del > 0) { const h = (d * x - Math.sqrt(del)) / aa * z; if (h > OD && h < DO) s++; }
  }
  return s / n;
}

test('cytadela oświetla ziemię 300 i 600 m od siebie tak mocno, jak powinna', () => {
  const JEDEN = (256 | 256 << 9 | 256 << 18 | 16 << 27) >>> 0;
  let kod = null;
  for (const d of [300, 600]) {
    // kamera patrzy blisko punktu, więc siatka stoi nad nim, a wieża jest z boku
    const poz = polozenie(-d, 0, BOK);
    for (const b of [B.rad, B.mat, B.cegly]) dane(b).fill(0);
    poz.forEach((p, lv) => {
      U.poz.array[lv].set(...p); U.poz.array[POZIOMOW + lv].set(...p);
      for (let a = 0; a < 2 * Math.PI; a += p[3] / 90) for (let z = OD; z < DO; z += p[3] / 2) {
        const n = [Math.cos(a), Math.sin(a)], c = [(R * n[0] - p[0]) / p[3], (R * n[1] - p[1]) / p[3], (z - p[2]) / p[3]].map(Math.floor);
        if (Math.min(...c) < 0 || c[0] > 255 || c[1] > 255 || c[2] >= WOKSELE.WYS[lv]) continue;
        const i = c[0] + c[1] * 256 + c[2] * 65536 + OV[lv], s = Math.abs(n[0]) + Math.abs(n[1]), o = n.map((v) => Math.round((v / s * 0.5 + 0.5) * 255));
        dane(B.mat)[i] = o[0] | o[1] << 8; dane(B.rad)[i] = JEDEN; dane(B.cegly)[(c[0] >> 3) + (c[1] >> 3) * 32 + (c[2] >> 3) * 1024 + OC[lv]] = 1;
      }
    });
    U.szer.value = U.wys.value = 8; U.pelne.value.set(16, 16); U.ekranem.value = 0; U.wGlab.value.set(0, 0, -1, 100);
    S.Q.zbierz ??= S.zbierz(ekran); S.licz(renderer, S.Q.zbierz, 64);
    kod ??= srodowisko(renderer, S.Q.zbierz, new Map([[ekran, { load: () => [0, 0, 0, 1] }]]));
    const f = kod.f ??= tlumacz(kod.kod), q = new Uint32Array(new Float32Array([-d, 0, 0]).buffer);
    let s = 0; const N = 6000;
    for (let k = 0; k < N; k++) {      // sześćdziesiąt cztery piksele w jednym miejscu, każdy z innym ciągiem
      const i = k % 64; if (k < 64) dane(B.prow).set([q[0], q[1], q[2], (32768 | 32768 << 16 | 1) >>> 0], 4 * i);
      U.nr.value = Math.floor(k / 64); f(i, kod.O); s += THREE.DataUtils.fromHalfFloat(dane(B.surowe)[2 * i] & 65535) / N;
    }
    const cel = dokladnie(d);
    assert.ok(s > cel * 0.8 && s < cel * 1.35, `${d} m: ${s.toFixed(4)} wobec ${cel.toFixed(4)}`);
  }
});
