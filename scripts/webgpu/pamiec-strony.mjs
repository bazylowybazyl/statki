// PAMIĘĆ STRONY I DŁUGIE KLATKI NOWEJ GRY — ile strona trzyma, co jest na karcie, jak często V8 odśmieca i skąd biorą się skoki klatek.
//   node scripts/webgpu/pamiec-strony.mjs [--out .tmp/pamiec-strony] [--query "miastoRozrywki=dawne"] [--plan "stan;spis;gc 4"] [--sesja 1] [--limit 900] [--rozm 1920x1080]
// Bez `--query` gra startuje tak jak u gracza. Plan to polecenia po średniku; po nim `--sesja 1` czyta następne z <out>/polecenia.txt, po jednym w wierszu, do „koniec”:
//   stan                 sterta, tablice, zdekodowane obrazy, tekstury i bufory karty, prywatna pamięć procesów (po wymuszonym odśmieceniu)
//   spis [MB]            geometrie w scenie, które mają kopię na stronie: największe, z nazwą siatki; „karta” — kopia jest zbędna
//   gc s                 ile razy V8 odśmieca przez `s` sekund i ile to trwa (cel: 1–2 MajorGC na 3 s)
//   slad s | jazda [p]   ślad Chrome: najdłuższe odstępy klatek i co wtedy robiły wątki strony i karty. `jazda` — przejazd torem, ślad od przęsła `p` (900); gra musi stać na platformie (--query torRingu=wlaczony&podejscieC=TOR)
//   odjazd s             ślad pierwszych sekund przejazdu; następne `jazda` jedzie dalej, nie od nowa
//   profil s             najdroższe funkcje strony na klatkę (`petlaMs` mówi, jak bardzo komputer jest zajęty: ta sama pętla w każdym przebiegu)
//   kadry nazwa          sześć kadrów do porównania (`przeladuj`, `kadry po`, `przeladuj !kopie`, `kadry przed`)
//   migawka nazwa        migawka sterty do pliku (czyta ją scripts/webgpu/sterta-tablice.mjs)
//   zrzut nazwa | js kod | czekaj s | przeladuj [query]
// Kod wyjścia 1: błąd strony albo pipeline zbudowany w klatce.
import { createWriteStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { osieGlobu } from '../../src/game/planeta21/uklad.js';
import { SLAD, ZACZEPY, ZNAKI, dlugie, drukujDlugie, kompilacje, sladuj, wBiegu } from './sladKlatek.mjs';
process.env.HULLFALL_CHROME_MAX ||= '1';
const { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } = await import('./wspolne.mjs');

const args = parseArgs(), OUT = join(repo, args.out || '.tmp/pamiec-strony'), [W, H] = String(args.rozm || '1920x1080').split('x').map(Number), MB = 1e6;
mkdirSync(OUT, { recursive: true });

const chrome = await startChrome({ width: W, height: H, takt: true, extraArgs: ['--disable-features=BackForwardCache'] }), { cdp } = chrome, logi = await attachLogs(chrome);
let server = null, kod = 0; const zle = (t) => { console.log('!! ' + t); kod = 1; };
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server?.close(); } catch { /* */ } };
setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, (Number(args.limit) || 900) * 1000).unref();
const js = async (w, t = 180000) => JSON.parse(await evaluate(cdp, `(async () => { const h = window.__gra; return JSON.stringify((await (async () => { ${w} })()) ?? null); })()`, t));
await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: ZACZEPY });
const raport = { czas: new Date().toISOString(), query: args.query || '', wyniki: [] }, zapisz = (co, w) => { raport.wyniki.push([co, w]); writeFileSync(join(OUT, 'raport.json'), JSON.stringify(raport, null, 1)); return w; };

