// Uproszczony model budynku do światła miasta. Średnio 6 ms, najcięższy 60 ms, więc nie w klatce.
import { modelSwiatla } from '../../src/game/cityBuilder/swiatloMiasta.js';
const czytnik = ({ pos, idx, fl, kol }) => ({ pos, idx, ...(fl ? {
  rola: (v) => Math.floor(fl[v * 7 + 2] + 0.5) % 32, wewn: (v) => fl[v * 7 + 2] >= 31.5,
  par: (v, o) => { o[0] = fl[v * 7 + 4]; o[1] = fl[v * 7 + 5]; o[2] = fl[v * 7 + 6]; }, kol: (v, o) => { o[0] = kol[v * 4] / 255; o[1] = kol[v * 4 + 1] / 255; o[2] = kol[v * 4 + 2] / 255; }
} : {}) });
self.onmessage = ({ data: { nazwa, bryla, swiatlo, gotowe } }) => {
  const t = performance.now(), m = modelSwiatla({ bryla: czytnik(bryla), swiatlo: swiatlo && czytnik(swiatlo), gotowe });
  self.postMessage({ nazwa, m, ms: performance.now() - t }, [m.wys.buffer, m.zrodla.buffer]);
};
