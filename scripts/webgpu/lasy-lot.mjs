// Próba LOTU Bellatorem nad lasem (strona złożona, `statek=1`, bez zniszczeń): start w kadrze „las”, pełny ciąg
// z dopalaczem na zachód (za miasto), co partię klatek: komórki lasu gotowe / w kolejce, pipeline'y w klatce, zrzut.
//   node scripts/webgpu/lasy-lot.mjs [--out .tmp/lasy/lot] [--partie 12] [--klatek 40] [--rozm 1600x1000]
import { mkdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { startVite, startChrome, attachLogs, evaluate, sleep, parseArgs, repo } from './wspolne.mjs';
import { gryUzytkownika, obceProcesy } from './sondaGpuWorkera.mjs';

const args = parseArgs(process.argv.slice(2));
const out = resolve(repo, String(args.out || '.tmp/lasy/lot'));
const rozm = /^(\d+)x(\d+)$/.exec(String(args.rozm || '1600x1000'));
const HAK = 'window.__drogi';
let vite = null, chrome = null, blokada = null;
async function koniec(kod, raport) {
  if (raport) { mkdirSync(out, { recursive: true }); writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 2)); }
  if (chrome) { try { await Promise.race([chrome.close(), sleep(15000)]); } catch { /* */ } }
  if (vite) { try { await Promise.race([vite.server.close(), sleep(8000)]); } catch { /* */ } }
  if (blokada) { try { unlinkSync(blokada); } catch { /* */ } }
  process.exit(kod);
}
const gry = await gryUzytkownika();
if (gry.length) { console.error('użytkownik gra:', gry.join(', ')); process.exit(3); }
if ((await obceProcesy()).filter((p) => /remote-debugging-port/.test(p.cmd)).length) { console.error('cudza przeglądarka headless'); process.exit(4); }
mkdirSync(resolve(repo, '.tmp/drogi-miasta'), { recursive: true });
blokada = resolve(repo, '.tmp/drogi-miasta/zrzuty.lock');
try { writeFileSync(blokada, String(process.pid), { flag: 'wx' }); } catch { console.error('blokada zajęta'); process.exit(4); }
try {
  vite = await startVite(5610);
  chrome = await startChrome({ width: Number(rozm[1]), height: Number(rozm[2]), takt: true });
  const logs = await attachLogs(chrome);
  const { cdp } = chrome;
  const ev = (w, limit = 120000) => evaluate(cdp, w, limit);
  const adres = `${vite.base}/dema/miasto-razem.html?panel=0&zniszczenia=0&kadr=las`;
  console.log('strona', adres);
  await cdp.send('Page.navigate', { url: adres });
  const t0 = Date.now();
  for (;;) {
    let s = null;
    try { s = await ev(`(() => { const h = ${HAK}; return h ? JSON.stringify({ ready: !!h.ready, error: h.error ? String(h.error) : null }) : null; })()`, 30000); } catch { /* */ }
    if (s) { const o = JSON.parse(s); if (o.error) throw new Error(o.error); if (o.ready) break; }
    if (Date.now() - t0 > 420000) throw new Error('brak gotowości');
    await sleep(250);
  }
  mkdirSync(out, { recursive: true });
  const zrzut = async (nazwa) => { const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }); writeFileSync(join(out, `${nazwa}.png`), Buffer.from(data, 'base64')); };
  await ev(`(async () => { await ${HAK}.setView({ kadr: 'las', pora: 'dzien' }); await ${HAK}.runFrames(8); return true; })()`);
  await zrzut('lot-00');
  const stan = async () => JSON.parse(await ev(`(() => { const s = ${HAK}.stats(); const l = ${HAK}.lot.stan(); return JSON.stringify({ lasy: s.lasy, sync: s.pipelineSync, syncNazwy: s.pipelineSyncNazwy, klatka: s.klatka, lot: { x: Math.round(l.x), y: Math.round(l.y), z: Math.round(l.z), v: Math.round(l.predkosc) }, bledy: s.bledy }); })()`));
  const raport = { adres, proby: [] };
  // kurs na zachód (od miasta): obrót, potem pełny ciąg z dopalaczem
  const partie = Number(args.partie || 12), klatek = Number(args.klatek || 40);
  await ev(`(() => { const w = ${HAK}.lot.wejscie; w.naprzod = true; w.dopalacz = true; return true; })()`);
  let najgorsze = 0;
  for (let p = 1; p <= partie; p++) {
    const t = Date.now();
    await ev(`(async () => { await ${HAK}.runFrames(${klatek}); return true; })()`);
    const s = await stan();
    const k = s.lasy?.komorki || {};
    const brak = (k.wOknie || 0) - (k.gotowe || 0);
    najgorsze = Math.max(najgorsze, brak);
    raport.proby.push({ p, ms: Date.now() - t, ...s });
    console.log(`partia ${p}: okręt (${s.lot.x}, ${s.lot.y}, ${s.lot.z}) ${s.lot.v} j/s, las ${s.lasy?.pasmo} f ${s.lasy?.f}, drzew ${s.lasy?.instancje}, komórki ${k.gotowe}/${k.wOknie} (kolejka ${k.wKolejce}, pamięć ${k.wPamieci}), przepisania ${s.lasy?.czasy?.przepisania} (${s.lasy?.czasy?.przepisanieMs} ms), liczenie ${s.lasy?.czasy?.komorkiMs} ms, sync ${s.sync}`);
    if (p === 4 || p === 8 || p === partie) await zrzut(`lot-${String(p).padStart(2, '0')}`);
  }
  const ost = raport.proby[raport.proby.length - 1];
  raport.wynik = { pipelineSync: ost.sync, brakKomorekMaks: najgorsze, bledy: ost.bledy, bledyKonsoli: logs?.errors?.slice?.(0, 10) ?? null };
  console.log('wynik', JSON.stringify(raport.wynik));
  await koniec(ost.sync === 0 && !(ost.bledy || []).length ? 0 : 1, raport);
} catch (e) { console.error('BŁĄD', e?.stack || e); await koniec(1, null); }
