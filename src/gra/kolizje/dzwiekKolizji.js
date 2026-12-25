// Dźwięk zderzeń okrętów (ze ścianą ringu, ze statkiem w kanale i między sobą): mikser z `src/audio/kolizje3d.js` na wspólnym torze walki (kontekst, przełącznik głośności F2, pauza, ukryta karta).
// Co i jak głośno, decyduje `odczucia.js`; tu jest tylko położenie w scenie i pętla ocierania, która trwa `TRZYMA` s po ostatnim zdarzeniu.
import { PLIKI_KOLIZJI, mikserKolizji } from '../../audio/kolizje3d.js';
import { torWalki } from '../walka/torWalki.js';

const TRZYMA = 0.2;

export function utworzDzwiekKolizji(ctx, okno) {
  if (!ctx.kontekstAudio) return null;
  const tor = torWalki(ctx, okno, {
    id: 'glosnoscKolizji', nazwa: 'Głośność zderzeń', krotko: 'zderzenia',
    opis: 'Zderzenia i ocieranie okrętów o siebie, o ściany ringu Terra Novy i o statki w kanale.'
  }, 'ai', PLIKI_KOLIZJI, mikserKolizji), O = { x: 0, y: 0, z: 0, sila: 0, do: -1 };
  return {
    zagraj(b, x, y, z, ton, sila) { if (tor.aktywny()) tor.miks.dodaj(b, x + ctx.u.X, y + ctx.u.Y, z, ton, sila, ctx.kam.cam); },
    /** W jednym kroku wygrywa mocniejsze tarcie: ściana i drugi okręt naraz to dalej jedna pętla. */
    ociera(x, y, z, sila) { if (O.do === ctx.fiz.czas + TRZYMA && sila <= O.sila) return; O.x = x; O.y = y; O.z = z; O.sila = sila; O.do = ctx.fiz.czas + TRZYMA; },
    klatka(cam) {
      if (!tor.aktywny()) return;
      if (ctx.fiz.czas <= O.do && ctx.fiz.czas > O.do - 2 * TRZYMA) tor.miks.trzyj(O.x + ctx.u.X, O.y + ctx.u.Y, O.z, O.sila);
      tor.miks.klatka(cam);
    },
    reset() { tor.stop(); O.do = -1; },
    get stat() { return tor.miks?.stat; }
  };
}
