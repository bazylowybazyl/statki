// Odczyt paczki modelu z bliska poza klatką strony (`wczytajTuzTn` w `budowleTn.js`): ćwierć miliona wierzchołków na wątku strony to szarpnięcie.
import { rozpakujTnm } from './paczkaTn.js';
import { podzielDom } from '../../src/game/cityBuilder/wyposazenieDomu.js';

self.onmessage = async ({ data: { nr, adres, ruchOd, mnoznik, podzial } }) => {
  try {
    const odp = await fetch(adres);
    if (!odp.ok) throw new Error(`HTTP ${odp.status}`);
    const t = await rozpakujTnm(await odp.arrayBuffer(), { ruchOd, mnoznik });
    // ciąg budowy (`ciagBudowy3D.js`): które trójkąty to konstrukcja, a które wyposażenie
    if (podzial) t.podzial = podzielDom({ ...podzial, pos: t.pos, rola: (i) => t.fl[7 * i + 2], idx: t.idx });
    self.postMessage({ nr, t }, [t.pos, t.nor, t.fl, t.kol, t.u1, t.idx, t.para].filter(Boolean).map((a) => a.buffer));
  } catch (e) { self.postMessage({ nr, blad: String(e?.message || e) }); }
};
