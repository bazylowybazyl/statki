#!/usr/bin/env node
// Testy do ZMIENIONYCH plików zamiast pełnego zestawu: wybiera z grafu importów testy, które naprawdę dotykają podanych
// plików, i uruchamia tylko je (prośba użytkownika 2026-12-28: „jak ograniczyć ilość testów”).
//
//   node scripts/testy-dla.mjs src/3d/core3d.js src/gra/start.js   — testy tych plików
//   node scripts/testy-dla.mjs src/3d/warp                         — cały folder
//   … --lista       tylko wypisuje pliki testów
//   … --dalej       także testy, które sięgają pliku przez dłuższy łańcuch importów (domyślnie najwyżej jeden moduł pośredni)
//   … --dlugie      razem z testami długimi (opcja DLUGI, tests/helpers/dlugie.mjs) — gdy pracujesz nad obszarem, który pilnują
//
// Test dotyczy pliku, gdy: importuje go wprost albo przez jeden moduł, albo wymienia jego ścieżkę w tekście (strażnicy, które
// czytają kod). Kod wyjścia = kod testów; 0, gdy żaden test nie dotyczy plików.
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import os from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { importsOf, lex, rel, repo, resolveSpec } from './webgpu/grafGry.mjs';

const ROWNOLEGLOSC = 4;

/** Pliki kodu z listy ścieżek (folder = wszystkie jego pliki .js / .mjs), jako ścieżki od katalogu repo. */
export function rozwinPliki(sciezki, root = repo) {
  const w = new Set();
  const dodaj = (p) => {
    const st = statSync(p, { throwIfNoEntry: false });
    if (!st) throw new Error(`Nie ma takiego pliku: ${rel(p, root)}`);
    if (!st.isDirectory()) { w.add(rel(p, root)); return; }
    for (const n of readdirSync(p)) if (n !== 'node_modules') { const q = join(p, n); if (/\.m?js$/.test(n) || statSync(q).isDirectory()) dodaj(q); }
  };
  for (const s of sciezki) dodaj(resolve(root, s));
  return w;
}

/**
 * Testy dotyczące plików. Zwraca `{ blisko, dalej }` — nazwy od katalogu repo; `dalej` = tylko przez dłuższy łańcuch importów.
 * @param {Set<string>} pliki  @param {{ root?: string, testy?: string[] }} o
 */
export function testyDla(pliki, { root = repo, testy } = {}) {
  const lista = testy || readdirSync(join(root, 'tests')).filter((n) => n.endsWith('.test.mjs')).sort().map((n) => `tests/${n}`);
  const tekst = new Map(), importy = new Map();
  const czytaj = (p) => { if (!tekst.has(p)) { let t = null; try { t = readFileSync(join(root, p), 'utf8'); } catch { /* brak pliku */ } tekst.set(p, t); } return tekst.get(p); };
  const zaleznosci = (p) => {
    if (importy.has(p)) return importy.get(p);
    const w = [], t = /\.m?js$/.test(p) ? czytaj(p) : null;
    if (t !== null) {
      const { noCom } = lex(t);
      for (const i of importsOf(join(root, p), noCom, t)) {
        const c = resolveSpec(join(root, p), typeof i === 'string' ? i : i.spec, root);
        if (c) w.push(rel(c, root));
      }
    }
    importy.set(p, w);
    return w;
  };
  const blisko = [], dalej = [];
  for (const t of lista) {
    const odl = new Map([[t, 0]]), kolejka = [t];
    let naj = Infinity;
    for (let i = 0; i < kolejka.length && naj === Infinity; i++) {
      const d = odl.get(kolejka[i]) + 1;
      for (const z of zaleznosci(kolejka[i])) {
        // pomocniki testów nie liczą się jako krok — test zwykle bierze moduł przez nie
        const krok = z.startsWith('tests/') ? d - 1 : d;
        if (pliki.has(z)) { naj = Math.min(naj, krok); }
        if (!odl.has(z)) { odl.set(z, krok); kolejka.push(z); }
      }
    }
    if (naj > 2 && [...pliki].some((p) => czytaj(t)?.includes(p))) naj = 1;
    if (pliki.has(t)) naj = 0;
    if (naj <= 2) blisko.push(t); else if (naj < Infinity) dalej.push(t);
  }
  return { blisko, dalej };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = process.argv.slice(2), flagi = new Set(arg.filter((a) => a.startsWith('--'))), sciezki = arg.filter((a) => !a.startsWith('--'));
  if (!sciezki.length) { console.error('Podaj zmienione pliki, np. node scripts/testy-dla.mjs src/3d/core3d.js'); process.exit(1); }
  const { blisko, dalej } = testyDla(rozwinPliki(sciezki)), cele = flagi.has('--dalej') ? [...blisko, ...dalej] : blisko;
  console.log(`Testów do tych plików: ${blisko.length}${dalej.length ? `; dalszych, przez dłuższy łańcuch: ${dalej.length}${flagi.has('--dalej') ? ' (też idą)' : ' (pominięte, --dalej je dołącza)'}` : ''}.`);
  if (flagi.has('--lista') || !cele.length) { for (const t of cele) console.log(`  ${t}`); process.exit(0); }
  try { os.setPriority(0, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* zostaje normalny */ }
  const env = flagi.has('--dlugie') ? { ...process.env, HULLFALL_TESTY_DLUGIE: '1' } : process.env;
  spawn(process.execPath, ['--test', `--test-concurrency=${ROWNOLEGLOSC}`, ...cele], { stdio: 'inherit', env }).on('exit', (kod) => process.exit(kod ?? 1));
}
