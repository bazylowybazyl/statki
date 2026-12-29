// Dźwięk otoczenia w PRAWDZIWEJ grze (reguła `dzwiek`): jacht w kanale ringu Terra Novy, mijane statki, stłuczone szyby, uderzenie w ścianę, cisza w próżni.
//   node scripts/webgpu/dzwiek-otoczenia-gra.mjs [--out .tmp/dzwiek-otoczenia]
// Jedno uruchomienie gry, ok. minuty lotu. Kod wyjścia 1: błąd strony albo konsoli, pipeline zbudowany w klatce, brak dźwięku tam, gdzie ma być, albo dźwięk po wyłączeniu.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs } from './wspolne.mjs';
import { czekajNaMiejsceChrome } from '../../dema/rdzen-cdp.js';

const args = parseArgs(), out = join(repo, args.out || '.tmp/dzwiek-otoczenia'); mkdirSync(out, { recursive: true });
await czekajNaMiejsceChrome('dzwiek-otoczenia-gra: miejsce przed serwerem');
const { server, base } = await startVite(5960 + Math.floor(Math.random() * 30)), chrome = await startChrome({ width: 1280, height: 720, takt: true }), { cdp } = chrome, logi = await attachLogs(chrome);
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } };
setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, 600000).unref();
const js = async (w, t = 120000) => JSON.parse(await evaluate(cdp, `(async () => { const h = window.__gra; return JSON.stringify((await (async () => { ${w} })()) ?? null); })()`, t));
const raport = {}, bledy = [], wymagaj = (ok, t) => { if (!ok) { bledy.push(t); console.log('!! ' + t); } };
const start = (m) => js(`h.ustaw({ klawisze: [], pauza: false }); h.kamera({ tryb: 'zablokowana' }); await h.reset(); await h.kolizje.postaw(${JSON.stringify(m)}); h.kolizje.wyczysc(); await h.runFrames(20); return 1`);
/** Lot przez `s` sekund świata; zbiera skrajne wartości stanu dźwięku. */
const lot = (s, klawisze = []) => js(`h.ustaw({ klawisze: ${JSON.stringify(klawisze)} }); const f = h.wnetrze.fiz, t0 = f.czas, w = { gra: 0, kandydatow: 0, ton: [9, 0], echoA: 0, hala: 0, petle: 0, klatek: 0 }, C = window.__czasy, nr = C.NAZWY_MODULOW.indexOf('dzwiekOtoczenia'), ms = []; const l0 = { ...h.dzwiekOtoczenia.stan().blachy.licz };
  while (f.czas - t0 < ${s}) { await h.runFrames(1); ms.push(C.CZASY_MODULOW[nr]); const q = h.dzwiekOtoczenia.stan(), p = q.przelot; w.klatek++; w.gra = Math.max(w.gra, p.gra); w.kandydatow = Math.max(w.kandydatow, p.kandydatow); if (p.gra) { w.ton[0] = Math.min(w.ton[0], p.ton); w.ton[1] = Math.max(w.ton[1], p.ton); } w.echoA = Math.max(w.echoA, q.echo.silaA || 0); w.hala = Math.max(w.hala, q.echo.hala || 0); w.petle = Math.max(w.petle, q.blachy.petle); }
  h.ustaw({ klawisze: [] }); ms.sort((a, b) => a - b); w.ms = [.5, .99].map((x) => +ms[Math.floor(x * (ms.length - 1))].toFixed(3)); const k = h.dzwiekOtoczenia.stan(); w.czynneEcho = k.echo.czynne; w.licz = {}; for (const id in k.blachy.licz) if (k.blachy.licz[id] - l0[id]) w.licz[id] = k.blachy.licz[id] - l0[id]; w.szyby = k.blachy.szyby; w.plyty = k.blachy.plyty; w.wczytano = [k.przelot.wczytano, k.blachy.wczytano, k.blachy.blad]; return w`);
try {
  const t0 = Date.now(); await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=duzy&okretGracza=jacht-tn&tarcze=wyl` }); await sleep(1500);
  for (;;) { const s = await js('return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null').catch(() => null); if (s?.error) throw new Error('strona: ' + s.error); if (s?.ready) break;
    // brakujący plik: gra już nie wstanie, więc Chrome wraca do kolejki od razu
    if (await evaluate(cdp, `!!document.querySelector('vite-error-overlay')`, 5000).catch(() => false)) throw new Error('Vite nie złożył strony: ' + logi.errors().slice(0, 2).join(' '));
    if (Date.now() - t0 > 240000) throw new Error('strona nie wstała'); await sleep(400); }
  console.log(`gra gotowa po ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  await js(`const m = await import('/src/gra/moduly.js'); m.POMIAR_MODULOW.wl = true; window.__czasy = m; return 1`);
  await start({ luk: 200000, bok: 0, z: -1110, v: 500 }); const a = raport.kanal = await lot(9, ['KeyW']); console.log('kanał', JSON.stringify(a));
  wymagaj(a.gra >= 2 && a.ton[1] > 1.03 && a.ton[0] < .97, 'w kanale nie słychać mijania'); wymagaj(a.echoA > .3 && a.hala > .2 && a.czynneEcho, 'kanał bez echa'); wymagaj(a.wczytano[0] === 2 && a.wczytano[1] > 80, 'nagrania: ' + a.wczytano);
  await js(`const o = h.wnetrze.fiz.gracz, c = o.d.com; await h.wnetrze.F.zdalna.rozkaz('strzelM', 'ciezka', 80 - c[0], 6 - c[1], 14 + 280 - c[2], 0, 0, -1, 0); return 1`);
  const b = raport.szyby = await lot(2.5); console.log('szyby', JSON.stringify(b)); wymagaj(b.licz.window_burst >= 1 && (b.licz.glass_fall_cabin || b.licz.glass_fall_road), 'szyby pękły bez dźwięku'); wymagaj(b.petle >= 1, 'powietrze ucieka bez syku');
  await start({ luk: 200000, bok: 600, z: -900, kurs: 50, v: 420 }); const c = raport.sciana = await lot(6, ['KeyW']); console.log('ściana', JSON.stringify(c)); wymagaj(Object.keys(c.licz).some((k) => k.startsWith('crumple')), 'uderzenie w ścianę bez blachy');
  await start({ luk: 200000, bok: 60000, z: 0, v: 200 }); const d = raport.proznia = await lot(6); console.log('próżnia', JSON.stringify(d)); wymagaj(!d.czynneEcho && d.echoA === 0, 'echo w próżni');
  await start({ luk: 200000, bok: 0, z: -1110, v: 500 }); await js(`h.przelaczniki.ustaw('dzwiekPrzelotu', 'wyl'); h.przelaczniki.ustaw('dzwiekBlach', 'wyl'); return 1`); const e = raport.wylaczone = await lot(2, ['KeyW']); console.log('wyłączone', JSON.stringify(e)); wymagaj(e.gra === 0 && e.petle === 0, 'gra mimo wyłączenia');
  const st = await js(`const s = h.stats(); return { bledy: s.bledy.map(String), sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy }`); raport.stats = st; bledy.push(...st.bledy); wymagaj(st.sync === 0, 'pipeline w klatce: ' + (st.nazwy || []).join(', '));
  bledy.push(...logi.errors());
} catch (e) { bledy.push(e?.stack || String(e)); }
raport.bledy = bledy; writeFileSync(join(out, 'gra.json'), JSON.stringify(raport, null, 1)); await zamknij(); console.log(bledy.length ? 'BŁĘDY:\n' + bledy.join('\n') : 'OK'); process.exit(bledy.length ? 1 : 0);
