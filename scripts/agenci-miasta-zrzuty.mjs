// scripts/agenci-miasta-zrzuty.mjs
//
// Narzędzie podglądu agentów miasta (`dema/agenci-miasta.html`): kadry i film w jednym Chrome (kolejka na cały komputer).
//   node scripts/agenci-miasta-zrzuty.mjs [--kadry nazwa,nazwa | wszystkie | brak] [--film brak] [--out .tmp/agenci-miasta/podglad] [--port 5671]
// Kadry i ujęcia filmu leżą w `scripts/agenci-miasta-kadry.mjs`. Plik wczytuje się dopiero po dojściu do głosu w kolejce, więc można go
// poprawiać w czasie czekania. Film idzie klatka po klatce (`__agenci.krokFilmu`), dlatego jest gładki także na zajętym komputerze.
// Kod wyjścia 1: błąd strony albo konsoli.
import { mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { attachLogs, evaluate, screenshotPng, sleep, startChrome, startVite, waitFor } from './webgpu/wspolne.mjs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[i + 1]; };
const OUT = arg('out', '.tmp/agenci-miasta/podglad'), W = +arg('w', 1600), H = +arg('h', 900);
mkdirSync(OUT, { recursive: true });
/** Przejazd kamery od `a` do `b` ([x, y, px na metr]) na stronie; skala zmienia się wykładniczo. */
const KAMERA = '(a, b, t) => { t = Math.max(0, Math.min(1, t)); const m = (p, q, f) => p + (q - p) * f, w = t * t * (3 - 2 * t), z = Math.exp(m(Math.log(a[2]), Math.log(b[2]), w)), f = b[2] === a[2] ? w : (((z - a[2]) / (b[2] - a[2])) * b[2]) / z; h.kadr(m(a[0], b[0], f), m(a[1], b[1], f), z); }';
let chrome, serwer, zle = false;
try {
  chrome = await startChrome({ width: W, height: H, webgpu: false, takt: true });
  const { KADRY, FILM } = await import(`./agenci-miasta-kadry.mjs?t=${Date.now()}`), { server, base } = await startVite(+arg('port', 5671));
  serwer = server;
  const { cdp } = chrome, logi = await attachLogs(chrome), js = (k) => evaluate(cdp, `(async () => { const h = __agenci, S = h.S; ${k} })()`);
  const rozmiar = (w, h) => cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  const otworz = async (k) => {
    await cdp.send('Page.navigate', { url: 'about:blank' });
    await cdp.send('Page.navigate', { url: `${base}/dema/agenci-miasta.html?miasto=${k.miasto}&pora=${k.pora}${k.kadr ? `&kadr=${k.kadr.join(',')}` : ''}${k.czysto ? '&czysto=1' : ''}${k.korki ? '&korki=1' : ''}&predkosc=${k.predkosc ?? 1}` });
    await waitFor(cdp, 'window.__agenci?.gotowe || window.__agenci?.blad', 60000, 100);
    const e = await evaluate(cdp, 'window.__agenci?.blad || null'); if (e) throw new Error(e);
  };
  const kadry = arg('kadry', 'wszystkie'), lista = kadry === 'brak' ? [] : kadry === 'wszystkie' ? Object.keys(KADRY) : String(kadry).split(',');
  await rozmiar(W, H);
  for (const nazwa of lista) {
    const k = KADRY[nazwa], t0 = Date.now();
    await otworz(k); await sleep((k.czekaj ?? 1.2) * 1000);
    if (k.po) { const w = await js(k.po); if (w) console.log('  ', nazwa, JSON.stringify(w).slice(0, 300)); await sleep((k.potem ?? 1) * 1000); }
    await screenshotPng(cdp, join(OUT, nazwa + '.png'));
    console.log(nazwa, ((Date.now() - t0) / 1000).toFixed(1) + ' s', JSON.stringify(await js('return { rysunek: +S.msRys.toFixed(2), auta: S.liczby.ruch.auta, piesi: S.liczby.ruch.piesi, stoi: S.liczby.ruch.stoi, krok: +S.liczby.msKroku.toFixed(3), gosp: +S.liczby.msGosp.toFixed(3) };')));
  }
  if (arg('film', '') !== 'brak') {
    const { w, h, naS } = FILM, t0 = Date.now(), plik = join(OUT, 'agenci-miasta.mp4');
    await rozmiar(w, h);
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(naS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '21', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', plik], { stdio: ['pipe', 'inherit', 'inherit'] });
    let klatek = 0;
    for (const u of FILM.ujecia) {
      await otworz({ czysto: 0, ...u, predkosc: 0 });
      const n = Math.round(u.s * naS);
      await js(`const st = window.__st = {}; ${u.start || ''}`);
      for (let i = 0; i < n; i++) {
        await js(`const u = ${i / Math.max(1, n - 1)}, i = ${i}, st = window.__st, kamera = ${KAMERA}; ${u.klatka || ''} await h.krokFilmu(${(typeof u.tempo === 'function' ? u.tempo(i / naS) : u.tempo ?? 1) / naS}, ${1 / naS});`);
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 92, captureBeyondViewport: false });
        if (!ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
        klatek++;
      }
      console.log('ujęcie', u.nazwa, n, 'klatek', ((Date.now() - t0) / 1000).toFixed(0) + ' s');
    }
    ff.stdin.end(); await new Promise((r) => ff.on('close', r));
    console.log('film', plik, klatek, 'klatek', ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  }
  const bl = logi.all().filter((l) => /error|exception/i.test(JSON.stringify(l))); if (bl.length) { zle = true; console.log('LOGI', JSON.stringify(bl).slice(0, 3000)); }
} catch (e) { zle = true; console.error(e.stack || e); } finally { await chrome?.close?.(); await serwer?.close(); }
process.exit(zle ? 1 : 0);
