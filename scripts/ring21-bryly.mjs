#!/usr/bin/env node
// POLE BRYŁ KANAŁU I PORTÓW RINGU TERRA NOVY: `node scripts/ring21-bryly.mjs [--tylko zebro,brama] [--watki 4] [--bez-zapisu]`
//   → assets/terra-nova/bryly21/kanal21.bin (odczyt: `src/game/ringStocznia/bryly21/kanal21.js`)
// Uruchom po zmianie `orbita-21.glb`, `porty-c.glb`, modeli muru i wsporników (`wieze21/burta.json`, `wieze21.json`), klocków hali C (`megastacja.js`) albo profilu kadłuba. Test `tests/ring21Bryly.test.mjs` porównuje
// plik z modelami i podpowie, gdy jest nieaktualny. Umowa: docs/nowa-gra/KONTRAKT-kolizje-ringu.md. Jak powstaje jedno pole: `ring21-bryly/pole.mjs`.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { gunzipSync, gzipSync } from 'node:zlib';
import { DEKODER21 } from '../src/game/ringStocznia/bryly21/drzewo21.js';
import { polaczKawalki, wolneZgrubnie, wypieczKawalek } from './ring21-bryly/pole.mjs';

const wWielokacie = (w, y, z) => { let s = false; for (let i = 0, j = w.length - 1; i < w.length; j = i++) { const [a, b] = w[i], [c, d] = w[j]; if ((b > z) !== (d > z) && y < (c - a) * (z - b) / (d - b) + a) s = !s; } return s; };
const wBryle = (P) => (x, y, z) => P.bryly.some((w) => wWielokacie(w, y, z));
const luznosc = (L) => (L ? (x, y, z) => { for (const [x0, y0, z0, x1, y1, z1, m] of L) if (x > x0 && x < x1 && y > y0 && y < y1 && z > z0 && z < z1) return m; return 1; } : null);
function kawalek(P, i0, i1) {
  const [X, Y, Z] = P.od, [a, b, c] = P.komorka, dom = [X + i0 * a, Y, Z, X + i1 * a, Y + P.n[1] * b, Z + P.n[2] * c];
  return wypieczKawalek({ ...P, dom, n: [i1 - i0, P.n[1], P.n[2]], wBryle: wBryle(P), luzno: luznosc(P.luzno) });
}

if (!isMainThread) {
  if (workerData?.bryly21) { let P = null; parentPort.on('message', (m) => { if (m.P) { P = m.P; return; } const t0 = performance.now(), w = kawalek(P, m.i0, m.i1); w.stat.s = (performance.now() - t0) / 1000; parentPort.postMessage({ nr: m.nr, w }, [w.narozniki.buffer, w.bity.buffer, w.kody.buffer]); }); }
}

