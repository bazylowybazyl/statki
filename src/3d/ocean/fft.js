// Port src/sim/fft.ts z https://github.com/iodiot/webgpu-ocean, Mike Smahin (MIT, public/licencje/webgpu-ocean.txt).
import { Fn, cos, float, localId, sin, vec2, vec4, workgroupArray, workgroupBarrier, workgroupId } from 'three/tsl';
import { FFT_LOG2, FFT_SIZE } from './params.js';

const N = FFT_SIZE, HALF = N / 2;

export const cmul = (a, b) => vec2(a.x.mul(b.x).sub(a.y.mul(b.y)), a.x.mul(b.y).add(a.y.mul(b.x)));

// Odwrotna FFT Stockhama w miejscu dla wierszy albo kolumn każdej z siatek N × N.
// Jeden vec4 niesie dwie liczby zespolone. Cały wiersz lub kolumna mieści się
// w pamięci współdzielonej jednej grupy. Kolejne etapy zamieniają połowy tablicy.
export function createFFTPass(data, grids, vertical) {
  const shared = workgroupArray('vec4', 2 * N).setName('oceanFFTShared');
  const at = i => shared.element(i);

  // three r183 bierze wymiary wywołania z count. Tablica to liczby grup na osiach X, Y, Z.
  return Fn(() => {
    const t = localId.x, line = workgroupId.x, base = workgroupId.y.mul(N * N);
    const addr = i => vertical ? base.add(i.mul(N)).add(line) : base.add(line.mul(N)).add(i);

    at(t).assign(data.element(addr(t)));
    at(t.add(HALF)).assign(data.element(addr(t.add(HALF))));
    workgroupBarrier();

    // Pętla rozwijana przy budowie grafu, więc przesunięcia adresów są stałe w shaderze.
    let src = 0;
    for (let s = 0; s < FFT_LOG2; s++) {
      const p = 1 << s, dst = N - src;
      const k = t.bitAnd(p - 1);
      const u0 = at(t.add(src)).toVar();
      const u1 = at(t.add(src + HALF)).toVar();
      const angle = float(k).mul(Math.PI / p); // dodatni znak dla transformaty odwrotnej
      const w = vec2(cos(angle), sin(angle)).toVar();
      const v = vec4(cmul(u1.xy, w), cmul(u1.zw, w)).toVar();
      const j = t.mul(2).sub(k);
      at(j.add(dst)).assign(u0.add(v));
      at(j.add(dst + p)).assign(u0.sub(v));
      workgroupBarrier();
      src = dst;
    }

    data.element(addr(t)).assign(at(t.add(src)));
    data.element(addr(t.add(HALF))).assign(at(t.add(src + HALF)));
  })().compute([N, grids, 1], [HALF]).setName(vertical ? 'oceanFFTkolumny' : 'oceanFFTwiersze');
}
