// Zrzuty i pomiar dema „Hologram okrętu w kokpicie” (`dema/hologram-okretu.html`): propozycje zamiast łuków KADŁUB / TARCZA.
// Własny serwer Vite z drzewa (wolny port, NIGDY 5173 — tam gra użytkownika), Chrome headless z WebGPU (wspolne.mjs).
//
//   node scripts/webgpu/hologram-okretu-demo.mjs [--out .tmp/hologram-okretu] [--rozm 1600x900] [--tryby warianty,stany]
//        [--warianty dzis,dwa,jeden,gora,celownik] [--stany caly,wymiana,boj,krytyczny]
//
// Tryby:
//  • start — tylko pierwsza klatka po odsłonięciu i raport;
//  • warianty — każdy wariant na tym samym stanie okrętu (`--stan`, domyślnie wymiana);
//  • stany — wariant „jeden” (albo `--wariant`) we wszystkich stanach;
//  • duzy — powiększony hologram w stanach; seria — salwa klatka po klatce; tla — oba tła; kurs — model obracany z okrętem;
//  • koszt — CPU i GPU klatki z hologramem i bez (wariant „dzis” obok „jeden” / „dwa” / „gora”), 5 rund naprzemiennie: mediany
//    i mediana różnic do „dzis” z tej samej rundy (komputer bywa zajęty — sama mediana czasu klatki pływa).
// Wynik: <out>/*.png, <out>/raport.json. Kod wyjścia 1: błąd strony / konsoli albo pipeline skompilowany w klatce.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs();
const out = join(repo, args.out || '.tmp/hologram-okretu');
const [W, H] = String(args.rozm || '1600x900').split('x').map(Number);
const lista = (v, d) => String(v || d).split(',').filter(Boolean);
const tryby = lista(args.tryby, 'warianty,stany'), WARIANTY = lista(args.warianty, 'dzis,dwa,jeden,gora,celownik'), STANY = lista(args.stany, 'caly,wymiana,boj,krytyczny');
const stanW = String(args.stan || 'wymiana'), wariantS = String(args.wariant || 'jeden'), P = args.przedrostek ? `${args.przedrostek}-` : '';
mkdirSync(out, { recursive: true });