async function glowny() {
  const { PRZEPISY } = await import('./ring21-bryly/przepisy.mjs'), { REPO } = await import('./ring21-bryly/siatki.mjs');
  const opcja = (n) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : null; }, tylko = opcja('tylko')?.split(','), W = Math.min(4, Number(opcja('watki') ?? 4)), KAT = join(REPO, '.tmp/kolizje/wypiek'), T0 = performance.now();
  mkdirSync(KAT, { recursive: true }); const kod = createHash('sha1').update(readFileSync(new URL('./ring21-bryly/pole.mjs', import.meta.url))).update(readFileSync(new URL('./ring21-bryly/bvh.mjs', import.meta.url))).update(DEKODER21).digest('hex');
  // Zadania wszystkich pól w jednej kolejce: duże pola dzielą się na kawałki wzdłuż lotu, gotowe czekają w `.tmp` pod odciskiem danych i kodu.
  const pola = [], zadania = [];
  for (const [nazwa, zrob] of PRZEPISY) {
    if (tylko && !tylko.includes(nazwa)) continue;
    const P = zloz(await zrob()), odcisk = odciskPrzepisu(P), klucz = createHash('sha1').update(kod + odcisk).digest('hex').slice(0, 12), p = { nazwa, P, odcisk: odcisk.slice(0, 12), plik: join(KAT, `${nazwa}-${klucz}.bin`), czesci: [], pole: null };
    pola.push(p); if (existsSync(p.plik)) { const b = gunzipSync(readFileSync(p.plik)), k = b.indexOf(10); p.pole = { naglowek: JSON.parse(b.subarray(0, k)), dane: b.subarray(k + 1) }; continue; }
    P.zgrubne = wolneZgrubnie({ ...P, wBryle: wBryle(P) }); P.zgrubneTla = P.tlo.length ? wolneZgrubnie({ ...P, wBryle: wBryle(P) }, false) : null;
    const kr = P.kawalek ?? P.n[0]; for (let i = 0; i < P.n[0]; i += kr) zadania.push({ p, nr: zadania.length, i0: i, i1: Math.min(P.n[0], i + kr), w: null }); p.zostalo = Math.ceil(P.n[0] / kr);
  }
  zadania.reverse(); let nast = 0, gotowe = 0;      // największe na początek
  const skoncz = ({ p }) => {
    const moje = zadania.filter((z) => z.p === p).sort((a, b) => a.i0 - b.i0), { od, komorka, n, glebokosc, lustro, pelne } = p.P;
    p.pole = polaczKawalki(p.nazwa, { od, komorka, n, glebokosc, lustro, pelne }, moje.map((z) => z.w)); writeFileSync(p.plik, gzipSync(Buffer.concat([Buffer.from(JSON.stringify(p.pole.naglowek) + '\n'), p.pole.dane]), { level: 6 }));
    const s = moje.reduce((a, z) => { for (const k in z.w.stat) a[k] = (a[k] ?? 0) + z.w.stat[k]; z.w = null; return a; }, {}); p.P.wlasne = p.P.tlo = p.P.zgrubne = p.P.zgrubneTla = null; console.log(`${p.nazwa}: trójkątów ${s.trojkatow}, cienkich ${s.cienkich}, próbek ${s.probek}, punktów ${s.wartosci}, ${s.s.toFixed(0)} s`);
  };
  await Promise.all(Array.from({ length: Math.min(W, zadania.length) }, () => new Promise((ok, zle) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { bryly21: true } }); let p = null, z = null;
    const dalej = () => { if (nast >= zadania.length) { w.terminate(); ok(); return; } z = zadania[nast++]; if (z.p !== p) { p = z.p; w.postMessage({ P: p.P }); } w.postMessage({ nr: z.nr, i0: z.i0, i1: z.i1 }); };
    w.on('message', (m) => { z.w = m.w; gotowe++; process.stderr.write(`  ${gotowe}/${zadania.length} ${z.p.nazwa} ${m.w.stat.s.toFixed(0)} s, razem ${((performance.now() - T0) / 60000).toFixed(1)} min\n`); if (!--z.p.zostalo) skoncz(z); dalej(); }); w.on('error', zle); dalej();
  })));
  for (const { nazwa, pole } of pola) console.log(`  ${nazwa.padEnd(14)} podziałów ${String(pole.naglowek.podzialy).padStart(7)}, spakowane ${(gzipSync(pole.dane, { level: 9 }).length / 1024).toFixed(0).padStart(5)} kB`);
  if (tylko || process.argv.includes('--bez-zapisu')) return;
  const plik = gzipSync(Buffer.concat([Buffer.from(JSON.stringify({ odciski: Object.fromEntries(pola.map((p) => [p.nazwa, p.odcisk])), pola: pola.map((p) => p.pole.naglowek) }) + '\n'), ...pola.map((p) => p.pole.dane)]), { level: 9 }); plik.fill(0, 4, 8);
  const cel = join(REPO, 'assets/terra-nova/bryly21/kanal21.bin'); mkdirSync(join(cel, '..'), { recursive: true }); writeFileSync(cel, plik); console.log(`kanal21.bin: ${(plik.length / 1048576).toFixed(2)} MB, pól ${pola.length}`);
}

/** Przepis z wartościami domyślnymi, gotowy dla wątku. */
export function zloz(q) {
  const z = { x: 48, y0: 48, y1: 48, z0: 48, z1: 48, ...q.zapas };
  return { h: 8, tol: 5, gruba: 8, lustro: 0, pelne: 1, ...q, wlasne: q.wlasne.t, tlo: q.tlo?.t ?? new Float32Array(0), zapas: [z.x, z.y0, z.z0, z.x, z.y1, z.z1], sciany: q.sciany ?? ['z1'], ziarna: q.ziarna ?? [], luzno: q.luzno ?? null };
}
/** Skrót danych wejściowych: test porównuje go z zapisanym w pliku i mówi, czy pole jest aktualne. */
export function odciskPrzepisu({ wlasne, tlo, ...reszta }) {
  const bajty = (t) => new Uint8Array(t.buffer, t.byteOffset, t.byteLength); return createHash('sha1').update(bajty(wlasne)).update(bajty(tlo)).update(JSON.stringify(reszta)).digest('hex');
}

if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) await glowny();
