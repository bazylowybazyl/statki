// Bilet w kolejce Chrome: czeka na miejsce, a dopiero potem wczytuje scenariusz, więc plik można poprawiać w czasie czekania.
//   node scripts/webgpu/bilet.mjs --scenariusz .tmp/x.mjs [--width 2560 --height 1440]
// Scenariusz eksportuje `default async ({ cdp, base, logi, args, narzedzia })` i oddaje raport do wypisania. Trzyma miejsce, więc ma być krótki.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import * as narzedzia from './wspolne.mjs';

const args = narzedzia.parseArgs(), chrome = await narzedzia.startChrome({ width: Number(args.width || 2560), height: Number(args.height || 1440), takt: true });
const { server, base } = await narzedzia.startVite(Number(args.port || 5523)), logi = await narzedzia.attachLogs(chrome);
let kod = 0;
try {
  const { default: scenariusz } = await import(pathToFileURL(resolve(args.scenariusz)).href + '?t=' + Date.now());
  console.log(JSON.stringify(await scenariusz({ cdp: chrome.cdp, base, logi, args, narzedzia }), null, 1));
  if (logi.errors().length) { kod = 1; console.log(logi.errors().slice(0, 6).map(b => String(b).slice(0, 1500)).join('\n')); }
} catch (e) { kod = 1; console.log(String(e.stack || e)); }
await chrome.close(); await server.close();
process.exit(kod);
