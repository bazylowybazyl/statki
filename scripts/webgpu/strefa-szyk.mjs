// SERIE KLATEK RUCHU OKRĘTÓW FLOT NA MAPIE STREFY (reguła `strefa-obraz` § „Ruch okrętów flot”): strona robocza
// `strefa-szyk-strona.html` — sam obraz strefy (`ZoneImage`, ten sam moduł co gra) z postem jak gra, jedna flota prowadzona
// scenariuszem (spotkanie — dwie floty i Atlas, z postojem zegara strefy jak w rozmowie). Ruchu nie ocenisz z
// jednego zrzutu: każda seria to kadry co `every` s (kamera za flotą albo stoi w miejscu hamowania), na końcu
// zestawienie kadrów (`strefa-szyk-zestaw.py`: wycinek wokół floty, podpis czasu). `--stary 1` —
// to samo z `?szyk=stary` (dawny sztywny szyk) do porównania; `--koszt 1` — CPU `update` i GPU klatki obrazu przy całym
// sektorze w ruchu (cała mapa i zoom lotu), nowy i stary szyk.
// STRAŻNIK GRY: przed startem i przed każdą serią — działająca gra użytkownika (`STRAZ_GRY`) przerywa przebieg (kod 4);
// CISZA MASZYNY: czeka, aż przez `--cisza` s nie działa cudzy harness.
//
//   HULLFALL_HARNESS_TAKT=1 node scripts/webgpu/strefa-szyk.mjs [--out .tmp/raport/szyk] [--rozmiar 1280x720]
//        [--serie zakret-patrol-190,…] [--stary 1] [--koszt 1] [--port 5533] [--cisza 120] [--ciszaMaks 2400]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFile, execFileSync } from 'node:child_process';
import { parseArgs, startVite, startChrome, waitFor, evaluate, screenshotPng, repo } from './wspolne.mjs';

const STRAZ_GRY = /forzahorizon|League of Legends\.exe|rs2client/i;
function graDziala() {
  try { return STRAZ_GRY.test(execFileSync('tasklist', [], { windowsHide: true, timeout: 20000, maxBuffer: 16 << 20 }).toString()); } catch { return false; }
}
if (graDziala()) { console.log('gra użytkownika działa — przebieg nie rusza'); process.exit(4); }

const args = parseArgs();
const [W, H] = String(args.rozmiar || '1280x720').split('x').map(Number);
const out = resolve(repo, args.out || '.tmp/raport/szyk');
mkdirSync(out, { recursive: true });

