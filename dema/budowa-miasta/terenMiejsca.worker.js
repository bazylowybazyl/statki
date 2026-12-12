// Worker strony budowy (start z orbity): MAPA TERENU wybranego miejsca planety poza wątkiem strony — generator
// (`planetGenTerrainMap.js`, czysty JS; 1024 px ~2 s, 2048 px ~6–8 s), pokrycie RGBA8 dla materiału gruntu, średnia barwa
// lądu i środek miasta (suchy punkt przy środku mapy — przy rzece). Środek podany w wiadomości (`srodek` z mapy
// mniejszej) zostaje — miasto nie przeskakuje, gdy dochodzi mapa ostrzejsza.
import { generateTerrainMap } from '../../src/3d/planetGen/planetGenTerrainMap.js';
import { pakujPokrycie, sredniaBarwa, srodekMiasta, zapiszOdlegloscBrzegu } from './miejscePlanety.js';

self.onmessage = (ev) => {
  const { id, opts, srodek = null } = ev.data;
  try {
    const t0 = performance.now();
    const m = generateTerrainMap({ ...opts, normalneTerenu: true });
    const n = m.size;
    const pokrycie = pakujPokrycie(m.cover, n);
    zapiszOdlegloscBrzegu(m.albedo, m.cover, n);
    // R i G to woda i las. W wolnych kanałach materiału miasta mieści się relief, bez trzeciej mapy.
    for (let i = 0; i < n * n; i++) {
      pokrycie[i * 4 + 2] = m.normalXY[i * 2];
      pokrycie[i * 4 + 3] = m.normalXY[i * 2 + 1];
    }
    const srednia = sredniaBarwa(m.albedo, m.cover, n);
    const sm = srodek || srodekMiasta(m.cover, n, m.cellM);
    const height = m.height instanceof Float32Array ? m.height : Float32Array.from(m.height || []);
    self.postMessage({
      id, n, cellM: m.cellM, extentKm: m.extentKm, veg: m.veg, river: m.riverStyle, srednia, srodek: sm, ms: Math.round(performance.now() - t0),
      albedo: m.albedo.buffer, pokrycie: pokrycie.buffer, cover: m.cover.buffer, height: height.buffer
    }, [m.albedo.buffer, pokrycie.buffer, m.cover.buffer, height.buffer]);
  } catch (e) {
    self.postMessage({ id, error: String((e && e.message) || e) });
  }
};
