// Pomiar dźwięku otoczenia na prawdziwym Web Audio (Chrome bez okna, szybciej niż w czasie rzeczywistym): ton przy mijaniu, echo kanału, poziomy blachy i szkła.
//   node scripts/dzwiek-otoczenia-pomiar.mjs [--out .tmp/dzwiek-otoczenia]     wynik.json i próbki WAV do odsłuchu; kod wyjścia 1, gdy ton albo poziom się nie zgadza
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { evaluate, parseArgs, repo, startChrome, startStaticServer } from './webgpu/wspolne.mjs';

const out = resolve(repo, parseArgs().out || '.tmp/dzwiek-otoczenia'); mkdirSync(out, { recursive: true });
const srv = await startStaticServer(0), chrome = await startChrome({ width: 400, height: 300, webgpu: false });
let kod = 0;
try {
  await chrome.cdp.send('Page.navigate', { url: srv.base + '/public/sounds/zderzenia/nagrania.json' }); await new Promise((r) => setTimeout(r, 600));
  const { wynik: w, probki } = await evaluate(chrome.cdp, `import('/scripts/dzwiek-otoczenia-strona.js').then((m) => m.pomiar())`, 100000); writeFileSync(join(out, 'wynik.json'), JSON.stringify(w, null, 1)); for (const [n, b] of Object.entries(probki)) writeFileSync(join(out, n + '.wav'), Buffer.from(b, 'base64')); console.log(JSON.stringify(w, null, 1));
  const zle = []; if (Math.abs(w.ton.przed - w.ton.powinno[0]) > 12 || Math.abs(w.ton.po - w.ton.powinno[1]) > 12) zle.push('ton'); if (w.ton.skokNa40ms > 45) zle.push('ton skacze'); if (w.przelot.szczyt > -.5 || w.blachy.szczyt > -.5) zle.push('przester'); if (w.echo.pierwsze < w.echo.miedzy + 3) zle.push('echo'); if (w.blachy.blad.length || !(w.nagran > 80)) zle.push('nagrania');
  if (zle.length) { console.error('NIE ZGADZA SIĘ:', zle.join(', ')); kod = 1; }
} finally { await chrome.close(); srv.close?.(); }
process.exit(kod);
