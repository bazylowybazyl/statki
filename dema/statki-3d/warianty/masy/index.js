// Generator statków 3D — wariant „masy”: MAKIETA POMIAROWA etapu 1 (czysty moduł: bez three, bez DOM, działa w Node).
//
// To NIE jest okręt dla użytkownika — to obraz do porównania brył z wzorami 3D pod tymi samymi kątami
// (`node scripts/webgpu/statki-3d-zrzuty.mjs --wariant masy`). Każda masa z `gen/forma/masy.js` jest rysowana jako
// osobna bryła, odsunięta od sąsiadów o szczelinę (żeby było widać podział), a barwa ściany mówi o jej POKRYCIU:
//   - 'pancerz'  → materiał `pancerz`       (wierzch pod płytę, stopień między płytami),
//   - 'fartuch'  → materiał `pancerzCiemny` (pancerz boczny: ściany nadbudówki, czoła zębów, pawęż bloku rufowego),
//   - 'otwarte', 'pasBurty', 'styk', 'dno' → materiał `maszynownia` (tu będzie widać szkielet i systemy).
// Wszystko idzie do warstwy `szkielet` (makieta nie ma pancerza ani systemów — przełącznik warstw gasi ją w całości).
// Semantyka niesie prawdziwe masy (bez szczelin) i gniazda — to one są wynikiem etapu.

import { LICO } from '../../gen/kontrakt.js';
import { stworzLos } from '../../gen/geom/prng.js';
import { stworzPisarza, pudloCzesci } from '../../gen/geom/siatka.js';
import { masyPancernika, odsunZachowujac, podzielSciane, zNaPlaszczyznie } from '../../gen/forma/masy.js';
import { gniazdaPancernika } from '../../gen/forma/gniazda.js';

const SZCZELINA = 0.6;          // j. między sąsiednimi masami
const PODZIAL = 12;             // oczko podziału siatkowego (punkty zaczepienia AO w wierzchołkach)

const MATERIAL_POKRYCIA = Object.freeze({
  pancerz: 'pancerz', fartuch: 'pancerzCiemny', otwarte: 'maszynownia', pasBurty: 'maszynownia', styk: 'maszynownia', dno: 'maszynownia',
});

/**
 * @param {Partial<import('../../gen/kontrakt.js').Spec>} [specWe]
 * @returns {import('../../gen/kontrakt.js').OkretDane}
 */
export function zbudujOkret(specWe = {}) {
  const { spec, masy, uwagi, poziomy } = masyPancernika({ klucz: 'masy', ...specWe });
  const g = gniazdaPancernika(spec, masy);
  const poId = new Map(masy.map((m) => [m.id, m]));
  const los = stworzLos(spec.ziarno).galaz('makieta-mas');
  const pisarz = stworzPisarza({ podzial: PODZIAL });
  const tony = new Map();

  for (const m of masy) {
    // para burtowa ma ten sam ton (lustro), masy w osi własny
    const kluczTonu = m.lustro || m.id;
    if (!tony.has(kluczTonu)) tony.set(kluczTonu, los.zakres(-1, 1));
    const ton = tony.get(kluczTonu);
    const ob = odsunZachowujac(m.obrys, SZCZELINA / 2);
    const n = ob.length;
    const zDol = m.na ? m.zDol + 0.05 : m.zDol;
    const opis = (pokrycie, lico) => ({ warstwa: 'szkielet', material: MATERIAL_POKRYCIA[pokrycie] || 'maszynownia', ton, lico });

    // wierzch
    const gora = ob.map((p) => [p[0], p[1], zNaPlaszczyznie(m.gora, p[0], p[1])]);
    const gn = m.gora;
    pisarz.dodajSciane({ w: gora, n: [gn[0], gn[1], gn[2]], lico: LICO.LICO }, opis(m.pokrycieGory, m.pokrycieGory === 'pancerz' ? LICO.LICO : LICO.DNO));
    // spód
    pisarz.dodajSciane({ w: ob.slice().reverse().map((p) => [p[0], p[1], zDol]), n: [0, 0, -1], lico: LICO.WNETRZE }, opis('dno', LICO.WNETRZE));
    // boki: ten sam podział co w danych masy (styk / nad sąsiadem / pod sąsiadem), policzony dla obrysu ze szczeliną
    for (let i = 0; i < n; i++) {
      const sc = m.sciany[2 + i];
      const a = ob[i], b = ob[(i + 1) % n];
      const sasiad = sc.sasiedzi.length ? poId.get(sc.sasiedzi[0]) : null;
      const cz = podzielSciane(a, b, zDol, m.gora, sasiad);
      const pokr = (strona) => { const o = sc.odsloniete.find((q) => q.strona === strona); return o ? o.pokrycie : 'styk'; };
      const sciana = (w, pokrycie) => { if (w) pisarz.dodajSciane({ w, n: sc.n, lico: LICO.BOK }, opis(pokrycie, LICO.BOK)); };
      if (!sasiad) sciana(cz.cala, pokr('cala'));
      else { sciana(cz.styk, 'styk'); sciana(cz.nad, pokr('nad')); sciana(cz.pod, pokr('pod')); }
    }
  }

  const czesci = pisarz.czesci();
  return {
    spec,
    bounds: pudloCzesci(czesci),
    czesci,
    semantyka: {
      masy,
      plyty: [],
      rowy: { wezly: [], odcinki: [] },
      wregi: [],
      gniazda: g.gniazda,
      poziomyMas: poziomy,
      uwagi: uwagi.concat(g.uwagi),
    },
  };
}

export default zbudujOkret;
