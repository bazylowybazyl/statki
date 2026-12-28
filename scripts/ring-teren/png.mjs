// Zapis PNG RGB bez bibliotek, do podglądów terenu w Node.
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';

function blok(typ, dane) {
  const b = Buffer.alloc(12 + dane.length);
  b.writeUInt32BE(dane.length, 0);
  b.write(typ, 4, 'latin1');
  dane.copy(b, 8);
  b.writeUInt32BE(crc32(b.subarray(4, 8 + dane.length)), 8 + dane.length);
  return b;
}

/** `rgb` — Uint8Array 3 × w × h, wiersze od góry. */
export function zapiszPng(plik, rgb, w, h) {
  const surowe = Buffer.alloc((3 * w + 1) * h), n = Buffer.alloc(13);
  for (let y = 0; y < h; y++) surowe.set(rgb.subarray(3 * w * y, 3 * w * (y + 1)), (3 * w + 1) * y + 1);
  n.writeUInt32BE(w, 0); n.writeUInt32BE(h, 4); n[8] = 8; n[9] = 2;
  writeFileSync(plik, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), blok('IHDR', n), blok('IDAT', deflateSync(surowe, { level: 6 })), blok('IEND', Buffer.alloc(0))]));
}
