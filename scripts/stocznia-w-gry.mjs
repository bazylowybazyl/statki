#!/usr/bin/env node
// STOCZNIA WOJSKOWA W GRZE: z danych Blendera (`scripts/blender/stocznia_wojskowa/gra.py`) robi dwa pliki gry.
//   node scripts/stocznia-w-gry.mjs zderzenia      → assets/terra-nova/bryly21/stocznia21.bin (pole ścian; potrzebuje etap=siatki, ok. 2 min, jeden wątek)
//   node scripts/stocznia-w-gry.mjs model          → assets/terra-nova/stocznia-w/stocznia.bin (obraz: poziomy, światło w wierzchołkach, mapa cienia; potrzebuje etap=wypiek)
// Osie w obu: metry od początku stoczni (`STOCZNIA_W.s`), zgięte po obręczy: X = (r + b) · sin(x / r), Y = (r + b) · cos(x / r) − r, Z w górę.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { upiecz } from './kolizje21/pieczenie.mjs';
import { zapiszGzip, zlozCegly } from './kolizje21/plik.mjs';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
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

/** Okna pola: gniazda drobno, bo okręt mija ściany o kilkadziesiąt metrów, reszta stoczni w pięciu kawałkach. [x0, y0, z0, x1, y1, z1], oczko. */
export const OKNA = Object.freeze([['gniazda', [-7800, 3930, -600, -5780, 6640, 440], 9], ...[-13100, -9200, -5780, -2300, 1200, 4500, 9720].slice(0, -1).map((x, i, t) => [`pole-${i}`, [x, 1880, -1560, [...t.slice(1), 9720][i], 12600, 2260], 26])].map(Object.freeze));

function zderzenia() {
  const Z = czytajNpz(path.join(DANE, 'siatki.npz')), P = Z.P0.dane, n = P.length / 9, lista = []; console.log('trójkątów', n);
  for (const [nazwa, okno, oczko] of OKNA) {
    const t0 = Date.now(), zapas = 900, w = []; for (let t = 0; t < n; t++) { let a = Infinity, b = -Infinity; for (let v = 0; v < 9; v += 3) { a = Math.min(a, P[9 * t + v]); b = Math.max(b, P[9 * t + v]); } if (b > okno[0] - zapas && a < okno[3] + zapas) w.push(t); }
    // rogi zespawane co do centymetra: drobiazgi rozpoznaje się po kawałkach, a trójkąty z Blendera przychodzą osobno
    const spis = new Map(), pos = [], idx = new Uint32Array(3 * w.length); w.forEach((t, i) => { for (let v = 0; v < 3; v++) { const x = P[9 * t + 3 * v], y = P[9 * t + 3 * v + 1], z = P[9 * t + 3 * v + 2], k = `${Math.round(x * 50)},${Math.round(y * 50)},${Math.round(z * 50)}`; let q = spis.get(k); if (q === undefined) { q = pos.length / 3; pos.push(x, y, z); spis.set(k, q); } idx[3 * i + v] = q; } });
    const pole = upiecz({ pos: Float64Array.from(pos), idx, oczko, drobne: oczko < 12 ? 7 : 24, pudlo: okno }); lista.push({ nazwa, pole }); console.log(nazwa, w.length, 'trójkątów,', pole.bloki.join(' × '), 'bloków, cegły', (pole.cegly.length / 1e6).toFixed(1), 'MB,', ((Date.now() - t0) / 1000).toFixed(0), 's', JSON.stringify(pole.raport));
  }
  const { bajty, worek } = zlozCegly(lista, { co: 'stocznia wojskowa' }), g = zapiszGzip(BRYLY, bajty); console.log('zapisano', path.relative(REPO, BRYLY), (g / 1e6).toFixed(2), 'MB, w pamięci', (worek / 1e6).toFixed(1), 'MB');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const co = process.argv[2]; if (co === 'zderzenia') zderzenia(); else if (co === 'model') (await import('./stocznia-w-gry/model.mjs')).model(); else { console.log('zderzenia | model'); process.exit(1); }
}
