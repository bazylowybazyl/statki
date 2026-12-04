#!/usr/bin/env node
// Pełny zestaw testów gry — jeden naraz na całym komputerze, z limitem równoległości.
//
// Użycie (z folderu gry albo worktree):
//   node scripts/pelne-testy.mjs                          — czeka na swoją kolej, potem cały zestaw
//   node scripts/pelne-testy.mjs --test-reporter=spec     — opcje `node --test` przechodzą dalej
//   node scripts/pelne-testy.mjs --tylko-sprawdz          — tylko mówi, czy chodzi cudzy pełny zestaw (kod 2 = zajęte)
//   node scripts/pelne-testy.mjs --czekaj-max=60          — najdłużej tyle minut czekania (domyślnie 120), potem kod 3
//   node scripts/pelne-testy.mjs --dlugie                 — razem z testami długimi (opcja DLUGI, tests/helpers/dlugie.mjs)
//   node scripts/pelne-testy.mjs --sucho                  — tylko wypisuje, co by uruchomił (bez czekania i blokady)
//   node C:/Users/Szymon/Documents/GitHub/statki/scripts/pelne-testy.mjs  — z folderu worktree, którego gałąź nie ma
//                                                           jeszcze tego skryptu (testy liczy z bieżącego folderu)
//
// Gałąź bez opcji DLUGI (brak tests/helpers/dlugie.mjs, czyli bez oznaczeń długich testów) dostaje zestaw
// BEZ plików huty (tests/huta*.test.mjs) — inaczej ich długie symulacje wracają do każdego przebiegu.
//
// Dlaczego: kilka sesji naraz puszczało `node --test "tests/*.test.mjs"` z pełną równoległością
// (kilkadziesiąt procesów node) obok gier użytkownika — komputer stał na 100% CPU, a zestaw szedł godzinę.
// Skrypt czeka, aż na komputerze nie chodzi żaden inny pełny zestaw (z dowolnego worktree, także
// puszczony gołym `node --test`), bierze blokadę w katalogu tymczasowym systemu i uruchamia
// `node --test --test-concurrency=4 "tests/*.test.mjs"` z priorytetem „poniżej normalnego”
// (pliki testów dziedziczą go po procesie zestawu). Kod wyjścia = kod zestawu.
// Wzorzec idzie do node jako napis — node sam rozwija glob (samo `tests/` na Node 22 nie działa).

import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROWNOLEGLOSC = 4;
const ODSTEP_MS = 20_000;
const BLOKADA = path.join(os.tmpdir(), 'hullfall-pelne-testy.lock');
const WZORZEC = 'tests/*.test.mjs';

let czekajMaxMin = 120;
let tylkoSprawdz = false;
let dlugie = false;
let sucho = false;
const dalej = [];
for (const a of process.argv.slice(2)) {
  if (a === '--tylko-sprawdz') tylkoSprawdz = true;
  else if (a === '--dlugie') dlugie = true;
  else if (a === '--sucho') sucho = true;
  else if (a.startsWith('--czekaj-max=')) {
    const n = Number(a.slice('--czekaj-max='.length));
    if (Number.isFinite(n) && n >= 0) czekajMaxMin = n;
  }
  else dalej.push(a);
}

if (!fs.existsSync('tests')) {
  console.error('Brak katalogu tests/ w bieżącym folderze — uruchom z folderu gry albo worktree.');
  process.exit(1);
}
// Gałąź bez opcji DLUGI: pliki huty wypadają w całości (lista plików zamiast wzorca; ~600 ścieżek mieści się
// w limicie wiersza poleceń Windows 32 767 znaków).
const maOpcjeDlugie = fs.existsSync(path.join('tests', 'helpers', 'dlugie.mjs'));
let cele = [WZORZEC];
let uwaga = '';
if (!maOpcjeDlugie && !dlugie) {
  cele = fs.readdirSync('tests').filter((f) => f.endsWith('.test.mjs') && !/^huta/i.test(f)).sort().map((f) => `tests/${f}`);
  uwaga = `Ta gałąź nie ma opcji DLUGI (tests/helpers/dlugie.mjs) — pliki huty (tests/huta*.test.mjs) pominięte w całości, plików: ${cele.length}.`;
}
if (sucho) {
  if (uwaga) console.log(uwaga);
  const env = dlugie ? 'HULLFALL_TESTY_DLUGIE=1 ' : '';
  const pokaz = cele.length > 3 ? [...cele.slice(0, 3), `… (${cele.length} plików)`] : cele;
  console.log(`Uruchomiłbym: ${env}node --test --test-concurrency=${ROWNOLEGLOSC} ${dalej.join(' ')} ${pokaz.join(' ')}`.replace(/\s+/g, ' '));
  process.exit(0);
}

/** Cudze pełne zestawy: procesy node z flagą `--test` i wzorcem całego katalogu testów. */
function jestPelnymZestawem(cmd) {
  return /(^|\s)--test(\s|$)/.test(cmd) && /tests[\\/]\*\.test\.mjs/.test(cmd);
}

