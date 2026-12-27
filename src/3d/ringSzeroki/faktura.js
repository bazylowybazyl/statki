import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping } from 'three/webgpu';
import { oddajDanePoWyslaniu } from '../tsl/kopiaCpu.js';

// Odcienie płyt pancerza na burtach i spodzie obręczy: prostokątne arkusze o różnej jasności.
const n = 256;
function los(x, y, sol) {
  let a = Math.imul(x, 0x7feb352d) ^ Math.imul(y, 0x846ca68b) ^ sol;
  a = Math.imul(a ^ (a >>> 16), 0x45d9f3b);
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
}
export function fakturaBlachy() {
  const dane = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const py = y >> 4, px = (x + (py & 1) * 6) & 255, arkusz = los(px >> 3, py, 919);
    dane[y * n + x] = (y & 15) && (px & 7) ? 61 + arkusz * 162 + (x & 1) * 21 : 18;
  }
  const t = new DataTexture(dane, n, n, RedFormat);
  t.name = 'Terra Nova: płyty burt';
  t.generateMipmaps = true;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter;
  oddajDanePoWyslaniu(t);
  t.needsUpdate = true;
  return t;
}