async function wczytaj(query) {
  if (server) { await cdp.send('Page.navigate', { url: 'about:blank' }); await server.close(); }
  // „@folder zapytanie”: ta sama próba na innym kodzie (pomiar „przed”), folder względem tego repo
  let base; const inny = /^@(\S+)\s*(.*)$/.exec(query || ''), port = 5890 + Math.floor(Math.random() * 40);
  if (inny) { query = inny[2]; const { createServer } = await import('vite'); server = await createServer({ root: join(repo, inny[1]), configFile: join(repo, inny[1], 'vite.config.js'), logLevel: 'error', server: { port, strictPort: false, hmr: false, watch: { ignored: ['**/*'] } } }); await server.listen(); base = `http://localhost:${server.httpServer.address().port}`; console.log('kod z', join(repo, inny[1])); }
  // „!kopie zapytanie”: ten sam kod, ale strona niczego nie oddaje (porównanie obrazu i pamięci). Podmiana w locie, pliki bez zmian.
  else if (query?.startsWith('!kopie')) {
    query = query.slice(6).trim(); const { createServer } = await import('vite'), zmiany = []; const zeruj = (kod, nazwa) => { const w = new RegExp(`(function ${nazwa}\\([^\\n]*\\) \\{)`); if (!w.test(kod)) throw new Error('!kopie: brak ' + nazwa); zmiany.push(nazwa); return kod.replace(w, '$1 return 0;'); };
    const plugin = { name: 'kopie-zostaja', enforce: 'pre', transform(kod, id) { if (/tsl\/kopiaCpu\.js/.test(id)) return ['zwolnijAtrybut', 'bezDanych', 'zwolnijCzesc', 'oddajKopieCpu'].reduce(zeruj, kod); if (/okrety-szkielet\/obraz\/glb\.js/.test(id)) return zeruj(kod, 'oddajPartie'); } };
    server = await createServer({ root: repo, plugins: [plugin], logLevel: 'error', server: { port, strictPort: false, hmr: false, watch: { ignored: ['**/*'] } } }); await server.listen(); base = `http://localhost:${server.httpServer.address().port}`; console.log('kopie zostają na stronie'); wczytaj.zmiany = zmiany;
  } else ({ server, base } = await startVite(port)); logi.clear?.(); const t0 = Date.now();
  await cdp.send('Page.navigate', { url: `${base}/gra.html${query ? '?' + query : ''}` });
  for (;;) {
    const s = await js('return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null').catch(() => null);
    if (s?.ready) break; if (s?.error) zle('strona: ' + s.error);
    if (s?.error || Date.now() - t0 > 300000) { await screenshotPng(cdp, join(OUT, 'nie-wstala.png')).catch(() => {}); throw new Error('strona nie wstała ' + logi.errors().slice(0, 5).join(' | ').slice(0, 1500)); }
    await sleep(500);
  }
  console.log(`gra gotowa po ${((Date.now() - t0) / 1000).toFixed(0)} s, ładowanie ${(await js('return h.stats().czasy.ladowanieMs'))} ms`);
}
/** Te same miejsca w dwóch wczytaniach: okręty z bliska, port ze światłem z góry i z boku, miasto rozrywki, gryz Ziemi. Świat stoi w chwili zrzutu. */
async function kadry(przed) {
  const D = Math.PI / 180, m = new Float64Array(9); osieGlobu(195 * D, 11.2 * D, m);
  const L = [
    ['okrety', `const F = h.wnetrze.F, p = h.wnetrze.fiz.gracz.model.bodies[0].pos; let i = 0; for (const k of ['supercapital-tn', 'supercapital-mars', 'hasta', 'jacht-tn', 'custos', 'pancernik-mars']) { await F.dodajOkret(k, { x: p.x + 90000 + 1500 * (i % 3), y: p.y - 90000 + 1100 * (i / 3 | 0), z: p.z, kurs: 0.4, vx: 0, vy: 0, vz: 0, dzialajacy: true }); i++; } h.kamera({ tryb: 'wolna', kat: 48, az: 25, przes: [91500, -89400, 0], zoom: innerHeight / 4200 }); await h.runFrames(90); return h.stats().okretyObraz?.map((q) => [q.nazwa, q.lod])`],
    ['okrety-daleko', `h.kamera({ zoom: innerHeight / 16000 }); await h.runFrames(60); return h.stats().okretyObraz?.map((q) => [q.nazwa, q.lod])`],
    ['port', `h.kamera({ tryb: 'zablokowana', przes: [0, 0, 0] }); await h.miastoB.postaw(0, -2160, 419); await h.runFrames(240); return h.stats().klatka.rysunki`],
    ['port-30', `h.przelaczniki.ustaw('swiatloSlonca', '30'); await h.runFrames(300); return h.przelaczniki.wartosc('swiatloSlonca')`],
    ['miasto', `h.przelaczniki.ustaw('swiatloSlonca', '49'); await h.miastoB.postaw(6000, -2160, 419); await h.runFrames(300); return h.stats().klatka.rysunki`],
    ['ziemia', `const R = h.kule().find((k) => k.id === 'earth').R; await h.ustawGracza('earth', ${Array.from(m.slice(6)).map((v) => `${v} * (R - 610000)`).join(', ')}); h.kamera({ tryb: 'wolna', kat: 40, az: 200, przes: [0, 0, 0], zoom: innerHeight / 260000 }); await h.runFrames(240); return h.planeta21.stan()?.wGryzie ?? null`]
  ];
  await js("document.body.classList.add('bez-hud'); return 1");
  for (const [n, kod] of L) { console.log('kadr', n, JSON.stringify(await js('h.ustaw({ pauza: false, klawisze: [] }); ' + kod).catch((e) => 'BŁĄD ' + String(e).slice(0, 300)))); await js('h.ustaw({ pauza: true }); await h.runFrames(12); return 1'); await screenshotPng(cdp, join(OUT, przed + '-' + n + '.png')); }
  await js("h.ustaw({ pauza: false }); return 1"); const b = await js('const s = h.stats(); return { bledy: s.bledy, sync: s.pipelineSync, sterta: Math.round(performance.memory.usedJSHeapSize / 1e6), podmienione: null }'); console.log('kadry', przed, JSON.stringify({ ...b, podmienione: wczytaj.zmiany ?? null })); zapisz('kadry ' + przed, b);
}
const procesy = () => { try { const t = execFileSync('powershell', ['-NoProfile', '-Command', `$p=@(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'"); $g=$p|?{$_.ParentProcessId -eq ${process.pid}}; $p|?{$_.ParentProcessId -in $g.ProcessId}|%{ $t=if($_.CommandLine -match '--type=([a-z-]+)'){$matches[1]}; '{0}={1}' -f $t,[math]::Round($_.PrivatePageCount/1000000) }`], { encoding: 'utf8' }), r = {}; for (const l of t.trim().split(/\r?\n/)) { const [k, v] = l.split('='); r[k] = Math.max(r[k] || 0, +v); } return { strona: r.renderer, karta: r['gpu-process'] }; } catch { return null; } };

