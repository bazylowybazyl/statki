// Dane Ziemi z reguł poza wątkiem strony (`daneZiemi.js`). Tablice wracają bez kopii.
import { daneZiemi } from './daneZiemi.js';

self.onmessage = async ({ data: { adres } }) => {
  try { const d = await daneZiemi(adres); self.postMessage({ d }, Object.values(d).map(t => t.buffer)); } catch (e) { self.postMessage({ blad: String(e?.stack || e) }); }
};
