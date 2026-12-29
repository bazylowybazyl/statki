// Pole odległości okrętu liczy się ok. 0,3 s, więc poza wątkiem strony.
import { poleOdleglosci, polowki } from './poleOdleglosci.js';
import { szumNiebieski } from './szumNiebieski.js';
self.onmessage = ({ data }) => {
  const p = poleOdleglosci(data.T, data.obrys, data.klapy, data.komorek);
  p.dane = polowki(p.dane);
  p.ziarno = szumNiebieski();
  self.postMessage(p, [p.dane.buffer, p.ziarno.buffer]);
};
