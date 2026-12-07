// dema/warp-tunel-obraz/zrzuty.mjs — zrzuty i pomiary dema „Tunel wg obrazów” (headless Chrome z GPU przez CDP, własny Vite,
// bez dźwięku). Klatki wirtualne dema (window.__tunel.frames / until — rysunek tylko ostatniej klatki serii).
//
//   node dema/warp-tunel-obraz/zrzuty.mjs [--rozmiar 1920x1080] [--out .tmp/warp-tunel-obraz/zrzuty] [--tylko wzory,serie,kamery]
//        [--port 5203] [--kursy gora,prawo,dol] [--naped warp_mk2]
//
// Etapy: wzory (ujęcia jak trzy obrazy-wzory: lot ↗, okno →, wyjście ↘), serie (fazy skoku dla kursów), kamery (z góry),
// zakrety (trzy tryby zakrętów w tej samej chwili), czas (planeta w kadrze — Mk I / II / III). Raport: raport.json (stany,
// błędy konsoli, pipeline'y).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, sleep, screenshotPng, repo } from '../../scripts/webgpu/wspolne.mjs';

const args = parseArgs();
const [W, H] = (args.rozmiar || '1920x1080').split('x').map(Number);
const out = resolve(repo, args.out || `.tmp/warp-tunel-obraz/zrzuty-${W}x${H}`);
mkdirSync(out, { recursive: true });
const only = args.tylko ? String(args.tylko).split(',') : null;
const want = (k) => !only || only.includes(k);
const kursy = args.kursy ? String(args.kursy).split(',') : ['gora', 'prawo', 'dol'];

// Pipeline'y renderu tworzone SYNCHRONICZNIE (bez obietnicy — nikt ich nie rozgrzał): hak jak w narzędziach gry
// (scripts/webgpu/grafika-gra.mjs). `gotowe` — znacznik chwili gotowości dema (po rozgrzewce): po nim ma być 0.
const PIPE_HOOK = `(() => {
  const R = { pipes: [], mark: -1 };
  const name = (m, o) => ((m && m.name) || (m && m.type) || '?') + ' @ ' + ((o && o.name) || (o && o.type) || '?');
  const hook = setInterval(() => {
    const r = window.__tunel && window.__tunel.core && window.__tunel.core.renderer;
    const pu = r && r.backend && r.backend.pipelineUtils;
    if (!pu) return;
    clearInterval(hook);
    const render = pu.createRenderPipeline;
    pu.createRenderPipeline = function (ro, promises) {
      if (R.pipes.length < 16384) R.pipes.push({ sync: !promises, nazwa: name(ro && ro.material, ro && ro.object) });
      return render.call(this, ro, promises);
    };
  }, 5);
  window.__pipeRec = R;
})();`;
const { server, base } = await startVite(Number(args.port || 5203));
const chrome = await startChrome({ width: W, height: H });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 240000) => evaluate(cdp, e, t);
const report = { rozmiar: `${W}x${H}`, base, zrzuty: {}, bledy: [] };
let nr = 0;

async function shot(name, extra = null) {
  const file = `${String(nr++).padStart(2, '0')}-${name}.png`;
  await screenshotPng(cdp, join(out, file));
  const st = await ev('JSON.stringify(window.__tunel.state())');
  report.zrzuty[file] = { ...JSON.parse(st), ...(extra || {}) };
  const s = report.zrzuty[file];
  console.log(file, s.faza, `v=${Math.round(s.v)}`, `okno=${(s.open || 0).toFixed(2)}`, `amp=${Math.round(s.amp || 0)}`, `yaw=${((s.yaw || 0) * 57.3).toFixed(1)}°`);
}
/** Ustawienia + skok od nowa; cond — warunek na stanie (tekst funkcji), potem rysunek. */
async function scene(set, cond, limit = 40) {
  await ev(`window.__tunel.set(${JSON.stringify(set)})`);
  await ev('window.__tunel.restart()');
  await ev(`window.__tunel.until(${cond}, ${limit})`);
}
async function warmTextures(ms = 6000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { await ev('window.__tunel.frames(1)'); await sleep(120); }
}

