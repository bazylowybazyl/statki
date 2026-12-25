#!/usr/bin/env node
// EKSPORT MAŁYCH STATKÓW, krok 2 z 2: surowe kadłuby → `assets/terra-nova/lewa21/statek-*.glb` i wpisy `statki` oraz `lakiery` w `lewa21.json`.
// Krok 1: python scripts/blender/lewa21/statki/eksport.py
//   node scripts/blender/lewa21/statki/eksport.mjs            LEWA21_ZESTAW=<katalog> — próba obok gotowego zestawu
// Plik na statek (EXT_meshopt_compression, jak moduły pokładu), siatki `poziom0…2`: barwa RGB z zacienieniem, alfa = kod powierzchni, U = łuna wnętrz / 4.
//   LAKIER, kod 0,52: barwa = mix(lakier.a, lakier.b, R / G) · G — kolor daje gra z `lakiery[numer]`, bo ten sam kadłub stoi w dwunastu malowaniach.
//   statki: { <id>: { dl, szer, wys, poziomy: [{ plik, siatka, trojkaty, prostokat, nr }], dysze: [[x, y, z, promień]], swiatla: [[x, y, z, barwa]] } }
//   (dysze i światła pozycyjne są dla statków w ruchu; na modelu silniki są zgaszone).
// Moduły pokładu dopisuje osobno `scripts/lewa21-gry.mjs`: każdy skrypt czyta opis tuż przed zapisem i zostawia wpisy drugiego.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { czytajSurowe, gotowe, pudlo, spawaj, uporzadkuj, zapiszGlb } from '../../../tor21-gry.mjs';
import { przenies, wypiek } from '../../../dworzec21-gry.mjs';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..'), SUROWE = path.join(KORZEN, '.tmp/lewa21/statki-surowe'), ZESTAW = path.resolve(KORZEN, process.env.LEWA21_ZESTAW ?? 'assets/terra-nova/lewa21');
const SWIECI = .55, r2 = (v) => Math.round(v * 100) / 100;

/** Zacienienie do barwy, łuna do U. Lakier traci jasność w obu składowych naraz, więc stosunek R / G (wybór barwy) zostaje. */
function naloz(w, { ao, luna }) {
  const kol = w.kol.slice(), uv = new Float32Array(w.n * 2);
  for (let i = 0; i < w.n; i++) { const a = Math.min(1, ao[i] * 1.06), m = kol[i * 4 + 3] > SWIECI ? 1 : .22 + .78 * a * a * (1.6 - .6 * a); for (let k = 0; k < 3; k++) kol[i * 4 + k] = Math.round(kol[i * 4 + k] * m * 512) / 512; uv[i * 2] = Math.round(Math.min(1, luna[i] / 4) * 512) / 512; }
  return { ...w, kol, uv };
}
/** Statek i łoże pod nim: spód jest w cieniu także w wypieku. */
function zLozem(w, L) {
  const p = Float32Array.from([...w.p, -L, -L, -.6, L, -L, -.6, L, L, -.6, -L, -L, -.6, L, L, -.6, -L, L, -.6]), nor = Float32Array.from([...w.nor, ...Array(6).fill([0, 0, 1]).flat()]), kol = Float32Array.from([...w.kol, ...Array(6).fill([.2, .2, .2, 0]).flat()]);
  return { n: w.n + 6, p, nor, kol };
}

await gotowe(); fs.mkdirSync(ZESTAW, { recursive: true }); const statki = {};
for (const id of fs.readdirSync(SUROWE).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort((a, b) => a.split('-')[1] - b.split('-')[1])) {
  const { opis, warstwy: W } = czytajSurowe(id, SUROWE), siatki = {}, plik = `${id}.glb`, zas = Math.max(6, opis.dl * .11), z0 = wypiek(W.poziom0, zLozem(W.poziom0, opis.dl), zas);
  const poziomy = [0, 1, 2].map((nr) => { const w = W['poziom' + nr], g = uporzadkuj(spawaj(naloz(w, nr ? przenies(w, W.poziom0, z0, zas / (nr === 1 ? 3 : 1.5)) : z0))), siatka = 'poziom' + nr; siatki[siatka] = g; return { plik, siatka, trojkaty: g.idx.length / 3, prostokat: pudlo(g).map(r2), nr }; });
  const p = poziomy[0].prostokat, glb = zapiszGlb(siatki); fs.writeFileSync(path.join(ZESTAW, plik), glb);
  statki[id] = { dl: r2(p[3] - p[0]), szer: r2(p[4] - p[1]), wys: r2(p[5]), poziomy, dysze: opis.dysze, swiatla: opis.swiatla }; console.log(`${id.padEnd(11)} ${poziomy.map((q) => q.trojkaty).join(' / ')}   ${statki[id].dl} × ${statki[id].szer} × ${statki[id].wys} m, ${(glb.length / 1024).toFixed(0)} KB`);
}
const plikOpisu = path.join(ZESTAW, 'lewa21.json'), stary = fs.existsSync(plikOpisu) ? JSON.parse(fs.readFileSync(plikOpisu, 'utf8')) : { wersja: 1, moduly: {} }, tmp = `${plikOpisu}.${process.pid}`;
fs.writeFileSync(tmp, JSON.stringify({ ...stary, statki: { ...stary.statki, ...statki }, lakiery: JSON.parse(fs.readFileSync(path.join(SUROWE, 'lakiery.lista'), 'utf8')) }) + '\n'); fs.renameSync(tmp, plikOpisu);