function procesyNode() {
  if (process.platform === 'win32') {
    const ps = "@(Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Select-Object @{n='pid';e={$_.ProcessId}}, "
      + "@{n='start';e={$_.CreationDate.ToString('yyyy-MM-dd HH:mm')}}, @{n='cmd';e={[string]$_.CommandLine}}) | ConvertTo-Json -Compress";
    const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
      encoding: 'utf8', windowsHide: true, timeout: 180_000,
    }).trim();
    if (!out) return [];
    const lista = JSON.parse(out);
    return (Array.isArray(lista) ? lista : [lista]).map((p) => ({ pid: Number(p.pid), start: p.start, cmd: p.cmd ?? '' }));
  }
  const out = execFileSync('ps', ['-eo', 'pid=,lstart=,args='], { encoding: 'utf8' });
  return out.split('\n').filter(Boolean).map((l) => {
    const m = l.trim().match(/^(\d+)\s+(\S+\s+\S+\s+\S+\s+\S+\s+\S+)\s+(.*)$/);
    return m ? { pid: Number(m[1]), start: m[2], cmd: m[3] } : { pid: 0, start: '', cmd: '' };
  });
}

function cudzeZestawy() {
  return procesyNode().filter((p) => p.pid !== process.pid && jestPelnymZestawem(p.cmd));
}

function zyje(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

function czytajBlokade() {
  try { return JSON.parse(fs.readFileSync(BLOKADA, 'utf8')); } catch { return null; }
}

/** Bierze blokadę; martwą (proces nie żyje) zdejmuje. Zwraca null albo opis cudzej blokady. */
function wezBlokade() {
  for (let proba = 0; proba < 2; proba++) {
    try {
      fs.writeFileSync(BLOKADA, JSON.stringify({ pid: process.pid, cwd: process.cwd(), start: new Date().toISOString() }), { flag: 'wx' });
      return null;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      const info = czytajBlokade();
      if (info && zyje(info.pid)) return info;
      try { fs.unlinkSync(BLOKADA); } catch { /* ktoś zdjął pierwszy */ }
    }
  }
  return czytajBlokade() ?? { pid: '?', cwd: '?' };
}

function zdejmijBlokade() {
  const info = czytajBlokade();
  if (info && info.pid === process.pid) { try { fs.unlinkSync(BLOKADA); } catch { /* już nie ma */ } }
}

const spij = (ms) => new Promise((r) => setTimeout(r, ms));
const teraz = () => new Date().toTimeString().slice(0, 5);

if (tylkoSprawdz) {
  const inne = cudzeZestawy();
  const blok = czytajBlokade();
  if (inne.length === 0 && !(blok && zyje(blok.pid))) { console.log('Wolne: żaden pełny zestaw nie chodzi.'); process.exit(0); }
  for (const p of inne) console.log(`Chodzi pełny zestaw: pid ${p.pid}, od ${p.start}: ${p.cmd.slice(0, 160)}`);
  if (blok && zyje(blok.pid)) console.log(`Blokada: pid ${blok.pid}, folder ${blok.cwd}, od ${blok.start}`);
  process.exit(2);
}

const t0 = Date.now();
let ostatniKomunikat = '';
for (;;) {
  const cudzaBlokada = wezBlokade();
  const inne = cudzaBlokada ? [] : cudzeZestawy();
  if (!cudzaBlokada && inne.length === 0) break;
  if (!cudzaBlokada) zdejmijBlokade();
  const kto = cudzaBlokada
    ? `blokada pid ${cudzaBlokada.pid} (${cudzaBlokada.cwd})`
    : inne.map((p) => `pid ${p.pid} od ${p.start}`).join(', ');
  if (kto !== ostatniKomunikat) {
    console.log(`[${teraz()}] Czekam: chodzi inny pełny zestaw — ${kto}.`);
    ostatniKomunikat = kto;
  }
  if (Date.now() - t0 > czekajMaxMin * 60_000) {
    console.error(`Po ${czekajMaxMin} min dalej zajęte (${kto}). Nie uruchamiam; puść same testy swojego obszaru albo spróbuj później.`);
    process.exit(3);
  }
  await spij(ODSTEP_MS);
}

try { os.setPriority(0, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* bez uprawnień — zostaje normalny */ }
console.log(`[${teraz()}] Pełny zestaw: ${ROWNOLEGLOSC} pliki naraz, priorytet poniżej normalnego${dlugie ? ', z testami długimi' : ''}.`);
const env = dlugie ? { ...process.env, HULLFALL_TESTY_DLUGIE: '1' } : process.env;
if (uwaga) console.log(uwaga);
const dziecko = spawn(process.execPath, ['--test', `--test-concurrency=${ROWNOLEGLOSC}`, ...dalej, ...cele], { stdio: 'inherit', env });
const przerwij = () => { try { dziecko.kill(); } catch { /* już skończył */ } zdejmijBlokade(); process.exit(130); };
process.on('SIGINT', przerwij);
process.on('SIGTERM', przerwij);
dziecko.on('exit', (kod, sygnal) => { zdejmijBlokade(); process.exit(kod ?? (sygnal ? 1 : 0)); });
