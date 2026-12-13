// Demo „okręt na szkielecie z płytami” — worker liczenia widoczności belek (`widocznoscBelek.js`): strona startuje bez
// czekania (Atlas ~0,8 s, cztery okręty ~1,7 s procesora), do wyniku rysuje wszystkie połówki belek jak dawniej.
import { widocznoscBelek } from './widocznoscBelek.js';

self.onmessage = (ev) => {
  const { id, sz, com, traf, ukryte, mapa, distWew } = ev.data;
  try {
    const w = widocznoscBelek(sz, com, traf, { ukryty: (o) => ukryte[o] === 1, mapa, objetosc: { distWew } });
    self.postMessage({ id, widoczna: w.widoczna, zasStart: w.zasStart, zas: w.zas, licz: w.licz, sterczace: w.sterczace, nPol: w.nPol },
      [w.widoczna.buffer, w.zasStart.buffer, w.zas.buffer]);
  } catch (e) { self.postMessage({ id, blad: String(e?.stack || e) }); }
};
