// Bryły silników poza wątkiem strony: pełna z zasłonięciem otoczenia liczy się ~1,5 s. Wejście { rodzaje, detale }, wyjście: jedna wiadomość na poziom.
import { brylaGondoli } from './bryly.js';
import { brylaSkrzydla } from './brylySkrzydla.js';
import { brylaBoczna } from './brylaBoczna.js';

const BRYLY = { gondola: brylaGondoli, skrzydlo: brylaSkrzydla, boczny: brylaBoczna };
self.onmessage = ({ data }) => {
  try {
    for (const rodzaj of data.rodzaje) for (const detal of data.detale) {
      const d = BRYLY[rodzaj]({ detal });
      self.postMessage({ rodzaj, detal, d }, [d.position, d.normal, d.uv, d.aCz, d.aStan, d.index].map((a) => a.buffer));
    }
    self.postMessage({ koniec: true });
  } catch (e) { self.postMessage({ blad: String(e?.message || e) }); }
};
