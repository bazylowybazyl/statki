// Port src/sim/noise.ts z https://github.com/iodiot/webgpu-ocean, Mike Smahin (MIT, public/licencje/webgpu-ocean.txt).

// Stałe ziarno kaskady daje to samo morze niezależnie od losowań rozgrywki.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pary niezależnych próbek rozkładu normalnego metodą Boxa–Mullera.
export function gaussianPairs(count, seed) {
  const rand = mulberry32(seed);
  const out = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const r = Math.sqrt(-2 * Math.log(Math.max(rand(), 1e-12)));
    const a = 2 * Math.PI * rand();
    out[2 * i] = r * Math.cos(a);
    out[2 * i + 1] = r * Math.sin(a);
  }
  return out;
}
