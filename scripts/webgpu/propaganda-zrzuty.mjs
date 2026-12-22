// Zrzuty dema propagandy (dema/propaganda.html) — prawdziwa gra na ringu Planety 21, własny Vite, Chrome z kolejki.
//   node scripts/webgpu/propaganda-zrzuty.mjs [--ujecia dzien,noc] [--rozm 1920x1080] [--out .tmp/propaganda/zrzuty] [--query "a=1"] [--koszt 1] [--modul 1]
// Ujęcie = nazwa z UJECIA niżej, „pora:s:bok:z” (odcinek dzienny / nocny, metry od jego początku) albo wolna kamera
// „@pora|s:bok:z|s:bok:z” — oko i cel (pora: dzien, noc, wysokie, wysokieNoc).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs(), out = join(repo, args.out || '.tmp/propaganda/zrzuty'), [W, H] = String(args.rozm || '1920x1080').split('x').map(Number);
const UJECIA = {
  dzien: { pora: 'dzien', s: 0, kadr: ['straz', 6] }, 'dzien-film': { pora: 'dzien', s: 700, kadr: ['flota', 2.4] }, 'dzien-dom': { pora: 'dzien', s: 1500, kadr: ['dom', 6] },
  'dzien-hologram': { pora: 'dzien', s: 3300, kadr: ['straz', 6] }, 'dzien-wieza': { pora: 'dzien', widok: 'wieza', kadr: ['straz', 6] }, 'dzien-holo-blisko': { pora: 'dzien', widok: 'hologram', kadr: ['straz', 6] },
  noc: { pora: 'noc', s: 0, kadr: ['straz', 6] }, 'noc-film': { pora: 'noc', s: 700, kadr: ['flota', 2.4] }, 'noc-dom': { pora: 'noc', s: 1500, kadr: ['dom', 6] },
  'noc-hologram': { pora: 'noc', s: 3300, kadr: ['straz', 6] }, 'noc-wieza': { pora: 'noc', widok: 'wieza', kadr: ['flota', 4] }, 'noc-holo-blisko': { pora: 'noc', widok: 'hologram', kadr: ['straz', 6] }, 'noc-plac': { pora: 'noc', widok: 'plac', kadr: ['straz', 6] },
  'noc-tyl': { pora: 'noc', widok: 'tyl', kadr: ['straz', 6] }, alarm: { pora: 'noc', s: 900, kadr: ['alarm', 2] }, 'alarm-wieza': { pora: 'noc', widok: 'wieza', kadr: ['alarm', 2] }, 'mars-wieza': { pora: 'noc', widok: 'wieza', frakcja: 'mars_yards', kadr: ['mars-kleka', 5] }, panel: { pora: 'dzien', s: 0, panel: 1, kadr: ['straz', 6] },
  mars: { pora: 'noc', s: 900, frakcja: 'mars_yards', kadr: ['mars-kleka', 5] }, 'mars-okna': { pora: 'noc', widok: 'okna', frakcja: 'mars_yards', kadr: ['mars-kleka', 5] },
  ...Object.fromEntries(['sciana', 'okna', 'palac', 'korona', 'niebo', 'brama', 'hologram'].flatMap((w) => ['dzien', 'noc'].map((p) => [`${p}-${w}`, { pora: p, widok: w, kadr: ['straz', 6] }]))), 'alarm-kanal': { pora: 'noc', s: 2000, kadr: ['alarm', 1.2] }, 'alarm-okna': { pora: 'noc', widok: 'okna', kadr: ['alarm', 4] }
};
const wybor = String(args.ujecia || 'dzien,noc').split(',').map((n) => {
  if (UJECIA[n]) return { n, ...UJECIA[n] };
  if (n.startsWith('@')) { const [pora, a, b, okret] = n.slice(1).split('|'); const v = (t) => t.split(':').map(Number); return { n: n.replace(/[^\w-]+/g, '_'), pora, oko: [v(a), v(b), okret === undefined ? null : +okret], kadr: ['straz', 6] }; }
  const [pora, s, bok, z] = n.split(':'); return { n: n.replace(/[:.]/g, '_'), pora, s: +s || 0, bok: +bok || 0, z: +z || 0, kadr: ['straz', 6] };
});
mkdirSync(out, { recursive: true });
const { server, base } = await startVite(5760 + Math.floor(Math.random() * 60));
const chrome = await startChrome({ width: W, height: H }), L = await attachLogs(chrome);
// Limit pracy liczony od chwili, gdy kolejka oddała miejsce (samo czekanie bywa długie).
const straznik = setTimeout(async () => { console.log('LIMIT CZASU — zamykam'); try { await chrome.close(); await server.close(); } finally { process.exit(1); } }, 1000 * (+args.limit || 420));
straznik.unref();
const ev = async (w, t = 60000) => JSON.parse(await evaluate(chrome.cdp, `(async () => JSON.stringify((await (${w})) ?? null))()`, t));
let kod = 0;
try {
  const t0 = Date.now();
  await chrome.cdp.send('Page.navigate', { url: `${base}/dema/propaganda.html${args.query ? `?${args.query}` : ''}` });
  for (;;) {
    let s = null; try { s = await ev(`(() => { const p = window.__propaganda; return { ok: !!p?.gotowe, blad: p?.blad || null }; })()`, 20000); } catch { /* ładuje się */ }
    if (s?.blad) throw new Error(s.blad); if (s?.ok) break;
    if (Date.now() - t0 > 330000) throw new Error('demo nie wstało w 330 s'); await sleep(400);
  }
  console.log(`start ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await ev('(document.getElementById("prop-panel").style.display = "none", 1)');
  let stara = null, fr = 'terra_nova';
  for (const w of wybor) {
    const D = 'window.__propaganda'; if ((w.frakcja || 'terra_nova') !== fr) { fr = w.frakcja || 'terra_nova'; await ev(`(${D}.prop.reakcja(null), ${D}.prop.ciagi && (${D}.prop.ciagi.reakcjaStan = null), ${D}.frakcja('${fr}'))`); }
    if (w.oko) { await ev(`${D}.oko('${w.pora}', ${JSON.stringify(w.oko[0])}, ${JSON.stringify(w.oko[1])}, ${w.oko[2]}).then(() => 1)`); const t = Date.now(); while (Date.now() - t < 2600) await ev('window.__gra.runFrames(4)'); await screenshotPng(chrome.cdp, join(out, `${w.n}.png`)); console.log(`zrzut ${w.n}.png`); continue; }
    if (stara !== w.pora) { await ev(`${D}.pora('${w.pora}').then(() => 1)`); stara = w.pora; }
    await ev(w.widok ? `${D}.widok('${w.widok}').then(() => 1)` : `${D}.lec(${D}.odcinki.${w.pora} + ${w.s}, ${w.bok || 0}, ${w.z || 0}).then(() => 1)`);
    const t1 = Date.now(); while (Date.now() - t1 < 1800) await ev('window.__gra.runFrames(4)');
    if (w.widok) await ev(`${D}.widok('${w.widok}').then(() => 1)`);
    await ev(`(${D}.prop.holoStart = ${D}.prop.teraz - 5, ${D}.kadr('${w.kadr[0]}', ${w.kadr[1]}), 1)`); { const t2 = Date.now(); while (Date.now() - t2 < 700) await ev('window.__gra.runFrames(4)'); }
    await ev(`(document.getElementById('prop-panel').style.display = '${w.panel ? '' : 'none'}', 1)`);
    await screenshotPng(chrome.cdp, join(out, `${w.n}.png`)); console.log(`zrzut ${w.n}.png`);
  }
  if (args.koszt) {
    // koszt ciągów w całej grze: na zmianę z ekranami i bez, cała klatka do końca pracy karty i czas kroku modułu
    await ev(`window.__propaganda.pora('noc').then(() => 1)`); for (let i = 0; i < 8; i++) await ev('window.__gra.runFrames(8)');
    const w = await ev(`(async () => { const g = window.__gra, C = g.wnetrze.Core3D, p = window.__propaganda.prop, c = p.ciagi, kr = c.krok.bind(c), w = { z: [], bez: [], krok: [] }, kon = () => C.renderer.backend.device.queue.onSubmittedWorkDone();
      c.krok = (t, k) => { const a = performance.now(); kr(t, k); w.krok.push(performance.now() - a); if (!c.widac) c.grupa.visible = false; };
      for (let r = 0; r < 90; r++) for (const z of r & 1 ? [true, false] : [false, true]) { c.widac = z; await g.runFrames(1); await kon(); const t0 = performance.now(); await g.runFrames(1); await kon(); (z ? w.z : w.bez).push(performance.now() - t0); }
      c.krok = kr; const q = (a) => { a.sort((x, y) => x - y); return { mediana: +(a[a.length >> 1] ?? 0).toFixed(3), dolny: +(a[a.length >> 3] ?? 0).toFixed(3), najw: +(a.at(-1) ?? 0).toFixed(3), n: a.length }; }; return { klatkaZ: q(w.z), klatkaBez: q(w.bez), krokCpu: q(w.krok), stan: c.stan }; })()`, 120000); console.log('KOSZT', JSON.stringify(w)); writeFileSync(join(out, 'koszt.json'), JSON.stringify(w, null, 1));
  }
  if (args.modul) {
    // moduł gry (src/gra/propaganda/modul.js) na tej samej scenie: startuje z kontekstem powłoki i sam stawia ciągi
    const w = await ev(`(async () => { const { modulPropagandy: m } = await import('/src/gra/propaganda/modul.js'), C = window.__gra.wnetrze.Core3D; window.__propaganda.prop.ciagi.grupa.visible = false; await m.start({ Core3D: C, przelaczniki: { dodaj: (w) => w.domyslna } }); await window.__gra.runFrames(12); const h = m.hak(); h.reakcja({ typ: 'powitanie', okret: 'ATLAS' }); await window.__gra.runFrames(4); return { stan: h.stan(), telebim: !!m.prop.telebim }; })()`, 90000); console.log('MODUŁ GRY', JSON.stringify(w)); if (!(w?.stan?.moduly > 500) || w.telebim) kod = 1;
  }
  const st = await ev(`(() => { const s = window.__gra.stats(); return { pipelineSync: s.pipelineSync, nazwy: s.pipelineSyncNazwy, prop: window.__propaganda.modul?.stan ?? null }; })()`);
  console.log(JSON.stringify(st)); const b = L.errors().filter((l) => !/favicon/.test(l)); if (b.length) { kod = 1; console.log('BŁĘDY', b.slice(0, 8).join('\n').slice(0, 4000)); }
  writeFileSync(join(out, 'raport.json'), JSON.stringify({ st, bledy: b }, null, 1));
} catch (e) { kod = 1; console.error(e); console.log(L.errors().slice(0, 8).join('\n').slice(0, 4000)); } finally { await chrome.close(); await server.close(); }
process.exit(kod);
