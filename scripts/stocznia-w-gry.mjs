#!/usr/bin/env node
// STOCZNIA WOJSKOWA W GRZE: z danych Blendera (`scripts/blender/stocznia_wojskowa/gra.py`) robi dwa pliki gry.
//   node scripts/stocznia-w-gry.mjs zderzenia      → assets/terra-nova/bryly21/stocznia21.bin (pole ścian; potrzebuje etap=siatki, ok. 2 min, jeden wątek)
//   node scripts/stocznia-w-gry.mjs model          → assets/terra-nova/stocznia-w/stocznia.bin (obraz: poziomy, światło w wierzchołkach, mapa cienia; potrzebuje etap=wypiek)
// Osie w obu: metry od początku stoczni (`STOCZNIA_W.s`), zgięte po obręczy: X = (r + b) · sin(x / r), Y = (r + b) · cos(x / r) − r, Z w górę.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { upiecz } from './kolizje21/pieczenie.mjs';
import { zapiszGzip, zlozCegly } from './kolizje21/plik.mjs';
import { BRYLY, DANE, REPO, czytajNpz } from './stocznia-w-gry/wspolne.mjs';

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
