// Dane wykresu profilu toru: grunt pod szyną, woda, wysokość osi, tunele i mosty. `node scripts/ring-teren/profil-dane.mjs && python scripts/ring-teren/profil-wykres.py`
import { mkdirSync, writeFileSync } from 'node:fs';
import '../../tests/helpers/ladRingu.mjs';
import { mapaLadu, KROK_H, ZERO_H } from '../../src/game/ringSzeroki/mapa.js';
import { PROFIL } from '../../src/game/tor21/profilGlownego.js';
import { OBWOD_TORU as O, wysokoscToru } from '../../src/game/tor21/profilToru.js';
import { MIASTA_RINGU } from '../../src/game/ringSzeroki/miasta.js';
const m = mapaLadu(), n = 8448, km = [], grunt = [], woda = [], tor = [], r = Math.round(75000 / (O / m.nx));
for (let i = 0; i < n; i++) { const s = i * O / n, x = Math.round(s / (O / m.nx)) % m.nx; km.push(s / 1000); const h = m.h[r * m.nx + x] * KROK_H + ZERO_H, w = m.bajt[r * m.nx + x] & 15; grunt.push(h); woda.push(w && m.poziomy[w] > h ? m.poziomy[w] : null); tor.push(wysokoscToru(s)); }
mkdirSync('.tmp/teren-ringu/uklad', { recursive: true });
writeFileSync('.tmp/teren-ringu/uklad/profil.json', JSON.stringify({ km, grunt, woda, tor, tunele: PROFIL.tunele, mosty: PROFIL.mosty, miasta: MIASTA_RINGU }));
