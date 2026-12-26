// Dane Merkurego, Luny i Wenus z reguł poza wątkiem strony (`daneRegolitu.js`). Tablice wracają bez kopii.
import { daneRegolitu } from './daneRegolitu.js';

self.onmessage = async ({ data: { nazwa, adres, profil } }) => {
  try { const d = await daneRegolitu(nazwa, adres, profil); self.postMessage({ d }, [...new Set(Object.values(d).map(t => t.buffer))]); } catch (e) { self.postMessage({ blad: String(e?.stack || e) }); }
};
