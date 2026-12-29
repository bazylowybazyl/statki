// Ścieżki i odczyt danych z Blendera dla `scripts/stocznia-w-gry.mjs`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const wspolne = () => { const w = path.join(REPO, '.git'); return fs.statSync(w).isDirectory() ? REPO : path.resolve(fs.readFileSync(w, 'utf8').replace(/^gitdir:\s*/, '').trim(), '../../..'); };
export const DANE = path.join(wspolne(), '.tmp/stocznia-wojskowa/gra'), BRYLY = path.join(REPO, 'assets/terra-nova/bryly21/stocznia21.bin'), MODEL = path.join(REPO, 'assets/terra-nova/stocznia-w/stocznia.bin');

/** Tablice z pliku `np.savez` (bez kompresji) → { nazwa: { wymiary, dane } }. */
export function czytajNpz(plik) {
  const b = fs.readFileSync(plik), wy = {}, TYP = { '<f4': Float32Array, '<f8': Float64Array, '|u1': Uint8Array, '<u4': Uint32Array, '<i4': Int32Array, '<i8': BigInt64Array, '<u2': Uint16Array };
  // spis na końcu archiwum: numpy zapisuje rozmiary w nim, a nie w nagłówku pliku
  let e = b.length - 22; while (b.readUInt32LE(e) !== 0x06054b50) e--; let ile = b.readUInt16LE(e + 10), o = b.readUInt32LE(e + 16);
  while (ile-- > 0) {
    const metoda = b.readUInt16LE(o + 10), nl = b.readUInt16LE(o + 28), xl = b.readUInt16LE(o + 30), kl = b.readUInt16LE(o + 32), lok = b.readUInt32LE(o + 42), nazwa = b.toString('utf8', o + 46, o + 46 + nl).replace(/\.npy$/, ''); if (metoda) throw new Error('npz: plik spakowany');
    const p = lok + 30 + b.readUInt16LE(lok + 26) + b.readUInt16LE(lok + 28), v2 = b[p + 6] > 1, hl = v2 ? b.readUInt32LE(p + 8) : b.readUInt16LE(p + 8), h = b.toString('latin1', p + (v2 ? 12 : 10), p + (v2 ? 12 : 10) + hl), typ = /'descr': '([^']+)'/.exec(h)[1], wymiary = /'shape': \(([^)]*)\)/.exec(h)[1].split(',').map((q) => parseInt(q)).filter((q) => q === q), T = TYP[typ];
    if (!T || /True/.test(h)) throw new Error(`npz: ${nazwa} ${typ}`); const n = wymiary.reduce((s, q) => s * q, 1), d = p + (v2 ? 12 : 10) + hl; wy[nazwa] = { wymiary, dane: new T(b.buffer.slice(b.byteOffset + d, b.byteOffset + d + n * T.BYTES_PER_ELEMENT)) }; o += 46 + nl + xl + kl;
  }
  return wy;
}
