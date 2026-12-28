// UKŁAD MIASTA WOJSKOWEGO DO PLIKU: obrysy, wieże, pirsy, drogi i kolej dla planu z góry i dla scen w Blenderze.
//   node scripts/miasto-wojskowe/uklad.mjs [katalog]      → <katalog>/miasto.json
import { mkdirSync, writeFileSync } from 'node:fs';
import '../../tests/helpers/ladRingu.mjs';
import { utworzLad } from '../../src/game/ringSzeroki/teren.js';
import { MIASTA_RINGU } from '../../src/game/ringSzeroki/miasta.js';
import { MODELE, zabudowaKwartalu } from '../../src/game/ringSzeroki/miastoKwartal.js';
import { ILE_JEDN } from '../../src/game/ringSzeroki/mapa.js';
import { PROBEK_TORU, zTabeliToru } from '../../src/game/tor21/profilToru.js';
import { DOL_Z, GORA_Z, OSIE, PASY, RODZAJE, PORTAL_X, miastoWojsko } from '../../src/game/ringSzeroki/miastoWojsko.js';

const kat = process.argv[2] ?? '../../.tmp/miasto-wojskowe/dane'; mkdirSync(kat, { recursive: true });
const L = utworzLad({ ladRingu: { r: 6721000, kat: 1.0044487790733476, seed: 20261213 } }), S0 = MIASTA_RINGU[0].s * 1000, out = {};
const probka = (x, z) => { L.probka(L.przekroj(S0 + x), z + 150000, out); return out.h; };
/** Teren gry bez dzisiejszego wykopu kolei: nad dłuższym tunelem (etap 2) grunt biegnie równo między brzegami. */
export const grunt = (x, z) => { const y = z + 75000, B = 7800; if (Math.abs(y) >= B || Math.abs(x) > 130000) return probka(x, z); const t = (y + B) / (2 * B); return probka(x, -75000 - B) * (1 - t) + probka(x, -75000 + B) * t; };
const M = miastoWojsko({ grunt }), z2 = (p) => p.map(([a, b]) => [Math.round(a * 10) / 10, Math.round(b * 10) / 10]);
const osie = {}; for (const [n, f] of Object.entries(OSIE)) { const pion = !n.startsWith('doki') && !n.startsWith('ulica'); osie[n] = []; for (let i = 0; i <= 160; i++) { const t = pion ? GORA_Z + (DOL_Z - GORA_Z) * i / 160 : -62000 + 124000 * i / 160; osie[n].push(pion ? [Math.round(f(t)), Math.round(t)] : [Math.round(t), Math.round(f(t))]); } }
// Domy wszystkich kwartałów: kwartaly[i].domy = [od, ile] w `domy.bin` (model, x, z, wysokość, kat), kwartaly[i].zielen tak samo w `zielen.bin` (x, z, wysokość, promień).
const domy = [], zielen = []; let nd = 0, nz = 0;
for (const k of M.kwartaly) {
  if (k.wieza !== undefined) k.rWiezy = M.wieze[k.wieza].r; const q = zabudowaKwartalu(k), d = Float32Array.from(q.domy), g = Float32Array.from(q.zielen); for (let i = 3; i < d.length; i += 5) d[i] += k.baza; for (let i = 2; i < g.length; i += 4) g[i] += k.baza;
  k.domy = [nd, d.length / 5]; k.zielen = [nz, g.length / 4]; nd += d.length / 5; nz += g.length / 4; domy.push(Buffer.from(d.buffer)); zielen.push(Buffer.from(g.buffer)); k.stopnie = q.stopnie.map((s) => ({ p: z2(s.p), h0: s.h0, h1: s.h1 })); k.ulice = q.ulice;
}
writeFileSync(kat + '/domy.bin', Buffer.concat(domy)); writeFileSync(kat + '/zielen.bin', Buffer.concat(zielen));
const tor = [], bufT = new Float64Array(1); for (let x = -260000; x <= 260000; x += 1000) { let u = (S0 + x) / L.jednostka; u -= Math.floor(u / ILE_JEDN) * ILE_JEDN; bufT[0] = u / (ILE_JEDN / PROBEK_TORU); zTabeliToru(bufT, 0); tor.push([x, Math.round(bufT[0])]); }
// Zjazd pod miasto rozsunięty tak, że portale stoją przy PORTAL_X zamiast 25 km (praca etapu 2 w profilu toru).
const dzis = new Map(tor), odsun = PORTAL_X - 25000; for (const q of tor) { const a = Math.max(0, Math.abs(q[0]) - odsun); q[1] = dzis.get(a) ?? 2000; }
writeFileSync(kat + '/miasto.json', JSON.stringify({ s0: S0, pasy: PASY, rodzaje: RODZAJE, modele: MODELE, osie, portal: PORTAL_X, tor, bloki: M.bloki.map((b) => ({ id: b.id, p: z2(b.p) })), kwartaly: M.kwartaly.map((k) => ({ ...k, p: z2(k.p), c: z2([k.c])[0], baza: Math.round(k.baza) })), pirsy: M.pirsy.map((p) => ({ ...p, h: Math.round(grunt(p.x, p.z)) })), wieze: M.wieze.map((w) => ({ ...w, g: Math.round(grunt(w.x, w.z)) })), drogi: M.drogi, kolej: M.kolej }));
console.log('kwartały', M.kwartaly.length, 'pirsy', M.pirsy.length, 'wieże', M.wieze.length, 'domy', nd, 'zieleń', nz);
