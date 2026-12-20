// Okresowe widmo kierunkowe. RG to pochodne jednej powierzchni, B to wysokość,
// A otoczaki i ziarno piasku. Całkowite częstotliwości domykają kafel także na mipmapach.
export function widmoWody() {
  const n = 256;
  let seed = 19377;
  const los = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const dane = new Uint8ClampedArray(n * n * 4);
  const suma = new Float32Array(n * n * 3);
  const sinusoida = Float32Array.from({ length: n }, (_, i) => Math.sin(2 * Math.PI * i / n));
  const maska = n - 1;
  for (let k = 0; k < 64; k++) {
    const kat = (los() + los() - 1) * 1.52;
    const f = 5 * Math.pow(6, los());
    const a = Math.round(f * Math.cos(kat)), b = Math.round(f * Math.sin(kat));
    const faza = Math.floor(los() * n), w = 34 / f;
    for (let y = 0; y < n; y++) {
      let j = y * n * 3, p = y * b + faza;
      for (let x = 0; x < n; x++, j += 3, p += a) {
        const s = sinusoida[p & maska] * w;
        suma[j] += s * a * 0.38;
        suma[j + 1] += s * b * 0.38;
        suma[j + 2] += sinusoida[(p + n / 4) & maska] * w * 2.45;
      }
    }
  }
  for (let i = 0; i < n * n; i++) {
    dane[i * 4] = suma[i * 3] + 128;
    dane[i * 4 + 1] = suma[i * 3 + 1] + 128;
    dane[i * 4 + 2] = suma[i * 3 + 2] + 128;
    dane[i * 4 + 3] = 60 + los() * 128;
  }
  // Nieregularne skupiska żwiru, z jasnym grzbietem i ciemną krawędzią przy dnie.
  for (let i = 0; i < 1300; i++) {
    const cx = los() * n, cy = los() * n, r = 1.5 + los() ** 3 * 5, kolor = 74 + los() * 120;
    const scisk = 1 + los() * 0.68, skos = los() - 0.5;
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r * 1.5); x <= cx + r * 1.5; x++) {
      const u = (x - cx + (y - cy) * skos) / r, v = (y - cy) * scisk / r;
      const q = 1 - u * u - v * v;
      if (q <= 0) continue;
      dane[((y & maska) * n + (x & maska)) * 4 + 3] = 18 + Math.sqrt(q) * (kolor + 53 * (v - u));
    }
  }
  return new Uint8Array(dane.buffer);
}