async function stan() {
  await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.collectGarbage'); await sleep(1500);
  const u = await cdp.send('Runtime.getHeapUsage'), k = await js(`const g = {}; let T = 0, B = 0, O = 0; for (const [t, n, l] of window.__pam.zywe.values()) { if (t === 'T') T += n; else B += n; const q = t + ' ' + l; (g[q] ??= [0, 0]); g[q][0] += n; g[q][1]++; } const ob = {}; for (const [w, h] of window.__pam.obrazy.values()) { O += w * h * 4; const q = w + 'x' + h; ob[q] = (ob[q] || 0) + 1; }
    const s = h.stats(); return { js: performance.memory.usedJSHeapSize, T, B, O, obrazy: Object.entries(ob).sort((a, b) => parseInt(b[0]) - parseInt(a[0])).slice(0, 10), karta: Object.entries(g).sort((a, b) => b[1][0] - a[1][0]).slice(0, 14).map(([q, v]) => Math.round(v[0] / 1e6) + ' MB ' + v[1] + ' × ' + q), sync: s.pipelineSync, bledy: s.bledy, okrety: h.wnetrze.okr3d.stat.oddaneMB ?? null, pamiec: h.pamiec?.stan?.() ?? null, miasto: h.miastoB?.stan?.()?.zwolnioneMB ?? null }`);
  const w = { stertaMB: Math.round(k.js / MB), tabliceMB: Math.round((u.backingStorageSize ?? 0) / MB), v8MB: Math.round(u.usedSize / MB), obiektyBlinkMB: Math.round((u.embedderHeapUsedSize ?? 0) / MB), obrazyMB: Math.round(k.O / MB), teksturyMB: Math.round(k.T / MB), buforyMB: Math.round(k.B / MB), procesy: procesy(), oddaneOkretyMB: Math.round(k.okrety ?? 0), oddaneMiastoMB: k.miasto, pamiec: k.pamiec, obrazy: k.obrazy };
  console.log('stan', JSON.stringify(w)); if (k.sync) zle('pipeline w klatce: ' + k.sync); if (k.bledy.length) zle('błędy strony: ' + JSON.stringify(k.bledy).slice(0, 1200)); return zapisz('stan', { ...w, karta: k.karta });
}
async function spis(od = 1) {
  const w = await js(`const C = window.Core3D, b = C.renderer.backend, byly = new Set(), g = new Map(); let suma = 0, zbedne = 0; const sceny = new Set([C.scene]); for (const k of Object.keys(C)) if (C[k]?.isScene) sceny.add(C[k]);
    for (const s of sceny) s.traverse((o) => { const G = o.geometry; if (!G) return; for (const [n, a0] of [...Object.entries(G.attributes), ['index', G.index], ...(o.isInstancedMesh ? [['instanceMatrix', o.instanceMatrix]] : [])]) { const a = a0?.isInterleavedBufferAttribute ? a0.data : a0; if (!a?.array?.byteLength || byly.has(a.array.buffer)) continue; byly.add(a.array.buffer); const jest = !!b.get(a)?.buffer, B = a.array.byteLength; suma += B; if (jest) zbedne += B; let p = o, d = []; while (p && d.length < 3) { if (p.name) d.push(p.name); p = p.parent; } const k = d.join(' < ') + (jest ? ' · karta' : ''); const q = g.get(k) ?? [0, '']; q[0] += B; if (!q[1].includes(n)) q[1] += n + ' '; g.set(k, q); } });
    return { suma, zbedne, lista: [...g].sort((x, y) => y[1][0] - x[1][0]).filter((q) => q[1][0] > ${od} * 1e6).slice(0, 70).map(([k, v]) => (v[0] / 1e6).toFixed(1) + ' MB  ' + k + '  [' + v[1].trim() + ']') }`);
  console.log(`spis: kopie geometrii w scenach ${(w.suma / MB).toFixed(0)} MB, w tym już na karcie ${(w.zbedne / MB).toFixed(0)} MB`); for (const l of w.lista) console.log('  ' + l); return zapisz('spis', w);
}
async function gc(s) {
  const { zd } = await sladuj(cdp, () => js(`const t0 = performance.now(); while (performance.now() - t0 < ${s * 1000}) await h.runFrames(1); return 1`), ['v8', 'devtools.timeline', 'disabled-by-default-v8.gc']), T = {}; let limit = null;
  for (const e of zd) { if ((e.name === 'MajorGC' || e.name === 'MinorGC') && e.dur) { const q = T[e.name] ??= { ile: 0, ms: 0, maks: 0 }; q.ile++; q.ms = +(q.ms + e.dur / 1000).toFixed(1); q.maks = +Math.max(q.maks, e.dur / 1000).toFixed(1); } if (e.name === 'V8.GCIncrementalMarkingStart' && e.args?.value) limit = e.args.value; }
  const w = { s, ...T, razemMB: limit && Math.round(limit.global_consumed_bytes / MB), pulapMB: limit && Math.round(limit.global_allocation_limit / MB), powod: limit?.gc_reason }; console.log('gc', JSON.stringify(w)); return zapisz('gc', w);
}
const drukuj = (nazwa, w) => zapisz(nazwa, drukujDlugie(nazwa, w)), naKarte = async () => zapisz('na kartę w biegu', await wBiegu(js));
const slad = async (s) => { await js('window.__pam.log = []; return 1'); const { zd } = await sladuj(cdp, () => js(`${ZNAKI} const t0 = performance.now(); while (performance.now() - t0 < ${s * 1000}) { await h.runFrames(1); znak(); } return 1`), SLAD); await naKarte(); kompilacje(zd); return drukuj('slad', dlugie(zd)); };
/** Początek przejazdu: `s` sekund od chwili, w której gracz rusza z peronu. */
async function odjazd(s = 4) {
  await js("await h.tor.start(); if (h.tor.trasa().sRozjazdu) await h.tor.kierunek('zjazd'); h.ustaw({ pauza: false }); await h.runFrames(30); window.__pam.log = []; return 1");
  const { zd } = await sladuj(cdp, () => js(`${ZNAKI} const t0 = performance.now(); h.ustaw({ klawisze: ['KeyW'] }); let i = 0; while (performance.now() - t0 < ${s * 1000}) { await h.runFrames(1); znak(); if (++i === 12) h.ustaw({ klawisze: [] }); } window.__pam.jedzie = true; return 1`), SLAD);
  await naKarte(); kompilacje(zd); return drukuj('odjazd', dlugie(zd, 8));
}
async function jazda(od = 900) {
  await js("if (window.__pam.jedzie) { window.__pam.jedzie = false; return 0; } await h.tor.start(); if (h.tor.trasa().sRozjazdu) await h.tor.kierunek('zjazd'); h.ustaw({ pauza: false }); await h.runFrames(30); h.ustaw({ klawisze: ['KeyW'] }); await h.runFrames(12); h.ustaw({ klawisze: [] }); return 1");
  const dojazd = await js(`const k = h.tor.trasa().krok, L = []; let p = performance.now(); while ((h.wnetrze.fiz.torStan?.s ?? 1e12) / k < ${od}) { await h.runFrames(1); const q = performance.now(); if (q - p > 20) L.push([+(q - p).toFixed(1), +(h.wnetrze.fiz.torStan.s / k).toFixed(1), +h.stats().klatka.cpuMs.toFixed(1)]); p = q; } return L`); console.log('długie klatki dojazdu [ms, przęsło, procesor]', JSON.stringify(dojazd)); zapisz('dojazd', dojazd);
  await js('window.__pam.log = []; return 1');
  const { zd } = await sladuj(cdp, () => js(`${ZNAKI} const t0 = performance.now(); let koniec = 0; while (performance.now() - t0 < 40000 && (!koniec || performance.now() - koniec < 5000)) { await h.runFrames(1); znak(); if (!koniec && !h.wnetrze.fiz.torStan?.trzyma) { koniec = performance.now(); h.ustaw({ klawisze: ['KeyW'] }); } } h.ustaw({ klawisze: [] }); return 1`), SLAD);
  await naKarte(); kompilacje(zd); return drukuj('jazda', dlugie(zd, 14));
}
/** Najdroższe funkcje strony [ms na klatkę] przez `s` sekund i czas modułów gry: do porównania dwóch kodów w jednej sesji. */
async function profil(s, ile = 30) {
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start');
  const w = await js(`const k = [], c = []; let p = performance.now(); const t0 = p; while (performance.now() - t0 < ${s * 1000}) { await h.runFrames(1); const q = performance.now(); k.push(q - p); p = q; c.push(h.stats().klatka.cpuMs); } k.sort((a, b) => a - b); c.sort((a, b) => a - b); const t = performance.now(); let z = 0; for (let i = 0; i < 1e8; i++) z = (z + i * 7) | 0; return { klatek: k.length, mediana: k[k.length >> 1], p99: k[Math.floor(k.length * .99)], cpuMs: c[c.length >> 1], petlaMs: performance.now() - t }`);
  const { profile: P } = await cdp.send('Profiler.stop'), T = new Map(), W2 = new Map(P.nodes.map((q) => [q.id, q])); P.samples.forEach((id, i) => { const q = W2.get(id).callFrame, k = `${q.functionName || '(anon)'} ${q.url.split('/').slice(-2).join('/').split('?')[0]}`; T.set(k, (T.get(k) || 0) + P.timeDeltas[i]); });
  const naj = [...T].map(([k, v]) => [k, +(v / 1000 / w.klatek).toFixed(3)]).filter(([k]) => !/^\(idle\)/.test(k)).sort((a, b) => b[1] - a[1]); w.razem = +naj.reduce((a, q) => a + q[1], 0).toFixed(2);
  console.log('profil', JSON.stringify(w)); for (const [k, v] of naj.slice(0, ile)) console.log(`  ${v.toFixed(3)} ms/kl  ${k}`); return zapisz('profil', { ...w, naj: naj.slice(0, 80) });
}
async function migawka(nazwa) { const plik = join(OUT, (nazwa || 'sterta') + '.heapsnapshot'), f = createWriteStream(plik); cdp.on((m) => { if (m.method === 'HeapProfiler.addHeapSnapshotChunk' && !f.writableEnded) f.write(m.params.chunk); }); await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false }); await sleep(1500); await new Promise((ok) => f.end(ok)); await cdp.send('HeapProfiler.disable'); console.log('migawka', plik, '(po niej odśmiecanie jest wolniejsze: mierz przed migawką)'); }

