// Zrzuty i pomiar dema „Tarcza bez heksów” (`dema/tarcza-wyglad.html`). Własny Vite (wolny port, nigdy 5173), Chrome headless
// z WebGPU przez kolejkę (`wspolne.mjs`). Kod wyjścia 1: błąd strony / konsoli albo pipeline skompilowany w klatce.
//
//   node scripts/webgpu/tarcza-wyglad-demo.mjs --wariant wlokna [--sceny lekka,salwa,rakiety,punkt,pekniecie,tryb,slabe,rozruch,ziemia]
//        [--kamera blisko[,gra,detal]] [--kat az,kat] [--zoom 0.6] [--klatki 6] [--co 90] [--tempo 0.25] [--out .tmp/tarcza-wyglad/<wariant>] [--koszt 1] [--porownaj 1]
//
// Każda scena = seria `--klatki` zrzutów co `--co` ms czasu gry (domyślnie tempo 0,25 — zrzut nie gubi krótkich zjawisk).
// --porownaj: sceny po kolei we wszystkich wariantach (te same kadry). --koszt: GPU i CPU wariantu wobec pustej sceny.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs(), wariant = String(args.wariant || 'wlokna'), out = join(repo, args.out || `.tmp/tarcza-wyglad/${args.porownaj ? 'razem' : wariant}`);
const [W, H] = String(args.rozm || '1600x900').split('x').map(Number), KL = Number(args.klatki || 6), CO = Number(args.co || 90), TEMPO = Number(args.tempo || 0.25);
const sceny = String(args.sceny || (args.koszt ? '' : 'salwa,rakiety,punkt,pekniecie,tryb')).split(',').filter(Boolean);
/** ustaw — przed sceną, zd — zdarzenie, start — ms czasu gry do pierwszego zrzutu, co — odstęp × CO. */
const SCENY = {
  lekka: { zd: 'seria', start: 420, co: 1 }, salwa: { zd: 'salwa', start: 380, co: 1 }, rakiety: { zd: 'rakiety', start: 760, co: 1 },
  punkt: { zd: 'punkt', start: 1400, co: 5 }, pekniecie: { zd: 'pekniecie', start: 740, co: 1 }, tryb: { ustaw: { tryb: true }, start: 700, co: 3 },
  slabe: { ustaw: { slabe: true, tryb: true }, zd: 'salwa', start: 700, co: 1 }, rozruch: { ustaw: { rozruch: true }, start: 40, co: 1 }, ziemia: { ustaw: { tlo: 'ziemia' }, zd: 'rakiety', start: 760, co: 1 }
};
mkdirSync(out, { recursive: true });
let kod = 0;
const { server, base } = await startVite(5630 + Math.floor(Math.random() * 60)), chrome = await startChrome({ width: W, height: H });
const zamknij = async () => { try { await chrome.close(); } catch { /* zamknięty */ } try { await server.close(); } catch { /* zamknięty */ } };
const straznik = setTimeout(async () => { console.error('LIMIT — przebieg przerwany'); await zamknij(); process.exit(2); }, Number(args.limit || 300) * 1000);
const { cdp } = chrome, L = await attachLogs(chrome), D = 'window.__demo';
const json = async (w, t = 60000) => JSON.parse(await evaluate(cdp, `(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const ustaw = (o) => json(`${D}.ustaw(${JSON.stringify(o)})`), stats = () => json(`${D}.stats()`), klatki = (n) => json(`${D}.runFrames(${n})`);
const mediana = (a) => { const b = a.slice().sort((x, y) => x - y); return b[b.length >> 1]; };
const kamery = String(args.kamera || 'blisko').split(','), kadr = { ...(args.kat ? { kat: String(args.kat).split(',').map(Number) } : {}), ...(args.zoom ? { zoom: Number(args.zoom) } : {}) };
/** Czeka `ms` czasu GRY przy tempie zrzutów, potem zatrzymuje czas (zrzut stoi). */
async function dalej(ms) { await ustaw({ tempo: TEMPO }); await sleep(ms / TEMPO); await ustaw({ tempo: 0 }); await klatki(2); }
async function scena(id, w, kamera) {
  const s = SCENY[id];
  if (!s) throw new Error(`nieznana scena ${id}`);
  await ustaw({ tempo: 1, zdarzenie: 'stop', tryb: false, slabe: false, tlo: 'kosmos', nowy: true, wariant: w, kamera, ...kadr });
  await sleep(500);
  if (s.ustaw) await ustaw(s.ustaw);
  if (s.zd) await ustaw({ zdarzenie: s.zd });
  for (let i = 0; i < KL; i++) {
    await dalej(i ? CO * s.co : s.start);
    await screenshotPng(cdp, join(out, `${id}-${w}${kamery.length > 1 ? `-${kamera}` : ''}-${i}.png`));
  }
  const q = await stats();
  console.log(`  ${id} / ${w} / ${kamera}: ${KL} zrzutów, tarcza ${q.tarcza}, dziury ${q.dziury}, stat ${JSON.stringify(q.stat)}`);
}
try {
  await cdp.send('Page.navigate', { url: `${base}/dema/tarcza-wyglad.html?pokaz=0&wariant=${wariant}${args.porownaj ? '' : `&tylko=${wariant}`}` });
  for (const t0 = Date.now(); ; await sleep(400)) {
    let s = null;
    try { s = JSON.parse(await evaluate(cdp, `JSON.stringify({ r: !!${D}?.ready, e: ${D}?.error || null })`, 20000)); } catch { /* ładuje się */ }
    if (s?.e) throw new Error(`strona: ${s.e}`);
    if (s?.r) break;
    if (Date.now() - t0 > 150000) throw new Error('strona nie wstała w 150 s');
  }
  await evaluate(cdp, `document.body.classList.add('clean')`);
  const s0 = await stats(), lista = args.porownaj ? ['heksy', ...s0.warianty] : [wariant];
  console.log(`gotowe w ${s0.ladowanieMs} ms; warianty: ${s0.warianty.join(', ')}; błędy ${s0.bledy.length}`);
  for (const id of sceny) for (const w of lista) for (const k of kamery) await scena(id, w, k);
  if (args.koszt) {
    // pary spokój / ogień w tej samej rundzie; liczą się tylko NOWE próbki zegara GPU
    const probki = async (n) => { const g = [], c = [], v = []; let ost = (await stats()).klatka.probki + 2; for (const t = Date.now(); g.length < n && Date.now() - t < 15000; await klatki(3)) { const q = (await stats()).klatka; if (q.probki > ost) { ost = q.probki; g.push(q.gpuMs + q.gpuComputeMs); c.push(q.cpuMs); v.push(q.wariantMs); } } return [mediana(g), mediana(c), mediana(v)]; };
    for (const w of lista) {
      const dG = [], dC = [], vC = [];
      for (let r = 0; r < 4; r++) {
        await ustaw({ tempo: 1, zdarzenie: 'stop', nowy: true, wariant: w, tryb: false, kamera: kamery[0], ...kadr }); await sleep(5500);
        const a = await probki(6);
        await ustaw({ tryb: true, zdarzenie: 'punkt' }); await sleep(1500);
        const b = await probki(6);
        dG.push(b[0] - a[0]); dC.push(b[1] - a[1]); vC.push(b[2]);
      }
      console.log(`  koszt ${w}: GPU +${mediana(dG).toFixed(2)} ms, CPU klatki +${mediana(dC).toFixed(2)} ms, sam wariant CPU ${mediana(vC).toFixed(3)} ms (rundy GPU ${dG.map((x) => x.toFixed(2)).join(' / ')})`);
    }
  }
  const s1 = await stats(), bl = [...new Set([...s1.bledy, ...L.errors()])];
  if (bl.length) { kod = 1; console.log(`BŁĘDY (${bl.length}):`); for (const b of bl.slice(0, 8)) console.log('  ', String(b).slice(0, 900)); }
  if (s1.pipelineSync) { kod = 1; console.log(`PIPELINE'Y W KLATCE: ${s1.pipelineSync}`, s1.pipelineSyncNazwy); }
  writeFileSync(join(out, 'raport.json'), JSON.stringify(s1, null, 1));
  console.log(`koniec: ${JSON.stringify(s1.klatka)}`);
} catch (e) {
  kod = 1; console.error('PRZEBIEG:', String(e?.stack || e).slice(0, 1500));
  for (const b of L.errors().slice(0, 8)) console.log('  ', String(b).slice(0, 900));
  try { await screenshotPng(cdp, join(out, 'blad.png')); } catch { /* nie odpowiada */ }
} finally { clearTimeout(straznik); await zamknij(); }
process.exit(kod);
