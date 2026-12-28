// ILE PAMIĘCI KOMPUTERA BIERZE CAŁA GRA — suma procesów przeglądarki w kilku miejscach gry, z progiem (cel użytkownika: 7 GB).
//   node scripts/webgpu/pamiec-procesow.mjs [--sceny start,palma,tor,planeta,miasto] [--query "pamiecKarty=0"] [--prog 7] [--postoj 20] [--fps 60] [--out .tmp/pamiec-procesow]
// Liczby: „RAM” — zbiór roboczy (pamięć wspólna strony i procesu karty liczona w obu, tak jak dodaje Menedżer zadań w szczegółach), „własna” — ta sama
// pamięć bez stron wspólnych (kolumna „Pamięć” Menedżera zadań), „prywatna” — obiecana przez system, w procesie karty razem z pamięcią karty.
// „wspólna” to bufory przesyłowe Chrome: rosną do największej liczby bajtów w drodze naraz i nigdy nie maleją (src/3d/pamiecKarty.js).
// Kod wyjścia 1: scena ponad progiem, błąd strony albo pipeline zbudowany w klatce. Skąd pamięć się bierze, mówi pamiec-gry.mjs.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { osieGlobu } from '../../src/game/planeta21/uklad.js';

/** Cel użytkownika z 2026-12-25: „Gra powinna zabierać 7gb maks”. Pilnuje go też gra-zrzuty.mjs. */
export const PROG_RAM_MB = 7 * 1024;
const MB = 1048576, mb = (n) => Math.round(n / MB);
const argumenty = (kod) => ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from('$ProgressPreference="SilentlyContinue";' + kod, 'utf16le').toString('base64')];
const powershell = (kod) => spawnSync('powershell', argumenty(kod), { encoding: 'utf8', maxBuffer: 64 * MB, windowsHide: true }).stdout || '';

// Suma zajętych stron wspólnych (sekcje plikowe i pamięć dzielona) procesu: tylko VirtualQueryEx pokazuje ją osobno.
const SEKCJE = `Add-Type -TypeDefinition @'
using System;using System.Runtime.InteropServices;public class Sekcje{[StructLayout(LayoutKind.Sequential)]public struct M{public IntPtr B,A;public uint AP,x;public IntPtr R;public uint S,P,T,y;}
[DllImport("kernel32")]static extern IntPtr OpenProcess(uint a,bool b,int p);[DllImport("kernel32")]static extern IntPtr VirtualQueryEx(IntPtr h,IntPtr a,out M m,IntPtr l);[DllImport("kernel32")]static extern bool CloseHandle(IntPtr h);
public static long Licz(int pid){IntPtr h=OpenProcess(0x1000,false,pid);if(h==IntPtr.Zero)h=OpenProcess(0x400,false,pid);if(h==IntPtr.Zero)return 0;long a=0,s=0;M m;
while(VirtualQueryEx(h,new IntPtr(a),out m,new IntPtr(48))!=IntPtr.Zero){long r=(long)m.R;if(r<=0)break;if(m.S==0x1000&&m.T==0x40000)s+=r;long n=(long)m.B+r;if(n<=a)break;a=n;}CloseHandle(h);return s;}}
'@
`;
/** Wszystkie procesy Chrome uruchomionego przez ten proces node: { ram, wlasna, prywatna, wolnyRam, procesy: { karta, strona, reszta } } w MB. */
export function pamiecPrzegladarki(pid = process.pid) {
  const w = powershell(`${SEKCJE}$p=@(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'"); $g=@($p|?{$_.ParentProcessId -eq ${pid}}); $w=@{}; Get-CimInstance Win32_PerfRawData_PerfProc_Process -Filter "Name LIKE 'chrome%'"|%{$w[[int]$_.IDProcess]=$_.WorkingSetPrivate}
$g+@($p|?{$_.ParentProcessId -in $g.ProcessId})|%{ $t=if($_.CommandLine -match '--type=([a-z-]+)'){$matches[1]}else{'glowny'}; $s=if($t -in 'gpu-process','renderer'){[Sekcje]::Licz($_.ProcessId)}else{0}; "$t|$($_.WorkingSetSize)|$($w[[int]$_.ProcessId])|$($_.PrivatePageCount)|$s" }
"wolne|$((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory)"`);
  const r = { ram: 0, wlasna: 0, prywatna: 0, wolnyRam: 0, procesy: {} }, ROLE = { 'gpu-process': 'karta', renderer: 'strona' };
  for (const l of w.split(/\r?\n/)) {
    const [t, a, b, c, s] = l.trim().split('|'); if (!a) continue;
    if (t === 'wolne') { r.wolnyRam = Math.round(+a / 1024); continue; }
    const q = r.procesy[ROLE[t] ?? 'reszta'] ??= { ram: 0, wlasna: 0, prywatna: 0, wspolna: 0 };
    q.ram += mb(+a); q.wlasna += mb(+b || 0); q.prywatna += mb(+c); q.wspolna += mb(+s);
    r.ram += mb(+a); r.wlasna += mb(+b || 0); r.prywatna += mb(+c);
  }
  return r;
}

