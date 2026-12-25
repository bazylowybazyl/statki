// Reguły Ziemi na karcie: te same wzory co w podglądzie na procesorze, z liczbami z plików `earth_rzezba.bin`, `earth_lot.bin` i `earth_lot_maski.bin`.
import * as TSL from 'three/tsl';
import { bezProbnika, daneRegul, polePlanety } from '../planetaReguly/daneRegul.js';
import { poleProwincji, regulyZiemi } from './regulyZiemi.js';
import { cechyZiemi, warstwyZiemi } from '../../game/planeta21/ziemiaDane.js';
import { rozpakujRzezbe } from '../../game/planeta21/rzezbaPomiaru.js';
import { rzezbaKarty } from '../../../dema/planeta-seamless/daneKarty.js';

const { texture, vec4, float } = TSL, R = 6371000, KATALOG = 'assets/planety/solar/earth/';

async function rozpakuj(plik) {
  const p = await fetch(KATALOG + plik);
  if (!p.ok) throw new Error(`Dane Ziemi ${plik} · ${p.status}`);
  return new Response(p.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

export function zestawZiemi() {
  const dane = daneRegul(R), cechy = polePlanety('Ziemia — cechy gruntu', 2048, 1024), prowincje = polePlanety('Ziemia — prowincje', 512, 256);
  const maski = polePlanety('Ziemia — drogi i odkrywki', 4096, 2048, { filtr: false });
  dane.tekstury.push(cechy, prowincje, maski);
  dane.cechy = uv => texture(cechy, uv, float(0));
  dane.prowincje = uv => texture(prowincje, uv, float(0));
  dane.maski = uv => { const m = bezProbnika(maski, uv).toVar(); return vec4(m.xy.mul(255).sub(128).div(127), m.z, m.w.mul(255).sub(128).div(127)); };
  const { grunt, noc } = regulyZiemi(TSL, dane);
  let wczytane = null;
  return { dane, grunt, noc, tekstury: dane.tekstury,
    /** Pliki → karta, raz na stronę. */
    wczytaj: () => wczytane ??= Promise.all([rozpakuj('earth_rzezba.bin'), rozpakuj('earth_lot.bin'), rozpakuj('earth_lot_maski.bin')]).then(([a, b, c]) => {
      const wloz = (t, d) => { t.image.data = d; t.needsUpdate = true; };
      dane.wczytaj(rzezbaKarty(rozpakujRzezbe(a).rzezba));
      wloz(cechy, cechyZiemi(warstwyZiemi(b)).dane); wloz(prowincje, poleProwincji().dane); wloz(maski, new Uint8Array(c));
      return dane.tekstury;
    }) };
}