try {
  const url = `${base}/dema/warp-tunel-obraz.html?test=1`;
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: PIPE_HOOK });
  await cdp.send('Page.navigate', { url });
  const ok = await waitFor(cdp, 'window.__tunel && (window.__tunel.ready || window.__tunel.errors.length > 0 || window.__tunel.blad)', 240000);
  if (!ok) throw new Error('demo nie wstało');
  const err0 = await ev('JSON.stringify(window.__tunel.errors)');
  if (err0 !== '[]') console.log('błędy startu:', err0);
  await ev('window.__pipeRec.mark = window.__pipeRec.pipes.length');
  await ev('window.__tunel.set({ panel: "ukryty" })');
  await warmTextures(Number(args.rozgrzewka || 7000));

  if (want('wzory')) {
    // 1) LOT jak tunel-lot.png: kurs ↗, w próżni (bez planety), pełne zakręty
    await scene({ kurs: 'skos', trasa: 'proznia', zakrety: 'plynie', kamera: 'pochylona', naped: 'warp_mk2' }, 's => s.faza === "flight" && s.kickAge > 3.4');
    await shot('wzor-lot-skos');
    await ev('window.__tunel.until(s => s.kickAge > 4.6)');
    await shot('wzor-lot-skos-b');
    // 2) OKNO jak tunel-okno.png: kurs →, przelot przy planecie, największe otwarcie
    await scene({ kurs: 'prawo', trasa: 'planeta' }, 's => s.faza === "flight" && s.open > 0.97');
    await ev('window.__tunel.until(s => s.winU < 400 || s.open < 0.9, 8)');
    await shot('wzor-okno-prawo');
    // 3) WYJŚCIE jak tunel-wyjscie.png: kurs ↘, chwila tuż po zdarzeniu przylotu
    await scene({ kurs: 'skosDol', trasa: 'planeta' }, 's => s.tearAge !== null && s.tearAge > 0.06');
    await shot('wzor-wyjscie-skosdol');
    await ev('window.__tunel.until(s => s.tearAge > 0.3)');
    await shot('wzor-wyjscie-skosdol-b');
  }

  if (want('serie')) {
    for (const kurs of kursy) {
      await scene({ kurs, trasa: 'planeta', zakrety: 'plynie', kamera: 'pochylona' }, 's => s.faza === "charge"');
      await ev('window.__tunel.until(s => s.faza === "charge" && s.charge01 > 0.6)');
      await shot(`${kurs}-1-ladowanie`);
      await ev('window.__tunel.until(s => s.faza === "flight" && s.kickAge > 0.1)');
      await shot(`${kurs}-2-kop`);
      await ev('window.__tunel.until(s => s.kickAge > 0.3)');
      await shot(`${kurs}-3-kop-b`);
      await ev('window.__tunel.until(s => s.kickAge > 2.4)');
      await shot(`${kurs}-4-lot`);
      await ev('window.__tunel.until(s => s.open > 0.5)');
      await shot(`${kurs}-5-okno-wejscie`);
      await ev('window.__tunel.until(s => s.open > 0.97)');
      await ev('window.__tunel.until(s => s.winU < 400 || s.open < 0.9, 8)');
      await shot(`${kurs}-6-okno`);
      await ev('window.__tunel.until(s => s.open < 0.3 && s.factor > 0.5)');
      await shot(`${kurs}-7-okno-wyjscie`);
      await ev('window.__tunel.until(s => s.faza === "exit")');
      await shot(`${kurs}-8-wyjscie-start`);
      await ev('window.__tunel.until(s => s.tearAge !== null && s.tearAge > 0.04)');
      await shot(`${kurs}-9-przylot`);
      await ev('window.__tunel.until(s => s.tearAge > 0.35)');
      await shot(`${kurs}-10-przylot-b`);
      await ev('window.__tunel.until(s => s.tearAge > 1.6)');
      await shot(`${kurs}-11-po`);
    }
  }

  if (want('kamery')) {
    for (const kurs of ['skos', 'prawo']) {
      await scene({ kurs, trasa: 'planeta', kamera: 'zgory' }, 's => s.faza === "flight" && s.kickAge > 2.4');
      await ev('window.__tunel.frames(30)');
      await shot(`zgory-${kurs}-lot`);
      await ev('window.__tunel.until(s => s.open > 0.97)');
      await shot(`zgory-${kurs}-okno`);
    }
    await ev('window.__tunel.set({ kamera: "pochylona" })');
  }

  if (want('zakrety')) {
    for (const z of ['plynie', 'prosto', 'prosty']) {
      await scene({ kurs: 'skos', trasa: 'proznia', zakrety: z }, 's => s.faza === "flight" && s.kickAge > 3.8');
      await shot(`zakrety-${z}`);
    }
    await ev('window.__tunel.set({ zakrety: "plynie" })');
  }

  if (want('czas')) {
    report.czas = {};
    for (const naped of ['warp_mk1', 'warp_mk2', 'warp_mk3']) {
      for (const zw of ['gra', 'glebsze']) {
        await scene({ kurs: 'prawo', trasa: 'planeta', naped, zwolnienie: zw }, 's => s.tearAge !== null && s.tearAge > 0.1', 60);
        const st = JSON.parse(await ev('JSON.stringify(window.__tunel.state())'));
        report.czas[`${naped}/${zw}`] = +st.planetInFrame.toFixed(2);
        console.log('planeta w kadrze', naped, zw, st.planetInFrame.toFixed(2), 's');
      }
    }
    await ev('window.__tunel.set({ naped: "warp_mk2", zwolnienie: "gra" })');
  }

  if (want('panel')) {
    await ev('window.__tunel.set({ panel: "widoczny", kurs: "skos", trasa: "planeta" })');
    await ev('window.__tunel.until(s => s.faza === "flight" && s.kickAge > 2.5)');
    await shot('panel');
  }

  report.pipeline = await ev(`(() => {
    const P = window.__pipeRec; const s = window.__tunel.core.warmup?.stats;
    const after = P.pipes.slice(Math.max(0, P.mark));
    return { wszystkie: P.pipes.length, syncPrzedGotowoscia: P.pipes.slice(0, Math.max(0, P.mark)).filter((p) => p.sync).length,
      syncWBiegu: after.filter((p) => p.sync).length, syncWBieguLista: after.filter((p) => p.sync).map((p) => p.nazwa).slice(0, 20),
      ciezkiePoFlush: (s?.ciezkie || []).filter((c) => c.poFlush).map((c) => c.nazwa + ' / ' + c.obiekt + ' ' + c.ms + ' ms') };
  })()`).catch((e) => ({ blad: String(e) }));
  console.log("pipeline'y:", JSON.stringify(report.pipeline));
  report.bledy = logs.errors();
  report.bledyStrony = JSON.parse(await ev('JSON.stringify(window.__tunel.errors)'));
  report.logi = logs.all().filter((l) => !l.startsWith('[log:verbose')).slice(-60);
  console.log('błędy:', report.bledy.length + report.bledyStrony.length, [...report.bledy, ...report.bledyStrony].slice(0, 8).join('\n'));
} finally {
  writeFileSync(join(out, 'raport.json'), JSON.stringify(report, null, 2) + '\n');
  await chrome.close();
  await server.close();
}
process.exit((report.bledy?.length || report.bledyStrony?.length) ? 1 : 0);
