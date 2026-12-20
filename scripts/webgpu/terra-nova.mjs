// W PowerShell przed uruchomieniem ustaw lokalnie $env:HULLFALL_CHROME_MAX='1'.
// node scripts/webgpu/terra-nova.mjs [--out .tmp/terra-nova] [--kadry ...] [--pory ...] [--szybko] [--tn] [--ileLot 540]
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { startVite, startChrome, attachLogs, evaluate, waitFor, screenshotPng, parseArgs, repo, writeJson } from './wspolne.mjs';

const args = parseArgs();
const out = resolve(repo, args.out || '.tmp/terra-nova');
mkdirSync(out, { recursive: true });
const kadry = String(args.kadry || 'blisko,atlas,daleko,wezel,brzeg,lot,tarasy,obwod').split(',');
const pory = String(args.pory || 'dzien,noc').split(',');
const { server, base } = await startVite(+(args.port || 5487));
const chrome = await startChrome({ width: 1600, height: 900 });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = s => evaluate(cdp, s, 120000);
const raport = { rozmiar: [1600, 900], kadry: [], sesje: [] };
try {
  for (const wersja of (args.szybko || args.tn ? ['tn'] : ['halo', 'tn'])) {
    const start = Date.now();
    await cdp.send('Page.navigate', { url: base + '/dema/terra-nova.html?zrzut=1' + (wersja === 'halo' ? '&baza=1' : '') });
    if (!await waitFor(cdp, 'window.__terraNova?.gotowe || window.__terraNova?.bledy.length', 140000))
      throw new Error('Nie udało się uruchomić sceny. ' + await ev('document.body.innerText'));
    const bledy = await ev('window.__terraNova.bledy');
    if (bledy.length) throw new Error(bledy.slice(0, 3).join('\n'));
    const sesja = { wersja, startMs: Date.now() - start };
    raport.sesje.push(sesja);
    console.log(wersja, sesja.startMs, await ev('window.__terraNova.ring.stats.miastoTN'));
    await ev('window.__terraNova.czekaj(45)');
    for (const pora of pory) for (const kadr of kadry) {
      const pomiar = await ev(`(async () => {
        const a = window.__terraNova, c = window.Core3D;
        a.kadrNa(${JSON.stringify(kadr)}, ${JSON.stringify(pora)});
        await a.czekaj(${args.szybko ? 10 : 40});
        const gpu = [], cpu = [], ring = [], r = [], t = [], bajty = [], liczba = [], f0 = c.gpuFrameId;
        const q = c.renderer.backend.device.queue, zapisz = q.writeBuffer;
        let b = 0, l = 0;
        q.writeBuffer = function(cel, offset, dane, od, n) {
          b += n === undefined ? dane.byteLength - (od || 0) * (dane.BYTES_PER_ELEMENT || 1) : n * (dane.BYTES_PER_ELEMENT || 1);
          l++;
          return zapisz.call(this, cel, offset, dane, od, n);
        };
        if (a.kadr.startsWith('lot')) a.lot = a.kadr === 'lot' ? 8 : 4;
        for (let i = 0; i < ${args.szybko ? 8 : kadr.startsWith('lot') ? Math.min(900, Number(args.ileLot || 180)) : 180}; i++) {
          await a.czekaj(1);
          cpu.push(a.cpu); ring.push(a.ringMs);
          bajty.push(b); liczba.push(l); b = l = 0;
          const info = c.lastFrameRenderInfo?.total;
          if (info) { r.push(info.calls); t.push(info.triangles); }
        }
        a.lot = false;
        q.writeBuffer = zapisz;
        const f1 = c.gpuFrameId;
        for (let i = 0; i < 80 && c.gpuFrameMsOf(f1 - 1) === -2; i++) await a.czekaj(4);
        for (let f = f0; f < f1; f++) {
          const ms = c.gpuFrameMsOf(f);
          if (ms > 0) gpu.push(ms);
        }
        const przebieg = a.kadr.startsWith('lot') ? { cpu: cpu.slice(), ring: ring.slice(), bajty: bajty.slice(), liczba: liczba.slice() } : null;
        const med = a => a.sort((x, y) => x - y)[a.length >> 1] ?? null;
        const p95 = a => a[Math.floor(a.length * 0.95)] ?? null;
        const p99 = a => a[Math.floor(a.length * 0.99)] ?? null;
        const srednia = a => a.reduce((x, y) => x + y, 0) / a.length;
        return { gpu: med(gpu), cpu: med(cpu), ring: med(ring), rysunki: med(r), trojkaty: med(t),
          gpu95: p95(gpu), cpu95: p95(cpu), ring95: p95(ring),
          cpu99: p99(cpu), ring99: p99(ring), cpuSr: srednia(cpu), writeB: med(bajty),
          writeB95: p95(bajty), writeB99: p99(bajty), writeBSr: srednia(bajty), wywolania: med(liczba), wywolania95: p95(liczba),
          probki: gpu.length, klatki: f1 - f0, miasto: a.ring.stats.miastoTN, przebieg };
      })()`);
      if (pomiar.przebieg) writeJson(join(out, [wersja, kadr, pora].join('-') + '.json'), pomiar.przebieg);
      delete pomiar.przebieg;
      await screenshotPng(cdp, join(out, [wersja, kadr, pora].join('-') + '.png'));
      raport.kadry.push({ wersja, kadr, pora, ...pomiar });
      if (!args.szybko && pomiar.probki < 90) {
        console.error('Za mało rozliczonych klatek GPU', pomiar.probki);
        process.exitCode = 1;
      }
      console.log(kadr, pora, 'GPU', pomiar.gpu, 'CPU', pomiar.cpu, 'rysunki', pomiar.rysunki, 'trójkąty', pomiar.trojkaty, pomiar.miasto?.lod);
      writeJson(join(out, 'raport.json'), raport);
    }
    Object.assign(sesja, await ev('({sync:__terraNova.sync, bledy:__terraNova.bledy})'));
    if (sesja.sync.length || sesja.bledy.length) { console.error(sesja); process.exitCode = 1; }
  }
} catch (e) {
  raport.blad = String(e.stack || e);
  console.error(raport.blad, chrome.logs.slice(-5));
  process.exitCode = 1;
} finally {
  raport.konsola = logs.errors();
  if (raport.konsola.length) { console.error(raport.konsola.slice(0, 3)); process.exitCode = 1; }
  writeJson(join(out, 'raport.json'), raport);
  await chrome.close();
  await server.close();
}
