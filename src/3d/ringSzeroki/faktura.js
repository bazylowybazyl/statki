import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three/webgpu';
import { oddajDanePoWyslaniu } from '../tsl/kopiaCpu.js';

// Drobna faktura w czterech kanałach. Czerwony – połacie roślinności, zielony – korony,
// niebieski – paski działek, alfa – zabudowa i lampy. Wielkie formy podaje siatka.
// Zapis liniowy. Piramida poziomów uśrednia światła po oddaleniu kamery.
const n = 512;
function los(x, y, sol) {
  let a = Math.imul(x, 0x7feb352d) ^ Math.imul(y, 0x846ca68b) ^ sol;
  a = Math.imul(a ^ (a >>> 16), 0x45d9f3b);
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
}

function szum(x, y, krok, sol) {
  const i = Math.floor(x / krok), j = Math.floor(y / krok), m = n / krok - 1;
  let a = x / krok - i, b = y / krok - j;
  a *= a * (3 - 2 * a); b *= b * (3 - 2 * b);
  return (1 - b) * ((1 - a) * los(i & m, j & m, sol) + a * los((i + 1) & m, j & m, sol))
    + b * ((1 - a) * los(i & m, (j + 1) & m, sol) + a * los((i + 1) & m, (j + 1) & m, sol));
}

export function fakturaLadu() {
  const dane = new Uint8Array(4 * n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const k = 4 * (y * n + x);
    const det = los(x, y, 18421), c = szum(x, y, 4, 97), b = szum(x, y, 16, 29);
    const f = .42 * szum(x, y, 64, 81) + .29 * b + .2 * c + .09 * det;
    dane[k] = Math.min(255, Math.max(0, 128 + (f - .5) * 405));
    dane[k + 1] = Math.min(255, Math.max(0, 125 + 265 * (c - .5) + 108 * (det - .5)));
    const py = y >> 5, px = (x + (py & 1) * 11) & 511;
    const pole = los(px >> 4, py, 919);
    dane[k + 2] = (y & 31) && (px & 15) ? 61 + pole * 162 + (x & 1) * 21 : 18;
    const kw = los(x >> 2, y >> 2, 118);
    dane[k + 3] = (x % 32 === 2 || y % 16 === 1) && det < .64 ? 144 :
      (x & 3) && (y & 3) && kw > .61 && det > .73 ? 255 : 0;
  }
  const t = new DataTexture(dane, n, n);
  t.name = 'Terra Nova: połacie, korony, działki, okna';
  t.generateMipmaps = true;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter;
  oddajDanePoWyslaniu(t);
  t.needsUpdate = true;
  return t;
}
