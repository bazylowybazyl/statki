// LĄD RINGU W GRZE: kadry z dowolnego miejsca, przejazd koleją i pomiar czasu karty w jednym przebiegu Chrome.
//   node scripts/webgpu/ring-teren.mjs --kadry gory,rzeka,morze [--pomiar 1] [--jazda 1] --out .tmp/teren-ringu
//   ... --sesja plik   zostawia Chrome i wykonuje kolejne linie pliku: `kadry a,b` | `kadr nazwa s=4700 d=75 nad=8800 kurs=40 kat=-8 fov=50` |
//                      `przeladuj` | `pomiar a,b` | `jazda 4700,4950` | `js kod` | `koniec`. Po 10 minutach ciszy kończy sam.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, sleep, waitFor } from './wspolne.mjs';
import { naStronie } from './ring-kadry.mjs';
import { KADRY } from './ring-teren-kadry.mjs';

const args = parseArgs(), out = args.out || '.tmp/teren-ringu', width = Number(args.szer || 1920), height = Number(args.wys || 1080);
mkdirSync(out, { recursive: true });
const raport = { kadry: {} }, zapisz = () => writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
const chrome = await startChrome({ width, height, webgpu: true }), { cdp } = chrome;
const js = (kod, t = 240000) => evaluate(cdp, '(async(h)=>{' + kod + '})(window.__gra)', t);
let server, logi, baza;

async function start() {
  const t = Date.now();
  await cdp.send('Page.navigate', { url: baza + '/gra.html?podejscieC=BRAMA&t=' + t });
  if (!await waitFor(cdp, `location.href.includes('t=${t}') && (window.__gra?.ready || window.__gra?.error)`, 420000)) throw Error('Gra nie wystartowała');
  const blad = await js('return h.error'); if (blad) throw Error(blad);
  await js('await h.runFrames(20);return 1');
  raport.swiat = await js('return (' + naStronie + ')()');
  for (const b of [...new Set(logi.errors().map(String))].slice(0, 8)) console.log('konsola po starcie:', b.slice(0, 700));      // zły shader zgłasza się tylko tutaj
  console.log(`start ${((Date.now() - t) / 1000).toFixed(0)} s`, JSON.stringify(raport.swiat));
}
async function kadr(nazwa, k, pomiar) {
  const o = await js('return window.__ustawKadr(' + JSON.stringify(k) + ')');
  if (pomiar) { Object.assign(o, await js('return window.__zmierzKadr(180)')); o.przebiegi = await js('return h.wnetrze.Core3D.gpuComputeMs'); }
  await screenshotPng(cdp, join(out, nazwa + '.png'));
  raport.kadry[nazwa] = { ...k, ...o }; zapisz();
  console.log(nazwa, JSON.stringify({ lad: o.lad, sync: o.sync, gpuMs: o.gpuMs, klatkaMs: o.klatkaMs, liczenie: o.przebiegi }));
}
async function jazda(gdzie) {
  // Prawdziwa platforma i kamera gracza. Rozbieg 90 km/s trwa ok. 340 km.
  await js(`window.__koniecKadrow(); const T=h.tor.trasaCzysta().siec.lad.glowny; const w=await h.wnetrze.F.zdalna.rozkaz('tor','start',T.s0+T.zRingu(${(gdzie[0] - 420) * 1000})); if (!w?.ok) throw Error('start na torze: '+JSON.stringify(w));
    h.ustaw({pauza:false,klawisze:['KeyW']}); await h.runFrames(12); h.ustaw({klawisze:[]}); document.body.classList.add('bez-hud'); return 1;`);
  for (const s of gdzie) {
    const w = await js(`const T=h.tor.trasaCzysta().siec.lad.glowny; let n=0;
      while (true) { const st=h.wnetrze.fiz.torStan; if (!st?.trzyma || ++n>6000) throw Error('przejazd przerwany '+JSON.stringify(st)); if ((st.s-T.s0)/T.zRingu(1) > ${s * 1000}) break; await h.runFrames(1); }
      h.ustaw({pauza:true}); await h.runFrames(3); return { s: (h.wnetrze.fiz.torStan.s-T.s0)/T.zRingu(1)/1000, v: h.wnetrze.fiz.torStan.v, lad: h.ringSzeroki?.stan() };`, 300000);
    await screenshotPng(cdp, join(out, `jazda-${s}.png`)); console.log('jazda', s, JSON.stringify(w));
    await js('h.ustaw({pauza:false});return 1');
  }
  await js("document.body.classList.remove('bez-hud');return 1");
}
async function polecenie(linia) {
  const [co, ...r] = linia.split(' '), reszta = r.join(' ');
  if (co === 'przeladuj') return start();
  if (co === 'js') return console.log(JSON.stringify(await js(reszta)));
  if (co === 'jazda') return jazda(reszta.split(',').map(Number));
  if (co === 'kadr') { const [n, ...p] = r; return kadr(n, { ...KADRY[n], ...Object.fromEntries(p.map((q) => { const [a, b] = q.split('='); return [a, Number(b)]; })) }); }
  if (co === 'kadry' || co === 'pomiar') for (const n of reszta.split(',')) await kadr(n, KADRY[n] ?? n, co === 'pomiar');
}
try {
  logi = await attachLogs(chrome);
  const vite = await startVite(5691); server = vite.server; baza = vite.base;
  await start();
  if (args.kadry) await polecenie((args.pomiar ? 'pomiar ' : 'kadry ') + args.kadry);
  if (args.jazda) await jazda(String(args.jazda).split(',').map(Number));
  if (args.sesja) {
    let nr = 0, cisza = Date.now();
    console.log('sesja czeka');
    while (Date.now() - cisza < 600000) {
      const linie = existsSync(args.sesja) ? readFileSync(args.sesja, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean) : [];
      if (nr >= linie.length) { await sleep(400); continue; }
      const l = linie[nr++]; if (l === 'koniec') break;
      console.log('>', l); const ile = logi.errors().length;
      try { await polecenie(l); } catch (e) { console.log('BŁĄD', e.message.slice(0, 600)); }
      for (const b of logi.errors().slice(ile, ile + 5)) console.log('konsola:', String(b).slice(0, 700));
      console.log('< gotowe'); cisza = Date.now();
    }
  }
  const s = await js('return h.stats()');
  raport.pipeline = s.pipelineSync; raport.nazwy = s.pipelineSyncNazwy; raport.bledy = [...new Set([...s.bledy, ...logi.errors()])];
  console.log('pipeline w klatce', s.pipelineSync, 'błędy', raport.bledy.length, raport.bledy.slice(0, 5).map((b) => String(b).slice(0, 500)), s.pipelineSync ? raport.nazwy : '');
  if (s.pipelineSync || raport.bledy.length) process.exitCode = 1;
} catch (e) {
  console.error(e.stack, logi?.errors().slice(0, 8)); process.exitCode = 1;
} finally {
  zapisz(); await chrome.close(); await server?.close();
}