/**
 * Pamięć po sprzątaniu. Strona oddaje śmieci z ładowania dopiero po kilkudziesięciu sekundach (25.12 port: 7,9 GB w 23. sekundzie, 5,1 GB po minucie),
 * więc wynik ponad progiem jest mierzony drugi raz i liczy się ten drugi. `zaraz` — pierwszy odczyt RAM.
 */
export async function pamiecUstalona({ prog = PROG_RAM_MB, czekajMs = 45000, czytaj = pamiecPrzegladarki, czekaj = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const p = czytaj(); if (p.ram <= prog) return { ...p, zaraz: p.ram };
  await czekaj(czekajMs); return { ...czytaj(), zaraz: p.ram };
}

/** Podgląd co ok. sekundę (ładowanie): największa suma RAM procesów, z podziałem i sekundą, w której padła. `stop()` oddaje wynik. */
export function podgladPamieci(pid = process.pid) {
  const t0 = Date.now(), w = { ram: 0, s: 0, karta: 0, strona: 0, prywatna: 0, najmniejWolnego: Infinity, probek: 0 };
  const p = spawn('powershell', argumenty(`$g=@(); while($true){ if(-not $g.Count){ $g=@(Get-CimInstance Win32_Process -Filter "ParentProcessId=${pid} AND Name='chrome.exe'"|%{$_.ProcessId}) }
$l=@(foreach($r in $g){ $r; Get-CimInstance Win32_Process -Filter "ParentProcessId=$r"|%{ "$($_.WorkingSetSize):$($_.PrivatePageCount):$(if($_.CommandLine -match '--type=(gpu-process|renderer)'){$matches[1]})" } }) -match ':'
"$($l -join ',')|$((Get-CimInstance Win32_OperatingSystem -Property FreePhysicalMemory).FreePhysicalMemory)"; Start-Sleep -Milliseconds 700 }`), { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
  createInterface({ input: p.stdout }).on('line', (l) => {
    const [pr, wolne] = l.trim().split('|'); if (!pr) return;
    const q = { ram: 0, karta: 0, strona: 0, prywatna: 0 };
    for (const x of pr.split(',')) { const [a, b, t] = x.split(':'); q.ram += +a; q.prywatna += +b; if (t) q[t === 'renderer' ? 'strona' : 'karta'] += +a; }
    w.probek++; w.najmniejWolnego = Math.min(w.najmniejWolnego, Math.round(+wolne / 1024));
    if (mb(q.ram) > w.ram) Object.assign(w, { ram: mb(q.ram), karta: mb(q.karta), strona: mb(q.strona), prywatna: mb(q.prywatna), s: Math.round((Date.now() - t0) / 1000) });
  });
  return { stop: () => { p.kill(); return w; } };
}

const pion = (() => { const m = new Float64Array(9); osieGlobu(195 * Math.PI / 180, 11.2 * Math.PI / 180, m); return Array.from(m.slice(6)); })();
/** Miejsca gry: kod strony (`h` — `window.__gra`), który stawia gracza i wraca, gdy scena stoi. */
export const SCENY = {
  start: 'return 1',
  palma: 'await h.miastoB.postaw(6000, -2160, 419); await h.runFrames(300); return h.stats().klatka.rysunki',
  // plac miasta wojskowego: domy dochodzą z workera, więc scena stoi, gdy przestaną przybywać
  miasto: `h.przelaczniki.ustaw('podejscieC', 'MIASTO_PLAC'); await h.runFrames(60); let ile = -1; for (let i = 0; i < 60; i++) { await h.runFrames(20); const k = h.ringSzeroki.miasto().kwartaly; if (k === ile) break; ile = k; } return h.ringSzeroki.miasto()`,
  tor: `await h.tor.start(); if (h.tor.trasa().sRozjazdu) await h.tor.kierunek('zjazd'); h.ustaw({ pauza: false }); await h.runFrames(30); h.ustaw({ klawisze: ['KeyW'] }); await h.runFrames(12); h.ustaw({ klawisze: [] });
    const t0 = performance.now(); let jechal = false; while (performance.now() - t0 < 100000) { await h.runFrames(10); const S = h.wnetrze.fiz.torStan; if (S?.trzyma) jechal = true; else if (jechal) break; } return { jechal, s: Math.round((performance.now() - t0) / 1000) }`,
  planeta: `const R = h.kule().find((k) => k.id === 'earth').R; await h.ustawGracza('earth', ${pion.map((v) => `${v} * (R - 610000)`).join(', ')}); await h.runFrames(300); return h.stats().klatka.rysunki`
};

/**
 * Skrypt strony: najwyżej `fps` klatek na sekundę. Pamięci to nie zmienia, a karta nie rysuje 240 klatek na sekundę i nie hałasuje (próby
 * chodzą też w nocy). Wszystkie wywołania jednej klatki ekranu idą razem albo wcale. Płynność mierz bez limitu albo z `cpuMs` i `gpuMs`.
 */
export const LIMIT_KLATEK = (fps) => `(() => {
  const raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window), id = new Map(); let ost = -1e9, nr = 0;
  window.requestAnimationFrame = (f) => { const n = ++nr, krok = (t) => { if (t !== ost && t - ost < ${1000 / fps - 2}) { id.set(n, raf(krok)); return; } ost = t; id.delete(n); f(t); }; id.set(n, raf(krok)); return n; };
  window.cancelAnimationFrame = (n) => { caf(id.get(n)); id.delete(n); };
})()`;

/** Jedno wczytanie gry i pomiar po kolei w podanych miejscach. `base` — adres serwera Vite. */
export async function mierz({ chrome, base, query = '', sceny = ['start'], postoj = 20, out, nazwa = 'gra', limitMs = 300000, fps = 60 }) {
  const { evaluate, waitFor, sleep, screenshotPng } = await import('./wspolne.mjs'), { cdp } = chrome, W = { nazwa, query, sceny: {} };
  const js = async (kod, t = 200000) => JSON.parse(await evaluate(cdp, `(async () => { const h = window.__gra; return JSON.stringify((await (async () => { ${kod} })()) ?? null); })()`, t));
  const t0 = Date.now(), podglad = podgladPamieci();
  if (fps) await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: LIMIT_KLATEK(fps) });
  await cdp.send('Page.navigate', { url: `${base}/gra.html${query ? '?' + query : ''}` });
  const wstala = await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', limitMs);
  if (wstala) await sleep(3000);
  W.szczytLadowania = podglad.stop(); console.log(`[${nazwa}] szczyt ładowania`, JSON.stringify(W.szczytLadowania));
  if (!wstala) throw new Error('gra nie wystartowała');
  const blad = await js('return h.error ? String(h.error) : null'); if (blad) throw new Error('gra: ' + blad);
  W.gotowaPoS = Math.round((Date.now() - t0) / 1000);
  for (const s of sceny) {
    const opis = await js(SCENY[s]); await sleep(postoj * 1000);
    const p = await pamiecUstalona(); W.sceny[s] = { ...p, opis };
    console.log(`[${nazwa}] ${s}: RAM ${p.ram} MB${p.zaraz > p.ram ? ` (45 s wcześniej ${p.zaraz})` : ''} (własna ${p.wlasna}, prywatna ${p.prywatna}), wolne ${p.wolnyRam} | ` + Object.entries(p.procesy).map(([k, q]) => `${k} RAM ${q.ram} własna ${q.wlasna} prywatna ${q.prywatna}${q.wspolna ? ` wspólna ${q.wspolna}` : ''}`).join(' | ') + ` ${JSON.stringify(opis)}`);
    if (out) { await js('h.ustaw({ pauza: true }); await h.runFrames(12); return 1'); await screenshotPng(cdp, join(out, `${nazwa}-${s}.png`)); await js('h.ustaw({ pauza: false }); return 1'); }
  }
  W.stan = await js(`const s = h.stats(), k = []; let p = performance.now(); for (let i = 0; i < 240; i++) { await h.runFrames(1); const q = performance.now(); k.push(q - p); p = q; } k.sort((a, b) => a - b);
    return { sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy, bledy: s.bledy.slice(0, 8), ladowanieMs: s.czasy.ladowanieMs, klatkaMs: [k[120], k[228], k[239]].map((x) => +x.toFixed(1)), gpuMs: s.klatka.gpuMs, wysylka: (await import('/src/3d/pamiecKarty.js')).stanPamieciKarty }`);
  console.log(`[${nazwa}] gotowa po ${W.gotowaPoS} s, stan`, JSON.stringify(W.stan));
  return W;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { startVite, startChrome, attachLogs, parseArgs, repo } = await import('./wspolne.mjs');
  const args = parseArgs(), out = join(repo, args.out || '.tmp/pamiec-procesow'), prog = args.prog ? Number(args.prog) * 1024 : PROG_RAM_MB; let kod = 0; mkdirSync(out, { recursive: true });
  const zle = (t) => { console.log('!! ' + t); kod = 1; };
  const { server, base } = await startVite(5850 + Math.floor(Math.random() * 40)), chrome = await startChrome({ width: 1920, height: 1080, takt: true }), logi = await attachLogs(chrome);
  const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } };
  setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, (Number(args.limit) || 900) * 1000).unref();
  try {
    const W = await mierz({ chrome, base, query: args.query, sceny: String(args.sceny || 'start,palma,tor,planeta').split(','), postoj: Number(args.postoj || 20), fps: Number(args.fps ?? 60), out });
    writeFileSync(join(out, 'raport.json'), JSON.stringify(W, null, 1));
    for (const [s, p] of Object.entries(W.sceny)) if (p.ram > prog) zle(`${s}: ${p.ram} MB, próg ${prog} MB`);
    if (W.stan.sync) zle('pipeline w klatce ' + JSON.stringify(W.stan.nazwy)); for (const b of [...W.stan.bledy, ...logi.errors().filter((l) => !/favicon/.test(l)).slice(0, 5)]) zle(String(b).slice(0, 400));
  } catch (e) { zle(String(e?.stack || e).slice(0, 1500)); }
  await zamknij(); console.log(kod ? 'BŁĄD' : 'OK', out); process.exit(kod);
}