const HAK = 'window.__demo';
const raport = { czas: new Date().toISOString(), rozm: [W, H], tryby, zrzuty: [], stany: {}, koszt: null };
let kod = 0;
const { server, base } = await startVite(5560 + Math.floor(Math.random() * 60));
const chrome = await startChrome({ width: W, height: H });
const straznik = setTimeout(async () => {
  console.error('LIMIT — przebieg przerwany');
  try { await chrome.close(); } catch { /* już zamknięty */ }
  try { await server.close(); } catch { /* już zamknięty */ }
  process.exit(2);
}, Number(args.limit || 240) * 1000);
const { cdp } = chrome, L = await attachLogs(chrome);
const ev = (e, t) => evaluate(cdp, e, t);
const json = async (w, t = 90000) => JSON.parse(await ev(`(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const klatki = (n) => json(`${HAK}.runFrames(${n})`), stats = () => json(`${HAK}.stats()`), ustaw = (o) => json(`${HAK}.ustaw(${JSON.stringify(o)})`);
const zrzut = async (nazwa) => { const f = join(out, `${P}${nazwa}.png`); await screenshotPng(cdp, f); raport.zrzuty.push(relative(repo, f).replace(/\\/g, '/')); console.log(`  zrzut ${P}${nazwa}.png`); };
const mediana = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[b.length >> 1] : NaN; };

/** Kilka klatek w prawdziwym czasie (wygładzone odczyty, iskry, błyski gasną). */
async function osiadz(ms = 900) { await sleep(ms); await klatki(3); }

try {
  await cdp.send('Page.navigate', { url: `${base}/dema/hologram-okretu.html` });
  const t0 = Date.now();
  for (;;) {
    let s = null;
    try { s = JSON.parse(await ev(`(() => { const h = ${HAK}; return JSON.stringify(h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null); })()`, 20000)); } catch { /* ładuje się */ }
    if (s?.error) throw new Error(`strona: ${s.error}`);
    if (s?.ready) break;
    if (Date.now() - t0 > 120000) throw new Error('strona nie wstała w 120 s');
    await sleep(400);
  }
  raport.gotowoscMs = Date.now() - t0;
  if (!args.panel) await ev(`document.body.classList.add('clean')`);
  const s0 = await stats();
  console.log(`demo gotowe w ${raport.gotowoscMs} ms; pipeline'y sync ${s0.pipelineSync}; błędy ${s0.bledy.length}; płytek pola ${s0.plytek}, krawędzi ${s0.krawedzi}`);

  for (const tr of tryby) {
    if (tr === 'start') { await osiadz(); await zrzut('start'); }
    if (tr === 'warianty') {
      await ustaw({ stan: stanW }); await osiadz(1200);
      for (const w of WARIANTY) { await ustaw({ wariant: w, mysz: [W * 0.60, H * 0.40] }); await osiadz(500); await zrzut(`wariant-${w}-${stanW}`); }
    }
    if (tr === 'stany') {
      for (const s of STANY) { await ustaw({ wariant: wariantS, stan: s }); await osiadz(1400); await zrzut(`stan-${s}-${wariantS}`); raport.stany[s] = await stats(); }
    }
    if (tr === 'duzy') {
      for (const s of STANY) { await ustaw({ wariant: wariantS, stan: s, duzy: true }); await osiadz(1400); await zrzut(`duzy-${s}-${wariantS}`); raport.stany[s] = await stats(); }
      await ustaw({ duzy: false });
    }
    if (tr === 'seria') {
      await ustaw({ wariant: wariantS, stan: stanW, duzy: !!args.duzy }); await osiadz(1200);
      await json(`${HAK}.salwa(${JSON.stringify(args.strona || 'prawa')}, ${JSON.stringify(args.bron || 'ciezka')})`);
      for (let i = 0; i < 8; i++) { await sleep(140); await zrzut(`seria-${i}`); }
      await ustaw({ duzy: false });
    }
    if (tr === 'tla') {
      await ustaw({ wariant: wariantS, stan: stanW });
      for (const t of ['kosmos', 'ziemia']) { await ustaw({ tlo: t }); await osiadz(1600); await zrzut(`tlo-${t}`); }
      await ustaw({ tlo: 'kosmos' });
    }
    if (tr === 'kurs') {
      await ustaw({ wariant: wariantS, stan: stanW, kurs: 'okret' }); await osiadz(1200); await zrzut('kurs-okret');
      await ustaw({ kurs: 'staly' });
    }
    if (tr === 'koszt') {
      await ustaw({ stan: stanW }); await osiadz(1200);
      const W4 = ['dzis', 'jeden', 'dwa', 'gora'], w = Object.fromEntries(W4.map((k) => [k, { cpu: [], holo: [], gpu: [], dCpu: [], dGpu: [] }]));
      // AGENT: wynik zegara GPU wraca po kilkudziesięciu klatkach — liczy się tylko NOWA próbka (`gpuProbki`), a dwie pierwsze
      // po zmianie wariantu przepadają (niosą jeszcze klatki poprzedniego)
      const nowaProbka = async (od, ile) => {
        for (const t = Date.now(); Date.now() - t < 4000; await klatki(4)) { const q = (await stats()).klatka; if (q.gpuProbki >= od + ile) return q; }
        throw new Error('zegar GPU nie oddał próbki w 4 s');
      };
      for (let r = 0; r < 5; r++) {
        const runda = {};
        for (const k of r % 2 ? W4.slice().reverse() : W4) {
          await ustaw({ wariant: k }); await klatki(90);
          let q = await nowaProbka((await stats()).klatka.gpuProbki, 2);
          const c = [], g = [];
          for (let i = 0; i < 5; i++) { q = await nowaProbka(q.gpuProbki, 1); c.push(q.cpuMs); g.push(q.gpuMs); w[k].holo.push(q.hologramMs); }
          w[k].cpu.push(...c); w[k].gpu.push(...g); runda[k] = [mediana(c), mediana(g)];
        }
        for (const k of W4) { w[k].dCpu.push(runda[k][0] - runda.dzis[0]); w[k].dGpu.push(runda[k][1] - runda.dzis[1]); }
      }
      raport.koszt = Object.fromEntries(W4.map((k) => [k, {
        cpuMs: +mediana(w[k].cpu).toFixed(3), hologramCpuMs: +mediana(w[k].holo).toFixed(3), gpuMs: +mediana(w[k].gpu).toFixed(3),
        wiecejCpuMs: +mediana(w[k].dCpu).toFixed(3), wiecejGpuMs: +mediana(w[k].dGpu).toFixed(3), rundyGpu: w[k].dGpu.map((x) => +x.toFixed(2))
      }]));
      for (const k of W4) console.log(`  ${k}: ${JSON.stringify(raport.koszt[k])}`);
    }
  }
  const s1 = await stats();
  raport.koniec = s1;
  const bl = [...s1.bledy, ...L.errors()];
  raport.bledy = bl;
  if (bl.length) { kod = 1; console.log(`BŁĘDY (${bl.length}):`); for (const b of bl.slice(0, 8)) console.log('  ', String(b).slice(0, 700)); }
  if (s1.pipelineSync) { kod = 1; console.log(`PIPELINE'Y W KLATCE: ${s1.pipelineSync}`, s1.pipelineSyncNazwy); }
  console.log(`koniec: ${JSON.stringify({ klatka: s1.klatka, kadlub: s1.kadlub, tarcza: s1.tarcza, widoki: s1.widoki })}`);
} catch (e) {
  kod = 1; raport.blad = String(e?.stack || e);
  console.error('PRZEBIEG:', raport.blad.slice(0, 1500));
  for (const b of L.errors().slice(0, 10)) console.log('  ', String(b).slice(0, 900));
  try { await zrzut('blad'); } catch { /* strona nie odpowiada */ }
} finally {
  clearTimeout(straznik);
  writeFileSync(join(out, `${P}raport.json`), JSON.stringify(raport, null, 1));
  try { await chrome.close(); } catch { /* już zamknięty */ }
  try { await server.close(); } catch { /* już zamknięty */ }
}
process.exit(kod);
