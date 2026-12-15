// Zrzuty i pomiar dema `dema/ring-miasto.html` (ring Ziemi z zabudową city buildera): kadry z bliska / jak w grze / z daleka,
// dzień i noc, zabudowa nowa i dawna w TYM SAMYM kadrze, czas GPU (mediana Core3D.gpuFrameMs) i rysunki klatki.
//   node scripts/webgpu/ring-miasto-zrzuty.mjs [--out .tmp/ring-miasto] [--rozm 1600x900] [--kadry blisko,srednio,daleko]
//     [--pory dzien,noc] [--skala 1] [--port 5412]
// Wyjście: <out>/<kadr>-<pora>-<nowa|dawna>.png, raport.json (pomiary, błędy konsoli, pipeline'y synchroniczne po starcie).
// Kod wyjścia 1: błąd startu, błędy konsoli albo pipeline'y kompilowane w klatce.
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { startVite, startChrome, attachLogs, evaluate, waitFor, sleep, screenshotPng, parseArgs, repo, writeJson } from './wspolne.mjs';

const args = parseArgs();
const out = resolve(repo, args.out || '.tmp/ring-miasto');
mkdirSync(out, { recursive: true });
const [width, height] = String(args.rozm || '1600x900').split('x').map(Number);
const kadry = String(args.kadry || 'detal,blisko,srednio,daleko').split(',');
const pory = String(args.pory || 'dzien,noc').split(',');
const skala = Number(args.skala || 1.5);
const { server, base } = await startVite(Number(args.port || 5412));
const chrome = await startChrome({ width, height });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (s, t = 180000) => evaluate(cdp, s, t);
const raport = { rozmiar: [width, height], skala, kadry: [] };
try {
  await cdp.send('Page.navigate', { url: `${base}/dema/ring-miasto.html?zrzut=1&skala=${skala}&zabudowa=nowa&pora=dzien` });
  if (!await waitFor(cdp, '!!(window.__ringMiasto?.ready || window.__ringMiasto?.error)', 400000)) throw new Error('demo nie wystartowało');
  const err = await ev('window.__ringMiasto.error');
  if (err) throw new Error(`demo: ${err}`);
  await ev('window.Core3D.gpuTimerSampleEvery = 1; true');
  // kolejka rozgrzewki Core3D (wpisy 'after' innych modułów) kompiluje w tle po starcie — pomiar dopiero po niej
  const tW = Date.now();
  await waitFor(cdp, '!window.Core3D.warmup.busy', 240000, 500);
  await ev('window.__ringMiasto.runFrames(120)');
  raport.rozgrzewkaPoStarcieS = (Date.now() - tW) / 1000;
  raport.start = await ev('window.__ringMiasto.stats()');
  const mierz = (ms = 1000) => ev(`(async () => {
    const c = window.Core3D, g = [], r = [], t = [];
    const t0 = performance.now();
    while (performance.now() - t0 < ${ms}) {
      await window.__ringMiasto.runFrames(1);
      if (c.gpuFrameMs > 0) g.push(c.gpuFrameMs);
      const ri = c.lastFrameRenderInfo?.total;
      if (ri) { r.push(ri.calls); t.push(ri.triangles); }
    }
    const med = (a) => { a = a.slice().sort((x, y) => x - y); return a.length ? a[a.length >> 1] : null; };
    const st = window.__ringMiasto.stats(); return { gpuMs: med(g), probek: g.length, klatekNaS: g.length / (${ms} / 1000), cpu: st.klatka, rysunki: med(r), trojkaty: med(t), miasto: st.miasto };
  })()`);
  const med = (a) => { a = a.filter((x) => x != null).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : null; };
  for (const pora of pory) {
    for (const kadr of kadry) {
      const wiersz = { kadr, pora, serie: { nowa: [], dawna: [] } };
      // pomiar naprzemienny (A, B, A, B…) w tym samym kadrze — GPU dzielone z innymi programami szumi
      await ev(`window.__ringMiasto.ustaw({ pora: '${pora}', kadr: '${kadr}' })`);
      for (let k = 0; k < 3; k++) {
        for (const zab of ['nowa', 'dawna']) {
          await ev(`window.__ringMiasto.ustaw({ zabudowa: '${zab}' })`);
          await ev('window.__ringMiasto.runFrames(20)');
          wiersz.serie[zab].push(await mierz(900));
        }
      }
      for (const zab of ['nowa', 'dawna']) {
        const S = wiersz.serie[zab];
        wiersz[zab] = { gpuMs: med(S.map((x) => x.gpuMs)), klatekNaS: med(S.map((x) => x.klatekNaS)), cpuKlatkaMs: med(S.map((x) => x.cpu.cpuKlatkaMs)), cpuMiastoMs: med(S.map((x) => x.cpu.cpuMiastoMs)), cpuRenderMs: med(S.map((x) => x.cpu.cpuRenderMs)), rysunki: med(S.map((x) => x.rysunki)), trojkaty: med(S.map((x) => x.trojkaty)), miasto: S[S.length - 1].miasto };
        await ev(`window.__ringMiasto.ustaw({ zabudowa: '${zab}' })`);
        await ev('window.__ringMiasto.runFrames(30)');
        await sleep(300);
        await screenshotPng(cdp, join(out, `${kadr}-${pora}-${zab}.png`));
      }
      raport.kadry.push(wiersz);
      const n = wiersz.nowa, d = wiersz.dawna;
      console.log(`${kadr}/${pora}: GPU ${d.gpuMs?.toFixed(2)} → ${n.gpuMs?.toFixed(2)} ms, kl/s ${d.klatekNaS?.toFixed(0)} → ${n.klatekNaS?.toFixed(0)}, CPU klatki ${d.cpuKlatkaMs} → ${n.cpuKlatkaMs} (miasto ${n.cpuMiastoMs}, render ${d.cpuRenderMs} → ${n.cpuRenderMs}) ms, rysunki ${d.rysunki} → ${n.rysunki}, trójkąty ${(d.trojkaty / 1e6).toFixed(2)} → ${(n.trojkaty / 1e6).toFixed(2)} mln, budynki w kadrze ${n.miasto.widoczne} (bl ${n.miasto.blisko}, dal ${n.miasto.daleko}, br ${n.miasto.bryla})`);
      writeJson(join(out, 'raport.json'), raport);
    }
  }
  raport.koniec = await ev('window.__ringMiasto.stats()');
  if (raport.koniec.pipelineSync > 0) { console.error(`pipeline'y w klatce: ${raport.koniec.pipelineSync}`, raport.koniec.pipelineSyncNazwy); process.exitCode = 1; }
  if (raport.koniec.bledy.length) { console.error('błędy strony:', raport.koniec.bledy.slice(0, 5)); process.exitCode = 1; }
} catch (e) { raport.fatal = String(e.stack || e); console.error(raport.fatal); process.exitCode = 1; }
finally {
  raport.konsola = logs.errors();
  if (raport.konsola.length) { console.error('konsola:', raport.konsola.slice(0, 5)); process.exitCode = 1; }
  writeJson(join(out, 'raport.json'), raport);
  await chrome.close();
  await server.close();
}