const CISZA = Number(args.cisza ?? 120);
const CISZA_MAKS = Number(args.ciszaMaks ?? 2400);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function obceProcesy() {
  const cmd = `Get-CimInstance Win32_Process -Filter "Name='node.exe' OR Name='chrome.exe' OR Name='electron.exe'" | ForEach-Object { "$($_.ProcessId)|$($_.ParentProcessId)|$($_.Name)|$($_.CommandLine)" }`;
  return new Promise((ok) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { maxBuffer: 64 << 20, windowsHide: true, timeout: 30000 }, (err, stdout) => {
    const all = [];
    const parent = new Map();
    for (const line of String(stdout || '').split(/\r?\n/)) {
      const p = line.split('|');
      if (p.length < 4) continue;
      const pid = Number(p[0]);
      parent.set(pid, Number(p[1]));
      all.push({ pid, name: p[2].toLowerCase(), c: p.slice(3).join('|') });
    }
    const mine = (pid) => { for (let i = 0; i < 4 && pid; i++) { if (pid === process.pid) return true; pid = parent.get(pid); } return false; };
    ok(all.filter(({ pid, name, c }) => c && !mine(pid) && (name === 'node.exe' ? /scripts[\\/][^"'\s]*\.mjs/i.test(c) : /--remote-debugging-port=\d+/.test(c))));
  }));
}
if (CISZA > 0) {
  const t0 = Date.now();
  let quietFrom = Date.now();
  for (;;) {
    if (graDziala()) { console.log('gra użytkownika działa — przebieg nie rusza'); process.exit(4); }
    const obce = await obceProcesy();
    if (obce.length) {
      if (Date.now() - t0 > CISZA_MAKS * 1000) { console.log('maszyna zajęta przez inne harnessy — koniec bez przebiegu'); process.exit(3); }
      await sleep(15000);
      quietFrom = Date.now();
      continue;
    }
    if (Date.now() - quietFrom >= CISZA * 1000) break;
    await sleep(5000);
  }
  console.log(`cisza: czekano ${Math.round((Date.now() - t0) / 1000)} s`);
}

/** Serie: nazwa → { kind, scenario, zoom, every [s], follow }. */
const SERIE = {
  'zakret-patrol-190': { kind: 'patrol', scenario: 'zakret', zoom: 190, every: 0.75 },
  'zakret-patrol-760': { kind: 'patrol', scenario: 'zakret', zoom: 760, every: 0.75 },
  'ruszanie-patrol-190': { kind: 'patrol', scenario: 'ruszanie', zoom: 190, every: 0.5, follow: false },
  'ruszanie-patrol-760': { kind: 'patrol', scenario: 'ruszanie', zoom: 760, every: 0.5 },
  'hamowanie-patrol-190': { kind: 'patrol', scenario: 'hamowanie', zoom: 190, every: 0.75, follow: false },
  'hamowanie-konwoj-760': { kind: 'trade', scenario: 'hamowanie', zoom: 760, every: 0.75, follow: false },
  'zakret-konwoj-190': { kind: 'trade', scenario: 'zakret', zoom: 190, every: 1 },
  'zakret-piraci-190': { kind: 'pirate', scenario: 'zakret', zoom: 190, every: 0.6 },
  'postoj-piraci-760': { kind: 'pirate', scenario: 'postoj', zoom: 760, every: 2 },
  'postoj-patrol-190': { kind: 'patrol', scenario: 'postoj', zoom: 190, every: 2 },
  // spotkanie: banda i konwój naprzeciw, Atlas obok; od 9 do 12 s czas strefy stoi (rozmowa)
  'spotkanie-190': { kind: 'pirate', scenario: 'spotkanie', zoom: 190, every: 1, follow: false },
  'spotkanie-500': { kind: 'pirate', scenario: 'spotkanie', zoom: 500, every: 1, follow: false }
};
const names = args.serie ? String(args.serie).split(',') : Object.keys(SERIE);
const warianty = args.stary === '1' ? ['nowy', 'stary'] : ['nowy'];

const { server, base } = await startVite(Number(args.port || 5533));
const chrome = await startChrome({ width: W, height: H, takt: true });
const { cdp, logs } = chrome;
const ev = (e) => evaluate(cdp, e, 120000);
let failed = false;
const raport = { args, rozmiar: [W, H], serie: {}, koszt: {} };

try {
  for (const wariant of warianty) {
    if (graDziala()) throw Object.assign(new Error('gra użytkownika ruszyła — przebieg przerwany'), { gra: true });
    await cdp.send('Page.navigate', { url: `${base}/scripts/webgpu/strefa-szyk-strona.html?szyk=${wariant}` });
    if (!await waitFor(cdp, '!!(window.__szyk && (window.__szyk.ready || window.__szyk.error))', 180000, 300)) throw new Error('strona nie wstała');
    const err = await ev('window.__szyk.error');
    if (err) throw new Error(err);
    for (const name of names) {
      const S = SERIE[name];
      if (!S) throw new Error(`nieznana seria ${name}`);
      if (graDziala()) throw Object.assign(new Error('gra użytkownika ruszyła — przebieg przerwany'), { gra: true });
      const info = await ev(`window.__szyk.begin(${JSON.stringify({ kind: S.kind, scenario: S.scenario, zoom: S.zoom, follow: S.follow !== false })})`);
      const dir = join(out, `${wariant}-${name}`);
      mkdirSync(dir, { recursive: true });
      const kadry = [];
      for (let t = 0, k = 0; t <= info.T + 1e-6; t += S.every, k++) {
        if (k > 0) await ev(`window.__szyk.advance(${S.every})`);
        await ev('window.__szyk.draw()');
        const f = join(dir, `${String(k).padStart(2, '0')}-t${t.toFixed(2)}.png`);
        await screenshotPng(cdp, f);
        kadry.push(f);
      }
      raport.serie[`${wariant}-${name}`] = { ...S, ...info, kadry: kadry.length };
      console.log(`${wariant} ${name}: ${kadry.length} kadrów, okręty ${info.ships ?? '—'}`);
    }
    if (args.koszt === '1') {
      const B = await ev('window.__szyk.cost({ frames: 40 })');
      const L = await ev('window.__szyk.cost({ zoom: 190, frames: 40 })');
      raport.koszt[wariant] = { mapa: B, lot: L };
      console.log(`${wariant} koszt: mapa CPU ${B.cpuMs?.toFixed(3)} ms GPU ${B.gpuMs?.toFixed(3)} ms; lot CPU ${L.cpuMs?.toFixed(3)} ms GPU ${L.gpuMs?.toFixed(3)} ms`);
    }
  }
  const bad = logs.filter((l) => /^\[(error|exception)\]/.test(l) || /warning.*(wgsl|shader|pipeline)/i.test(l));
  raport.logs = logs.slice(-120);
  raport.bledy = bad;
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 2));
  if (bad.length) { failed = true; console.log('BŁĘDY KONSOLI:\n' + bad.slice(0, 12).join('\n')); }
  console.log('katalog', out);
} catch (e) {
  failed = true;
  if (e && e.gra) process.exitCode = 4;
  console.log('BŁĄD', e?.stack || e);
  console.log(logs.slice(-15).join('\n'));
} finally {
  await chrome.close();
  await server.close();
}
process.exit(process.exitCode === 4 ? 4 : failed ? 1 : 0);
