// UKŁAD MIASTA WOJSKOWEGO DO PLIKU: obrysy, wieże, pirsy, drogi i kolej dla planu z góry i dla scen w Blenderze.
//   node scripts/miasto-wojskowe/uklad.mjs [katalog]      → <katalog>/miasto.json
import { mkdirSync, writeFileSync } from 'node:fs';
import '../../tests/helpers/ladRingu.mjs';
import { utworzLad } from '../../src/game/ringSzeroki/teren.js';
import { MIASTA_RINGU } from '../../src/game/ringSzeroki/miasta.js';
import { MODELE, zabudowaKwartalu } from '../../src/game/ringSzeroki/miastoKwartal.js';
import { ILE_JEDN } from '../../src/game/ringSzeroki/mapa.js';
import { PROBEK_TORU, zTabeliToru } from '../../src/game/tor21/profilToru.js';
import { DOL_Z, GORA_Z, OSIE, PASY, RODZAJE, miastoWojsko, wykopKolei } from '../../src/game/ringSzeroki/miastoWojsko.js';

const kat = process.argv[2] ?? '../../.tmp/miasto-wojskowe/dane'; mkdirSync(kat, { recursive: true });
const L = utworzLad({ ladRingu: { r: 6721000, kat: 1.0044487790733476, seed: 20261213 } }), S0 = MIASTA_RINGU[0].s * 1000, out = {};
export const grunt = (x, z) => { L.probka(L.przekroj(S0 + x), z + 150000, out); return out.h; };
const M = miastoWojsko({ grunt }), z2 = (p) => p.map(([a, b]) => [Math.round(a * 10) / 10, Math.round(b * 10) / 10]);
const osie = {}; for (const [n, f] of Object.entries(OSIE)) { const pion = !n.startsWith('doki') && !n.startsWith('ulica'); osie[n] = []; for (let i = 0; i <= 160; i++) { const t = pion ? GORA_Z + (DOL_Z - GORA_Z) * i / 160 : -62000 + 124000 * i / 160; osie[n].push(pion ? [Math.round(f(t)), Math.round(t)] : [Math.round(t), Math.round(f(t))]); } }
// Domy wszystkich kwartałów: kwartaly[i].domy = [od, ile] w `domy.bin` (model, x, z, wysokość, kat), kwartaly[i].zielen tak samo w `zielen.bin` (x, z, wysokość, promień).
const domy = [], zielen = []; let nd = 0, nz = 0;
for (const k of M.kwartaly) {
  if (k.wieza !== undefined) k.rWiezy = M.wieze[k.wieza].r; const q = zabudowaKwartalu(k), d = Float32Array.from(q.domy), g = Float32Array.from(q.zielen); for (let i = 3; i < d.length; i += 5) d[i] += k.baza; for (let i = 2; i < g.length; i += 4) g[i] += k.baza;
  k.domy = [nd, d.length / 5]; k.zielen = [nz, g.length / 4]; nd += d.length / 5; nz += g.length / 4; domy.push(Buffer.from(d.buffer)); zielen.push(Buffer.from(g.buffer)); k.stopnie = q.stopnie.map((s) => ({ p: z2(s.p), h0: s.h0, h1: s.h1 })); k.ulice = q.ulice;
}
writeFileSync(kat + '/domy.bin', Buffer.concat(domy)); writeFileSync(kat + '/zielen.bin', Buffer.concat(zielen));
const wykop = []; for (let x = 25000; x <= 75000; x += 1000) wykop.push([x, Math.round(wykopKolei(x))]);
const tor = [], bufT = new Float64Array(1); for (let x = -260000; x <= 260000; x += 1000) { let u = (S0 + x) / L.jednostka; u -= Math.floor(u / ILE_JEDN) * ILE_JEDN; bufT[0] = u / (ILE_JEDN / PROBEK_TORU); zTabeliToru(bufT, 0); tor.push([x, Math.round(bufT[0])]); }
writeFileSync(kat + '/miasto.json', JSON.stringify({ s0: S0, pasy: PASY, rodzaje: RODZAJE, modele: MODELE, osie, wykop, tor, bloki: M.bloki.map((b) => ({ id: b.id, p: z2(b.p) })), kwartaly: M.kwartaly.map((k) => ({ ...k, p: z2(k.p), c: z2([k.c])[0], baza: Math.round(k.baza) })), pirsy: M.pirsy.map((p) => ({ ...p, h: Math.round(grunt(p.x, p.z)) })), wieze: M.wieze.map((w) => ({ ...w, g: Math.round(grunt(w.x, w.z)) })), drogi: M.drogi, kolej: M.kolej }));
console.log('kwartały', M.kwartaly.length, 'pirsy', M.pirsy.length, 'wieże', M.wieze.length, 'domy', nd, 'zieleń', nz);