async function polecenie(l) {
  const [co, ...r] = l.trim().split(' '), reszta = r.join(' '), t0 = Date.now();
  try {
    if (co === 'stan') await stan(); else if (co === 'spis') await spis(+(r[0] ?? 1)); else if (co === 'gc') await gc(+(r[0] ?? 3)); else if (co === 'slad') await slad(+(r[0] ?? 5)); else if (co === 'odjazd') await odjazd(+(r[0] ?? 4)); else if (co === 'profil') await profil(+(r[0] ?? 5)); else if (co === 'jazda') await jazda(+(r[0] ?? 900));
    else if (co === 'migawka') await migawka(r[0]); else if (co === 'kadry') await kadry(r[0] || 'po'); else if (co === 'zrzut') await screenshotPng(cdp, join(OUT, (r[0] || 'zrzut') + '.png')); else if (co === 'czekaj') await sleep(1000 * +r[0]); else if (co === 'przeladuj') await wczytaj(reszta);
    else if (co === 'js') console.log(JSON.stringify(zapisz('js ' + reszta.slice(0, 60), await js(reszta))).slice(0, 6000)); else console.log('nieznane polecenie', co);
  } catch (e) { zle(`${co}: ${String(e?.stack ?? e).slice(0, 900)}`); }
  console.log(`gotowe: ${l.slice(0, 70)} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}
try {
  await wczytaj(args.query || ''); await sleep(4000);
  for (const l of String(args.plan ?? 'stan;spis;gc 4').split(';').map((q) => q.trim()).filter(Boolean)) await polecenie(l);
  if (args.sesja) {
    const plik = join(OUT, 'polecenia.txt'); let zrobione = 0; writeFileSync(plik, ''); console.log('sesja: czekam na polecenia w', plik);
    for (;;) { const w = readFileSync(plik, 'utf8').split('\n').map((q) => q.trim()).filter(Boolean); if (zrobione >= w.length) { await sleep(700); continue; } const l = w[zrobione++]; if (l === 'koniec') break; await polecenie(l); }
  }
  const s = await js('const s = h.stats(); return { bledy: s.bledy, sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy }'); if (s.sync) zle('pipeline w klatce ' + JSON.stringify(s.nazwy)); for (const b of s.bledy) zle('błąd strony: ' + String(b).slice(0, 400));
  for (const l of logi.errors().filter((l) => !/favicon/.test(l)).slice(0, 8)) zle('konsola: ' + String(l).slice(0, 400));
} catch (e) { zle(String(e?.stack || e).slice(0, 2000)); }
await zamknij(); console.log(kod ? 'BŁĄD' : 'OK', OUT); process.exit(kod);
